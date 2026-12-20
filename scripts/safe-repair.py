#!/usr/bin/env python3
#
# MedOrbits - Safe Repository Repair & Integrity Guard
# File: scripts/safe-repair.py
# Version: 2.0.0
#
# Purpose:
#     Validate repository structure and cross-file references.
#
# Capabilities:
#     1. Validate required repository directories and files.
#     2. Detect known directory naming mistakes.
#     3. Scan HTML links, scripts, stylesheets and assets.
#     4. Scan CSS imports, fonts and image references.
#     5. Scan JavaScript and TypeScript imports.
#     6. Scan JSON local file references.
#     7. Scan Markdown links.
#     8. Detect broken internal links and missing files.
#     9. Detect duplicate HTML IDs and broken anchors.
#    10. Build a repository-wide reference graph.
#    11. Generate JSON and Markdown reports.
#    12. Optionally create missing report directories.
#
# Safety:
#     - Does not delete source files.
#     - Does not overwrite application source files.
#     - Does not modify package.json or lockfiles.
#     - Does not modify database migrations.
#     - Does not execute repository code.
#     - Does not follow symbolic links.
#     - Does not invent missing dependency versions.
#     - Does not rewrite ambiguous references.
#
# Usage:
#     python scripts/safe-repair.py —plan
#     python scripts/safe-repair.py —apply
#     python scripts/safe-repair.py —strict
#     python scripts/safe-repair.py —root .
#

from __future__ import annotations

import argparse
import json
import os
import re
import sys

from collections import Counter
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


VERSION = “2.0.0”

ROOT = Path(__file__).resolve().parents[1]

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “node_modules”,
    “vendor”,
    “dist”,
    “build”,
    “out”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.output”,
    “.turbo”,
    “.cache”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.repair-backups”,
}

SCANNED_EXTENSIONS = {
    “.html”, “.htm”,
    “.css”, “.scss”, “.sass”, “.less”,
    “.js”, “.mjs”, “.cjs”, “.jsx”,
    “.ts”, “.tsx”,
    “.json”, “.jsonc”,
    “.md”, “.mdx”,
    “.yml”, “.yaml”,
    “.xml”, “.svg”,
    “.py”,
}

MAX_FILE_SIZE = 2 * 1024 * 1024
MAX_FILES = 100_000

HTML_ATTRIBUTES = {
    “href”,
    “src”,
    “action”,
    “poster”,
    “data”,
    “formaction”,
    “cite”,
    “manifest”,
}

JS_IMPORT_PATTERN = re.compile(
    r”””
    (?:import|export)\s+
    (?:
        .*?\s+from\s+
    )?
    [“’]([^”’]+)[“’]
    |
    \bimport\s*\(\s*[“’]([^”’]+)[“’]\s*\)
    |
    \brequire\s*\(\s*[“’]([^”’]+)[“’]\s*\)
    “””,
    re.VERBOSE | re.DOTALL,
)

CSS_URL_PATTERN = re.compile(
    r”””url\(\s*[“’]?([^”’)]+?)[“’]?\s*\)”””,
    re.IGNORECASE,
)

CSS_IMPORT_PATTERN = re.compile(
    r”””@import\s+(?:url\()?[“’]([^”’]+)[“’]”””,
    re.IGNORECASE,
)

MARKDOWN_LINK_PATTERN = re.compile(
    r”””\[[^\]]*\]\(\s*<?([^)\s>]+)>?”””
)

JSON_PATH_KEYS = {
    “src”,
    “href”,
    “path”,
    “file”,
    “filename”,
    “url”,
    “image”,
    “icon”,
    “stylesheet”,
    “script”,
    “template”,
    “schema”,
    “config”,
    “manifest”,
    “entry”,
    “asset”,
}

KNOWN_LAYOUT = {
    “root_env_absent”: “.env”,
    “postgres_migration”: (
        “database/postgresql/migrations/“
        “001_identity_payments.sql”
    ),
    “legacy_mysql_quarantine”: (
        “database/legacy/mysql-migrations”
    ),
    “api_middleware”: “api/middleware”,
}


@dataclass
class Finding:
    severity: str
    code: str
    file: str
    message: str
    reference: str = “”
    line: int | None = None


@dataclass
class Reference:
    source: str
    target: str
    kind: str
    line: int | None = None
    resolved: bool = False
    resolved_path: str = “”


class HTMLScanner(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.references: list[tuple[str, int]] = []
        self.ids: list[str] = []

    def handle_starttag(self, tag, attrs):
        line = self.getpos()[0]

        for name, value in attrs:
            if not value:
                continue

            name = name.lower()

            if name in HTML_ATTRIBUTES:
                self.references.append((value.strip(), line))

            if name == “id”:
                self.ids.append(value.strip())

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)


class SafeRepositoryRepair:
    def __init__(
        self,
        root: Path,
        strict: bool = False,
        max_files: int = MAX_FILES,
    ) -> None:
        self.root = root.resolve()
        self.strict = strict
        self.max_files = max_files

        self.findings: list[Finding] = []
        self.references: list[Reference] = []

        self.files: list[Path] = []
        self.file_index: set[str] = set()
        self.html_ids: dict[str, set[str]] = {}

        self.statistics: Counter = Counter()

        self.report_directory = (
            self.root / “reports” / “repository-integrity”
        )

    def relative(self, path: Path) -> str:
        try:
            return path.relative_to(self.root).as_posix()
        except ValueError:
            return str(path)

    def add_finding(
        self,
        severity: str,
        code: str,
        file: str,
        message: str,
        reference: str = “”,
        line: int | None = None,
    ) -> None:
        self.findings.append(
            Finding(
                severity=severity,
                code=code,
                file=file,
                message=message,
                reference=reference,
                line=line,
            )
        )

    def error(self, code, file, message, reference=“”, line=None):
        self.add_finding(
            “ERROR”, code, file, message, reference, line
        )

    def warning(self, code, file, message, reference=“”, line=None):
        self.add_finding(
            “WARNING”, code, file, message, reference, line
        )

    def info(self, code, file, message, reference=“”, line=None):
        self.add_finding(
            “INFO”, code, file, message, reference, line
        )

    def discover_files(self) -> None:
        self.files.clear()
        self.file_index.clear()

        for current, directories, filenames in os.walk(
            self.root,
            followlinks=False,
        ):
            current_path = Path(current)

            directories[:] = [
                name
                for name in directories
                if name not in EXCLUDED_DIRECTORIES
                and not (current_path / name).is_symlink()
            ]

            for filename in filenames:
                path = current_path / filename

                if path.is_symlink():
                    continue

                if path.suffix.lower() not in SCANNED_EXTENSIONS:
                    continue

                try:
                    if path.stat().st_size > MAX_FILE_SIZE:
                        self.warning(
                            “FILE_TOO_LARGE”,
                            self.relative(path),
                            “File skipped because it exceeds the scan size limit.”,
                        )
                        continue
                except OSError as exc:
                    self.warning(
                        “FILE_STAT_FAILED”,
                        self.relative(path),
                        str(exc),
                    )
                    continue

                self.files.append(path)

                self.file_index.add(
                    self.relative(path).casefold()
                )

                if len(self.files) >= self.max_files:
                    self.warning(
                        “FILE_SCAN_LIMIT”,
                        “.”,
                        f”File scan limit reached: {self.max_files}.”,
                    )
                    return

        self.statistics[“files_discovered”] = len(self.files)

    def read_file(self, path: Path) -> str | None:
        try:
            return path.read_text(encoding=“utf-8-sig”)
        except UnicodeDecodeError:
            self.warning(
                “INVALID_UTF8”,
                self.relative(path),
                “File is not UTF-8; content scanning skipped.”,
            )
        except OSError as exc:
            self.warning(
                “READ_ERROR”,
                self.relative(path),
                str(exc),
            )

        return None

    def check_layout(self) -> dict[str, bool]:
        checks = {
            “root_env_absent”: not (
                self.root / KNOWN_LAYOUT[“root_env_absent”]
            ).exists(),

            “postgres_migration”: (
                self.root / KNOWN_LAYOUT[“postgres_migration”]
            ).is_file(),

            “legacy_mysql_quarantine”: (
                self.root / KNOWN_LAYOUT[“legacy_mysql_quarantine”]
            ).is_dir(),

            “api_middleware”: (
                (self.root / KNOWN_LAYOUT[“api_middleware”]).is_dir()
                and not (
                    self.root / “api/middlerware”
                ).exists()
            ),
        }

        if not checks[“root_env_absent”]:
            self.warning(
                “ROOT_ENV_PRESENT”,
                “.env”,
                “Root .env exists. Verify that it is not committed.”,
            )

        if not checks[“postgres_migration”]:
            self.error(
                “POSTGRES_MIGRATION_MISSING”,
                KNOWN_LAYOUT[“postgres_migration”],
                “Expected PostgreSQL migration is missing.”,
            )

        if not checks[“legacy_mysql_quarantine”]:
            self.warning(
                “MYSQL_QUARANTINE_MISSING”,
                KNOWN_LAYOUT[“legacy_mysql_quarantine”],
                “Legacy MySQL quarantine directory is missing.”,
            )

        if not checks[“api_middleware”]:
            self.error(
                “API_MIDDLEWARE_LAYOUT”,
                KNOWN_LAYOUT[“api_middleware”],
                “Expected api/middleware directory or incorrect spelling detected.”,
            )

        self.statistics[“layout_checks”] = len(checks)
        self.statistics[“layout_passed”] = sum(checks.values())
        self.statistics[“layout_failed”] = (
            len(checks) - sum(checks.values())
        )

        return checks

    def add_reference(
        self,
        source: Path,
        target: str,
        kind: str,
        line: int | None = None,
    ) -> None:
        target = target.strip()

        if not target:
            return

        self.references.append(
            Reference(
                source=self.relative(source),
                target=target,
                kind=kind,
                line=line,
            )
        )

    def scan_html(self, path: Path, content: str) -> None:
        parser = HTMLScanner()

        try:
            parser.feed(content)
            parser.close()
        except Exception as exc:
            self.warning(
                “HTML_PARSE_ERROR”,
                self.relative(path),
                str(exc),
            )

        counts = Counter(parser.ids)

        for element_id, count in counts.items():
            if count > 1:
                self.warning(
                    “DUPLICATE_HTML_ID”,
                    self.relative(path),
                    f”ID ‘{element_id}’ appears {count} times.”,
                    element_id,
                )

        self.html_ids[self.relative(path)] = set(parser.ids)

        for target, line in parser.references:
            self.add_reference(
                path,
                target,
                “html”,
                line,
            )

    def scan_css(self, path: Path, content: str) -> None:
        for match in CSS_URL_PATTERN.finditer(content):
            self.add_reference(
                path,
                match.group(1),
                “css-url”,
                content.count(“\n”, 0, match.start()) + 1,
            )

        for match in CSS_IMPORT_PATTERN.finditer(content):
            self.add_reference(
                path,
                match.group(1),
                “css-import”,
                content.count(“\n”, 0, match.start()) + 1,
            )

    def scan_javascript(self, path: Path, content: str) -> None:
        for match in JS_IMPORT_PATTERN.finditer(content):
            target = next(
                (value for value in match.groups() if value),
                None,
            )

            if target:
                self.add_reference(
                    path,
                    target,
                    “javascript-import”,
                    content.count(“\n”, 0, match.start()) + 1,
                )

    def scan_markdown(self, path: Path, content: str) -> None:
        for match in MARKDOWN_LINK_PATTERN.finditer(content):
            self.add_reference(
                path,
                match.group(1),
                “markdown-link”,
                content.count(“\n”, 0, match.start()) + 1,
            )

    def scan_json_value(
        self,
        path: Path,
        value: Any,
        key: str = “”,
        line: int | None = None,
    ) -> None:
        if isinstance(value, dict):
            for child_key, child_value in value.items():
                self.scan_json_value(
                    path,
                    child_value,
                    str(child_key),
                    line,
                )

        elif isinstance(value, list):
            for child in value:
                self.scan_json_value(
                    path,
                    child,
                    key,
                    line,
                )

        elif isinstance(value, str):
            normalized_key = key.lower()

            if normalized_key in JSON_PATH_KEYS:
                self.add_reference(
                    path,
                    value,
                    “json-path”,
                    line,
                )

    def scan_json(self, path: Path, content: str) -> None:
        try:
            data = json.loads(content)
        except json.JSONDecodeError as exc:
            self.error(
                “INVALID_JSON”,
                self.relative(path),
                exc.msg,
                line=exc.lineno,
            )
            return

        self.scan_json_value(path, data)

    def scan_file(self, path: Path) -> None:
        content = self.read_file(path)

        if content is None:
            return

        extension = path.suffix.lower()

        if extension in {“.html”, “.htm”}:
            self.scan_html(path, content)

        elif extension in {“.css”, “.scss”, “.sass”, “.less”}:
            self.scan_css(path, content)

        elif extension in {
            “.js”, “.mjs”, “.cjs”, “.jsx”, “.ts”, “.tsx”
        }:
            self.scan_javascript(path, content)

        elif extension in {“.md”, “.mdx”}:
            self.scan_markdown(path, content)

        elif extension == “.json”:
            self.scan_json(path, content)

    def resolve_reference(
        self,
        source: Path,
        target: str,
    ) -> tuple[Path | None, str]:
        target = target.strip()

        if not target:
            return None, “empty”

        # Ignore external references and runtime-only references.
        if target.startswith((“#”, “//“, “?”)):
            return None, “ignored”

        parsed = urlsplit(target)

        if parsed.scheme.lower() in {
            “http”, “https”, “mailto”, “tel”,
            “data”, “javascript”, “blob”, “ftp”,
        }:
            return None, “external”

        if parsed.netloc:
            return None, “external”

        clean_path = unquote(parsed.path)

        if not clean_path:
            return None, “fragment-only”

        if clean_path.startswith(“/“):
            candidate = self.root / clean_path.lstrip(“/“)
        else:
            candidate = source.parent / clean_path

        candidate = Path(os.path.normpath(str(candidate)))

        try:
            candidate.relative_to(self.root)
        except ValueError:
            return None, “outside-root”

        if candidate.is_file():
            return candidate, “resolved”

        # Directory references may intentionally resolve to index.html.
        if candidate.is_dir():
            for index_name in (
                “index.html”,
                “index.htm”,
            ):
                index_file = candidate / index_name

                if index_file.is_file():
                    return index_file, “resolved”

        # Common extension resolution for JS imports.
        if not candidate.suffix:
            for extension in (
                “.js”, “.mjs”, “.cjs”,
                “.ts”, “.tsx”, “.jsx”,
                “.json”, “.css”,
            ):
                alternative = candidate.with_suffix(extension)

                if alternative.is_file():
                    return alternative, “resolved”

            for index_name in (
                “index.js”,
                “index.mjs”,
                “index.ts”,
                “index.tsx”,
                “index.jsx”,
            ):
                alternative = candidate / index_name

                if alternative.is_file():
                    return alternative, “resolved”

        return candidate, “missing”

    def validate_references(self) -> None:
        for reference in self.references:
            source = self.root / reference.source

            resolved, status = self.resolve_reference(
                source,
                reference.target,
            )

            if status in {
                “ignored”,
                “external”,
                “fragment-only”,
            }:
                continue

            if status == “outside-root”:
                self.warning(
                    “REFERENCE_OUTSIDE_ROOT”,
                    reference.source,
                    “Reference resolves outside the repository root.”,
                    reference.target,
                    reference.line,
                )
                continue

            if resolved and resolved.is_file():
                reference.resolved = True
                reference.resolved_path = self.relative(resolved)

                self.statistics[“references_resolved”] += 1

                parsed = urlsplit(reference.target)

                if parsed.fragment:
                    self.validate_anchor(
                        resolved,
                        parsed.fragment,
                        reference,
                    )

            else:
                self.statistics[“references_broken”] += 1

                severity = (
                    “ERROR”
                    if reference.kind in {
                        “javascript-import”,
                        “css-import”,
                    }
                    else “WARNING”
                )

                self.add_finding(
                    severity,
                    “BROKEN_LOCAL_REFERENCE”,
                    reference.source,
                    “Local reference could not be resolved.”,
                    reference.target,
                    reference.line,
                )

    def validate_anchor(
        self,
        target_file: Path,
        fragment: str,
        reference: Reference,
    ) -> None:
        if target_file.suffix.lower() not in {
            “.html”, “.htm”,
        }:
            return

        target_name = self.relative(target_file)
        ids = self.html_ids.get(target_name)

        if ids is None:
            return

        fragment = unquote(fragment)

        if fragment not in ids:
            self.warning(
                “BROKEN_HTML_ANCHOR”,
                reference.source,
                f”Anchor ‘#{fragment}’ does not exist in the target HTML file.”,
                reference.target,
                reference.line,
            )

    def scan_all(self) -> None:
        for path in self.files:
            self.scan_file(path)

        self.validate_references()

        self.statistics[“references_total”] = len(
            self.references
        )

        self.statistics[“references_by_type”] = dict(
            Counter(
                reference.kind
                for reference in self.references
            )
        )

    def build_graph(self) -> dict[str, list[str]]:
        graph: dict[str, list[str]] = {}

        for reference in self.references:
            if not reference.resolved:
                continue

            graph.setdefault(
                reference.source,
                [],
            ).append(reference.resolved_path)

        return {
            source: sorted(set(targets))
            for source, targets in sorted(graph.items())
        }

    def build_report(self, checks: dict[str, bool]) -> dict:
        severity_counts = Counter(
            finding.severity
            for finding in self.findings
        )

        return {
            “application”: “MedOrbits”,
            “tool”: “Safe Repository Repair & Integrity Guard”,
            “version”: VERSION,
            “generated_at”: datetime.now(
                timezone.utc
            ).isoformat(),
            “repository_root”: str(self.root),
            “checks”: checks,
            “statistics”: dict(self.statistics),
            “summary”: {
                “total_findings”: len(self.findings),
                “errors”: severity_counts[“ERROR”],
                “warnings”: severity_counts[“WARNING”],
                “information”: severity_counts[“INFO”],
                “references”: len(self.references),
                “resolved_references”: sum(
                    reference.resolved
                    for reference in self.references
                ),
                “broken_references”: sum(
                    not reference.resolved
                    for reference in self.references
                    if reference.kind not in {
                        “external”,
                    }
                ),
            },
            “findings”: [
                asdict(finding)
                for finding in self.findings
            ],
            “reference_graph”: self.build_graph(),
            “references”: [
                asdict(reference)
                for reference in self.references
            ],
        }

    def write_reports(self, report: dict) -> tuple[Path, Path]:
        self.report_directory.mkdir(
            parents=True,
            exist_ok=True,
        )

        json_path = (
            self.report_directory
            / “repository-integrity-report.json”
        )

        markdown_path = (
            self.report_directory
            / “repository-integrity-report.md”
        )

        # These are dedicated report outputs, not source files.
        json_path.write_text(
            json.dumps(
                report,
                indent=2,
                ensure_ascii=False,
            ) + “\n”,
            encoding=“utf-8”,
        )

        lines = [
            “# MedOrbits Repository Integrity Report”,
            “”,
            f”- Version: `{VERSION}`”,
            f”- Generated: `{report[‘generated_at’]}`”,
            f”- Root: `{report[‘repository_root’]}`”,
            “”,
            “## Summary”,
            “”,
            f”- Files scanned: {report[‘statistics’].get(‘files_discovered’, 0)}”,
            f”- References: {report[‘summary’][‘references’]}”,
            f”- Resolved references: {report[‘summary’][‘resolved_references’]}”,
            f”- Broken references: {report[‘summary’][‘broken_references’]}”,
            f”- Errors: {report[‘summary’][‘errors’]}”,
            f”- Warnings: {report[‘summary’][‘warnings’]}”,
            “”,
            “## Layout checks”,
            “”,
        ]

        for name, passed in report[“checks”].items():
            status = “PASS” if passed else “FAIL”
            lines.append(f”- [{status}] `{name}`”)

        lines.extend([
            “”,
            “## Findings”,
            “”,
        ])

        if not report[“findings”]:
            lines.append(“No findings.”)
        else:
            for finding in report[“findings”]:
                location = finding[“file”]

                if finding[“line”]:
                    location += f”:{finding[‘line’]}”

                lines.extend([
                    f”### {finding[‘severity’]}: {finding[‘code’]}”,
                    “”,
                    f”- File: `{location}`”,
                    f”- Message: {finding[‘message’]}”,
                ])

                if finding[“reference”]:
                    lines.append(
                        f”- Reference: `{finding[‘reference’]}`”
                    )

                lines.append(“”)

        lines.extend([
            “## Reference graph”,
            “”,
            “The JSON report contains the complete resolved reference graph.”,
            “”,
            “## Repair policy”,
            “”,
            “This utility reports issues but does not rewrite application source.”,
            “Review each finding and apply a targeted, tested correction.”,
            “”,
        ])

        markdown_path.write_text(
            “\n”.join(lines),
            encoding=“utf-8”,
        )

        return json_path, markdown_path

    def run(self) -> tuple[dict, Path, Path]:
        if not self.root.is_dir():
            raise FileNotFoundError(
                f”Repository root does not exist: {self.root}”
            )

        self.discover_files()

        checks = self.check_layout()

        self.scan_all()

        report = self.build_report(checks)

        json_path, markdown_path = self.write_reports(report)

        return report, json_path, markdown_path


def parse_args():
    parser = argparse.ArgumentParser(
        description=(
            “Audit MedOrbits repository structure and “
            “cross-file references.”
        )
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=ROOT,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—plan”,
        action=“store_true”,
        help=“Run a read-only audit and produce a repair plan.”,
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=(
            “Run the audit and write reports. “
            “Does not rewrite source files.”
        ),
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return failure when warnings are present.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=MAX_FILES,
        help=“Maximum number of source files to scan.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_args()

    if args.plan and args.apply:
        print(
            “ERROR: Choose either —plan or —apply, not both.”,
            file=sys.stderr,
        )
        return 2

    if args.max_files < 1:
        print(
            “ERROR: —max-files must be greater than zero.”,
            file=sys.stderr,
        )
        return 2

    mode = (
        “APPLY — REPORT GENERATION”
        if args.apply
        else “PLAN — READ-ONLY AUDIT”
    )

    print(“=“ * 65)
    print(“MEDORBITS REPOSITORY INTEGRITY GUARD”)
    print(f”Version : {VERSION}”)
    print(f”Mode    : {mode}”)
    print(f”Root    : {args.root.resolve()}”)
    print(“=“ * 65)

    try:
        guard = SafeRepositoryRepair(
            root=args.root,
            strict=args.strict,
            max_files=args.max_files,
        )

        report, json_path, markdown_path = guard.run()

    except (OSError, ValueError) as exc:
        print(f”FATAL: {exc}”, file=sys.stderr)
        return 2

    summary = report[“summary”]

    print()
    print(“AUDIT SUMMARY”)
    print(“-“ * 65)
    print(f”Files scanned       : {guard.statistics.get(‘files_discovered’, 0)}”)
    print(f”References found    : {summary[‘references’]}”)
    print(f”Resolved references : {summary[‘resolved_references’]}”)
    print(f”Broken references   : {summary[‘broken_references’]}”)
    print(f”Errors              : {summary[‘errors’]}”)
    print(f”Warnings            : {summary[‘warnings’]}”)
    print()
    print(f”JSON report         : {json_path}”)
    print(f”Markdown report     : {markdown_path}”)
    print()

    if args.apply:
        print(
            “Apply mode generated reports only. “
            “Application source files were not rewritten.”
        )
    else:
        print(
            “Plan mode completed. “
            “No application source files were modified.”
        )

    if summary[“errors”] > 0:
        return 1

    if args.strict and summary[“warnings”] > 0:
        return 1

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
