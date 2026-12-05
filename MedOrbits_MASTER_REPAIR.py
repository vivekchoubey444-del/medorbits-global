
#!/usr/bin/env python3
“””
MEDORBITS MASTER REPOSITORY AUDITOR
Version: 2.0.0

Python 3.10+
Standard library only.

Examples:
    python MedOrbits_MASTER_REPAIR.py —root . —dry-run
    python MedOrbits_MASTER_REPAIR.py —root . —repair
    python MedOrbits_MASTER_REPAIR.py —root . —strict
    python MedOrbits_MASTER_REPAIR.py —root . —max-file-size 2097152

Safety:
    - Dry-run is the default.
    - Never deletes project files.
    - Never installs or upgrades dependencies.
    - Never executes discovered Python files.
    - Never reads or modifies environment or secret files.
    - Never runs npm scripts, pytest, or project-defined commands.
    - Node.js is used only with —check for JavaScript syntax validation.
    - Automatic Python repair is limited to smart-quote normalization
      when the resulting candidate successfully parses.
    - Every automatic source edit is backed up first.
    - Source modifications use atomic replacement.
    - Reports are written separately from source files.

Limitations:
    - HTML, CSS, and package checks are conservative heuristics.
    - Local HTML reference checks do not validate remote URLs.
    - JSONC is not parsed as strict JSON.
    - Successful syntax checks do not establish application correctness.
“””

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile

from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


# ============================================================
# CONFIGURATION
# ============================================================

VERSION = “2.0.0”

SKIP_DIRS = {
    “.git”,
    “node_modules”,
    “vendor”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “__pycache__”,
    “.venv”,
    “venv”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.turbo”,
    “.parcel-cache”,
    “bower_components”,
    “.repository-repair”,
    “.repository-repair-backups”,
    “repository-reports”,
    “storage”,
    “uploads”,
    “backups”,
    “ROOT_BACKUPS”,
}

SKIP_NAMES = {
    “package-lock.json”,
    “npm-shrinkwrap.json”,
    “yarn.lock”,
    “pnpm-lock.yaml”,
    “poetry.lock”,
    “Pipfile.lock”,
}

SECRET_NAMES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “.env.development”,
    “.env.test”,
    “.env.staging”,
    “id_rsa”,
    “id_ed25519”,
    “credentials”,
    “secrets.json”,
}

TEXT_EXTENSIONS = {
    “.html”,
    “.htm”,
    “.css”,
    “.scss”,
    “.less”,
    “.js”,
    “.mjs”,
    “.cjs”,
    “.jsx”,
    “.ts”,
    “.tsx”,
    “.py”,
    “.json”,
    “.yaml”,
    “.yml”,
    “.toml”,
    “.xml”,
    “.svg”,
    “.md”,
    “.txt”,
    “.sh”,
    “.bash”,
    “.sql”,
    “.conf”,
    “.ini”,
    “.properties”,
    “.config”,
    “.editorconfig”,
    “.gitignore”,
    “.gitattributes”,
}

SPECIAL_TEXT_NAMES = {
    “Dockerfile”,
    “Makefile”,
    “Procfile”,
    “.gitignore”,
    “.gitattributes”,
    “.editorconfig”,
    “.npmrc”,
    “.nvmrc”,
    “.dockerignore”,
    “.env.example”,
    “.env.test.example”,
    “.env.production.example”,
    “.env.development.example”,
}

JS_EXTENSIONS = {
    “.js”,
    “.mjs”,
    “.cjs”,
}

HTML_EXTENSIONS = {
    “.html”,
    “.htm”,
}

CSS_EXTENSIONS = {
    “.css”,
    “.scss”,
    “.less”,
}

MAX_FILE_SIZE = 10 * 1024 * 1024

BACKUP_DIR_NAME = “.repository-repair-backups”
REPORT_DIR_NAME = “.repository-repair”

CONFLICT_MARKERS = (
    “<<<<<<< “,
    “=======“,
    “>>>>>>> “,
)

# Explicit Unicode character mapping.
SMART_QUOTES = str.maketrans({
    “\u201c”: ‘”’,
    “\u201d”: ‘”’,
    “\u201e”: ‘”’,
    “\u201f”: ‘”’,
    “\u2018”: “’”,
    “\u2019”: “’”,
    “\u201a”: “’”,
    “\u201b”: “’”,
})


# ============================================================
# RUNTIME STATE
# ============================================================

ROOT = Path.cwd().resolve()

TIMESTAMP = datetime.now(timezone.utc).strftime(
    “%Y%m%dT%H%M%SZ”
)

BACKUP_ROOT = ROOT / BACKUP_DIR_NAME / TIMESTAMP
REPORT_DIR = ROOT / REPORT_DIR_NAME

REPORT: dict[str, Any] = {
    “project”: “MedOrbits”,
    “version”: VERSION,
    “root”: str(ROOT),
    “timestamp_utc”: datetime.now(timezone.utc).isoformat(),
    “mode”: “dry-run”,
    “files_discovered”: 0,
    “files_checked”: 0,
    “files_skipped”: 0,
    “repairs”: [],
    “findings”: [],
    “checks”: {},
    “tools”: {},
    “summary”: {},
    “safety”: [
        “No project files are deleted.”,
        “Environment and secret files are excluded.”,
        “Discovered Python files are parsed, never executed.”,
        “No dependency installation or upgrade is performed.”,
        “No npm scripts or pytest commands are executed.”,
        “Node.js is used only for syntax checking with —check.”,
        “Automatic Python repair requires successful candidate parsing.”,
        “Source edits are backed up before replacement.”,
    ],
}


# ============================================================
# LOGGING AND FINDINGS
# ============================================================

def log(level: str, message: str) -> None:
    print(f”[{level}] {message}”)


def relative_name(path: Path | None) -> str:
    if path is None:
        return “PROJECT”

    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def add_finding(
    severity: str,
    category: str,
    path: Path | None,
    message: str,
    line: int | None = None,
    detail: str | None = None,
) -> None:

    entry: dict[str, Any] = {
        “severity”: severity,
        “category”: category,
        “file”: relative_name(path),
        “message”: message,
    }

    if line is not None:
        entry[“line”] = line

    if detail:
        entry[“detail”] = detail[:4000]

    REPORT[“findings”].append(entry)

    log(
        severity.upper(),
        f”{entry[‘file’]}: {message}”,
    )


# ============================================================
# PATH VALIDATION
# ============================================================

def is_inside_root(path: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(ROOT)
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def has_symlink_component(path: Path) -> bool:
    “””
    Reject a path if any existing component below ROOT is a symlink.
    “””

    try:
        relative = path.relative_to(ROOT)
    except ValueError:
        return True

    current = ROOT

    for part in relative.parts:
        current = current / part

        try:
            if current.is_symlink():
                return True
        except OSError:
            return True

    return False


def is_secret_path(path: Path) -> bool:

    name = path.name

    if name in SECRET_NAMES:
        return True

    if name.startswith(“.env”) and name != “.env.example”:
        return True

    if path.suffix.lower() in {
        “.pem”,
        “.key”,
        “.p12”,
        “.pfx”,
        “.keystore”,
    }:
        return True

    return False


def is_excluded(path: Path) -> bool:

    try:
        relative = path.relative_to(ROOT)
    except ValueError:
        return True

    if any(part in SKIP_DIRS for part in relative.parts):
        return True

    if path.name in SKIP_NAMES:
        return True

    if is_secret_path(path):
        return True

    if has_symlink_component(path):
        return True

    return False


def is_supported_text_file(path: Path) -> bool:

    if path.name in SPECIAL_TEXT_NAMES:
        return True

    return path.suffix.lower() in TEXT_EXTENSIONS


def is_safe_regular_file(path: Path) -> bool:

    if is_excluded(path):
        return False

    try:
        info = path.stat()
    except OSError:
        return False

    if not stat.S_ISREG(info.st_mode):
        return False

    if info.st_size > MAX_FILE_SIZE:
        add_finding(
            “warning”,
            “file-size”,
            path,
            f”File exceeds the {MAX_FILE_SIZE}-byte limit; skipped.”,
        )
        return False

    return is_supported_text_file(path)


# ============================================================
# DISCOVERY
# ============================================================

def discover(root: Path) -> list[Path]:

    found: list[Path] = []

    for current, dirs, names in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):

        base = Path(current)

        dirs[:] = [
            directory
            for directory in dirs
            if directory not in SKIP_DIRS
            and not (base / directory).is_symlink()
        ]

        for name in names:

            path = base / name

            if is_safe_regular_file(path):
                found.append(path)
            else:
                REPORT[“files_skipped”] += 1

    return sorted(
        found,
        key=lambda path: path.relative_to(root).as_posix().lower(),
    )


# ============================================================
# SAFE TEXT READING
# ============================================================

def read_text(path: Path) -> str:

    raw = path.read_bytes()

    # Do not silently replace invalid UTF-8 characters.
    return raw.decode(“utf-8-sig”, errors=“strict”)


# ============================================================
# BACKUP
# ============================================================

def ensure_safe_backup_directory() -> None:

    if not is_inside_root(BACKUP_ROOT):
        raise ValueError(“Backup directory is outside the repository.”)

    if has_symlink_component(BACKUP_ROOT):
        raise ValueError(“Backup path contains a symlink.”)

    BACKUP_ROOT.mkdir(
        parents=True,
        exist_ok=True,
    )


def backup_file(path: Path) -> Path:

    if not is_safe_regular_file(path):
        raise ValueError(
            “Refusing to back up an excluded or unsafe file.”
        )

    ensure_safe_backup_directory()

    destination = (
        BACKUP_ROOT
        / path.relative_to(ROOT)
    )

    if not is_inside_root(destination):
        raise ValueError(“Backup destination escapes repository root.”)

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    if has_symlink_component(destination):
        raise ValueError(“Backup destination contains a symlink.”)

    if destination.exists() or destination.is_symlink():
        stamp = datetime.now(timezone.utc).strftime(
            “%Y%m%dT%H%M%S%fZ”
        )
        destination = destination.with_name(
            destination.name + “.” + stamp + “.bak”
        )

    shutil.copy2(
        path,
        destination,
        follow_symlinks=False,
    )

    return destination


# ============================================================
# ATOMIC FILE REPLACEMENT
# ============================================================

def atomic_write(path: Path, content: str) -> None:

    if not is_safe_regular_file(path):
        raise ValueError(“Target file failed safety validation.”)

    original_mode = stat.S_IMODE(path.stat().st_mode)

    temporary_path: Path | None = None

    try:

        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=“utf-8”,
            newline=“”,
            dir=path.parent,
            prefix=f”.{path.name}.repair-“,
            suffix=“.tmp”,
            delete=False,
        ) as stream:

            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())

            temporary_path = Path(stream.name)

        os.chmod(
            temporary_path,
            original_mode,
        )

        if not is_safe_regular_file(path):
            raise ValueError(
                “Target changed during repair; refusing replacement.”
            )

        os.replace(
            temporary_path,
            path,
        )

        temporary_path = None

    finally:

        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


# ============================================================
# SMART-QUOTE REPAIR
# ============================================================

def candidate_smart_quote_repair(
    path: Path,
    source: str,
) -> str | None:

    if path.suffix.lower() != “.py”:
        return None

    candidate = source.translate(SMART_QUOTES)

    if candidate == source:
        return None

    try:
        ast.parse(
            candidate,
            filename=str(path),
        )
    except SyntaxError:
        return None

    return candidate


def repair_python_syntax(
    path: Path,
    repair: bool,
) -> bool:

    source: str | None = None

    try:
        source = read_text(path)

    except (OSError, UnicodeError) as error:

        add_finding(
            “error”,
            “python-read”,
            path,
            “Unable to read Python source as UTF-8.”,
            detail=str(error),
        )

        return False

    try:

        ast.parse(
            source,
            filename=str(path),
        )

        return False

    except SyntaxError as original_error:

        candidate = candidate_smart_quote_repair(
            path,
            source,
        )

        if candidate is None:

            add_finding(
                “error”,
                “python-syntax”,
                path,
                “Python syntax validation failed.”,
                line=original_error.lineno,
                detail=original_error.msg,
            )

            return False

        if not repair:

            add_finding(
                “warning”,
                “python-smart-quotes”,
                path,
                “A smart-quote repair candidate parses successfully; dry-run only.”,
                line=original_error.lineno,
            )

            return False

        try:

            backup = backup_file(path)

            atomic_write(
                path,
                candidate,
            )

            # Verify the actual written file.
            ast.parse(
                read_text(path),
                filename=str(path),
            )

            REPORT[“repairs”].append({
                “file”: relative_name(path),
                “repair”: “Normalized smart quotation marks after successful AST validation.”,
                “backup”: relative_name(backup),
                “sha256_after”: sha256(
                    path.read_bytes()
                ),
            })

            log(
                “FIXED”,
                f”{relative_name(path)}: Smart quotes normalized.”,
            )

            return True

        except Exception as error:

            add_finding(
                “error”,
                “python-repair”,
                path,
                “Smart-quote repair failed.”,
                detail=str(error),
            )

            return False


# ============================================================
# CONFLICT MARKERS
# ============================================================

def check_conflict_markers(
    path: Path,
    source: str,
) -> None:

    for line_number, line in enumerate(
        source.splitlines(),
        start=1,
    ):

        if line.startswith(CONFLICT_MARKERS):

            add_finding(
                “warning”,
                “merge-conflict”,
                path,
                “Possible Git merge conflict marker.”,
                line=line_number,
            )

            return


# ============================================================
# NODE.JS VALIDATION
# ============================================================

def run_node_check(
    path: Path,
    node: str,
) -> dict[str, Any]:

    try:

        process = subprocess.run(
            [
                node,
                “—check”,
                str(path),
            ],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )

        return {
            “returncode”: process.returncode,
            “output”: (
                process.stderr or process.stdout
            )[-4000:],
        }

    except subprocess.TimeoutExpired:

        return {
            “returncode”: 124,
            “output”: “Node.js syntax validation timed out.”,
        }

    except OSError as error:

        return {
            “returncode”: 127,
            “output”: str(error),
        }


def validate_javascript(
    path: Path,
    node: str | None,
) -> bool:

    if node is None:
        return True

    result = run_node_check(
        path,
        node,
    )

    if result[“returncode”] == 0:
        return True

    add_finding(
        “error”,
        “javascript-syntax”,
        path,
        “JavaScript syntax validation failed.”,
        detail=result[“output”],
    )

    return False


# ============================================================
# JSON VALIDATION
# ============================================================

def validate_json(path: Path) -> bool:

    if path.suffix.lower() != “.json”:
        return True

    try:

        json.loads(
            read_text(path)
        )

        return True

    except (
        json.JSONDecodeError,
        UnicodeError,
        OSError,
    ) as error:

        add_finding(
            “error”,
            “json”,
            path,
            “JSON parsing failed.”,
            line=getattr(error, “lineno”, None),
            detail=str(error),
        )

        return False


# ============================================================
# HTML REFERENCE PARSING
# ============================================================

class HTMLRefs(HTMLParser):

    ATTRIBUTES = (
        “href”,
        “src”,
        “poster”,
        “action”,
        “srcset”,
    )

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.refs: list[tuple[str, str, int]] = []

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:

        attrs_map = dict(attrs)
        line = self.getpos()[0]

        for attribute in self.ATTRIBUTES:

            value = attrs_map.get(attribute)

            if not value:
                continue

            if attribute == “srcset”:
                # Basic srcset extraction. Descriptors such as 2x
                # are ignored; data URLs are excluded later.
                for item in value.split(“,”):
                    candidate = item.strip().split()

                    if candidate:
                        self.refs.append(
                            (tag, candidate[0], line)
                        )
            else:
                self.refs.append(
                    (tag, value.strip(), line)
                )


# ============================================================
# LOCAL HTML PATH RESOLUTION
# ============================================================

def local_target(
    source: Path,
    raw: str,
) -> Path | None:

    value = raw.strip()

    if not value:
        return None

    try:
        parts = urlsplit(value)
    except ValueError:
        return None

    if parts.scheme or parts.netloc:
        return None

    if value.startswith((
        “#”,
        “//“,
        “data:”,
        “mailto:”,
        “tel:”,
        “javascript:”,
    )):
        return None

    decoded_path = unquote(parts.path)

    if not decoded_path:
        return None

    if “\x00” in decoded_path:
        return None

    if decoded_path.startswith(“/“):
        candidate = ROOT / decoded_path.lstrip(“/“)
    else:
        candidate = source.parent / decoded_path

    try:
        resolved = candidate.resolve(strict=False)
        resolved.relative_to(ROOT)
    except (ValueError, OSError, RuntimeError):
        return None

    # Do not follow a path containing symlinks during checks.
    if has_symlink_component(candidate):
        return None

    if resolved.is_dir():
        resolved = resolved / “index.html”

    return resolved


def validate_html_references(
    html_files: list[Path],
) -> dict[str, Any]:

    broken: list[dict[str, Any]] = []

    for path in html_files:

        try:

            source = read_text(path)

            parser = HTMLRefs()
            parser.feed(source)
            parser.close()

            for tag, raw, line in parser.refs:

                target = local_target(
                    path,
                    raw,
                )

                if target is None:
                    continue

                if not target.exists():

                    entry = {
                        “file”: relative_name(path),
                        “line”: line,
                        “tag”: tag,
                        “reference”: raw,
                    }

                    broken.append(entry)

                    add_finding(
                        “warning”,
                        “broken-local-reference”,
                        path,
                        f”Missing local reference: {raw}”,
                        line=line,
                    )

        except Exception as error:

            add_finding(
                “warning”,
                “html-parser”,
                path,
                “HTML reference inspection failed.”,
                detail=str(error),
            )

    return {
        “files”: len(html_files),
        “broken_count”: len(broken),
        “broken”: broken,
        “status”: “pass” if not broken else “review”,
    }


# ============================================================
# CSS STRUCTURE HEURISTIC
# ============================================================

def strip_css_comments(source: str) -> str:
    return re.sub(
        r”/\*.*?\*/“,
        “”,
        source,
        flags=re.DOTALL,
    )


def validate_css(
    css_files: list[Path],
) -> dict[str, Any]:

    issues: list[dict[str, str]] = []

    for path in css_files:

        try:
            source = read_text(path)
        except (OSError, UnicodeError) as error:

            add_finding(
                “warning”,
                “css-read”,
                path,
                “Unable to inspect CSS file.”,
                detail=str(error),
            )

            continue

        cleaned = strip_css_comments(source)

        if cleaned.count(“{“) != cleaned.count(“}”):

            entry = {
                “file”: relative_name(path),
                “message”: “Possible unbalanced CSS braces.”,
            }

            issues.append(entry)

            add_finding(
                “warning”,
                “css-structure”,
                path,
                entry[“message”],
            )

        if source.count(“/*”) > source.count(“*/“):

            entry = {
                “file”: relative_name(path),
                “message”: “Possible unterminated CSS comment.”,
            }

            issues.append(entry)

            add_finding(
                “warning”,
                “css-comment”,
                path,
                entry[“message”],
            )

    return {
        “files”: len(css_files),
        “issues”: issues,
        “status”: “review” if issues else “pass”,
        “method”: “Heuristic; not a complete CSS parser.”,
    }


# ============================================================
# PACKAGE.JSON VALIDATION
# ============================================================

SCRIPT_PATH_PATTERN = re.compile(
    r”(?:node|python(?:3)?|bash|sh)\s+”
    r”([\w./-]+\.(?:mjs|cjs|js|py|sh))”
)


def validate_package_json() -> dict[str, Any]:

    package_path = ROOT / “package.json”

    if not package_path.exists():

        add_finding(
            “warning”,
            “package-json”,
            None,
            “Root package.json was not found.”,
        )

        return {
            “status”: “missing”,
            “scripts”: [],
            “missing_targets”: [],
        }

    try:

        package = json.loads(
            read_text(package_path)
        )

        if not isinstance(package, dict):
            raise ValueError(
                “Root package.json must contain a JSON object.”
            )

        scripts = package.get(“scripts”, {})

        if not isinstance(scripts, dict):
            raise ValueError(
                “package.json scripts must be an object.”
            )

        missing: list[dict[str, str]] = []

        for script_name, command in scripts.items():

            if not isinstance(command, str):
                continue

            for match in SCRIPT_PATH_PATTERN.findall(command):

                target = (ROOT / match).resolve(strict=False)

                try:
                    target.relative_to(ROOT)
                except ValueError:
                    continue

                if not target.exists():

                    entry = {
                        “script”: str(script_name),
                        “target”: match,
                    }

                    missing.append(entry)

                    add_finding(
                        “warning”,
                        “package-script”,
                        package_path,
                        f”Script {script_name} references a missing file: {match}”,
                    )

        return {
            “status”: “pass” if not missing else “review”,
            “scripts”: sorted(str(key) for key in scripts),
            “missing_targets”: missing,
        }

    except Exception as error:

        add_finding(
            “error”,
            “package-json”,
            package_path,
            “Unable to validate root package.json.”,
            detail=str(error),
        )

        return {
            “status”: “fail”,
            “error”: str(error),
        }


# ============================================================
# PROJECT AUDIT
# ============================================================

def audit_project(
    files: list[Path],
    repair: bool,
    node: str | None,
) -> None:

    py_files = [
        path for path in files
        if path.suffix.lower() == “.py”
    ]

    json_files = [
        path for path in files
        if path.suffix.lower() == “.json”
    ]

    js_files = [
        path for path in files
        if path.suffix.lower() in JS_EXTENSIONS
    ]

    html_files = [
        path for path in files
        if path.suffix.lower() in HTML_EXTENSIONS
    ]

    css_files = [
        path for path in files
        if path.suffix.lower() in CSS_EXTENSIONS
    ]

    # Python syntax and conservative smart-quote repair.
    python_invalid: list[str] = []

    for path in py_files:

        repaired = repair_python_syntax(
            path,
            repair,
        )

        try:

            ast.parse(
                read_text(path),
                filename=str(path),
            )

        except (SyntaxError, OSError, UnicodeError) as error:

            rel = relative_name(path)
            python_invalid.append(rel)

            # Avoid duplicating the same syntax finding.
            if not any(
                item.get(“category”) == “python-syntax”
                and item.get(“file”) == rel
                for item in REPORT[“findings”]
            ):

                add_finding(
                    “error”,
                    “python-syntax”,
                    path,
                    “Python syntax validation failed after inspection.”,
                    line=getattr(error, “lineno”, None),
                    detail=str(error),
                )

        if repaired:
            log(
                “INFO”,
                f”Python repair verified: {relative_name(path)}”,
            )

    REPORT[“checks”][“python”] = {
        “files”: len(py_files),
        “invalid”: python_invalid,
        “status”: “pass” if not python_invalid else “fail”,
    }

    # JSON validation.
    json_invalid: list[str] = []

    for path in json_files:

        if not validate_json(path):
            json_invalid.append(relative_name(path))

    REPORT[“checks”][“json”] = {
        “files”: len(json_files),
        “invalid”: json_invalid,
        “status”: “pass” if not json_invalid else “fail”,
    }

    # JavaScript syntax.
    js_invalid: list[str] = []

    if node:

        for path in js_files:

            if not validate_javascript(path, node):
                js_invalid.append(relative_name(path))

        js_status = “pass” if not js_invalid else “fail”

    else:

        js_status = “unavailable”

        add_finding(
            “warning”,
            “tooling”,
            None,
            “Node.js unavailable; JavaScript syntax checks skipped.”,
        )

    REPORT[“checks”][“javascript”] = {
        “files”: len(js_files),
        “invalid”: js_invalid,
        “status”: js_status,
    }

    # HTML local references.
    REPORT[“checks”][“html_references”] = (
        validate_html_references(html_files)
    )

    # CSS heuristic.
    REPORT[“checks”][“css”] = validate_css(css_files)

    # Package metadata.
    REPORT[“checks”][“package”] = validate_package_json()

    # Conflict markers in supported text files.
    for path in files:

        try:
            source = read_text(path)
        except (OSError, UnicodeError):
            continue

        for line_number, line in enumerate(
            source.splitlines(),
            start=1,
        ):

            if line.startswith(CONFLICT_MARKERS):

                add_finding(
                    “warning”,
                    “merge-conflict”,
                    path,
                    “Possible Git merge conflict marker.”,
                    line=line_number,
                )

                break

    REPORT[“files_checked”] = len(files)


# ============================================================
# REPORT GENERATION
# ============================================================

def generate_report() -> None:

    REPORT[“completed_at”] = (
        datetime.now(timezone.utc).isoformat()
    )

    errors = sum(
        item[“severity”] == “error”
        for item in REPORT[“findings”]
    )

    warnings = sum(
        item[“severity”] == “warning”
        for item in REPORT[“findings”]
    )

    REPORT[“summary”] = {
        “errors”: errors,
        “warnings”: warnings,
        “repairs_applied”: len(REPORT[“repairs”]),
    }

    REPORT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    json_path = REPORT_DIR / “master-repair-report.json”
    markdown_path = REPORT_DIR / “master-repair-report.md”

    json_path.write_text(
        json.dumps(
            REPORT,
            indent=2,
            ensure_ascii=False,
        ) + “\n”,
        encoding=“utf-8”,
    )

    lines = [
        “# MedOrbits Master Repository Audit”,
        “”,
        f”- Version: `{VERSION}`”,
        f”- Timestamp: `{REPORT[‘timestamp_utc’]}`”,
        f”- Mode: `{REPORT[‘mode’]}`”,
        f”- Root: `{REPORT[‘root’]}`”,
        f”- Files discovered: `{REPORT[‘files_discovered’]}`”,
        f”- Files checked: `{REPORT[‘files_checked’]}`”,
        f”- Repairs applied: `{len(REPORT[‘repairs’])}`”,
        f”- Errors: `{errors}`”,
        f”- Warnings: `{warnings}`”,
        “”,
        “## Validation results”,
        “”,
    ]

    for name, result in REPORT[“checks”].items():

        lines.append(
            f”- **{name}:** `{result.get(‘status’, ‘unknown’)}`”
        )

    lines.extend([
        “”,
        “## Repairs”,
        “”,
    ])

    if REPORT[“repairs”]:

        for item in REPORT[“repairs”]:

            lines.append(
                f”- `{item[‘file’]}` — {item[‘repair’]}”
            )

            lines.append(
                f”  - Backup: `{item[‘backup’]}`”
            )

    else:
        lines.append(“- No automatic repairs were applied.”)

    lines.extend([
        “”,
        “## Findings”,
        “”,
    ])

    if REPORT[“findings”]:

        for item in REPORT[“findings”]:

            location = f”`{item[‘file’]}`”

            if “line” in item:
                location += f” (line {item[‘line’]})”

            lines.append(
                f”- **{item[‘severity’].upper()}** “
                f”{location}: {item[‘message’]}”
            )

            if item.get(“detail”):
                lines.append(
                    f”  - Detail: {item[‘detail’].replace(chr(10), ‘ ‘)}”
                )

    else:
        lines.append(“- No findings.”)

    lines.extend([
        “”,
        “## Safety notes”,
        “”,
    ])

    lines.extend(
        f”- {item}”
        for item in REPORT[“safety”]
    )

    lines.extend([
        “”,
        “This report is an audit record, not a security certification.”,
        “It does not prove application functionality or deployment readiness.”,
        “”,
    ])

    markdown_path.write_text(
        “\n”.join(lines),
        encoding=“utf-8”,
    )

    log(
        “INFO”,
        f”JSON report: {json_path}”,
    )

    log(
        “INFO”,
        f”Markdown report: {markdown_path}”,
    )


# ============================================================
# ARGUMENT PARSING
# ============================================================

def parse_arguments() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits Master Repository Auditor “
            “and Conservative Repair Tool”
        )
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory.”,
    )

    mode = parser.add_mutually_exclusive_group()

    mode.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Audit and preview without source modifications.”,
    )

    mode.add_argument(
        “—repair”,
        action=“store_true”,
        help=“Apply supported repairs with backups.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return nonzero if warnings or errors remain.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=MAX_FILE_SIZE,
        help=“Maximum file size in bytes.”,
    )

    parser.add_argument(
        “—no-reports”,
        action=“store_true”,
        help=“Do not write report files.”,
    )

    return parser.parse_args()


# ============================================================
# MAIN
# ============================================================

def main() -> int:

    global ROOT
    global BACKUP_ROOT
    global REPORT_DIR
    global MAX_FILE_SIZE

    args = parse_arguments()

    if args.max_file_size <= 0:
        print(
            “ERROR: —max-file-size must be greater than zero.”,
            file=sys.stderr,
        )
        return 2

    try:

        ROOT = Path(args.root).expanduser().resolve(
            strict=True
        )

    except (OSError, RuntimeError) as error:

        print(
            f”ERROR: Unable to resolve repository root: {error}”,
            file=sys.stderr,
        )
        return 2

    if not ROOT.is_dir():

        print(
            f”ERROR: Repository directory not found: {ROOT}”,
            file=sys.stderr,
        )
        return 2

    MAX_FILE_SIZE = args.max_file_size

    BACKUP_ROOT = ROOT / BACKUP_DIR_NAME / TIMESTAMP
    REPORT_DIR = ROOT / REPORT_DIR_NAME

    repair = bool(args.repair)

    REPORT[“root”] = str(ROOT)
    REPORT[“mode”] = “repair” if repair else “dry-run”

    print()
    print(“=“ * 64)
    print(“          MEDORBITS MASTER REPOSITORY AUDITOR”)
    print(“=“ * 64)
    print(f”Version : {VERSION}”)
    print(f”Root    : {ROOT}”)
    print(f”Mode    : {REPORT[‘mode’]}”)
    print(f”Limit   : {MAX_FILE_SIZE:,} bytes”)
    print(“=“ * 64)
    print()

    node = shutil.which(“node”)

    REPORT[“tools”][“python”] = sys.version.split()[0]
    REPORT[“tools”][“node”] = node or “unavailable”

    if node:

        try:

            result = subprocess.run(
                [node, “—version”],
                cwd=ROOT,
                capture_output=True,
                text=True,
                timeout=10,
                check=False,
            )

            REPORT[“tools”][“node_version”] = (
                result.stdout.strip()
                if result.returncode == 0
                else “version check failed”
            )

        except (OSError, subprocess.TimeoutExpired):
            REPORT[“tools”][“node_version”] = “version check failed”

    files: list[Path] = []

    try:

        log(“INFO”, “Discovering supported text files.”)

        files = discover(ROOT)

        REPORT[“files_discovered”] = len(files)

        log(
            “INFO”,
            f”Discovered {len(files)} supported files.”,
        )

        audit_project(
            files,
            repair,
            node,
        )

        if not args.no_reports:
            generate_report()

    except KeyboardInterrupt:

        log(
            “WARNING”,
            “Operation interrupted by user.”,
        )

        if not args.no_reports:

            try:
                generate_report()
            except Exception as error:
                log(
                    “ERROR”,
                    f”Unable to write interruption report: {error}”,
                )

        return 130

    except Exception as error:

        add_finding(
            “error”,
            “unexpected”,
            None,
            “Unexpected audit failure.”,
            detail=str(error),
        )

        if not args.no_reports:

            try:
                generate_report()
            except Exception as report_error:
                log(
                    “ERROR”,
                    f”Unable to write report: {report_error}”,
                )

        return 1

    errors = REPORT[“summary”].get(“errors”, 0)
    warnings = REPORT[“summary”].get(“warnings”, 0)
    repairs = len(REPORT[“repairs”])

    print()
    print(“=“ * 64)
    print(“                  MASTER REPAIR SUMMARY”)
    print(“=“ * 64)
    print(f”Files discovered : {REPORT[‘files_discovered’]}”)
    print(f”Files checked    : {REPORT[‘files_checked’]}”)
    print(f”Files skipped    : {REPORT[‘files_skipped’]}”)
    print(f”Repairs applied  : {repairs}”)
    print(f”Errors           : {errors}”)
    print(f”Warnings         : {warnings}”)

    if repairs:
        print(f”Backup directory : {BACKUP_ROOT}”)

    if not args.no_reports:
        print(f”Reports          : {REPORT_DIR}”)

    print(“=“ * 64)

    failed = errors > 0

    if args.strict and warnings > 0:
        failed = True

    if failed:

        log(
            “WARNING”,
            “Audit did not pass. Review the report and correct remaining findings.”,
        )

        return 1

    if warnings:

        log(
            “WARNING”,
            “Audit completed with warnings. Review before release.”,
        )

    else:

        log(
            “SUCCESS”,
            “All performed checks passed.”,
        )

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
