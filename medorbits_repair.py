
#!/usr/bin/env python3
"""
MEDORBITS GLOBAL -- ROOT AUTO REPAIR SYSTEM
Version: 1.0.0

Features:
- Scans the complete project.
- Removes UTF-8 BOM from text files.
- Repairs misplaced JavaScript shebangs.
- Validates JavaScript using Node.js.
- Validates Python syntax.
- Validates JSON files.
- Detects Git merge conflict markers.
- Creates backups before modifying files.
- Generates JSON and Markdown reports.
- Never deletes project files or dependencies.

Usage:
    python medorbits_repair.py
    python medorbits_repair.py --apply
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import shutil
import subprocess
import sys

from datetime import datetime, timezone
from pathlib import Path


# ============================================================
# CONFIGURATION
# ============================================================

ROOT = Path(__file__).resolve().parent

VERSION = "1.0.0"

BACKUP_DIR = ROOT / ".medorbits-repair-backups"

REPORT_DIR = ROOT / "repair-reports"

SKIP_DIRS = {
    ".git",
    "node_modules",
    ".next",
    ".nuxt",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    "coverage",
    ".cache",
    ".medorbits-repair-backups",
    "repair-reports",
}

TEXT_EXTENSIONS = {
    ".js", ".mjs", ".cjs",
    ".json", ".jsonc",
    ".py",
    ".html", ".htm",
    ".css", ".scss", ".sass",
    ".yaml", ".yml",
    ".md", ".txt",
    ".xml", ".svg",
    ".sh", ".bash",
    ".ts", ".tsx",
    ".jsx", ".vue",
    ".env.example",
    ".toml",
    ".ini",
    ".gitignore",
}

JS_EXTENSIONS = {".js", ".mjs", ".cjs"}

TIMESTAMP = datetime.now().strftime("%Y%m%d_%H%M%S")

REPORT = {
    "project": "MedOrbits Global",
    "version": VERSION,
    "root": str(ROOT),
    "started_at": datetime.now(timezone.utc).isoformat(),
    "mode": "DRY RUN",
    "scanned": 0,
    "fixed": 0,
    "warnings": 0,
    "errors": 0,
    "findings": [],
}


# ============================================================
# LOGGING
# ============================================================

def log(level: str, message: str) -> None:
    print(f"[{level}] {message}")


def finding(level: str, file: Path, message: str) -> None:

    REPORT["findings"].append({
        "level": level,
        "file": str(file.relative_to(ROOT)),
        "message": message,
    })

    if level == "ERROR":
        REPORT["errors"] += 1

    elif level == "WARNING":
        REPORT["warnings"] += 1

    elif level == "FIXED":
        REPORT["fixed"] += 1

    log(level, f"{file.relative_to(ROOT)}: {message}")


# ============================================================
# FILE DISCOVERY
# ============================================================

def should_skip(path: Path) -> bool:

    try:
        relative = path.relative_to(ROOT)
    except ValueError:
        return True

    return any(
        part in SKIP_DIRS
        for part in relative.parts
    )


def discover_files():

    for directory, dirs, files in os.walk(ROOT):

        dirs[:] = [
            d for d in dirs
            if d not in SKIP_DIRS
        ]

        current = Path(directory)

        for filename in files:

            path = current / filename

            if path.is_symlink():
                continue

            if path.suffix.lower() in TEXT_EXTENSIONS:
                yield path


# ============================================================
# BACKUP SYSTEM
# ============================================================

def backup_file(path: Path) -> Path:

    relative = path.relative_to(ROOT)

    destination = (
        BACKUP_DIR
        / TIMESTAMP
        / relative
    )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    shutil.copy2(path, destination)

    return destination


# ============================================================
# SAFE FILE REPAIR
# ============================================================

def repair_file(path: Path, apply: bool) -> bool:

    try:
        raw = path.read_bytes()

    except OSError as error:

        finding("ERROR", path, str(error))
        return False

    try:
        content = raw.decode("utf-8")

    except UnicodeDecodeError:
        return False

    original = content
    changes = []

    # --------------------------------------
    # FIX 1: UTF-8 BOM
    # --------------------------------------

    if content.startswith("\ufeff"):

        content = content.lstrip("\ufeff")

        changes.append("Removed UTF-8 BOM")

    # --------------------------------------
    # FIX 2: JavaScript shebang
    # --------------------------------------

    if path.suffix.lower() in JS_EXTENSIONS:

        lines = content.splitlines(keepends=True)

        shebang_positions = [
            i for i, line in enumerate(lines)
            if line.strip() == "#!/usr/bin/env node"
        ]

        if shebang_positions:

            first_shebang = shebang_positions[0]

            if first_shebang <= 4:

                shebang = lines[first_shebang]

                remaining = [
                    line for i, line in enumerate(lines)
                    if i not in shebang_positions
                ]

                if shebang_positions != [0]:

                    content = shebang + "".join(remaining)

                    changes.append(
                        "Moved Node.js shebang to first line"
                    )

                elif len(shebang_positions) > 1:

                    content = shebang + "".join(remaining)

                    changes.append(
                        "Removed duplicate Node.js shebang"
                    )

    # --------------------------------------
    # FIX 3: Git merge conflict markers
    # --------------------------------------

    for line_number, line in enumerate(
        content.splitlines(),
        start=1
    ):

        if (
            line.startswith("<<<<<<< ")
            or line.startswith("=======")
            or line.startswith(">>>>>>> ")
        ):

            finding(
                "WARNING",
                path,
                f"Possible Git conflict marker at line {line_number}"
            )

            break

    # --------------------------------------
    # APPLY OR REPORT
    # --------------------------------------

    if content == original:
        return False

    if not apply:

        finding(
            "WARNING",
            path,
            "Safe repair available: " + "; ".join(changes)
        )

        return False

    try:

        backup_file(path)

        path.write_text(
            content,
            encoding="utf-8",
            newline=""
        )

        finding(
            "FIXED",
            path,
            "; ".join(changes)
        )

        return True

    except OSError as error:

        finding(
            "ERROR",
            path,
            f"Repair failed: {error}"
        )

        return False


# ============================================================
# JAVASCRIPT VALIDATION
# ============================================================

def validate_javascript(path: Path):

    node = shutil.which("node")

    if not node:

        finding(
            "WARNING",
            path,
            "Node.js unavailable; JavaScript syntax not checked"
        )

        return

    try:

        result = subprocess.run(
            [node, "--check", str(path)],
            capture_output=True,
            text=True,
            timeout=20,
            cwd=ROOT,
            check=False
        )

        if result.returncode == 0:
            return

        message = (
            result.stderr.strip()
            or result.stdout.strip()
            or "Unknown JavaScript syntax error"
        )

        finding(
            "ERROR",
            path,
            message[:1500]
        )

    except subprocess.TimeoutExpired:

        finding(
            "ERROR",
            path,
            "JavaScript validation timed out"
        )


# ============================================================
# JSON VALIDATION
# ============================================================

def validate_json(path: Path):

    if path.suffix.lower() != ".json":
        return

    try:

        with path.open(
            "r",
            encoding="utf-8"
        ) as file:

            json.load(file)

    except (json.JSONDecodeError, UnicodeError, OSError) as error:

        finding(
            "ERROR",
            path,
            f"JSON validation failed: {error}"
        )


# ============================================================
# PYTHON VALIDATION
# ============================================================

def validate_python(path: Path):

    if path.suffix.lower() != ".py":
        return

    try:

        source = path.read_text(encoding="utf-8")

        ast.parse(
            source,
            filename=str(path)
        )

    except (SyntaxError, UnicodeError, OSError) as error:

        finding(
            "ERROR",
            path,
            f"Python validation failed: {error}"
        )


# ============================================================
# PROJECT VALIDATION
# ============================================================

def validate_project():

    log("INFO", "Starting project inspection")

    files = list(discover_files())

    REPORT["scanned"] = len(files)

    log("INFO", f"Files discovered: {len(files)}")

    for path in files:

        if should_skip(path):
            continue

        validate_json(path)

        validate_python(path)

        if path.suffix.lower() in JS_EXTENSIONS:
            validate_javascript(path)


# ============================================================
# REPORT GENERATION
# ============================================================

def save_reports():

    REPORT_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    REPORT["completed_at"] = (
        datetime.now(timezone.utc).isoformat()
    )

    json_path = REPORT_DIR / "repair-report.json"

    markdown_path = REPORT_DIR / "repair-report.md"

    json_path.write_text(
        json.dumps(
            REPORT,
            indent=2,
            ensure_ascii=False
        ),
        encoding="utf-8"
    )

    lines = [
        "# MedOrbits Global -- Repair Report",
        "",
        f"Version: {VERSION}",
        f"Mode: {REPORT['mode']}",
        f"Files scanned: {REPORT['scanned']}",
        f"Repairs applied: {REPORT['fixed']}",
        f"Warnings: {REPORT['warnings']}",
        f"Errors: {REPORT['errors']}",
        "",
        "## Findings",
        "",
    ]

    if not REPORT["findings"]:

        lines.append("No issues detected.")

    for item in REPORT["findings"]:

        lines.append(
            f"- **{item['level']}** "
            f"`{item['file']}` -- {item['message']}"
        )

    markdown_path.write_text(
        "\n".join(lines) + "\n",
        encoding="utf-8"
    )

    log("INFO", f"JSON report: {json_path.relative_to(ROOT)}")

    log("INFO", f"Markdown report: {markdown_path.relative_to(ROOT)}")


# ============================================================
# MAIN
# ============================================================

def main():

    parser = argparse.ArgumentParser(
        description="MedOrbits Global Root Auto Repair System"
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply safe repairs with automatic backups"
    )

    args = parser.parse_args()

    REPORT["mode"] = (
        "APPLY REPAIRS"
        if args.apply
        else "DRY RUN"
    )

    print("\n" + "=" * 60)
    print("       MEDORBITS GLOBAL AUTO REPAIR SYSTEM")
    print("=" * 60)

    print(f"Project: {ROOT}")
    print(f"Version: {VERSION}")
    print(f"Mode: {REPORT['mode']}")
    print("=" * 60 + "\n")

    try:

        for path in discover_files():

            repair_file(
                path,
                apply=args.apply
            )

        validate_project()

        save_reports()

    except KeyboardInterrupt:

        log("WARNING", "Repair interrupted by user")

        save_reports()

        return 130

    except Exception as error:

        log("ERROR", f"Unexpected failure: {error}")

        save_reports()

        return 1

    print("\n" + "=" * 60)
    print("             REPAIR SUMMARY")
    print("=" * 60)

    print(f"Files scanned : {REPORT['scanned']}")
    print(f"Repairs       : {REPORT['fixed']}")
    print(f"Warnings      : {REPORT['warnings']}")
    print(f"Errors        : {REPORT['errors']}")

    print("=" * 60)

    if REPORT["errors"]:

        log(
            "WARNING",
            "Some errors need manual correction."
        )

        return 1

    log("SUCCESS", "All performed validations passed.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
