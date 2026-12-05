
#!/usr/bin/env python3
"""
MedOrbits Repository Audit and Conservative Repair Utility.

Usage:
    python repair_repository.py --dry-run
    python repair_repository.py --strict
    python repair_repository.py --root /path/to/repository

Explicit repair:
    python repair_repository.py --apply --confirm --reviewed-dry-run

Optional JSON formatting:
    python repair_repository.py --dry-run --normalize-json
    python repair_repository.py --apply --confirm --reviewed-dry-run --normalize-json

Safety:
    - Dry-run is the default.
    - Reads repair-config.json when present.
    - Never executes project Python or shell scripts.
    - Never invokes Node, npm, pip, Git or other external commands.
    - Never deletes project files.
    - Never modifies protected files or symbolic-link targets.
    - Creates and verifies a backup before each modification.
    - Uses same-directory atomic file replacement.
    - Validates JSON after normalization.
    - Stops on the first failed modification.
"""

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


PROJECT_NAME = "MedOrbits"
CONFIG_NAME = "repair-config.json"

DEFAULT_BACKUP_DIR = ".repair-backups"
DEFAULT_REPORT_DIR = "storage/repair-reports"

AUDIT_EXTENSIONS = {
    ".html", ".htm", ".css", ".scss", ".less",
    ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx",
    ".py", ".json", ".yaml", ".yml", ".toml",
    ".xml", ".svg", ".md", ".mdx", ".txt",
    ".sh", ".sql",
}

DEFAULT_REPAIR_EXTENSIONS = {
    ".json",
}

DEFAULT_SKIP_DIRS = {
    ".git",
    ".github",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "vendor",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".output",
    ".cache",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    "bower_components",
    ".repair-backups",
    ".repository-repair-backups",
    ".repository-repair",
    ".generator-backups",
    ".lockfile-backups",
    "logs",
    "tmp",
    "temp",
}

DEFAULT_PROTECTED_FILES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.test",
    ".env.example",
    ".env.test.example",
    "package-lock.json",
    "npm-shrinkwrap.json",
    "repair-config.json",
    "project.manifest.json",
    "LICENSE",
    "NOTICE",
}

JSON_EXTENSIONS = {".json"}


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def relative_path(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def is_inside(path: Path, root: Path) -> bool:
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def validate_relative_directory(value: Any, label: str) -> str:
    if not isinstance(value, str) or not value:
        raise ValueError(f"{label} must be a non-empty relative path.")

    candidate = Path(value)

    if candidate.is_absolute() or ".." in candidate.parts:
        raise ValueError(f"Unsafe {label}: {value}")

    if any(part in {"", "."} for part in candidate.parts):
        raise ValueError(f"Invalid {label}: {value}")

    return candidate.as_posix()


def validate_string_list(value: Any, label: str) -> set[str]:
    if not isinstance(value, list):
        raise ValueError(f"{label} must be a JSON array.")

    if not all(isinstance(item, str) and item for item in value):
        raise ValueError(f"{label} must contain non-empty strings.")

    if len(value) != len(set(value)):
        raise ValueError(f"{label} must not contain duplicate entries.")

    return set(value)


def validate_root(value: str) -> Path:
    requested = Path(value).expanduser().absolute()

    try:
        requested_stat = requested.lstat()
    except OSError as exc:
        raise ValueError(f"Cannot inspect repository root: {exc}") from exc

    if stat.S_ISLNK(requested_stat.st_mode):
        raise ValueError("Repository root must not be a symbolic link.")

    if not stat.S_ISDIR(requested_stat.st_mode):
        raise ValueError(f"Repository root is not a directory: {requested}")

    return requested.resolve(strict=True)


def check_no_symlink_components(path: Path, root: Path) -> None:
    """
    Reject symlinks in every existing component beneath the repository root.
    """
    if not is_inside(path, root):
        raise ValueError(f"Path escapes repository root: {path}")

    current = root

    for part in path.relative_to(root).parts:
        current = current / part

        try:
            item_stat = current.lstat()
        except FileNotFoundError:
            continue

        if stat.S_ISLNK(item_stat.st_mode):
            raise ValueError(f"Symbolic link rejected: {current}")


def load_config(root: Path) -> dict[str, Any]:
    config_path = root / CONFIG_NAME

    if not config_path.exists() and not config_path.is_symlink():
        print(
            f"WARNING: {CONFIG_NAME} not found. "
            "Using conservative built-in defaults.",
            file=sys.stderr,
        )
        return {}

    check_no_symlink_components(config_path, root)

    if not config_path.is_file():
        raise ValueError("Repair configuration must be a regular file.")

    try:
        raw = config_path.read_text(encoding="utf-8-sig")
        config = json.loads(raw)
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise ValueError(f"Cannot read repair configuration: {exc}") from exc

    if not isinstance(config, dict):
        raise ValueError("Repair configuration must contain a JSON object.")

    if config.get("project") != PROJECT_NAME:
        raise ValueError("Repair configuration project must be MedOrbits.")

    return config


def policy_values(config: dict[str, Any]) -> dict[str, Any]:
    execution = config.get("execution_policy", {})
    backup = config.get("backup", {})
    logging = config.get("logging", {})

    if not isinstance(execution, dict):
        raise ValueError("execution_policy must be a JSON object.")

    if not isinstance(backup, dict):
        raise ValueError("backup must be a JSON object.")

    if not isinstance(logging, dict):
        raise ValueError("logging must be a JSON object.")

    excluded = validate_string_list(
        config.get("excluded_directories", []),
        "excluded_directories",
    )

    protected = validate_string_list(
        config.get("protected_files", []),
        "protected_files",
    )

    extensions = validate_string_list(
        config.get(
            "approved_file_extensions",
            sorted(DEFAULT_REPAIR_EXTENSIONS),
        ),
        "approved_file_extensions",
    )

    extensions = {extension.lower() for extension in extensions}

    if any(not extension.startswith(".") for extension in extensions):
        raise ValueError("Approved file extensions must start with a dot.")

    return {
        "execution": execution,
        "backup": backup,
        "logging": logging,
        "skip_dirs": DEFAULT_SKIP_DIRS | excluded,
        "protected_files": DEFAULT_PROTECTED_FILES | protected,
        "repair_extensions": extensions,
    }


def is_excluded(
    path: Path,
    root: Path,
    skip_dirs: set[str],
    protected_files: set[str],
) -> bool:
    relative = path.relative_to(root)
    parts = relative.parts
    relative_name = relative.as_posix()

    for excluded in skip_dirs:
        excluded_parts = Path(excluded).parts

        if parts[:len(excluded_parts)] == excluded_parts:
            return True

    if relative_name in protected_files or path.name in protected_files:
        return True

    if path.name.startswith(".env") and path.name not in {
        ".env.example",
        ".env.test.example",
    }:
        return True

    return False


def discover_files(
    root: Path,
    skip_dirs: set[str],
    protected_files: set[str],
) -> list[Path]:
    """
    Walk without following symbolic links.

    os.scandir() allows explicit symlink checks before descending.
    """
    discovered: list[Path] = []
    stack = [root]

    while stack:
        directory = stack.pop()

        try:
            with os.scandir(directory) as entries:
                for entry in entries:
                    path = Path(entry.path)

                    try:
                        if entry.is_symlink():
                            continue

                        if entry.is_dir(follow_symlinks=False):
                            if entry.name not in skip_dirs:
                                if not is_excluded(
                                    path / "__directory_marker__",
                                    root,
                                    skip_dirs,
                                    protected_files,
                                ):
                                    stack.append(path)
                            continue

                        if not entry.is_file(follow_symlinks=False):
                            continue

                        if is_excluded(
                            path,
                            root,
                            skip_dirs,
                            protected_files,
                        ):
                            continue

                        if path.suffix.lower() not in AUDIT_EXTENSIONS:
                            continue

                        discovered.append(path)

                    except OSError:
                        continue

        except OSError:
            continue

    return sorted(discovered)


def decode_source(data: bytes) -> tuple[str, bool]:
    has_bom = data.startswith(b"\xef\xbb\xbf")

    try:
        text = data.decode("utf-8-sig" if has_bom else "utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError(
            f"File is not valid UTF-8; refusing to modify it: {exc}"
        ) from exc

    return text, has_bom


def audit_html(source: str) -> list[dict[str, str]]:
    findings: list[dict[str, str]] = []

    class Parser(HTMLParser):
        VOID = {
            "area", "base", "br", "col", "embed", "hr", "img",
            "input", "link", "meta", "param", "source", "track", "wbr",
        }

        def __init__(self) -> None:
            super().__init__(convert_charrefs=True)
            self.stack: list[tuple[str, int]] = []
            self.ids: dict[str, int] = {}
            self.errors: list[str] = []
            self.missing_alt: list[int] = []
            self.missing_href: list[int] = []

        def handle_starttag(
            self,
            tag: str,
            attrs: list[tuple[str, str | None]],
        ) -> None:
            tag = tag.lower()
            attributes = dict(attrs)
            line = self.getpos()[0]

            if tag not in self.VOID:
                self.stack.append((tag, line))

            if tag == "img" and "alt" not in attributes:
                self.missing_alt.append(line)

            if tag == "a" and not attributes.get("href"):
                self.missing_href.append(line)

            element_id = attributes.get("id")

            if element_id:
                self.ids[element_id] = self.ids.get(element_id, 0) + 1

        def handle_startendtag(
            self,
            tag: str,
            attrs: list[tuple[str, str | None]],
        ) -> None:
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
                    f"Unmatched closing tag </{tag}> "
                    f"at line {self.getpos()[0]}"
                )
                return

            del self.stack[matching_index:]

    parser = Parser()

    try:
        parser.feed(source)
        parser.close()
    except Exception as exc:
        findings.append({
            "severity": "warning",
            "message": f"HTML parser warning: {exc}",
        })

    for message in parser.errors:
        findings.append({"severity": "warning", "message": message})

    for element_id, count in parser.ids.items():
        if count > 1:
            findings.append({
                "severity": "warning",
                "message": f"Duplicate id={element_id!r} appears {count} times.",
            })

    for line in parser.missing_alt:
        findings.append({
            "severity": "warning",
            "message": f"Image has no alt attribute at line {line}.",
        })

    for line in parser.missing_href:
        findings.append({
            "severity": "warning",
            "message": f"Anchor has no href at line {line}.",
        })

    for tag, line in parser.stack:
        findings.append({
            "severity": "warning",
            "message": f"Unclosed <{tag}> opened at line {line}.",
        })

    if "<!doctype html" not in source.lower():
        findings.append({
            "severity": "warning",
            "message": "Missing HTML5 doctype.",
        })

    if not re.search(r"<title\b[^>]*>.*?</title>", source, re.I | re.S):
        findings.append({
            "severity": "warning",
            "message": "Missing or empty title element.",
        })

    if not re.search(
        r"""<meta\b[^>]*name\s*=\s*["']viewport["']""",
        source,
        re.I,
    ):
        findings.append({
            "severity": "warning",
            "message": "Missing viewport meta tag.",
        })

    if not re.search(r"<html\b[^>]*\blang\s*=", source, re.I):
        findings.append({
            "severity": "warning",
            "message": "Missing lang attribute on html element.",
        })

    return findings


def audit_file(path: Path, source: str) -> list[dict[str, str]]:
    findings: list[dict[str, str]] = []
    extension = path.suffix.lower()

    def add(severity: str, message: str) -> None:
        findings.append({"severity": severity, "message": message})

    if extension == ".json":
        try:
            json.loads(source)
        except json.JSONDecodeError as exc:
            add(
                "error",
                f"Invalid JSON at line {exc.lineno}, "
                f"column {exc.colno}: {exc.msg}",
            )

    elif extension == ".py":
        try:
            ast.parse(source, filename=str(path))
        except SyntaxError as exc:
            add(
                "error",
                f"Python syntax error at line {exc.lineno}: {exc.msg}",
            )

    elif extension in {".html", ".htm"}:
        findings.extend(audit_html(source))

    elif extension in {".css", ".scss", ".less"}:
        if source.count("{") != source.count("}"):
            add("warning", "Possible CSS brace-count mismatch.")

        if source.count("/*") > source.count("*/"):
            add("warning", "Possible unterminated CSS comment.")

    elif extension in {".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx"}:
        if source.count("/*") > source.count("*/"):
            add("warning", "Possible unterminated block comment.")

    return findings


def validate_backup_directory(root: Path, relative: str) -> Path:
    backup_root = root / relative
    check_no_symlink_components(backup_root, root)

    if backup_root.exists() and not backup_root.is_dir():
        raise RuntimeError("Backup path exists but is not a directory.")

    return backup_root


def create_backup(
    path: Path,
    root: Path,
    backup_root: Path,
) -> tuple[Path, str]:
    check_no_symlink_components(path, root)

    if not path.is_file():
        raise RuntimeError(f"Refusing non-regular file: {path}")

    original = path.read_bytes()
    original_hash = sha256(original)

    destination = backup_root / path.relative_to(root)

    check_no_symlink_components(destination.parent, root)
    destination.parent.mkdir(parents=True, exist_ok=True)

    if destination.exists() or destination.is_symlink():
        raise FileExistsError(f"Backup already exists: {destination}")

    mode = stat.S_IMODE(path.stat().st_mode)

    descriptor = os.open(
        destination,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL,
        0o600,
    )

    try:
        with os.fdopen(descriptor, "wb") as backup_file:
            backup_file.write(original)
            backup_file.flush()
            os.fsync(backup_file.fileno())

        os.chmod(destination, mode)

        backup_hash = sha256(destination.read_bytes())

        if backup_hash != original_hash:
            raise RuntimeError("Backup integrity verification failed.")

    except Exception:
        try:
            destination.unlink(missing_ok=True)
        except OSError:
            pass
        raise

    return destination, original_hash


def atomic_write(
    path: Path,
    content: bytes,
    original_mode: int,
    original_bytes: bytes,
    root: Path,
) -> None:
    check_no_symlink_components(path, root)

    directory = path.parent
    temporary_path: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=directory,
            prefix=f".{path.name}.repair-",
            suffix=".tmp",
            delete=False,
        ) as temporary:
            temporary_path = Path(temporary.name)
            temporary.write(content)
            temporary.flush()
            os.fsync(temporary.fileno())

        os.chmod(temporary_path, original_mode)

        # Recheck the original immediately before replacement.
        check_no_symlink_components(path, root)

        current_stat = path.lstat()

        if not stat.S_ISREG(current_stat.st_mode):
            raise RuntimeError("Original target is no longer a regular file.")

        if path.read_bytes() != original_bytes:
            raise RuntimeError("Original file changed during repair.")

        os.replace(temporary_path, path)
        temporary_path = None

        # Best-effort directory metadata synchronization.
        try:
            directory_fd = os.open(directory, os.O_RDONLY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        except OSError:
            pass

    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def normalize_json(source: str, has_bom: bool) -> str:
    value = json.loads(source)

    normalized = json.dumps(
        value,
        indent=2,
        ensure_ascii=False,
    ) + "\n"

    if has_bom:
        normalized = "\ufeff" + normalized

    # Validate the normalized representation before it is written.
    json.loads(normalized.lstrip("\ufeff"))

    return normalized


def write_report(
    root: Path,
    report_directory: str,
    report: dict[str, Any],
) -> Path:
    report_root = root / report_directory

    check_no_symlink_components(report_root, root)
    report_root.mkdir(parents=True, exist_ok=True)
    check_no_symlink_components(report_root, root)

    report_path = report_root / f"repair-{utc_timestamp()}.json"

    report_bytes = (
        json.dumps(report, indent=2, ensure_ascii=False) + "\n"
    ).encode("utf-8")

    descriptor = os.open(
        report_path,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL,
        0o600,
    )

    with os.fdopen(descriptor, "wb") as output:
        output.write(report_bytes)
        output.flush()
        os.fsync(output.fileno())

    return report_path


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Audit and conservatively repair a MedOrbits repository."
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Repository root. Defaults to the current directory.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Audit and preview changes without modifying source files.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply proposed repairs. Requires --confirm and --reviewed-dry-run.",
    )

    parser.add_argument(
        "--confirm",
        action="store_true",
        help="Explicit confirmation required together with --apply.",
    )

    parser.add_argument(
        "--reviewed-dry-run",
        action="store_true",
        help="Confirm that the proposed dry-run changes have been reviewed.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return exit code 1 if warnings or errors remain.",
    )

    parser.add_argument(
        "--normalize-json",
        action="store_true",
        help="Pretty-print valid JSON files. Requires backup before modification.",
    )

    args = parser.parse_args()

    if args.apply and args.dry_run:
        parser.error("--apply and --dry-run cannot be used together.")

    if args.confirm and not args.apply:
        parser.error("--confirm requires --apply.")

    if args.reviewed_dry_run and not args.apply:
        parser.error("--reviewed-dry-run requires --apply.")

    if args.apply and not args.confirm:
        parser.error("Repairs require both --apply and --confirm.")

    if args.apply and not args.reviewed_dry_run:
        parser.error(
            "Repairs require --reviewed-dry-run after reviewing the dry-run."
        )

    try:
        root = validate_root(args.root)
        config = load_config(root)
        policy = policy_values(config)

    except (ValueError, OSError, TypeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    execution = policy["execution"]
    backup_config = policy["backup"]
    logging_config = policy["logging"]

    if args.apply:
        if execution.get("require_explicit_confirmation_for_repair", True) is not True:
            print("ERROR: Explicit repair confirmation is required.", file=sys.stderr)
            return 2

        if execution.get("require_dry_run_before_write", True) is not True:
            print("ERROR: Dry-run review policy is invalid.", file=sys.stderr)
            return 2

        if execution.get("require_backup_before_repair", True) is not True:
            print("ERROR: Backup-before-repair policy is mandatory.", file=sys.stderr)
            return 2

        if backup_config.get("enabled", True) is not True:
            print("ERROR: Backups are disabled.", file=sys.stderr)
            return 2

        if execution.get("allow_file_overwrite_without_backup", False):
            print(
                "ERROR: Unsafe backup-bypass permission is not accepted.",
                file=sys.stderr,
            )
            return 2

    try:
        backup_directory = validate_relative_directory(
            backup_config.get("directory", DEFAULT_BACKUP_DIR),
            "backup.directory",
        )

        report_directory = validate_relative_directory(
            logging_config.get("directory", DEFAULT_REPORT_DIR),
            "logging.directory",
        )

        backup_root = validate_backup_directory(root, backup_directory)

    except (ValueError, RuntimeError, OSError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    files = discover_files(
        root,
        policy["skip_dirs"],
        policy["protected_files"],
    )

    findings: list[dict[str, Any]] = []
    changes: list[dict[str, Any]] = []
    repair_errors: list[str] = []

    checked = 0

    for path in files:
        extension = path.suffix.lower()

        try:
            check_no_symlink_components(path, root)

            original_bytes = path.read_bytes()
            source, has_bom = decode_source(original_bytes)

        except (OSError, ValueError) as exc:
            findings.append({
                "file": relative_path(path, root),
                "severity": "error",
                "message": str(exc),
            })
            continue

        checked += 1

        for finding in audit_file(path, source):
            findings.append({
                "file": relative_path(path, root),
                **finding,
            })

        if extension not in policy["repair_extensions"]:
            continue

        if extension not in DEFAULT_REPAIR_EXTENSIONS:
            continue

        if extension not in JSON_EXTENSIONS:
            continue

        if path.name in policy["protected_files"]:
            continue

        if not args.normalize_json:
            continue

        try:
            updated = normalize_json(source, has_bom)

        except (ValueError, json.JSONDecodeError):
            continue

        if updated == source:
            continue

        if not args.apply:
            changes.append({
                "file": relative_path(path, root),
                "reason": "Would normalize valid JSON formatting.",
                "status": "would_change",
            })
            continue

        try:
            # Confirm the target has not changed since discovery.
            if path.read_bytes() != original_bytes:
                raise RuntimeError("File changed since it was inspected.")

            updated_bytes = updated.encode("utf-8")
            original_mode = stat.S_IMODE(path.stat().st_mode)

            backup_path, original_hash = create_backup(
                path,
                root,
                backup_root,
            )

            if sha256(backup_path.read_bytes()) != original_hash:
                raise RuntimeError("Backup verification failed.")

            atomic_write(
                path,
                updated_bytes,
                original_mode,
                original_bytes,
                root,
            )

            # Verify the actual file after replacement.
            actual_bytes = path.read_bytes()

            if sha256(actual_bytes) != sha256(updated_bytes):
                # Attempt restoration only from the verified backup.
                backup_bytes = backup_path.read_bytes()

                if sha256(backup_bytes) != original_hash:
                    raise RuntimeError(
                        "Post-write verification failed and backup is invalid."
                    )

                atomic_write(
                    path,
                    backup_bytes,
                    original_mode,
                    actual_bytes,
                    root,
                )

                if path.read_bytes() != original_bytes:
                    raise RuntimeError(
                        "Post-write verification failed; restoration "
                        "could not be verified."
                    )

                raise RuntimeError(
                    "Post-write verification failed; original restored."
                )

            changes.append({
                "file": relative_path(path, root),
                "reason": "Normalized valid JSON formatting.",
                "status": "changed",
                "backup": relative_path(backup_path, root),
                "before_sha256": original_hash,
                "after_sha256": sha256(updated_bytes),
            })

        except Exception as exc:
            repair_errors.append(
                f"{relative_path(path, root)}: {exc}"
            )

            # Stop immediately after the first failed modification.
            break

    error_count = sum(
        item["severity"] == "error"
        for item in findings
    )

    warning_count = sum(
        item["severity"] == "warning"
        for item in findings
    )

    report = {
        "project": PROJECT_NAME,
        "tool": "repair_repository.py",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "root": str(root),
        "mode": "apply" if args.apply else "dry-run",
        "files_discovered": len(files),
        "text_files_checked": checked,
        "finding_count": len(findings),
        "errors": error_count,
        "warnings": warning_count,
        "changes": changes,
        "repair_errors": repair_errors,
        "tooling": {
            "external_commands_executed": False,
            "project_scripts_executed": False,
            "node_checks": "not_run",
            "database_access": False,
            "network_access": False,
            "deployment": False,
        },
        "safety": {
            "dry_run_default": True,
            "explicit_confirmation_required": True,
            "reviewed_dry_run_required": True,
            "backup_required": True,
            "backup_integrity_verified": True,
            "atomic_file_replacement": True,
            "file_deletion_performed": False,
            "dependency_installation_performed": False,
            "database_mutations_performed": False,
            "external_commands_executed": False,
        },
    }

    report_path: Path | None = None

    if logging_config.get("enabled", True):
        try:
            report_path = write_report(
                root,
                report_directory,
                report,
            )
        except (OSError, RuntimeError, ValueError) as exc:
            print(
                f"WARNING: Could not write audit report: {exc}",
                file=sys.stderr,
            )

    print("=" * 64)
    print("MEDORBITS REPOSITORY AUDIT AND REPAIR")
    print("=" * 64)
    print(f"Root:                  {root}")
    print(f"Mode:                  {report['mode']}")
    print(f"Files discovered:      {len(files)}")
    print(f"Text files checked:    {checked}")
    print(f"Findings:              {len(findings)}")
    print(f"Errors:                {error_count}")
    print(f"Warnings:              {warning_count}")
    print(f"Proposed/applied edits: {len(changes)}")
    print(f"Repair errors:         {len(repair_errors)}")

    if args.apply:
        print("\nRepair operation completed.")
        print(f"Backup directory: {backup_root}")
    else:
        print("\nDRY RUN: No source files were modified.")

        if changes:
            print("\nReview the proposed changes before applying them:")
            print(
                "python repair_repository.py --apply --confirm "
                "--reviewed-dry-run --normalize-json"
            )

    if report_path:
        print(f"Report: {report_path}")

    for item in findings[:80]:
        print(
            f"[{item['severity'].upper()}] "
            f"{item['file']}: {item['message']}"
        )

    for message in repair_errors:
        print(f"[REPAIR ERROR] {message}", file=sys.stderr)

    if len(findings) > 80:
        print(
            f"... {len(findings) - 80} additional findings "
            "are recorded in the report."
        )

    if repair_errors:
        return 2

    if args.strict and (error_count or warning_count):
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
