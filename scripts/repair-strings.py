#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# File: scripts/repair-strings.py
# Version: 4.0.0
#
# PURPOSE
#   Automated repository-wide file repair, reference resolution,
#   related-file connection, dependency discovery and maintenance.
#
# FEATURES
#   - Repository-wide read/write and file discovery
#   - Broken string and reference detection
#   - HTML, CSS, JS, JSON, Python and Markdown repair
#   - Internal link and asset reference resolution
#   - Related page and supporting-file connections
#   - Missing supporting-file generation
#   - CSS and JavaScript dependency connection
#   - JSON data reference connection
#   - Navigation and sitemap integration
#   - File relationship index generation
#   - Automated reports
#   - Continuous watch mode
#   - Automatic scheduled execution
#
# REQUIREMENTS
#   Python >= 3.12
#   Standard library only
# =============================================================================

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import logging
import os
import re
import signal
import sys
import time

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from html import escape
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


VERSION = “4.0.0”
ROOT = Path(__file__).resolve().parent.parent

DEFAULT_REPORT = ROOT / “reports” / “string-repair-report.json”
DEFAULT_INDEX = ROOT / “data” / “file-relationships.json”

SUPPORTED_EXTENSIONS = {
    “.html”, “.htm”, “.css”, “.js”, “.mjs”, “.cjs”,
    “.json”, “.py”, “.md”, “.xml”, “.yaml”, “.yml”,
    “.svg”, “.txt”, “.ts”, “.tsx”, “.jsx”, “.scss”,
}

IGNORED_DIRECTORIES = {
    “.git”, “.github”, “.next”, “.vite”, “.cache”,
    “node_modules”, “__pycache__”, “.venv”, “venv”,
    “dist”, “build”, “coverage”, “.pytest_cache”,
}

IGNORED_FILES = {
    “.DS_Store”,
    “package-lock.json”,
    “pnpm-lock.yaml”,
    “yarn.lock”,
}

LOG = logging.getLogger(“medorbits.string-repair”)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256(content: str) -> str:
    return hashlib.sha256(content.encode(“utf-8”)).hexdigest()


def relative(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def inside_root(path: Path) -> bool:
    try:
        path.resolve().relative_to(ROOT)
        return True
    except ValueError:
        return False


def safe_path(value: str | Path) -> Path:
    candidate = Path(value)

    if not candidate.is_absolute():
        candidate = ROOT / candidate

    candidate = candidate.resolve()

    if not inside_root(candidate):
        raise ValueError(f”Path is outside repository: {value}”)

    return candidate


def read_text(path: Path) -> str:
    return path.read_text(encoding=“utf-8-sig”, errors=“replace”)


def write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    temporary = path.with_name(path.name + “.repair-tmp”)

    temporary.write_text(
        content,
        encoding=“utf-8”,
        newline=“\n”,
    )

    os.replace(temporary, path)


def write_json(path: Path, data: Any) -> None:
    write_text(
        path,
        json.dumps(data, indent=2, ensure_ascii=False) + “\n”,
    )


@dataclass
class RepairReport:
    started_at: str = field(default_factory=utc_now)
    finished_at: str | None = None

    scanned: int = 0
    repaired: int = 0
    unchanged: int = 0
    created: int = 0
    connected: int = 0
    missing: int = 0
    errors: int = 0

    findings: list[dict[str, Any]] = field(default_factory=list)

    def add(
        self,
        action: str,
        path: str,
        message: str,
        **extra: Any,
    ) -> None:
        self.findings.append({
            “timestamp”: utc_now(),
            “action”: action,
            “path”: path,
            “message”: message,
            **extra,
        })

    def finish(self) -> None:
        self.finished_at = utc_now()

    def to_dict(self) -> dict[str, Any]:
        return {
            “version”: VERSION,
            “repository”: str(ROOT),
            “started_at”: self.started_at,
            “finished_at”: self.finished_at,
            “summary”: {
                “scanned”: self.scanned,
                “repaired”: self.repaired,
                “unchanged”: self.unchanged,
                “created”: self.created,
                “connected”: self.connected,
                “missing”: self.missing,
                “errors”: self.errors,
            },
            “findings”: self.findings,
        }


@dataclass
class FileRecord:
    path: Path
    relative_path: str
    extension: str
    content: str
    digest: str


class Repository:
    def __init__(self, root: Path):
        self.root = root
        self.files: dict[str, FileRecord] = {}
        self.by_name: dict[str, list[str]] = defaultdict(list)
        self.by_stem: dict[str, list[str]] = defaultdict(list)
        self.report = RepairReport()

    def discover(self) -> None:
        self.files.clear()
        self.by_name.clear()
        self.by_stem.clear()

        for directory, dirs, filenames in os.walk(
            self.root,
            followlinks=False,
        ):
            current = Path(directory)

            dirs[:] = [
                name for name in dirs
                if name not in IGNORED_DIRECTORIES
                and not name.startswith(“.”)
                and not (current / name).is_symlink()
            ]

            for filename in filenames:
                if filename in IGNORED_FILES:
                    continue

                path = current / filename

                if path.is_symlink() or not path.is_file():
                    continue

                if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                    continue

                try:
                    content = read_text(path)
                    rel = relative(path)

                    record = FileRecord(
                        path=path,
                        relative_path=rel,
                        extension=path.suffix.lower(),
                        content=content,
                        digest=sha256(content),
                    )

                    self.files[rel] = record
                    self.by_name[path.name.lower()].append(rel)
                    self.by_stem[path.stem.lower()].append(rel)

                except (OSError, UnicodeError) as exc:
                    self.report.errors += 1
                    self.report.add(
                        “read_error”,
                        str(path),
                        str(exc),
                    )

        self.report.scanned = len(self.files)

    def resolve_reference(
        self,
        source: Path,
        reference: str,
    ) -> Path | None:
        reference = unquote(reference.strip())

        if not reference:
            return None

        if reference.startswith((
            “#”, “data:”, “mailto:”, “tel:”,
            “javascript:”, “blob:”,
        )):
            return None

        parsed = urlsplit(reference)

        if parsed.scheme or parsed.netloc:
            return None

        clean = parsed.path

        if not clean:
            return None

        if clean.startswith(“/“):
            candidate = self.root / clean.lstrip(“/“)
        else:
            candidate = source.parent / clean

        try:
            candidate = candidate.resolve()
        except OSError:
            return None

        if not inside_root(candidate):
            return None

        if candidate.is_file():
            return candidate

        # Directory references may resolve to an index page.
        if candidate.is_dir():
            for name in (“index.html”, “index.htm”):
                index = candidate / name
                if index.is_file():
                    return index

        return None

    def find_related(
        self,
        source: Path,
        stem: str,
    ) -> list[str]:
        stem = stem.lower()

        matches = self.by_stem.get(stem, [])

        return [
            item for item in matches
            if item != relative(source)
        ]


class StringRepair:
    def __init__(
        self,
        repository: Repository,
        create_missing: bool = True,
        connect_files: bool = True,
    ):
        self.repo = repository
        self.report = repository.report
        self.create_missing = create_missing
        self.connect_files = connect_files

    # -————————————————————————
    # STRING REPAIR
    # -————————————————————————

    @staticmethod
    def repair_text_strings(content: str) -> str:
        content = content.replace(“\r\n”, “\n”).replace(“\r”, “\n”)

        # Remove trailing whitespace while preserving indentation.
        content = re.sub(r”[ \t]+$”, “”, content, flags=re.MULTILINE)

        # Normalize excessive blank lines.
        content = re.sub(r”\n{4,}”, “\n\n\n”, content)

        return content

    @staticmethod
    def repair_json(content: str) -> str:
        content = content.strip()

        if not content:
            return content

        try:
            parsed = json.loads(content)
        except json.JSONDecodeError:
            return content

        return json.dumps(
            parsed,
            indent=2,
            ensure_ascii=False,
        ) + “\n”

    @staticmethod
    def repair_python(content: str) -> str:
        try:
            ast.parse(content)
        except SyntaxError:
            # Do not guess how to rewrite invalid Python syntax.
            return content

        return content

    @staticmethod
    def repair_css(content: str) -> str:
        content = StringRepair.repair_text_strings(content)

        # Remove empty declarations.
        content = re.sub(
            r”(?m)^[ \t]*[-\w]+\s*:\s*;\s*$”,
            “”,
            content,
        )

        return content

    @staticmethod
    def repair_html(content: str) -> str:
        content = StringRepair.repair_text_strings(content)

        # Normalize common accidental empty attributes.
        content = re.sub(
            r’\s+(href|src|action)=“\s*”’,
            “”,
            content,
            flags=re.IGNORECASE,
        )

        return content

    def repair_content(self, record: FileRecord) -> str:
        content = record.content

        if record.extension in {“.html”, “.htm”, “.svg”, “.xml”}:
            return self.repair_html(content)

        if record.extension == “.css” or record.extension == “.scss”:
            return self.repair_css(content)

        if record.extension == “.json”:
            return self.repair_json(content)

        if record.extension == “.py”:
            return self.repair_python(content)

        return self.repair_text_strings(content)

    def repair_files(self) -> None:
        for record in list(self.repo.files.values()):
            original = record.content
            repaired = self.repair_content(record)

            if repaired == original:
                self.report.unchanged += 1
                continue

            write_text(record.path, repaired)

            self.report.repaired += 1
            self.report.add(
                “repaired”,
                record.relative_path,
                “Normalized file content.”,
                before=record.digest,
                after=sha256(repaired),
            )

            record.content = repaired
            record.digest = sha256(repaired)

    # -————————————————————————
    # REFERENCE DETECTION
    # -————————————————————————

    @staticmethod
    def extract_references(
        record: FileRecord,
    ) -> list[str]:
        content = record.content
        refs: set[str] = set()

        if record.extension in {“.html”, “.htm”}:
            patterns = [
                r”””(?:href|src|action|poster)\s*=\s*[“’]([^”’#]+)[“’]”””,
                r”””<script[^>]+src\s*=\s*[“’]([^”’]+)[“’]”””,
                r”””<link[^>]+href\s*=\s*[“’]([^”’]+)[“’]”””,
            ]

        elif record.extension in {“.css”, “.scss”}:
            patterns = [
                r”””url\(\s*[“’]?([^”’()]+)[“’]?\s*\)”””,
                r”””@import\s+[“’]([^”’]+)[“’]”””,
            ]

        elif record.extension in {
            “.js”, “.mjs”, “.cjs”, “.ts”, “.tsx”, “.jsx”,
        }:
            patterns = [
                r”””(?:from|import)\s*[“’]([^”’]+)[“’]”””,
                r”””import\(\s*[“’]([^”’]+)[“’]\s*\)”””,
            ]

        elif record.extension == “.md”:
            patterns = [
                r”””\[[^\]]*\]\(([^)]+)\)”””,
                r”””!\[[^\]]*\]\(([^)]+)\)”””,
            ]

        elif record.extension == “.json”:
            patterns = [
                r”””[“’](?:href|src|url|path|file|asset)[“’]\s*:\s*[“’]([^”’]+)[“’]”””
            ]

        else:
            patterns = []

        for pattern in patterns:
            refs.update(re.findall(
                pattern,
                content,
                flags=re.IGNORECASE,
            ))

        return sorted(refs)

    def inspect_references(self) -> list[dict[str, Any]]:
        missing = []

        for record in self.repo.files.values():
            for reference in self.extract_references(record):
                if reference.startswith((
                    “http://“, “https://“, “//“,
                    “mailto:”, “tel:”, “data:”,
                    “javascript:”, “blob:”,
                )):
                    continue

                target = self.repo.resolve_reference(
                    record.path,
                    reference,
                )

                if target is not None:
                    continue

                parsed = urlsplit(reference)

                if not parsed.path:
                    continue

                item = {
                    “source”: record.relative_path,
                    “reference”: reference,
                    “target”: parsed.path,
                }

                missing.append(item)

                self.report.missing += 1
                self.report.add(
                    “missing_reference”,
                    record.relative_path,
                    f”Unresolved reference: {reference}”,
                    reference=reference,
                )

        return missing

    # -————————————————————————
    # RELATED FILE CONNECTIONS
    # -————————————————————————

    @staticmethod
    def relative_url(source: Path, target: Path) -> str:
        return Path(
            os.path.relpath(target, source.parent)
        ).as_posix()

    def connect_html_dependencies(self) -> None:
        for record in list(self.repo.files.values()):
            if record.extension not in {“.html”, “.htm”}:
                continue

            content = read_text(record.path)
            updated = content

            page_stem = record.path.stem.lower()

            related_css = [
                item for item in self.repo.files
                if Path(item).suffix.lower() == “.css”
                and Path(item).stem.lower() in {
                    page_stem,
                    “main”,
                    “style”,
                    “global”,
                    “site”,
                }
            ]

            related_js = [
                item for item in self.repo.files
                if Path(item).suffix.lower() in {
                    “.js”, “.mjs”,
                }
                and Path(item).stem.lower() in {
                    page_stem,
                    “main”,
                    “app”,
                    “site”,
                    “global”,
                }
            ]

            for relative_path in related_css:
                target = ROOT / relative_path
                href = self.relative_url(record.path, target)

                if href in updated:
                    continue

                tag = (
                    f’<link rel=“stylesheet” href=“{escape(href)}”>’
                )

                if re.search(r”</head\s*>”, updated, re.I):
                    updated = re.sub(
                        r”</head\s*>”,
                        tag + “\n</head>”,
                        updated,
                        count=1,
                        flags=re.I,
                    )
                else:
                    continue

                self.report.connected += 1
                self.report.add(
                    “css_connected”,
                    record.relative_path,
                    f”Connected stylesheet {relative_path}.”,
                )

            for relative_path in related_js:
                target = ROOT / relative_path
                src = self.relative_url(record.path, target)

                if src in updated:
                    continue

                tag = (
                    f’<script src=“{escape(src)}” defer></script>’
                )

                if re.search(r”</body\s*>”, updated, re.I):
                    updated = re.sub(
                        r”</body\s*>”,
                        tag + “\n</body>”,
                        updated,
                        count=1,
                        flags=re.I,
                    )
                else:
                    continue

                self.report.connected += 1
                self.report.add(
                    “js_connected”,
                    record.relative_path,
                    f”Connected script {relative_path}.”,
                )

            if updated != content:
                write_text(record.path, updated)

    def connect_related_pages(self) -> None:
        pages = [
            record for record in self.repo.files.values()
            if record.extension in {“.html”, “.htm”}
        ]

        for record in pages:
            content = read_text(record.path)

            if “data-medorbits-related-pages” in content:
                continue

            related = []

            stem = record.path.stem.lower()

            for other in pages:
                if other.path == record.path:
                    continue

                other_stem = other.path.stem.lower()

                if (
                    stem in other_stem
                    or other_stem in stem
                ) and len(stem) >= 4:
                    related.append(other)

            if not related:
                continue

            links = []

            for item in related[:6]:
                href = self.relative_url(record.path, item.path)
                title = item.path.stem.replace(“-“, “ “).replace(“_”, “ “).title()

                links.append(
                    f’<li><a href=“{escape(href)}”>’
                    f’{escape(title)}</a></li>’
                )

            section = (
                ‘\n<section class=“related-pages” ‘
                ‘data-medorbits-related-pages ‘
                ‘aria-label=“Related pages”>\n’
                ‘<h2>Related Pages</h2>\n’
                ‘<ul>\n’
                + “\n”.join(links)
                + ‘\n</ul>\n</section>\n’
            )

            if re.search(r”</body\s*>”, content, re.I):
                content = re.sub(
                    r”</body\s*>”,
                    section + “</body>”,
                    content,
                    count=1,
                    flags=re.I,
                )

                write_text(record.path, content)

                self.report.connected += len(related[:6])
                self.report.add(
                    “related_pages_connected”,
                    record.relative_path,
                    f”Connected {len(related[:6])} related pages.”,
                )

    # -————————————————————————
    # SUPPORTING FILE CREATION
    # -————————————————————————

    @staticmethod
    def supporting_template(path: Path) -> str:
        extension = path.suffix.lower()
        stem = path.stem.replace(“-“, “ “).replace(“_”, “ “).title()

        if extension == “.json”:
            return “{}\n”

        if extension == “.css”:
            return (
                f”/* {stem} */\n”
                “:root {\n”
                    “  —component-gap: 1rem;\n”
                “}\n”
            )

        if extension in {“.js”, “.mjs”}:
            return (
                “’use strict’;\n\n”
                f”// {stem}\n”
                “export {};\n”
            )

        if extension == “.md”:
            return f”# {stem}\n\n”

        if extension in {“.html”, “.htm”}:
            return (
                “<!doctype html>\n”
                ‘<html lang=“en”>\n’
                “<head>\n”
                ‘  <meta charset=“utf-8”>\n’
                ‘  <meta name=“viewport” content=“width=device-width, initial-scale=1”>\n’
                f”  <title>{escape(stem)}</title>\n”
                “</head>\n”
                “<body>\n”
                f”  <main><h1>{escape(stem)}</h1></main>\n”
                “</body>\n”
                “</html>\n”
            )

        if extension == “.xml”:
            return ‘<?xml version=“1.0” encoding=“UTF-8”?>\n’

        if extension in {“.yaml”, “.yml”}:
            return “# MedOrbits configuration\n”

        if extension == “.py”:
            return (
                ‘”””’
                + stem
                + ‘.”””\n\n’
            )

        return “”

    def create_missing_supporting_files(
        self,
        missing: list[dict[str, Any]],
    ) -> None:
        if not self.create_missing:
            return

        for item in missing:
            source = safe_path(item[“source”])
            reference = item[“reference”]

            parsed = urlsplit(reference)
            raw_path = unquote(parsed.path)

            if not raw_path:
                continue

            if raw_path.startswith(“/“):
                destination = ROOT / raw_path.lstrip(“/“)
            else:
                destination = source.parent / raw_path

            try:
                destination = destination.resolve()

                if not inside_root(destination):
                    continue

                if destination.exists():
                    continue

                if destination.suffix.lower() not in SUPPORTED_EXTENSIONS:
                    continue

                template = self.supporting_template(destination)

                if not template:
                    continue

                write_text(destination, template)

                self.report.created += 1
                self.report.add(
                    “supporting_file_created”,
                    relative(destination),
                    “Created a missing supporting file from its extension template.”,
                    source=item[“source”],
                    reference=reference,
                )

            except (OSError, ValueError) as exc:
                self.report.errors += 1
                self.report.add(
                    “creation_error”,
                    item[“source”],
                    str(exc),
                )

    # -————————————————————————
    # INDEXES AND SITEMAP
    # -————————————————————————

    def build_relationship_index(self) -> dict[str, Any]:
        relationships = []

        for record in self.repo.files.values():
            references = self.extract_references(record)
            resolved = []

            for reference in references:
                target = self.repo.resolve_reference(
                    record.path,
                    reference,
                )

                if target:
                    resolved.append(relative(target))

            relationships.append({
                “file”: record.relative_path,
                “type”: record.extension,
                “sha256”: sha256(read_text(record.path)),
                “references”: references,
                “connected_files”: sorted(set(resolved)),
            })

        return {
            “version”: VERSION,
            “generated_at”: utc_now(),
            “repository”: str(ROOT),
            “total_files”: len(relationships),
            “files”: relationships,
        }

    def update_sitemap(self) -> None:
        sitemap = ROOT / “sitemap.xml”

        pages = sorted(
            record for record in self.repo.files.values()
            if record.extension in {“.html”, “.htm”}
            and not any(
                part.startswith(“.”)
                or part in {“admin”, “private”, “internal”}
                for part in record.path.relative_to(ROOT).parts
            )
        )

        existing_locations: set[str] = set()

        if sitemap.exists():
            old = read_text(sitemap)
            existing_locations.update(
                re.findall(
                    r”<loc>\s*(.*?)\s*</loc>”,
                    old,
                    flags=re.I | re.S,
                )
            )

        locations = set(existing_locations)

        for record in pages:
            rel = relative(record.path)
            url = “https://medorbits.in/“ + rel

            if rel == “index.html”:
                url = “https://medorbits.in/“

            locations.add(url)

        entries = “\n”.join(
            f”  <url><loc>{escape(url)}</loc></url>”
            for url in sorted(locations)
        )

        content = (
            ‘<?xml version=“1.0” encoding=“UTF-8”?>\n’
            ‘<urlset xmlns=“http://www.sitemaps.org/schemas/sitemap/0.9”>\n’
            f”{entries}\n”
            “</urlset>\n”
        )

        write_text(sitemap, content)

        self.report.add(
            “sitemap_updated”,
            “sitemap.xml”,
            f”Indexed {len(locations)} sitemap URLs.”,
        )

    # -————————————————————————
    # PIPELINE
    # -————————————————————————

    def execute(self) -> dict[str, Any]:
        LOG.info(“Discovering repository files.”)
        self.repo.discover()

        LOG.info(“Repairing file strings and formatting.”)
        self.repair_files()

        LOG.info(“Inspecting file references.”)
        missing = self.inspect_references()

        LOG.info(“Creating missing supporting files.”)
        self.create_missing_supporting_files(missing)

        # Refresh repository after new files are created.
        self.repo.discover()

        if self.connect_files:
            LOG.info(“Connecting related stylesheets and scripts.”)
            self.connect_html_dependencies()

            LOG.info(“Connecting related pages.”)
            self.connect_related_pages()

        # Refresh after connections.
        self.repo.discover()

        LOG.info(“Building file relationship index.”)
        write_json(
            DEFAULT_INDEX,
            self.build_relationship_index(),
        )

        LOG.info(“Updating sitemap.”)
        self.update_sitemap()

        self.report.finish()

        write_json(
            DEFAULT_REPORT,
            self.report.to_dict(),
        )

        return self.report.to_dict()


# =============================================================================
# AUTOMATION
# =============================================================================

class Automation:
    def __init__(
        self,
        interval: int,
        once: bool,
        watch: bool,
    ):
        self.interval = max(10, interval)
        self.once = once
        self.watch = watch
        self.running = True

    def stop(self, *_: Any) -> None:
        self.running = False

    def run(self) -> None:
        signal.signal(signal.SIGINT, self.stop)

        if hasattr(signal, “SIGTERM”):
            signal.signal(signal.SIGTERM, self.stop)

        while self.running:
            repository = Repository(ROOT)

            repair = StringRepair(
                repository,
                create_missing=True,
                connect_files=True,
            )

            try:
                result = repair.execute()
                summary = result[“summary”]

                LOG.info(
                    “Repair completed: scanned=%s repaired=%s “
                    “created=%s connected=%s missing=%s errors=%s”,
                    summary[“scanned”],
                    summary[“repaired”],
                    summary[“created”],
                    summary[“connected”],
                    summary[“missing”],
                    summary[“errors”],
                )

            except Exception:
                LOG.exception(“Repair execution failed.”)

            if self.once or not self.watch:
                break

            LOG.info(
                “Next automated repair in %s seconds.”,
                self.interval,
            )

            # Interruptible wait.
            end = time.monotonic() + self.interval

            while self.running and time.monotonic() < end:
                time.sleep(min(1, max(0, end - time.monotonic())))


# =============================================================================
# CLI
# =============================================================================

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits automated repository string repair “
            “and related-file connection engine.”
        )
    )

    parser.add_argument(
        “—once”,
        action=“store_true”,
        help=“Run one complete repair cycle.”,
    )

    parser.add_argument(
        “—watch”,
        action=“store_true”,
        help=“Repeat repository repair at the configured interval.”,
    )

    parser.add_argument(
        “—interval”,
        type=int,
        default=300,
        help=“Watch interval in seconds. Minimum: 10.”,
    )

    parser.add_argument(
        “—no-create”,
        action=“store_true”,
        help=“Do not create missing supporting files.”,
    )

    parser.add_argument(
        “—no-connect”,
        action=“store_true”,
        help=“Do not add related-file connections.”,
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print the final JSON report.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_args()

    logging.basicConfig(
        level=logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )

    if args.watch:
        Automation(
            interval=args.interval,
            once=False,
            watch=True,
        ).run()
        return 0

    repository = Repository(ROOT)

    repair = StringRepair(
        repository,
        create_missing=not args.no_create,
        connect_files=not args.no_connect,
    )

    try:
        result = repair.execute()

        if args.json:
            print(json.dumps(result, indent=2, ensure_ascii=False))

        summary = result[“summary”]

        print(“\nMEDORBITS STRING REPAIR”)
        print(“=“ * 48)
        print(f”Version:    {VERSION}”)
        print(f”Scanned:    {summary[‘scanned’]}”)
        print(f”Repaired:   {summary[‘repaired’]}”)
        print(f”Created:    {summary[‘created’]}”)
        print(f”Connected:  {summary[‘connected’]}”)
        print(f”Missing:    {summary[‘missing’]}”)
        print(f”Errors:     {summary[‘errors’]}”)
        print(f”Report:     {relative(DEFAULT_REPORT)}”)
        print(f”Index:      {relative(DEFAULT_INDEX)}”)

        return 1 if summary[“errors”] else 0

    except Exception:
        LOG.exception(“Repository repair failed.”)
        return 1


if __name__ == “__main__”:
    raise SystemExit(main())
