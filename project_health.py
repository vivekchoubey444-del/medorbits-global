
#!/usr/bin/env python3
"""
===============================================================================
MedOrbits -- Repository Health, Repair and Orchestration System
File: /project_health.py
Project version: 3.0.0
Configuration revision: 3.1.0
Python: 3.12+

Purpose:
    1. Repository-wide file discovery.
    2. Python syntax validation.
    3. JSON validation, including duplicate-key detection.
    4. HTML local-link and asset validation.
    5. Missing page and asset detection.
    6. Orphan HTML page detection.
    7. Safe, explicitly requested automatic repairs.
    8. Verified backups before file modifications.
    9. JavaScript and Node.js validation when available.
   10. Python test discovery and execution.
   11. Explicitly approved Python script execution.
   12. Repository health reports.
   13. Non-destructive default operation.

Dependencies:
    Python standard library only.

Usage:
    python project_health.py
    python project_health.py --repair
    python project_health.py --tests
    python project_health.py --all
    python project_health.py --run-approved
    python project_health.py --strict

IMPORTANT:
    Never blindly execute every Python file in a repository.
    Approved scripts are executable code and must be reviewed.
===============================================================================
"""

from __future__ import annotations

import argparse
import ast
import datetime as dt
import hashlib
import html
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile

from collections import defaultdict
from dataclasses import asdict, dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


# =============================================================================
# 01. PROJECT CONFIGURATION
# =============================================================================

ROOT = Path(__file__).resolve().parent

REPORT_DIR = ROOT / "repository-reports"
BACKUP_DIR = ROOT.parent / f".{ROOT.name}.repository-backups"

REPORT_JSON = REPORT_DIR / "health-report.json"
REPORT_MD = REPORT_DIR / "health-report.md"

APPROVED_CONFIG = ROOT / "repair-config.json"

MIN_PYTHON = (3, 12)

MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_REPORT_OUTPUT = 15000
MAX_SUBPROCESS_TIMEOUT = 600

IGNORE_DIRS = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "env",
    "__pycache__",
    "node_modules",
    ".next",
    ".nuxt",
    ".cache",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".nox",
    "dist",
    "build",
    "coverage",
    "htmlcov",
    ".repository-backups",
    "repository-reports",
    ".agent-backup",
    ".wrangler",
    ".turbo",
}

IGNORE_FILES = {
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
}

HTML_EXTENSIONS = {
    ".html",
    ".htm",
}

JAVASCRIPT_EXTENSIONS = {
    ".js",
    ".mjs",
    ".cjs",
}

ISSUES: list[dict[str, Any]] = []
FIXES: list[dict[str, Any]] = []
WARNINGS: list[dict[str, Any]] = []
CHECKS: dict[str, Any] = {}

STRICT = False
AUTO_REPAIR = False
RUN_TESTS = False
RUN_APPROVED = False

REPO_RESOLVED = ROOT.resolve()


# =============================================================================
# 02. DATA STRUCTURES AND REPORTING
# =============================================================================

@dataclass
class Issue:
    severity: str
    category: str
    file: str
    message: str
    line: int | None = None


def relative(path: Path) -> str:
    try:
        return path.resolve().relative_to(REPO_RESOLVED).as_posix()
    except (ValueError, OSError):
        return str(path)


def add_issue(
    severity: str,
    category: str,
    path: Path,
    message: str,
    line: int | None = None,
) -> None:
    ISSUES.append(
        asdict(
            Issue(
                severity=severity,
                category=category,
                file=relative(path),
                message=message,
                line=line,
            )
        )
    )


def add_warning(category: str, message: str) -> None:
    WARNINGS.append({
        "category": category,
        "message": message,
        "timestamp": dt.datetime.now(dt.timezone.utc).isoformat(),
    })


def add_fix(path: Path, message: str, backup: Path) -> None:
    FIXES.append({
        "file": relative(path),
        "message": message,
        "backup": str(backup),
        "timestamp": dt.datetime.now(dt.timezone.utc).isoformat(),
    })


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)

    return digest.hexdigest()


# =============================================================================
# 03. SAFE FILE DISCOVERY
# =============================================================================

def discover_files() -> list[Path]:
    files: list[Path] = []

    for current, directories, filenames in os.walk(
        ROOT,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            name
            for name in directories
            if name not in IGNORE_DIRS
            and not name.startswith(".repository-")
            and not (current_path / name).is_symlink()
        )

        for filename in sorted(filenames):
            if filename in IGNORE_FILES:
                continue

            path = current_path / filename

            try:
                if path.is_symlink():
                    continue

                if not path.is_file():
                    continue

                if path.stat().st_size > MAX_FILE_SIZE:
                    continue

                files.append(path)

            except OSError as exc:
                add_issue(
                    "warning",
                    "filesystem",
                    path,
                    str(exc),
                )

    return sorted(files)


# =============================================================================
# 04. VERIFIED BACKUP SYSTEM
# =============================================================================

def prepare_backup_directory() -> Path:
    BACKUP_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    resolved = BACKUP_DIR.resolve()

    try:
        resolved.relative_to(REPO_RESOLVED)
    except ValueError:
        pass
    else:
        raise RuntimeError(
            "Backup directory must be outside the repository."
        )

    if resolved.is_symlink():
        raise RuntimeError(
            "Backup directory must not be a symbolic link."
        )

    if os.name != "nt":
        os.chmod(resolved, 0o700)

    return resolved


def backup_file(path: Path) -> Path:
    resolved = path.resolve(strict=True)

    try:
        resolved.relative_to(REPO_RESOLVED)
    except ValueError as exc:
        raise RuntimeError(
            "Refusing to back up a file outside the repository."
        ) from exc

    if path.is_symlink() or not path.is_file():
        raise RuntimeError(
            "Backup source must be a regular, non-symlink file."
        )

    backup_root = prepare_backup_directory()
    relative_path = path.relative_to(ROOT)

    destination_dir = backup_root / relative_path.parent
    destination_dir.mkdir(
        parents=True,
        exist_ok=True,
    )

    timestamp = dt.datetime.now(
        dt.timezone.utc
    ).strftime("%Y%m%dT%H%M%S%fZ")

    destination = destination_dir / (
        f"{relative_path.name}.{timestamp}.{os.getpid()}.bak"
    )

    original_hash = sha256_file(path)

    shutil.copy2(path, destination)

    if sha256_file(destination) != original_hash:
        destination.unlink(missing_ok=True)
        raise RuntimeError("Backup checksum verification failed.")

    if os.name != "nt":
        os.chmod(destination, 0o600)

    return destination


# =============================================================================
# 05. ATOMIC FILE WRITES
# =============================================================================

def safe_write(path: Path, content: str) -> Path:
    if not AUTO_REPAIR:
        raise RuntimeError(
            "Automatic repair has not been explicitly enabled."
        )

    if path.is_symlink() or not path.is_file():
        raise RuntimeError(
            "Repair target must be an existing regular file."
        )

    resolved = path.resolve(strict=True)

    try:
        resolved.relative_to(REPO_RESOLVED)
    except ValueError as exc:
        raise RuntimeError(
            "Repair target escapes the repository."
        ) from exc

    backup = backup_file(path)

    original_stat = path.stat()
    temporary: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="",
            dir=path.parent,
            prefix=f".{path.name}.",
            suffix=".repair-tmp",
            delete=False,
        ) as file:
            temporary = Path(file.name)
            file.write(content)
            file.flush()
            os.fsync(file.fileno())

        os.chmod(
            temporary,
            stat.S_IMODE(original_stat.st_mode),
        )

        os.replace(temporary, path)
        temporary = None

    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)

    return backup


# =============================================================================
# 06. PYTHON SYNTAX VALIDATION
# =============================================================================

def check_python(path: Path) -> None:
    if path.suffix.lower() != ".py":
        return

    try:
        source = path.read_text(encoding="utf-8")

        ast.parse(
            source,
            filename=relative(path),
            feature_version=MIN_PYTHON,
        )

    except UnicodeDecodeError:
        add_issue(
            "error",
            "python",
            path,
            "Python file is not valid UTF-8.",
        )

    except SyntaxError as exc:
        add_issue(
            "error",
            "python",
            path,
            exc.msg,
            exc.lineno,
        )

    except OSError as exc:
        add_issue(
            "error",
            "python",
            path,
            str(exc),
        )


# =============================================================================
# 07. JSON VALIDATION
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f"Duplicate JSON object key: {key!r}"
            )

        result[key] = value

    return result


def load_json(path: Path) -> Any:
    with path.open(
        "r",
        encoding="utf-8",
    ) as file:
        return json.load(
            file,
            object_pairs_hook=reject_duplicate_keys,
        )


def check_json(path: Path) -> None:
    if path.suffix.lower() != ".json":
        return

    try:
        load_json(path)

    except json.JSONDecodeError as exc:
        add_issue(
            "error",
            "json",
            path,
            f"{exc.msg}; column {exc.colno}",
            exc.lineno,
        )

    except (OSError, UnicodeDecodeError, ValueError) as exc:
        add_issue(
            "error",
            "json",
            path,
            str(exc),
        )


# =============================================================================
# 08. HTML LINK EXTRACTION
# =============================================================================

class LinkParser(HTMLParser):
    """
    Extract local resource references from HTML.

    Includes:
        href, src, poster, srcset and common SVG references.

    Does not execute scripts or fetch external resources.
    """

    RESOURCE_ATTRIBUTES = {
        "a": {"href"},
        "area": {"href"},
        "link": {"href"},
        "script": {"src"},
        "img": {"src", "srcset"},
        "source": {"src", "srcset"},
        "video": {"src", "poster"},
        "audio": {"src"},
        "iframe": {"src"},
        "embed": {"src"},
        "object": {"data"},
        "input": {"src"},
        "use": {"href", "xlink:href"},
    }

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[tuple[str, int, str]] = []

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        attributes = dict(attrs)

        for attribute in self.RESOURCE_ATTRIBUTES.get(tag, set()):
            value = attributes.get(attribute)

            if value:
                self.links.append(
                    (value.strip(), self.getpos()[0], attribute)
                )


# =============================================================================
# 09. LOCAL URL RESOLUTION
# =============================================================================

EXTERNAL_SCHEMES = {
    "http",
    "https",
    "mailto",
    "tel",
    "javascript",
    "data",
    "blob",
    "ftp",
    "sms",
}


def resolve_local_link(
    source: Path,
    raw_url: str,
) -> tuple[Path | None, str]:
    raw_url = html.unescape(raw_url).strip()

    if not raw_url:
        return None, "empty"

    try:
        parsed = urlsplit(raw_url)
    except ValueError:
        return None, "invalid"

    if parsed.scheme.lower() in EXTERNAL_SCHEMES:
        return None, "external"

    if parsed.netloc:
        return None, "external"

    if parsed.path.startswith("//"):
        return None, "external"

    if not parsed.path:
        return None, "fragment-only"

    decoded = unquote(parsed.path)

    if "\x00" in decoded:
        return None, "invalid"

    if "\\" in decoded:
        return None, "invalid"

    if decoded.startswith("/"):
        candidate = ROOT / decoded.lstrip("/")
    else:
        candidate = source.parent / decoded

    try:
        resolved = candidate.resolve(strict=False)
        resolved.relative_to(REPO_RESOLVED)

    except (ValueError, OSError):
        return None, "outside-repository"

    return resolved, "local"


def parse_srcset(value: str) -> list[str]:
    """
    Conservative srcset parser.

    Handles ordinary URL and descriptor pairs.
    Data URLs are intentionally excluded from local-path checks.
    """

    results: list[str] = []

    for candidate in re.split(r",\s*", value.strip()):
        candidate = candidate.strip()

        if not candidate:
            continue

        parts = candidate.split()

        if not parts:
            continue

        url = parts[0]

        if url.startswith("data:"):
            continue

        results.append(url)

    return results


# =============================================================================
# 10. HTML RESOURCE VALIDATION
# =============================================================================

def resolve_html_fallback(target: Path) -> Path | None:
    if target.is_file():
        return target

    if target.suffix:
        return None

    alternatives = [
        target.with_suffix(".html"),
        target.with_suffix(".htm"),
        target / "index.html",
        target / "index.htm",
    ]

    matches = [
        item
        for item in alternatives
        if item.is_file()
    ]

    if len(matches) == 1:
        return matches[0]

    return None


def check_html_links(
    files: list[Path],
) -> tuple[set[Path], dict[Path, set[Path]]]:
    referenced: set[Path] = set()
    graph: dict[Path, set[Path]] = defaultdict(set)

    for path in files:
        if path.suffix.lower() not in HTML_EXTENSIONS:
            continue

        try:
            source = path.read_text(encoding="utf-8")

            parser = LinkParser()
            parser.feed(source)
            parser.close()

        except (OSError, UnicodeDecodeError, Exception) as exc:
            add_issue(
                "error",
                "html",
                path,
                f"Unable to parse HTML: {exc}",
            )
            continue

        for raw_url, line, attribute in parser.links:
            urls = (
                parse_srcset(raw_url)
                if attribute == "srcset"
                else [raw_url]
            )

            for url in urls:
                target, status = resolve_local_link(path, url)

                if status in {
                    "external",
                    "fragment-only",
                    "empty",
                }:
                    continue

                if status != "local" or target is None:
                    add_issue(
                        "warning",
                        "html-url",
                        path,
                        f"Unable to safely resolve URL: {url}",
                        line,
                    )
                    continue

                target = resolve_html_fallback(target)

                if target is None:
                    add_issue(
                        "error",
                        "broken-link",
                        path,
                        f"Missing local resource: {url}",
                        line,
                    )
                    continue

                referenced.add(target)

                if target.suffix.lower() in HTML_EXTENSIONS:
                    graph[path].add(target)

    return referenced, graph


# =============================================================================
# 11. ORPHAN HTML PAGE DETECTION
# =============================================================================

def check_orphan_pages(
    files: list[Path],
    graph: dict[Path, set[Path]],
) -> None:
    html_files = {
        path.resolve()
        for path in files
        if path.suffix.lower() in HTML_EXTENSIONS
    }

    entry = (ROOT / "index.html").resolve()

    if entry not in html_files:
        add_issue(
            "error",
            "entry-point",
            ROOT,
            "Root index.html is missing.",
        )
        return

    reachable: set[Path] = set()
    stack = [entry]

    while stack:
        current = stack.pop()

        if current in reachable:
            continue

        reachable.add(current)

        stack.extend(
            graph.get(current, set()) - reachable
        )

    for page in sorted(html_files - reachable):
        add_issue(
            "warning",
            "orphan-page",
            page,
            "Page is not reachable through detected local HTML links.",
        )


# =============================================================================
# 12. PROJECT CONFIGURATION VALIDATION
# =============================================================================

def check_project_configs(files: list[Path]) -> None:
    names = {
        path.name
        for path in files
    }

    if "index.html" not in names:
        add_issue(
            "error",
            "project-structure",
            ROOT,
            "Required root index.html is missing.",
        )

    package = ROOT / "package.json"

    if package.exists():
        try:
            data = load_json(package)

            if not isinstance(data, dict):
                raise ValueError(
                    "package.json must contain a JSON object."
                )

            if not isinstance(data.get("name"), str):
                raise ValueError(
                    "package.json must define a package name."
                )

            if not isinstance(data.get("version"), str):
                raise ValueError(
                    "package.json must define a package version."
                )

        except (OSError, ValueError, UnicodeDecodeError) as exc:
            add_issue(
                "error",
                "package",
                package,
                str(exc),
            )


# =============================================================================
# 13. JAVASCRIPT VALIDATION
# =============================================================================

def check_javascript(files: list[Path]) -> None:
    node = shutil.which("node")

    if not node:
        add_warning(
            "javascript",
            "Node.js unavailable; JavaScript syntax checks were skipped.",
        )
        CHECKS["javascript"] = {
            "status": "skipped",
            "reason": "Node.js unavailable",
        }
        return

    checked = 0
    failures = 0

    for path in files:
        if path.suffix.lower() not in JAVASCRIPT_EXTENSIONS:
            continue

        checked += 1

        try:
            result = subprocess.run(
                [node, "--check", str(path)],
                cwd=ROOT,
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )

        except subprocess.TimeoutExpired:
            failures += 1
            add_issue(
                "error",
                "javascript",
                path,
                "Node.js syntax check timed out.",
            )
            continue

        except OSError as exc:
            failures += 1
            add_issue(
                "error",
                "javascript",
                path,
                str(exc),
            )
            continue

        if result.returncode != 0:
            failures += 1

            add_issue(
                "error",
                "javascript",
                path,
                (result.stderr or result.stdout).strip(),
            )

    CHECKS["javascript"] = {
        "status": "passed" if failures == 0 else "failed",
        "files_checked": checked,
        "failures": failures,
    }


# =============================================================================
# 14. PYTHON TEST DISCOVERY AND EXECUTION
# =============================================================================

def discover_tests(files: list[Path]) -> list[Path]:
    return [
        path
        for path in files
        if path.suffix.lower() == ".py"
        and (
            path.name.startswith("test_")
            or path.name.endswith("_test.py")
        )
    ]


def run_python_tests(files: list[Path]) -> None:
    tests = discover_tests(files)

    if not tests:
        add_warning(
            "python-tests",
            "No Python test files were discovered.",
        )
        CHECKS["python_tests"] = {
            "status": "skipped",
            "reason": "No test files discovered",
        }
        return

    pytest = shutil.which("pytest")

    if pytest:
        command = [
            pytest,
            "-q",
            "--disable-warnings",
            "--maxfail=1",
        ]
        runner = "pytest"
    else:
        command = [
            sys.executable,
            "-m",
            "unittest",
            "discover",
            "-v",
        ]
        runner = "unittest"

        add_warning(
            "python-tests",
            "pytest unavailable; using unittest discovery instead.",
        )

    try:
        result = subprocess.run(
            command,
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=MAX_SUBPROCESS_TIMEOUT,
            check=False,
        )

    except subprocess.TimeoutExpired:
        add_issue(
            "error",
            "python-tests",
            ROOT,
            "Python test execution timed out.",
        )
        CHECKS["python_tests"] = {
            "status": "failed",
            "runner": runner,
            "reason": "timeout",
        }
        return

    except OSError as exc:
        add_issue(
            "error",
            "python-tests",
            ROOT,
            str(exc),
        )
        return

    CHECKS["python_tests"] = {
        "status": "passed" if result.returncode == 0 else "failed",
        "runner": runner,
        "returncode": result.returncode,
        "stdout": result.stdout[-MAX_REPORT_OUTPUT:],
        "stderr": result.stderr[-MAX_REPORT_OUTPUT:],
    }

    if result.returncode != 0:
        add_issue(
            "error",
            "python-tests",
            ROOT,
            f"{runner} test execution failed with exit code "
            f"{result.returncode}.",
        )


# =============================================================================
# 15. APPROVED SCRIPT EXECUTION
# =============================================================================

def load_approved_scripts() -> list[str]:
    if not APPROVED_CONFIG.exists():
        add_warning(
            "execution-policy",
            "repair-config.json not found; no scripts approved.",
        )
        return []

    try:
        data = load_json(APPROVED_CONFIG)

    except (OSError, ValueError, UnicodeDecodeError) as exc:
        add_issue(
            "error",
            "execution-policy",
            APPROVED_CONFIG,
            str(exc),
        )
        return []

    if not isinstance(data, dict):
        add_issue(
            "error",
            "execution-policy",
            APPROVED_CONFIG,
            "Configuration must contain a JSON object.",
        )
        return []

    scripts = data.get("approved_python_scripts", [])

    if not isinstance(scripts, list):
        add_issue(
            "error",
            "execution-policy",
            APPROVED_CONFIG,
            "approved_python_scripts must be an array.",
        )
        return []

    if not all(
        isinstance(item, str) and item.strip()
        for item in scripts
    ):
        add_issue(
            "error",
            "execution-policy",
            APPROVED_CONFIG,
            "Every approved script entry must be a non-empty string.",
        )
        return []

    return scripts


def run_approved_scripts() -> None:
    approved = load_approved_scripts()
    results = []

    for item in approved:
        relative_path = Path(item)

        if (
            relative_path.is_absolute()
            or ".." in relative_path.parts
            or relative_path.suffix.lower() != ".py"
        ):
            add_issue(
                "error",
                "execution-policy",
                APPROVED_CONFIG,
                f"Unsafe approved script path: {item}",
            )
            continue

        candidate = ROOT / relative_path

        if candidate.is_symlink():
            add_issue(
                "error",
                "execution-policy",
                APPROVED_CONFIG,
                f"Symbolic-link scripts are not allowed: {item}",
            )
            continue

        try:
            script = candidate.resolve(strict=True)
            script.relative_to(REPO_RESOLVED)

        except (ValueError, OSError):
            add_issue(
                "error",
                "execution-policy",
                APPROVED_CONFIG,
                f"Script does not resolve inside repository: {item}",
            )
            continue

        if not script.is_file():
            add_issue(
                "error",
                "execution-policy",
                APPROVED_CONFIG,
                f"Approved script is not a regular file: {item}",
            )
            continue

        try:
            result = subprocess.run(
                [sys.executable, str(script)],
                cwd=ROOT,
                capture_output=True,
                text=True,
                timeout=300,
                check=False,
            )

        except subprocess.TimeoutExpired:
            add_issue(
                "error",
                "approved-script",
                script,
                "Approved script execution timed out.",
            )
            continue

        except OSError as exc:
            add_issue(
                "error",
                "approved-script",
                script,
                str(exc),
            )
            continue

        results.append({
            "script": item,
            "returncode": result.returncode,
            "stdout": result.stdout[-5000:],
            "stderr": result.stderr[-5000:],
        })

        if result.returncode != 0:
            add_issue(
                "error",
                "approved-script",
                script,
                f"Approved script failed: {result.returncode}",
            )

    CHECKS["approved_scripts"] = {
        "status": "completed",
        "results": results,
    }


# =============================================================================
# 16. SAFE AUTOMATIC REPAIRS
# =============================================================================

def repair_json_formatting(files: list[Path]) -> None:
    """
    Format valid JSON files only.

    Invalid JSON is reported separately and is never guessed or repaired.
    Every changed file receives a verified backup first.
    """

    for path in files:
        if path.suffix.lower() != ".json":
            continue

        try:
            original = path.read_text(encoding="utf-8")
            parsed = json.loads(
                original,
                object_pairs_hook=reject_duplicate_keys,
            )

            formatted = (
                json.dumps(
                    parsed,
                    ensure_ascii=False,
                    indent=2,
                )
                + "\n"
            )

            if formatted == original:
                continue

            backup = safe_write(path, formatted)

            add_fix(
                path,
                "Valid JSON formatted and atomically replaced.",
                backup,
            )

        except (OSError, ValueError, UnicodeDecodeError) as exc:
            add_warning(
                "json-repair",
                f"Skipped {relative(path)}: {exc}",
            )


def run_repairs(files: list[Path]) -> None:
    if not AUTO_REPAIR:
        return

    repair_json_formatting(files)


# =============================================================================
# 17. ATOMIC REPORT GENERATION
# =============================================================================

def atomic_write(path: Path, content: str) -> None:
    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="",
            dir=path.parent,
            prefix=f".{path.name}.",
            suffix=".tmp",
            delete=False,
        ) as file:
            temporary = Path(file.name)
            file.write(content)
            file.flush()
            os.fsync(file.fileno())

        os.replace(temporary, path)
        temporary = None

    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def generate_report() -> None:
    REPORT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    errors = sum(
        issue["severity"] == "error"
        for issue in ISSUES
    )

    warnings = sum(
        issue["severity"] == "warning"
        for issue in ISSUES
    )

    report = {
        "project": "MedOrbits",
        "project_version": "3.0.0",
        "configuration_revision": "3.1.0",
        "python_version": sys.version,
        "root": str(ROOT),
        "generated_at": dt.datetime.now(
            dt.timezone.utc
        ).isoformat(),
        "automatic_repair": AUTO_REPAIR,
        "summary": {
            "errors": errors,
            "warnings": warnings,
            "fixes": len(FIXES),
        },
        "checks": CHECKS,
        "issues": ISSUES,
        "fixes": FIXES,
        "warnings": WARNINGS,
    }

    atomic_write(
        REPORT_JSON,
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
    )

    lines = [
        "# MedOrbits Repository Health Report",
        "",
        f"Generated: {report['generated_at']}",
        f"Python: {sys.version.split()[0]}",
        "",
        "## Summary",
        "",
        f"- Errors: {errors}",
        f"- Warnings: {warnings}",
        f"- Repairs: {len(FIXES)}",
        "",
        "## Issues",
        "",
    ]

    if not ISSUES:
        lines.append("No detected issues.")

    for issue in ISSUES:
        location = issue["file"]

        if issue.get("line") is not None:
            location += f":{issue['line']}"

        lines.append(
            f"- **{issue['severity'].upper()}** "
            f"`{location}` -- {issue['message']}"
        )

    lines.extend([
        "",
        "## Automatic repairs",
        "",
    ])

    if not FIXES:
        lines.append("No files were modified.")

    for fix in FIXES:
        lines.append(
            f"- `{fix['file']}` -- {fix['message']}"
        )

    lines.extend([
        "",
        "## Warnings",
        "",
    ])

    if not WARNINGS:
        lines.append("No additional warnings.")

    for warning in WARNINGS:
        lines.append(
            f"- **{warning['category']}** -- {warning['message']}"
        )

    atomic_write(
        REPORT_MD,
        "\n".join(lines) + "\n",
    )


# =============================================================================
# 18. MAIN AUDIT
# =============================================================================

def audit(files: list[Path]) -> None:
    print("\n[1/7] Python syntax validation...")

    for path in files:
        check_python(path)

    print("[2/7] JSON validation...")

    for path in files:
        check_json(path)

    print("[3/7] HTML resource validation...")

    _, graph = check_html_links(files)

    print("[4/7] Orphan HTML page detection...")

    check_orphan_pages(files, graph)

    print("[5/7] Project configuration validation...")

    check_project_configs(files)

    print("[6/7] JavaScript syntax validation...")

    check_javascript(files)

    print("[7/7] Repository audit completed.")


# =============================================================================
# 19. COMMAND-LINE INTERFACE
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits repository health, repair and orchestration system."
        )
    )

    parser.add_argument(
        "--repair",
        action="store_true",
        help="Back up and format valid JSON files.",
    )

    parser.add_argument(
        "--tests",
        action="store_true",
        help="Run discovered Python tests.",
    )

    parser.add_argument(
        "--run-approved",
        action="store_true",
        help="Execute reviewed scripts listed in repair-config.json.",
    )

    parser.add_argument(
        "--all",
        action="store_true",
        help="Run repairs, audit, tests and approved scripts.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return failure when warnings are present.",
    )

    return parser.parse_args()


def main() -> int:
    global AUTO_REPAIR, STRICT, RUN_TESTS, RUN_APPROVED

    if sys.version_info < MIN_PYTHON:
        print(
            "ERROR: Python 3.12 or later is required.",
            file=sys.stderr,
        )
        return 2

    args = parse_arguments()

    AUTO_REPAIR = args.repair or args.all
    STRICT = args.strict
    RUN_TESTS = args.tests or args.all
    RUN_APPROVED = args.run_approved or args.all

    print("=" * 72)
    print("MEDORBITS -- REPOSITORY HEALTH SYSTEM")
    print("=" * 72)

    print(f"Repository: {ROOT}")
    print(f"Python: {sys.version.split()[0]}")
    print(f"Automatic repair: {AUTO_REPAIR}")
    print(f"Run tests: {RUN_TESTS}")
    print(f"Run approved scripts: {RUN_APPROVED}")

    files = discover_files()

    CHECKS["discovered_files"] = len(files)
    CHECKS["python_files"] = sum(
        path.suffix.lower() == ".py"
        for path in files
    )
    CHECKS["html_files"] = sum(
        path.suffix.lower() in HTML_EXTENSIONS
        for path in files
    )
    CHECKS["json_files"] = sum(
        path.suffix.lower() == ".json"
        for path in files
    )

    print(f"Discovered files: {len(files)}")

    if AUTO_REPAIR:
        print("\nRunning explicitly requested repairs...")
        run_repairs(files)

        files = discover_files()

    audit(files)

    if RUN_TESTS:
        print("\nRunning Python tests...")
        run_python_tests(files)

    if RUN_APPROVED:
        print("\nRunning explicitly approved scripts...")
        run_approved_scripts()

    generate_report()

    errors = sum(
        issue["severity"] == "error"
        for issue in ISSUES
    )

    warnings = sum(
        issue["severity"] == "warning"
        for issue in ISSUES
    )

    print("\n" + "=" * 72)
    print("REPOSITORY HEALTH SUMMARY")
    print("=" * 72)

    print(f"Files discovered : {len(files)}")
    print(f"Errors           : {errors}")
    print(f"Warnings         : {warnings}")
    print(f"Repairs          : {len(FIXES)}")

    print(f"\nJSON report: {REPORT_JSON}")
    print(f"Markdown report: {REPORT_MD}")

    if FIXES:
        print(f"Backup directory: {BACKUP_DIR}")

    print("=" * 72)

    if errors:
        return 1

    if STRICT and warnings:
        return 1

    return 0


# =============================================================================
# 20. ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        print("\nOperation cancelled.", file=sys.stderr)
        sys.exit(130)

    except Exception as exc:
        print(
            f"\n[FATAL] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        sys.exit(1)
