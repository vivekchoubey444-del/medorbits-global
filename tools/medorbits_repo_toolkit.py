#!/usr/bin/env python3
# MEDORBITS - Repository Toolkit
# ================================
#
# Version: 3.1.0
# Python: 3.10+
# Dependencies: Python standard library only.
#
# Commands:
#     inspect
#     validate
#     organize
#     create
#     download
#     pages
#     audit-pages
#
# Examples:
#     python tools/medorbits_repo_toolkit.py inspect
#     python tools/medorbits_repo_toolkit.py validate
#     python tools/medorbits_repo_toolkit.py organize
#     python tools/medorbits_repo_toolkit.py organize —apply
#     python tools/medorbits_repo_toolkit.py create —manifest tools/content-manifest.json
#     python tools/medorbits_repo_toolkit.py download —manifest tools/content-manifest.json
#     python tools/medorbits_repo_toolkit.py pages
#     python tools/medorbits_repo_toolkit.py pages —discover
#     python tools/medorbits_repo_toolkit.py audit-pages
#
# Safety:
#     - Write operations are dry-run by default.
#     - Existing files are preserved unless —update is explicitly supplied.
#     - Page updates create backups before replacement.
#     - Downloads require explicit manifest entries and exact host allowlisting.
#     - Downloads require HTTPS, reject redirects, and have a byte limit.
#     - Downloaded files are never executed.
#     - SQL is inspected but never executed.
#     - Repository-relative paths are checked for traversal and symlink escapes.
#     - Symlinks are not followed during repository scans.
#     - No automatic source-code repairs are performed.
#
# Important:
#     DNS addresses are checked before download, but urllib performs its own
#     hostname resolution when connecting. This standard-library implementation
#     therefore does not claim to eliminate DNS-rebinding races. For hostile
#     networks or high-assurance downloads, use a transport with destination-IP
#     pinning and TLS hostname verification.
#
# Exit codes:
#     0 = Command completed without validation errors
#     1 = Report contains one or more errors
#     2 = Invalid configuration or execution error

from __future__ import annotations

import argparse
import ast
from collections.abc import Iterable
from dataclasses import asdict, dataclass, field
import hashlib
import html
from html.parser import HTMLParser
import ipaddress
import json
import os
from pathlib import Path
import re
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from typing import Any
import urllib.error
import urllib.parse
import urllib.request
from urllib.request import (
    HTTPRedirectHandler,
    HTTPSHandler,
    ProxyHandler,
    build_opener,
)

VERSION = “3.1.0”
APP_NAME = “MedOrbits”
USER_AGENT = f”MedOrbitsRepositoryToolkit/{VERSION}”

MAX_DOWNLOAD_BYTES_DEFAULT = 20 * 1024 * 1024
DOWNLOAD_TIMEOUT_DEFAULT = 20
DEFAULT_MANIFEST = “tools/content-manifest.json”
DEFAULT_PAGE_MANIFEST = “tools/site-pages.json”

DEFAULT_SKIP_DIRS = {
    “.git”, “.hg”, “.svn”, “node_modules”, “.venv”, “venv”,
    “__pycache__”, “.pytest_cache”, “.mypy_cache”, “.ruff_cache”,
    “dist”, “build”, “coverage”, “.next”, “.cache”, “.idea”,
    “.vscode”, “vendor”, “third_party”, “generated”,
}
PAGE_SKIP_DIRS = DEFAULT_SKIP_DIRS | {
    “.vercel”, “.netlify”, “playwright-report”, “test-results”,
}

EXTENSION_TARGETS = {
    “.pdf”: “docs”, “.doc”: “docs”, “.docx”: “docs”,
    “.odt”: “docs”, “.rtf”: “docs”, “.txt”: “docs”, “.md”: “docs”,
    “.csv”: “data”, “.xlsx”: “data”, “.xls”: “data”, “.ods”: “data”,
    “.jpg”: “assets/images”, “.jpeg”: “assets/images”,
    “.png”: “assets/images”, “.webp”: “assets/images”,
    “.gif”: “assets/images”, “.svg”: “assets/images”,
    “.avif”: “assets/images”, “.ico”: “assets/images”,
    “.html”: “pages”, “.htm”: “pages”,
    “.css”: “assets/css”, “.js”: “assets/js”, “.mjs”: “assets/js”,
    “.json”: “data”, “.jsonl”: “data”,
    “.yaml”: “config”, “.yml”: “config”,
    “.sql”: “database/sql”, “.py”: “python”,
}
PAGE_EXTENSIONS = {“.html”, “.htm”}

PAGE_DEFAULTS = {
    “brand”: “MedOrbits”,
    “language”: “en”,
    “description”: (
        “Explore education, medical admissions, colleges, courses, “
        “careers, study opportunities and guidance with MedOrbits.”
    ),
    “primary_color”: “#174a83”,
    “secondary_color”: “#6f4a83”,
    “accent_color”: “#c9a66b”,
    “background_color”: “#edf3fa”,
}


# ———————————————————————
# REPORTING
# ———————————————————————

@dataclass
class Issue:
    severity: str
    code: str
    path: str
    message: str


@dataclass
class Report:
    root: str
    version: str = VERSION
    files_scanned: int = 0
    issues: list[Issue] = field(default_factory=list)
    actions: list[str] = field(default_factory=list)

    def add(
        self,
        severity: str,
        code: str,
        path: Path | str,
        message: str,
    ) -> None:
        try:
            shown = Path(path).resolve().relative_to(
                Path(self.root).resolve()
            ).as_posix()
        except (ValueError, OSError):
            shown = str(path)
        self.issues.append(Issue(severity, code, shown, message))

    @property
    def error_count(self) -> int:
        return sum(item.severity == “ERROR” for item in self.issues)

    @property
    def warning_count(self) -> int:
        return sum(item.severity == “WARN” for item in self.issues)


def print_report(report: Report) -> None:
    print(f”\n{APP_NAME} Repository Manager v{report.version}”)
    print(f”Repository: {report.root}”)
    print(f”Files scanned: {report.files_scanned}”)

    for action in report.actions:
        print(f”[ACTION] {action}”)

    for issue in report.issues:
        print(
            f”[{issue.severity}] {issue.code} “
            f”{issue.path}: {issue.message}”
        )

    print(
        f”\nSummary: {report.error_count} error(s), “
        f”{report.warning_count} warning(s).”
    )


# ———————————————————————
# PATH SAFETY
# ———————————————————————

def safe_relative_path(value: str) -> Path:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(“Path must be a non-empty string.”)

    raw = value.replace(“\\”, “/“)

    if “\x00” in raw:
        raise ValueError(“NUL bytes are not allowed in paths.”)

    if raw.startswith(“/“) or re.match(r”^[A-Za-z]:”, raw):
        raise ValueError(f”Absolute paths are not allowed: {value}”)

    parts = raw.split(“/“)
    if any(part in {“”, “.”, “..”} for part in parts):
        raise ValueError(
            f”Empty, dot and traversal path segments are not allowed: {value}”
        )

    return Path(*parts)


def contained_path(root: Path, relative: str | Path) -> Path:
    root_resolved = root.resolve()
    relative_path = Path(relative)

    if relative_path.is_absolute() or any(
        part in {“.”, “..”} for part in relative_path.parts
    ):
        raise ValueError(
            f”Path must be a clean repository-relative path: {relative}”
        )

    # Inspect the lexical path before resolving it. Resolving first would
    # erase evidence that an intermediate component was a symlink.
    lexical = root_resolved / relative_path
    current = root_resolved

    for part in relative_path.parts:
        current = current / part
        if current.is_symlink():
            raise ValueError(
                f”Symbolic-link path component is not permitted: {current}”
            )

    candidate = lexical.resolve(strict=False)

    try:
        candidate.relative_to(root_resolved)
    except ValueError as exc:
        raise ValueError(
            f”Path escapes repository root: {relative}”
        ) from exc

    return candidate


def resolve_manifest_path(root: Path, value: str) -> Path:
    return contained_path(root, safe_relative_path(value))


def relative_display(path: Path, root: Path) -> str:
    try:
        return path.resolve().relative_to(root.resolve()).as_posix()
    except (ValueError, OSError):
        return path.as_posix()


def iter_files(
    root: Path,
    skip_dirs: set[str] | None = None,
) -> Iterable[Path]:
    skipped = DEFAULT_SKIP_DIRS if skip_dirs is None else skip_dirs
    root = root.resolve()

    for current, dirs, filenames in os.walk(root, followlinks=False):
        current_path = Path(current)
        dirs[:] = sorted(
            name for name in dirs
            if name not in skipped
            and not (current_path / name).is_symlink()
        )

        for filename in sorted(filenames):
            path = current_path / filename
            if path.is_symlink() or not path.is_file():
                continue
            yield path


def detect_text_encoding(path: Path) -> tuple[str, str]:
    raw = path.read_bytes()
    if b”\x00” in raw[:8192]:
        raise UnicodeError(“File appears to be binary.”)
    try:
        return raw.decode(“utf-8-sig”), “utf-8”
    except UnicodeDecodeError:
        return raw.decode(“latin-1”), “latin-1”


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open(“rb”) as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b””):
            digest.update(block)
    return digest.hexdigest()


def load_manifest(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding=“utf-8-sig”))
    except FileNotFoundError as exc:
        raise ValueError(f”Manifest not found: {path}”) from exc
    except json.JSONDecodeError as exc:
        raise ValueError(
            f”Invalid manifest JSON at line {exc.lineno}, “
            f”column {exc.colno}: {exc.msg}”
        ) from exc

    if not isinstance(data, dict):
        raise ValueError(“Manifest root must be a JSON object.”)
    return data


def write_new_file(path: Path, content: str) -> bool:
    “””Create a file exclusively; never overwrite an existing path.”””
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.is_symlink():
        raise ValueError(“Symbolic-link file targets are rejected.”)
    with path.open(“x”, encoding=“utf-8”, newline=“\n”) as stream:
        stream.write(content)
    return True


def atomic_replace_text(path: Path, content: str) -> None:
    “””Atomically replace a text file using a temporary sibling.”””
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary_name = tempfile.mkstemp(
        prefix=f”.{path.name}.”,
        suffix=“.tmp”,
        dir=str(path.parent),
    )
    temporary = Path(temporary_name)
    try:
        with os.fdopen(fd, “w”, encoding=“utf-8”, newline=“\n”) as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def backup_file(root: Path, target: Path) -> Path:
    root = root.resolve()
    target = target.resolve()
    target.relative_to(root)

    stamp = time.strftime(“%Y%m%d-%H%M%S”)
    relative = target.relative_to(root)
    backup = contained_path(root, Path(“backups”) / stamp / relative)
    backup.parent.mkdir(parents=True, exist_ok=True)

    candidate = backup
    counter = 1
    while candidate.exists() or candidate.is_symlink():
        candidate = backup.with_name(f”{backup.name}.{counter}”)
        counter += 1

    shutil.copy2(target, candidate)
    return candidate


def write_report(report: Report, path: Path, root: Path) -> None:
    path = contained_path(root, path.relative_to(root))
    payload = {
        “application”: APP_NAME,
        “tool”: “Repository Manager”,
        “version”: report.version,
        “generated_at”: datetime.now(timezone.utc).isoformat(),
        “root”: report.root,
        “files_scanned”: report.files_scanned,
        “errors”: report.error_count,
        “warnings”: report.warning_count,
        “issues”: [asdict(issue) for issue in report.issues],
        “actions”: report.actions,
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    atomic_replace_text(
        path,
        json.dumps(payload, indent=2, ensure_ascii=False) + “\n”,
    )


# ———————————————————————
# VALIDATION
# ———————————————————————

class HTMLReferenceParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.references: list[tuple[str, str]] = []
        self.ids: set[str] = set()
        self.links: list[str] = []
        self.title_parts: list[str] = []
        self.in_title = False
        self.has_html = False
        self.has_head = False
        self.has_body = False
        self.has_main = False
        self.has_h1 = False
        self.has_footer = False
        self.has_viewport = False
        self.has_description = False
        self.main_count = 0
        self.heading_count = 0
        self.form_count = 0
        self.image_count = 0
        self.script_count = 0
        self.stylesheet_count = 0

    def handle_starttag(self, tag: str, attrs: list) -> None:
        tag = tag.lower()
        values = dict(attrs)

        if tag == “html”:
            self.has_html = True
        elif tag == “head”:
            self.has_head = True
        elif tag == “body”:
            self.has_body = True
        elif tag == “main”:
            self.has_main = True
            self.main_count += 1
        elif tag == “title”:
            self.in_title = True
        elif tag == “meta”:
            name = (values.get(“name”) or “”).lower()
            self.has_viewport |= name == “viewport”
            self.has_description |= name == “description”
        elif tag in {“h1”, “h2”, “h3”}:
            self.heading_count += 1
            self.has_h1 |= tag == “h1”
        elif tag == “footer”:
            self.has_footer = True
        elif tag == “form”:
            self.form_count += 1
        elif tag == “img”:
            self.image_count += 1
        elif tag == “script”:
            self.script_count += 1
        elif tag == “link”:
            rel = (values.get(“rel”) or “”).lower().split()
            self.stylesheet_count += “stylesheet” in rel

        element_id = values.get(“id”)
        if element_id:
            self.ids.add(element_id)

        for attribute in (“src”, “href”, “poster”, “action”, “data”):
            value = values.get(attribute)
            if value:
                self.references.append((attribute, value))

        if tag == “a” and values.get(“href”):
            self.links.append(values[“href”])

        srcset = values.get(“srcset”)
        if srcset:
            for item in srcset.split(“,”):
                parts = item.strip().split()
                if parts:
                    self.references.append((“srcset”, parts[0]))

        style = values.get(“style”)
        if style:
            for match in re.finditer(
                r”””url\(\s*([“’]?)(.*?)\1\s*\)”””,
                style,
                flags=re.IGNORECASE,
            ):
                if match.group(2):
                    self.references.append((“style-url”, match.group(2)))

    def handle_startendtag(self, tag: str, attrs: list) -> None:
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == “title”:
            self.in_title = False

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_parts.append(data)


PageLinkParser = HTMLReferenceParser


def resolve_local_reference(
    source: Path,
    value: str,
    root: Path,
) -> Path | None:
    value = value.strip()
    try:
        parsed = urllib.parse.urlsplit(value)
    except ValueError as exc:
        raise ValueError(f”Malformed reference: {value}”) from exc

    if parsed.scheme or parsed.netloc:
        return None

    clean = urllib.parse.unquote(parsed.path)
    if not clean:
        return None
    if “\x00” in clean:
        raise ValueError(“NUL bytes are not permitted in references.”)

    clean = clean.replace(“\\”, “/“)
    if clean.startswith(“/“):
        relative = safe_relative_path(clean.lstrip(“/“))
        candidate = contained_path(root, relative)
    else:
        # Resolve relative to source while enforcing repository containment.
        candidate = (source.parent / clean).resolve(strict=False)
        try:
            candidate.relative_to(root.resolve())
        except ValueError as exc:
            raise ValueError(
                f”Reference escapes repository root: {value}”
            ) from exc

        current = root.resolve()
        for part in candidate.relative_to(root.resolve()).parts:
            current = current / part
            if current.is_symlink():
                raise ValueError(
                    f”Reference traverses a symbolic link: {value}”
                )
    return candidate


def parse_html(path: Path) -> tuple[str, HTMLReferenceParser]:
    source, _ = detect_text_encoding(path)
    parser = HTMLReferenceParser()
    parser.feed(source)
    parser.close()
    return source, parser


def check_html(path: Path, root: Path, report: Report) -> None:
    try:
        _, parser = parse_html(path)
    except Exception as exc:
        report.add(“ERROR”, “HTML_PARSE”, path, str(exc))
        return

    for attribute, value in parser.references:
        stripped = value.strip()
        if not stripped or stripped.startswith(
            (“#”, “mailto:”, “tel:”, “javascript:”, “data:”, “blob:”)
        ):
            continue
        try:
            target = resolve_local_reference(path, value, root)
        except ValueError as exc:
            report.add(
                “WARN”,
                “HTML_UNSAFE_REFERENCE”,
                path,
                f”{attribute}={value!r}: {exc}”,
            )
            continue
        if target is not None and not target.exists():
            report.add(
                “WARN”,
                “HTML_BROKEN_REFERENCE”,
                path,
                f”Missing local {attribute}: {value}”,
            )

    checks = [
        (parser.has_html, “HTML_NO_ROOT”, “Missing html element.”),
        (parser.has_head, “HTML_NO_HEAD”, “Missing head element.”),
        (parser.has_body, “HTML_NO_BODY”, “Missing body element.”),
        (parser.has_viewport, “HTML_NO_VIEWPORT”, “Missing responsive viewport metadata.”),
        (parser.has_description, “HTML_NO_DESCRIPTION”, “Missing meta description.”),
        (parser.has_main, “HTML_NO_MAIN”, “Missing main element.”),
        (parser.has_h1, “HTML_NO_H1”, “Missing primary heading.”),
    ]
    for passed, code, message in checks:
        if not passed:
            report.add(“WARN”, code, path, message)


def check_css(path: Path, report: Report) -> None:
    try:
        source, _ = detect_text_encoding(path)
    except (OSError, UnicodeError) as exc:
        report.add(“WARN”, “CSS_READ”, path, str(exc))
        return

    stripped = re.sub(r”/\*.*?\*/“, “”, source, flags=re.S)
    if stripped.count(“{“) != stripped.count(“}”):
        report.add(“ERROR”, “CSS_BRACES”, path, “Unbalanced CSS braces.”)
    if stripped.count(“(“) != stripped.count(“)”):
        report.add(“WARN”, “CSS_PARENTHESES”, path, “Possible unbalanced CSS parentheses.”)


def check_javascript(path: Path, report: Report) -> None:
    node = shutil.which(“node”)
    if not node:
        report.add(
            “WARN”,
            “JS_CHECK_UNAVAILABLE”,
            path,
            “Node.js unavailable; JavaScript syntax was not checked.”,
        )
        return

    try:
        result = subprocess.run(
            [node, “—check”, str(path)],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        report.add(“WARN”, “JS_CHECK_FAILED”, path, str(exc))
        return

    if result.returncode:
        lines = (result.stderr or result.stdout).strip().splitlines()
        report.add(
            “ERROR”,
            “JS_SYNTAX”,
            path,
            “ “.join(lines[-3:])[:700],
        )


def check_python(path: Path, report: Report) -> None:
    try:
        source, _ = detect_text_encoding(path)
        ast.parse(source, filename=str(path))
    except SyntaxError as exc:
        report.add(
            “ERROR”,
            “PYTHON_SYNTAX”,
            path,
            f”Line {exc.lineno}, column {exc.offset}: {exc.msg}”,
        )
    except (OSError, UnicodeError) as exc:
        report.add(“WARN”, “PYTHON_READ”, path, str(exc))


def check_json(path: Path, report: Report) -> None:
    try:
        json.loads(path.read_text(encoding=“utf-8-sig”))
    except json.JSONDecodeError as exc:
        report.add(
            “ERROR”,
            “JSON_SYNTAX”,
            path,
            f”Line {exc.lineno}, column {exc.colno}: {exc.msg}”,
        )
    except (OSError, UnicodeError) as exc:
        report.add(“ERROR”, “JSON_READ”, path, str(exc))


def check_jsonl(path: Path, report: Report) -> None:
    try:
        lines = path.read_text(encoding=“utf-8-sig”).splitlines()
        for number, line in enumerate(lines, 1):
            if line.strip():
                try:
                    json.loads(line)
                except json.JSONDecodeError as exc:
                    raise ValueError(
                        f”Line {number}, column {exc.colno}: {exc.msg}”
                    ) from exc
    except (OSError, UnicodeError, ValueError) as exc:
        report.add(“ERROR”, “JSONL_SYNTAX”, path, str(exc))


def check_sql(path: Path, report: Report) -> None:
    try:
        source, _ = detect_text_encoding(path)
    except (OSError, UnicodeError) as exc:
        report.add(“WARN”, “SQL_READ”, path, str(exc))
        return

    if not source.strip():
        report.add(“WARN”, “SQL_EMPTY”, path, “SQL file is empty.”)

    if re.search(
        r”\b(DROP\s+DATABASE|TRUNCATE\s+TABLE)\b”,
        source,
        flags=re.I,
    ):
        report.add(
            “WARN”,
            “SQL_DESTRUCTIVE_STATEMENT”,
            path,
            “Potentially destructive SQL found. It was not executed.”,
        )


def validate_repository(root: Path, report: Report) -> None:
    files = list(iter_files(root))
    report.files_scanned = len(files)

    for path in files:
        suffix = path.suffix.lower()
        if suffix == “.py”:
            check_python(path, report)
        elif suffix == “.json”:
            check_json(path, report)
        elif suffix == “.jsonl”:
            check_jsonl(path, report)
        elif suffix in PAGE_EXTENSIONS:
            check_html(path, root, report)
        elif suffix == “.css”:
            check_css(path, report)
        elif suffix in {“.js”, “.mjs”, “.cjs”}:
            check_javascript(path, report)
        elif suffix == “.sql”:
            check_sql(path, report)

    report.actions.append(
        f”Validated {len(files)} files without executing project code.”
    )


# ———————————————————————
# INSPECT AND ORGANIZE
# ———————————————————————

def inspect_repository(root: Path, report: Report) -> None:
    counts: dict[str, int] = {}
    for path in iter_files(root):
        extension = path.suffix.lower() or “[no extension]”
        counts[extension] = counts.get(extension, 0) + 1
    report.files_scanned = sum(counts.values())
    report.actions.append(“Extension inventory:”)
    for extension, count in sorted(counts.items()):
        report.actions.append(f”  {extension}: {count}”)


def organize_repository(root: Path, apply: bool, report: Report) -> None:
    root = root.resolve()
    excluded = {
        “.html”, “.htm”, “.py”, “.js”, “.mjs”,
        “.css”, “.json”, “.sql”,
    }
    proposals: list[tuple[Path, Path]] = []

    for source in iter_files(root):
        relative = source.relative_to(root)
        if len(relative.parts) < 2:
            continue

        suffix = source.suffix.lower()
        folder = EXTENSION_TARGETS.get(suffix)
        if not folder or suffix in excluded:
            continue
        if relative.parts[0] in {
            “assets”, “docs”, “data”, “config”, “database”,
        }:
            continue

        target = contained_path(root, Path(folder) / source.name)
        if target.exists() or target.is_symlink():
            report.add(
                “WARN”,
                “ORGANIZE_COLLISION”,
                source,
                f”Target exists: {relative_display(target, root)}”,
            )
            continue
        proposals.append((source, target))

    if not proposals:
        report.actions.append(“No safe organization moves found.”)
        return

    for source, target in proposals:
        report.actions.append(
            f”{‘MOVE’ if apply else ‘WOULD MOVE’}: “
            f”{relative_display(source, root)} -> “
            f”{relative_display(target, root)}”
        )
        if not apply:
            continue
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            if target.exists() or target.is_symlink():
                report.add(
                    “WARN”, “ORGANIZE_RACE”, source,
                    “Target appeared during operation; skipped.”,
                )
                continue
            shutil.move(str(source), str(target))
        except OSError as exc:
            report.add(“ERROR”, “ORGANIZE_FAILED”, source, str(exc))

    if apply:
        report.actions.append(
            “Moves applied. Review references and inspect the Git diff.”
        )


# ———————————————————————
# MANIFEST-BASED FILE CREATION
# ———————————————————————

def create_from_manifest(
    root: Path,
    manifest_path: Path,
    apply: bool,
    report: Report,
) -> None:
    manifest = load_manifest(manifest_path)
    entries = manifest.get(“files”, [])
    if not isinstance(entries, list):
        raise ValueError(“Manifest ‘files’ must be a list.”)

    for entry in entries:
        if not isinstance(entry, dict):
            report.add(
                “ERROR”, “MANIFEST_ENTRY”, manifest_path,
                “Each file entry must be an object.”,
            )
            continue

        try:
            relative = safe_relative_path(entry.get(“path”, “”))
            target = contained_path(root, relative)
        except (ValueError, TypeError) as exc:
            report.add(“ERROR”, “MANIFEST_PATH”, manifest_path, str(exc))
            continue

        content = entry.get(“content”, “”)
        if not isinstance(content, str):
            report.add(
                “ERROR”, “MANIFEST_CONTENT”, relative,
                “File content must be a string.”,
            )
            continue

        if target.exists() or target.is_symlink():
            report.add(
                “WARN”, “CREATE_EXISTS”, relative,
                “Existing path preserved.”,
            )
            continue

        report.actions.append(
            f”{‘CREATE’ if apply else ‘WOULD CREATE’}: {relative.as_posix()}”
        )
        if apply:
            try:
                write_new_file(target, content)
            except FileExistsError:
                report.add(
                    “WARN”, “CREATE_RACE”, relative,
                    “Path appeared during creation.”,
                )
            except (OSError, ValueError) as exc:
                report.add(“ERROR”, “CREATE_FAILED”, relative, str(exc))


# ———————————————————————
# SECURE DOWNLOADS
# ———————————————————————

class NoRedirectHandler(HTTPRedirectHandler):
    “””Reject all HTTP redirects.”””

    def redirect_request(
        self,
        request: urllib.request.Request,
        response: Any,
        code: int,
        message: str,
        headers: Any,
        newurl: str,
    ) -> None:
        return None


def build_download_opener():
    # Disable environment-derived proxies so an untrusted proxy cannot
    # silently change the destination or bypass local DNS checks.
    return build_opener(
        ProxyHandler({}),
        HTTPSHandler(context=ssl.create_default_context()),
        NoRedirectHandler(),
    )


def normalize_hostname(hostname: str) -> str:
    try:
        normalized = hostname.encode(“idna”).decode(“ascii”).lower()
    except UnicodeError as exc:
        raise ValueError(“Hostname contains invalid IDN characters.”) from exc

    if (
        not normalized
        or len(normalized) > 253
        or not re.fullmatch(
            r”(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)”
            r”(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*”,
            normalized,
        )
    ):
        raise ValueError(“Hostname is malformed.”)

    return normalized


def reject_url_path_traversal(path: str) -> None:
    decoded = urllib.parse.unquote(path, errors=“strict”)
    if “\x00” in decoded or “\\” in decoded:
        raise ValueError(“Download URL path contains unsafe characters.”)
    if any(part in {“.”, “..”} for part in decoded.split(“/“)):
        raise ValueError(“Download URL path traversal is not permitted.”)


def validate_allowed_hosts(values: list[Any]) -> set[str]:
    if not isinstance(values, list):
        raise ValueError(“Allowed hosts must be provided as a list.”)

    hosts: set[str] = set()
    for value in values:
        if not isinstance(value, str):
            raise ValueError(“Every allowed host must be a string.”)
        host = value.strip().lower()
        if not host:
            continue
        if any(char in host for char in (“/“, “\\”, “@“, “:”, “%”, “*”)):
            raise ValueError(f”Invalid allowed hostname: {value!r}”)
        hosts.add(normalize_hostname(host))

    if not hosts:
        raise ValueError(“At least one allowed download hostname is required.”)
    return hosts


def validate_download_url(
    url: str,
    allowed_hosts: set[str],
) -> tuple[str, str]:
    if not isinstance(url, str) or not url.strip():
        raise ValueError(“Download URL must be a non-empty string.”)

    url = url.strip()
    if any(ord(char) < 32 or char.isspace() for char in url):
        raise ValueError(
            “Download URL contains whitespace or control characters.”
        )
    if re.search(r”%(?![0-9a-fA-F]{2})”, url):
        raise ValueError(“Download URL contains malformed percent encoding.”)

    try:
        parsed = urllib.parse.urlsplit(url)
        hostname = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise ValueError(f”Invalid download URL: {exc}”) from exc

    if parsed.scheme.lower() != “https”:
        raise ValueError(“Only HTTPS download URLs are permitted.”)
    if not parsed.netloc or not hostname:
        raise ValueError(“Download URL must contain a valid hostname.”)
    if parsed.username is not None or parsed.password is not None:
        raise ValueError(“Embedded URL credentials are rejected.”)
    if parsed.fragment:
        raise ValueError(“Download URL fragments are not permitted.”)
    if port not in (None, 443):
        raise ValueError(“Downloads are restricted to HTTPS port 443.”)
    if “%” in parsed.netloc:
        raise ValueError(“Encoded characters in URL authority are rejected.”)

    normalized_hostname = normalize_hostname(hostname)
    normalized_allowlist = {
        normalize_hostname(item) for item in allowed_hosts
    }
    if normalized_hostname not in normalized_allowlist:
        raise ValueError(
            f”Host ‘{normalized_hostname}’ is not allowlisted.”
        )

    reject_url_path_traversal(parsed.path)

    # Resolve IP literals directly; otherwise inspect every DNS answer.
    try:
        literal_ip = ipaddress.ip_address(normalized_hostname)
    except ValueError:
        literal_ip = None

    if literal_ip is not None:
        if not literal_ip.is_global:
            raise ValueError(
                “Download URL resolves to a non-public IP address.”
            )
    else:
        try:
            records = socket.getaddrinfo(
                normalized_hostname,
                443,
                type=socket.SOCK_STREAM,
            )
        except OSError as exc:
            raise ValueError(
                “Download hostname could not be resolved.”
            ) from exc

        if not records:
            raise ValueError(“Download hostname returned no addresses.”)

        for record in records:
            try:
                address = ipaddress.ip_address(record[4][0])
            except ValueError as exc:
                raise ValueError(
                    “DNS returned an invalid IP address.”
                ) from exc
            if not address.is_global:
                raise ValueError(
                    “Download hostname resolves to a non-public IP address.”
                )

    return url, normalized_hostname


def download_from_manifest(
    root: Path,
    manifest_path: Path,
    apply: bool,
    report: Report,
    max_bytes: int,
    allowed_hosts: set[str],
) -> None:
    if max_bytes <= 0:
        raise ValueError(“—max-bytes must be positive.”)

    manifest = load_manifest(manifest_path)
    entries = manifest.get(“downloads”, [])
    if not isinstance(entries, list):
        raise ValueError(“Manifest ‘downloads’ must be a list.”)
    if not allowed_hosts:
        raise ValueError(“At least one allowed download host is required.”)

    opener = build_download_opener()
    root = root.resolve()

    for entry in entries:
        if not isinstance(entry, dict):
            report.add(
                “ERROR”, “DOWNLOAD_ENTRY”, manifest_path,
                “Each download entry must be an object.”,
            )
            continue

        url = entry.get(“url”)
        relative_value = entry.get(“path”)
        temporary: Path | None = None

        if not isinstance(url, str) or not isinstance(relative_value, str):
            report.add(
                “ERROR”, “DOWNLOAD_FIELDS”, manifest_path,
                “Each download requires string ‘url’ and ‘path’ fields.”,
            )
            continue

        try:
            relative = safe_relative_path(relative_value)
            target = contained_path(root, relative)

            if target.exists() or target.is_symlink():
                report.add(
                    “WARN”, “DOWNLOAD_EXISTS”, relative,
                    “Existing target preserved.”,
                )
                continue

            validated_url, hostname = validate_download_url(url, allowed_hosts)
            report.actions.append(
                f”{‘DOWNLOAD’ if apply else ‘WOULD DOWNLOAD’}: “
                f”{validated_url} -> {relative.as_posix()}”
            )
            if not apply:
                continue

            target.parent.mkdir(parents=True, exist_ok=True)
            # Re-check after directory creation, before network activity.
            target = contained_path(root, relative)
            if target.exists() or target.is_symlink():
                raise FileExistsError(
                    “Download target appeared before request.”
                )

            request = urllib.request.Request(
                validated_url,
                headers={
                    “User-Agent”: USER_AGENT,
                    “Accept”: “*/*”,
                    “Connection”: “close”,
                },
                method=“GET”,
            )

            fd, temporary_name = tempfile.mkstemp(
                prefix=“.medorbits-download-“,
                dir=str(target.parent),
            )
            temporary = Path(temporary_name)
            total = 0
            digest = hashlib.sha256()

            with os.fdopen(fd, “wb”) as output:
                with opener.open(
                    request,
                    timeout=DOWNLOAD_TIMEOUT_DEFAULT,
                ) as response:
                    final = urllib.parse.urlsplit(response.geturl())
                    final_host = (
                        normalize_hostname(final.hostname or “”)
                        if final.hostname else “”
                    )
                    if (
                        final.scheme.lower() != “https”
                        or final_host != hostname
                        or final.port not in (None, 443)
                    ):
                        raise ValueError(
                            “Response URL does not match the validated HTTPS host.”
                        )

                    content_length = response.headers.get(“Content-Length”)
                    if content_length is not None:
                        try:
                            declared = int(content_length)
                        except ValueError as exc:
                            raise ValueError(
                                “Invalid Content-Length header.”
                            ) from exc
                        if declared < 0 or declared > max_bytes:
                            raise ValueError(“Download exceeds size limit.”)

                    while True:
                        block = response.read(64 * 1024)
                        if not block:
                            break
                        total += len(block)
                        if total > max_bytes:
                            raise ValueError(“Download exceeds size limit.”)
                        digest.update(block)
                        output.write(block)

                    output.flush()
                    os.fsync(output.fileno())

            # Hard-link creation is exclusive: it cannot overwrite an
            # existing target on the same filesystem.
            os.link(temporary, target)
            temporary.unlink()
            temporary = None

            report.actions.append(
                f”DOWNLOADED: {relative.as_posix()} “
                f”({total} bytes; sha256={digest.hexdigest()})”
            )

        except urllib.error.HTTPError as exc:
            report.add(
                “ERROR”, “DOWNLOAD_HTTP_ERROR”, relative_value,
                f”Server rejected download: HTTP {exc.code}.”,
            )
        except urllib.error.URLError:
            report.add(
                “ERROR”, “DOWNLOAD_NETWORK_ERROR”, relative_value,
                “Network request failed or a redirect was rejected.”,
            )
        except (OSError, TimeoutError, ValueError) as exc:
            report.add(
                “ERROR”, “DOWNLOAD_FAILED”, relative_value, str(exc)
            )
        finally:
            if temporary is not None:
                try:
                    temporary.unlink(missing_ok=True)
                except OSError:
                    report.add(
                        “WARN”, “DOWNLOAD_TEMP_CLEANUP”, relative_value,
                        “Could not remove temporary download file.”,
                    )


# ———————————————————————
# PAGE MANIFEST
# ———————————————————————

def default_page_manifest() -> dict[str, Any]:
    pages = [
        (“index.html”, “MedOrbits | Education and Admission Guidance”, “general”),
        (“pages/about.html”, “About MedOrbits”, “general”),
        (“pages/services.html”, “Education Consultancy Services”, “services”),
        (“pages/courses.html”, “Courses and Study Options”, “education”),
        (“pages/colleges.html”, “Colleges and Universities”, “education”),
        (“pages/mbbs.html”, “MBBS Admission Guide”, “admissions”),
        (“pages/bds.html”, “BDS Admission Guide”, “admissions”),
        (“pages/bams.html”, “BAMS and AYUSH Admission Guide”, “admissions”),
        (“pages/paramedical.html”, “Paramedical and Allied Health Courses”, “education”),
        (“pages/admission-guide.html”, “Admission Guide”, “admissions”),
        (“pages/documents.html”, “Admission Document Checklist”, “resources”),
        (“pages/careers.html”, “Careers and Opportunities”, “careers”),
        (“pages/faqs.html”, “Frequently Asked Questions”, “resources”),
        (“pages/contact.html”, “Contact MedOrbits”, “general”),
    ]
    return {
        “version”: 1,
        “settings”: dict(PAGE_DEFAULTS),
        “pages”: [
            {
                “path”: path,
                “title”: title,
                “description”: PAGE_DEFAULTS[“description”],
                “category”: category,
                “intro”: (
                    f”Explore {title.lower()}, review relevant requirements “
                    “and verify current information with official authorities.”
                ),
                “sections”: [
                    “Overview”,
                    “Requirements and eligibility”,
                    “Important considerations”,
                    “Next steps”,
                ],
                “related”: [],
            }
            for path, title, category in pages
        ],
    }


def load_page_manifest(path: Path) -> dict[str, Any]:
    manifest = load_manifest(path)
    pages = manifest.get(“pages”, [])
    if not isinstance(pages, list):
        raise ValueError(“’pages’ must be a list.”)

    seen: set[str] = set()
    for index, page in enumerate(pages):
        if not isinstance(page, dict):
            raise ValueError(f”Page entry {index} must be an object.”)

        relative = safe_relative_path(page.get(“path”, “”))
        if relative.suffix.lower() not in PAGE_EXTENSIONS:
            raise ValueError(
                f”Page path must end in .html or .htm: {relative}”
            )
        key = relative.as_posix().lower()
        if key in seen:
            raise ValueError(f”Duplicate page path: {relative}”)
        seen.add(key)

        for name in (“title”, “description”, “intro”, “category”):
            value = page.get(name)
            if value is not None and not isinstance(value, str):
                raise ValueError(f”Page field ‘{name}’ must be a string.”)

        for name in (“sections”, “related”, “keywords”):
            value = page.get(name)
            if value is not None and (
                not isinstance(value, list)
                or not all(isinstance(item, str) for item in value)
            ):
                raise ValueError(
                    f”Page field ‘{name}’ must be a list of strings.”
                )

        for related in page.get(“related”, []):
            safe_relative_path(related)

    settings = manifest.get(“settings”, {})
    if not isinstance(settings, dict):
        raise ValueError(“’settings’ must be an object.”)
    return manifest


def page_manifest_index(
    manifest: dict[str, Any],
) -> dict[str, dict[str, Any]]:
    return {
        safe_relative_path(page[“path”]).as_posix().lower(): page
        for page in manifest.get(“pages”, [])
    }


# ———————————————————————
# PAGE DISCOVERY
# ———————————————————————

def page_title_from_path(path: Path) -> str:
    if path.name.lower() in {“index.html”, “index.htm”}:
        if path.parent.name.lower() in {“”, “.”, “pages”}:
            return “Home”
        return path.parent.name.replace(“-“, “ “).replace(“_”, “ “).title()
    return path.stem.replace(“-“, “ “).replace(“_”, “ “).title()


def discover_page_links(
    root: Path,
    report: Report,
) -> tuple[list[dict[str, Any]], set[str]]:
    root = root.resolve()
    discovered: list[dict[str, Any]] = []
    linked_paths: set[str] = set()

    for path in iter_files(root, PAGE_SKIP_DIRS):
        if path.suffix.lower() not in PAGE_EXTENSIONS:
            continue
        try:
            source, parser = parse_html(path)
        except Exception as exc:
            report.add(“WARN”, “PAGE_DISCOVERY_READ”, path, str(exc))
            continue

        relative = relative_display(path, root)
        discovered.append({
            “path”: relative,
            “title”: “”.join(parser.title_parts).strip()
            or page_title_from_path(path),
            “source”: source,
            “parser”: parser,
        })

        for href in parser.links:
            try:
                target = resolve_local_reference(path, href, root)
            except ValueError as exc:
                report.add(
                    “WARN”, “PAGE_LINK_UNSAFE”, path,
                    f”Link {href!r}: {exc}”,
                )
                continue
            if target and target.suffix.lower() in PAGE_EXTENSIONS and target.exists():
                linked_paths.add(relative_display(target, root).lower())

    discovered.sort(key=lambda item: item[“path”].lower())
    return discovered, linked_paths


def slugify_page_name(value: str) -> str:
    value = value.strip().lower()
    value = re.sub(r”[^a-z0-9]+”, “-“, value).strip(“-“)
    return value or “section”


def relative_url(from_path: str, to_path: str) -> str:
    source_parent = Path(from_path).parent
    relative = os.path.relpath(
        Path(to_path).as_posix(),
        source_parent.as_posix(),
    ).replace(“\\”, “/“)
    return urllib.parse.quote(relative, safe=“/-._~”)


def page_escape(value: Any) -> str:
    return html.escape(str(value), quote=True)


def page_completeness(
    source: str,
    parser: HTMLReferenceParser,
) -> tuple[int, list[str]]:
    checks = {
        “HTML root”: parser.has_html,
        “head”: parser.has_head,
        “body”: parser.has_body,
        “responsive viewport”: parser.has_viewport,
        “meta description”: parser.has_description,
        “main content”: parser.has_main,
        “primary heading”: parser.has_h1,
        “page title”: bool(“”.join(parser.title_parts).strip()),
        “navigation”: bool(parser.links),
        “footer”: parser.has_footer,
    }
    missing = [name for name, present in checks.items() if not present]
    score = round(100 * (len(checks) - len(missing)) / len(checks))
    if not source.strip():
        return 0, list(checks)
    return score, missing


def infer_related_pages(
    page_path: str,
    manifest: dict[str, Any],
    all_pages: list[dict[str, Any]],
    limit: int = 6,
) -> list[dict[str, str]]:
    index = page_manifest_index(manifest)
    current_key = page_path.lower()
    current = index.get(current_key, {})
    candidates: list[dict[str, str]] = []
    seen = {current_key}

    def add(path: str) -> None:
        relative = safe_relative_path(path).as_posix()
        key = relative.lower()
        if key in seen:
            return
        seen.add(key)
        definition = index.get(key, {})
        candidates.append({
            “path”: relative,
            “title”: str(
                definition.get(“title”)
                or page_title_from_path(Path(relative))
            ),
        })

    for path in current.get(“related”, []):
        add(path)

    category = current.get(“category”)
    for item in all_pages:
        if len(candidates) >= limit:
            break
        definition = index.get(item[“path”].lower(), {})
        if category and definition.get(“category”) == category:
            add(item[“path”])

    for item in all_pages:
        if len(candidates) >= limit:
            break
        add(item[“path”])

    return candidates[:limit]


def shared_asset_path(
    root: Path,
    page_path: str,
    candidates: tuple[str, ...],
) -> str | None:
    for candidate in candidates:
        target = contained_path(root, safe_relative_path(candidate))
        if target.is_file() and not target.is_symlink():
            return relative_url(page_path, candidate)
    return None


# ———————————————————————
# PAGE RENDERING
# ———————————————————————

def render_page_navigation(
    page_path: str,
    pages: list[dict[str, Any]],
    limit: int = 8,
) -> str:
    links: list[str] = []
    for item in pages:
        if item[“path”].lower() == page_path.lower():
            continue
        href = relative_url(page_path, item[“path”])
        links.append(
            f’<a href=“{page_escape(href)}”>’
            f’{page_escape(item[“title”])}</a>’
        )
        if len(links) >= limit:
            break
    return “\n”.join(links)


def render_section(title: str, index: int) -> str:
    slug = slugify_page_name(title)
    heading = page_escape(title)
    return f”””
<section class=“content-section” id=“{slug}”>
  <div class=“section-heading”>
    <span class=“eyebrow”>SECTION {index:02d}</span>
    <h2>{heading}</h2>
  </div>
  <p>
    Explore the relevant requirements, available options and next steps
    for {heading.lower()}. Verify eligibility, fees, deadlines and
    official procedures with the relevant institution or authority
    before making an application or payment.
  </p>
</section>
“””.strip()


def render_page(
    root: Path,
    page_path: str,
    definition: dict[str, Any],
    all_pages: list[dict[str, Any]],
    manifest: dict[str, Any],
) -> str:
    settings = {**PAGE_DEFAULTS, **manifest.get(“settings”, {})}
    title = definition.get(“title”) or page_title_from_path(Path(page_path))
    description = definition.get(“description”) or settings[“description”]
    intro = definition.get(“intro”) or (
        f”Explore {title.lower()} and review the information needed “
        “to plan your next steps.”
    )
    brand = settings[“brand”]
    language = settings[“language”]

    colors = [
        settings.get(“primary_color”, PAGE_DEFAULTS[“primary_color”]),
        settings.get(“secondary_color”, PAGE_DEFAULTS[“secondary_color”]),
        settings.get(“accent_color”, PAGE_DEFAULTS[“accent_color”]),
        settings.get(“background_color”, PAGE_DEFAULTS[“background_color”]),
    ]
    for color in colors:
        if (
            not isinstance(color, str)
            or not re.fullmatch(r”#[0-9a-fA-F]{3,8}”, color)
        ):
            raise ValueError(f”Invalid theme color: {color!r}”)
    primary, secondary, accent, background = colors

    if not isinstance(brand, str) or not brand.strip():
        raise ValueError(“Page setting ‘brand’ must be a non-empty string.”)
    if not isinstance(language, str) or not re.fullmatch(r”[A-Za-z-]{2,20}”, language):
        raise ValueError(“Page setting ‘language’ is invalid.”)

    sections = definition.get(“sections”) or [
        “Overview”,
        “Requirements and eligibility”,
        “Important considerations”,
        “Next steps”,
    ]
    if not all(isinstance(item, str) and item.strip() for item in sections):
        raise ValueError(f”Invalid sections for page: {page_path}”)

    related = infer_related_pages(page_path, manifest, all_pages)
    nav_html = render_page_navigation(page_path, all_pages)
    related_html = “\n”.join(
        ‘<li><a href=“’
        + page_escape(relative_url(page_path, item[“path”]))
        + ‘”>’
        + page_escape(item[“title”])
        + “</a></li>”
        for item in related
    )
    sections_html = “\n\n”.join(
        render_section(section, number)
        for number, section in enumerate(sections, 1)
    )

    css_href = shared_asset_path(
        root,
        page_path,
        (
            “assets/css/style.css”,
            “assets/css/main.css”,
            “assets/css/global.css”,
            “assets/css/styles.css”,
            “assets/css/index.css”,
        ),
    )
    js_href = shared_asset_path(
        root,
        page_path,
        (
            “assets/js/main.js”,
            “assets/js/app.js”,
            “assets/js/global.js”,
            “assets/js/index.js”,
        ),
    )
    css_tag = (
        f’<link rel=“stylesheet” href=“{page_escape(css_href)}”>’
        if css_href else “”
    )
    js_tag = (
        f’<script src=“{page_escape(js_href)}” defer></script>’
        if js_href else “”
    )

    inline_css = “”
    if not css_href:
        inline_css = f”””
<style>
:root {{
  color-scheme: light;
  —brand-primary: {primary};
  —brand-secondary: {secondary};
  —brand-accent: {accent};
  —page-background: {background};
  —text: #182638;
  —muted: #52647a;
  —surface: #f8f5ef;
  —border: #d6dfeb;
  —radius: 20px;
  —shadow: 0 16px 48px rgba(22,45,70,.09);
  font-family: Inter, system-ui, -apple-system, “Segoe UI”, sans-serif;
}}
* {{ box-sizing: border-box; }}
html {{ scroll-behavior: smooth; }}
body {{
  margin: 0;
  background:
    radial-gradient(ellipse at top left, #d9e7f8 0, transparent 45%),
    linear-gradient(135deg, var(—page-background), #f2eaf5 55%, #e7efe9);
  color: var(—text);
  line-height: 1.7;
}}
a {{ color: var(—brand-primary); }}
a:focus-visible, button:focus-visible {{
  outline: 3px solid var(—brand-accent);
  outline-offset: 4px;
}}
.container {{ width: min(1120px, calc(100% - 36px)); margin-inline: auto; }}
.site-header {{
  position: sticky; top: 0; z-index: 10;
  background: rgba(239,244,250,.94);
  border-bottom: 1px solid var(—border);
  backdrop-filter: blur(14px);
}}
.header-inner {{
  display: flex; align-items: center; justify-content: space-between;
  gap: 20px; min-height: 76px; flex-wrap: wrap;
}}
.brand {{ font-size: 1.35rem; font-weight: 850; text-decoration: none; }}
.nav-links {{ display: flex; gap: 16px; flex-wrap: wrap; }}
.nav-links a {{ text-decoration: none; font-size: .93rem; font-weight: 650; }}
.hero {{ padding: clamp(56px, 9vw, 110px) 0 64px; }}
.hero-card {{
  padding: clamp(24px, 5vw, 64px);
  background: linear-gradient(135deg, #e5edf8, #f3e9f1 58%, #e7eee8);
  border: 1px solid rgba(255,255,255,.7);
  border-radius: 28px; box-shadow: var(—shadow);
}}
.eyebrow {{
  display: inline-block; color: var(—brand-secondary);
  font-size: .78rem; font-weight: 800; letter-spacing: .13em;
  text-transform: uppercase;
}}
h1 {{ font-size: clamp(2.2rem, 6vw, 4.4rem); line-height: 1.1; margin: 16px 0; }}
h2 {{ line-height: 1.25; font-size: clamp(1.45rem, 3vw, 2.2rem); }}
.hero p {{ max-width: 760px; font-size: 1.1rem; color: var(—muted); }}
.button {{
  display: inline-flex; align-items: center; justify-content: center;
  gap: 8px; padding: 12px 19px; border-radius: 999px;
  color: #fff; background: var(—brand-primary);
  text-decoration: none; font-weight: 750; border: 0;
}}
.button-secondary {{ background: var(—brand-secondary); }}
.content-section {{
  padding: 28px; margin: 24px 0;
  background: rgba(248,245,239,.88);
  border: 1px solid var(—border); border-radius: var(—radius);
}}
.content-section p {{ color: var(—muted); }}
.related-list {{
  display: grid; grid-template-columns: repeat(auto-fit,minmax(220px,1fr));
  gap: 12px; padding: 0; list-style: none;
}}
.related-list a {{
  display: block; height: 100%; padding: 16px;
  background: #e8eef7; border-radius: 14px;
  text-decoration: none; font-weight: 700;
}}
.site-footer {{
  margin-top: 60px; padding: 36px 0;
  background: #1c3048; color: #e9edf4;
}}
.site-footer a {{ color: #e5d3ae; }}
.footer-grid {{
  display: grid; grid-template-columns: repeat(auto-fit,minmax(180px,1fr));
  gap: 24px;
}}
.site-footer h2 {{ font-size: 1.1rem; }}
@media(max-width:640px) {{
  .header-inner {{ padding: 12px 0; }}
  .nav-links {{ gap: 10px; }}
  .hero {{ padding-top: 30px; }}
  .content-section {{ padding: 20px; }}
}}
@media(prefers-reduced-motion:reduce) {{
  html {{ scroll-behavior: auto; }}
  *,*::before,*::after {{
    animation-duration:.01ms!important;
    transition-duration:.01ms!important;
  }}
}}
</style>
“””

    home_href = relative_url(page_path, “index.html”)
    contact_href = relative_url(page_path, “pages/contact.html”)
    courses_href = relative_url(page_path, “pages/courses.html”)
    colleges_href = relative_url(page_path, “pages/colleges.html”)
    careers_href = relative_url(page_path, “pages/careers.html”)
    faqs_href = relative_url(page_path, “pages/faqs.html”)

    return f”””<!doctype html>
<html lang=“{page_escape(language)}”>
<head>
  <meta charset=“utf-8”>
  <meta name=“viewport” content=“width=device-width, initial-scale=1”>
  <meta name=“theme-color” content=“{page_escape(primary)}”>
  <meta name=“description” content=“{page_escape(description)}”>
  <meta name=“author” content=“{page_escape(brand)}”>
  <meta name=“robots” content=“index,follow”>
  <title>{page_escape(title)} | {page_escape(brand)}</title>
  {css_tag}
  {inline_css}
</head>
<body>
  <a href=“#main-content” class=“skip-link”
     style=“position:absolute;left:-9999px;top:auto”>
    Skip to main content
  </a>

  <header class=“site-header”>
    <div class=“container header-inner”>
      <a class=“brand” href=“{page_escape(home_href)}”
         aria-label=“{page_escape(brand)} home”>
        {page_escape(brand)}
      </a>
      <nav class=“nav-links” aria-label=“Main navigation”>
        {nav_html}
      </nav>
    </div>
  </header>

  <main id=“main-content”>
    <section class=“hero”>
      <div class=“container”>
        <div class=“hero-card”>
          <span class=“eyebrow”>Education • Guidance • Opportunities</span>
          <h1>{page_escape(title)}</h1>
          <p>{page_escape(intro)}</p>
          <a class=“button” href=“#content”>Explore this page</a>
          <a class=“button button-secondary” href=“#contact”>Get guidance</a>
        </div>
      </div>
    </section>

    <div class=“container” id=“content”>
      {sections_html}

      <section class=“content-section” id=“related”>
        <span class=“eyebrow”>Continue exploring</span>
        <h2>Related resources</h2>
        <p>
          Browse related MedOrbits pages and verify current requirements
          with the relevant official authority.
        </p>
        <ul class=“related-list”>
          {related_html}
        </ul>
      </section>

      <section class=“content-section” id=“contact”>
        <span class=“eyebrow”>Student support</span>
        <h2>Need further guidance?</h2>
        <p>
          Contact MedOrbits through its verified, published
          communication channels.
        </p>
        <a class=“button” href=“{page_escape(contact_href)}”>
          Contact MedOrbits
        </a>
      </section>
    </div>
  </main>

  <footer class=“site-footer”>
    <div class=“container”>
      <div class=“footer-grid”>
        <section>
          <h2>{page_escape(brand)}</h2>
          <p>Education information, admission planning and career guidance.</p>
        </section>
        <section>
          <h2>Explore</h2>
          <p><a href=“{page_escape(courses_href)}”>Courses</a></p>
          <p><a href=“{page_escape(colleges_href)}”>Colleges</a></p>
          <p><a href=“{page_escape(careers_href)}”>Careers</a></p>
        </section>
        <section>
          <h2>Support</h2>
          <p><a href=“{page_escape(faqs_href)}”>FAQs</a></p>
          <p><a href=“{page_escape(contact_href)}”>Contact</a></p>
        </section>
      </div>
      <p>
        © {time.strftime(“%Y”)} {page_escape(brand)}.
        Verify admissions, fees, eligibility and deadlines using official sources.
      </p>
    </div>
  </footer>

  {js_tag}
</body>
</html>
“””


# ———————————————————————
# PAGE AUDIT AND GENERATION
# ———————————————————————

def discover_missing_pages(
    root: Path,
    manifest: dict[str, Any],
    report: Report,
) -> list[dict[str, str]]:
    discovered, _ = discover_page_links(root, report)
    existing = {item[“path”].lower() for item in discovered}
    missing: list[dict[str, str]] = []

    for definition in manifest.get(“pages”, []):
        relative = safe_relative_path(definition[“path”]).as_posix()
        if relative.lower() not in existing:
            missing.append({
                “path”: relative,
                “title”: definition.get(“title”)
                or page_title_from_path(Path(relative)),
            })
    return missing


def audit_pages(root: Path, report: Report) -> None:
    discovered, linked_paths = discover_page_links(root, report)
    report.files_scanned = len(discovered)

    for item in discovered:
        score, missing = page_completeness(
            item[“source”],
            item[“parser”],
        )
        report.actions.append(
            f”PAGE {item[‘path’]}: completeness={score}%”
        )
        if missing:
            report.add(
                “WARN”, “PAGE_INCOMPLETE”, item[“path”],
                “Missing: “ + “, “.join(missing),
            )
        if (
            item[“path”].lower() not in linked_paths
            and Path(item[“path”]).name.lower()
            not in {“index.html”, “index.htm”}
        ):
            report.add(
                “WARN”, “PAGE_ORPHAN”, item[“path”],
                “No local HTML page links to this page.”,
            )

    report.actions.append(f”Discovered {len(discovered)} HTML pages.”)


def create_page_manifest(
    root: Path,
    manifest_path: Path,
    apply: bool,
    report: Report,
) -> None:
    content = (
        json.dumps(default_page_manifest(), indent=2, ensure_ascii=False)
        + “\n”
    )
    relative = manifest_path.relative_to(root)
    if manifest_path.exists():
        report.actions.append(f”Manifest already exists: {relative}”)
        return

    report.actions.append(
        f”{‘CREATE’ if apply else ‘WOULD CREATE’} page manifest: {relative}”
    )
    if apply:
        write_new_file(manifest_path, content)


def pages_command(
    root: Path,
    manifest_path: Path,
    apply: bool,
    update: bool,
    discover: bool,
    report: Report,
) -> None:
    root = root.resolve()
    manifest_path = manifest_path.resolve(strict=False)

    try:
        manifest_path.relative_to(root)
    except ValueError as exc:
        raise ValueError(
            “Page manifest must be inside the repository root.”
        ) from exc

    if not manifest_path.exists():
        if manifest_path != (root / DEFAULT_PAGE_MANIFEST).resolve():
            raise ValueError(
                f”Custom page manifest does not exist: {manifest_path}”
            )
        create_page_manifest(root, manifest_path, apply, report)
        if not apply:
            report.actions.append(
                “Re-run with —apply to create the default manifest.”
            )
            return

    manifest = load_page_manifest(manifest_path)
    settings = {**PAGE_DEFAULTS, **manifest.get(“settings”, {})}
    if not isinstance(settings.get(“brand”), str):
        raise ValueError(“Manifest setting ‘brand’ must be a string.”)

    all_pages, linked = discover_page_links(root, report)

    if discover:
        existing = {item[“path”].lower() for item in all_pages}
        for item in all_pages:
            score, missing = page_completeness(
                item[“source”], item[“parser”]
            )
            report.actions.append(
                f”DISCOVERED {item[‘path’]}: {score}% complete”
            )
            if missing:
                report.actions.append(
                    f”  Missing: {‘, ‘.join(missing)}”
                )
            if (
                item[“path”].lower() not in linked
                and Path(item[“path”]).name.lower()
                not in {“index.html”, “index.htm”}
            ):
                report.actions.append(
                    f”  Review navigation: {item[‘path’]}”
                )

        for definition in manifest.get(“pages”, []):
            relative = safe_relative_path(
                definition[“path”]
            ).as_posix()
            if relative.lower() not in existing:
                report.actions.append(
                    f”DISCOVERED MISSING PAGE: {relative}”
                )

    for definition in manifest.get(“pages”, []):
        relative = safe_relative_path(
            definition[“path”]
        ).as_posix()
        target = contained_path(root, relative)

        if target.exists():
            if not update:
                try:
                    source, parser = parse_html(target)
                    score, missing = page_completeness(source, parser)
                    report.actions.append(
                        f”PRESERVE {relative}: {score}% complete”
                        + (
                            f”; missing {‘, ‘.join(missing)}”
                            if missing else “”
                        )
                    )
                except Exception as exc:
                    report.add(“ERROR”, “PAGE_READ”, relative, str(exc))
                continue

            try:
                source, _ = parse_html(target)
                new_content = render_page(
                    root, relative, definition, all_pages, manifest
                )
            except Exception as exc:
                report.add(“ERROR”, “PAGE_RENDER”, relative, str(exc))
                continue

            if source == new_content:
                report.actions.append(
                    f”UNCHANGED {relative}: generated content matches.”
                )
                continue

            report.actions.append(
                f”{‘UPDATE’ if apply else ‘WOULD UPDATE’} {relative}”
            )
            if apply:
                try:
                    backup = backup_file(root, target)
                    atomic_replace_text(target, new_content)
                    report.actions.append(
                        f”BACKUP {relative_display(backup, root)}”
                    )
                except (OSError, ValueError) as exc:
                    report.add(
                        “ERROR”, “PAGE_UPDATE_FAILED”, relative, str(exc)
                    )
            continue

        try:
            new_content = render_page(
                root, relative, definition, all_pages, manifest
            )
        except Exception as exc:
            report.add(“ERROR”, “PAGE_RENDER”, relative, str(exc))
            continue

        report.actions.append(
            f”{‘CREATE’ if apply else ‘WOULD CREATE’} {relative}”
        )
        if apply:
            try:
                write_new_file(target, new_content)
                parser = HTMLReferenceParser()
                parser.feed(new_content)
                parser.close()
                all_pages.append({
                    “path”: relative,
                    “title”: definition.get(“title”)
                    or page_title_from_path(Path(relative)),
                    “source”: new_content,
                    “parser”: parser,
                })
            except FileExistsError:
                report.add(
                    “WARN”, “PAGE_CREATE_RACE”, relative,
                    “Page appeared during generation; preserved.”,
                )
            except (OSError, ValueError) as exc:
                report.add(
                    “ERROR”, “PAGE_CREATE_FAILED”, relative, str(exc)
                )

    report.actions.append(
        “Page generation finished. Run validate and audit-pages next.”
    )


# ———————————————————————
# CLI
# ———————————————————————

def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        “—root”,
        default=None,
        help=“Repository root. Defaults to the parent of this script directory.”,
    )
    parser.add_argument(
        “—json-report”,
        default=None,
        help=“Write a JSON report inside the repository.”,
    )

    subparsers = parser.add_subparsers(
        dest=“command”,
        required=True,
    )
    subparsers.add_parser(
        “inspect”,
        help=“Inventory repository file extensions.”,
    )
    subparsers.add_parser(
        “validate”,
        help=“Validate Python, JSON, HTML references, CSS, JS and SQL warnings.”,
    )

    organize = subparsers.add_parser(
        “organize”,
        help=“Propose or apply safe asset organization moves.”,
    )
    organize.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Apply proposed moves. Default: dry-run.”,
    )

    create = subparsers.add_parser(
        “create”,
        help=“Create files from a JSON manifest.”,
    )
    create.add_argument(“—manifest”, required=True)
    create.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Write files. Default: dry-run.”,
    )

    download = subparsers.add_parser(
        “download”,
        help=“Download explicitly listed HTTPS resources.”,
    )
    download.add_argument(“—manifest”, required=True)
    download.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Perform downloads. Default: dry-run.”,
    )
    download.add_argument(
        “—max-bytes”,
        type=int,
        default=MAX_DOWNLOAD_BYTES_DEFAULT,
    )
    download.add_argument(
        “—allow-host”,
        action=“append”,
        default=[],
        help=“Allowed exact HTTPS hostname. Repeat for additional hosts.”,
    )

    pages = subparsers.add_parser(
        “pages”,
        help=“Generate missing HTML pages and optionally update existing pages.”,
    )
    pages.add_argument(“—manifest”, default=DEFAULT_PAGE_MANIFEST)
    pages.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Create or update files. Default: dry-run.”,
    )
    pages.add_argument(
        “—update”,
        action=“store_true”,
        help=“Replace existing HTML pages after making backups.”,
    )
    pages.add_argument(
        “—discover”,
        action=“store_true”,
        help=“Report existing pages, missing pages and navigation issues.”,
    )

    audit = subparsers.add_parser(
        “audit-pages”,
        help=“Audit HTML page completeness and navigation.”,
    )
    audit.add_argument(
        “—manifest”,
        default=None,
        help=“Optional page manifest to compare against.”,
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    script_path = Path(__file__).resolve()

    root = (
        Path(args.root).expanduser().resolve()
        if args.root
        else script_path.parent.parent.resolve()
    )
    if not root.exists() or not root.is_dir():
        print(
            f”ERROR: Repository root is not a directory: {root}”,
            file=sys.stderr,
        )
        return 2

    report = Report(root=str(root))

    try:
        if args.command == “inspect”:
            inspect_repository(root, report)

        elif args.command == “validate”:
            validate_repository(root, report)

        elif args.command == “organize”:
            organize_repository(root, args.apply, report)

        elif args.command == “create”:
            manifest_path = resolve_manifest_path(root, args.manifest)
            create_from_manifest(
                root, manifest_path, args.apply, report
            )

        elif args.command == “download”:
            manifest_path = resolve_manifest_path(root, args.manifest)
            manifest = load_manifest(manifest_path)
            configured = manifest.get(“allowed_hosts”, [])
            if not isinstance(configured, list):
                raise ValueError(“’allowed_hosts’ must be a list.”)

            selected_hosts = args.allow_host or configured
            hosts = validate_allowed_hosts(selected_hosts)

            download_from_manifest(
                root,
                manifest_path,
                args.apply,
                report,
                args.max_bytes,
                hosts,
            )

        elif args.command == “pages”:
            manifest_path = resolve_manifest_path(root, args.manifest)
            pages_command(
                root,
                manifest_path,
                args.apply,
                args.update,
                args.discover,
                report,
            )

        elif args.command == “audit-pages”:
            audit_pages(root, report)
            if args.manifest:
                manifest_path = resolve_manifest_path(root, args.manifest)
                manifest = load_page_manifest(manifest_path)
                for item in discover_missing_pages(
                    root, manifest, report
                ):
                    report.add(
                        “WARN”,
                        “PAGE_MANIFEST_MISSING”,
                        item[“path”],
                        (
                            f”Page ‘{item[‘title’]}’ is listed in “
                            “the manifest but does not exist.”
                        ),
                    )

    except (ValueError, OSError, json.JSONDecodeError) as exc:
        report.add(“ERROR”, “COMMAND_FAILED”, root, str(exc))

    print_report(report)

    if args.json_report:
        try:
            report_path = resolve_manifest_path(
                root, args.json_report
            )
            write_report(report, report_path, root)
            print(f”JSON report: {report_path}”)
        except (ValueError, OSError) as exc:
            print(
                f”ERROR: Could not write report: {exc}”,
                file=sys.stderr,
            )
            return 2

    return 1 if report.error_count else 0


if __name__ == “__main__”:
    raise SystemExit(main())
