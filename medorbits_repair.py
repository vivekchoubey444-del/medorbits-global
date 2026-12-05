
#!/usr/bin/env python3
“””
MEDORBITS GLOBAL — ROOT AUTO REPAIR SYSTEM
Version: 2.0.0

Purpose:
    Safely inspect and repair selected repository text files.

Features:
    - Recursive repository scanning.
    - UTF-8 BOM detection and removal.
    - Node.js shebang normalization.
    - JavaScript syntax validation using Node.js.
    - Python syntax validation using AST.
    - Strict JSON validation.
    - Optional YAML validation using PyYAML.
    - Git merge conflict marker detection.
    - Timestamped backups before modifications.
    - Atomic file replacement.
    - Original file permission preservation.
    - JSON and Markdown repair reports.
    - Symlink and excluded-directory protection.

Safety:
    - Default mode is DRY RUN.
    - —apply is required to modify files.
    - No file deletion.
    - No dependency installation.
    - No Git commit or push.
    - No deployment.
    - No database operations.

Requirements:
    Python 3.10+
    Node.js optional
    PyYAML optional

Usage:
    python medorbits_repair.py
    python medorbits_repair.py —check
    python medorbits_repair.py —apply
    python medorbits_repair.py —apply —root .
    python medorbits_repair.py —max-file-size 2097152
“””

from __future__ import annotations

import argparse
import ast
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# CONFIGURATION
# ============================================================

VERSION = “2.0.0”

DEFAULT_SKIP_DIRS = {
    “.git”,
    “node_modules”,
    “.next”,
    “.nuxt”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “dist”,
    “build”,
    “coverage”,
    “.cache”,
    “.turbo”,
    “.parcel-cache”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.idea”,
    “.vscode”,
    “.medorbits-repair-backups”,
    “repair-reports”,
    “ROOT_BACKUPS”,
    “.override-backup”,
}

TEXT_EXTENSIONS = {
    “.js”,
    “.mjs”,
    “.cjs”,
    “.json”,
    “.jsonc”,
    “.py”,
    “.html”,
    “.htm”,
    “.css”,
    “.scss”,
    “.sass”,
    “.yaml”,
    “.yml”,
    “.md”,
    “.txt”,
    “.xml”,
    “.svg”,
    “.sh”,
    “.bash”,
    “.ts”,
    “.tsx”,
    “.jsx”,
    “.vue”,
    “.toml”,
    “.ini”,
    “.sql”,
    “.java”,
    “.properties”,
    “.conf”,
    “.config”,
    “.gitignore”,
    “.gitattributes”,
    “.editorconfig”,
}

SPECIAL_TEXT_FILENAMES = {
    “.gitignore”,
    “.gitattributes”,
    “.editorconfig”,
    “.npmrc”,
    “.nvmrc”,
    “.dockerignore”,
    “Dockerfile”,
    “Makefile”,
    “.env.example”,
    “.env.test.example”,
    “.env.production.example”,
}

JS_EXTENSIONS = {
    “.js”,
    “.mjs”,
    “.cjs”,
}

MAX_FILE_SIZE = 5 * 1024 * 1024

BACKUP_DIR_NAME = “.medorbits-repair-backups”

REPORT_DIR_NAME = “repair-reports”

CONFLICT_MARKERS = (
    “<<<<<<< “,
    “=======“,
    “>>>>>>> “,
)

NODE_SHEBANG = “#!/usr/bin/env node”


# ============================================================
# RUNTIME STATE
# ============================================================

ROOT = Path(__file__).resolve().parent

TIMESTAMP = datetime.now(timezone.utc).strftime(
    “%Y%m%dT%H%M%SZ”
)

BACKUP_ROOT = ROOT / BACKUP_DIR_NAME / TIMESTAMP

REPORT_DIR = ROOT / REPORT_DIR_NAME

REPORT: dict[str, Any] = {
    “project”: “MedOrbits Global”,
    “version”: VERSION,
    “root”: str(ROOT),
    “started_at”: datetime.now(timezone.utc).isoformat(),
    “completed_at”: None,
    “mode”: “DRY RUN”,
    “files_discovered”: 0,
    “files_scanned”: 0,
    “files_skipped”: 0,
    “repairs_applied”: 0,
    “warnings”: 0,
    “errors”: 0,
    “backup_directory”: None,
    “tools”: {},
    “findings”: [],
}


# ============================================================
# LOGGING
# ============================================================

def log(level: str, message: str) -> None:
    print(f”[{level}] {message}”)


def relative_name(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def finding(
    level: str,
    path: Path | None,
    message: str,
    detail: str | None = None,
) -> None:

    entry: dict[str, Any] = {
        “level”: level,
        “file”: relative_name(path) if path else “PROJECT”,
        “message”: message,
    }

    if detail:
        entry[“detail”] = detail[:4000]

    REPORT[“findings”].append(entry)

    if level == “ERROR”:
        REPORT[“errors”] += 1

    elif level == “WARNING”:
        REPORT[“warnings”] += 1

    elif level == “FIXED”:
        REPORT[“repairs_applied”] += 1

    log(
        level,
        f”{entry[‘file’]}: {message}”,
    )


# ============================================================
# PATH SAFETY
# ============================================================

def is_inside_root(path: Path) -> bool:
    try:
        path.resolve(strict=False).relative_to(ROOT)
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def is_excluded(path: Path) -> bool:

    try:
        relative = path.relative_to(ROOT)
    except ValueError:
        return True

    return any(
        part in DEFAULT_SKIP_DIRS
        for part in relative.parts
    )


def is_supported_text_file(path: Path) -> bool:

    if path.name in SPECIAL_TEXT_FILENAMES:
        return True

    return path.suffix.lower() in TEXT_EXTENSIONS


def safe_file(path: Path) -> bool:

    if path.is_symlink():
        return False

    if not is_inside_root(path):
        return False

    if is_excluded(path):
        return False

    try:
        info = path.stat()
    except OSError:
        return False

    if not stat.S_ISREG(info.st_mode):
        return False

    if info.st_size > MAX_FILE_SIZE:
        finding(
            “WARNING”,
            path,
            f”File exceeds size limit ({MAX_FILE_SIZE} bytes); skipped”,
        )
        return False

    return is_supported_text_file(path)


# ============================================================
# FILE DISCOVERY
# ============================================================

def discover_files() -> list[Path]:

    discovered: list[Path] = []

    for directory, dirs, filenames in os.walk(
        ROOT,
        topdown=True,
        followlinks=False,
    ):

        current = Path(directory)

        dirs[:] = [
            name
            for name in dirs
            if name not in DEFAULT_SKIP_DIRS
            and not (current / name).is_symlink()
        ]

        for filename in filenames:

            path = current / filename

            if path.is_symlink():
                REPORT[“files_skipped”] += 1
                continue

            if safe_file(path):
                discovered.append(path)

    discovered.sort(
        key=lambda item: item.relative_to(ROOT).as_posix().lower()
    )

    REPORT[“files_discovered”] = len(discovered)

    return discovered


# ============================================================
# FILE READING
# ============================================================

def read_text(path: Path) -> str | None:

    try:
        raw = path.read_bytes()
    except OSError as error:
        finding(
            “ERROR”,
            path,
            “Unable to read file”,
            str(error),
        )
        return None

    try:
        return raw.decode(“utf-8”)
    except UnicodeDecodeError as error:
        finding(
            “WARNING”,
            path,
            “File is not valid UTF-8; skipped”,
            str(error),
        )
        return None


# ============================================================
# BACKUP SYSTEM
# ============================================================

def backup_file(path: Path) -> Path:

    if not safe_file(path):
        raise ValueError(
            “Refusing to back up an unsafe or unsupported file”
        )

    destination = (
        BACKUP_ROOT
        / path.relative_to(ROOT)
    )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    if destination.exists() or destination.is_symlink():
        raise FileExistsError(
            f”Backup already exists: {destination}”
        )

    shutil.copy2(
        path,
        destination,
        follow_symlinks=False,
    )

    return destination


# ============================================================
# ATOMIC FILE WRITING
# ============================================================

def atomic_write(path: Path, content: str) -> None:

    if not safe_file(path):
        raise ValueError(
            “Refusing to modify an unsafe or unsupported file”
        )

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
        ) as temporary:

            temporary.write(content)
            temporary.flush()
            os.fsync(temporary.fileno())

            temporary_path = Path(temporary.name)

        os.chmod(
            temporary_path,
            original_mode,
        )

        if path.is_symlink():
            raise ValueError(
                “Target became a symlink during repair”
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
# REPAIR: UTF-8 BOM
# ============================================================

def remove_utf8_bom(content: str) -> tuple[str, list[str]]:

    if content.startswith(“\ufeff”):
        return (
            content[1:],
            [“Removed UTF-8 BOM”],
        )

    return content, []


# ============================================================
# REPAIR: NODE.JS SHEBANG
# ============================================================

def normalize_node_shebang(
    path: Path,
    content: str,
) -> tuple[str, list[str]]:

    if path.suffix.lower() not in JS_EXTENSIONS:
        return content, []

    lines = content.splitlines(keepends=True)

    positions = [
        index
        for index, line in enumerate(lines)
        if line.rstrip(“\r\n”).strip() == NODE_SHEBANG
    ]

    if not positions:
        return content, []

    first_position = positions[0]

    # Do not move a shebang from deep inside a file.
    # This reduces the chance of modifying an unrelated
    # comment or a string-like section.
    if first_position > 4:
        return content, []

    first_line = lines[first_position]

    # Preserve the first shebang and remove duplicate
    # occurrences only from the beginning region.
    remaining = [
        line
        for index, line in enumerate(lines)
        if index not in positions
    ]

    updated = first_line + “”.join(remaining)

    changes: list[str] = []

    if first_position != 0:
        changes.append(
            “Moved Node.js shebang to the first line”
        )

    if len(positions) > 1:
        changes.append(
            “Removed duplicate Node.js shebang lines”
        )

    return updated, changes


# ============================================================
# REPAIR PLANNER
# ============================================================

def plan_repairs(
    path: Path,
    content: str,
) -> tuple[str, list[str]]:

    updated = content
    changes: list[str] = []

    updated, bom_changes = remove_utf8_bom(updated)
    changes.extend(bom_changes)

    updated, shebang_changes = normalize_node_shebang(
        path,
        updated,
    )
    changes.extend(shebang_changes)

    return updated, changes


# ============================================================
# CONFLICT MARKER SCAN
# ============================================================

def scan_conflict_markers(
    path: Path,
    content: str,
) -> None:

    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):

        if line.startswith(CONFLICT_MARKERS):

            finding(
                “WARNING”,
                path,
                f”Possible Git conflict marker at line {line_number}”,
            )

            # One finding per file is sufficient.
            return


# ============================================================
# APPLY OR REPORT REPAIRS
# ============================================================

def repair_file(
    path: Path,
    apply: bool,
) -> bool:

    content = read_text(path)

    if content is None:
        return False

    scan_conflict_markers(
        path,
        content,
    )

    updated, changes = plan_repairs(
        path,
        content,
    )

    if not changes or updated == content:
        return False

    description = “; “.join(changes)

    if not apply:

        finding(
            “WARNING”,
            path,
            “Safe repair available: “ + description,
        )

        return False

    try:

        # Recheck immediately before modifying.
        if not safe_file(path):
            raise ValueError(
                “File failed the safety check before writing”
            )

        backup = backup_file(path)

        atomic_write(
            path,
            updated,
        )

        finding(
            “FIXED”,
            path,
            description,
            f”Backup: {relative_name(backup)}”,
        )

        return True

    except (OSError, ValueError, shutil.Error) as error:

        finding(
            “ERROR”,
            path,
            “Repair failed”,
            str(error),
        )

        return False


# ============================================================
# NODE.JS VALIDATION
# ============================================================

def validate_javascript(
    path: Path,
    node: str | None,
) -> None:

    if node is None:
        return

    try:

        result = subprocess.run(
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

        if result.returncode == 0:
            return

        message = (
            result.stderr.strip()
            or result.stdout.strip()
            or “Unknown JavaScript syntax error”
        )

        finding(
            “ERROR”,
            path,
            “JavaScript syntax validation failed”,
            message[:3000],
        )

    except subprocess.TimeoutExpired:

        finding(
            “ERROR”,
            path,
            “JavaScript syntax validation timed out”,
        )

    except OSError as error:

        finding(
            “ERROR”,
            path,
            “Unable to execute Node.js”,
            str(error),
        )


# ============================================================
# JSON VALIDATION
# ============================================================

def validate_json(path: Path) -> None:

    if path.suffix.lower() != “.json”:
        return

    try:

        with path.open(
            “r”,
            encoding=“utf-8”,
        ) as stream:

            json.load(stream)

    except (
        json.JSONDecodeError,
        UnicodeError,
        OSError,
    ) as error:

        finding(
            “ERROR”,
            path,
            “JSON validation failed”,
            str(error),
        )


# ============================================================
# PYTHON VALIDATION
# ============================================================

def validate_python(path: Path) -> None:

    if path.suffix.lower() != “.py”:
        return

    try:

        source = path.read_text(
            encoding=“utf-8”,
        )

        ast.parse(
            source,
            filename=str(path),
        )

    except (
        SyntaxError,
        UnicodeError,
        OSError,
    ) as error:

        finding(
            “ERROR”,
            path,
            “Python syntax validation failed”,
            str(error),
        )


# ============================================================
# YAML VALIDATION
# ============================================================

def validate_yaml(
    path: Path,
    yaml_module: Any | None,
) -> None:

    if path.suffix.lower() not in {“.yaml”, “.yml”}:
        return

    if yaml_module is None:
        return

    try:

        with path.open(
            “r”,
            encoding=“utf-8”,
        ) as stream:

            list(
                yaml_module.safe_load_all(stream)
            )

    except Exception as error:

        finding(
            “ERROR”,
            path,
            “YAML validation failed”,
            str(error),
        )


# ============================================================
# VALIDATION DISPATCH
# ============================================================

def validate_file(
    path: Path,
    node: str | None,
    yaml_module: Any | None,
) -> None:

    validate_json(path)

    validate_python(path)

    validate_yaml(
        path,
        yaml_module,
    )

    if path.suffix.lower() in JS_EXTENSIONS:
        validate_javascript(
            path,
            node,
        )


# ============================================================
# OPTIONAL TOOL DETECTION
# ============================================================

def detect_tools() -> tuple[str | None, Any | None]:

    node = shutil.which(“node”)

    REPORT[“tools”][“node”] = (
        node if node else “unavailable”
    )

    yaml_module = None

    try:
        import yaml as yaml_module_import
        yaml_module = yaml_module_import

        REPORT[“tools”][“pyyaml”] = getattr(
            yaml_module,
            “__version__”,
            “available”,
        )

    except ImportError:

        REPORT[“tools”][“pyyaml”] = “unavailable”

        finding(
            “WARNING”,
            None,
            “PyYAML is not installed; YAML validation skipped”,
        )

    REPORT[“tools”][“python”] = sys.version.split()[0]

    if node is None:

        finding(
            “WARNING”,
            None,
            “Node.js is unavailable; JavaScript syntax validation skipped”,
        )

    else:

        try:

            result = subprocess.run(
                [node, “—version”],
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

    return node, yaml_module


# ============================================================
# PROJECT INSPECTION
# ============================================================

def inspect_project(
    apply: bool,
    node: str | None,
    yaml_module: Any | None,
) -> None:

    log(
        “INFO”,
        “Discovering supported project files”,
    )

    files = discover_files()

    REPORT[“files_scanned”] = len(files)

    log(
        “INFO”,
        f”Files discovered: {len(files)}”,
    )

    for index, path in enumerate(files, start=1):

        log(
            “SCAN”,
            f”[{index}/{len(files)}] {relative_name(path)}”,
        )

        repair_file(
            path,
            apply,
        )

    log(
        “INFO”,
        “Starting validation against current file contents”,
    )

    for path in files:

        if not safe_file(path):
            continue

        validate_file(
            path,
            node,
            yaml_module,
        )


# ============================================================
# REPORT GENERATION
# ============================================================

def save_reports() -> None:

    REPORT[“completed_at”] = (
        datetime.now(timezone.utc).isoformat()
    )

    REPORT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    json_path = REPORT_DIR / “repair-report.json”

    markdown_path = REPORT_DIR / “repair-report.md”

    json_path.write_text(
        json.dumps(
            REPORT,
            indent=2,
            ensure_ascii=False,
        ) + “\n”,
        encoding=“utf-8”,
    )

    lines = [
        “# MedOrbits Global — Repair Report”,
        “”,
        f”- Version: `{VERSION}`”,
        f”- Mode: `{REPORT[‘mode’]}`”,
        f”- Started: `{REPORT[‘started_at’]}`”,
        f”- Completed: `{REPORT[‘completed_at’]}`”,
        f”- Files discovered: `{REPORT[‘files_discovered’]}`”,
        f”- Files scanned: `{REPORT[‘files_scanned’]}`”,
        f”- Files skipped: `{REPORT[‘files_skipped’]}`”,
        f”- Repairs applied: `{REPORT[‘repairs_applied’]}`”,
        f”- Warnings: `{REPORT[‘warnings’]}`”,
        f”- Errors: `{REPORT[‘errors’]}`”,
        “”,
        “## Tool Availability”,
        “”,
    ]

    for name, value in REPORT[“tools”].items():
        lines.append(
            f”- **{name}:** `{value}`”
        )

    lines.extend([
        “”,
        “## Findings”,
        “”,
    ])

    if not REPORT[“findings”]:
        lines.append(“No issues detected.”)

    for item in REPORT[“findings”]:

        lines.append(
            f”- **{item[‘level’]}** “
            f”`{item[‘file’]}` — {item[‘message’]}”
        )

        if item.get(“detail”):
            lines.append(
                f”  - Detail: {item[‘detail’].replace(chr(10), ‘ ‘)}”
            )

    lines.extend([
        “”,
        “## Interpretation”,
        “”,
        “This report covers only the files and checks listed above.”,
        “A successful result does not certify application functionality,”,
        “security, deployment readiness, or regulatory compliance.”,
        “”,
    ])

    markdown_path.write_text(
        “\n”.join(lines),
        encoding=“utf-8”,
    )

    log(
        “INFO”,
        f”JSON report: {relative_name(json_path)}”,
    )

    log(
        “INFO”,
        f”Markdown report: {relative_name(markdown_path)}”,
    )


# ============================================================
# COMMAND LINE
# ============================================================

def parse_arguments() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits Global safe repository inspection “
            “and repair utility”
        ),
    )

    mode = parser.add_mutually_exclusive_group()

    mode.add_argument(
        “—check”,
        action=“store_true”,
        help=“Run inspection and validation without modifications”,
    )

    mode.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Apply supported repairs after creating backups”,
    )

    parser.add_argument(
        “—root”,
        default=str(ROOT),
        help=“Repository root directory”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=MAX_FILE_SIZE,
        help=“Maximum supported text file size in bytes”,
    )

    parser.add_argument(
        “—no-reports”,
        action=“store_true”,
        help=“Do not write JSON or Markdown reports”,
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

    try:

        requested_root = Path(args.root).expanduser().resolve(
            strict=True
        )

        if not requested_root.is_dir():
            log(“ERROR”, “Repository root is not a directory”)
            return 2

        ROOT = requested_root

        BACKUP_ROOT = ROOT / BACKUP_DIR_NAME / TIMESTAMP

        REPORT_DIR = ROOT / REPORT_DIR_NAME

        if args.max_file_size <= 0:
            log(“ERROR”, “Maximum file size must be positive”)
            return 2

        MAX_FILE_SIZE = args.max_file_size

        apply = bool(args.apply)

        REPORT[“root”] = str(ROOT)

        REPORT[“mode”] = (
            “APPLY REPAIRS”
            if apply
            else “DRY RUN”
        )

        REPORT[“backup_directory”] = (
            relative_name(BACKUP_ROOT)
            if apply
            else None
        )

        print()
        print(“=“ * 64)
        print(“          MEDORBITS GLOBAL AUTO REPAIR SYSTEM”)
        print(“=“ * 64)
        print(f”Version : {VERSION}”)
        print(f”Root    : {ROOT}”)
        print(f”Mode    : {REPORT[‘mode’]}”)
        print(f”Limit   : {MAX_FILE_SIZE:,} bytes per file”)
        print(“=“ * 64)
        print()

        node, yaml_module = detect_tools()

        inspect_project(
            apply,
            node,
            yaml_module,
        )

        if not args.no_reports:
            save_reports()

        print()
        print(“=“ * 64)
        print(“                    REPAIR SUMMARY”)
        print(“=“ * 64)
        print(f”Discovered : {REPORT[‘files_discovered’]}”)
        print(f”Scanned    : {REPORT[‘files_scanned’]}”)
        print(f”Skipped    : {REPORT[‘files_skipped’]}”)
        print(f”Repaired   : {REPORT[‘repairs_applied’]}”)
        print(f”Warnings   : {REPORT[‘warnings’]}”)
        print(f”Errors     : {REPORT[‘errors’]}”)
        print(“=“ * 64)

        if apply and REPORT[“repairs_applied”]:
            print(
                f”Backups    : {relative_name(BACKUP_ROOT)}”
            )

        if args.no_reports:
            print(“Reports    : Disabled”)
        else:
            print(
                f”Reports    : {relative_name(REPORT_DIR)}”
            )

        if REPORT[“errors”]:
            log(
                “WARNING”,
                “Validation errors remain. Manual correction is required.”,
            )
            return 1

        if REPORT[“warnings”]:
            log(
                “WARNING”,
                “Warnings remain. Review the generated report.”,
            )
            return 0

        log(
            “SUCCESS”,
            “All performed validations passed.”,
        )

        return 0

    except KeyboardInterrupt:

        log(
            “WARNING”,
            “Operation interrupted by user.”,
        )

        if not args.no_reports:
            try:
                save_reports()
            except OSError as error:
                log(
                    “ERROR”,
                    f”Unable to save interruption report: {error}”,
                )

        return 130

    except Exception as error:

        log(
            “ERROR”,
            f”Unexpected failure: {error}”,
        )

        if not args.no_reports:
            try:
                save_reports()
            except OSError as report_error:
                log(
                    “ERROR”,
                    f”Unable to save failure report: {report_error}”,
                )

        return 1


if __name__ == “__main__”:
    sys.exit(main())
