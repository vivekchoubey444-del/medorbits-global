
#!/usr/bin/env python3
“””
MedOrbits repository audit and conservative repair utility.

Safe usage:
    python repair_repository.py —dry-run
    python repair_repository.py —strict
    python repair_repository.py —root /path/to/repository

Explicit repair:
    python repair_repository.py —apply —confirm

Optional JSON formatting:
    python repair_repository.py —dry-run —normalize-json
    python repair_repository.py —apply —confirm —normalize-json

Safety:
- Dry-run is the default.
- Reads repair-config.json when present.
- Never executes project Python or shell scripts.
- Never invokes Node, npm, pip, Git, or other external commands.
- Never deletes project files.
- Never modifies protected files or symbolic-link targets.
- Creates and verifies a backup before each modification.
- Uses atomic file replacement.
- Stops on the first failed modification.
“””

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import re
import stat
import sys
import tempfile

from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any


CONFIG_NAME = “repair-config.json”
DEFAULT_BACKUP_DIR = “.repair-backups”
DEFAULT_REPORT_DIR = “storage/repair-reports”

AUDIT_EXTENSIONS = {
    “.html”, “.htm”, “.css”, “.scss”, “.less”,
    “.js”, “.mjs”, “.cjs”, “.jsx”, “.ts”, “.tsx”,
    “.py”, “.json”, “.yaml”, “.yml”, “.toml”,
    “.xml”, “.svg”, “.md”, “.txt”, “.sh”, “.sql”,
}

DEFAULT_REPAIR_EXTENSIONS = {
    “.html”, “.htm”, “.css”, “.scss”, “.less”,
    “.js”, “.mjs”, “.cjs”, “.jsx”, “.ts”, “.tsx”,
    “.py”, “.json”, “.yaml”, “.yml”, “.toml”,
    “.xml”, “.svg”, “.md”, “.txt”, “.sh”, “.sql”,
}

DEFAULT_SKIP_DIRS = {
    “.git”, “.github”, “.venv”, “venv”, “env”,
    “node_modules”, “vendor”, “dist”, “build”,
    “coverage”, “.next”, “.nuxt”, “.cache”,
    “__pycache__”, “.pytest_cache”, “.mypy_cache”,
    “.ruff_cache”, “.tox”, “bower_components”,
    “.repair-backups”, “.repository-repair-backups”,
    “.repository-repair”,
}

DEFAULT_PROTECTED_FILES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “.env.test”,
    “package-lock.json”,
    “npm-shrinkwrap.json”,
    “repair-config.json”,
    “project.manifest.json”,
    “LICENSE”,
    “NOTICE”,
}

WHITESPACE_EXTENSIONS = {
    “.html”, “.htm”, “.css”, “.scss”, “.less”,
    “.js”, “.mjs”, “.cjs”, “.jsx”, “.ts”, “.tsx”,
    “.py”, “.json”, “.yaml”, “.yml”, “.toml”,
    “.xml”, “.svg”, “.md”, “.txt”, “.sh”, “.sql”,
}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).strftime(“%Y%m%d-%H%M%S-%f”)


def relative_path(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def load_config(root: Path) -> dict[str, Any]:
    config_path = root / CONFIG_NAME

    if not config_path.exists():
        print(
            f”WARNING: {CONFIG_NAME} not found. “
            “Using conservative built-in defaults.”,
            file=sys.stderr,
        )
        return {}

    if config_path.is_symlink() or not config_path.is_file():
        raise ValueError(“Repair configuration must be a regular file.”)

    try:
        config = json.loads(config_path.read_text(encoding=“utf-8-sig”))
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise ValueError(f”Cannot read repair configuration: {exc}”) from exc

    if not isinstance(config, dict):
        raise ValueError(“Repair configuration must contain a JSON object.”)

    if config.get(“project”) != “MedOrbits”:
        raise ValueError(“Repair configuration project must be MedOrbits.”)

    return config


def policy_values(config: dict[str, Any]) -> dict[str, Any]:
    execution = config.get(“execution_policy”, {})
    backup = config.get(“backup”, {})
    logging = config.get(“logging”, {})

    if not isinstance(execution, dict):
        raise ValueError(“execution_policy must be a JSON object.”)

    if not isinstance(backup, dict):
        raise ValueError(“backup must be a JSON object.”)

    if not isinstance(logging, dict):
        raise ValueError(“logging must be a JSON object.”)

    return {
        “execution”: execution,
        “backup”: backup,
        “logging”: logging,
        “skip_dirs”: set(DEFAULT_SKIP_DIRS)
        | set(config.get(“excluded_directories”, [])),
        “protected_files”: set(DEFAULT_PROTECTED_FILES)
        | set(config.get(“protected_files”, [])),
        “repair_extensions”: set(
            config.get(“approved_file_extensions”, DEFAULT_REPAIR_EXTENSIONS)
        ),
    }


def is_inside(path: Path, root: Path) -> bool:
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def should_skip(
    path: Path,
    root: Path,
    skip_dirs: set[str],
    protected_files: set[str],
) -> bool:
    try:
        parts = path.relative_to(root).parts
    except ValueError:
        return True

    if any(part in skip_dirs for part in parts[:-1]):
        return True

    if path.name in protected_files:
        return True

    if path.name.startswith(“.env”) and path.name != “.env.example”:
        return True

    if path.is_symlink():
        return True

    return False


def discover_files(
    root: Path,
    skip_dirs: set[str],
    protected_files: set[str],
) -> list[Path]:
    discovered: list[Path] = []

    for path in root.rglob(“*”):
        try:
            if not path.is_file():
                continue

            if should_skip(path, root, skip_dirs, protected_files):
                continue

            if path.suffix.lower() not in AUDIT_EXTENSIONS:
                continue

            discovered.append(path)

        except OSError:
            continue

    return sorted(discovered)


def decode_source(data: bytes) -> tuple[str, bool]:
    has_bom = data.startswith(b”\xef\xbb\xbf”)

    try:
        text = data.decode(“utf-8-sig” if has_bom else “utf-8”)
    except UnicodeDecodeError as exc:
        raise ValueError(
            f”File is not valid UTF-8; refusing to modify it: {exc}”
        ) from exc

    return text, has_bom


def remove_trailing_whitespace(source: str) -> str:
    “””
    Remove horizontal trailing whitespace while preserving line endings.
    Preserve whether the original file ended with a newline.
    “””
    output: list[str] = []

    for line in source.splitlines(keepends=True):
        if line.endswith(“\r\n”):
            body, ending = line[:-2], “\r\n”
        elif line.endswith(“\n”):
            body, ending = line[:-1], “\n”
        elif line.endswith(“\r”):
            body, ending = line[:-1], “\r”
        else:
            body, ending = line, “”

        output.append(body.rstrip(“ \t”) + ending)

    return “”.join(output)


def audit_html(source: str) -> list[dict[str, str]]:
    findings: list[dict[str, str]] = []

    class Parser(HTMLParser):
        VOID = {
            “area”, “base”, “br”, “col”, “embed”, “hr”, “img”,
            “input”, “link”, “meta”, “param”, “source”, “track”, “wbr”,
        }

        def __init__(self) -> None:
            super().__init__(convert_charrefs=True)
            self.stack: list[tuple[str, int]] = []
            self.ids: dict[str, int] = {}
            self.errors: list[str] = []
            self.missing_alt: list[int] = []
            self.missing_href: list[int] = []

        def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
            tag = tag.lower()
            attributes = dict(attrs)
            line = self.getpos()[0]

            if tag not in self.VOID:
                self.stack.append((tag, line))

            if tag == “img” and “alt” not in attributes:
                self.missing_alt.append(line)

            if tag == “a” and not attributes.get(“href”):
                self.missing_href.append(line)

            element_id = attributes.get(“id”)
            if element_id:
                self.ids[element_id] = self.ids.get(element_id, 0) + 1

        def handle_startendtag(
            self,
            tag: str,
            attrs: list[tuple[str, str | None]],
        ) -> None:
            # Explicitly self-closing elements do not enter the stack.
            self.handle_starttag(tag, attrs)
            if tag.lower() not in self.VOID:
                self.handle_endtag(tag)

        def handle_endtag(self, tag: str) -> None:
            tag = tag.lower()

            if tag in self.VOID:
                return

            matching_index = next(
                (
                    index
                    for index in range(len(self.stack) - 1, -1, -1)
                    if self.stack[index][0] == tag
                ),
                None,
            )

            if matching_index is None:
                self.errors.append(
                    f”Unmatched closing tag </{tag}> at line {self.getpos()[0]}”
                )
                return

            del self.stack[matching_index:]

    parser = Parser()

    try:
        parser.feed(source)
        parser.close()
    except Exception as exc:
        findings.append({
            “severity”: “warning”,
            “message”: f”HTML parser warning: {exc}”,
        })

    for message in parser.errors:
        findings.append({“severity”: “warning”, “message”: message})

    for element_id, count in parser.ids.items():
        if count > 1:
            findings.append({
                “severity”: “warning”,
                “message”: f”Duplicate id={element_id!r} appears {count} times.”,
            })

    for line in parser.missing_alt:
        findings.append({
            “severity”: “warning”,
            “message”: f”Image has no alt attribute at line {line}.”,
        })

    for line in parser.missing_href:
        findings.append({
            “severity”: “warning”,
            “message”: f”Anchor has no href at line {line}.”,
        })

    if parser.stack:
        for tag, line in parser.stack:
            findings.append({
                “severity”: “warning”,
                “message”: f”Unclosed <{tag}> opened at line {line}.”,
            })

    if “<!doctype html” not in source.lower():
        findings.append({
            “severity”: “warning”,
            “message”: “Missing HTML5 doctype.”,
        })

    if not re.search(r”<title\b[^>]*>.*?</title>”, source, re.I | re.S):
        findings.append({
            “severity”: “warning”,
            “message”: “Missing or empty title element.”,
        })

    if not re.search(
        r’<meta\b[^>]*name\s*=\s*[“\’]viewport[“\’]’,
        source,
        re.I,
    ):
        findings.append({
            “severity”: “warning”,
            “message”: “Missing viewport meta tag.”,
        })

    if not re.search(r”<html\b[^>]*\blang\s*=“, source, re.I):
        findings.append({
            “severity”: “warning”,
            “message”: “Missing lang attribute on html element.”,
        })

    return findings


def audit_file(path: Path, source: str) -> list[dict[str, str]]:
    findings: list[dict[str, str]] = []
    ext = path.suffix.lower()

    def add(severity: str, message: str) -> None:
        findings.append({“severity”: severity, “message”: message})

    if ext == “.json”:
        try:
            json.loads(source)
        except json.JSONDecodeError as exc:
            add(
                “error”,
                f”Invalid JSON at line {exc.lineno}, column {exc.colno}: {exc.msg}”,
            )

    elif ext == “.py”:
        try:
            ast.parse(source, filename=str(path))
        except SyntaxError as exc:
            add(“error”, f”Python syntax error at line {exc.lineno}: {exc.msg}”)

    elif ext in {“.html”, “.htm”}:
        findings.extend(audit_html(source))

    elif ext in {“.css”, “.scss”, “.less”}:
        if source.count(“{“) != source.count(“}”):
            add(“warning”, “Possible CSS brace-count mismatch.”)

        if source.count(“/*”) > source.count(“*/“):
            add(“warning”, “Possible unterminated CSS comment.”)

    elif ext in {“.js”, “.mjs”, “.cjs”, “.jsx”, “.ts”, “.tsx”}:
        # This is a heuristic only, not a JavaScript/TypeScript parser.
        if source.count(“/*”) > source.count(“*/“):
            add(“warning”, “Possible unterminated block comment.”)

    return findings


def create_backup(
    path: Path,
    root: Path,
    backup_root: Path,
) -> tuple[Path, str]:
    if path.is_symlink():
        raise RuntimeError(f”Refusing symbolic-link target: {path}”)

    original = path.read_bytes()
    original_hash = sha256(original)

    destination = backup_root / path.relative_to(root)
    destination.parent.mkdir(parents=True, exist_ok=True)

    # Exclusive creation prevents accidental backup overwrites.
    with destination.open(“xb”) as backup_file:
        backup_file.write(original)
        backup_file.flush()
        os.fsync(backup_file.fileno())

    shutil_mode = stat.S_IMODE(path.stat().st_mode)
    os.chmod(destination, shutil_mode)

    backup_hash = sha256(destination.read_bytes())

    if backup_hash != original_hash:
        destination.unlink(missing_ok=True)
        raise RuntimeError(f”Backup integrity verification failed: {destination}”)

    return destination, original_hash


def atomic_write(path: Path, content: bytes, original_mode: int) -> None:
    if path.is_symlink():
        raise RuntimeError(f”Refusing symbolic-link target: {path}”)

    temporary_path: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“wb”,
            dir=path.parent,
            prefix=f”.{path.name}.repair-“,
            suffix=“.tmp”,
            delete=False,
        ) as temporary:
            temporary_path = Path(temporary.name)
            temporary.write(content)
            temporary.flush()
            os.fsync(temporary.fileno())

        os.chmod(temporary_path, original_mode)
        os.replace(temporary_path, path)
        temporary_path = None

    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def write_report(
    root: Path,
    report_dir_relative: str,
    report: dict[str, Any],
) -> Path:
    report_dir = (root / report_dir_relative).resolve()

    if not is_inside(report_dir, root):
        raise RuntimeError(“Report directory resolves outside repository root.”)

    report_dir.mkdir(parents=True, exist_ok=True)

    if report_dir.is_symlink():
        raise RuntimeError(“Report directory must not be a symbolic link.”)

    report_path = report_dir / f”repair-{utc_timestamp()}.json”
    report_bytes = (
        json.dumps(report, indent=2, ensure_ascii=False) + “\n”
    ).encode(“utf-8”)

    with report_path.open(“xb”) as output:
        output.write(report_bytes)
        output.flush()
        os.fsync(output.fileno())

    return report_path


def main() -> int:
    parser = argparse.ArgumentParser(
        description=“Audit and conservatively repair a MedOrbits repository.”
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root. Defaults to the current directory.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Audit and preview changes without modifying project files.”,
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Authorize the proposed repairs. Requires —confirm.”,
    )

    parser.add_argument(
        “—confirm”,
        action=“store_true”,
        help=“Explicit confirmation required together with —apply.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return exit code 1 if warnings or errors remain.”,
    )

    parser.add_argument(
        “—normalize-json”,
        action=“store_true”,
        help=“Pretty-print valid, writable JSON files. Requires backups.”,
    )

    args = parser.parse_args()

    if args.apply and args.dry_run:
        parser.error(“—apply and —dry-run cannot be used together.”)

    if args.confirm and not args.apply:
        parser.error(“—confirm requires —apply.”)

    if args.apply and not args.confirm:
        parser.error(“Repairs require both —apply and —confirm.”)

    root = Path(args.root).expanduser().resolve()

    if not root.is_dir():
        print(f”ERROR: repository root does not exist: {root}”, file=sys.stderr)
        return 2

    try:
        config = load_config(root)
        policy = policy_values(config)
    except (ValueError, TypeError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2

    execution = policy[“execution”]
    backup_config = policy[“backup”]
    logging_config = policy[“logging”]

    if args.apply:
        if execution.get(“allow_file_deletion”, False):
            print(
                “WARNING: File deletion permission is ignored; “
                “this utility never deletes project files.”
            )

        if execution.get(“allow_file_overwrite_without_backup”, False):
            print(
                “WARNING: Backup bypass permission is ignored; “
                “backups are mandatory.”
            )

        if execution.get(“require_backup_before_repair”, True) is not True:
            print(
                “ERROR: Repair requires require_backup_before_repair=true.”,
                file=sys.stderr,
            )
            return 2

        if backup_config.get(“enabled”, True) is not True:
            print(“ERROR: Backups are disabled in repair configuration.”, file=sys.stderr)
            return 2

    skip_dirs = policy[“skip_dirs”]
    protected_files = policy[“protected_files”]
    repair_extensions = policy[“repair_extensions”]

    backup_directory = str(
        backup_config.get(“directory”, DEFAULT_BACKUP_DIR)
    )

    report_directory = str(
        logging_config.get(“directory”, DEFAULT_REPORT_DIR)
    )

    if Path(backup_directory).is_absolute() or “..” in Path(backup_directory).parts:
        print(“ERROR: Unsafe backup directory in configuration.”, file=sys.stderr)
        return 2

    if Path(report_directory).is_absolute() or “..” in Path(report_directory).parts:
        print(“ERROR: Unsafe report directory in configuration.”, file=sys.stderr)
        return 2

    files = discover_files(root, skip_dirs, protected_files)

    findings: list[dict[str, Any]] = []
    changes: list[dict[str, Any]] = []
    checked = 0
    repair_errors: list[str] = []

    backup_root = root / backup_directory

    if backup_root.is_symlink():
        print(“ERROR: Backup directory must not be a symbolic link.”, file=sys.stderr)
        return 2

    for path in files:
        ext = path.suffix.lower()

        try:
            original_bytes = path.read_bytes()
            source, has_bom = decode_source(original_bytes)
        except (OSError, ValueError) as exc:
            findings.append({
                “file”: relative_path(path, root),
                “severity”: “error”,
                “message”: str(exc),
            })
            continue

        checked += 1

        for item in audit_file(path, source):
            findings.append({
                “file”: relative_path(path, root),
                **item,
            })

        if not args.apply:
            if ext not in repair_extensions:
                continue

            if relative_path(path, root) in protected_files or path.name in protected_files:
                continue

            if args.normalize_json and ext == “.json”:
                try:
                    normalized = (
                        json.dumps(
                            json.loads(source),
                            indent=2,
                            ensure_ascii=False,
                        ) + “\n”
                    )

                    if has_bom:
                        normalized = “\ufeff” + normalized

                    if normalized != source:
                        changes.append({
                            “file”: relative_path(path, root),
                            “reason”: “Would normalize valid JSON formatting”,
                            “status”: “would_change”,
                        })
                except json.JSONDecodeError:
                    pass

            if ext in WHITESPACE_EXTENSIONS:
                cleaned = remove_trailing_whitespace(source)

                if cleaned != source:
                    changes.append({
                        “file”: relative_path(path, root),
                        “reason”: “Would remove trailing horizontal whitespace”,
                        “status”: “would_change”,
                    })

            continue

        if ext not in repair_extensions:
            continue

        if path.name in protected_files:
            continue

        if path.is_symlink():
            continue

        updated = source
        reasons: list[str] = []

        if args.normalize_json and ext == “.json”:
            try:
                updated = (
                    json.dumps(
                        json.loads(updated),
                        indent=2,
                        ensure_ascii=False,
                    ) + “\n”
                )
                reasons.append(“Normalized valid JSON formatting”)
            except json.JSONDecodeError:
                pass

        if ext in WHITESPACE_EXTENSIONS:
            cleaned = remove_trailing_whitespace(updated)

            if cleaned != updated:
                updated = cleaned
                reasons.append(“Removed trailing horizontal whitespace”)

        if updated == source:
            continue

        if execution.get(“allow_file_overwrite_without_backup”, False):
            # Never honor a configuration setting that bypasses backups.
            pass

        try:
            current_bytes = path.read_bytes()

            # Prevent overwriting a file changed after it was inspected.
            if sha256(current_bytes) != sha256(original_bytes):
                raise RuntimeError(“File changed during repair; refusing overwrite.”)

            if has_bom and not updated.startswith(“\ufeff”):
                updated = “\ufeff” + updated

            new_bytes = updated.encode(“utf-8”)

            backup_path, original_hash = create_backup(
                path,
                root,
                backup_root,
            )

            if sha256(backup_path.read_bytes()) != original_hash:
                raise RuntimeError(“Backup verification failed.”)

            original_mode = stat.S_IMODE(path.stat().st_mode)

            atomic_write(path, new_bytes, original_mode)

            if sha256(path.read_bytes()) != sha256(new_bytes):
                # Restore the original from the verified backup.
                backup_bytes = backup_path.read_bytes()
                atomic_write(path, backup_bytes, original_mode)
                raise RuntimeError(“Post-write verification failed; original restored.”)

            changes.append({
                “file”: relative_path(path, root),
                “reason”: “; “.join(reasons),
                “status”: “changed”,
                “backup”: relative_path(backup_path, root),
                “before_sha256”: original_hash,
                “after_sha256”: sha256(new_bytes),
            })

        except Exception as exc:
            repair_errors.append(
                f”{relative_path(path, root)}: {exc}”
            )
            break

    error_count = sum(
        item[“severity”] == “error”
        for item in findings
    )

    warning_count = sum(
        item[“severity”] == “warning”
        for item in findings
    )

    report = {
        “project”: “MedOrbits”,
        “tool”: “repair_repository.py”,
        “timestamp_utc”: datetime.now(timezone.utc).isoformat(),
        “root”: str(root),
        “mode”: “apply” if args.apply else “dry-run”,
        “files_discovered”: len(files),
        “text_files_checked”: checked,
        “finding_count”: len(findings),
        “errors”: error_count,
        “warnings”: warning_count,
        “changes”: changes,
        “repair_errors”: repair_errors,
        “tooling”: {
            “external_commands_executed”: False,
            “python_project_scripts_executed”: False,
            “node_syntax_checks”: “not_run”,
            “database_access”: False,
            “network_access”: False,
            “deployment”: False,
        },
        “safety”: {
            “dry_run_default”: True,
            “explicit_confirmation_required”: True,
            “backup_required”: True,
            “backup_integrity_verified”: True,
            “atomic_file_replacement”: True,
            “file_deletion_performed”: False,
            “dependencies_installed”: False,
            “database_mutations_performed”: False,
            “external_commands_executed”: False,
        },
    }

    report_path: Path | None = None

    if logging_config.get(“enabled”, True):
        try:
            report_path = write_report(root, report_directory, report)
        except (OSError, RuntimeError) as exc:
            print(f”WARNING: Could not write repair report: {exc}”, file=sys.stderr)

    print(“=“ * 64)
    print(“MEDORBITS REPOSITORY AUDIT AND REPAIR”)
    print(“=“ * 64)
    print(f”Root:                  {root}”)
    print(f”Mode:                  {report[‘mode’]}”)
    print(f”Files discovered:      {len(files)}”)
    print(f”Text files checked:    {checked}”)
    print(f”Findings:              {len(findings)}”)
    print(f”Errors:                {error_count}”)
    print(f”Warnings:              {warning_count}”)
    print(f”Proposed/applied edits: {len(changes)}”)
    print(f”Repair errors:         {len(repair_errors)}”)

    if not args.apply:
        print(“\nDRY RUN: No project files were modified.”)
        if changes:
            print(“To apply reviewed changes, run:”)
            print(“python repair_repository.py —apply —confirm”)
    else:
        print(“\nRepair mode completed.”)
        print(f”Backup directory: {backup_root}”)

    if report_path:
        print(f”Report: {report_path}”)

    for item in findings[:80]:
        print(
            f”[{item[‘severity’].upper()}] “
            f”{item[‘file’]}: {item[‘message’]}”
        )

    for message in repair_errors:
        print(f”[REPAIR ERROR] {message}”, file=sys.stderr)

    if len(findings) > 80:
        print(f”... {len(findings) - 80} additional findings are in the report.”)

    if repair_errors:
        return 2

    if args.strict and (error_count or warning_count):
        return 1

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
