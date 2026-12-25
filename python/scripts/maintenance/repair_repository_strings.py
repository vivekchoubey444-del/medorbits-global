
#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
Component      : Repository Maintenance
Directory      : /python/scripts/maintenance/
Filename       : repair_repository_strings.py
Version        : 2.0.0
Policy         : Dry-run by default; explicit authorization for modifications
Classification : Internal Repository Maintenance Utility
Encoding       : UTF-8
Line Endings   : LF
===============================================================================

1. PURPOSE
   Audit repository text files for suspicious or known malformed strings and
   repair them using an explicitly supplied JSON replacement-rules file.

2. SAFETY POLICY
   - Dry-run is the default execution mode.
   - File modifications require the explicit --apply argument.
   - Repairs require an explicit replacement-rules JSON file.
   - Original file contents are backed up before modification.
   - Backup files are verified using SHA-256.
   - Source files are checked for changes before replacement.
   - Symlinks and files outside the selected repository are rejected.
   - Binary files and unsupported file types are skipped.
   - No network access, subprocess execution or encoding guessing.
   - No automatic changes to files that cannot be decoded as UTF-8.

3. IMPLEMENTATION RESPONSIBILITY
   This utility performs controlled string replacement only.
   It does not infer intended text, translate content, or reconstruct
   information lost through an unknown encoding conversion.

4. CHANGE HISTORY
   2.0.0 - Introduced controlled rule-based repairs, backup verification,
           dry-run reporting, repository boundary checks and atomic writes.

===============================================================================
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import stat
import sys
import tempfile

from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


APPLICATION_NAME = "MedOrbits Repository String Repair"
APPLICATION_VERSION = "2.0.0"

DEFAULT_EXTENSIONS = {
    ".py",
    ".pyi",
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".mjs",
    ".cjs",
    ".html",
    ".htm",
    ".css",
    ".scss",
    ".sass",
    ".json",
    ".jsonc",
    ".md",
    ".mdx",
    ".txt",
    ".xml",
    ".yaml",
    ".yml",
    ".toml",
    ".ini",
    ".cfg",
    ".conf",
    ".sql",
    ".sh",
    ".bat",
    ".ps1",
    ".gitignore",
    ".gitattributes",
    ".editorconfig",
    ".env.example",
}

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
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".medorbits-local-agent",
}

SUSPICIOUS_PATTERNS = (
    re.compile(r"\uFFFD"),              # Unicode replacement character
    re.compile(r"(?:Ã.|Â.|â€|ðŸ)"),     # Common mojibake indicators
    re.compile(r"\x00"),                # NUL character
)

MAX_FILE_SIZE = 32 * 1024 * 1024
MAX_RULES_FILE_SIZE = 2 * 1024 * 1024
MAX_REPLACEMENTS = 10_000


class RepairError(Exception):
    """Base exception for controlled repair failures."""


class ValidationError(RepairError):
    """Raised when an input or repository path is invalid."""


class BackupError(RepairError):
    """Raised when a backup cannot be created or verified."""


@dataclass
class FileResult:
    path: str
    status: str
    original_sha256: str | None = None
    repaired_sha256: str | None = None
    replacements: int = 0
    details: str = ""


@dataclass
class RepairStatistics:
    scanned: int = 0
    eligible: int = 0
    changed: int = 0
    unchanged: int = 0
    skipped: int = 0
    failed: int = 0
    suspicious: int = 0
    replacements: int = 0
    results: list[FileResult] = field(default_factory=list)

    def add(self, result: FileResult) -> None:
        self.results.append(result)

        if result.status == "changed":
            self.changed += 1
        elif result.status == "unchanged":
            self.unchanged += 1
        elif result.status == "skipped":
            self.skipped += 1
        elif result.status == "failed":
            self.failed += 1

        self.replacements += result.replacements


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as stream:
        while True:
            chunk = stream.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)

    return digest.hexdigest()


def reject_symlink_components(path: Path) -> None:
    """
    Reject symlinks in the existing path hierarchy.

    This is a defensive check, not a complete protection against filesystem
    races or hostile concurrent modification.
    """
    absolute = Path(os.path.abspath(path))
    current = Path(absolute.anchor)

    for part in absolute.parts[1:]:
        current = current / part

        try:
            metadata = os.lstat(current)
        except FileNotFoundError:
            continue

        if stat.S_ISLNK(metadata.st_mode):
            raise ValidationError(
                f"Symlink path component is not permitted: {current}"
            )


def ensure_directory(path: Path) -> None:
    reject_symlink_components(path)

    if path.exists():
        if not path.is_dir():
            raise ValidationError(
                f"Expected a directory but found another object: {path}"
            )
        return

    path.mkdir(parents=True, exist_ok=True)
    reject_symlink_components(path)


def is_within(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def validate_repository_root(root: Path) -> Path:
    root = Path(os.path.abspath(root))
    reject_symlink_components(root)

    if not root.exists():
        raise ValidationError(f"Repository root does not exist: {root}")

    if not root.is_dir():
        raise ValidationError(f"Repository root is not a directory: {root}")

    return root


def validate_backup_root(repository_root: Path, backup_root: Path) -> Path:
    backup_root = Path(os.path.abspath(backup_root))
    reject_symlink_components(backup_root)

    if is_within(backup_root, repository_root):
        raise ValidationError(
            "Backup directory must be outside the repository root."
        )

    if is_within(repository_root, backup_root):
        raise ValidationError(
            "Repository root cannot be inside the backup directory."
        )

    return backup_root


def duplicate_key_rejecting_object(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValidationError(
                f"Duplicate JSON object key in rules file: {key}"
            )
        result[key] = value

    return result


def reject_nonstandard_json_number(value: str) -> None:
    raise ValidationError(f"Non-standard JSON numeric value: {value}")


def load_replacement_rules(rules_path: Path) -> dict[str, str]:
    rules_path = Path(os.path.abspath(rules_path))
    reject_symlink_components(rules_path)

    if not rules_path.is_file():
        raise ValidationError(f"Rules file does not exist: {rules_path}")

    if rules_path.stat().st_size > MAX_RULES_FILE_SIZE:
        raise ValidationError("Rules file exceeds the permitted size.")

    try:
        raw = rules_path.read_text(encoding="utf-8")
    except UnicodeDecodeError as exc:
        raise ValidationError(
            "Rules file must use valid UTF-8 encoding."
        ) from exc

    try:
        document = json.loads(
            raw,
            object_pairs_hook=duplicate_key_rejecting_object,
            parse_constant=reject_nonstandard_json_number,
        )
    except json.JSONDecodeError as exc:
        raise ValidationError(
            f"Invalid rules JSON at line {exc.lineno}, "
            f"column {exc.colno}: {exc.msg}"
        ) from exc

    if not isinstance(document, dict):
        raise ValidationError("Rules document must be a JSON object.")

    if set(document) != {"replacements"}:
        raise ValidationError(
            'Rules document must contain only the "replacements" property.'
        )

    replacements = document["replacements"]

    if not isinstance(replacements, dict):
        raise ValidationError('"replacements" must be a JSON object.')

    if not replacements:
        raise ValidationError("No replacement rules were supplied.")

    if len(replacements) > MAX_REPLACEMENTS:
        raise ValidationError("Too many replacement rules.")

    validated: dict[str, str] = {}

    for old, new in replacements.items():
        if not isinstance(old, str) or not isinstance(new, str):
            raise ValidationError(
                "Every replacement key and value must be a string."
            )

        if not old:
            raise ValidationError("Empty replacement keys are not permitted.")

        if old == new:
            raise ValidationError(
                f"Replacement rule has identical source and target: {old!r}"
            )

        if "\x00" in old or "\x00" in new:
            raise ValidationError(
                "NUL characters are not permitted in replacement rules."
            )

        validated[old] = new

    return validated


def is_supported_file(path: Path, extensions: set[str]) -> bool:
    filename = path.name.lower()

    if filename in extensions:
        return True

    return path.suffix.lower() in extensions


def iter_repository_files(
    repository_root: Path,
    extensions: set[str],
) -> Iterable[Path]:
    """
    Enumerate supported regular files without following directory symlinks.
    """
    for current_root, directories, filenames in os.walk(
        repository_root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current_root)

        safe_directories: list[str] = []

        for directory_name in directories:
            candidate = current_path / directory_name

            if directory_name in EXCLUDED_DIRECTORIES:
                continue

            try:
                metadata = os.lstat(candidate)
            except OSError:
                continue

            if stat.S_ISLNK(metadata.st_mode):
                continue

            if stat.S_ISDIR(metadata.st_mode):
                safe_directories.append(directory_name)

        directories[:] = safe_directories

        for filename in filenames:
            candidate = current_path / filename

            if not is_supported_file(candidate, extensions):
                continue

            try:
                metadata = os.lstat(candidate)
            except OSError:
                continue

            if not stat.S_ISREG(metadata.st_mode):
                continue

            if stat.S_ISLNK(metadata.st_mode):
                continue

            yield candidate


def inspect_file(path: Path) -> tuple[bytes, str]:
    metadata = os.lstat(path)

    if not stat.S_ISREG(metadata.st_mode):
        raise ValidationError("Target is not a regular file.")

    if stat.S_ISLNK(metadata.st_mode):
        raise ValidationError("Target is a symlink.")

    if metadata.st_size > MAX_FILE_SIZE:
        raise ValidationError(
            f"File exceeds maximum size of {MAX_FILE_SIZE} bytes."
        )

    raw = path.read_bytes()

    if b"\x00" in raw:
        raise ValidationError("Binary or NUL-containing file skipped.")

    try:
        decoded = raw.decode("utf-8", errors="strict")
    except UnicodeDecodeError as exc:
        raise ValidationError(
            f"File is not valid UTF-8: byte offset {exc.start}."
        ) from exc

    return raw, decoded


def count_suspicious_indicators(content: str) -> int:
    return sum(
        len(pattern.findall(content))
        for pattern in SUSPICIOUS_PATTERNS
    )


def apply_replacement_rules(
    content: str,
    rules: dict[str, str],
) -> tuple[str, int]:
    """
    Apply rules in their JSON insertion order.

    Replacement order matters when one source string is contained in another.
    Rules should therefore be specific and non-overlapping where possible.
    """
    repaired = content
    total = 0

    for old, new in rules.items():
        occurrences = repaired.count(old)

        if occurrences:
            repaired = repaired.replace(old, new)
            total += occurrences

    return repaired, total


def create_verified_backup(
    source_path: Path,
    backup_root: Path,
    repository_root: Path,
    expected_source_hash: str,
) -> Path:
    relative_path = source_path.relative_to(repository_root)

    backup_path = backup_root / relative_path
    ensure_directory(backup_path.parent)

    if backup_path.exists():
        raise BackupError(
            f"Backup already exists; refusing to overwrite: {backup_path}"
        )

    reject_symlink_components(backup_path)

    current_hash = sha256_file(source_path)

    if current_hash != expected_source_hash:
        raise BackupError(
            f"Source changed before backup: {source_path}"
        )

    original_mode = stat.S_IMODE(os.lstat(source_path).st_mode)

    file_descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{backup_path.name}.",
        suffix=".tmp",
        dir=str(backup_path.parent),
    )

    temporary_path = Path(temporary_name)

    try:
        with os.fdopen(file_descriptor, "wb") as output:
            with source_path.open("rb") as source:
                while True:
                    chunk = source.read(1024 * 1024)
                    if not chunk:
                        break
                    output.write(chunk)

            output.flush()
            os.fsync(output.fileno())

        os.chmod(temporary_path, original_mode)

        if sha256_file(temporary_path) != expected_source_hash:
            raise BackupError("Temporary backup checksum verification failed.")

        if backup_path.exists():
            raise BackupError(
                f"Backup destination appeared unexpectedly: {backup_path}"
            )

        os.link(temporary_path, backup_path)
        temporary_path.unlink()

        if sha256_file(backup_path) != expected_source_hash:
            raise BackupError("Final backup checksum verification failed.")

        return backup_path

    except Exception:
        try:
            temporary_path.unlink(missing_ok=True)
        except OSError:
            pass

        raise


def atomic_replace_file(
    target: Path,
    content: bytes,
    expected_original_hash: str,
) -> None:
    """
    Atomically replace a regular file after checking its original checksum.

    The temporary file is created in the target directory so os.replace()
    operates on the same filesystem.
    """
    reject_symlink_components(target)

    metadata = os.lstat(target)

    if not stat.S_ISREG(metadata.st_mode):
        raise ValidationError("Target changed type before replacement.")

    if stat.S_ISLNK(metadata.st_mode):
        raise ValidationError("Target became a symlink before replacement.")

    if sha256_file(target) != expected_original_hash:
        raise ValidationError(
            "Target changed after inspection; refusing replacement."
        )

    original_mode = stat.S_IMODE(metadata.st_mode)

    file_descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{target.name}.",
        suffix=".repair.tmp",
        dir=str(target.parent),
    )

    temporary_path = Path(temporary_name)

    try:
        with os.fdopen(file_descriptor, "wb") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())

        os.chmod(temporary_path, original_mode)

        if sha256_file(temporary_path) != sha256_bytes(content):
            raise RepairError("Temporary output checksum verification failed.")

        reject_symlink_components(target)

        if sha256_file(target) != expected_original_hash:
            raise ValidationError(
                "Target changed during repair; refusing replacement."
            )

        os.replace(temporary_path, target)

        if sha256_file(target) != sha256_bytes(content):
            raise RepairError(
                "Post-replacement checksum verification failed."
            )

    finally:
        try:
            temporary_path.unlink(missing_ok=True)
        except OSError:
            pass


def inspect_and_repair(
    path: Path,
    repository_root: Path,
    rules: dict[str, str] | None,
    apply: bool,
    backup_root: Path | None,
) -> FileResult:
    relative_name = str(path.relative_to(repository_root))

    try:
        raw, decoded = inspect_file(path)
        original_hash = sha256_bytes(raw)

        suspicious_count = count_suspicious_indicators(decoded)

        if suspicious_count:
            status_note = (
                f"Suspicious indicators detected: {suspicious_count}."
            )
        else:
            status_note = "No known suspicious indicators detected."

        if not rules:
            return FileResult(
                path=relative_name,
                status="unchanged",
                original_sha256=original_hash,
                details=status_note,
            )

        repaired, replacement_count = apply_replacement_rules(
            decoded,
            rules,
        )

        if replacement_count == 0:
            return FileResult(
                path=relative_name,
                status="unchanged",
                original_sha256=original_hash,
                details=status_note,
            )

        repaired_bytes = repaired.encode("utf-8")
        repaired_hash = sha256_bytes(repaired_bytes)

        if not apply:
            return FileResult(
                path=relative_name,
                status="changed",
                original_sha256=original_hash,
                repaired_sha256=repaired_hash,
                replacements=replacement_count,
                details="Dry-run: file not modified.",
            )

        if backup_root is None:
            raise ValidationError(
                "A backup directory is required when --apply is used."
            )

        backup_path = create_verified_backup(
            source_path=path,
            backup_root=backup_root,
            repository_root=repository_root,
            expected_source_hash=original_hash,
        )

        atomic_replace_file(
            target=path,
            content=repaired_bytes,
            expected_original_hash=original_hash,
        )

        if sha256_file(backup_path) != original_hash:
            raise BackupError(
                "Backup integrity check failed after replacement."
            )

        return FileResult(
            path=relative_name,
            status="changed",
            original_sha256=original_hash,
            repaired_sha256=repaired_hash,
            replacements=replacement_count,
            details=f"Applied; verified backup: {backup_path}",
        )

    except Exception as exc:
        return FileResult(
            path=relative_name,
            status="failed",
            details=f"{type(exc).__name__}: {exc}",
        )


def build_report(
    repository_root: Path,
    statistics: RepairStatistics,
    apply: bool,
    rules_path: Path | None,
) -> dict[str, Any]:
    return {
        "application": APPLICATION_NAME,
        "version": APPLICATION_VERSION,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "repository_root": str(repository_root),
        "mode": "apply" if apply else "dry-run",
        "rules_file": str(rules_path) if rules_path else None,
        "statistics": {
            "scanned": statistics.scanned,
            "eligible": statistics.eligible,
            "changed": statistics.changed,
            "unchanged": statistics.unchanged,
            "skipped": statistics.skipped,
            "failed": statistics.failed,
            "replacements": statistics.replacements,
        },
        "results": [
            {
                "path": result.path,
                "status": result.status,
                "original_sha256": result.original_sha256,
                "repaired_sha256": result.repaired_sha256,
                "replacements": result.replacements,
                "details": result.details,
            }
            for result in statistics.results
        ],
    }


def write_report(report: dict[str, Any], report_path: Path) -> None:
    report_path = Path(os.path.abspath(report_path))
    reject_symlink_components(report_path)

    ensure_directory(report_path.parent)

    if report_path.exists():
        raise ValidationError(
            f"Report already exists; refusing to overwrite: {report_path}"
        )

    payload = (
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
            sort_keys=True,
        )
        + "\n"
    ).encode("utf-8")

    file_descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{report_path.name}.",
        suffix=".tmp",
        dir=str(report_path.parent),
    )

    temporary_path = Path(temporary_name)

    try:
        with os.fdopen(file_descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        if report_path.exists():
            raise ValidationError(
                "Report destination appeared unexpectedly."
            )

        os.link(temporary_path, report_path)
        temporary_path.unlink()

    finally:
        temporary_path.unlink(missing_ok=True)


def parse_extensions(values: list[str] | None) -> set[str]:
    if not values:
        return set(DEFAULT_EXTENSIONS)

    result: set[str] = set()

    for value in values:
        normalized = value.strip().lower()

        if not normalized:
            continue

        if not normalized.startswith(".") and not normalized.startswith("."):
            normalized = "." + normalized

        result.add(normalized)

    if not result:
        raise ValidationError("No valid file extensions were supplied.")

    return result


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="repair_repository_strings.py",
        description=(
            "Audit and repair repository strings using explicit JSON rules."
        ),
    )

    parser.add_argument(
        "--root",
        required=True,
        help="Absolute or relative repository root directory.",
    )

    parser.add_argument(
        "--rules",
        help="JSON file containing explicit string replacement rules.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Authorize file modifications. Dry-run is the default.",
    )

    parser.add_argument(
        "--backup-dir",
        help="Backup directory outside the repository root; required with --apply.",
    )

    parser.add_argument(
        "--report",
        help="Optional JSON report output path.",
    )

    parser.add_argument(
        "--extension",
        action="append",
        help=(
            "Additional or replacement file extension. "
            "May be supplied multiple times. When supplied, only these "
            "extensions are scanned."
        ),
    )

    parser.add_argument(
        "--max-files",
        type=int,
        default=100_000,
        help="Maximum number of files to inspect (default: 100000).",
    )

    parser.add_argument(
        "--fail-on-suspicious",
        action="store_true",
        help="Return a non-zero exit code if suspicious indicators are found.",
    )

    return parser.parse_args()


def run() -> int:
    arguments = parse_arguments()

    try:
        if arguments.max_files < 1:
            raise ValidationError("--max-files must be greater than zero.")

        repository_root = validate_repository_root(
            Path(arguments.root)
        )

        if arguments.apply and not arguments.rules:
            raise ValidationError(
                "--rules is required when --apply is specified."
            )

        if arguments.apply and not arguments.backup_dir:
            raise ValidationError(
                "--backup-dir is required when --apply is specified."
            )

        rules_path: Path | None = None
        rules: dict[str, str] | None = None

        if arguments.rules:
            rules_path = Path(arguments.rules)
            rules = load_replacement_rules(rules_path)

        backup_root: Path | None = None

        if arguments.backup_dir:
            backup_root = validate_backup_root(
                repository_root,
                Path(arguments.backup_dir),
            )

            if arguments.apply:
                ensure_directory(backup_root)

        extensions = parse_extensions(arguments.extension)

        statistics = RepairStatistics()

        print(f"{APPLICATION_NAME} v{APPLICATION_VERSION}")
        print(f"Repository : {repository_root}")
        print(f"Mode       : {'APPLY' if arguments.apply else 'DRY-RUN'}")
        print(f"Rules      : {rules_path or 'Not supplied'}")
        print(f"Extensions : {', '.join(sorted(extensions))}")
        print("-" * 78)

        for path in iter_repository_files(
            repository_root,
            extensions,
        ):
            statistics.scanned += 1

            if statistics.scanned > arguments.max_files:
                raise ValidationError(
                    f"Maximum file count exceeded: {arguments.max_files}"
                )

            statistics.eligible += 1

            result = inspect_and_repair(
                path=path,
                repository_root=repository_root,
                rules=rules,
                apply=arguments.apply,
                backup_root=backup_root,
            )

            statistics.add(result)

            if result.status == "changed":
                print(
                    f"[{'APPLIED' if arguments.apply else 'WOULD REPAIR'}] "
                    f"{result.path} "
                    f"({result.replacements} replacement(s))"
                )
            elif result.status == "failed":
                print(f"[FAILED] {result.path}: {result.details}")
            elif result.status == "skipped":
                print(f"[SKIPPED] {result.path}: {result.details}")

            if result.details.startswith("Suspicious indicators detected"):
                statistics.suspicious += 1

        print("-" * 78)
        print("SUMMARY")
        print(f"Scanned       : {statistics.scanned}")
        print(f"Changed       : {statistics.changed}")
        print(f"Unchanged     : {statistics.unchanged}")
        print(f"Skipped       : {statistics.skipped}")
        print(f"Failed        : {statistics.failed}")
        print(f"Replacements  : {statistics.replacements}")
        print(f"Suspicious    : {statistics.suspicious}")

        report = build_report(
            repository_root=repository_root,
            statistics=statistics,
            apply=arguments.apply,
            rules_path=rules_path,
        )

        if arguments.report:
            write_report(report, Path(arguments.report))
            print(f"Report        : {arguments.report}")

        if statistics.failed:
            return 2

        if arguments.fail_on_suspicious and statistics.suspicious:
            return 3

        return 0

    except (RepairError, OSError) as exc:
        print(
            f"[FATAL] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(run())


# END OF FILE
# MedOrbits Global | Repository Maintenance | Version 2.0.0
