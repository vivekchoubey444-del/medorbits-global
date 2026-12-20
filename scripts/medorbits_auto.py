#!/usr/bin/env python3
#
# =============================================================================
# MEDORBITS - UNIFIED PROJECT AUTOMATION ENGINE
# =============================================================================
#
# File: scripts/medorbits_auto.py
# Version: 2.0.0
# Python: >=3.12
#
# CAPABILITIES
# ————
# - Repository-wide project scanning and classification.
# - Python syntax and JSON validation.
# - GitHub Actions workflow inspection.
# - Missing test detection and scaffold generation.
# - Page, module, and directory generation from JSON specifications.
# - Controlled overwrite of existing files.
# - Explicit deletion of specified files.
# - Continuous repository monitoring.
# - Audit reports and persistent logs.
# - Git staging, commit, and push.
#
# GOVERNANCE
# -———
# —allow-destructive : permits overwrite and specified file deletion.
# —commit            : permits Git commit of automation-touched files.
# —push              : permits pushing the automation commit to origin.
#
# No automatic deployment or database migration is performed.
#
# =============================================================================

from __future__ import annotations

import argparse
import ast
import json
import logging
import os
import re
import signal
import subprocess
import sys
import time

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = “2.0.0”
ROOT = Path(__file__).resolve().parents[1]

AUTOMATION_DIR = ROOT / “.medorbits-automation”
REPORT_DIR = AUTOMATION_DIR / “reports”
LOG_DIR = AUTOMATION_DIR / “logs”
CONFIG_FILE = AUTOMATION_DIR / “config.json”

RUNNING = True

DEFAULT_CONFIG: dict[str, Any] = {
    “version”: VERSION,
    “project”: “MedOrbits”,
    “watch_interval_seconds”: 5,
    “auto_generate_missing_tests”: False,
    “validate_python”: True,
    “validate_json”: True,
    “inspect_workflows”: True,
    “excluded_directories”: [
        “.git”,
        “.venv”,
        “venv”,
        “node_modules”,
        “__pycache__”,
        “.pytest_cache”,
        “.mypy_cache”,
        “.ruff_cache”,
        “dist”,
        “build”,
        “coverage”,
        “.next”,
        “.medorbits-automation”
    ],
    “excluded_extensions”: [
        “.pyc”,
        “.pyo”,
        “.lock”
    ],
    “required_directories”: [
        “src”,
        “scripts”,
        “tests”,
        “tests/unit”,
        “tests/integration”,
        “tests/e2e”,
        “python/tests”,
        “.github/workflows”
    ],
    “required_workflows”: [
        “ci.yml”
    ],
    “source_directories”: [
        “src”,
        “app”,
        “api”,
        “config”,
        “services”,
        “controllers”,
        “models”,
        “middleware”,
        “utils”,
        “scripts”
    ]
}

TOUCHED_FILES: set[str] = set()


# =============================================================================
# DATA MODELS
# =============================================================================

@dataclass
class ProjectFile:
    path: str
    category: str
    extension: str
    size: int


@dataclass
class Finding:
    severity: str
    category: str
    path: str
    message: str


# =============================================================================
# INITIALIZATION
# =============================================================================

def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def setup_directories() -> None:
    for directory in (
        AUTOMATION_DIR,
        REPORT_DIR,
        LOG_DIR
    ):
        directory.mkdir(parents=True, exist_ok=True)


def setup_logging() -> None:
    setup_directories()

    logging.basicConfig(
        level=logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        handlers=[
            logging.FileHandler(
                LOG_DIR / “automation.log”,
                encoding=“utf-8”
            ),
            logging.StreamHandler(sys.stdout)
        ],
        force=True
    )


def save_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    temporary = path.with_suffix(path.suffix + “.tmp”)

    with temporary.open(“w”, encoding=“utf-8”) as file:
        json.dump(
            data,
            file,
            indent=2,
            ensure_ascii=False
        )

    temporary.replace(path)


def load_config() -> dict[str, Any]:
    if not CONFIG_FILE.exists():
        save_json(CONFIG_FILE, DEFAULT_CONFIG)
        return DEFAULT_CONFIG.copy()

    with CONFIG_FILE.open(“r”, encoding=“utf-8”) as file:
        supplied = json.load(file)

    if not isinstance(supplied, dict):
        raise ValueError(“Automation configuration must be a JSON object.”)

    config = DEFAULT_CONFIG.copy()
    config.update(supplied)

    return config


def relative_path(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def resolve_project_path(value: str) -> Path:
    “””
    Resolve a user-supplied repository-relative path.

    Prevents path traversal and operations inside .git.
    “””

    if not isinstance(value, str) or not value.strip():
        raise ValueError(“A non-empty relative path is required.”)

    supplied = Path(value)

    if supplied.is_absolute():
        raise ValueError(“Absolute paths are not permitted.”)

    target = (ROOT / supplied).resolve()
    root = ROOT.resolve()

    try:
        target.relative_to(root)
    except ValueError as exc:
        raise ValueError(
            f”Path escapes the repository: {value}”
        ) from exc

    if “.git” in target.relative_to(root).parts:
        raise ValueError(“Operations inside .git are prohibited.”)

    return target


def mark_touched(path: Path) -> None:
    TOUCHED_FILES.add(relative_path(path))


# =============================================================================
# FILE OPERATIONS
# =============================================================================

class FileManager:

    def __init__(self, allow_destructive: bool):
        self.allow_destructive = allow_destructive

    def write(
        self,
        relative: str,
        content: str,
        overwrite: bool = False
    ) -> bool:

        target = resolve_project_path(relative)

        if target.exists() and not overwrite:
            logging.info(“Preserving existing file: %s”, relative)
            return False

        if target.exists() and not self.allow_destructive:
            logging.error(
                “Overwrite denied; rerun with —allow-destructive: %s”,
                relative
            )
            return False

        target.parent.mkdir(parents=True, exist_ok=True)

        try:
            with target.open(“w”, encoding=“utf-8”) as file:
                file.write(content)

            mark_touched(target)

            logging.info(
                “%s: %s”,
                “Overwritten” if target.exists() else “Created”,
                relative
            )

            return True

        except OSError:
            logging.exception(“Could not write %s”, relative)
            return False

    def delete(self, relative: str) -> bool:
        if not self.allow_destructive:
            logging.error(
                “Deletion denied; rerun with —allow-destructive: %s”,
                relative
            )
            return False

        target = resolve_project_path(relative)

        if not target.exists():
            logging.warning(“Deletion target does not exist: %s”, relative)
            return False

        if not target.is_file():
            logging.error(“Only explicitly listed files can be deleted: %s”, relative)
            return False

        try:
            target.unlink()
            mark_touched(target)

            logging.warning(“Deleted: %s”, relative)
            return True

        except OSError:
            logging.exception(“Could not delete %s”, relative)
            return False


# =============================================================================
# PROJECT SCANNER
# =============================================================================

class ProjectScanner:

    def __init__(self, config: dict[str, Any]):
        self.config = config
        self.excluded = set(config[“excluded_directories”])
        self.excluded_extensions = set(config[“excluded_extensions”])

    def classify(self, path: Path) -> str:
        relative = relative_path(path)

        if relative.startswith(“.github/workflows/“):
            return “workflow”

        if relative.startswith(“python/tests/“):
            return “python-test”

        if relative.startswith(“tests/“):
            return “test”

        if relative.startswith(“pages/“):
            return “page”

        if relative.startswith(“scripts/“):
            return “script”

        if relative.startswith(“src/“):
            return “source”

        if relative.startswith(“api/“):
            return “api”

        if relative.startswith(“config/“):
            return “configuration”

        if path.suffix.lower() in {“.html”, “.htm”}:
            return “html-page”

        if path.suffix.lower() in {
            “.json”, “.jsonc”, “.yaml”, “.yml”
        }:
            return “data-or-configuration”

        if path.suffix.lower() in {
            “.py”, “.js”, “.mjs”, “.cjs”, “.ts”
        }:
            return “application-code”

        return “other”

    def scan(self) -> list[ProjectFile]:
        results: list[ProjectFile] = []

        for current, directories, filenames in os.walk(ROOT):
            directories[:] = [
                name for name in directories
                if name not in self.excluded
            ]

            for filename in filenames:
                path = Path(current) / filename

                if path.suffix.lower() in self.excluded_extensions:
                    continue

                try:
                    results.append(
                        ProjectFile(
                            path=relative_path(path),
                            category=self.classify(path),
                            extension=path.suffix.lower(),
                            size=path.stat().st_size
                        )
                    )
                except OSError:
                    logging.exception(“Unable to inspect %s”, path)

        return sorted(results, key=lambda item: item.path)


# =============================================================================
# STRUCTURE VALIDATION
# =============================================================================

class StructureValidator:

    def __init__(self, config: dict[str, Any]):
        self.config = config

    def validate(self) -> list[Finding]:
        findings = []

        for relative in self.config[“required_directories”]:
            if not (ROOT / relative).is_dir():
                findings.append(
                    Finding(
                        “warning”,
                        “missing-directory”,
                        relative,
                        “Required project directory is missing.”
                    )
                )

        for relative in self.config[“required_workflows”]:
            path = ROOT / “.github” / “workflows” / relative

            if not path.is_file():
                findings.append(
                    Finding(
                        “warning”,
                        “missing-workflow”,
                        relative,
                        “Required GitHub Actions workflow is missing.”
                    )
                )

        return findings


# =============================================================================
# PYTHON VALIDATION
# =============================================================================

class PythonValidator:

    def validate(self, files: list[ProjectFile]) -> list[Finding]:
        findings = []

        for item in files:
            if item.extension != “.py”:
                continue

            path = ROOT / item.path

            try:
                ast.parse(
                    path.read_text(encoding=“utf-8”),
                    filename=str(path)
                )

            except SyntaxError as exc:
                findings.append(
                    Finding(
                        “error”,
                        “python-syntax”,
                        item.path,
                        f”Line {exc.lineno}: {exc.msg}”
                    )
                )

            except (OSError, UnicodeDecodeError) as exc:
                findings.append(
                    Finding(
                        “warning”,
                        “python-read-error”,
                        item.path,
                        str(exc)
                    )
                )

        return findings


# =============================================================================
# JSON VALIDATION
# =============================================================================

class JSONValidator:

    def validate(self, files: list[ProjectFile]) -> list[Finding]:
        findings = []

        for item in files:
            if item.extension != “.json”:
                continue

            try:
                with (ROOT / item.path).open(
                    “r”,
                    encoding=“utf-8”
                ) as file:
                    json.load(file)

            except json.JSONDecodeError as exc:
                findings.append(
                    Finding(
                        “error”,
                        “json-syntax”,
                        item.path,
                        f”Line {exc.lineno}, column {exc.colno}: {exc.msg}”
                    )
                )

            except (OSError, UnicodeDecodeError) as exc:
                findings.append(
                    Finding(
                        “warning”,
                        “json-read-error”,
                        item.path,
                        str(exc)
                    )
                )

        return findings


# =============================================================================
# GITHUB WORKFLOW INSPECTION
# =============================================================================

class WorkflowValidator:

    def validate(self, files: list[ProjectFile]) -> list[Finding]:
        findings = []

        for item in files:
            if item.category != “workflow”:
                continue

            path = ROOT / item.path

            try:
                content = path.read_text(encoding=“utf-8”)

                checks = [
                    (
                        r”(?m)^name\s*:”,
                        “workflow-name”,
                        “Workflow name is missing.”
                    ),
                    (
                        r”(?m)^on\s*:”,
                        “workflow-trigger”,
                        “Workflow trigger is missing.”
                    ),
                    (
                        r”(?m)^jobs\s*:”,
                        “workflow-jobs”,
                        “Workflow jobs declaration is missing.”
                    )
                ]

                for pattern, category, message in checks:
                    if not re.search(pattern, content):
                        findings.append(
                            Finding(
                                “warning”,
                                category,
                                item.path,
                                message
                            )
                        )

            except OSError as exc:
                findings.append(
                    Finding(
                        “warning”,
                        “workflow-read-error”,
                        item.path,
                        str(exc)
                    )
                )

        return findings


# =============================================================================
# TEST GENERATION
# =============================================================================

class TestGenerator:

    SOURCE_EXTENSIONS = {
        “.py”, “.js”, “.mjs”, “.cjs”, “.ts”
    }

    def __init__(
        self,
        config: dict[str, Any],
        file_manager: FileManager
    ):
        self.config = config
        self.files = file_manager

    def is_source(self, item: ProjectFile) -> bool:
        if item.extension not in self.SOURCE_EXTENSIONS:
            return False

        path = Path(item.path)

        source_directories = tuple(
            self.config[“source_directories”]
        )

        return any(
            item.path == directory
            or item.path.startswith(directory + “/“)
            for directory in source_directories
        )

    def target_for(self, source: Path) -> str:
        relative = source.relative_to(ROOT)
        parent = relative.parent
        stem = source.stem

        if source.suffix == “.py”:
            return (
                Path(“python/tests/generated”)
                / parent
                / f”test_{stem}.py”
            ).as_posix()

        return (
            Path(“tests/generated”)
            / parent
            / f”{stem}.vitest.test.js”
        ).as_posix()

    def python_template(self, source: Path) -> str:
        class_name = re.sub(
            r”[^A-Za-z0-9]”,
            “”,
            source.stem.title()
        )

        return f’’’”””
Generated test scaffold.

Source: {relative_path(source)}

Review the module and replace placeholder assertions.
“””

import unittest


class Test{class_name}(unittest.TestCase):

    def test_expected_behavior(self):
        self.skipTest(
            “Replace this scaffold with implementation-specific tests.”
        )


if __name__ == “__main__”:
    unittest.main()
‘’’

    def javascript_template(self, source: Path) -> str:
        return f’’’/**
 * Generated Vitest scaffold.
 *
 * Source: {relative_path(source)}
 *
 * Add meaningful assertions after reviewing the source module.
 */

import {{ describe, it, expect }} from “vitest”;

describe(“{source.stem}”, () => {{
  it(“contains a review-required test scaffold”, () => {{
    expect(true).toBe(true);
  }});
}});
‘’’

    def inspect(
        self,
        files: list[ProjectFile],
        generate: bool = False
    ) -> list[Finding]:

        findings = []

        for item in files:
            if not self.is_source(item):
                continue

            source = ROOT / item.path
            target = self.target_for(source)
            target_path = ROOT / target

            if target_path.exists() and not generate:
                continue

            findings.append(
                Finding(
                    “info”,
                    “missing-test” if not target_path.exists() else “test-overwrite”,
                    item.path,
                    f”Test target: {target}”
                )
            )

            if generate:
                content = (
                    self.python_template(source)
                    if source.suffix == “.py”
                    else self.javascript_template(source)
                )

                self.files.write(
                    target,
                    content,
                    overwrite=target_path.exists()
                )

        return findings


# =============================================================================
# PAGE AND MODULE GENERATION
# =============================================================================

class ScaffoldGenerator:

    def __init__(self, file_manager: FileManager):
        self.files = file_manager

    def create_page(self, relative: str) -> bool:
        path = resolve_project_path(relative)

        if path.suffix.lower() not in {“.html”, “.htm”}:
            raise ValueError(f”Not an HTML page path: {relative}”)

        title = path.stem.replace(“-“, “ “).replace(“_”, “ “).title()

        content = f”””<!doctype html>
<html lang=“en”>
<head>
  <meta charset=“utf-8”>
  <meta name=“viewport” content=“width=device-width, initial-scale=1”>
  <meta name=“description” content=“[Approved MedOrbits page description]”>
  <title>{title} | MedOrbits</title>
</head>
<body>
  <main>
    <h1>{title}</h1>
    <p>[Replace this placeholder with approved page content.]</p>
  </main>
</body>
</html>
“””

        return self.files.write(
            relative,
            content,
            overwrite=path.exists()
        )

    def create_module(self, relative: str) -> bool:
        path = resolve_project_path(relative)

        if path.suffix != “.py”:
            raise ValueError(f”Not a Python module path: {relative}”)

        content = ‘’’”””
MedOrbits application module.

Replace this scaffold with reviewed implementation logic.
“””


def initialize():
    “””Initialize this module.”””
    raise NotImplementedError(
        “Implement this module before production use.”
    )
‘’’

        return self.files.write(
            relative,
            content,
            overwrite=path.exists()
        )

    def create_javascript_module(self, relative: str) -> bool:
        path = resolve_project_path(relative)

        if path.suffix not in {“.js”, “.mjs”}:
            raise ValueError(f”Not a JavaScript module path: {relative}”)

        content = ‘’’/**
 * MedOrbits application module.
 *
 * Replace this scaffold with reviewed implementation logic.
 */

export function initialize() {
  throw new Error(
    “Implement this module before production use.”
  );
}
‘’’

        return self.files.write(
            relative,
            content,
            overwrite=path.exists()
        )


# =============================================================================
# REPORTING
# =============================================================================

class ReportManager:

    def save(
        self,
        files: list[ProjectFile],
        findings: list[Finding]
    ) -> Path:

        timestamp = datetime.now(
            timezone.utc
        ).strftime(“%Y%m%dT%H%M%SZ”)

        report = {
            “project”: “MedOrbits”,
            “version”: VERSION,
            “generated_at”: utc_now(),
            “repository”: str(ROOT),
            “summary”: {
                “total_files”: len(files),
                “total_findings”: len(findings),
                “errors”: sum(
                    item.severity == “error”
                    for item in findings
                ),
                “warnings”: sum(
                    item.severity == “warning”
                    for item in findings
                ),
                “information”: sum(
                    item.severity == “info”
                    for item in findings
                )
            },
            “files”: [asdict(item) for item in files],
            “findings”: [asdict(item) for item in findings]
        }

        destination = REPORT_DIR / f”audit-{timestamp}.json”

        save_json(destination, report)
        save_json(REPORT_DIR / “latest.json”, report)

        logging.info(“Audit report: %s”, destination)

        return destination


# =============================================================================
# GIT OPERATIONS
# =============================================================================

class GitManager:

    def run(self, *arguments: str) -> subprocess.CompletedProcess:
        return subprocess.run(
            [“git”, *arguments],
            cwd=ROOT,
            text=True,
            capture_output=True,
            check=False
        )

    def ensure_repository(self) -> None:
        result = self.run(“rev-parse”, “—is-inside-work-tree”)

        if result.returncode != 0:
            raise RuntimeError(
                “The project directory is not a Git repository.”
            )

    def commit_and_push(
        self,
        touched: set[str],
        commit_enabled: bool,
        push_enabled: bool,
        message: str
    ) -> None:

        if push_enabled and not commit_enabled:
            raise ValueError(“—push requires —commit.”)

        if not commit_enabled:
            return

        if not touched:
            logging.info(“No automation-touched files to commit.”)
            return

        self.ensure_repository()

        paths = sorted(touched)

        logging.info(“Staging %d automation-touched paths.”, len(paths))

        staged = self.run(“add”, “—“, *paths)

        if staged.returncode != 0:
            raise RuntimeError(
                f”Git add failed: {staged.stderr.strip()}”
            )

        staged_diff = self.run(“diff”, “—cached”, “—quiet”)

        if staged_diff.returncode == 0:
            logging.info(“No staged changes to commit.”)
            return

        if staged_diff.returncode != 1:
            raise RuntimeError(
                f”Unable to inspect staged changes: {staged_diff.stderr}”
            )

        committed = self.run(
            “commit”,
            “-m”,
            message
        )

        if committed.returncode != 0:
            raise RuntimeError(
                f”Git commit failed: {committed.stderr.strip()}”
            )

        logging.info(“%s”, committed.stdout.strip())

        if push_enabled:
            branch = self.run(
                “branch”,
                “—show-current”
            )

            if branch.returncode != 0 or not branch.stdout.strip():
                raise RuntimeError(
                    “Could not determine the current Git branch.”
                )

            pushed = self.run(
                “push”,
                “origin”,
                branch.stdout.strip()
            )

            if pushed.returncode != 0:
                raise RuntimeError(
                    f”Git push failed: {pushed.stderr.strip()}”
                )

            logging.info(“%s”, pushed.stdout.strip())


# =============================================================================
# CHANGE DETECTION
# =============================================================================

class ChangeDetector:

    def __init__(self, config: dict[str, Any]):
        self.config = config

    def snapshot(self) -> dict[str, tuple[int, int]]:
        result = {}
        excluded = set(self.config[“excluded_directories”])

        for current, directories, filenames in os.walk(ROOT):
            directories[:] = [
                name for name in directories
                if name not in excluded
            ]

            for filename in filenames:
                path = Path(current) / filename

                try:
                    stat = path.stat()
                    result[relative_path(path)] = (
                        stat.st_mtime_ns,
                        stat.st_size
                    )
                except OSError:
                    continue

        return result

    def watch(self, callback, interval: int) -> None:
        logging.info(
            “Monitoring repository every %s seconds.”,
            interval
        )

        previous = self.snapshot()

        while RUNNING:
            time.sleep(interval)
            current = self.snapshot()

            created = current.keys() - previous.keys()
            deleted = previous.keys() - current.keys()

            changed = {
                path
                for path in current.keys() & previous.keys()
                if current[path] != previous[path]
            }

            if created or changed or deleted:
                callback(
                    created=sorted(created),
                    changed=sorted(changed),
                    deleted=sorted(deleted)
                )

            previous = current


# =============================================================================
# MAIN AUTOMATION ENGINE
# =============================================================================

class MedOrbitsAutomation:

    def __init__(self, allow_destructive: bool):
        self.config = load_config()

        self.file_manager = FileManager(
            allow_destructive=allow_destructive
        )

        self.scanner = ProjectScanner(self.config)
        self.structure = StructureValidator(self.config)
        self.python = PythonValidator()
        self.json = JSONValidator()
        self.workflow = WorkflowValidator()

        self.tests = TestGenerator(
            self.config,
            self.file_manager
        )

        self.scaffolds = ScaffoldGenerator(
            self.file_manager
        )

        self.reports = ReportManager()
        self.changes = ChangeDetector(self.config)
        self.git = GitManager()

    def run_audit(self) -> dict[str, Any]:
        logging.info(“Starting MedOrbits audit.”)

        files = self.scanner.scan()
        findings: list[Finding] = []

        findings.extend(self.structure.validate())

        if self.config[“validate_python”]:
            findings.extend(self.python.validate(files))

        if self.config[“validate_json”]:
            findings.extend(self.json.validate(files))

        if self.config[“inspect_workflows”]:
            findings.extend(self.workflow.validate(files))

        findings.extend(
            self.tests.inspect(files, generate=False)
        )

        report = self.reports.save(files, findings)

        errors = sum(
            item.severity == “error”
            for item in findings
        )

        warnings = sum(
            item.severity == “warning”
            for item in findings
        )

        logging.info(
            “Audit complete: %d files, %d errors, %d warnings.”,
            len(files),
            errors,
            warnings
        )

        return {
            “files”: len(files),
            “errors”: errors,
            “warnings”: warnings,
            “report”: str(report)
        }

    def generate_tests(self) -> None:
        files = self.scanner.scan()

        findings = self.tests.inspect(
            files,
            generate=True
        )

        logging.info(
            “Test generation complete. Findings: %d”,
            len(findings)
        )

    def generate_from_spec(self, specification: dict[str, Any]) -> None:
        if not isinstance(specification, dict):
            raise ValueError(“Specification must be a JSON object.”)

        for relative in specification.get(“pages”, []):
            self.scaffolds.create_page(relative)

        for relative in specification.get(“python_modules”, []):
            self.scaffolds.create_module(relative)

        for relative in specification.get(“javascript_modules”, []):
            self.scaffolds.create_javascript_module(relative)

        for relative in specification.get(“delete_files”, []):
            self.file_manager.delete(relative)

    def process_changes(
        self,
        created: list[str],
        changed: list[str],
        deleted: list[str]
    ) -> None:

        logging.info(
            “Changes detected: created=%d changed=%d deleted=%d”,
            len(created),
            len(changed),
            len(deleted)
        )

        for relative in created + changed:
            path = ROOT / relative

            if path.suffix == “.py” and path.is_file():
                try:
                    ast.parse(
                        path.read_text(encoding=“utf-8”),
                        filename=str(path)
                    )
                    logging.info(“Python syntax valid: %s”, relative)

                except (SyntaxError, OSError) as exc:
                    logging.error(
                        “Python validation failed for %s: %s”,
                        relative,
                        exc
                    )

        self.run_audit()

    def watch(self) -> None:
        interval = int(
            self.config[“watch_interval_seconds”]
        )

        if interval < 1:
            raise ValueError(
                “watch_interval_seconds must be at least 1.”
            )

        self.run_audit()

        self.changes.watch(
            self.process_changes,
            interval
        )


# =============================================================================
# CLI AND EXECUTION
# =============================================================================

def stop_handler(signum, frame) -> None:
    global RUNNING

    RUNNING = False

    logging.info(“Shutdown requested.”)


def load_specification(path: Path) -> dict[str, Any]:
    with path.open(“r”, encoding=“utf-8”) as file:
        data = json.load(file)

    if not isinstance(data, dict):
        raise ValueError(“Specification must be a JSON object.”)

    return data


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“MedOrbits Unified Project Automation Engine”
    )

    parser.add_argument(
        “command”,
        nargs=“?”,
        default=“audit”,
        choices=[
            “audit”,
            “watch”,
            “generate-tests”,
            “generate”
        ]
    )

    parser.add_argument(
        “—spec”,
        type=Path,
        help=“JSON file containing page, module, or deletion instructions.”
    )

    parser.add_argument(
        “—allow-destructive”,
        action=“store_true”,
        help=“Permit overwriting existing files and specified file deletion.”
    )

    parser.add_argument(
        “—commit”,
        action=“store_true”,
        help=“Commit automation-touched files.”
    )

    parser.add_argument(
        “—push”,
        action=“store_true”,
        help=“Push the automation commit to origin.”
    )

    parser.add_argument(
        “—message”,
        default=“chore(automation): update generated project files”,
        help=“Git commit message.”
    )

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    setup_logging()

    signal.signal(signal.SIGINT, stop_handler)

    if hasattr(signal, “SIGTERM”):
        signal.signal(signal.SIGTERM, stop_handler)

    try:
        engine = MedOrbitsAutomation(
            allow_destructive=args.allow_destructive
        )

        if args.command == “audit”:
            result = engine.run_audit()

            engine.git.commit_and_push(
                TOUCHED_FILES,
                args.commit,
                args.push,
                args.message
            )

            return 1 if result[“errors”] else 0

        if args.command == “watch”:
            engine.watch()
            return 0

        if args.command == “generate-tests”:
            engine.generate_tests()

        elif args.command == “generate”:
            if args.spec is None:
                parser.error(
                    “generate requires —spec.”
                )

            if not args.spec.is_file():
                parser.error(
                    f”Specification does not exist: {args.spec}”
                )

            specification = load_specification(args.spec)

            engine.generate_from_spec(specification)

        engine.git.commit_and_push(
            TOUCHED_FILES,
            args.commit,
            args.push,
            args.message
        )

        return 0

    except KeyboardInterrupt:
        logging.info(“Automation interrupted.”)
        return 130

    except Exception:
        logging.exception(“Automation engine failed.”)
        return 1


if __name__ == “__main__”:
    sys.exit(main())
