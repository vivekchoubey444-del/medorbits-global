#!/usr/bin/env python3

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import sys

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = "4.1.0"
TOOL_NAME = "MedOrbits Repository Tool Factory"

DEFAULT_MAX_FILES = 20000
MAX_TEXT_SIZE = 10 * 1024 * 1024
MAX_JSON_SIZE = 25 * 1024 * 1024
MAX_REPORT_SIZE = 50 * 1024 * 1024

IGNORED_DIRS = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "__pycache__",
    "node_modules",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    "site-packages",
    "vendor",
    "target",
}

IGNORED_FILES = {
    ".DS_Store",
    "Thumbs.db",
}

SOURCE_EXTENSIONS = {
    ".py",
    ".pyi",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".ts",
    ".tsx",
    ".html",
    ".css",
    ".scss",
    ".sass",
    ".less",
    ".json",
    ".yml",
    ".yaml",
    ".toml",
    ".md",
    ".txt",
    ".sh",
    ".bash",
    ".ps1",
    ".sql",
    ".xml",
    ".svg",
    ".ini",
    ".cfg",
    ".env.example",
}

DEPENDENCY_FILES = {
    "package.json",
    "requirements.txt",
    "requirements-dev.txt",
    "pyproject.toml",
    "Pipfile",
    "Pipfile.lock",
    "poetry.lock",
    "uv.lock",
    "Cargo.toml",
    "go.mod",
    "Gemfile",
    "composer.json",
}

WORKFLOW_SUFFIXES = {
    ".yml",
    ".yaml",
}

TODO_MARKERS = (
    "TODO",
    "FIXME",
    "XXX",
    "HACK",
)


class ToolFactoryError(Exception):
    pass


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def print_heading(value: str) -> None:
    print()
    print("=" * 76)
    print(value)
    print("=" * 76)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def duplicate_key_object(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f"Duplicate JSON object key: {key}"
            )

        result[key] = value

    return result


def load_json(path: Path) -> Any:
    if path.is_symlink():
        raise ToolFactoryError(
            f"Refusing to read symlink: {path}"
        )

    try:
        if path.stat().st_size > MAX_JSON_SIZE:
            raise ToolFactoryError(
                f"JSON file exceeds size limit: {path}"
            )

        with path.open(
            "r",
            encoding="utf-8-sig",
        ) as handle:
            return json.load(
                handle,
                object_pairs_hook=duplicate_key_object,
            )

    except json.JSONDecodeError as exc:
        raise ToolFactoryError(
            f"Invalid JSON in {path}: {exc}"
        ) from exc

    except OSError as exc:
        raise ToolFactoryError(
            f"Cannot read {path}: {exc}"
        ) from exc


def validate_root(root: Path) -> Path:
    if root.is_symlink():
        raise ToolFactoryError(
            "Repository root cannot be a symlink."
        )

    try:
        resolved = root.expanduser().resolve(strict=True)
    except OSError as exc:
        raise ToolFactoryError(
            f"Cannot resolve repository root: {exc}"
        ) from exc

    if not resolved.is_dir():
        raise ToolFactoryError(
            f"Repository root is not a directory: {resolved}"
        )

    return resolved


def relative_path(path: Path, root: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def discover_files(
    root: Path,
    max_files: int,
) -> tuple[list[Path], bool]:
    discovered = []
    incomplete = False

    def on_error(error: OSError) -> None:
        raise ToolFactoryError(
            f"Repository traversal failed: {error}"
        ) from error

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
            if filename in IGNORED_FILES:
                continue

            path = current_path / filename

            if path.is_symlink() or not path.is_file():
                continue

            discovered.append(path)

            if len(discovered) > max_files:
                incomplete = True
                discovered = discovered[:max_files]
                break

        if incomplete:
            break

    discovered.sort(
        key=lambda item: relative_path(item, root)
    )

    return discovered, incomplete


def classify_file(path: Path) -> str:
    name = path.name.lower()
    suffix = path.suffix.lower()

    if name in DEPENDENCY_FILES:
        return "dependency"

    if ".github/workflows/" in path.as_posix():
        return "workflow"

    if suffix == ".py" or suffix == ".pyi":
        return "python"

    if suffix in {
        ".js",
        ".jsx",
        ".mjs",
        ".cjs",
        ".ts",
        ".tsx",
    }:
        return "javascript"

    if suffix in {
        ".html",
        ".css",
        ".scss",
        ".sass",
        ".less",
    }:
        return "web"

    if suffix in {
        ".yml",
        ".yaml",
        ".toml",
        ".ini",
        ".cfg",
        ".xml",
    }:
        return "configuration"

    if suffix in {
        ".md",
        ".txt",
    }:
        return "documentation"

    if suffix in {
        ".sql",
    }:
        return "database"

    if suffix in {
        ".sh",
        ".bash",
        ".ps1",
    }:
        return "script"

    return "other"


def inventory_files(
    files: list[Path],
    root: Path,
) -> dict[str, Any]:
    records = []
    extension_counts = Counter()
    category_counts = Counter()
    total_bytes = 0
    checksum_count = 0

    for path in files:
        try:
            stat = path.stat()
            size = stat.st_size
            category = classify_file(path)
            extension = path.suffix.lower() or "[no extension]"

            total_bytes += size
            extension_counts[extension] += 1
            category_counts[category] += 1

            checksum = None

            if size <= MAX_TEXT_SIZE:
                checksum = sha256_file(path)
                checksum_count += 1

            records.append({
                "path": relative_path(path, root),
                "category": category,
                "extension": extension,
                "size_bytes": size,
                "sha256": checksum,
            })

        except OSError as exc:
            records.append({
                "path": relative_path(path, root),
                "category": "error",
                "error": str(exc),
            })

    return {
        "file_count": len(records),
        "total_size_bytes": total_bytes,
        "checksum_count": checksum_count,
        "category_counts": dict(category_counts),
        "extension_counts": dict(extension_counts),
        "files": records,
    }


def audit_python(
    files: list[Path],
    root: Path,
) -> dict[str, Any]:
    checked = 0
    failures = []
    modules = []

    for path in files:
        if path.suffix.lower() not in {".py", ".pyi"}:
            continue

        checked += 1

        try:
            if path.stat().st_size > MAX_TEXT_SIZE:
                failures.append({
                    "path": relative_path(path, root),
                    "error": "Python file exceeds size limit.",
                })
                continue

            source = path.read_text(
                encoding="utf-8-sig"
            )

            tree = ast.parse(
                source,
                filename=str(path),
            )

            imports = []

            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        imports.append(alias.name)

                elif isinstance(node, ast.ImportFrom):
                    if node.module:
                        imports.append(node.module)

            modules.append({
                "path": relative_path(path, root),
                "line_count": len(source.splitlines()),
                "imports": sorted(set(imports)),
            })

        except (SyntaxError, UnicodeError, OSError) as exc:
            failures.append({
                "path": relative_path(path, root),
                "error": str(exc),
            })

    return {
        "files_checked": checked,
        "failure_count": len(failures),
        "failures": failures,
        "modules": modules,
    }


def audit_json(
    files: list[Path],
    root: Path,
) -> dict[str, Any]:
    checked = 0
    failures = []
    valid_files = []

    for path in files:
        if path.suffix.lower() != ".json":
            continue

        checked += 1

        try:
            data = load_json(path)

            valid_files.append({
                "path": relative_path(path, root),
                "root_type": type(data).__name__,
            })

        except (ToolFactoryError, OSError, ValueError) as exc:
            failures.append({
                "path": relative_path(path, root),
                "error": str(exc),
            })

    return {
        "files_checked": checked,
        "failure_count": len(failures),
        "failures": failures,
        "valid_files": valid_files,
    }


def scan_todos(
    files: list[Path],
    root: Path,
) -> list[dict[str, Any]]:
    findings = []

    for path in files:
        if path.suffix.lower() not in SOURCE_EXTENSIONS:
            continue

        try:
            if path.stat().st_size > MAX_TEXT_SIZE:
                continue

            content = path.read_text(
                encoding="utf-8-sig",
                errors="replace",
            )

        except OSError:
            continue

        for line_number, line in enumerate(
            content.splitlines(),
            start=1,
        ):
            upper_line = line.upper()

            for marker in TODO_MARKERS:
                if marker in upper_line:
                    findings.append({
                        "path": relative_path(path, root),
                        "line": line_number,
                        "marker": marker,
                        "text": line.strip()[:500],
                    })

    return findings


def dependency_inventory(
    files: list[Path],
    root: Path,
) -> dict[str, Any]:
    manifests = []

    for path in files:
        if path.name not in DEPENDENCY_FILES:
            continue

        record = {
            "path": relative_path(path, root),
            "type": path.name,
            "dependencies": [],
            "dependency_count": 0,
            "status": "FOUND",
        }

        try:
            if path.name == "package.json":
                data = load_json(path)

                if not isinstance(data, dict):
                    raise ValueError(
                        "package.json root must be an object."
                    )

                dependency_names = set()

                for field in (
                    "dependencies",
                    "devDependencies",
                    "peerDependencies",
                    "optionalDependencies",
                ):
                    values = data.get(field, {})

                    if not isinstance(values, dict):
                        raise ValueError(
                            f"{field} must be an object."
                        )

                    dependency_names.update(values.keys())

                record["dependencies"] = sorted(
                    dependency_names
                )

            elif path.name == "composer.json":
                data = load_json(path)

                if not isinstance(data, dict):
                    raise ValueError(
                        "composer.json root must be an object."
                    )

                dependency_names = set()

                for field in (
                    "require",
                    "require-dev",
                ):
                    values = data.get(field, {})

                    if isinstance(values, dict):
                        dependency_names.update(values.keys())

                record["dependencies"] = sorted(
                    dependency_names
                )

            elif path.name == "pyproject.toml":
                record["dependencies"] = [
                    "See pyproject.toml for dependency declarations."
                ]

            elif path.name in {
                "requirements.txt",
                "requirements-dev.txt",
            }:
                lines = path.read_text(
                    encoding="utf-8-sig",
                    errors="replace",
                ).splitlines()

                record["dependencies"] = [
                    line.strip()
                    for line in lines
                    if line.strip()
                    and not line.lstrip().startswith("#")
                    and not line.lstrip().startswith("-")
                ]

            elif path.name == "Cargo.toml":
                record["dependencies"] = [
                    "See Cargo.toml for dependency declarations."
                ]

            elif path.name == "go.mod":
                record["dependencies"] = [
                    "See go.mod for dependency declarations."
                ]

            else:
                record["dependencies"] = [
                    "Manifest discovered; parser not enabled."
                ]

            record["dependency_count"] = len(
                record["dependencies"]
            )

        except (ToolFactoryError, OSError, ValueError) as exc:
            record["status"] = "ERROR"
            record["error"] = str(exc)

        manifests.append(record)

    return {
        "manifest_count": len(manifests),
        "manifests": manifests,
    }


def workflow_inventory(
    files: list[Path],
    root: Path,
) -> dict[str, Any]:
    workflows = []

    for path in files:
        relative = relative_path(path, root)

        if not relative.startswith(".github/workflows/"):
            continue

        if path.suffix.lower() not in WORKFLOW_SUFFIXES:
            continue

        try:
            content = path.read_text(
                encoding="utf-8-sig",
                errors="replace",
            )

            workflows.append({
                "path": relative,
                "size_bytes": path.stat().st_size,
                "line_count": len(content.splitlines()),
                "has_name": any(
                    line.lstrip().startswith("name:")
                    for line in content.splitlines()
                ),
                "has_on_trigger": any(
                    line.lstrip().startswith("on:")
                    or line.strip() == "on"
                    for line in content.splitlines()
                ),
            })

        except OSError as exc:
            workflows.append({
                "path": relative,
                "error": str(exc),
            })

    return {
        "workflow_count": len(workflows),
        "workflows": workflows,
    }


def source_statistics(
    files: list[Path],
    root: Path,
) -> dict[str, Any]:
    total_lines = 0
    blank_lines = 0
    comment_lines = 0
    readable_files = 0

    for path in files:
        if path.suffix.lower() not in SOURCE_EXTENSIONS:
            continue

        try:
            if path.stat().st_size > MAX_TEXT_SIZE:
                continue

            lines = path.read_text(
                encoding="utf-8-sig",
                errors="replace",
            ).splitlines()

            readable_files += 1
            total_lines += len(lines)

            for line in lines:
                stripped = line.strip()

                if not stripped:
                    blank_lines += 1
                elif stripped.startswith((
                    "#",
                    "//",
                    "/*",
                    "*",
                    "<!--",
                    "--",
                )):
                    comment_lines += 1

        except OSError:
            continue

    return {
        "files_analyzed": readable_files,
        "total_lines": total_lines,
        "blank_lines": blank_lines,
        "comment_lines": comment_lines,
        "nonblank_lines": max(
            0,
            total_lines - blank_lines,
        ),
    }


def run_inventory(
    root: Path,
    files: list[Path],
    incomplete: bool,
) -> dict[str, Any]:
    inventory = inventory_files(
        files,
        root,
    )

    python_result = audit_python(
        files,
        root,
    )

    json_result = audit_json(
        files,
        root,
    )

    todos = scan_todos(
        files,
        root,
    )

    dependencies = dependency_inventory(
        files,
        root,
    )

    workflows = workflow_inventory(
        files,
        root,
    )

    statistics = source_statistics(
        files,
        root,
    )

    errors = (
        python_result["failure_count"]
        + json_result["failure_count"]
    )

    return {
        "tool": TOOL_NAME,
        "version": VERSION,
        "timestamp": utc_now(),
        "repository": str(root),
        "discovery": {
            "file_count": len(files),
            "incomplete": incomplete,
        },
        "inventory": inventory,
        "python": python_result,
        "json": json_result,
        "dependencies": dependencies,
        "workflows": workflows,
        "source_statistics": statistics,
        "todos": {
            "count": len(todos),
            "findings": todos,
        },
        "summary": {
            "files": len(files),
            "python_files_checked": python_result["files_checked"],
            "json_files_checked": json_result["files_checked"],
            "python_errors": python_result["failure_count"],
            "json_errors": json_result["failure_count"],
            "total_errors": errors,
            "todo_findings": len(todos),
            "dependency_manifests": dependencies["manifest_count"],
            "workflow_files": workflows["workflow_count"],
            "incomplete_discovery": incomplete,
            "status": (
                "FAILED"
                if errors or incomplete
                else "PASSED"
            ),
        },
    }


def make_readme(report: dict[str, Any]) -> str:
    summary = report["summary"]

    lines = [
        "# MedOrbits Repository Audit",
        "",
        "Generated repository inventory and quality report.",
        "",
        f"- Tool version: {VERSION}",
        f"- Generated: {report['timestamp']}",
        f"- Repository: {report['repository']}",
        "",
        "## Summary",
        "",
        f"- Files discovered: {summary['files']}",
        f"- Python files checked: {summary['python_files_checked']}",
        f"- JSON files checked: {summary['json_files_checked']}",
        f"- Python syntax errors: {summary['python_errors']}",
        f"- JSON validation errors: {summary['json_errors']}",
        f"- TODO findings: {summary['todo_findings']}",
        f"- Dependency manifests: {summary['dependency_manifests']}",
        f"- GitHub workflow files: {summary['workflow_files']}",
        f"- Audit status: {summary['status']}",
        "",
        "## Audit Scope",
        "",
        "- Repository file inventory",
        "- SHA-256 checksums for eligible files",
        "- Python AST syntax validation",
        "- JSON parsing and duplicate-key detection",
        "- Dependency manifest discovery",
        "- GitHub Actions workflow discovery",
        "- TODO, FIXME, XXX and HACK marker scanning",
        "- Source line statistics",
        "",
        "## Important",
        "",
        "This report is an automated static inspection.",
        "It does not prove application correctness, runtime security,",
        "dependency safety, deployment readiness or test coverage.",
        "",
    ]

    return "\n".join(lines)


def atomic_write(
    destination: Path,
    content: str,
    force: bool,
) -> None:
    if destination.is_symlink():
        raise ToolFactoryError(
            f"Refusing to overwrite symlink: {destination}"
        )

    if destination.exists() and not force:
        raise ToolFactoryError(
            f"Output already exists. Use --force: {destination}"
        )

    parent = destination.parent

    if parent.is_symlink():
        raise ToolFactoryError(
            f"Output directory cannot be a symlink: {parent}"
        )

    parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    if destination.is_symlink():
        raise ToolFactoryError(
            f"Output became a symlink: {destination}"
        )

    temporary = None

    try:
        with tempfile_path(parent) as temp_path:
            temporary = temp_path

            with temporary.open(
                "w",
                encoding="utf-8",
                newline="\n",
            ) as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            if destination.exists() and not force:
                raise ToolFactoryError(
                    f"Output already exists: {destination}"
                )

            if destination.is_symlink():
                raise ToolFactoryError(
                    f"Refusing to overwrite symlink: {destination}"
                )

            os.replace(
                temporary,
                destination,
            )

            temporary = None

    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


class tempfile_path:
    def __init__(self, directory: Path):
        self.directory = directory
        self.path = None

    def __enter__(self) -> Path:
        import tempfile

        descriptor, name = tempfile.mkstemp(
            prefix=".medorbits-",
            suffix=".tmp",
            dir=self.directory,
        )

        os.close(descriptor)
        self.path = Path(name)

        return self.path

    def __exit__(self, exc_type, exc_value, traceback) -> None:
        if self.path is not None:
            self.path.unlink(missing_ok=True)


def print_report(report: dict[str, Any]) -> None:
    summary = report["summary"]

    print_heading(TOOL_NAME)

    print(f"Version              : {VERSION}")
    print(f"Repository           : {report['repository']}")
    print(f"Files discovered     : {summary['files']}")
    print(f"Python files checked : {summary['python_files_checked']}")
    print(f"JSON files checked   : {summary['json_files_checked']}")
    print(f"Python errors        : {summary['python_errors']}")
    print(f"JSON errors          : {summary['json_errors']}")
    print(f"TODO findings        : {summary['todo_findings']}")
    print(f"Dependency manifests : {summary['dependency_manifests']}")
    print(f"Workflow files       : {summary['workflow_files']}")
    print(f"Audit status         : {summary['status']}")

    if summary["incomplete_discovery"]:
        print("WARNING: File discovery reached its configured limit.")

    failures = (
        report["python"]["failures"]
        + report["json"]["failures"]
    )

    if failures:
        print_heading("VALIDATION FAILURES")

        for failure in failures:
            print(f"File: {failure['path']}")
            print(f"Error: {failure['error']}")
            print()


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="tool_factory",
        description=TOOL_NAME,
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=Path.cwd(),
        help="Repository root directory.",
    )

    parser.add_argument(
        "--audit",
        action="store_true",
        help="Run Python and JSON validation.",
    )

    parser.add_argument(
        "--inventory",
        action="store_true",
        help="Generate repository inventory.",
    )

    parser.add_argument(
        "--report",
        nargs="?",
        const="repository-reports/tool-factory-report.json",
        default=None,
        help="Write JSON report to the specified path.",
    )

    parser.add_argument(
        "--write-readme",
        nargs="?",
        const="repository-reports/README.md",
        default=None,
        help="Generate a Markdown audit summary.",
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help="Allow replacing generated output files.",
    )

    parser.add_argument(
        "--max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help="Maximum repository files to inspect.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=VERSION,
    )

    args = parser.parse_args()

    if not 1 <= args.max_files <= 1000000:
        parser.error(
            "--max-files must be between 1 and 1000000."
        )

    if not (
        args.audit
        or args.inventory
        or args.report
        or args.write_readme
    ):
        args.audit = True
        args.inventory = True

    return args


def resolve_output_path(
    root: Path,
    value: str,
) -> Path:
    supplied = Path(value)

    if supplied.is_absolute():
        destination = supplied
    else:
        destination = root / supplied

    parent = destination.parent.resolve()

    try:
        parent.relative_to(root)
    except ValueError as exc:
        raise ToolFactoryError(
            "Generated output must remain inside the repository."
        ) from exc

    if destination.is_symlink():
        raise ToolFactoryError(
            f"Generated output cannot be a symlink: {destination}"
        )

    return parent / destination.name


def main() -> int:
    try:
        args = parse_args()

        root = validate_root(args.root)

        print_heading(f"{TOOL_NAME} v{VERSION}")

        print(f"Repository: {root}")
        print("Discovering repository files...")

        files, incomplete = discover_files(
            root,
            args.max_files,
        )

        if incomplete:
            print(
                "WARNING: Maximum file limit reached. "
                "The audit is incomplete."
            )

        if not files:
            print("No eligible repository files were discovered.")
            return 1

        print(f"Files discovered: {len(files)}")

        report = run_inventory(
            root,
            files,
            incomplete,
        )

        print_report(report)

        if args.report:
            report_path = resolve_output_path(
                root,
                args.report,
            )

            report_content = json.dumps(
                report,
                indent=2,
                ensure_ascii=True,
            ) + "\n"

            if len(report_content.encode("utf-8")) > MAX_REPORT_SIZE:
                raise ToolFactoryError(
                    "Generated JSON report exceeds the size limit."
                )

            atomic_write(
                report_path,
                report_content,
                args.force,
            )

            print(f"JSON report written: {report_path}")

        if args.write_readme:
            readme_path = resolve_output_path(
                root,
                args.write_readme,
            )

            atomic_write(
                readme_path,
                make_readme(report),
                args.force,
            )

            print(f"README written: {readme_path}")

        summary = report["summary"]

        if summary["total_errors"] > 0:
            return 1

        if summary["incomplete_discovery"]:
            return 1

        return 0

    except ToolFactoryError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    except KeyboardInterrupt:
        print("\nOperation interrupted.", file=sys.stderr)
        return 130

    except OSError as exc:
        print(f"SYSTEM ERROR: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
