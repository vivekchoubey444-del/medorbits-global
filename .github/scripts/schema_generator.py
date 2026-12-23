#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL | ADVANCED JSON CATALOG GENERATOR
# =============================================================================
#
# File       : .github/scripts/schema_generator.py
# Version    : 4.0.0
# Policy     : MO-DATA-JSON-001
# Python     : >= 3.12
# Platform   : GitHub Actions | Local Development
#
# PURPOSE
#   - Discover repository JSON files.
#   - Initialize empty JSON files.
#   - Generate missing MedOrbits JSON catalogs.
#   - Recover malformed JSON with verified timestamped backups.
#   - Normalize valid JSON formatting.
#   - Detect duplicate object keys.
#   - Reject NaN and Infinity.
#   - Enforce strict UTF-8 and reject UTF-8 BOM.
#   - Generate JSON and CSV reports.
#   - Export GitHub Actions outputs.
#   - Track file changes and execution metrics.
#
# POLICY
#   - Standard library only.
#   - Repository-relative paths only.
#   - Do not follow symbolic links.
#   - Back up malformed files before recovery.
#   - Use atomic file replacement.
#   - Dry-run does not modify repository files.
#   - No JSON Schema validation is performed.
#
# EXIT CODES
#   0   Success
#   1   Validation or execution failure
#   2   Configuration failure
#   130 Interrupted
#
# =============================================================================

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
import time

from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


# =============================================================================
# 01. APPLICATION CONSTANTS
# =============================================================================

APP_NAME = "MedOrbits Global"
APP_VERSION = "4.0.0"
POLICY_ID = "MO-DATA-JSON-001"

DEFAULT_DATA_DIR = "data"
DEFAULT_BACKUP_DIR = ".json-recovery-backups"
DEFAULT_REPORT_DIR = "repository-reports/schema-generator"

MAX_JSON_SIZE = 50 * 1024 * 1024
MAX_DISCOVERY_FILES = 100000
MAX_ALLOWED_FILES = 1000000

CATALOG_FILES = (
    "countries.json",
    "courses.json",
    "colleges.json",
    "universities.json",
    "scholarships.json",
    "hostels.json",
    "fees.json",
    "admission-process.json",
    "entrance-exams.json",
    "documents.json",
    "career-options.json",
    "jobs.json",
    "faqs.json",
    "news.json",
    "notifications.json",
    "testimonials.json",
    "services.json",
)

EXCLUDED_DIRECTORIES = {
    ".git",
    ".venv",
    "venv",
    "env",
    "__pycache__",
    "site-packages",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".nox",
    ".hypothesis",
    "node_modules",
    "build",
    "dist",
    "coverage",
    "htmlcov",
    "vendor",
    "third_party",
    "generated",
    "test-results",
    "playwright-report",
    ".next",
    ".turbo",
    ".cache",
}

EXCLUDED_FILES = {
    ".DS_Store",
    "Thumbs.db",
}

REPORT_JSON_NAME = "schema-generator-report.json"
REPORT_CSV_NAME = "schema-generator-files.csv"

GITHUB_OUTPUT_PATTERN = re.compile(
    r"^[A-Za-z_][A-Za-z0-9_]*$"
)

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_CONFIGURATION = 2
EXIT_INTERRUPTED = 130


# =============================================================================
# 02. DATA MODELS
# =============================================================================

@dataclass
class FileRecord:
    path: str
    status: str
    size_bytes: int = 0
    sha256: str | None = None
    action: str = "none"
    error: str | None = None


@dataclass
class GeneratorReport:
    discovered: int = 0
    generated: int = 0
    initialized: int = 0
    repaired: int = 0
    normalized: int = 0
    validated: int = 0
    unchanged: int = 0
    skipped: int = 0

    changed_files: list[str] = field(default_factory=list)
    generated_files: list[str] = field(default_factory=list)
    initialized_files: list[str] = field(default_factory=list)
    repaired_files: list[str] = field(default_factory=list)
    normalized_files: list[str] = field(default_factory=list)
    backup_files: list[str] = field(default_factory=list)

    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    started_at: str = field(
        default_factory=lambda: datetime.now(UTC).isoformat()
    )

    finished_at: str | None = None
    duration_seconds: float = 0.0

    @property
    def changed(self) -> bool:
        return bool(self.changed_files)

    @property
    def successful(self) -> bool:
        return not self.errors

    def finish(self, started: float) -> None:
        self.finished_at = datetime.now(UTC).isoformat()
        self.duration_seconds = round(
            time.monotonic() - started,
            3,
        )


# =============================================================================
# 03. GENERATOR
# =============================================================================

class SchemaGenerator:
    """Repository-wide JSON discovery, generation and recovery."""

    def __init__(
        self,
        root: Path,
        data_dir: str = DEFAULT_DATA_DIR,
        backup_dir: str = DEFAULT_BACKUP_DIR,
        report_dir: str = DEFAULT_REPORT_DIR,
        *,
        dry_run: bool = False,
        strict: bool = False,
        repair: bool = True,
        create: bool = True,
        normalize: bool = True,
        generate_report: bool = True,
        max_files: int = MAX_DISCOVERY_FILES,
    ) -> None:

        self.root = self._resolve_root(root)

        self.data_dir = self._validate_relative(data_dir)
        self.backup_dir = self._validate_relative(backup_dir)
        self.report_dir = self._validate_relative(report_dir)

        self.dry_run = dry_run
        self.strict = strict
        self.repair = repair
        self.create = create
        self.normalize = normalize
        self.generate_report = generate_report
        self.max_files = max_files

        self.timestamp = datetime.now(UTC).strftime(
            "%Y%m%dT%H%M%SZ"
        )

        self.report = GeneratorReport()
        self.records: dict[str, FileRecord] = {}
        self.started_at = time.monotonic()

        self._validate_directory_configuration()

    # =========================================================================
    # 04. ROOT AND PATH VALIDATION
    # =========================================================================

    @staticmethod
    def _resolve_root(path: Path) -> Path:
        expanded = path.expanduser()

        if expanded.is_symlink():
            raise ValueError(
                "Repository root cannot be a symbolic link."
            )

        try:
            resolved = expanded.resolve(strict=True)
        except OSError as exc:
            raise ValueError(
                f"Cannot resolve repository root: {exc}"
            ) from exc

        if not resolved.is_dir():
            raise ValueError(
                f"Repository root is not a directory: {resolved}"
            )

        return resolved

    @staticmethod
    def _validate_relative(value: str | Path) -> Path:
        path = Path(value)

        if path.is_absolute():
            raise ValueError(
                f"Repository-relative path required: {path}"
            )

        if ".." in path.parts:
            raise ValueError(
                f"Parent-directory traversal is not permitted: {path}"
            )

        if not path.parts or str(path) in {"", "."}:
            raise ValueError(
                "Directory path cannot be empty or the repository root."
            )

        return path

    def _validate_directory_configuration(self) -> None:
        paths = {
            "data": self.data_dir,
            "backup": self.backup_dir,
            "report": self.report_dir,
        }

        names = list(paths)

        for index, first_name in enumerate(names):
            for second_name in names[index + 1:]:
                first = paths[first_name]
                second = paths[second_name]

                if (
                    first == second
                    or first in second.parents
                    or second in first.parents
                ):
                    raise ValueError(
                        f"{first_name} and {second_name} directories "
                        "must not overlap."
                    )

        for relative in paths.values():
            self.safe_path(relative)

    def safe_path(self, relative: str | Path) -> Path:
        """
        Resolve a repository-relative path.

        Reject absolute paths, parent traversal, symlink components,
        and resolved paths outside the repository.
        """

        relative = Path(relative)

        if relative.is_absolute() or ".." in relative.parts:
            raise ValueError(
                f"Invalid repository-relative path: {relative}"
            )

        destination = self.root

        for part in relative.parts:
            if part in {"", "."}:
                continue

            destination = destination / part

            if destination.is_symlink():
                raise ValueError(
                    f"Symbolic link encountered: {destination}"
                )

        resolved = destination.resolve(strict=False)

        if not resolved.is_relative_to(self.root):
            raise ValueError(
                f"Path escapes repository root: {relative}"
            )

        return resolved

    def relative_path(self, path: Path) -> str:
        return path.resolve(strict=False).relative_to(
            self.root
        ).as_posix()

    def is_excluded_report_or_backup(
        self,
        relative: Path,
    ) -> bool:
        return (
            relative == self.backup_dir
            or self.backup_dir in relative.parents
            or relative == self.report_dir
            or self.report_dir in relative.parents
        )

    # =========================================================================
    # 05. LOGGING AND DIAGNOSTICS
    # =========================================================================

    @staticmethod
    def log(message: str) -> None:
        print(f"[MEDORBITS] {message}", flush=True)

    @staticmethod
    def warning(message: str) -> None:
        print(f"[WARNING] {message}", flush=True)

    @staticmethod
    def error(message: str) -> None:
        print(
            f"[ERROR] {message}",
            file=sys.stderr,
            flush=True,
        )

    def add_warning(self, message: str) -> None:
        if message not in self.report.warnings:
            self.report.warnings.append(message)

        self.warning(message)

    def add_error(self, message: str) -> None:
        self.report.errors.append(message)
        self.error(message)

    # =========================================================================
    # 06. HASHING AND CHANGE TRACKING
    # =========================================================================

    @staticmethod
    def sha256_bytes(content: bytes) -> str:
        return hashlib.sha256(content).hexdigest()

    @staticmethod
    def sha256_file(path: Path) -> str:
        digest = hashlib.sha256()

        with path.open("rb") as handle:
            for chunk in iter(
                lambda: handle.read(1024 * 1024),
                b"",
            ):
                digest.update(chunk)

        return digest.hexdigest()

    def record_change(self, path: Path) -> None:
        relative = self.relative_path(path)

        if relative not in self.report.changed_files:
            self.report.changed_files.append(relative)

    # =========================================================================
    # 07. STRICT JSON DECODING
    # =========================================================================

    @staticmethod
    def reject_constant(value: str) -> None:
        raise ValueError(
            f"Non-standard JSON constant is forbidden: {value}"
        )

    @staticmethod
    def reject_duplicate_keys(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:

        result: dict[str, Any] = {}

        for key, value in pairs:
            if key in result:
                raise ValueError(
                    f"Duplicate JSON object key: {key!r}"
                )

            result[key] = value

        return result

    @classmethod
    def strict_json_loads(cls, content: str) -> Any:
        return json.loads(
            content,
            parse_constant=cls.reject_constant,
            object_pairs_hook=cls.reject_duplicate_keys,
        )

    def read_json_bytes(self, path: Path) -> tuple[bytes, Any]:
        """
        Read and parse JSON with a strict size and encoding policy.

        UTF-8 BOM is rejected rather than silently removed.
        """

        self.safe_path(path.relative_to(self.root))

        if path.is_symlink():
            raise ValueError(
                f"Symbolic-link file is not supported: {path}"
            )

        if not path.is_file():
            raise FileNotFoundError(path)

        with path.open("rb") as handle:
            raw = handle.read(MAX_JSON_SIZE + 1)

        if len(raw) > MAX_JSON_SIZE:
            raise ValueError(
                f"JSON file exceeds {MAX_JSON_SIZE:,} bytes."
            )

        if raw.startswith(b"\xef\xbb\xbf"):
            raise ValueError(
                "UTF-8 BOM is not permitted."
            )

        try:
            content = raw.decode("utf-8", errors="strict")
        except UnicodeDecodeError as exc:
            raise ValueError(
                f"Invalid UTF-8 at byte position {exc.start}."
            ) from exc

        return raw, self.strict_json_loads(content)

    def load_json(self, path: Path) -> Any:
        return self.read_json_bytes(path)[1]

    # =========================================================================
    # 08. SERIALIZATION
    # =========================================================================

    @staticmethod
    def serialize_json(data: Any) -> str:
        try:
            content = json.dumps(
                data,
                ensure_ascii=False,
                indent=2,
                allow_nan=False,
            )
        except (TypeError, ValueError) as exc:
            raise ValueError(
                f"Cannot serialize JSON document: {exc}"
            ) from exc

        return content + "\n"

    # =========================================================================
    # 09. ATOMIC FILE WRITING
    # =========================================================================

    def atomic_write_bytes(
        self,
        destination: Path,
        content: bytes,
    ) -> bool:
        """
        Atomically replace a repository file.

        Returns True when a write is required or previewed.
        Returns False when the file is already identical.
        """

        relative = destination.relative_to(self.root)
        destination = self.safe_path(relative)

        if destination.exists():
            if destination.is_symlink():
                raise ValueError(
                    f"Refusing to overwrite symlink: {destination}"
                )

            if not destination.is_file():
                raise ValueError(
                    f"Destination is not a regular file: {destination}"
                )

            if destination.stat().st_size > MAX_JSON_SIZE:
                raise ValueError(
                    f"Existing file exceeds size limit: {destination}"
                )

            existing = destination.read_bytes()

            if existing == content:
                self.report.unchanged += 1
                return False

        if self.dry_run:
            self.log(
                f"DRY RUN: Would write {self.relative_path(destination)}"
            )
            return True

        destination.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        self.safe_path(relative)

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f".{destination.name}.",
            suffix=".tmp",
            dir=destination.parent,
        )

        try:
            with os.fdopen(descriptor, "wb") as temporary:
                temporary.write(content)
                temporary.flush()
                os.fsync(temporary.fileno())

            # Recheck immediately before replacement.
            self.safe_path(relative)

            os.replace(
                temporary_name,
                destination,
            )

        except Exception:
            try:
                os.unlink(temporary_name)
            except FileNotFoundError:
                pass

            raise

        self.record_change(destination)
        return True

    def atomic_write_text(
        self,
        destination: Path,
        content: str,
    ) -> bool:
        return self.atomic_write_bytes(
            destination,
            content.encode("utf-8"),
        )

    def write_json(
        self,
        relative: Path,
        data: Any,
    ) -> bool:
        destination = self.safe_path(relative)

        return self.atomic_write_text(
            destination,
            self.serialize_json(data),
        )

    # =========================================================================
    # 10. REPOSITORY DISCOVERY
    # =========================================================================

    def discover_json_files(self) -> list[Path]:
        discovered: list[Path] = []

        def on_error(error: OSError) -> None:
            raise OSError(
                f"Repository traversal failed: {error}"
            ) from error

        for directory, directories, filenames in os.walk(
            self.root,
            topdown=True,
            followlinks=False,
            onerror=on_error,
        ):
            current = Path(directory)

            directories[:] = sorted(
                name
                for name in directories
                if (
                    name not in EXCLUDED_DIRECTORIES
                    and not (current / name).is_symlink()
                )
            )

            for filename in sorted(filenames):
                if filename in EXCLUDED_FILES:
                    continue

                if Path(filename).suffix.lower() != ".json":
                    continue

                candidate = current / filename

                if candidate.is_symlink():
                    self.report.skipped += 1
                    continue

                if not candidate.is_file():
                    self.report.skipped += 1
                    continue

                relative = candidate.relative_to(self.root)

                if self.is_excluded_report_or_backup(relative):
                    continue

                discovered.append(relative)

                if len(discovered) > self.max_files:
                    raise ValueError(
                        f"JSON discovery exceeded {self.max_files} files."
                    )

        result = sorted(
            set(discovered),
            key=lambda item: item.as_posix(),
        )

        self.report.discovered = len(result)

        self.log(
            f"Discovered {len(result)} JSON files."
        )

        return result

    # =========================================================================
    # 11. MISSING CATALOG GENERATION
    # =========================================================================

    def generate_catalogs(self) -> None:
        if not self.create:
            return

        self.safe_path(self.data_dir)

        for filename in CATALOG_FILES:
            relative = self.data_dir / filename
            destination = self.safe_path(relative)

            try:
                if destination.exists():
                    continue

                changed = self.write_json(
                    relative,
                    [],
                )

                if changed:
                    self.report.generated += 1
                    self.report.generated_files.append(
                        relative.as_posix()
                    )

                    self.log(f"CREATED: {relative}")

            except (OSError, ValueError) as exc:
                self.add_error(
                    f"{relative}: catalog creation failed: {exc}"
                )

    # =========================================================================
    # 12. EMPTY FILE INITIALIZATION
    # =========================================================================

    def initialize_empty_file(
        self,
        relative: Path,
    ) -> bool:
        path = self.safe_path(relative)

        if not path.exists() or path.stat().st_size != 0:
            return False

        if not self.repair:
            return False

        changed = self.write_json(
            relative,
            {},
        )

        if changed:
            self.report.initialized += 1
            self.report.initialized_files.append(
                relative.as_posix()
            )

            self.log(f"INITIALIZED: {relative}")

        return changed

    # =========================================================================
    # 13. VERIFIED MALFORMED-FILE BACKUPS
    # =========================================================================

    def backup_invalid(
        self,
        relative: Path,
    ) -> Path:
        source = self.safe_path(relative)

        if source.is_symlink() or not source.is_file():
            raise ValueError(
                f"Cannot back up a non-regular file: {source}"
            )

        raw = source.read_bytes()
        source_hash = self.sha256_bytes(raw)

        backup_relative = (
            self.backup_dir
            / self.timestamp
            / relative.parent
            / f"{relative.name}.invalid"
        )

        backup = self.safe_path(backup_relative)

        if backup.exists():
            raise FileExistsError(
                f"Recovery backup already exists: {backup}"
            )

        if self.dry_run:
            self.log(
                f"DRY RUN: Would back up {relative} "
                f"to {backup_relative}"
            )
            return backup

        self.atomic_write_bytes(
            backup,
            raw,
        )

        if not backup.is_file():
            raise OSError(
                f"Backup was not created: {backup}"
            )

        backup_hash = self.sha256_file(backup)

        if backup_hash != source_hash:
            raise OSError(
                f"Backup verification failed: {backup}"
            )

        self.report.backup_files.append(
            self.relative_path(backup)
        )

        return backup

    # =========================================================================
    # 14. MALFORMED JSON RECOVERY
    # =========================================================================

    def repair_invalid_json(
        self,
        relative: Path,
        error: Exception,
    ) -> bool:
        if not self.repair:
            self.add_error(
                f"{relative}: invalid JSON: {error}"
            )
            return False

        try:
            backup = self.backup_invalid(relative)

            changed = self.write_json(
                relative,
                {},
            )

            if changed:
                self.report.repaired += 1
                self.report.repaired_files.append(
                    relative.as_posix()
                )

            self.add_warning(
                f"Recovered malformed JSON: {relative}"
            )

            self.add_warning(
                f"Recovery reason for {relative}: {error}"
            )

            if self.dry_run:
                self.add_warning(
                    f"Dry-run recovery preview for {relative}; "
                    "no backup or source modification was performed."
                )
            else:
                self.log(f"BACKUP: {backup}")

            return changed

        except (OSError, ValueError) as backup_error:
            self.add_error(
                f"Unable to recover {relative}: {backup_error}"
            )
            return False

    # =========================================================================
    # 15. FILE PROCESSING
    # =========================================================================

    def process_json_file(
        self,
        relative: Path,
    ) -> None:
        path = self.safe_path(relative)

        try:
            # Empty files are initialized separately from malformed files.
            if path.stat().st_size == 0:
                if self.repair:
                    changed = self.initialize_empty_file(relative)

                    if self.dry_run and changed:
                        self.records[relative.as_posix()] = FileRecord(
                            path=relative.as_posix(),
                            status="WOULD_INITIALIZE",
                            size_bytes=0,
                            action="initialize",
                        )
                        return

                    if changed:
                        # The file now contains valid JSON.
                        pass
                else:
                    raise ValueError(
                        "JSON file is empty."
                    )

            raw, data = self.read_json_bytes(path)

        except (
            json.JSONDecodeError,
            UnicodeDecodeError,
            ValueError,
            OSError,
        ) as error:

            if self.dry_run and not self.repair:
                self.add_error(
                    f"{relative}: {error}"
                )
                self.records[relative.as_posix()] = FileRecord(
                    path=relative.as_posix(),
                    status="INVALID",
                    error=str(error),
                )
                return

            repaired = self.repair_invalid_json(
                relative,
                error,
            )

            if not repaired:
                if self.dry_run and self.repair:
                    self.records[relative.as_posix()] = FileRecord(
                        path=relative.as_posix(),
                        status="WOULD_REPAIR",
                        action="repair",
                        error=str(error),
                    )
                    return

                self.records[relative.as_posix()] = FileRecord(
                    path=relative.as_posix(),
                    status="INVALID",
                    error=str(error),
                )
                return

            if self.dry_run:
                self.records[relative.as_posix()] = FileRecord(
                    path=relative.as_posix(),
                    status="WOULD_REPAIR",
                    action="repair",
                    error=str(error),
                )
                return

            try:
                raw, data = self.read_json_bytes(path)
            except Exception as verification_error:
                self.add_error(
                    f"{relative}: recovery verification failed: "
                    f"{verification_error}"
                )
                self.records[relative.as_posix()] = FileRecord(
                    path=relative.as_posix(),
                    status="INVALID",
                    error=str(verification_error),
                )
                return

        self.report.validated += 1

        digest = self.sha256_bytes(raw)
        action = "none"

        if self.normalize:
            try:
                normalized = self.serialize_json(data)
                normalized_bytes = normalized.encode("utf-8")

                if normalized_bytes != raw:
                    changed = self.atomic_write_bytes(
                        path,
                        normalized_bytes,
                    )

                    if changed:
                        self.report.normalized += 1
                        self.report.normalized_files.append(
                            relative.as_posix()
                        )

                        action = "normalize"
                        digest = self.sha256_bytes(normalized_bytes)

                        self.log(f"NORMALIZED: {relative}")

                else:
                    self.report.unchanged += 1

            except (OSError, ValueError) as error:
                self.add_error(
                    f"{relative}: normalization failed: {error}"
                )

        self.records[relative.as_posix()] = FileRecord(
            path=relative.as_posix(),
            status="VALID",
            size_bytes=(
                path.stat().st_size
                if path.exists() and not self.dry_run
                else len(raw)
            ),
            sha256=digest,
            action=action,
        )

    # =========================================================================
    # 16. FINAL VALIDATION
    # =========================================================================

    def validate_all(self) -> None:
        files = self.discover_json_files()

        for relative in files:
            path = self.safe_path(relative)

            if relative.as_posix() in self.records:
                existing = self.records[relative.as_posix()]

                if existing.status.startswith("WOULD_"):
                    continue

            try:
                raw, _ = self.read_json_bytes(path)

                self.report.validated += 1

                self.records[relative.as_posix()] = FileRecord(
                    path=relative.as_posix(),
                    status="VALID",
                    size_bytes=len(raw),
                    sha256=self.sha256_bytes(raw),
                )

            except Exception as error:
                message = (
                    f"Final validation failed for {relative}: {error}"
                )

                self.add_error(message)

                self.records[relative.as_posix()] = FileRecord(
                    path=relative.as_posix(),
                    status="INVALID",
                    error=str(error),
                )

        self.log(
            f"Final validation completed for "
            f"{len(self.records)} recorded files."
        )

    # =========================================================================
    # 17. STRICT MODE
    # =========================================================================

    def apply_strict_mode(self) -> None:
        if not self.strict or not self.report.warnings:
            return

        self.add_error(
            "Strict mode failed because warnings were reported."
        )

    # =========================================================================
    # 18. GITHUB ACTIONS OUTPUTS
    # =========================================================================

    def write_github_outputs(self) -> None:
        output_value = os.environ.get("GITHUB_OUTPUT")

        if not output_value:
            return

        output_path = Path(output_value)

        if output_path.is_symlink():
            raise ValueError(
                "GITHUB_OUTPUT must not be a symbolic link."
            )

        values = {
            "changed": str(self.report.changed).lower(),
            "successful": str(self.report.successful).lower(),
            "generated_count": str(self.report.generated),
            "initialized_count": str(self.report.initialized),
            "repaired_count": str(self.report.repaired),
            "normalized_count": str(self.report.normalized),
            "validated_count": str(self.report.validated),
            "unchanged_count": str(self.report.unchanged),
            "skipped_count": str(self.report.skipped),
            "error_count": str(len(self.report.errors)),
            "warning_count": str(len(self.report.warnings)),
            "dry_run": str(self.dry_run).lower(),
        }

        lines: list[str] = []

        for key, value in values.items():
            if not GITHUB_OUTPUT_PATTERN.fullmatch(key):
                raise ValueError(
                    f"Invalid GitHub Actions output name: {key}"
                )

            if "\n" in value or "\r" in value:
                raise ValueError(
                    f"Invalid multiline GitHub output: {key}"
                )

            lines.append(f"{key}={value}")

        with output_path.open(
            "a",
            encoding="utf-8",
            newline="\n",
        ) as output:
            output.write("\n".join(lines) + "\n")

    # =========================================================================
    # 19. REPORT PAYLOAD
    # =========================================================================

    def build_report(self) -> dict[str, Any]:
        return {
            "schema_version": "1.0.0",
            "application": APP_NAME,
            "version": APP_VERSION,
            "policy": POLICY_ID,
            "timestamp": datetime.now(UTC).isoformat(),
            "repository": str(self.root),
            "configuration": {
                "data_dir": self.data_dir.as_posix(),
                "backup_dir": self.backup_dir.as_posix(),
                "report_dir": self.report_dir.as_posix(),
                "dry_run": self.dry_run,
                "strict": self.strict,
                "repair": self.repair,
                "create": self.create,
                "normalize": self.normalize,
                "generate_report": self.generate_report,
                "max_files": self.max_files,
            },
            "summary": asdict(self.report),
            "results": [
                asdict(record)
                for _, record in sorted(self.records.items())
            ],
        }

    # =========================================================================
    # 20. JSON REPORT
    # =========================================================================

    def write_report(self) -> Path:
        report_path = self.safe_path(
            self.report_dir / REPORT_JSON_NAME
        )

        payload = self.build_report()

        content = (
            json.dumps(
                payload,
                ensure_ascii=False,
                indent=2,
                allow_nan=False,
            )
            + "\n"
        )

        self.atomic_write_text(
            report_path,
            content,
        )

        return report_path

    # =========================================================================
    # 21. CSV REPORT
    # =========================================================================

    def write_csv_report(self) -> Path:
        report_path = self.safe_path(
            self.report_dir / REPORT_CSV_NAME
        )

        fields = [
            "file",
            "status",
            "action",
            "sha256",
            "size_bytes",
            "error",
        ]

        report_path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        self.safe_path(
            self.report_dir / REPORT_CSV_NAME
        )

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=".schema-report.",
            suffix=".tmp",
            dir=report_path.parent,
        )

        try:
            with os.fdopen(
                descriptor,
                "w",
                encoding="utf-8",
                newline="",
            ) as output:
                writer = csv.DictWriter(
                    output,
                    fieldnames=fields,
                )

                writer.writeheader()

                for _, record in sorted(self.records.items()):
                    writer.writerow(asdict(record))

                output.flush()
                os.fsync(output.fileno())

            self.safe_path(
                self.report_dir / REPORT_CSV_NAME
            )

            os.replace(
                temporary_name,
                report_path,
            )

            self.record_change(report_path)

        except Exception:
            try:
                os.unlink(temporary_name)
            except FileNotFoundError:
                pass

            raise

        return report_path

    # =========================================================================
    # 22. CONSOLE SUMMARY
    # =========================================================================

    def print_summary(self) -> None:
        print()
        print("=" * 76)
        print(f"{APP_NAME} | JSON GENERATOR REPORT")
        print("=" * 76)

        print(f"Version:          {APP_VERSION}")
        print(f"Policy:           {POLICY_ID}")
        print(f"Discovered:       {self.report.discovered}")
        print(f"Generated:        {self.report.generated}")
        print(f"Initialized:      {self.report.initialized}")
        print(f"Repaired:         {self.report.repaired}")
        print(f"Normalized:       {self.report.normalized}")
        print(f"Validated:        {self.report.validated}")
        print(f"Unchanged:        {self.report.unchanged}")
        print(f"Skipped:          {self.report.skipped}")
        print(f"Changed files:    {len(self.report.changed_files)}")
        print(f"Backups:          {len(self.report.backup_files)}")
        print(f"Warnings:         {len(self.report.warnings)}")
        print(f"Errors:           {len(self.report.errors)}")
        print(f"Duration:         {self.report.duration_seconds}s")

        print("-" * 76)

        if self.report.changed_files:
            print("CHANGED FILES:")

            for filename in sorted(self.report.changed_files):
                print(f"  - {filename}")

        if self.report.backup_files:
            print("RECOVERY BACKUPS:")

            for filename in self.report.backup_files:
                print(f"  - {filename}")

        if self.report.warnings:
            print("WARNINGS:")

            for warning in self.report.warnings:
                print(f"  - {warning}")

        if self.report.errors:
            print("ERRORS:")

            for error in self.report.errors:
                print(f"  - {error}")

        print("-" * 76)

        print(
            "RESULT: "
            + ("PASSED" if self.report.successful else "FAILED")
        )

        print("=" * 76)

    # =========================================================================
    # 23. EXECUTION
    # =========================================================================

    def run(self) -> int:
        self.started_at = time.monotonic()

        self.log(
            f"Starting {APP_NAME} JSON Generator v{APP_VERSION}"
        )

        self.log(f"Repository: {self.root}")

        try:
            discovered = self.discover_json_files()

            # Generate missing catalog files before processing the final
            # discovery list.
            self.generate_catalogs()

            discovered = self.discover_json_files()

            for relative in discovered:
                try:
                    self.process_json_file(relative)

                except Exception as error:
                    self.add_error(
                        f"{relative}: processing failed: {error}"
                    )

            # Validate the resulting repository state.
            self.validate_all()

        except KeyboardInterrupt:
            raise

        except Exception as error:
            self.add_error(
                f"Fatal generator error: {error}"
            )

        self.apply_strict_mode()

        # Generate reports only after processing and validation.
        if self.generate_report and not self.dry_run:
            try:
                csv_path = self.write_csv_report()
                self.log(f"CSV report: {csv_path}")

                json_path = self.write_report()
                self.log(f"JSON report: {json_path}")

            except Exception as error:
                self.add_error(
                    f"Report generation failed: {error}"
                )

                # Attempt to preserve a JSON report containing the error.
                try:
                    self.write_report()
                except Exception as report_error:
                    self.error(
                        f"Unable to write failure report: {report_error}"
                    )

        self.report.finish(self.started_at)

        self.print_summary()

        try:
            self.write_github_outputs()

        except (OSError, ValueError) as error:
            self.add_error(
                f"Unable to write GitHub Actions outputs: {error}"
            )

        return (
            EXIT_SUCCESS
            if self.report.successful
            else EXIT_FAILURE
        )


# =============================================================================
# 24. COMMAND-LINE INTERFACE
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="schema_generator",
        description=(
            "MedOrbits Global automated JSON catalog generator."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--data-dir",
        default=DEFAULT_DATA_DIR,
        help="Repository-relative JSON catalog directory.",
    )

    parser.add_argument(
        "--backup-dir",
        default=DEFAULT_BACKUP_DIR,
        help="Repository-relative recovery directory.",
    )

    parser.add_argument(
        "--report-dir",
        default=DEFAULT_REPORT_DIR,
        help="Repository-relative report directory.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview changes without modifying repository files.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Fail when warnings are reported.",
    )

    parser.add_argument(
        "--no-repair",
        action="store_true",
        help="Do not initialize empty or repair malformed JSON files.",
    )

    parser.add_argument(
        "--no-create",
        action="store_true",
        help="Do not create missing catalog files.",
    )

    parser.add_argument(
        "--no-normalize",
        action="store_true",
        help="Do not reformat valid JSON files.",
    )

    parser.add_argument(
        "--no-report",
        action="store_true",
        help="Disable JSON and CSV report generation.",
    )

    parser.add_argument(
        "--max-files",
        type=int,
        default=MAX_DISCOVERY_FILES,
        help="Maximum number of JSON files to discover.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"{APP_NAME} {APP_VERSION}",
    )

    arguments = parser.parse_args()

    if not 1 <= arguments.max_files <= MAX_ALLOWED_FILES:
        parser.error(
            "--max-files must be between 1 and 1000000."
        )

    return arguments


# =============================================================================
# 25. APPLICATION ENTRY POINT
# =============================================================================

def main() -> int:
    arguments = parse_arguments()

    try:
        generator = SchemaGenerator(
            root=Path(arguments.root),
            data_dir=arguments.data_dir,
            backup_dir=arguments.backup_dir,
            report_dir=arguments.report_dir,
            dry_run=arguments.dry_run,
            strict=arguments.strict,
            repair=not arguments.no_repair,
            create=not arguments.no_create,
            normalize=not arguments.no_normalize,
            generate_report=not arguments.no_report,
            max_files=arguments.max_files,
        )

        return generator.run()

    except KeyboardInterrupt:
        print(
            "\n[INTERRUPTED] JSON generation was interrupted.",
            file=sys.stderr,
        )
        return EXIT_INTERRUPTED

    except (OSError, ValueError) as error:
        print(
            f"[FATAL] {error}",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION


if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS GLOBAL JSON CATALOG GENERATOR
# POLICY  : MO-DATA-JSON-001
# VERSION : 4.0.0
# =============================================================================
