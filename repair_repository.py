
#!/usr/bin/env python3
“””
MedOrbits Repository Audit and Conservative Repair Utility.

File: /repair_repository.py
Python: 3.12+

Usage:
    python repair_repository.py —dry-run
    python repair_repository.py —strict
    python repair_repository.py —root .

Explicit repair:
    python repair_repository.py —apply —confirm —reviewed-dry-run

Optional JSON formatting:
    python repair_repository.py —dry-run —normalize-json
    python repair_repository.py —apply —confirm —reviewed-dry-run —normalize-json

Security:
    - Explicit allowlist authorization is mandatory.
    - Dry-run is the default.
    - No project scripts or external commands are executed.
    - No network, database, deployment, Git, npm or pip operations.
    - No file deletion or recursive cleanup.
    - No symbolic-link targets or paths outside the repository.
    - Protected files and hidden files are not repair targets.
    - File count and file size limits are enforced.
    - Backups are created outside the repository and SHA-256 verified.
    - Writes use same-directory atomic replacement.
    - Original permissions, UTF-8 BOM and line endings are preserved.
    - Every repair attempt is recorded in the configured audit log.

Important:
    repair_repository.py must be explicitly listed in
    execution_policy.approved_python_scripts before execution.
“””

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import shutil
import stat
import sys
import tempfile

from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any


PROJECT_NAME = “MedOrbits”
SCRIPT_NAME = “repair_repository.py”
CONFIG_NAME = “repair-config.json”

DEFAULT_SKIP_DIRS = {
    “.git”,
    “.hg”,
    “.svn”,
    “.venv”,
    “venv”,
    “env”,
    “node_modules”,
    “vendor”,
    “dist”,
    “build”,
    “coverage”,
    “htmlcov”,
    “.next”,
    “.nuxt”,
    “.output”,
    “.cache”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.nox”,
    “bower_components”,
    “.repair-backups”,
    “.repository-repair-backups”,
    “.repository-repair”,
    “.generator-backups”,
    “.lockfile-backups”,
    “logs”,
    “tmp”,
    “temp”,
    “uploads”,
    “artifacts”,
    “backups”,
}

DEFAULT_PROTECTED_FILES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “.env.test”,
    “.env.example”,
    “.env.test.example”,
    “package-lock.json”,
    “npm-shrinkwrap.json”,
    “repair-config.json”,
    “project.manifest.json”,
    “LICENSE”,
    “NOTICE”,
}

AUDIT_EXTENSIONS = {
    “.html”, “.htm”, “.css”, “.scss”, “.less”,
    “.js”, “.mjs”, “.cjs”, “.jsx”, “.ts”, “.tsx”,
    “.py”, “.json”, “.yaml”, “.yml”, “.toml”,
    “.xml”, “.svg”, “.md”, “.mdx”, “.txt”,
    “.sh”, “.sql”,
}

REPAIR_EXTENSIONS = {“.json”}

MAX_AUDIT_FINDINGS = 10000


class PolicyError(RuntimeError):
    “””Raised when repository policy validation fails.”””


class RepairError(RuntimeError):
    “””Raised when a repair operation fails.”””


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def timestamp_id() -> str:
    return datetime.now(timezone.utc).strftime(“%Y%m%d-%H%M%S-%f”)


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def is_inside(path: Path, root: Path) -> bool:
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def relative_path(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def validate_relative_path(value: Any, label: str) -> str:
    if not isinstance(value, str) or not value:
        raise PolicyError(f”{label} must be a non-empty relative path.”)

    candidate = Path(value)

    if candidate.is_absolute():
        raise PolicyError(f”Absolute paths are not permitted for {label}.”)

    if “..” in candidate.parts:
        raise PolicyError(f”Parent-directory traversal rejected in {label}.”)

    if any(part in {“”, “.”} for part in candidate.parts):
        raise PolicyError(f”Invalid path component in {label}.”)

    return candidate.as_posix()


def validate_string_list(value: Any, label: str) -> set[str]:
    if not isinstance(value, list):
        raise PolicyError(f”{label} must be an array.”)

    if not all(isinstance(item, str) and item for item in value):
        raise PolicyError(f”{label} must contain non-empty strings.”)

    if len(value) != len(set(value)):
        raise PolicyError(f”{label} contains duplicate values.”)

    return set(value)


def validate_root(value: str) -> Path:
    requested = Path(value).expanduser().absolute()

    try:
        item_stat = requested.lstat()
    except OSError as exc:
        raise PolicyError(f”Cannot inspect repository root: {exc}”) from exc

    if stat.S_ISLNK(item_stat.st_mode):
        raise PolicyError(“Repository root cannot be a symbolic link.”)

    if not stat.S_ISDIR(item_stat.st_mode):
        raise PolicyError(“Repository root must be a directory.”)

    return requested.resolve(strict=True)


def check_path(root: Path, path: Path) -> None:
    “””
    Reject paths outside the repository and all symbolic-link components.
    “””
    if not is_inside(path, root):
        raise PolicyError(f”Path outside repository rejected: {path}”)

    current = root

    for part in path.relative_to(root).parts:
        current = current / part

        try:
            item_stat = current.lstat()
        except FileNotFoundError:
            continue

        if stat.S_ISLNK(item_stat.st_mode):
            raise PolicyError(f”Symbolic link rejected: {current}”)


def load_config(root: Path) -> dict[str, Any]:
    config_path = root / CONFIG_NAME

    check_path(root, config_path)

    if not config_path.exists():
        raise PolicyError(
            f”{CONFIG_NAME} is required. “
            “Refusing to run without an explicit repair policy.”
        )

    if not stat.S_ISREG(config_path.lstat().st_mode):
        raise PolicyError(“Repair configuration must be a regular file.”)

    try:
        raw = config_path.read_text(encoding=“utf-8-sig”)
        config = json.loads(raw)
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise PolicyError(f”Cannot read repair configuration: {exc}”) from exc

    if not isinstance(config, dict):
        raise PolicyError(“Configuration must contain a JSON object.”)

    project = config.get(“project”)

    if not isinstance(project, dict):
        raise PolicyError(“Configuration project must be an object.”)

    if project.get(“name”) != PROJECT_NAME:
        raise PolicyError(“Configuration project name must be MedOrbits.”)

    if config.get(“configuration_name”) != “MedOrbits Repository Repair Policy”:
        raise PolicyError(“Unexpected repair configuration.”)

    return config


def get_policy(config: dict[str, Any]) -> dict[str, Any]:
    execution = config.get(“execution_policy”)
    path_policy = config.get(“path_policy”)
    backup = config.get(“backup_policy”)
    validation = config.get(“validation_policy”)
    audit = config.get(“audit_policy”)

    for label, value in (
        (“execution_policy”, execution),
        (“path_policy”, path_policy),
        (“backup_policy”, backup),
        (“validation_policy”, validation),
        (“audit_policy”, audit),
    ):
        if not isinstance(value, dict):
            raise PolicyError(f”{label} must be a JSON object.”)

    extensions = validate_string_list(
        path_policy.get(“approved_target_extensions”),
        “path_policy.approved_target_extensions”,
    )

    excluded = validate_string_list(
        path_policy.get(“excluded_directories”),
        “path_policy.excluded_directories”,
    )

    approved_scripts = validate_string_list(
        execution.get(“approved_python_scripts”),
        “execution_policy.approved_python_scripts”,
    )

    if not all(item.startswith(“.”) for item in extensions):
        raise PolicyError(“Approved extensions must begin with a dot.”)

    maximum_files = execution.get(“maximum_files_per_repair”)
    maximum_size = execution.get(“maximum_file_size_bytes”)

    if not isinstance(maximum_files, int) or maximum_files < 1:
        raise PolicyError(“Invalid maximum_files_per_repair.”)

    if not isinstance(maximum_size, int) or maximum_size < 1:
        raise PolicyError(“Invalid maximum_file_size_bytes.”)

    audit_path = validate_relative_path(
        audit.get(“audit_log_path”),
        “audit_policy.audit_log_path”,
    )

    backup_location = backup.get(“backup_location”)

    if backup_location != “outside_repository”:
        raise PolicyError(“Backups must be stored outside the repository.”)

    if backup.get(“enabled”) is not True:
        raise PolicyError(“Backup policy must be enabled.”)

    if backup.get(“checksum_algorithm”) != “sha256”:
        raise PolicyError(“Only SHA-256 backups are supported.”)

    if audit.get(“enabled”) is not True:
        raise PolicyError(“Audit logging must be enabled.”)

    if audit.get(“require_audit_log”, True) is False:
        raise PolicyError(“Audit logging cannot be disabled.”)

    return {
        “execution”: execution,
        “path”: path_policy,
        “backup”: backup,
        “validation”: validation,
        “audit”: audit,
        “extensions”: {item.lower() for item in extensions},
        “excluded”: DEFAULT_SKIP_DIRS | excluded,
        “approved_scripts”: approved_scripts,
        “maximum_files”: maximum_files,
        “maximum_size”: maximum_size,
        “audit_path”: audit_path,
    }


def enforce_execution_policy(
    root: Path,
    config: dict[str, Any],
    policy: dict[str, Any],
    apply: bool,
) -> None:
    execution = policy[“execution”]
    path_policy = policy[“path”]

    if execution.get(“mode”) != “explicit_allowlist”:
        raise PolicyError(“Only explicit_allowlist execution mode is supported.”)

    if execution.get(“default_action”) != “deny”:
        raise PolicyError(“Default execution action must be deny.”)

    if execution.get(“execute_unlisted_scripts”) is not False:
        raise PolicyError(“Unlisted script execution must remain disabled.”)

    if execution.get(“execute_all_python_files”) is not False:
        raise PolicyError(“Bulk Python execution must remain disabled.”)

    if execution.get(“allow_external_commands”) is not False:
        raise PolicyError(“External commands must remain disabled.”)

    if execution.get(“allow_network_access”) is not False:
        raise PolicyError(“Network access must remain disabled.”)

    if execution.get(“allow_database_mutations”) is not False:
        raise PolicyError(“Database mutations must remain disabled.”)

    if execution.get(“allow_file_deletion”) is not False:
        raise PolicyError(“File deletion must remain disabled.”)

    if path_policy.get(“allow_symbolic_links”) is not False:
        raise PolicyError(“Symbolic links must remain prohibited.”)

    if path_policy.get(“allow_paths_outside_repository”) is not False:
        raise PolicyError(“External repository paths must remain prohibited.”)

    if path_policy.get(“allow_parent_directory_references”) is not False:
        raise PolicyError(“Parent-directory traversal must remain prohibited.”)

    script_path = Path(__file__).absolute()

    if script_path.parent.resolve(strict=True) != root:
        raise PolicyError(
            “This script must be located directly in the repository root.”
        )

    if execution.get(“execute_scripts_from_repository_root_only”) is True:
        if Path.cwd().resolve(strict=True) != root:
            raise PolicyError(
                “Run this script with the repository root as the working directory.”
            )

    if SCRIPT_NAME not in policy[“approved_scripts”]:
        raise PolicyError(
            f”{SCRIPT_NAME} is not approved for execution. “
            “Add it explicitly to execution_policy.approved_python_scripts “
            “in repair-config.json before running it.”
        )

    if “.py” not in validate_string_list(
        execution.get(“approved_script_extensions”),
        “execution_policy.approved_script_extensions”,
    ):
        raise PolicyError(“Python script extension is not approved.”)

    if apply:
        required_true = (
            “require_backup_before_repair”,
            “verify_backup_before_modification”,
            “preserve_original_file_permissions”,
            “preserve_original_encoding”,
            “preserve_original_line_endings”,
            “require_explicit_confirmation_for_repair”,
            “require_dry_run_before_write”,
            “require_post_repair_validation”,
            “require_backup_checksum”,
        )

        for key in required_true:
            if execution.get(key) is not True:
                raise PolicyError(f”Required execution policy is disabled: {key}”)

        if execution.get(“allow_file_overwrite_without_backup”) is not False:
            raise PolicyError(“Overwriting without backup is prohibited.”)

        if policy[“backup”].get(“backup_before_every_modification”) is not True:
            raise PolicyError(“Backup-before-modification is mandatory.”)

        if policy[“backup”].get(“verify_backup_checksum”) is not True:
            raise PolicyError(“Backup checksum verification is mandatory.”)

        if policy[“validation”].get(“verify_file_hash_after_write”) is not True:
            raise PolicyError(“Post-write hash verification is mandatory.”)

        if policy[“validation”].get(“validate_json_before_write”) is not True:
            raise PolicyError(“JSON validation before write is mandatory.”)


def is_excluded(
    path: Path,
    root: Path,
    excluded: set[str],
) -> bool:
    relative = path.relative_to(root)
    parts = relative.parts

    if any(part.startswith(“.”) for part in parts):
        return True

    if path.name in DEFAULT_PROTECTED_FILES:
        return True

    if path.name.startswith(“.env”):
        return True

    for entry in excluded:
        entry_parts = Path(entry).parts

        if parts[:len(entry_parts)] == entry_parts:
            return True

    return False


def discover_files(
    root: Path,
    policy: dict[str, Any],
) -> list[Path]:
    discovered: list[Path] = []
    stack = [root]

    while stack:
        directory = stack.pop()

        check_path(root, directory)

        try:
            with os.scandir(directory) as entries:
                for entry in entries:
                    path = Path(entry.path)

                    try:
                        if entry.is_symlink():
                            continue

                        if entry.is_dir(follow_symlinks=False):
                            if not is_excluded(path, root, policy[“excluded”]):
                                stack.append(path)
                            continue

                        if not entry.is_file(follow_symlinks=False):
                            continue

                        if is_excluded(path, root, policy[“excluded”]):
                            continue

                        if path.suffix.lower() not in AUDIT_EXTENSIONS:
                            continue

                        if path.stat().st_size > policy[“maximum_size”]:
                            continue

                        discovered.append(path)

                    except OSError:
                        continue

        except OSError:
            continue

    return sorted(discovered)


def decode_source(data: bytes) -> tuple[str, bool, str]:
    has_bom = data.startswith(b”\xef\xbb\xbf”)

    try:
        text = data.decode(“utf-8-sig” if has_bom else “utf-8”)
    except UnicodeDecodeError as exc:
        raise ValueError(f”Invalid UTF-8: {exc}”) from exc

    if “\r\n” in text:
        newline = “\r\n”
    elif “\r” in text:
        newline = “\r”
    else:
        newline = “\n”

    return text, has_bom, newline


def encode_source(
    text: str,
    has_bom: bool,
    newline: str,
) -> bytes:
    normalized = text.replace(“\r\n”, “\n”).replace(“\r”, “\n”)

    if newline != “\n”:
        normalized = normalized.replace(“\n”, newline)

    encoded = normalized.encode(“utf-8”)

    if has_bom:
        return b”\xef\xbb\xbf” + encoded

    return encoded


def audit_html(source: str) -> list[dict[str, str]]:
    findings: list[dict[str, str]] = []

    class Parser(HTMLParser):
        VOID = {
            “area”, “base”, “br”, “col”, “embed”, “hr”,
            “img”, “input”, “link”, “meta”, “param”,
            “source”, “track”, “wbr”,
        }

        def __init__(self) -> None:
            super().__init__(convert_charrefs=True)
            self.stack: list[tuple[str, int]] = []
            self.ids: dict[str, int] = {}
            self.errors: list[str] = []
            self.missing_alt: list[int] = []
            self.missing_href: list[int] = []

        def handle_starttag(self, tag, attrs) -> None:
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

        def handle_startendtag(self, tag, attrs) -> None:
            self.handle_starttag(tag, attrs)

            if tag.lower() not in self.VOID:
                self.handle_endtag(tag)

        def handle_endtag(self, tag) -> None:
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

    if not __import__(“re”).search(
        r”<title\b[^>]*>.*?</title>”,
        source,
        __import__(“re”).I | __import__(“re”).S,
    ):
        findings.append({
            “severity”: “warning”,
            “message”: “Missing or empty title element.”,
        })

    return findings


def audit_file(path: Path, source: str) -> list[dict[str, str]]:
    extension = path.suffix.lower()
    findings: list[dict[str, str]] = []

    def add(severity: str, message: str) -> None:
        findings.append({“severity”: severity, “message”: message})

    if extension == “.json”:
        try:
            json.loads(source)
        except json.JSONDecodeError as exc:
            add(
                “error”,
                f”Invalid JSON at line {exc.lineno}, “
                f”column {exc.colno}: {exc.msg}”,
            )

    elif extension == “.py”:
        try:
            ast.parse(source, filename=str(path))
        except SyntaxError as exc:
            add(
                “error”,
                f”Python syntax error at line {exc.lineno}: {exc.msg}”,
            )

    elif extension in {“.html”, “.htm”}:
        findings.extend(audit_html(source))

    return findings


def normalize_json(
    source: str,
    has_bom: bool,
    newline: str,
) -> bytes:
    value = json.loads(source)

    normalized = json.dumps(
        value,
        indent=2,
        ensure_ascii=False,
    ) + “\n”

    result = encode_source(normalized, has_bom, newline)

    # Validate exact bytes that will be written.
    decoded, _, _ = decode_source(result)
    json.loads(decoded)

    return result


def ensure_outside_repository(path: Path, root: Path) -> None:
    resolved_parent = path.parent.resolve(strict=True)

    if is_inside(resolved_parent, root):
        raise PolicyError(“Backup location must be outside the repository.”)

    check_existing = path

    if path.exists() or path.is_symlink():
        item_stat = path.lstat()

        if stat.S_ISLNK(item_stat.st_mode):
            raise PolicyError(“Backup destination cannot be a symbolic link.”)

        if not stat.S_ISDIR(item_stat.st_mode):
            raise PolicyError(“Backup destination must be a directory.”)


def prepare_backup_directory(
    root: Path,
    backup_policy: dict[str, Any],
) -> Path:
    repository_parent = root.parent
    repository_name = root.name

    backup_root = repository_parent / (
        f”.{repository_name}-repair-backups”
    )

    ensure_outside_repository(backup_root, root)

    if not backup_root.exists():
        backup_root.mkdir(mode=0o700)

    if not stat.S_ISDIR(backup_root.lstat().st_mode):
        raise PolicyError(“Backup root must be a regular directory.”)

    os.chmod(backup_root, 0o700)

    return backup_root


def create_backup(
    source_path: Path,
    root: Path,
    backup_root: Path,
    operation_id: str,
) -> tuple[Path, str]:
    check_path(root, source_path)

    if not stat.S_ISREG(source_path.lstat().st_mode):
        raise RepairError(“Repair target is not a regular file.”)

    original = source_path.read_bytes()
    original_hash = sha256(original)

    relative = source_path.relative_to(root)
    destination = backup_root / operation_id / relative

    destination.parent.mkdir(parents=True, exist_ok=True)

    if destination.exists() or destination.is_symlink():
        raise RepairError(“Backup destination already exists.”)

    mode = stat.S_IMODE(source_path.stat().st_mode)

    descriptor = os.open(
        destination,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL,
        0o600,
    )

    try:
        with os.fdopen(descriptor, “wb”) as output:
            output.write(original)
            output.flush()
            os.fsync(output.fileno())

        os.chmod(destination, mode)

        if sha256(destination.read_bytes()) != original_hash:
            raise RepairError(“Backup SHA-256 verification failed.”)

    except Exception:
        try:
            destination.unlink(missing_ok=True)
        except OSError:
            pass
        raise

    return destination, original_hash


def atomic_write(
    path: Path,
    root: Path,
    content: bytes,
    expected_original: bytes,
    permissions: int,
) -> None:
    check_path(root, path)

    if not stat.S_ISREG(path.lstat().st_mode):
        raise RepairError(“Target is no longer a regular file.”)

    if path.read_bytes() != expected_original:
        raise RepairError(“Target changed after it was inspected.”)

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

        os.chmod(temporary_path, permissions)

        check_path(root, path)

        if path.read_bytes() != expected_original:
            raise RepairError(“Target changed immediately before replacement.”)

        os.replace(temporary_path, path)
        temporary_path = None

        if sha256(path.read_bytes()) != sha256(content):
            raise RepairError(“Post-write SHA-256 verification failed.”)

        if stat.S_IMODE(path.stat().st_mode) != permissions:
            raise RepairError(“Original file permissions were not preserved.”)

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


def restore_backup(
    target: Path,
    root: Path,
    backup: Path,
    original_hash: str,
    current_bytes: bytes,
    permissions: int,
) -> None:
    backup_bytes = backup.read_bytes()

    if sha256(backup_bytes) != original_hash:
        raise RepairError(“Cannot restore: backup checksum is invalid.”)

    atomic_write(
        target,
        root,
        backup_bytes,
        current_bytes,
        permissions,
    )

    if sha256(target.read_bytes()) != original_hash:
        raise RepairError(“Rollback verification failed.”)


def append_audit_log(
    root: Path,
    audit_path: str,
    record: dict[str, Any],
) -> Path:
    relative = validate_relative_path(
        audit_path,
        “audit_policy.audit_log_path”,
    )

    target = root / relative

    check_path(root, target)

    parent = target.parent

    if not parent.exists():
        parent.mkdir(parents=True, exist_ok=True)

    check_path(root, target)

    if target.exists():
        if not stat.S_ISREG(target.lstat().st_mode):
            raise PolicyError(“Audit log must be a regular file.”)

        if target.stat().st_size > 10 * 1024 * 1024:
            raise PolicyError(
                “Audit log exceeds 10 MB. Rotate it manually before continuing.”
            )

    line = json.dumps(
        record,
        ensure_ascii=False,
        separators=(“,”, “:”),
    ) + “\n”

    descriptor = os.open(
        target,
        os.O_WRONLY | os.O_APPEND | os.O_CREAT,
        0o600,
    )

    try:
        with os.fdopen(descriptor, “a”, encoding=“utf-8”) as output:
            output.write(line)
            output.flush()
            os.fsync(output.fileno())
    except Exception:
        raise

    return target


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Audit and conservatively repair a MedOrbits repository.”
        )
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root. Defaults to the current directory.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Audit without modifying source files. This is the default.”,
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Apply reviewed repairs.”,
    )

    parser.add_argument(
        “—confirm”,
        action=“store_true”,
        help=“Explicit confirmation required with —apply.”,
    )

    parser.add_argument(
        “—reviewed-dry-run”,
        action=“store_true”,
        help=“Confirm that the current proposed changes were reviewed.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return non-zero when findings remain.”,
    )

    parser.add_argument(
        “—normalize-json”,
        action=“store_true”,
        help=“Normalize valid JSON files after backup.”,
    )

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    if args.apply and args.dry_run:
        parser.error(“—apply and —dry-run cannot be combined.”)

    if args.confirm and not args.apply:
        parser.error(“—confirm requires —apply.”)

    if args.reviewed_dry_run and not args.apply:
        parser.error(“—reviewed-dry-run requires —apply.”)

    if args.apply and not args.confirm:
        parser.error(“—apply requires —confirm.”)

    if args.apply and not args.reviewed_dry_run:
        parser.error(“—apply requires —reviewed-dry-run.”)

    try:
        root = validate_root(args.root)
        config = load_config(root)
        policy = get_policy(config)

        enforce_execution_policy(
            root,
            config,
            policy,
            args.apply,
        )

    except (PolicyError, OSError, ValueError, TypeError) as exc:
        print(f”POLICY DENIED: {exc}”, file=sys.stderr)
        return 2

    if args.apply and not args.normalize_json:
        print(
            “No repair operation selected. “
            “Use —normalize-json to request JSON formatting.”
        )
        return 0

    operation_id = timestamp_id()

    findings: list[dict[str, Any]] = []
    changes: list[dict[str, Any]] = []
    repair_errors: list[str] = []

    try:
        files = discover_files(root, policy)
    except (PolicyError, OSError) as exc:
        print(f”AUDIT FAILED: {exc}”, file=sys.stderr)
        return 2

    if len(files) > policy[“maximum_files”]:
        print(
            “POLICY DENIED: Discovered file count exceeds “
            f”maximum_files_per_repair ({policy[‘maximum_files’]}).”,
            file=sys.stderr,
        )
        return 2

    backup_root: Path | None = None

    if args.apply:
        try:
            backup_root = prepare_backup_directory(
                root,
                policy[“backup”],
            )
        except (PolicyError, OSError) as exc:
            print(f”BACKUP SETUP FAILED: {exc}”, file=sys.stderr)
            return 2

    checked = 0

    for path in files:
        try:
            check_path(root, path)

            item_stat = path.lstat()

            if not stat.S_ISREG(item_stat.st_mode):
                continue

            if item_stat.st_size > policy[“maximum_size”]:
                continue

            original_bytes = path.read_bytes()
            source, has_bom, newline = decode_source(original_bytes)

        except (OSError, ValueError, PolicyError) as exc:
            findings.append({
                “file”: str(path),
                “severity”: “error”,
                “message”: str(exc),
            })
            continue

        checked += 1

        for finding in audit_file(path, source):
            findings.append({
                “file”: relative_path(path, root),
                **finding,
            })

        if len(findings) > MAX_AUDIT_FINDINGS:
            repair_errors.append(“Maximum audit finding limit exceeded.”)
            break

        if not args.normalize_json:
            continue

        if path.suffix.lower() not in REPAIR_EXTENSIONS:
            continue

        if path.suffix.lower() not in policy[“extensions”]:
            continue

        if path.name in DEFAULT_PROTECTED_FILES:
            continue

        if path.name.startswith(“.”):
            continue

        try:
            updated_bytes = normalize_json(
                source,
                has_bom,
                newline,
            )
        except (ValueError, json.JSONDecodeError):
            continue

        if updated_bytes == original_bytes:
            continue

        if not args.apply:
            changes.append({
                “file”: relative_path(path, root),
                “reason”: “Would normalize valid JSON formatting.”,
                “status”: “would_change”,
                “before_sha256”: sha256(original_bytes),
                “after_sha256”: sha256(updated_bytes),
            })
            continue

        try:
            if backup_root is None:
                raise RepairError(“Backup directory is unavailable.”)

            if path.stat().st_size > policy[“maximum_size”]:
                raise RepairError(“File exceeds maximum permitted size.”)

            if path.read_bytes() != original_bytes:
                raise RepairError(“File changed after audit.”)

            permissions = stat.S_IMODE(path.stat().st_mode)

            backup_path, original_hash = create_backup(
                path,
                root,
                backup_root,
                operation_id,
            )

            backup_bytes = backup_path.read_bytes()

            if sha256(backup_bytes) != original_hash:
                raise RepairError(“Backup integrity verification failed.”)

            atomic_write(
                path,
                root,
                updated_bytes,
                original_bytes,
                permissions,
            )

            actual_bytes = path.read_bytes()

            if sha256(actual_bytes) != sha256(updated_bytes):
                restore_backup(
                    path,
                    root,
                    backup_path,
                    original_hash,
                    actual_bytes,
                    permissions,
                )
                raise RepairError(
                    “Post-write validation failed; original restored.”
                )

            changes.append({
                “file”: relative_path(path, root),
                “reason”: “Normalized valid JSON formatting.”,
                “status”: “changed”,
                “backup”: str(backup_path),
                “before_sha256”: original_hash,
                “after_sha256”: sha256(actual_bytes),
            })

        except Exception as exc:
            repair_errors.append(
                f”{relative_path(path, root)}: {exc}”
            )
            break

    errors = sum(
        finding[“severity”] == “error”
        for finding in findings
    )

    warnings = sum(
        finding[“severity”] == “warning”
        for finding in findings
    )

    report = {
        “project”: PROJECT_NAME,
        “tool”: SCRIPT_NAME,
        “operation_id”: operation_id,
        “timestamp_utc”: utc_now(),
        “repository”: str(root),
        “mode”: “apply” if args.apply else “dry-run”,
        “files_discovered”: len(files),
        “files_checked”: checked,
        “findings”: findings,
        “errors”: errors,
        “warnings”: warnings,
        “changes”: changes,
        “repair_errors”: repair_errors,
        “safety”: {
            “explicit_allowlist_checked”: True,
            “external_commands_executed”: False,
            “project_scripts_executed”: False,
            “network_access”: False,
            “database_access”: False,
            “deployment”: False,
            “file_deletion”: False,
            “dependency_installation”: False,
            “backup_required”: True,
            “backup_checksum_algorithm”: “sha256”,
            “atomic_replacement”: True,
        },
    }

    audit_record = {
        “event”: “repository_repair_execution”,
        “timestamp_utc”: utc_now(),
        “script”: SCRIPT_NAME,
        “operation_id”: operation_id,
        “mode”: report[“mode”],
        “approved_scripts”: sorted(policy[“approved_scripts”]),
        “modified_paths”: [
            change[“file”]
            for change in changes
            if change[“status”] == “changed”
        ],
        “backup_locations”: [
            change[“backup”]
            for change in changes
            if “backup” in change
        ],
        “backup_checksums”: [
            change[“before_sha256”]
            for change in changes
            if “before_sha256” in change
        ],
        “validation_results”: {
            “errors”: errors,
            “warnings”: warnings,
            “repair_errors”: len(repair_errors),
        },
        “rollback_results”: [],
    }

    audit_target: Path | None = None

    try:
        audit_target = append_audit_log(
            root,
            policy[“audit_path”],
            audit_record,
        )
    except (OSError, PolicyError) as exc:
        print(
            f”AUDIT LOG FAILURE: {exc}”,
            file=sys.stderr,
        )
        return 2

    print(“=“ * 64)
    print(“MEDORBITS REPOSITORY AUDIT AND REPAIR”)
    print(“=“ * 64)
    print(f”Repository:          {root}”)
    print(f”Mode:                {report[‘mode’]}”)
    print(f”Files discovered:    {len(files)}”)
    print(f”Files checked:       {checked}”)
    print(f”Errors:              {errors}”)
    print(f”Warnings:            {warnings}”)
    print(f”Proposed/applied:    {len(changes)}”)
    print(f”Repair errors:       {len(repair_errors)}”)
    print(f”Audit log:           {audit_target}”)

    if args.apply:
        print(“\nRepair operation finished.”)

        if backup_root:
            print(f”Backup directory:    {backup_root}”)
    else:
        print(“\nDRY RUN: Source files were not modified.”)

        if changes:
            print(“\nProposed changes:”)

            for change in changes:
                print(
                    f”  {change[‘file’]} - {change[‘reason’]}”
                )

            print(
                “\nReview the proposed changes before applying.”
            )

            print(
                “The current reviewed-dry-run flag is an explicit “
                “operator acknowledgement; it does not persist or “
                “cryptographically bind a previous dry-run.”
            )

    for finding in findings[:80]:
        print(
            f”[{finding[‘severity’].upper()}] “
            f”{finding[‘file’]}: {finding[‘message’]}”
        )

    for error in repair_errors:
        print(f”[REPAIR ERROR] {error}”, file=sys.stderr)

    if len(findings) > 80:
        print(
            f”{len(findings) - 80} additional findings “
            “were omitted from terminal output.”
        )

    if repair_errors:
        return 2

    if args.strict and (errors or warnings):
        return 1

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
