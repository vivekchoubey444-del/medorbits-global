#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL | AFFECTED PYTHON FILE REPAIR ENGINE
# File: .github/workflows/fix-affected-python-files.py
# Version: 1.0.0
#
# PURPOSE
#   Detect and repair affected Python files in a GitHub Actions workspace.
#
# FEATURES
#   - Git changed-file detection
#   - Pull request base comparison
#   - Push event comparison
#   - Workflow-dispatch full scan
#   - Python syntax and AST validation
#   - Unicode normalization
#   - UTF-8 BOM removal
#   - Line-ending normalization
#   - Trailing whitespace cleanup
#   - Black formatting
#   - isort import normalization
#   - Ruff automatic safe fixes
#   - Before/after change reporting
#   - GitHub Actions output integration
#
# SAFETY
#   - Never executes Python project files
#   - Preserves multilingual text
#   - Preserves ZWJ and ZWNJ characters
#   - Skips symlinks and binary files
#   - Skips virtual environments and generated directories
#   - Does not modify dependency files
#   - Does not commit or push changes
#
# =============================================================================

from __future__ import annotations

import argparse
import ast
import difflib
import json
import os
import re
import subprocess
import sys
import tokenize
import unicodedata

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = "1.0.0"

EXCLUDED_DIRECTORIES = {
    ".git",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "__pycache__",
    ".tox",
    ".nox",
    ".mypy_cache",
    ".pytest_cache",
    ".ruff_cache",
    ".idea",
    ".vscode",
    "site-packages",
    "dist",
    "build",
    "coverage",
}

EXCLUDED_FILES = {
    "setup.py",
    "conftest.py",
}

PROTECTED_FILES = {
    "migrations",
    "vendor",
    "generated",
}

PYTHON_SUFFIXES = {
    ".py",
    ".pyi",
}

MAX_FILE_SIZE = 5 * 1024 * 1024

# Unicode characters intentionally converted to portable equivalents.
UNICODE_REPLACEMENTS = {
    "\u2018": "’",
    "\u2019": "’",
    "\u201a": "’",
    "\u201b": "’",
    "\u2032": "’",
    "\u201c": ‘"’,
    "\u201d": ‘"’,
    "\u201e": ‘"’,
    "\u201f": ‘"’,
    "\u2033": ‘"’,
    "\u2013": "-",
    "\u2014": "--",
    "\u2015": "--",
    "\u2212": "-",
    "\u00a0": " ",
    "\u2007": " ",
    "\u202f": " ",
    "\u200b": "",
    "\u2060": "",
    "\ufeff": "",
}

# Keep these characters because they are meaningful in many writing systems.
PRESERVED_FORMAT_CHARACTERS = {
    "\u200c",  # Zero-width non-joiner
    "\u200d",  # Zero-width joiner
}


@dataclass
class FileResult:
    path: str
    status: str
    original_size: int = 0
    final_size: int = 0
    changes: list[str] | None = None
    errors: list[str] | None = None
    warnings: list[str] | None = None

    def __post_init__(self) -> None:
        if self.changes is None:
            self.changes = []

        if self.errors is None:
            self.errors = []

        if self.warnings is None:
            self.warnings = []


class RepairError(Exception):
    """Raised when the repair process cannot safely continue."""


class PythonFileRepairEngine:
    def __init__(
        self,
        root: Path,
        output_directory: Path,
        strict: bool = False,
        check_only: bool = False,
        full_scan: bool = False,
        normalize_unicode: bool = True,
        normalize_whitespace: bool = True,
        run_black: bool = True,
        run_isort: bool = True,
        run_ruff: bool = True,
    ) -> None:
        self.root = root.resolve()
        self.output_directory = output_directory.resolve()

        self.strict = strict
        self.check_only = check_only
        self.full_scan = full_scan

        self.normalize_unicode = normalize_unicode
        self.normalize_whitespace = normalize_whitespace

        self.run_black = run_black
        self.run_isort = run_isort
        self.run_ruff = run_ruff

        self.results: list[FileResult] = []
        self.global_errors: list[str] = []

        self.start_time = datetime.now(timezone.utc)

        self.report_directory = (
            self.output_directory / "python-repair-reports"
        )

    # -------------------------------------------------
    # LOGGING
    # -------------------------------------------------

    @staticmethod
    def log(message: str) -> None:
        print(f"[MEDORBITS-PYTHON-REPAIR] {message}")

    @staticmethod
    def warning(message: str) -> None:
        print(
            f"::warning::{message}",
            file=sys.stderr,
        )

    @staticmethod
    def error(message: str) -> None:
        print(
            f"::error::{message}",
            file=sys.stderr,
        )

    # -------------------------------------------------
    # COMMAND EXECUTION
    # -------------------------------------------------

    def command(
        self,
        arguments: list[str],
        *,
        check: bool = True,
        capture_output: bool = True,
    ) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            arguments,
            cwd=self.root,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=check,
            capture_output=capture_output,
        )

    # -------------------------------------------------
    # GIT DETECTION
    # -------------------------------------------------

    def git_available(self) -> bool:
        try:
            self.command(
                ["git", "rev-parse", "--is-inside-work-tree"]
            )
            return True
        except (subprocess.CalledProcessError, FileNotFoundError):
            return False

    def get_git_changes(self) -> list[Path]:
        if not self.git_available():
            self.log("Git repository not detected; using filesystem scan.")
            return self.discover_python_files()

        event_name = os.getenv("GITHUB_EVENT_NAME", "")
        base_ref = os.getenv("GITHUB_BASE_REF", "")
        before = os.getenv("GITHUB_EVENT_BEFORE", "")

        candidates: set[str] = set()

        try:
            if self.full_scan or event_name == "workflow_dispatch":
                return self.discover_python_files()

            if event_name == "pull_request":
                if not base_ref:
                    self.warning(
                        "GITHUB_BASE_REF is unavailable; using full scan."
                    )
                    return self.discover_python_files()

                base_branch = f"origin/{base_ref}"

                self.command(
                    [
                        "git",
                        "fetch",
                        "--no-tags",
                        "--depth=1",
                        "origin",
                        base_ref,
                    ],
                    check=False,
                )

                result = self.command(
                    [
                        "git",
                        "diff",
                        "--name-only",
                        "--diff-filter=ACMRT",
                        f"{base_branch}...HEAD",
                    ]
                )

            elif event_name == "push" and before and set(before) != {"0"}:
                result = self.command(
                    [
                        "git",
                        "diff",
                        "--name-only",
                        "--diff-filter=ACMRT",
                        before,
                        "HEAD",
                    ],
                    check=False,
                )

                if result.returncode != 0:
                    self.warning(
                        "Push base commit is unavailable; using HEAD diff."
                    )

                    result = self.command(
                        [
                            "git",
                            "diff",
                            "--name-only",
                            "--diff-filter=ACMRT",
                            "HEAD^",
                            "HEAD",
                        ],
                        check=False,
                    )

            else:
                result = self.command(
                    [
                        "git",
                        "diff",
                        "--name-only",
                        "--diff-filter=ACMRT",
                        "HEAD",
                    ],
                    check=False,
                )

            candidates.update(
                line.strip()
                for line in result.stdout.splitlines()
                if line.strip()
            )

            # Include untracked Python files.
            untracked = self.command(
                [
                    "git",
                    "ls-files",
                    "--others",
                    "--exclude-standard",
                ],
                check=False,
            )

            candidates.update(
                line.strip()
                for line in untracked.stdout.splitlines()
                if line.strip()
            )

        except (
            subprocess.CalledProcessError,
            FileNotFoundError,
        ) as exc:
            self.warning(
                f"Git change detection failed: {exc}. Using full scan."
            )
            return self.discover_python_files()

        files: list[Path] = []

        for name in sorted(candidates):
            path = self.safe_path(name)

            if path is not None and self.is_python_file(path):
                files.append(path)

        return files

    # -------------------------------------------------
    # FILE DISCOVERY
    # -------------------------------------------------

    def discover_python_files(self) -> list[Path]:
        files: list[Path] = []

        for path in self.root.rglob("*"):
            if not path.is_file():
                continue

            if not self.is_python_file(path):
                continue

            files.append(path)

        return sorted(set(files))

    def is_python_file(self, path: Path) -> bool:
        if path.suffix.lower() not in PYTHON_SUFFIXES:
            return False

        if path.is_symlink():
            return False

        try:
            relative = path.resolve().relative_to(self.root)
        except ValueError:
            return False

        if any(
            part in EXCLUDED_DIRECTORIES
            for part in relative.parts
        ):
            return False

        if path.name in EXCLUDED_FILES:
            return False

        if any(
            part in PROTECTED_FILES
            for part in relative.parts
        ):
            return False

        return True

    def safe_path(self, name: str) -> Path | None:
        candidate = Path(name)

        if candidate.is_absolute():
            return None

        if ".." in candidate.parts:
            return None

        path = self.root / candidate

        try:
            resolved = path.resolve(strict=True)
            resolved.relative_to(self.root)
        except (ValueError, FileNotFoundError, OSError):
            return None

        if not resolved.is_file():
            return None

        return resolved

    # -------------------------------------------------
    # FILE READING
    # -------------------------------------------------

    def read_python_file(self, path: Path) -> tuple[str, bytes]:
        if path.is_symlink():
            raise RepairError("Symbolic links are not supported.")

        size = path.stat().st_size

        if size > MAX_FILE_SIZE:
            raise RepairError(
                f"File exceeds maximum size of {MAX_FILE_SIZE} bytes."
            )

        raw = path.read_bytes()

        if b"\x00" in raw:
            raise RepairError("Binary or null-byte content detected.")

        try:
            encoding, _ = tokenize.detect_encoding(
                iter(raw.splitlines(keepends=True)).__next__
            )
        except (SyntaxError, UnicodeDecodeError, StopIteration):
            encoding = "utf-8"

        try:
            content = raw.decode(encoding)
        except (UnicodeDecodeError, LookupError) as exc:
            raise RepairError(
                f"Unable to decode Python source safely: {exc}"
            ) from exc

        return content, raw

    # -------------------------------------------------
    # UNICODE NORMALIZATION
    # -------------------------------------------------

    def normalize_unicode_text(self, content: str) -> tuple[str, list[str]]:
        changes: list[str] = []

        if not self.normalize_unicode:
            return content, changes

        original = content

        # Normalize known punctuation and invisible whitespace characters.
        content = "".join(
            UNICODE_REPLACEMENTS.get(character, character)
            for character in content
        )

        # Normalize Unicode canonical representations.
        # NFKC is intentionally not used because it can alter identifiers
        # and compatibility characters in source code.
        content = unicodedata.normalize("NFC", content)

        # Remove unsafe control characters while retaining tabs and newlines.
        filtered: list[str] = []

        for character in content:
            category = unicodedata.category(character)

            if character in PRESERVED_FORMAT_CHARACTERS:
                filtered.append(character)
                continue

            if character in ("\n", "\r", "\t"):
                filtered.append(character)
                continue

            if category == "Cc":
                changes.append("Removed control character.")
                continue

            if category == "Cf":
                changes.append("Removed invisible format character.")
                continue

            filtered.append(character)

        content = "".join(filtered)

        if content != original:
            changes.append("Normalized Unicode content.")

        return content, sorted(set(changes))

    # -------------------------------------------------
    # WHITESPACE NORMALIZATION
    # -------------------------------------------------

    def normalize_whitespace_text(
        self,
        content: str,
    ) -> tuple[str, list[str]]:
        changes: list[str] = []

        if not self.normalize_whitespace:
            return content, changes

        original = content

        content = content.replace("\r\n", "\n").replace("\r", "\n")

        lines = content.split("\n")

        cleaned_lines = [
            line.rstrip(" \t")
            for line in lines
        ]

        content = "\n".join(cleaned_lines)

        # Preserve source line structure but ensure a final newline.
        if content and not content.endswith("\n"):
            content += "\n"

        if content != original:
            changes.append("Normalized line endings and trailing whitespace.")

        return content, changes

    # -------------------------------------------------
    # SYNTAX VALIDATION
    # -------------------------------------------------

    @staticmethod
    def validate_syntax(content: str, filename: str) -> None:
        ast.parse(
            content,
            filename=filename,
            type_comments=True,
        )

    # -------------------------------------------------
    # TOOL AVAILABILITY
    # -------------------------------------------------

    def tool_available(self, tool: str) -> bool:
        try:
            result = self.command(
                [sys.executable, "-m", tool, "--version"],
                check=False,
            )
            return result.returncode == 0
        except (FileNotFoundError, OSError):
            return False

    # -------------------------------------------------
    # FORMATTING
    # -------------------------------------------------

    def run_formatter(
        self,
        tool: str,
        path: Path,
        arguments: list[str],
    ) -> tuple[bool, str]:
        relative = path.relative_to(self.root).as_posix()

        try:
            result = self.command(
                [
                    sys.executable,
                    "-m",
                    tool,
                    *arguments,
                    relative,
                ],
                check=False,
            )

            if result.returncode != 0:
                output = (
                    result.stderr.strip()
                    or result.stdout.strip()
                    or f"{tool} returned exit code {result.returncode}"
                )

                return False, output

            return True, ""

        except (FileNotFoundError, OSError) as exc:
            return False, str(exc)

    def apply_tool_fixes(self, path: Path, changes: list[str]) -> None:
        if self.check_only:
            return

        if self.run_isort and self.tool_available("isort"):
            success, message = self.run_formatter(
                "isort",
                path,
                ["--profile", "black"],
            )

            if success:
                changes.append("Applied isort import ordering.")
            else:
                changes.append(f"isort warning: {message}")

        if self.run_black and self.tool_available("black"):
            success, message = self.run_formatter(
                "black",
                path,
                [],
            )

            if success:
                changes.append("Applied Black formatting.")
            else:
                changes.append(f"Black warning: {message}")

        if self.run_ruff and self.tool_available("ruff"):
            success, message = self.run_formatter(
                "ruff",
                path,
                ["check", "--fix"],
            )

            if success:
                changes.append("Applied Ruff safe automatic fixes.")
            else:
                changes.append(f"Ruff warning: {message}")

    # -------------------------------------------------
    # FILE REPAIR
    # -------------------------------------------------

    def repair_file(self, path: Path) -> FileResult:
        relative = path.relative_to(self.root).as_posix()

        result = FileResult(
            path=relative,
            status="pending",
        )

        try:
            original_text, original_bytes = self.read_python_file(path)

            result.original_size = len(original_bytes)

            normalized_text, unicode_changes = (
                self.normalize_unicode_text(original_text)
            )

            normalized_text, whitespace_changes = (
                self.normalize_whitespace_text(normalized_text)
            )

            changes = unicode_changes + whitespace_changes

            # Validate before applying external formatting tools.
            self.validate_syntax(normalized_text, relative)

            if self.check_only:
                if normalized_text != original_text:
                    changes.append("File requires normalization.")

                result.status = (
                    "would_change" if changes else "clean"
                )

                result.changes = changes
                result.final_size = len(normalized_text.encode("utf-8"))

                return result

            # Write normalized text only if required.
            if normalized_text != original_text:
                path.write_text(
                    normalized_text,
                    encoding="utf-8",
                    newline="",
                )

            self.apply_tool_fixes(path, changes)

            # Validate final file after formatting and automatic fixes.
            final_text = path.read_text(encoding="utf-8")

            self.validate_syntax(final_text, relative)

            result.final_size = path.stat().st_size
            result.changes = sorted(set(changes))

            result.status = (
                "modified" if result.changes else "clean"
            )

        except (
            RepairError,
            SyntaxError,
            UnicodeError,
            OSError,
            subprocess.SubprocessError,
        ) as exc:
            result.status = "failed"
            result.errors.append(str(exc))

            self.error(f"{relative}: {exc}")

        return result

    # -------------------------------------------------
    # REPORTING
    # -------------------------------------------------

    def create_report(self) -> dict[str, Any]:
        counts: dict[str, int] = {}

        for result in self.results:
            counts[result.status] = counts.get(result.status, 0) + 1

        failed = counts.get("failed", 0)

        modified = (
            counts.get("modified", 0)
            + counts.get("would_change", 0)
        )

        report = {
            "project": "MedOrbits",
            "engine": "Affected Python File Repair Engine",
            "version": VERSION,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "started_at": self.start_time.isoformat(),
            "root": str(self.root),
            "mode": "check" if self.check_only else "repair",
            "strict": self.strict,
            "summary": {
                "total_files": len(self.results),
                "modified_files": modified,
                "clean_files": counts.get("clean", 0),
                "failed_files": failed,
            },
            "files": [
                asdict(result)
                for result in self.results
            ],
            "global_errors": self.global_errors,
        }

        return report

    def save_reports(self) -> None:
        self.report_directory.mkdir(
            parents=True,
            exist_ok=True,
        )

        report = self.create_report()

        json_path = (
            self.report_directory / "python-repair-report.json"
        )

        markdown_path = (
            self.report_directory / "python-repair-report.md"
        )

        json_path.write_text(
            json.dumps(report, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )

        summary = report["summary"]

        lines = [
            "# MedOrbits Python Repair Report",
            "",
            f"**Version:** {VERSION}",
            f"**Mode:** {report[‘mode’]}",
            f"**Generated:** {report[‘generated_at’]}",
            "",
            "## Summary",
            "",
            "| Metric | Value |",
            "|--|--:|",
            f"| Total files | {summary[‘total_files’]} |",
            f"| Modified or requiring changes | {summary[‘modified_files’]} |",
            f"| Clean files | {summary[‘clean_files’]} |",
            f"| Failed files | {summary[‘failed_files’]} |",
            "",
            "## File Results",
            "",
            "| File | Status | Changes | Errors |",
            "|--|--|--|--|",
        ]

        for item in report["files"]:
            changes = "; ".join(item["changes"] or [])
            errors = "; ".join(item["errors"] or [])

            lines.append(
                f"| `{item[‘path’]}` | {item[‘status’]} "
                f"| {changes or ‘-‘} | {errors or ‘-‘} |"
            )

        if self.global_errors:
            lines.extend([
                "",
                "## Global Errors",
                "",
            ])

            lines.extend(
                f"- {error}"
                for error in self.global_errors
            )

        markdown_path.write_text(
            "\n".join(lines) + "\n",
            encoding="utf-8",
        )

        self.log(f"JSON report: {json_path}")
        self.log(f"Markdown report: {markdown_path}")

        github_output = os.getenv("GITHUB_OUTPUT")

        if github_output:
            with open(
                github_output,
                "a",
                encoding="utf-8",
            ) as stream:
                stream.write(
                    f"total_files={summary[‘total_files’]}\n"
                )
                stream.write(
                    f"modified_files={summary[‘modified_files’]}\n"
                )
                stream.write(
                    f"failed_files={summary[‘failed_files’]}\n"
                )
                stream.write(
                    f"report={json_path.as_posix()}\n"
                )

    # -------------------------------------------------
    # EXECUTION
    # -------------------------------------------------

    def run(self) -> int:
        self.log(f"Starting repair engine v{VERSION}.")
        self.log(f"Project root: {self.root}")

        if not self.root.is_dir():
            self.error("Project root does not exist.")
            return 2

        files = self.get_git_changes()

        self.log(f"Python files selected: {len(files)}")

        for path in files:
            self.log(
                f"Processing: {path.relative_to(self.root).as_posix()}"
            )

            result = self.repair_file(path)

            self.results.append(result)

            if result.status == "modified":
                self.log(f"Modified: {result.path}")

            elif result.status == "would_change":
                self.log(f"Requires changes: {result.path}")

            elif result.status == "failed":
                self.error(f"Failed: {result.path}")

        self.save_reports()

        report = self.create_report()
        summary = report["summary"]

        self.log("Repair process completed.")
        self.log(f"Total files: {summary[‘total_files’]}")
        self.log(f"Modified files: {summary[‘modified_files’]}")
        self.log(f"Clean files: {summary[‘clean_files’]}")
        self.log(f"Failed files: {summary[‘failed_files’]}")

        if summary["failed_files"] > 0:
            return 1

        if self.strict and self.check_only:
            if summary["modified_files"] > 0:
                self.error(
                    "Strict check failed: files require normalization."
                )
                return 1

        return 0


# =============================================================================
# COMMAND LINE INTERFACE
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits affected Python file repair and validation engine."
        )
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Project root directory.",
    )

    parser.add_argument(
        "--output",
        default=".",
        help="Report output directory.",
    )

    parser.add_argument(
        "--full-scan",
        action="store_true",
        help="Scan all eligible Python files.",
    )

    parser.add_argument(
        "--check",
        action="store_true",
        help="Check files without modifying them.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Fail if check-only mode detects files requiring changes.",
    )

    parser.add_argument(
        "--no-unicode",
        action="store_true",
        help="Disable Unicode normalization.",
    )

    parser.add_argument(
        "--no-whitespace",
        action="store_true",
        help="Disable whitespace normalization.",
    )

    parser.add_argument(
        "--no-black",
        action="store_true",
        help="Disable Black formatting.",
    )

    parser.add_argument(
        "--no-isort",
        action="store_true",
        help="Disable isort import normalization.",
    )

    parser.add_argument(
        "--no-ruff",
        action="store_true",
        help="Disable Ruff automatic fixes.",
    )

    return parser.parse_args()


def main() -> int:
    arguments = parse_arguments()

    engine = PythonFileRepairEngine(
        root=Path(arguments.root),
        output_directory=Path(arguments.output),
        strict=arguments.strict,
        check_only=arguments.check,
        full_scan=arguments.full_scan,
        normalize_unicode=not arguments.no_unicode,
        normalize_whitespace=not arguments.no_whitespace,
        run_black=not arguments.no_black,
        run_isort=not arguments.no_isort,
        run_ruff=not arguments.no_ruff,
    )

    return engine.run()


if __name__ == "__main__":
    raise SystemExit(main())
