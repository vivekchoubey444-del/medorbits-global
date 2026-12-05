
#!/usr/bin/env python3
"""
MEDORBITS PULL REQUEST AUTO CORRECTOR
Version: 1.0.0

Checks existing and changed repository files.
Supports safe formatting, syntax checks, security scans,
GitHub PR validation, backups, and repair reports.

Requirements:
  Python 3.10+
  Git
  Node.js (optional)
  Java/Maven (optional)
  PyYAML (optional but recommended)

Usage:
  python PULL_REQUEST_AUTO_CORRECTOR.py --check
  python PULL_REQUEST_AUTO_CORRECTOR.py --fix
  python PULL_REQUEST_AUTO_CORRECTOR.py --full
"""

from pathlib import Path
from datetime import datetime
import argparse
import ast
import json
import os
import re
import shutil
import subprocess
import sys
import hashlib
import xml.etree.ElementTree as ET

VERSION = "1.0.0"

EXCLUDED = {
    ".git", "node_modules", ".venv", "venv",
    "__pycache__", "dist", "build", "coverage",
    "ROOT_BACKUPS"
}

TEXT_EXTENSIONS = {
    ".py", ".js", ".mjs", ".cjs", ".ts", ".tsx",
    ".jsx", ".html", ".css", ".scss", ".json",
    ".yaml", ".yml", ".md", ".txt", ".xml",
    ".java", ".sql", ".sh", ".toml"
}

def run(command, cwd, timeout=120):
    try:
        result = subprocess.run(
            command,
            cwd=cwd,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False
        )
        return {
            "returncode": result.returncode,
            "stdout": result.stdout[-12000:],
            "stderr": result.stderr[-12000:]
        }
    except (OSError, subprocess.TimeoutExpired) as exc:
        return {
            "returncode": 127,
            "stdout": "",
            "stderr": str(exc)
        }


def inside_excluded(path):
    return any(part in EXCLUDED for part in path.parts)


def git(root, *args):
    return run(["git", *args], root)


def discover_files(root):
    result = []

    for path in root.rglob("*"):
        if not path.is_file() or inside_excluded(path):
            continue

        if path.suffix.lower() in TEXT_EXTENSIONS:
            result.append(path)

    return result


def changed_files(root, base):
    result = git(root, "diff", "--name-only", "--diff-filter=ACMR", base, "HEAD")

    if result["returncode"] != 0:
        return []

    return [
        root / name.strip()
        for name in result["stdout"].splitlines()
        if name.strip() and (root / name.strip()).is_file()
    ]


def backup(root, path, backup_root):
    destination = backup_root / path.relative_to(root)
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(path, destination)


def validate_json(path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if path.name.endswith(".schema.json"):
            if not isinstance(data, dict) or data.get("type") not in {
                "object", "array", "string", "number", "integer",
                "boolean", "null"
            }:
                raise ValueError("Invalid JSON Schema root type")
        return None
    except Exception as exc:
        return str(exc)


def validate_python(path):
    try:
        ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        return None
    except Exception as exc:
        return str(exc)


def validate_xml(path):
    try:
        ET.parse(path)
        return None
    except Exception as exc:
        return str(exc)


def validate_yaml(path):
    try:
        import yaml
        with path.open(encoding="utf-8") as stream:
            list(yaml.safe_load_all(stream))
        return None
    except ImportError:
        return "PyYAML not installed; YAML validation skipped"
    except Exception as exc:
        return str(exc)


def scan_conflicts(path, content):
    markers = [
        "<<<<<<< ",
        "=======",
        ">>>>>>> "
    ]

    findings = []

    for number, line in enumerate(content.splitlines(), 1):
        if any(line.startswith(marker) for marker in markers):
            findings.append({
                "line": number,
                "issue": "Possible merge conflict marker"
            })

    return findings


def scan_secrets(path, content):
    patterns = {
        "Private key": r"----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY----",
        "AWS access key": r"\bAKIA[0-9A-Z]{16}\b",
        "Generic API key": r"(?i)\b(?:api_key|apikey|secret_key)\s*[:=]\s*['\"][A-Za-z0-9_\-]{20,}['\"]",
        "Password assignment": r"(?i)\b(?:password|passwd)\s*[:=]\s*['\"][^'\"]{8,}['\"]"
    }

    findings = []

    for label, pattern in patterns.items():
        if re.search(pattern, content):
            findings.append({
                "issue": "Possible secret: " + label,
                "severity": "high"
            })

    return findings


def inspect_file(path):
    findings = []
    extension = path.suffix.lower()

    try:
        content = path.read_text(encoding="utf-8")
    except (UnicodeError, OSError):
        return [{"issue": "Unable to read as UTF-8"}]

    if extension == ".json":
        error = validate_json(path)
        if error:
            findings.append({"issue": "Invalid JSON", "detail": error})

    elif extension == ".py":
        error = validate_python(path)
        if error:
            findings.append({"issue": "Python syntax error", "detail": error})

    elif extension in {".yaml", ".yml"}:
        error = validate_yaml(path)
        if error and "skipped" not in error:
            findings.append({"issue": "Invalid YAML", "detail": error})

    elif extension == ".xml":
        error = validate_xml(path)
        if error:
            findings.append({"issue": "Invalid XML", "detail": error})

    findings.extend(scan_conflicts(path, content))
    findings.extend(scan_secrets(path, content))

    return findings


def validate_javascript(root, files):
    js_files = [
        path for path in files
        if path.suffix.lower() in {".js", ".mjs", ".cjs"}
    ]

    results = []

    if not shutil.which("node"):
        return [{
            "issue": "Node.js unavailable; JS validation skipped"
        }]

    for path in js_files:
        result = run(
            ["node", "--check", str(path)],
            root,
            timeout=30
        )

        if result["returncode"] != 0:
            results.append({
                "file": str(path.relative_to(root)),
                "issue": "JavaScript syntax error",
                "detail": result["stderr"]
            })

    return results


def validate_package(root):
    package = root / "package.json"

    if not package.exists():
        return []

    findings = []

    try:
        data = json.loads(package.read_text(encoding="utf-8"))

        if not isinstance(data.get("scripts", {}), dict):
            findings.append({"issue": "package scripts must be an object"})

        lock = root / "package-lock.json"

        if lock.exists():
            lock_data = json.loads(lock.read_text(encoding="utf-8"))

            if lock_data.get("name") and data.get("name"):
                if lock_data["name"] != data["name"]:
                    findings.append({
                        "issue": "package.json and lockfile names differ"
                    })

    except Exception as exc:
        findings.append({
            "issue": "Package configuration error",
            "detail": str(exc)
        })

    return findings


def validate_java(root):
    if not shutil.which("mvn"):
        return [{"issue": "Maven unavailable; Java validation skipped"}]

    if not (root / "java/pom.xml").exists():
        return []

    result = run(
        ["mvn", "-B", "-f", "java/pom.xml", "test"],
        root,
        timeout=300
    )

    if result["returncode"] != 0:
        return [{
            "issue": "Java/Maven build failed",
            "detail": result["stderr"] + result["stdout"]
        }]

    return []


def validate_html_basic(path):
    content = path.read_text(encoding="utf-8")
    findings = []

    if "<!doctype html>" not in content.lower():
        findings.append({"issue": "Missing HTML doctype"})

    if "<html" not in content.lower():
        findings.append({"issue": "Missing HTML root element"})

    if "<title>" not in content.lower():
        findings.append({"issue": "Missing page title"})

    return findings


def format_files(root, files, fix, backup_root):
    results = []

    for path in files:
        extension = path.suffix.lower()

        if extension not in {
            ".py", ".js", ".mjs", ".cjs", ".json",
            ".css", ".html", ".md", ".yml", ".yaml",
            ".xml", ".sql", ".java"
        }:
            continue

        try:
            original = path.read_text(encoding="utf-8")
            updated = original.replace("\r\n", "\n").replace("\r", "\n")

            if not updated.endswith("\n"):
                updated += "\n"

            if extension == ".json":
                parsed = json.loads(updated)
                updated = json.dumps(
                    parsed, indent=2, ensure_ascii=False
                ) + "\n"

            if updated != original:
                results.append({
                    "file": str(path.relative_to(root)),
                    "change": "Normalized line endings or formatting"
                })

                if fix:
                    backup(root, path, backup_root)
                    path.write_text(updated, encoding="utf-8")

        except Exception as exc:
            results.append({
                "file": str(path.relative_to(root)),
                "error": str(exc)
            })

    return results


def main():
    parser = argparse.ArgumentParser()

    parser.add_argument("--root", default=".")
    parser.add_argument("--base", default="origin/main")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--fix", action="store_true")
    parser.add_argument("--full", action="store_true")
    parser.add_argument("--all-files", action="store_true")
    parser.add_argument("--dry-run", action="store_true")

    args = parser.parse_args()

    root = Path(args.root).resolve()

    if not (root / ".git").exists():
        print("ERROR: Run inside a Git repository.")
        return 2

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_root = root / "ROOT_BACKUPS" / f"pr-fix-{timestamp}"

    all_files = discover_files(root)

    if args.all_files or args.full:
        selected = all_files
    else:
        selected = changed_files(root, args.base)

        if not selected:
            selected = all_files

    findings = []
    formatting = []

    print("\nMEDORBITS PULL REQUEST CORRECTOR")
    print("Version:", VERSION)
    print("Root:", root)
    print("Files:", len(selected))
    print("-" * 55)

    for path in selected:
        for issue in inspect_file(path):
            findings.append({
                "file": str(path.relative_to(root)),
                **issue
            })

    findings.extend(validate_javascript(root, selected))

    if args.full or args.all_files:
        findings.extend(validate_package(root))
        findings.extend(validate_java(root))

    for path in selected:
        if path.suffix.lower() == ".html":
            for issue in validate_html_basic(path):
                findings.append({
                    "file": str(path.relative_to(root)),
                    **issue
                })

    if args.fix or args.full:
        if not args.dry_run:
            formatting = format_files(
                root, selected, True, backup_root
            )
        else:
            formatting = format_files(
                root, selected, False, backup_root
            )

    report = {
        "version": VERSION,
        "generated_at": datetime.now().isoformat(),
        "root": str(root),
        "files_scanned": len(selected),
        "findings": findings,
        "formatting_changes": formatting,
        "status": "REVIEW_REQUIRED" if findings else "CHECKS_PASSED"
    }

    if not args.dry_run:
        report_path = root / "PR_CORRECTION_REPORT.json"
        report_path.write_text(
            json.dumps(report, indent=2),
            encoding="utf-8"
        )

    print("\nFINDINGS:", len(findings))
    print("FORMATTING:", len(formatting))

    for finding in findings:
        print(
            "\n",
            finding.get("file", "PROJECT"),
            "=>",
            finding.get("issue"),
            finding.get("detail", "")
        )

    print("\nSTATUS:", report["status"])

    if args.fix or args.full:
        print("Backup:", backup_root)

    if findings:
        print("\nManual review is required for reported defects.")
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
