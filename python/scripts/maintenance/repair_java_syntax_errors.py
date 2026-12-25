#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
Component      : Java Repository Maintenance
Directory      : /python/scripts/maintenance/
Filename       : repair_java_syntax_errors.py
Version        : 3.0.0
Policy         : Isolated working-copy repair; verified authorized commits
Classification : Internal Repository Maintenance Utility
Encoding       : UTF-8
Line Endings   : LF
===============================================================================

1. PURPOSE
   Audit Java source files, detect compiler diagnostics, and safely repair
   deterministic source-file formatting defects using an isolated working copy.

2. AUTOMATED OPERATIONS
   - Discover .java files recursively.
   - Validate UTF-8 encoding.
   - Detect NUL bytes and invalid source encoding.
   - Remove UTF-8 BOM markers.
   - Normalize CRLF and CR line endings to LF.
   - Ensure a final newline.
   - Detect unresolved merge-conflict markers.
   - Optionally run javac diagnostics without annotation processing.
   - Stage repaired files outside the repository.
   - Verify staged and original file checksums.
   - Create verified backups before authorized commits.
   - Preserve original permission bits.
   - Generate JSON reports and JSONL execution history.
   - Support daily user-level cron checks.

3. SECURITY AND PERMISSION POLICY
   - Dry-run is the default.
   - Original files are not modified during staging.
   - --apply is required to commit repairs.
   - Working-copy and backup directories must be outside the repository.
   - Existing permission bits are preserved.
   - No ownership changes, privilege escalation or chmod 777.
   - Symlinks are rejected or excluded.
   - No network access or dependency installation.
   - Java annotation processors are disabled during compiler diagnostics.
   - No automatic Java logic, imports, declarations or expressions rewriting.
   - .medorbits-local-agent is excluded.

4. IMPLEMENTATION RESPONSIBILITY
   This utility performs deterministic encoding and line-ending repairs.
   javac diagnostics are reported, not automatically rewritten.
   Compiler failures may include missing dependencies, classpath problems,
   incompatible JDK versions or genuine syntax errors.

5. CHANGE HISTORY
   3.0.0 - Added isolated Java source repair, optional compiler diagnostics,
           verified backups, permission preservation and daily scheduling.

===============================================================================
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


APPLICATION_NAME = "MedOrbits Java Syntax Maintenance"
APPLICATION_VERSION = "3.0.0"

JAVA_EXTENSION = ".java"
MAX_FILE_SIZE = 32 * 1024 * 1024
MAX_FILES = 100_000
COMPILER_TIMEOUT_SECONDS = 120

EXCLUDED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    ".idea",
    ".vscode",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".venv",
    "venv",
    "node_modules",
    "target",
    "build",
    "out",
    "dist",
    ".gradle",
    ".mvn",
    ".medorbits-local-agent",
}

CONFLICT_MARKERS = (
    "<<<<<<< ",
    "=======",
    ">>>>>>> ",
)

CRON_MARKER = "# MEDORBITS_JAVA_MAINTENANCE"


class JavaRepairError(Exception):
    """Base exception for Java maintenance failures."""


class ValidationError(JavaRepairError):
    """Raised when a file or repository fails validation."""


class BackupError(JavaRepairError):
    """Raised when backup creation or verification fails."""


@dataclass
class CompilerDiagnostic:
    available: bool = False
    executable: str | None = None
    returncode: int | None = None
    status: str = "not-run"
    stdout: str = ""
    stderr: str = ""
    message: str = ""


@dataclass
class FileResult:
    path: str
    status: str = "unchanged"
    original_sha256: str | None = None
    working_sha256: str | None = None
    committed_sha256: str | None = None
    fixes: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    permission_mode: str | None = None
    backup_path: str | None = None
    compiler: CompilerDiagnostic = field(
        default_factory=CompilerDiagnostic
    )


@dataclass
class Statistics:
    discovered: int = 0
    staged: int = 0
    changed: int = 0
    unchanged: int = 0
    committed: int = 0
    skipped: int = 0
    failed: int = 0
    compiler_errors: int = 0
    warnings: int = 0
    results: list[FileResult] = field(default_factory=list)

    def add(self, result: FileResult) -> None:
        self.results.append(result)

        if result.status == "changed":
            self.changed += 1
        elif result.status == "unchanged":
            self.unchanged += 1
        elif result.status == "committed":
            self.committed += 1
        elif result.status == "skipped":
            self.skipped += 1
        elif result.status == "failed":
            self.failed += 1

        if result.compiler.status == "failed":
            self.compiler_errors += 1

        self.warnings += len(result.warnings)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as stream:
        while True:
            chunk = stream.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)

    return digest.hexdigest()


def absolute_path(path: Path) -> Path:
    return Path(os.path.abspath(path))


def reject_symlink_components(path: Path) -> None:
    path = absolute_path(path)
    current = Path(path.anchor)

    for component in path.parts[1:]:
        current = current / component

        try:
            metadata = os.lstat(current)
        except FileNotFoundError:
            continue

        if stat.S_ISLNK(metadata.st_mode):
            raise ValidationError(
                f"Symlink path component is not permitted: {current}"
            )


def is_within(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def validate_repository_root(path: Path) -> Path:
    path = absolute_path(path)
    reject_symlink_components(path)

    if not path.exists() or not path.is_dir():
        raise ValidationError(
            f"Repository root does not exist or is invalid: {path}"
        )

    return path


def validate_external_directory(
    root: Path,
    path: Path,
    label: str,
) -> Path:
    path = absolute_path(path)
    reject_symlink_components(path)

    if is_within(path, root):
        raise ValidationError(
            f"{label} must be outside the repository root."
        )

    if is_within(root, path):
        raise ValidationError(
            f"Repository root cannot be inside the {label}."
        )

    return path


def ensure_directory(path: Path) -> None:
    reject_symlink_components(path)

    if path.exists():
        if not path.is_dir():
            raise ValidationError(
                f"Expected a directory: {path}"
            )
        return

    path.mkdir(parents=True, exist_ok=True)
    reject_symlink_components(path)


def discover_java_files(root: Path) -> list[Path]:
    files: list[Path] = []

    for current_root, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current = Path(current_root)
        safe_directories: list[str] = []

        for name in directories:
            if name in EXCLUDED_DIRECTORIES:
                continue

            candidate = current / name

            try:
                metadata = os.lstat(candidate)
            except OSError:
                continue

            if stat.S_ISDIR(metadata.st_mode):
                safe_directories.append(name)

        directories[:] = safe_directories

        for filename in filenames:
            candidate = current / filename

            if candidate.suffix.lower() != JAVA_EXTENSION:
                continue

            try:
                metadata = os.lstat(candidate)
            except OSError:
                continue

            if stat.S_ISREG(metadata.st_mode):
                files.append(candidate)

            if len(files) > MAX_FILES:
                raise ValidationError(
                    f"Java file discovery exceeded {MAX_FILES} files."
                )

    return sorted(files)


def read_java_file(
    path: Path,
) -> tuple[bytes, str, os.stat_result]:
    reject_symlink_components(path)

    metadata = os.lstat(path)

    if stat.S_ISLNK(metadata.st_mode):
        raise ValidationError("Symlink files are not permitted.")

    if not stat.S_ISREG(metadata.st_mode):
        raise ValidationError("Target is not a regular file.")

    if metadata.st_size > MAX_FILE_SIZE:
        raise ValidationError(
            f"File exceeds maximum size of {MAX_FILE_SIZE} bytes."
        )

    if not (
        metadata.st_mode
        & (stat.S_IRUSR | stat.S_IRGRP | stat.S_IROTH)
    ):
        raise ValidationError("File has no read permission bits.")

    raw = path.read_bytes()

    if b"\x00" in raw:
        raise ValidationError(
            "NUL byte detected; file may be binary or corrupted."
        )

    try:
        content = raw.decode("utf-8", errors="strict")
    except UnicodeDecodeError as exc:
        raise ValidationError(
            f"Invalid UTF-8 at byte offset {exc.start}."
        ) from exc

    return raw, content, metadata


def repair_safe_formatting(
    content: str,
) -> tuple[str, list[str]]:
    """
    Repair only deterministic formatting defects.

    Trailing whitespace is deliberately retained because whitespace inside
    Java text blocks can be semantically significant.
    """
    repaired = content
    fixes: list[str] = []

    if repaired.startswith("\ufeff"):
        repaired = repaired[1:]
        fixes.append("Removed UTF-8 BOM.")

    if "\r\n" in repaired or "\r" in repaired:
        repaired = repaired.replace("\r\n", "\n").replace("\r", "\n")
        fixes.append("Normalized line endings to LF.")

    if repaired and not repaired.endswith("\n"):
        repaired += "\n"
        fixes.append("Added final newline.")

    return repaired, fixes


def inspect_source(content: str) -> list[str]:
    warnings: list[str] = []

    for marker in CONFLICT_MARKERS:
        if any(line.startswith(marker) for line in content.splitlines()):
            warnings.append(
                "Possible unresolved merge-conflict marker detected."
            )
            break

    if not content.strip():
        warnings.append("Java source file is empty.")

    return warnings


def find_javac() -> str | None:
    return shutil.which("javac")


def run_javac_diagnostics(
    javac: str,
    staged_file: Path,
    output_directory: Path,
) -> CompilerDiagnostic:
    """
    Run javac against a staged source file.

    Annotation processing is disabled. Compiler output is diagnostic only:
    it does not trigger automatic source rewriting.
    """
    diagnostic = CompilerDiagnostic(
        available=True,
        executable=javac,
    )

    ensure_directory(output_directory)

    command = [
        javac,
        "-proc:none",
        "-implicit:none",
        "-sourcepath",
        "",
        "-d",
        str(output_directory),
        str(staged_file),
    ]

    try:
        completed = subprocess.run(
            command,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=COMPILER_TIMEOUT_SECONDS,
            shell=False,
            check=False,
        )

        diagnostic.returncode = completed.returncode
        diagnostic.stdout = completed.stdout.strip()
        diagnostic.stderr = completed.stderr.strip()

        if completed.returncode == 0:
            diagnostic.status = "passed"
            diagnostic.message = "javac completed without reported errors."
        else:
            diagnostic.status = "failed"
            diagnostic.message = (
                "javac reported errors. Review diagnostics; errors may "
                "include missing dependencies or classpath configuration."
            )

    except subprocess.TimeoutExpired:
        diagnostic.status = "timeout"
        diagnostic.message = (
            f"javac exceeded {COMPILER_TIMEOUT_SECONDS} seconds."
        )

    except OSError as exc:
        diagnostic.status = "failed"
        diagnostic.message = f"Could not execute javac: {exc}"

    return diagnostic


def create_verified_file(
    target: Path,
    payload: bytes,
    mode: int,
) -> None:
    reject_symlink_components(target)
    ensure_directory(target.parent)

    if target.exists():
        raise ValidationError(
            f"Destination already exists: {target}"
        )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{target.name}.",
        suffix=".stage.tmp",
        dir=str(target.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        os.chmod(temporary, mode)

        if sha256_file(temporary) != sha256_bytes(payload):
            raise JavaRepairError(
                "Temporary file checksum verification failed."
            )

        os.link(temporary, target)
        temporary.unlink()

        if sha256_file(target) != sha256_bytes(payload):
            raise JavaRepairError(
                "Final file checksum verification failed."
            )

    finally:
        temporary.unlink(missing_ok=True)


def create_backup(
    original: Path,
    backup: Path,
    expected_hash: str,
    original_mode: int,
) -> None:
    reject_symlink_components(backup)
    ensure_directory(backup.parent)

    if backup.exists():
        raise BackupError(
            f"Backup already exists; refusing overwrite: {backup}"
        )

    if sha256_file(original) != expected_hash:
        raise BackupError(
            "Original source changed before backup creation."
        )

    payload = original.read_bytes()

    if sha256_bytes(payload) != expected_hash:
        raise BackupError("Original source checksum mismatch.")

    create_verified_file(
        target=backup,
        payload=payload,
        mode=original_mode,
    )

    if sha256_file(backup) != expected_hash:
        raise BackupError("Backup checksum verification failed.")


def commit_staged_file(
    original: Path,
    staged: Path,
    backup: Path,
    original_hash: str,
    staged_hash: str,
    original_mode: int,
) -> None:
    reject_symlink_components(original)
    reject_symlink_components(staged)

    metadata = os.lstat(original)

    if not stat.S_ISREG(metadata.st_mode):
        raise ValidationError("Original is no longer a regular file.")

    if not (
        metadata.st_mode
        & (stat.S_IWUSR | stat.S_IWGRP | stat.S_IWOTH)
    ):
        raise ValidationError(
            "Original has no write permission bits."
        )

    if sha256_file(original) != original_hash:
        raise ValidationError(
            "Original changed after working-copy staging."
        )

    if sha256_file(staged) != staged_hash:
        raise ValidationError(
            "Staged file changed after verification."
        )

    payload = staged.read_bytes()

    create_backup(
        original=original,
        backup=backup,
        expected_hash=original_hash,
        original_mode=original_mode,
    )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{original.name}.",
        suffix=".commit.tmp",
        dir=str(original.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        os.chmod(temporary, original_mode)

        if sha256_file(temporary) != staged_hash:
            raise JavaRepairError(
                "Commit temporary checksum mismatch."
            )

        if sha256_file(original) != original_hash:
            raise ValidationError(
                "Original changed immediately before commit."
            )

        os.replace(temporary, original)

        if sha256_file(original) != staged_hash:
            raise JavaRepairError(
                "Post-commit checksum verification failed."
            )

        if sha256_file(backup) != original_hash:
            raise BackupError(
                "Backup integrity verification failed after commit."
            )

    finally:
        temporary.unlink(missing_ok=True)


def process_file(
    original: Path,
    staged: Path,
    root: Path,
    compiler: str | None,
    compiler_output_root: Path,
) -> tuple[FileResult, int]:
    result = FileResult(
        path=str(original.relative_to(root))
    )

    original_mode = 0

    try:
        raw, content, metadata = read_java_file(original)
        original_mode = stat.S_IMODE(metadata.st_mode)

        result.original_sha256 = sha256_bytes(raw)
        result.permission_mode = stat.filemode(metadata.st_mode)
        result.warnings = inspect_source(content)

        repaired, fixes = repair_safe_formatting(content)
        payload = repaired.encode("utf-8")

        result.fixes = fixes
        result.working_sha256 = sha256_bytes(payload)

        create_verified_file(
            target=staged,
            payload=payload,
            mode=original_mode,
        )

        if compiler:
            compiler_output = (
                compiler_output_root
                / hashlib.sha256(
                    str(original.relative_to(root)).encode("utf-8")
                ).hexdigest()[:16]
            )

            result.compiler = run_javac_diagnostics(
                javac=compiler,
                staged_file=staged,
                output_directory=compiler_output,
            )
        else:
            result.compiler.message = (
                "javac unavailable; compiler diagnostics were not run."
            )

        result.status = (
            "changed" if payload != raw else "unchanged"
        )

    except Exception as exc:
        result.status = "failed"
        result.errors.append(
            f"{type(exc).__name__}: {exc}"
        )

    return result, original_mode


def create_report(
    root: Path,
    work_root: Path,
    backup_root: Path | None,
    statistics: Statistics,
    apply: bool,
    compiler: str | None,
) -> dict[str, Any]:
    return {
        "application": APPLICATION_NAME,
        "version": APPLICATION_VERSION,
        "timestamp_utc": utc_now(),
        "repository_root": str(root),
        "working_copy": str(work_root),
        "backup_directory": str(backup_root) if backup_root else None,
        "mode": "apply" if apply else "dry-run",
        "compiler": compiler,
        "statistics": {
            "discovered": statistics.discovered,
            "staged": statistics.staged,
            "changed": statistics.changed,
            "unchanged": statistics.unchanged,
            "committed": statistics.committed,
            "skipped": statistics.skipped,
            "failed": statistics.failed,
            "compiler_errors": statistics.compiler_errors,
            "warnings": statistics.warnings,
        },
        "files": [asdict(item) for item in statistics.results],
    }


def write_report(report: dict[str, Any], path: Path) -> None:
    path = absolute_path(path)
    reject_symlink_components(path)
    ensure_directory(path.parent)

    payload = (
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
            sort_keys=True,
        )
        + "\n"
    ).encode("utf-8")

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{path.name}.",
        suffix=".tmp",
        dir=str(path.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        os.replace(temporary, path)

    finally:
        temporary.unlink(missing_ok=True)


def append_history(path: Path, report: dict[str, Any]) -> None:
    path = absolute_path(path)
    reject_symlink_components(path)
    ensure_directory(path.parent)

    descriptor = os.open(
        path,
        os.O_CREAT | os.O_APPEND | os.O_WRONLY,
        0o600,
    )

    try:
        payload = (
            json.dumps(
                report,
                ensure_ascii=False,
                sort_keys=True,
            )
            + "\n"
        ).encode("utf-8")

        os.write(descriptor, payload)
        os.fsync(descriptor)

    finally:
        os.close(descriptor)


def read_crontab() -> str:
    executable = shutil.which("crontab")

    if not executable:
        raise ValidationError(
            "crontab is unavailable on this operating system."
        )

    result = subprocess.run(
        [executable, "-l"],
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
        check=False,
    )

    if result.returncode != 0:
        if "no crontab" in result.stderr.lower():
            return ""

        raise ValidationError(
            f"Could not read user crontab: {result.stderr.strip()}"
        )

    return result.stdout


def install_daily_schedule(
    script: Path,
    root: Path,
    work_root: Path,
    backup_root: Path,
    hour: int,
    minute: int,
    apply: bool,
    compiler_check: bool,
    log_path: Path,
) -> None:
    if not 0 <= hour <= 23:
        raise ValidationError("Hour must be between 0 and 23.")

    if not 0 <= minute <= 59:
        raise ValidationError("Minute must be between 0 and 59.")

    executable = shutil.which("crontab")

    if not executable:
        raise ValidationError("crontab command not found.")

    existing = read_crontab()

    if CRON_MARKER in existing:
        raise ValidationError(
            "A MedOrbits Java maintenance schedule already exists."
        )

    command = [
        str(Path(sys.executable).resolve(strict=True)),
        str(script.resolve(strict=True)),
        "--root",
        str(root.resolve(strict=True)),
        "--work-dir",
        str(work_root),
        "--backup-dir",
        str(backup_root),
        "--log",
        str(log_path),
    ]

    if apply:
        command.append("--apply")

    if compiler_check:
        command.append("--check-compiler")

    shell_command = " ".join(
        "'" + value.replace("'", "'\\''") + "'"
        for value in command
    )

    entry = (
        f"{minute} {hour} * * * {shell_command} "
        f"{CRON_MARKER}"
    )

    updated = existing.rstrip("\n")

    if updated:
        updated += "\n"

    updated += entry + "\n"

    result = subprocess.run(
        [executable, "-"],
        input=updated,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
        check=False,
    )

    if result.returncode != 0:
        raise ValidationError(
            f"Could not install daily schedule: {result.stderr.strip()}"
        )


def remove_daily_schedule() -> None:
    executable = shutil.which("crontab")

    if not executable:
        raise ValidationError("crontab command not found.")

    existing = read_crontab()

    updated = "\n".join(
        line
        for line in existing.splitlines()
        if CRON_MARKER not in line
    )

    if updated:
        updated += "\n"

    result = subprocess.run(
        [executable, "-"],
        input=updated,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
        check=False,
    )

    if result.returncode != 0:
        raise ValidationError(
            f"Could not remove schedule: {result.stderr.strip()}"
        )


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Audit and safely repair Java source files through working copies."
        )
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--work-dir",
        required=True,
        help="Empty working-copy directory outside the repository.",
    )

    parser.add_argument(
        "--backup-dir",
        help="Backup directory outside the repository.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Commit verified working-copy formatting repairs.",
    )

    parser.add_argument(
        "--check-compiler",
        action="store_true",
        help="Run javac diagnostics on staged files.",
    )

    parser.add_argument(
        "--report",
        help="JSON report destination.",
    )

    parser.add_argument(
        "--log",
        help="JSONL execution history destination.",
    )

    parser.add_argument(
        "--install-daily",
        action="store_true",
        help="Install a daily user-level cron schedule.",
    )

    parser.add_argument(
        "--daily-apply",
        action="store_true",
        help="Authorize daily deterministic formatting repairs.",
    )

    parser.add_argument(
        "--hour",
        type=int,
        default=3,
        help="Daily schedule hour in local machine time.",
    )

    parser.add_argument(
        "--minute",
        type=int,
        default=15,
        help="Daily schedule minute.",
    )

    parser.add_argument(
        "--remove-daily",
        action="store_true",
        help="Remove the daily Java maintenance schedule.",
    )

    return parser.parse_args()


def main() -> int:
    arguments = parse_arguments()

    try:
        root = validate_repository_root(Path(arguments.root))

        work_root = validate_external_directory(
            root,
            Path(arguments.work_dir),
            "Working-copy directory",
        )

        backup_root: Path | None = None

        if arguments.backup_dir:
            backup_root = validate_external_directory(
                root,
                Path(arguments.backup_dir),
                "Backup directory",
            )

            if backup_root == work_root:
                raise ValidationError(
                    "Working-copy and backup directories must differ."
                )

        if arguments.apply and backup_root is None:
            raise ValidationError(
                "--backup-dir is required with --apply."
            )

        if arguments.install_daily:
            if backup_root is None:
                raise ValidationError(
                    "--backup-dir is required for daily scheduling."
                )

            install_daily_schedule(
                script=Path(__file__),
                root=root,
                work_root=work_root,
                backup_root=backup_root,
                hour=arguments.hour,
                minute=arguments.minute,
                apply=arguments.daily_apply,
                compiler_check=arguments.check_compiler,
                log_path=(
                    Path(arguments.log)
                    if arguments.log
                    else Path.home()
                    / ".medorbits"
                    / "java-maintenance-history.jsonl"
                ),
            )

            print(
                f"Daily Java maintenance installed at "
                f"{arguments.hour:02d}:{arguments.minute:02d}."
            )
            print(f"Daily apply enabled: {arguments.daily_apply}")
            return 0

        if arguments.remove_daily:
            remove_daily_schedule()
            print("Daily Java maintenance schedule removed.")
            return 0

        if work_root.exists():
            if not work_root.is_dir():
                raise ValidationError(
                    "Working-copy path is not a directory."
                )

            if any(work_root.iterdir()):
                raise ValidationError(
                    "Working-copy directory must be empty. "
                    "Use a fresh directory for every execution."
                )
        else:
            ensure_directory(work_root)

        if arguments.apply:
            ensure_directory(backup_root)

        compiler = find_javac() if arguments.check_compiler else None

        if arguments.check_compiler and not compiler:
            print(
                "[WARNING] javac not found; compiler diagnostics unavailable."
            )

        files = discover_java_files(root)
        statistics = Statistics(discovered=len(files))

        compiler_output_root = work_root / ".compiler-output"

        print(f"{APPLICATION_NAME} v{APPLICATION_VERSION}")
        print(f"Repository : {root}")
        print(f"Working    : {work_root}")
        print(f"Mode       : {'APPLY' if arguments.apply else 'DRY-RUN'}")
        print(f"Java files : {len(files)}")
        print(f"Compiler   : {compiler or 'Not enabled or unavailable'}")
        print("-" * 78)

        staged_records: list[
            tuple[Path, Path, FileResult, int]
        ] = []

        for original in files:
            staged = work_root / original.relative_to(root)

            result, original_mode = process_file(
                original=original,
                staged=staged,
                root=root,
                compiler=compiler,
                compiler_output_root=compiler_output_root,
            )

            statistics.add(result)

            if result.status == "failed":
                print(
                    f"[FAILED] {result.path}: "
                    f"{'; '.join(result.errors)}"
                )
                continue

            statistics.staged += 1
            staged_records.append(
                (original, staged, result, original_mode)
            )

            if result.status == "changed":
                print(
                    f"[STAGED] {result.path}: "
                    f"{', '.join(result.fixes)}"
                )
            else:
                print(f"[UNCHANGED] {result.path}")

            if result.compiler.status == "failed":
                print(
                    f"[COMPILER ERROR] {result.path}: "
                    f"{result.compiler.message}"
                )
                if result.compiler.stderr:
                    print(result.compiler.stderr)

            elif result.compiler.status == "passed":
                print(f"[COMPILE CHECK OK] {result.path}")

            for warning in result.warnings:
                print(f"[WARNING] {result.path}: {warning}")

        if arguments.apply:
            print("-" * 78)
            print("COMMITTING VERIFIED FORMATTING REPAIRS")

            for original, staged, result, original_mode in staged_records:
                if result.status != "changed":
                    continue

                backup = backup_root / original.relative_to(root)

                try:
                    commit_staged_file(
                        original=original,
                        staged=staged,
                        backup=backup,
                        original_hash=result.original_sha256,
                        staged_hash=result.working_sha256,
                        original_mode=original_mode,
                    )

                    result.status = "committed"
                    result.committed_sha256 = result.working_sha256
                    result.backup_path = str(backup)

                    print(f"[COMMITTED] {result.path}")

                except Exception as exc:
                    result.status = "failed"
                    result.errors.append(
                        f"{type(exc).__name__}: {exc}"
                    )
                    print(f"[FAILED] {result.path}: {exc}")

        report = create_report(
            root=root,
            work_root=work_root,
            backup_root=backup_root,
            statistics=statistics,
            apply=arguments.apply,
            compiler=compiler,
        )

        print("-" * 78)
        print("SUMMARY")
        print(f"Discovered       : {statistics.discovered}")
        print(f"Staged           : {statistics.staged}")
        print(f"Changed          : {statistics.changed}")
        print(f"Unchanged        : {statistics.unchanged}")
        print(f"Committed        : {statistics.committed}")
        print(f"Failed           : {statistics.failed}")
        print(f"Compiler errors  : {statistics.compiler_errors}")
        print(f"Warnings         : {statistics.warnings}")

        if arguments.report:
            write_report(report, Path(arguments.report))
            print(f"Report           : {arguments.report}")

        if arguments.log:
            append_history(Path(arguments.log), report)
            print(f"History          : {arguments.log}")

        print(f"Working copy retained: {work_root}")

        return 2 if statistics.failed else 0

    except (JavaRepairError, OSError) as exc:
        print(
            f"[FATAL] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())


# END OF FILE
# MedOrbits Global | Java Repository Maintenance | Version 3.0.0
