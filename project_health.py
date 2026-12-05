
#!/usr/bin/env python3
“””
===============================================================================
MedOrbits — Repository Health Auditor
File: /project_health.py
Project version: 3.0.0
Configuration revision: 4.0.0
Python: 3.12+

Purpose:
    1. Safely discover repository files.
    2. Validate Python syntax without executing Python files.
    3. Validate JSON, including duplicate-key detection.
    4. Validate HTML local links and referenced assets.
    5. Detect missing entry points and orphan HTML pages.
    6. Inspect project configuration files.
    7. Detect unsafe filesystem entries.
    8. Generate optional JSON and Markdown health reports.

Security:
    - Read-only audit by default.
    - No automatic repairs or file deletion.
    - No subprocess execution.
    - No network access.
    - No dependency installation.
    - No database operations.
    - No deployment or Git operations.
    - Does not execute tests or approved scripts.
    - Does not follow symbolic links.
    - Rejects files outside the repository.
    - Optional reports are created exclusively; existing files are never
      overwritten.

Requirements:
    Python standard library only.

Usage:
    python project_health.py
    python project_health.py —strict
    python project_health.py —write-report —confirm
    python project_health.py —strict —write-report —confirm

Exit codes:
    0 = Audit completed without errors.
    1 = Audit errors found, or strict mode found warnings.
    2 = Invalid invocation or unsupported Python version.
    130 = Interrupted.
===============================================================================
“””

from __future__ import annotations

import argparse
import ast
import datetime as dt
import hashlib
import html
import json
import os
import re
import stat
import sys

from collections import defaultdict
from dataclasses import asdict, dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit


# =============================================================================
# 01. PROJECT CONFIGURATION
# =============================================================================

PROJECT_NAME = “MedOrbits”
PROJECT_VERSION = “3.0.0”
CONFIGURATION_REVISION = “4.0.0”

MIN_PYTHON = (3, 12)

SCRIPT_PATH = Path(__file__).absolute()
ROOT = SCRIPT_PATH.parent.resolve(strict=True)

# Reports are kept outside the repository.
REPORT_DIR = ROOT.parent / f”.{ROOT.name}.health-reports”

REPORT_JSON_NAME = “health-report.json”
REPORT_MD_NAME = “health-report.md”

MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_TOTAL_FILES = 100_000
MAX_JSON_DEPTH = 100
MAX_REPORT_OUTPUT = 15_000

IGNORE_DIRS = {
    “.git”,
    “.hg”,
    “.svn”,
    “.venv”,
    “venv”,
    “env”,
    “__pycache__”,
    “node_modules”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.nox”,
    “dist”,
    “build”,
    “coverage”,
    “htmlcov”,
    “repository-reports”,
    “backups”,
    “uploads”,
    “logs”,
    “.wrangler”,
    “.turbo”,
}

IGNORE_FILES = {
    “package-lock.json”,
    “yarn.lock”,
    “pnpm-lock.yaml”,
}

PYTHON_EXTENSIONS = {“.py”}

HTML_EXTENSIONS = {
    “.html”,
    “.htm”,
}

JSON_EXTENSIONS = {“.json”}

MAX_SUBPROCESS_TIMEOUT = 600  # Reserved; no subprocesses are executed.

EXTERNAL_SCHEMES = {
    “http”,
    “https”,
    “mailto”,
    “tel”,
    “javascript”,
    “data”,
    “blob”,
    “ftp”,
    “sms”,
}

ISSUES: list[dict[str, Any]] = []
WARNINGS: list[dict[str, Any]] = []
CHECKS: dict[str, Any] = {}

DISCOVERED_FILES: list[Path] = []


# =============================================================================
# 02. DATA STRUCTURES
# =============================================================================

@dataclass
class Issue:
    severity: str
    category: str
    file: str
    message: str
    line: int | None = None


def utc_now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def relative(path: Path) -> str:
    try:
        return path.resolve(strict=False).relative_to(ROOT).as_posix()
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
        “category”: category,
        “message”: message,
        “timestamp”: utc_now(),
    })


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open(“rb”) as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b””):
            digest.update(chunk)

    return digest.hexdigest()


# =============================================================================
# 03. PATH AND FILE SAFETY
# =============================================================================

def is_inside_repository(path: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(ROOT)
        return True
    except (ValueError, OSError):
        return False


def is_safe_regular_file(path: Path) -> bool:
    “””
    Check that a path is a regular file inside the repository.

    Symbolic links and hard-linked files are rejected.
    “””

    try:
        if path.is_symlink():
            return False

        if not is_inside_repository(path):
            return False

        file_stat = path.lstat()

        if not stat.S_ISREG(file_stat.st_mode):
            return False

        if getattr(file_stat, “st_nlink”, 1) > 1:
            return False

        if file_stat.st_size > MAX_FILE_SIZE:
            return False

        return True

    except OSError:
        return False


def is_ignored_directory(name: str) -> bool:
    return (
        name in IGNORE_DIRS
        or name.startswith(“.repository-“)
        or name.startswith(“.agent-backup”)
    )


# =============================================================================
# 04. SAFE FILE DISCOVERY
# =============================================================================

def discover_files() -> list[Path]:
    files: list[Path] = []

    for current, directories, filenames in os.walk(
        ROOT,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        safe_directories: list[str] = []

        for name in sorted(directories):
            directory = current_path / name

            if is_ignored_directory(name):
                continue

            if directory.is_symlink():
                continue

            if not is_inside_repository(directory):
                continue

            safe_directories.append(name)

        directories[:] = safe_directories

        for filename in sorted(filenames):
            if filename in IGNORE_FILES:
                continue

            path = current_path / filename

            try:
                if path.is_symlink():
                    add_issue(
                        “warning”,
                        “filesystem”,
                        path,
                        “Symbolic link skipped during discovery.”,
                    )
                    continue

                if not is_inside_repository(path):
                    add_issue(
                        “warning”,
                        “filesystem”,
                        path,
                        “Path outside repository skipped.”,
                    )
                    continue

                file_stat = path.lstat()

                if not stat.S_ISREG(file_stat.st_mode):
                    continue

                if getattr(file_stat, “st_nlink”, 1) > 1:
                    add_issue(
                        “warning”,
                        “filesystem”,
                        path,
                        “Hard-linked file skipped for safety.”,
                    )
                    continue

                if file_stat.st_size > MAX_FILE_SIZE:
                    add_warning(
                        “filesystem”,
                        f”Skipped oversized file: {relative(path)}”,
                    )
                    continue

                files.append(path)

                if len(files) > MAX_TOTAL_FILES:
                    raise RuntimeError(
                        f”File discovery limit exceeded: {MAX_TOTAL_FILES}”
                    )

            except OSError as exc:
                add_issue(
                    “warning”,
                    “filesystem”,
                    path,
                    f”Unable to inspect file: {exc}”,
                )

    return sorted(files)


# =============================================================================
# 05. SAFE TEXT READING
# =============================================================================

def read_text(path: Path) -> str:
    if not is_safe_regular_file(path):
        raise RuntimeError(
            “File is not a safe regular repository file.”
        )

    return path.read_text(
        encoding=“utf-8-sig”,
        errors=“strict”,
    )


# =============================================================================
# 06. PYTHON SYNTAX VALIDATION
# =============================================================================

def check_python(path: Path) -> None:
    if path.suffix.lower() not in PYTHON_EXTENSIONS:
        return

    try:
        source = read_text(path)

        ast.parse(
            source,
            filename=relative(path),
            feature_version=(3, 12),
        )

    except UnicodeDecodeError:
        add_issue(
            “error”,
            “python”,
            path,
            “Python source is not valid UTF-8.”,
        )

    except SyntaxError as exc:
        add_issue(
            “error”,
            “python”,
            path,
            exc.msg,
            exc.lineno,
        )

    except (OSError, RuntimeError, ValueError) as exc:
        add_issue(
            “error”,
            “python”,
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
                f”Duplicate JSON object key: {key!r}”
            )

        result[key] = value

    return result


def validate_json_depth(value: Any, depth: int = 0) -> None:
    if depth > MAX_JSON_DEPTH:
        raise ValueError(
            f”JSON nesting exceeds maximum depth of {MAX_JSON_DEPTH}.”
        )

    if isinstance(value, dict):
        for child in value.values():
            validate_json_depth(child, depth + 1)

    elif isinstance(value, list):
        for child in value:
            validate_json_depth(child, depth + 1)


def load_json(path: Path) -> Any:
    source = read_text(path)

    parsed = json.loads(
        source,
        object_pairs_hook=reject_duplicate_keys,
    )

    validate_json_depth(parsed)

    return parsed


def check_json(path: Path) -> None:
    if path.suffix.lower() not in JSON_EXTENSIONS:
        return

    try:
        load_json(path)

    except json.JSONDecodeError as exc:
        add_issue(
            “error”,
            “json”,
            path,
            f”{exc.msg}; column {exc.colno}”,
            exc.lineno,
        )

    except (OSError, UnicodeDecodeError, RuntimeError, ValueError) as exc:
        add_issue(
            “error”,
            “json”,
            path,
            str(exc),
        )


# =============================================================================
# 08. HTML LINK EXTRACTION
# =============================================================================

class LinkParser(HTMLParser):
    “””
    Extract common local HTML resource references.

    No scripts are executed and no external resources are downloaded.
    “””

    RESOURCE_ATTRIBUTES = {
        “a”: {“href”},
        “area”: {“href”},
        “link”: {“href”},
        “script”: {“src”},
        “img”: {“src”, “srcset”},
        “source”: {“src”, “srcset”},
        “video”: {“src”, “poster”},
        “audio”: {“src”},
        “iframe”: {“src”},
        “embed”: {“src”},
        “object”: {“data”},
        “input”: {“src”},
        “use”: {“href”, “xlink:href”},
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
                    (
                        value.strip(),
                        self.getpos()[0],
                        attribute,
                    )
                )


# =============================================================================
# 09. URL RESOLUTION
# =============================================================================

def resolve_local_link(
    source: Path,
    raw_url: str,
) -> tuple[Path | None, str]:
    raw_url = html.unescape(raw_url).strip()

    if not raw_url:
        return None, “empty”

    try:
        parsed = urlsplit(raw_url)
    except ValueError:
        return None, “invalid”

    scheme = parsed.scheme.lower()

    if scheme in EXTERNAL_SCHEMES:
        return None, “external”

    if scheme:
        return None, “unsupported-scheme”

    if parsed.netloc:
        return None, “external”

    if parsed.path.startswith(“//“):
        return None, “external”

    if not parsed.path:
        return None, “fragment-only”

    decoded = unquote(parsed.path)

    if “\x00” in decoded or “\\” in decoded:
        return None, “invalid”

    if decoded.startswith(“/“):
        candidate = ROOT / decoded.lstrip(“/“)
    else:
        candidate = source.parent / decoded

    try:
        resolved = candidate.resolve(strict=False)
        resolved.relative_to(ROOT)

    except (ValueError, OSError):
        return None, “outside-repository”

    return resolved, “local”


def parse_srcset(value: str) -> list[str]:
    “””
    Extract ordinary srcset URLs.

    Data URLs are excluded because their commas are part of the data payload.
    “””

    results: list[str] = []

    for candidate in re.split(r”,\s*”, value.strip()):
        candidate = candidate.strip()

        if not candidate:
            continue

        parts = candidate.split()

        if not parts:
            continue

        url = parts[0]

        if url.lower().startswith(“data:”):
            continue

        results.append(url)

    return results


# =============================================================================
# 10. HTML TARGET RESOLUTION
# =============================================================================

def resolve_html_fallback(target: Path) -> Path | None:
    if target.is_file() and is_safe_regular_file(target):
        return target

    if target.suffix:
        return None

    alternatives = [
        target.with_suffix(“.html”),
        target.with_suffix(“.htm”),
        target / “index.html”,
        target / “index.htm”,
    ]

    matches = [
        item
        for item in alternatives
        if item.is_file() and is_safe_regular_file(item)
    ]

    if len(matches) == 1:
        return matches[0]

    return None


# =============================================================================
# 11. HTML RESOURCE VALIDATION
# =============================================================================

def check_html_links(
    files: list[Path],
) -> tuple[set[Path], dict[Path, set[Path]]]:
    referenced: set[Path] = set()
    graph: dict[Path, set[Path]] = defaultdict(set)

    for path in files:
        if path.suffix.lower() not in HTML_EXTENSIONS:
            continue

        try:
            source = read_text(path)

            parser = LinkParser()
            parser.feed(source)
            parser.close()

        except Exception as exc:
            add_issue(
                “error”,
                “html”,
                path,
                f”Unable to parse HTML: {exc}”,
            )
            continue

        for raw_url, line, attribute in parser.links:
            urls = (
                parse_srcset(raw_url)
                if attribute == “srcset”
                else [raw_url]
            )

            for url in urls:
                target, status = resolve_local_link(path, url)

                if status in {
                    “external”,
                    “fragment-only”,
                    “empty”,
                }:
                    continue

                if status != “local” or target is None:
                    add_issue(
                        “warning”,
                        “html-url”,
                        path,
                        f”Unable to safely resolve URL ({status}): {url}”,
                        line,
                    )
                    continue

                target = resolve_html_fallback(target)

                if target is None:
                    add_issue(
                        “error”,
                        “broken-link”,
                        path,
                        f”Missing local resource: {url}”,
                        line,
                    )
                    continue

                target = target.resolve(strict=False)
                referenced.add(target)

                if target.suffix.lower() in HTML_EXTENSIONS:
                    graph[path.resolve()].add(target)

    return referenced, graph


# =============================================================================
# 12. ORPHAN HTML PAGE DETECTION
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

    entry = (ROOT / “index.html”).resolve(strict=False)

    if entry not in html_files:
        add_issue(
            “error”,
            “entry-point”,
            ROOT,
            “Root index.html is missing.”,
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
            “warning”,
            “orphan-page”,
            page,
            “Page is not reachable through detected local HTML links.”,
        )


# =============================================================================
# 13. PROJECT CONFIGURATION VALIDATION
# =============================================================================

def check_project_configs(files: list[Path]) -> None:
    file_names = {
        path.name
        for path in files
    }

    if “index.html” not in file_names:
        add_issue(
            “error”,
            “project-structure”,
            ROOT,
            “Required root index.html is missing.”,
        )

    package = ROOT / “package.json”

    if package.exists():
        try:
            if not is_safe_regular_file(package):
                raise RuntimeError(
                    “package.json is not a safe regular file.”
                )

            data = load_json(package)

            if not isinstance(data, dict):
                raise ValueError(
                    “package.json must contain a JSON object.”
                )

            if not isinstance(data.get(“name”), str):
                raise ValueError(
                    “package.json must define a string package name.”
                )

            if not isinstance(data.get(“version”), str):
                raise ValueError(
                    “package.json must define a string package version.”
                )

            if data.get(“type”) not in {None, “module”, “commonjs”}:
                raise ValueError(
                    “package.json type must be ‘module’ or ‘commonjs’.”
                )

            CHECKS[“package_json”] = {
                “status”: “passed”,
                “name”: data[“name”],
                “version”: data[“version”],
                “module_type”: data.get(“type”, “commonjs”),
            }

        except (OSError, ValueError, RuntimeError, UnicodeDecodeError) as exc:
            add_issue(
                “error”,
                “package”,
                package,
                str(exc),
            )

            CHECKS[“package_json”] = {
                “status”: “failed”,
            }

    else:
        add_warning(
            “package”,
            “Root package.json was not found.”,
        )

    repair_config = ROOT / “repair-config.json”

    if repair_config.exists():
        try:
            policy = load_json(repair_config)

            if not isinstance(policy, dict):
                raise ValueError(
                    “repair-config.json must contain a JSON object.”
                )

            execution_policy = policy.get(“execution_policy”, {})

            if not isinstance(execution_policy, dict):
                raise ValueError(
                    “execution_policy must be an object.”
                )

            mode = execution_policy.get(“mode”)
            default_action = execution_policy.get(“default_action”)

            CHECKS[“repair_policy”] = {
                “status”: “inspected”,
                “mode”: mode,
                “default_action”: default_action,
                “scripts_are_executed”: False,
            }

            if mode != “explicit_allowlist”:
                add_issue(
                    “warning”,
                    “repair-policy”,
                    repair_config,
                    “Execution policy is not set to explicit_allowlist.”,
                )

            if default_action != “deny”:
                add_issue(
                    “warning”,
                    “repair-policy”,
                    repair_config,
                    “Default execution action is not deny.”,
                )

        except (OSError, ValueError, RuntimeError, UnicodeDecodeError) as exc:
            add_issue(
                “error”,
                “repair-policy”,
                repair_config,
                str(exc),
            )


# =============================================================================
# 14. REPOSITORY STRUCTURE SUMMARY
# =============================================================================

def build_structure_summary(files: list[Path]) -> dict[str, int]:
    summary = {
        “total_files”: len(files),
        “python_files”: 0,
        “javascript_files”: 0,
        “typescript_files”: 0,
        “html_files”: 0,
        “css_files”: 0,
        “json_files”: 0,
        “yaml_files”: 0,
        “markdown_files”: 0,
        “shell_files”: 0,
        “other_files”: 0,
    }

    for path in files:
        suffix = path.suffix.lower()

        if suffix == “.py”:
            summary[“python_files”] += 1
        elif suffix in {“.js”, “.mjs”, “.cjs”}:
            summary[“javascript_files”] += 1
        elif suffix in {“.ts”, “.tsx”}:
            summary[“typescript_files”] += 1
        elif suffix in HTML_EXTENSIONS:
            summary[“html_files”] += 1
        elif suffix in {“.css”, “.scss”, “.less”}:
            summary[“css_files”] += 1
        elif suffix == “.json”:
            summary[“json_files”] += 1
        elif suffix in {“.yml”, “.yaml”}:
            summary[“yaml_files”] += 1
        elif suffix in {“.md”, “.mdx”}:
            summary[“markdown_files”] += 1
        elif suffix in {“.sh”, “.bash”}:
            summary[“shell_files”] += 1
        else:
            summary[“other_files”] += 1

    return summary


# =============================================================================
# 15. AUDIT EXECUTION
# =============================================================================

def audit(files: list[Path]) -> None:
    print(“\n[1/6] Checking filesystem safety...”)

    CHECKS[“filesystem”] = {
        “status”: “completed”,
        “symlinks_followed”: False,
        “hardlinks_accepted”: False,
        “maximum_file_size”: MAX_FILE_SIZE,
    }

    print(“[2/6] Validating Python syntax...”)

    python_count = 0

    for path in files:
        if path.suffix.lower() == “.py”:
            python_count += 1
            check_python(path)

    CHECKS[“python”] = {
        “status”: “completed”,
        “files_checked”: python_count,
        “files_executed”: 0,
    }

    print(“[3/6] Validating JSON...”)

    json_count = 0

    for path in files:
        if path.suffix.lower() == “.json”:
            json_count += 1
            check_json(path)

    CHECKS[“json”] = {
        “status”: “completed”,
        “files_checked”: json_count,
        “duplicate_keys_checked”: True,
    }

    print(“[4/6] Checking HTML resources...”)

    _, graph = check_html_links(files)

    CHECKS[“html”] = {
        “status”: “completed”,
        “pages_checked”: sum(
            path.suffix.lower() in HTML_EXTENSIONS
            for path in files
        ),
    }

    print(“[5/6] Checking orphan pages...”)

    check_orphan_pages(files, graph)

    print(“[6/6] Checking project configuration...”)

    check_project_configs(files)

    CHECKS[“repository_structure”] = build_structure_summary(files)


# =============================================================================
# 16. REPORT CONTENT
# =============================================================================

def build_report() -> dict[str, Any]:
    errors = sum(
        issue[“severity”] == “error”
        for issue in ISSUES
    )

    warnings = sum(
        issue[“severity”] == “warning”
        for issue in ISSUES
    )

    return {
        “project”: PROJECT_NAME,
        “project_version”: PROJECT_VERSION,
        “configuration_revision”: CONFIGURATION_REVISION,
        “python_version”: sys.version,
        “generated_at”: utc_now(),
        “repository”: {
            “root”: str(ROOT),
            “files_discovered”: len(DISCOVERED_FILES),
        },
        “execution”: {
            “mode”: “read_only”,
            “python_files_executed”: 0,
            “subprocesses_executed”: 0,
            “network_requests”: 0,
            “automatic_repairs”: 0,
            “database_operations”: 0,
            “deployment_operations”: 0,
        },
        “summary”: {
            “errors”: errors,
            “warnings”: warnings,
        },
        “checks”: CHECKS,
        “issues”: ISSUES,
        “warnings”: WARNINGS,
    }


def build_markdown_report(report: dict[str, Any]) -> str:
    summary = report[“summary”]

    lines = [
        f”# {PROJECT_NAME} Repository Health Report”,
        “”,
        f”- Project version: {PROJECT_VERSION}”,
        f”- Configuration revision: {CONFIGURATION_REVISION}”,
        f”- Generated: {report[‘generated_at’]}”,
        f”- Python: {sys.version.split()[0]}”,
        f”- Files discovered: {len(DISCOVERED_FILES)}”,
        “”,
        “## Execution safety”,
        “”,
        “- Audit mode: read-only”,
        “- Python files executed: 0”,
        “- Subprocesses executed: 0”,
        “- Network requests: 0”,
        “- Automatic repairs: 0”,
        “- Database operations: 0”,
        “- Deployment operations: 0”,
        “”,
        “## Summary”,
        “”,
        f”- Errors: {summary[‘errors’]}”,
        f”- Warnings: {summary[‘warnings’]}”,
        “”,
        “## Repository structure”,
        “”,
    ]

    for name, count in CHECKS.get(
        “repository_structure”,
        {},
    ).items():
        lines.append(f”- {name.replace(‘_’, ‘ ‘).title()}: {count}”)

    lines.extend([
        “”,
        “## Issues”,
        “”,
    ])

    if not ISSUES:
        lines.append(“No issues detected.”)

    for issue in ISSUES:
        location = issue[“file”]

        if issue.get(“line”) is not None:
            location += f”:{issue[‘line’]}”

        lines.append(
            f”- **{issue[‘severity’].upper()}** “
            f”`{location}` — {issue[‘message’]}”
        )

    lines.extend([
        “”,
        “## Additional warnings”,
        “”,
    ])

    if not WARNINGS:
        lines.append(“No additional warnings.”)

    for warning in WARNINGS:
        lines.append(
            f”- **{warning[‘category’]}** — {warning[‘message’]}”
        )

    lines.extend([
        “”,
        “—“,
        “”,
        “Generated by the MedOrbits Repository Health Auditor.”,
        “”,
    ])

    return “\n”.join(lines)


# =============================================================================
# 17. EXCLUSIVE REPORT WRITING
# =============================================================================

def write_new_file(path: Path, content: str) -> None:
    “””
    Create a new report without overwriting existing files.

    Uses exclusive creation mode. If the report already exists, the operation
    fails instead of replacing it.
    “””

    if path.exists() or path.is_symlink():
        raise FileExistsError(
            f”Report already exists; refusing to overwrite: {path}”
        )

    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(
        path,
        flags,
        0o600,
    )

    try:
        with os.fdopen(
            descriptor,
            “w”,
            encoding=“utf-8”,
            newline=“\n”,
        ) as file:
            file.write(content)
            file.flush()
            os.fsync(file.fileno())

    except Exception:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            pass

        raise


def write_reports() -> tuple[Path, Path]:
    if not REPORT_DIR.parent.exists():
        raise RuntimeError(
            “Report parent directory does not exist.”
        )

    if REPORT_DIR.exists() or REPORT_DIR.is_symlink():
        if REPORT_DIR.is_symlink():
            raise RuntimeError(
                “Report directory cannot be a symbolic link.”
            )

        if not REPORT_DIR.is_dir():
            raise RuntimeError(
                “Report destination exists but is not a directory.”
            )
    else:
        REPORT_DIR.mkdir(
            mode=0o700,
            parents=False,
            exist_ok=False,
        )

    json_path = REPORT_DIR / REPORT_JSON_NAME
    markdown_path = REPORT_DIR / REPORT_MD_NAME

    if json_path.exists() or markdown_path.exists():
        raise FileExistsError(
            “A report already exists. Existing reports will not be overwritten.”
        )

    report = build_report()

    json_content = (
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
        )
        + “\n”
    )

    markdown_content = build_markdown_report(report)

    write_new_file(json_path, json_content)

    try:
        write_new_file(markdown_path, markdown_content)
    except Exception:
        # Remove only the newly created JSON report from this operation.
        json_path.unlink(missing_ok=True)
        raise

    return json_path, markdown_path


# =============================================================================
# 18. COMMAND-LINE INTERFACE
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Read-only MedOrbits repository health auditor.”
        )
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return failure when warnings are present.”,
    )

    parser.add_argument(
        “—write-report”,
        action=“store_true”,
        help=“Create JSON and Markdown reports outside the repository.”,
    )

    parser.add_argument(
        “—confirm”,
        action=“store_true”,
        help=“Confirm report creation when —write-report is used.”,
    )

    return parser.parse_args()


# =============================================================================
# 19. MAIN
# =============================================================================

def main() -> int:
    global DISCOVERED_FILES

    if sys.version_info < MIN_PYTHON:
        print(
            “ERROR: Python 3.12 or later is required.”,
            file=sys.stderr,
        )
        return 2

    args = parse_arguments()

    if args.confirm and not args.write_report:
        print(
            “ERROR: —confirm requires —write-report.”,
            file=sys.stderr,
        )
        return 2

    if args.write_report and not args.confirm:
        print(
            “ERROR: Report creation requires both —write-report and —confirm.”,
            file=sys.stderr,
        )
        return 2

    print(“=“ * 72)
    print(“MEDORBITS — REPOSITORY HEALTH AUDITOR”)
    print(“=“ * 72)

    print(f”Repository: {ROOT}”)
    print(f”Python: {sys.version.split()[0]}”)
    print(“Mode: READ-ONLY”)
    print(“Automatic repairs: DISABLED”)
    print(“Script execution: DISABLED”)
    print(“Subprocess execution: DISABLED”)
    print(“Network access: DISABLED”)

    print(“\nDiscovering repository files...”)

    DISCOVERED_FILES = discover_files()

    print(f”Files discovered: {len(DISCOVERED_FILES)}”)

    CHECKS[“discovery”] = {
        “status”: “completed”,
        “files_discovered”: len(DISCOVERED_FILES),
        “maximum_file_size”: MAX_FILE_SIZE,
        “maximum_files”: MAX_TOTAL_FILES,
    }

    audit(DISCOVERED_FILES)

    errors = sum(
        issue[“severity”] == “error”
        for issue in ISSUES
    )

    warnings = sum(
        issue[“severity”] == “warning”
        for issue in ISSUES
    )

    print(“\n” + “=“ * 72)
    print(“REPOSITORY HEALTH SUMMARY”)
    print(“=“ * 72)

    print(f”Files discovered : {len(DISCOVERED_FILES)}”)
    print(f”Errors           : {errors}”)
    print(f”Warnings         : {warnings}”)

    print(“\nAudit checks completed.”)

    if args.write_report:
        try:
            json_path, markdown_path = write_reports()

            print(“\nReports created:”)
            print(f”JSON     : {json_path}”)
            print(f”Markdown : {markdown_path}”)

        except (OSError, RuntimeError, ValueError) as exc:
            print(
                f”\nERROR: Unable to create reports: {exc}”,
                file=sys.stderr,
            )
            return 1

    print(“=“ * 72)

    if errors:
        return 1

    if args.strict and warnings:
        return 1

    return 0


# =============================================================================
# 20. ENTRY POINT
# =============================================================================

if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        print(
            “\nOperation cancelled.”,
            file=sys.stderr,
        )
        sys.exit(130)

    except Exception as exc:
        print(
            f”\n[FATAL] {type(exc).__name__}: {exc}”,
            file=sys.stderr,
        )
        sys.exit(1)
