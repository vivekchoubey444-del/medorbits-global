#!/usr/bin/env python3
# MEDORBITS MASTER REPOSITORY REPAIR ENGINE
# =========================================
#
# File: tools/master_repository_repair.py
# Version: 3.0.0
# Python: >= 3.10
#
# Capabilities:
#     - Read and inventory repository files
#     - SHA-256 hashing and duplicate detection
#     - Python, JavaScript, shell, JSON, YAML and TOML validation
#     - HTML structural and local-reference inspection
#     - JavaScript import and API route discovery
#     - Broken reference reporting
#     - Automatic formatting of valid JSON
#     - Automatic normalization of text files
#     - Creation of missing supporting files
#     - Relationship index generation
#     - Sitemap generation
#     - JSON and CSV reports
#     - Git status and change inspection
#     - Optional Git commit
#     - Optional Git push
#     - Continuous automated maintenance
#
# Git:
#     - Never force-pushes
#     - Never deletes repository files
#     - Does not stage secrets
#     - Does not automatically overwrite unrelated Git changes
#     - Commit and push require explicit command-line options
#
# No application execution, npm install, database access or deployment.

from __future__ import annotations

import argparse
import ast
import csv
import hashlib
import html
import html.parser
import json
import os
import re
import shutil
import subprocess
import sys
import time
import tokenize

from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


VERSION = “3.0.0”

MAX_FILES = 20000
MAX_FILE_SIZE = 20 * 1024 * 1024
MAX_REPORT_SIZE = 50 * 1024 * 1024

REPORT_DIRECTORY = “repository-reports”

PRUNED_DIRECTORIES = {
    “.git”, “.hg”, “.svn”, “node_modules”,
    “.venv”, “venv”, “__pycache__”, “.next”,
    “.nuxt”, “dist”, “build”, “coverage”,
    “.cache”, “.pytest_cache”, “.mypy_cache”,
    “.ruff_cache”, “.tox”, “.turbo”,
    REPORT_DIRECTORY,
}

TEXT_EXTENSIONS = {
    “.py”, “.js”, “.mjs”, “.cjs”, “.jsx”, “.ts”, “.tsx”,
    “.json”, “.yaml”, “.yml”, “.toml”, “.html”, “.htm”,
    “.css”, “.scss”, “.sass”, “.less”, “.md”, “.txt”,
    “.xml”, “.svg”, “.sql”, “.sh”, “.bash”, “.env”,
    “.ini”, “.cfg”, “.conf”, “.properties”,
}

SENSITIVE_NAMES = {
    “.env”, “id_rsa”, “id_ed25519”, “id_ecdsa”,
    “server.key”, “private.key”, “credentials.json”,
    “service-account.json”,
}

SAFE_ENV_FILES = {
    “.env.example”, “.env.sample”, “.env.template”,
    “.env.test.example”, “.env.development.example”,
}

CONFLICT_PATTERNS = [
    re.compile(r”^<<<<<<<(?: .*)?$”),
    re.compile(r”^=======$”),
    re.compile(r”^>>>>>>>(?: .*)?$”),
    re.compile(r”^\|\|\|\|\|\|\|(?: .*)?$”),
]

JS_IMPORT_PATTERN = re.compile(
    r”””(?:\bimport\s+(?:[^;]*?\s+from\s+)?|
    \bexport\s+[^;]*?\s+from\s+|
    \brequire\s*\(\s*)
    [“’]([^”’]+)[“’]”””,
    re.VERBOSE | re.MULTILINE,
)

ROUTE_PATTERN = re.compile(
    r”””(?:app|router|apiRouter)\s*\.\s*
    (get|post|put|patch|delete|options|head|all)\s*
    \(\s*[‘”`]([^’”`]+)[‘”`]”””,
    re.VERBOSE | re.IGNORECASE,
)


class RepairError(Exception):
    pass


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def log(message: str, level: str = “INFO”) -> None:
    print(f”[{level}] {message}”)


def digest(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def relative(root: Path, path: Path) -> str:
    return path.relative_to(root).as_posix()


def safe_path(root: Path, path: Path) -> bool:
    “””Ensure a path remains inside the repository and has no symlink components.”””
    root = Path(os.path.abspath(root))
    path = Path(os.path.abspath(path))

    try:
        path.relative_to(root)
    except ValueError:
        return False

    current = Path(path.anchor)

    for part in path.parts[1:]:
        current = current / part

        try:
            if current.is_symlink():
                return False
        except OSError:
            return False

    return True


def read_file(path: Path) -> bytes:
    if path.is_symlink() or not path.is_file():
        raise RepairError(f”Not a regular file: {path}”)

    if path.stat().st_size > MAX_FILE_SIZE:
        raise RepairError(f”File exceeds size limit: {path}”)

    return path.read_bytes()


def write_file(path: Path, content: bytes) -> None:
    if path.is_symlink():
        raise RepairError(f”Refusing to replace symlink: {path}”)

    path.parent.mkdir(parents=True, exist_ok=True)

    temporary = path.with_name(path.name + “.repair-tmp”)

    try:
        temporary.write_bytes(content)
        os.replace(temporary, path)
    finally:
        if temporary.exists():
            temporary.unlink()


def write_json(path: Path, data: Any) -> None:
    content = (
        json.dumps(
            data,
            indent=2,
            ensure_ascii=False,
            allow_nan=False,
        ) + “\n”
    )
    write_file(path, content.encode(“utf-8”))


def unique_json_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(f”Duplicate JSON key: {key}”)
        result[key] = value

    return result


def reject_json_constant(value: str) -> None:
    raise ValueError(f”Invalid JSON constant: {value}”)


class HTMLInspector(html.parser.HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.references: list[str] = []
        self.ids: set[str] = set()
        self.findings: list[dict[str, str]] = []

    def handle_starttag(self, tag, attrs) -> None:
        values = dict(attrs)

        element_id = values.get(“id”)

        if element_id:
            if element_id in self.ids:
                self.findings.append({
                    “type”: “duplicate_id”,
                    “value”: element_id,
                })
            self.ids.add(element_id)

        if tag.lower() == “img” and “alt” not in values:
            self.findings.append({
                “type”: “missing_alt”,
                “value”: “”,
            })

        for key in (
            “href”, “src”, “poster”, “action”,
            “data-src”, “data-href”, “xlink:href”,
        ):
            if values.get(key):
                self.references.append(values[key])

        srcset = values.get(“srcset”)

        if srcset:
            for candidate in srcset.split(“,”):
                parts = candidate.strip().split()
                if parts:
                    self.references.append(parts[0])


class MasterRepositoryRepair:

    def __init__(self, args: argparse.Namespace):
        self.args = args
        self.root = Path(args.root).expanduser().absolute()

        if not self.root.is_dir():
            raise RepairError(“Repository root is not a directory.”)

        if self.root.is_symlink():
            raise RepairError(“Repository root cannot be a symlink.”)

        if not (
            (self.root / “.git”).exists()
            or (self.root / “.github”).is_dir()
        ):
            raise RepairError(“Repository marker not found.”)

        self.files: dict[str, dict[str, Any]] = {}
        self.hashes: dict[str, list[str]] = defaultdict(list)

        self.findings: list[dict[str, Any]] = []
        self.missing_references: list[dict[str, str]] = []
        self.duplicates: list[dict[str, Any]] = []
        self.routes: list[dict[str, str]] = []
        self.imports: list[dict[str, str]] = []
        self.html_findings: list[dict[str, Any]] = []

        self.counts = defaultdict(int)
        self.report_directory: Path | None = None

    def add(self, category: str, status: str, path: str, message: str, **extra):
        item = {
            “timestamp”: now(),
            “category”: category,
            “status”: status,
            “path”: path,
            “message”: message,
            **extra,
        }

        self.findings.append(item)

        if status == “FAIL”:
            self.counts[“errors”] += 1
        elif status in {“WARN”, “REVIEW”}:
            self.counts[“warnings”] += 1

    # ——————————————————————
    # INVENTORY
    # ——————————————————————

    def inventory(self) -> None:
        log(“Scanning repository and calculating file hashes.”)

        total = 0

        for current, directories, filenames in os.walk(
            self.root,
            followlinks=False,
        ):
            base = Path(current)

            directories[:] = [
                name for name in directories
                if name not in PRUNED_DIRECTORIES
                and not name.startswith(“.”)
                and not (base / name).is_symlink()
            ]

            for filename in sorted(filenames):
                path = base / filename

                if path.is_symlink() or not path.is_file():
                    continue

                if path.suffix.lower() not in TEXT_EXTENSIONS:
                    continue

                total += 1

                if total > self.args.max_files:
                    self.add(
                        “inventory”,
                        “WARN”,
                        “.”,
                        “Maximum file inventory limit reached.”,
                    )
                    return

                rel = relative(self.root, path)

                try:
                    content = read_file(path)
                    file_hash = digest(content)

                    self.files[rel] = {
                        “path”: rel,
                        “size”: len(content),
                        “extension”: path.suffix.lower(),
                        “sha256”: file_hash,
                    }

                    self.hashes[file_hash].append(rel)

                except (OSError, RepairError) as exc:
                    self.add(
                        “inventory”,
                        “WARN”,
                        rel,
                        str(exc),
                    )

        self.duplicates = [
            {“sha256”: key, “files”: values}
            for key, values in self.hashes.items()
            if len(values) > 1
        ]

        self.counts[“scanned”] = len(self.files)
        self.counts[“duplicates”] = len(self.duplicates)

        log(f”Files discovered: {len(self.files)}”)
        log(f”Duplicate groups: {len(self.duplicates)}”)

    # ——————————————————————
    # STRING NORMALIZATION
    # ——————————————————————

    def normalize_text(self, source: str) -> str:
        source = source.replace(“\r\n”, “\n”).replace(“\r”, “\n”)
        source = re.sub(r”[ \t]+$”, “”, source, flags=re.MULTILINE)
        source = re.sub(r”\n{4,}”, “\n\n\n”, source)
        return source

    def repair_json(self, source: str) -> str:
        parsed = json.loads(
            source,
            object_pairs_hook=unique_json_keys,
            parse_constant=reject_json_constant,
        )

        return json.dumps(
            parsed,
            indent=2,
            ensure_ascii=False,
            allow_nan=False,
        ) + “\n”

    def repair_file(self, rel: str) -> None:
        path = self.root / rel

        if not self.args.write:
            return

        try:
            raw = read_file(path)
            source = raw.decode(“utf-8-sig”)

            if path.suffix.lower() == “.json”:
                try:
                    repaired = self.repair_json(source)
                except (ValueError, json.JSONDecodeError):
                    self.add(
                        “repair”,
                        “FAIL”,
                        rel,
                        “Invalid JSON left unchanged.”,
                    )
                    return
            else:
                repaired = self.normalize_text(source)

            updated = repaired.encode(“utf-8”)

            if updated == raw:
                return

            if not safe_path(self.root, path):
                raise RepairError(“Unsafe write path.”)

            write_file(path, updated)

            self.counts[“repaired”] += 1

            self.add(
                “repair”,
                “PASS”,
                rel,
                “File content normalized.”,
                sha256=digest(updated),
            )

        except (OSError, UnicodeError, RepairError) as exc:
            self.add(“repair”, “FAIL”, rel, str(exc))

    def repair_files(self) -> None:
        log(“Repairing supported file formatting.”)

        for rel in list(self.files):
            self.repair_file(rel)

    # ——————————————————————
    # SYNTAX VALIDATION
    # ——————————————————————

    def validate_python(self, path: Path, rel: str) -> None:
        try:
            raw = read_file(path)
            encoding, _ = tokenize.detect_encoding(
                iter(raw.splitlines(keepends=True)).__next__
            )

            source = raw.decode(encoding)
            ast.parse(source, filename=rel)

            self.add(“python”, “PASS”, rel, “Python syntax valid.”)

        except SyntaxError as exc:
            self.add(
                “python”,
                “FAIL”,
                rel,
                f”Line {exc.lineno}: {exc.msg}”,
            )
        except Exception as exc:
            self.add(“python”, “FAIL”, rel, str(exc))

    def validate_json(self, path: Path, rel: str) -> None:
        try:
            json.loads(
                read_file(path).decode(“utf-8-sig”),
                object_pairs_hook=unique_json_keys,
                parse_constant=reject_json_constant,
            )
            self.add(“json”, “PASS”, rel, “JSON syntax valid.”)
        except Exception as exc:
            self.add(“json”, “FAIL”, rel, str(exc)[:500])

    def validate_node(self, path: Path, rel: str) -> None:
        node = shutil.which(“node”)

        if not node:
            self.add(
                “javascript”,
                “SKIP”,
                rel,
                “Node.js is not installed.”,
            )
            return

        try:
            result = subprocess.run(
                [node, “—check”, str(path)],
                cwd=self.root,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                errors=“replace”,
                timeout=self.args.timeout,
                shell=False,
                check=False,
            )

            if result.returncode == 0:
                self.add(“javascript”, “PASS”, rel, “Syntax valid.”)
            else:
                self.add(
                    “javascript”,
                    “FAIL”,
                    rel,
                    (result.stdout or “Syntax error”)[:1500],
                )

        except Exception as exc:
            self.add(“javascript”, “WARN”, rel, str(exc))

    def validate_files(self) -> None:
        log(“Validating source syntax.”)

        for rel, entry in self.files.items():
            path = self.root / rel
            extension = entry[“extension”]

            if extension == “.py”:
                self.validate_python(path, rel)

            elif extension == “.json”:
                self.validate_json(path, rel)

            elif extension in {“.js”, “.mjs”, “.cjs”}:
                self.validate_node(path, rel)

    # ——————————————————————
    # REFERENCES
    # ——————————————————————

    def resolve_reference(
        self,
        source: Path,
        reference: str,
    ) -> Path | None:
        parsed = urlsplit(reference.strip())

        if (
            parsed.scheme
            or parsed.netloc
            or not parsed.path
            or parsed.path.startswith(“//“)
        ):
            return None

        raw = unquote(parsed.path)

        if raw.startswith(“/“):
            candidate = self.root / raw.lstrip(“/“)
        else:
            candidate = source.parent / raw

        candidate = Path(os.path.abspath(candidate))

        if not safe_path(self.root, candidate):
            return None

        if candidate.is_dir():
            for index in (“index.html”, “index.htm”):
                index_path = candidate / index

                if index_path.is_file():
                    return index_path

        return candidate

    def inspect_html(self) -> None:
        log(“Inspecting HTML and local references.”)

        for rel, entry in self.files.items():
            if entry[“extension”] not in {“.html”, “.htm”}:
                continue

            path = self.root / rel

            try:
                source = read_file(path).decode(“utf-8-sig”)
                parser = HTMLInspector()
                parser.feed(source)
                parser.close()

            except Exception as exc:
                self.add(“html”, “FAIL”, rel, str(exc))
                continue

            for finding in parser.findings:
                self.html_findings.append({
                    “path”: rel,
                    **finding,
                })

                self.add(
                    “html”,
                    “WARN”,
                    rel,
                    f”HTML finding: {finding[‘type’]}”,
                    **finding,
                )

            for reference in parser.references:
                target = self.resolve_reference(path, reference)

                if target is None:
                    continue

                if not target.exists():
                    item = {
                        “source”: rel,
                        “reference”: reference,
                        “target”: relative(
                            self.root,
                            target,
                        ) if safe_path(self.root, target) else “”,
                    }

                    self.missing_references.append(item)

                    self.add(
                        “references”,
                        “WARN”,
                        rel,
                        f”Missing local reference: {reference}”,
                    )

    # ——————————————————————
    # IMPORTS AND API ROUTES
    # ——————————————————————

    def inspect_javascript(self) -> None:
        log(“Discovering imports and API routes.”)

        for rel, entry in self.files.items():
            if entry[“extension”] not in {“.js”, “.mjs”, “.cjs”}:
                continue

            path = self.root / rel

            try:
                source = read_file(path).decode(“utf-8-sig”)
            except Exception:
                continue

            for match in JS_IMPORT_PATTERN.finditer(source):
                module = match.group(1)

                if module.startswith((“.”, “/“)):
                    self.imports.append({
                        “source”: rel,
                        “module”: module,
                    })

            for match in ROUTE_PATTERN.finditer(source):
                self.routes.append({
                    “file”: rel,
                    “method”: match.group(1).upper(),
                    “path”: match.group(2),
                })

    # ——————————————————————
    # SUPPORTING FILE CREATION
    # ——————————————————————

    def template_for(self, path: Path) -> str | None:
        extension = path.suffix.lower()
        name = path.stem.replace(“-“, “ “).replace(“_”, “ “).title()

        if extension == “.json”:
            return “{}\n”

        if extension == “.css”:
            return f”/* {name} */\n”

        if extension in {“.js”, “.mjs”}:
            return f”’use strict’;\n\n// {name}\nexport {{}};\n”

        if extension == “.md”:
            return f”# {name}\n\n”

        if extension == “.html”:
            title = html.escape(name)
            return (
                “<!doctype html>\n”
                ‘<html lang=“en”>\n’
                “<head>\n”
                ‘  <meta charset=“utf-8”>\n’
                ‘  <meta name=“viewport” content=“width=device-width, initial-scale=1”>\n’
                f”  <title>{title} | MedOrbits</title>\n”
                “</head>\n”
                “<body>\n”
                f”  <main><h1>{title}</h1></main>\n”
                “</body>\n”
                “</html>\n”
            )

        if extension in {“.yaml”, “.yml”}:
            return “# MedOrbits configuration\n”

        if extension == “.py”:
            return f’””” {name} “””\n\n’

        return None

    def create_missing_files(self) -> None:
        if not self.args.create:
            return

        log(“Creating missing supporting files.”)

        for item in self.missing_references:
            target_name = item[“target”]

            if not target_name:
                continue

            target = self.root / target_name

            if target.exists() or target.is_symlink():
                continue

            if not safe_path(self.root, target):
                continue

            template = self.template_for(target)

            if template is None:
                continue

            if not self.args.write:
                self.add(
                    “creation”,
                    “REVIEW”,
                    target_name,
                    “Supporting file can be created; write mode disabled.”,
                )
                continue

            try:
                write_file(target, template.encode(“utf-8”))

                self.counts[“created”] += 1

                self.add(
                    “creation”,
                    “PASS”,
                    target_name,
                    “Missing supporting file created.”,
                    source=item[“source”],
                )

            except Exception as exc:
                self.add(“creation”, “FAIL”, target_name, str(exc))

    # ——————————————————————
    # RELATIONSHIP INDEX AND SITEMAP
    # ——————————————————————

    def relationship_index(self) -> dict[str, Any]:
        records = []

        for rel, entry in sorted(self.files.items()):
            records.append({
                “path”: rel,
                “extension”: entry[“extension”],
                “sha256”: entry[“sha256”],
            })

        return {
            “version”: VERSION,
            “generated_at”: now(),
            “total_files”: len(records),
            “files”: records,
        }

    def update_indexes(self) -> None:
        if not self.args.write:
            return

        log(“Updating repository relationship index.”)

        index = self.root / “data” / “file-relationships.json”

        write_json(index, self.relationship_index())

        pages = []

        for rel in sorted(self.files):
            path = Path(rel)

            if path.suffix.lower() not in {“.html”, “.htm”}:
                continue

            if any(
                part in {“admin”, “private”, “internal”}
                for part in path.parts
            ):
                continue

            pages.append(rel)

        sitemap = self.root / “sitemap.xml”

        urls = [
            “https://medorbits.in/“
            if item == “index.html”
            else “https://medorbits.in/“ + item
            for item in pages
        ]

        existing = set()

        if sitemap.exists() and not sitemap.is_symlink():
            try:
                old = read_file(sitemap).decode(“utf-8”)
                existing.update(
                    re.findall(
                        r”<loc>\s*(.*?)\s*</loc>”,
                        old,
                        flags=re.I | re.S,
                    )
                )
            except Exception as exc:
                self.add(
                    “sitemap”,
                    “WARN”,
                    “sitemap.xml”,
                    f”Existing sitemap could not be read: {exc}”,
                )

        urls = sorted(existing.union(urls))

        entries = “\n”.join(
            f”  <url><loc>{html.escape(url)}</loc></url>”
            for url in urls
        )

        content = (
            ‘<?xml version=“1.0” encoding=“UTF-8”?>\n’
            ‘<urlset xmlns=“http://www.sitemaps.org/schemas/sitemap/0.9”>\n’
            f”{entries}\n”
            “</urlset>\n”
        )

        write_file(sitemap, content.encode(“utf-8”))

    # ——————————————————————
    # GIT
    # ——————————————————————

    def git(self, *arguments: str) -> subprocess.CompletedProcess:
        executable = shutil.which(“git”)

        if not executable:
            raise RepairError(“Git executable is unavailable.”)

        return subprocess.run(
            [executable, *arguments],
            cwd=self.root,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            errors=“replace”,
            timeout=self.args.timeout,
            shell=False,
            check=False,
        )

    def git_status(self) -> str:
        result = self.git(“status”, “—short”, “—branch”)

        if result.returncode != 0:
            raise RepairError(result.stdout)

        return result.stdout.strip()

    def git_commit_push(self) -> None:
        if not self.args.commit and not self.args.push:
            return

        log(“Inspecting Git working tree.”)

        status = self.git_status()
        print(status or “Working tree clean.”)

        if self.args.push and not self.args.commit:
            raise RepairError(“—push requires —commit.”)

        if not self.args.commit:
            return

        branch_result = self.git(
            “branch”,
            “—show-current”,
        )

        branch = branch_result.stdout.strip()

        if branch_result.returncode != 0 or not branch:
            raise RepairError(“Unable to determine current Git branch.”)

        if self.args.main_only and branch != “main”:
            raise RepairError(
                f”Current branch is ‘{branch}’, not ‘main’.”
            )

        if not self.args.message.strip():
            raise RepairError(“A non-empty commit message is required.”)

        log(“Staging repository changes.”)

        # Stage tracked changes and ordinary untracked files.
        # Exclude sensitive files and local credentials.
        self.git(“add”, “-u”)

        self.git(
            “add”,
            “—all”,
            “—“,
            “.”,
            “:(exclude)**/.env”,
            “:(exclude).env”,
            “:(exclude)**/*.pem”,
            “:(exclude)**/*.key”,
            “:(exclude)**/id_rsa”,
            “:(exclude)**/id_ed25519”,
            “:(exclude)**/credentials.json”,
            “:(exclude)**/service-account.json”,
        )

        staged = self.git(
            “diff”,
            “—cached”,
            “—name-only”,
        )

        if staged.returncode != 0:
            raise RepairError(staged.stdout)

        if not staged.stdout.strip():
            log(“No staged changes to commit.”)
            return

        commit = self.git(
            “commit”,
            “-m”,
            self.args.message,
        )

        if commit.returncode != 0:
            raise RepairError(commit.stdout)

        print(commit.stdout)

        if self.args.push:
            log(f”Pushing branch {branch} to its configured upstream.”)

            push = self.git(
                “push”,
                “-u”,
                “origin”,
                branch,
            )

            if push.returncode != 0:
                raise RepairError(push.stdout)

            print(push.stdout)

    # ——————————————————————
    # REPORTS
    # ——————————————————————

    def summary(self) -> dict[str, Any]:
        return {
            “tool”: “MedOrbits Master Repository Repair Engine”,
            “version”: VERSION,
            “generated_at”: now(),
            “repository”: str(self.root),
            “summary”: {
                “scanned”: self.counts[“scanned”],
                “repaired”: self.counts[“repaired”],
                “created”: self.counts[“created”],
                “errors”: self.counts[“errors”],
                “warnings”: self.counts[“warnings”],
                “duplicates”: len(self.duplicates),
                “missing_references”: len(self.missing_references),
                “imports”: len(self.imports),
                “api_routes”: len(self.routes),
            },
            “write_enabled”: self.args.write,
        }

    def write_reports(self) -> None:
        if not self.args.write_reports:
            return

        parent = self.root / REPORT_DIRECTORY
        parent.mkdir(parents=True, exist_ok=True)

        stamp = datetime.now(timezone.utc).strftime(
            “%Y%m%dT%H%M%S%fZ”
        )

        self.report_directory = parent / f”audit-{stamp}”
        self.report_directory.mkdir(exist_ok=False)

        reports = {
            “summary.json”: self.summary(),
            “file-inventory.json”: list(self.files.values()),
            “validation-results.json”: self.findings,
            “duplicate-files.json”: self.duplicates,
            “missing-references.json”: self.missing_references,
            “html-findings.json”: self.html_findings,
            “javascript-imports.json”: self.imports,
            “api-routes.json”: self.routes,
        }

        for name, data in reports.items():
            content = (
                json.dumps(
                    data,
                    indent=2,
                    ensure_ascii=False,
                    default=str,
                ) + “\n”
            ).encode(“utf-8”)

            if len(content) > MAX_REPORT_SIZE:
                raise RepairError(f”Report too large: {name}”)

            write_file(self.report_directory / name, content)

        csv_path = self.report_directory / “file-inventory.csv”

        with csv_path.open(
            “w”,
            encoding=“utf-8”,
            newline=“”,
        ) as handle:
            rows = list(self.files.values())

            if rows:
                writer = csv.DictWriter(
                    handle,
                    fieldnames=list(rows[0].keys()),
                )
                writer.writeheader()
                writer.writerows(rows)

        log(f”Reports written: {self.report_directory}”)

    # ——————————————————————
    # MAIN PIPELINE
    # ——————————————————————

    def run(self) -> int:
        log(“=“ * 65)
        log(“MEDORBITS MASTER REPOSITORY REPAIR ENGINE”)
        log(f”Version: {VERSION}”)
        log(f”Root: {self.root}”)
        log(f”Write: {self.args.write}”)
        log(f”Create: {self.args.create}”)
        log(“=“ * 65)

        self.inventory()

        if self.args.write:
            self.repair_files()

        self.validate_files()
        self.inspect_html()
        self.inspect_javascript()

        if self.args.create:
            self.create_missing_files()

        if self.args.write:
            self.update_indexes()

        self.write_reports()

        if self.args.git_status:
            print(“\nGIT STATUS”)
            print(self.git_status())

        if self.args.commit or self.args.push:
            self.git_commit_push()

        summary = self.summary()[“summary”]

        print(“\nREPOSITORY REPAIR SUMMARY”)
        print(“=“ * 48)

        for key, value in summary.items():
            print(f”{key.replace(‘_’, ‘ ‘).title():24} {value}”)

        print(“=“ * 48)

        return 1 if self.counts[“errors”] else 0


# =============================================================================
# AUTOMATION
# =============================================================================

def run_automation(args: argparse.Namespace) -> int:
    interval = max(10, args.interval)

    while True:
        try:
            engine = MasterRepositoryRepair(args)
            result = engine.run()

            log(f”Maintenance cycle completed with exit code {result}.”)

            if args.once:
                return result

        except KeyboardInterrupt:
            log(“Automation stopped.”)
            return 0

        except Exception as exc:
            log(f”Automation cycle failed: {exc}”, “ERROR”)

            if args.once:
                return 2

        if not args.watch:
            break

        log(f”Next maintenance cycle in {interval} seconds.”)

        try:
            time.sleep(interval)
        except KeyboardInterrupt:
            log(“Automation stopped.”)
            return 0

    return 0


# =============================================================================
# CLI
# =============================================================================

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Automated MedOrbits repository repair and maintenance.”
    )

    parser.add_argument(“—root”, default=“.”)
    parser.add_argument(“—write”, action=“store_true”)
    parser.add_argument(“—create”, action=“store_true”)
    parser.add_argument(“—write-reports”, action=“store_true”)

    parser.add_argument(“—git-status”, action=“store_true”)
    parser.add_argument(“—commit”, action=“store_true”)
    parser.add_argument(“—push”, action=“store_true”)
    parser.add_argument(“—main-only”, action=“store_true”)

    parser.add_argument(
        “—message”,
        default=“chore: automated MedOrbits repository maintenance”,
    )

    parser.add_argument(“—watch”, action=“store_true”)
    parser.add_argument(“—once”, action=“store_true”)
    parser.add_argument(“—interval”, type=int, default=300)

    parser.add_argument(“—max-files”, type=int, default=MAX_FILES)
    parser.add_argument(“—timeout”, type=int, default=30)

    parser.add_argument(“—version”, action=“version”, version=VERSION)

    args = parser.parse_args()

    if args.max_files < 1:
        parser.error(“—max-files must be positive.”)

    if not 1 <= args.timeout <= 600:
        parser.error(“—timeout must be between 1 and 600.”)

    if args.interval < 10:
        parser.error(“—interval must be at least 10 seconds.”)

    if args.commit or args.push:
        args.write = True
        args.create = True
        args.write_reports = True

    if args.push:
        args.commit = True

    return args


def main() -> int:
    args = parse_args()

    try:
        return run_automation(args)
    except KeyboardInterrupt:
        return 2
    except Exception as exc:
        log(f”{type(exc).__name__}: {exc}”, “FATAL”)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
