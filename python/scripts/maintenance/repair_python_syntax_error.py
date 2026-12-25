#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Organization : MedOrbits Global
Component    : Repository Maintenance
Directory    : python/scripts/maintenance/
Filename     : repair_python_syntax_error.py
Version      : 4.0.0
Policy       : SAFE_REPAIR_WITH_VERIFIED_BACKUP
Classification: INTERNAL_MAINTENANCE_TOOL
Encoding     : UTF-8
Line Endings : LF

===============================================================================
1. PURPOSE
===============================================================================

Scan Python source files for syntax errors and safely repair deterministic
encoding and line-ending problems.

The script does not invent or rewrite Python statements to resolve syntax
errors. Unresolved syntax errors are recorded for manual correction.

Supported safe repairs:
    - Remove UTF-8 BOM.
    - Normalize CRLF and CR line endings to LF.
    - Add a missing final newline.

Verification:
    - Parse source using ast.parse().
    - Compare original and repaired SHA-256 checksums.
    - Verify staged files before applying changes.
    - Create and verify backups before replacement.

===============================================================================
2. DIRECTORY AND STORAGE POLICY
===============================================================================

- Repository source files are never edited during dry-run.
- Staging files are stored outside the repository.
- Each execution receives its own staging directory.
- Backups are stored outside the repository.
- Existing source permissions are preserved.
- Symbolic links are not followed.
- .medorbits-local-agent is excluded from discovery and modification.
- No ownership or elevated permission changes are performed.

===============================================================================
3. GIT AND CHANGE POLICY
===============================================================================

- No automatic Git commit.
- No automatic push.
- No automatic merge or branch changes.
- No source modification without --apply.
- Daily automatic application requires --daily-apply.

===============================================================================
4. IMPLEMENTATION RESPONSIBILITY
===============================================================================

This script is responsible for:
    - Python source discovery.
    - Syntax diagnostics.
    - Deterministic safe normalization.
    - Staged validation.
    - Verified backup creation.
    - Controlled application.
    - JSON reporting.
    - Optional daily scheduling.

===============================================================================
5. CHANGE HISTORY
===============================================================================

4.0.0 - Added isolated per-run staging, strict AST validation,
        verified backups, daily scheduling and safer syntax diagnostics.

===============================================================================
END OF FILE HEADER
===============================================================================
"""

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import shlex
import shutil
import stat
import subprocess
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = "4.0.0"

EXCLUDED_DIRS = {
    ".git",
    ".hg",
    ".svn",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "build",
    "dist",
    "site-packages",
    ".medorbits-local-agent",
}

SOURCE_SUFFIXES = {".py"}

DEFAULT_REPORT_NAME = "python_syntax_repair_report.json"
DEFAULT_LOG_NAME = "python_syntax_repair.log"

DAILY_MARKER = "# MEDORBITS_PYTHON_SYNTAX_REPAIR_DAILY"


# =============================================================================
# GENERAL UTILITIES
# =============================================================================

def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)

    return digest.hexdigest()


def is_inside(path: Path, parent: Path) -> bool:
    try:
        path.resolve().relative_to(parent.resolve())
        return True
    except ValueError:
        return False


def ensure_directory(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True)

    if not path.is_dir():
        raise RuntimeError(f"Not a directory: {path}")


def validate_separate_storage(
    repository: Path,
    storage_paths: list[Path],
) -> None:
    repo = repository.resolve()

    for storage in storage_paths:
        resolved = storage.resolve()

        if resolved == repo or is_inside(resolved, repo):
            raise RuntimeError(
                f"Storage directory must be outside repository: {storage}"
            )

        if is_inside(repo, resolved):
            raise RuntimeError(
                f"Storage directory cannot contain repository: {storage}"
            )


def safe_relative_path(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def preserve_mode(source: Path, destination: Path) -> None:
    source_mode = stat.S_IMODE(source.stat().st_mode)
    os.chmod(destination, source_mode)


def write_json_atomic(path: Path, payload: dict[str, Any]) -> None:
    ensure_directory(path.parent)

    temporary = path.with_name(path.name + ".tmp")

    with temporary.open("w", encoding="utf-8", newline="\n") as stream:
        json.dump(
            payload,
            stream,
            indent=2,
            ensure_ascii=False,
        )
        stream.write("\n")
        stream.flush()
        os.fsync(stream.fileno())

    os.replace(temporary, path)


def append_log(path: Path, message: str) -> None:
    ensure_directory(path.parent)

    with path.open("a", encoding="utf-8", newline="\n") as stream:
        stream.write(f"[{utc_now()}] {message}\n")


# =============================================================================
# SOURCE DISCOVERY
# =============================================================================

def discover_python_files(root: Path) -> list[Path]:
    discovered: list[Path] = []

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = [
            directory
            for directory in directories
            if directory not in EXCLUDED_DIRS
            and not (current_path / directory).is_symlink()
        ]

        for filename in filenames:
            path = current_path / filename

            if path.suffix.lower() not in SOURCE_SUFFIXES:
                continue

            if path.is_symlink():
                continue

            if not path.is_file():
                continue

            discovered.append(path)

    return sorted(discovered)


# =============================================================================
# PYTHON SYNTAX DIAGNOSTICS
# =============================================================================

def parse_python(
    source: str,
    filename: str,
) -> dict[str, Any]:
    try:
        ast.parse(
            source,
            filename=filename,
            mode="exec",
            type_comments=True,
        )

        return {
            "valid": True,
            "error_type": None,
            "message": None,
            "line": None,
            "column": None,
            "end_line": None,
            "end_column": None,
        }

    except SyntaxError as error:
        return {
            "valid": False,
            "error_type": type(error).__name__,
            "message": error.msg,
            "line": error.lineno,
            "column": error.offset,
            "end_line": error.end_lineno,
            "end_column": error.end_offset,
            "source_line": error.text.rstrip("\r\n")
            if error.text
            else None,
        }

    except (ValueError, TypeError, MemoryError) as error:
        return {
            "valid": False,
            "error_type": type(error).__name__,
            "message": str(error),
            "line": None,
            "column": None,
            "end_line": None,
            "end_column": None,
        }


# =============================================================================
# DETERMINISTIC SAFE REPAIRS
# =============================================================================

def normalize_source(original: bytes) -> tuple[bytes, list[str]]:
    repaired = original
    actions: list[str] = []

    if repaired.startswith(b"\xef\xbb\xbf"):
        repaired = repaired[3:]
        actions.append("removed_utf8_bom")

    try:
        text = repaired.decode("utf-8")
    except UnicodeDecodeError:
        return original, ["utf8_decode_failed"]

    if "\r\n" in text or "\r" in text:
        text = text.replace("\r\n", "\n").replace("\r", "\n")
        actions.append("normalized_line_endings")

    if text and not text.endswith("\n"):
        text += "\n"
        actions.append("added_final_newline")

    normalized = text.encode("utf-8")

    return normalized, actions


# =============================================================================
# WORKING COPY
# =============================================================================

def create_run_directory(work_root: Path) -> Path:
    ensure_directory(work_root)

    if work_root.is_symlink():
        raise RuntimeError("Working directory cannot be a symbolic link.")

    run_directory = tempfile.mkdtemp(
        prefix="python-syntax-repair-",
        dir=str(work_root),
    )

    return Path(run_directory)


def stage_file(
    source: Path,
    repository: Path,
    run_directory: Path,
    content: bytes,
) -> Path:
    relative = source.relative_to(repository)
    destination = run_directory / "staged" / relative

    ensure_directory(destination.parent)

    with destination.open("xb") as stream:
        stream.write(content)
        stream.flush()
        os.fsync(stream.fileno())

    preserve_mode(source, destination)

    return destination


# =============================================================================
# VERIFIED BACKUPS
# =============================================================================

def create_verified_backup(
    source: Path,
    repository: Path,
    backup_root: Path,
    run_id: str,
) -> Path:
    relative = source.relative_to(repository)

    destination = (
        backup_root
        / run_id
        / relative
    )

    ensure_directory(destination.parent)

    if destination.exists():
        raise RuntimeError(
            f"Backup destination already exists: {destination}"
        )

    shutil.copy2(source, destination)

    original_hash = sha256_file(source)
    backup_hash = sha256_file(destination)

    if original_hash != backup_hash:
        destination.unlink(missing_ok=True)
        raise RuntimeError(
            f"Backup verification failed: {source}"
        )

    return destination


# =============================================================================
# FILE ANALYSIS
# =============================================================================

def analyze_file(
    source: Path,
    repository: Path,
    run_directory: Path,
    apply_changes: bool,
) -> dict[str, Any]:

    result: dict[str, Any] = {
        "path": safe_relative_path(source, repository),
        "status": "pending",
        "original_sha256": None,
        "repaired_sha256": None,
        "actions": [],
        "original_syntax": None,
        "repaired_syntax": None,
        "staged_path": None,
        "error": None,
    }

    try:
        original = source.read_bytes()
        original_hash = sha256_bytes(original)

        result["original_sha256"] = original_hash

        try:
            original_text = original.decode("utf-8-sig")
        except UnicodeDecodeError as error:
            result["status"] = "encoding_error"
            result["error"] = str(error)
            return result

        original_syntax = parse_python(
            original_text,
            result["path"],
        )

        result["original_syntax"] = original_syntax

        normalized, actions = normalize_source(original)

        if "utf8_decode_failed" in actions:
            result["status"] = "encoding_error"
            result["error"] = "Source is not valid UTF-8."
            return result

        normalized_text = normalized.decode("utf-8")

        repaired_syntax = parse_python(
            normalized_text,
            result["path"],
        )

        result["repaired_syntax"] = repaired_syntax
        result["actions"] = actions
        result["repaired_sha256"] = sha256_bytes(normalized)

        if not repaired_syntax["valid"]:
            result["status"] = "syntax_error"
            return result

        if not actions:
            result["status"] = (
                "valid"
                if original_syntax["valid"]
                else "normalized_valid"
            )
            return result

        staged = stage_file(
            source,
            repository,
            run_directory,
            normalized,
        )

        staged_text = staged.read_text(encoding="utf-8")

        staged_syntax = parse_python(
            staged_text,
            result["path"],
        )

        if not staged_syntax["valid"]:
            result["status"] = "staging_validation_failed"
            return result

        result["staged_path"] = str(staged)
        result["status"] = (
            "ready_to_apply"
            if apply_changes
            else "dry_run_repair_available"
        )

        return result

    except (OSError, RuntimeError, ValueError) as error:
        result["status"] = "error"
        result["error"] = str(error)
        return result


# =============================================================================
# CONTROLLED APPLICATION
# =============================================================================

def apply_repair(
    source: Path,
    repository: Path,
    staged_path: Path,
    backup_root: Path,
    run_id: str,
    expected_original_hash: str,
) -> dict[str, Any]:

    result: dict[str, Any] = {
        "applied": False,
        "backup": None,
        "error": None,
    }

    try:
        if not staged_path.is_file():
            raise RuntimeError("Staged source file is missing.")

        current_hash = sha256_file(source)

        if current_hash != expected_original_hash:
            raise RuntimeError(
                "Source changed after analysis. Refusing to overwrite."
            )

        staged_hash = sha256_file(staged_path)

        staged_text = staged_path.read_text(encoding="utf-8")

        if not parse_python(staged_text, str(source))["valid"]:
            raise RuntimeError(
                "Staged source failed Python syntax validation."
            )

        backup = create_verified_backup(
            source,
            repository,
            backup_root,
            run_id,
        )

        result["backup"] = str(backup)

        if sha256_file(backup) != expected_original_hash:
            raise RuntimeError("Backup hash does not match original source.")

        temporary = source.with_name(
            source.name + f".medorbits-{run_id}.tmp"
        )

        if temporary.exists():
            raise RuntimeError(
                f"Temporary file already exists: {temporary}"
            )

        shutil.copy2(staged_path, temporary)

        if sha256_file(temporary) != staged_hash:
            temporary.unlink(missing_ok=True)
            raise RuntimeError("Temporary replacement hash mismatch.")

        preserve_mode(source, temporary)

        # Check source one final time before replacement.
        if sha256_file(source) != expected_original_hash:
            temporary.unlink(missing_ok=True)
            raise RuntimeError(
                "Source changed before replacement. Refusing to apply."
            )

        os.replace(temporary, source)

        if sha256_file(source) != staged_hash:
            raise RuntimeError(
                "Post-replacement verification failed."
            )

        result["applied"] = True

    except (OSError, RuntimeError, ValueError) as error:
        result["error"] = str(error)

    return result


# =============================================================================
# DAILY SCHEDULING
# =============================================================================

def build_daily_command(
    script_path: Path,
    repository: Path,
    work_root: Path,
    backup_root: Path,
    report_path: Path,
    log_path: Path,
    daily_apply: bool,
) -> str:

    command = [
        sys.executable,
        str(script_path),
        "--root",
        str(repository),
        "--work-dir",
        str(work_root),
        "--backup-dir",
        str(backup_root),
        "--report",
        str(report_path),
        "--log",
        str(log_path),
    ]

    if daily_apply:
        command.append("--apply")

    return " ".join(shlex.quote(item) for item in command)


def install_daily_schedule(
    command: str,
    hour: int,
    minute: int,
) -> None:

    if os.name != "posix":
        raise RuntimeError(
            "Automatic scheduling currently supports Unix-like systems."
        )

    if not shutil.which("crontab"):
        raise RuntimeError("crontab executable was not found.")

    existing = subprocess.run(
        ["crontab", "-l"],
        capture_output=True,
        text=True,
        check=False,
    )

    if existing.returncode not in (0, 1):
        raise RuntimeError(
            existing.stderr.strip() or "Unable to read crontab."
        )

    lines = [
        line
        for line in existing.stdout.splitlines()
        if DAILY_MARKER not in line
    ]

    schedule = (
        f"{minute} {hour} * * * "
        f"{command} >> /dev/null 2>&1 "
        f"{DAILY_MARKER}"
    )

    lines.append(schedule)

    subprocess.run(
        ["crontab", "-"],
        input="\n".join(lines) + "\n",
        text=True,
        check=True,
    )


def remove_daily_schedule() -> None:
    if os.name != "posix":
        raise RuntimeError(
            "Automatic scheduling currently supports Unix-like systems."
        )

    existing = subprocess.run(
        ["crontab", "-l"],
        capture_output=True,
        text=True,
        check=False,
    )

    if existing.returncode not in (0, 1):
        raise RuntimeError("Unable to read crontab.")

    lines = [
        line
        for line in existing.stdout.splitlines()
        if DAILY_MARKER not in line
    ]

    subprocess.run(
        ["crontab", "-"],
        input=(
            "\n".join(lines) + "\n"
            if lines
            else ""
        ),
        text=True,
        check=True,
    )


# =============================================================================
# MAIN EXECUTION
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Safely diagnose and repair deterministic Python source "
            "encoding and line-ending issues."
        )
    )

    parser.add_argument(
        "--root",
        type=Path,
        help="Repository root directory.",
    )

    parser.add_argument(
        "--work-dir",
        type=Path,
        help="External staging directory.",
    )

    parser.add_argument(
        "--backup-dir",
        type=Path,
        help="External verified backup directory.",
    )

    parser.add_argument(
        "--report",
        type=Path,
        help="JSON report destination.",
    )

    parser.add_argument(
        "--log",
        type=Path,
        help="Log file destination.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply validated deterministic repairs.",
    )

    parser.add_argument(
        "--install-daily",
        action="store_true",
        help="Install daily user-level cron schedule.",
    )

    parser.add_argument(
        "--daily-apply",
        action="store_true",
        help="Allow scheduled executions to apply safe repairs.",
    )

    parser.add_argument(
        "--remove-daily",
        action="store_true",
        help="Remove this script's daily cron entry.",
    )

    parser.add_argument(
        "--hour",
        type=int,
        default=2,
        help="Daily schedule hour, 0-23. Default: 2.",
    )

    parser.add_argument(
        "--minute",
        type=int,
        default=0,
        help="Daily schedule minute, 0-59. Default: 0.",
    )

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    # Schedule removal does not require repository paths.
    if args.remove_daily:
        try:
            remove_daily_schedule()
            print("Daily Python syntax repair schedule removed.")
            return 0
        except Exception as error:
            print(f"Schedule removal failed: {error}", file=sys.stderr)
            return 1

    required = {
        "--root": args.root,
        "--work-dir": args.work_dir,
        "--backup-dir": args.backup_dir,
        "--report": args.report,
        "--log": args.log,
    }

    missing = [
        name
        for name, value in required.items()
        if value is None
    ]

    if missing:
        parser.error(
            "Required arguments missing: " + ", ".join(missing)
        )

    repository = args.root.resolve()
    work_root = args.work_dir.resolve()
    backup_root = args.backup_dir.resolve()
    report_path = args.report.resolve()
    log_path = args.log.resolve()

    if not repository.is_dir():
        print(
            f"Repository directory does not exist: {repository}",
            file=sys.stderr,
        )
        return 1

    if repository.is_symlink():
        print(
            "Repository root cannot be a symbolic link.",
            file=sys.stderr,
        )
        return 1

    try:
        validate_separate_storage(
            repository,
            [
                work_root,
                backup_root,
            ],
        )

        if args.install_daily:
            if not 0 <= args.hour <= 23:
                raise ValueError("Hour must be between 0 and 23.")

            if not 0 <= args.minute <= 59:
                raise ValueError("Minute must be between 0 and 59.")

            script_path = Path(__file__).resolve()

            command = build_daily_command(
                script_path,
                repository,
                work_root,
                backup_root,
                report_path,
                log_path,
                args.daily_apply,
            )

            install_daily_schedule(
                command,
                args.hour,
                args.minute,
            )

            print("Daily schedule installed.")
            print(
                "Mode:",
                "automatic safe repair"
                if args.daily_apply
                else "diagnostic and dry-run",
            )
            return 0

        ensure_directory(work_root)
        ensure_directory(backup_root)

        run_directory = create_run_directory(work_root)

        run_id = datetime.now(timezone.utc).strftime(
            "%Y%m%dT%H%M%SZ"
        )

        files = discover_python_files(repository)

        report: dict[str, Any] = {
            "tool": "repair_python_syntax_error",
            "version": VERSION,
            "timestamp_utc": utc_now(),
            "repository": str(repository),
            "run_directory": str(run_directory),
            "mode": "apply" if args.apply else "dry-run",
            "total_files": len(files),
            "summary": {},
            "files": [],
        }

        counts: dict[str, int] = {}

        append_log(
            log_path,
            f"Started Python syntax scan: {repository}",
        )

        for source in files:
            item = analyze_file(
                source,
                repository,
                run_directory,
                args.apply,
            )

            if (
                args.apply
                and item["status"] == "ready_to_apply"
                and item["staged_path"]
            ):
                applied = apply_repair(
                    source=source,
                    repository=repository,
                    staged_path=Path(item["staged_path"]),
                    backup_root=backup_root,
                    run_id=run_id,
                    expected_original_hash=item["original_sha256"],
                )

                item["application"] = applied

                if applied["applied"]:
                    item["status"] = "repaired"
                else:
                    item["status"] = "apply_failed"
                    item["error"] = applied["error"]

            status = item["status"]
            counts[status] = counts.get(status, 0) + 1

            append_log(
                log_path,
                f"{status}: {item['path']}",
            )

            report["files"].append(item)

        report["summary"] = counts

        report["syntax_errors"] = sum(
            1
            for item in report["files"]
            if item["status"] == "syntax_error"
        )

        report["unresolved_errors"] = sum(
            1
            for item in report["files"]
            if item["status"] in {
                "syntax_error",
                "encoding_error",
                "error",
                "apply_failed",
                "staging_validation_failed",
            }
        )

        report["completed_at_utc"] = utc_now()

        write_json_atomic(report_path, report)

        append_log(
            log_path,
            (
                f"Completed. Files={len(files)}, "
                f"unresolved={report['unresolved_errors']}"
            ),
        )

        print("=" * 72)
        print("MEDORBITS PYTHON SYNTAX REPAIR")
        print("=" * 72)
        print(f"Version       : {VERSION}")
        print(f"Repository    : {repository}")
        print(f"Files scanned : {len(files)}")
        print(f"Mode          : {report['mode']}")
        print(f"Report        : {report_path}")
        print(f"Staging       : {run_directory}")
        print("-" * 72)

        for status, count in sorted(counts.items()):
            print(f"{status:30} {count}")

        print("-" * 72)
        print(
            f"Unresolved errors: {report['unresolved_errors']}"
        )
        print("=" * 72)

        return 2 if report["unresolved_errors"] else 0

    except Exception as error:
        print(
            f"Execution failed: {error}",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# =============================================================================
