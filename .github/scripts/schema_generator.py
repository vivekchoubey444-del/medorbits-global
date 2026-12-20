#!/usr/bin/env python3
#
# =============================================================================
# MEDORBITS GLOBAL | ADVANCED JSON CATALOG GENERATOR
# =============================================================================
#
# File       : .github/scripts/schema_generator.py
# Version    : 3.0.0
# Policy     : MO-DATA-JSON-001
# Python     : >= 3.12
# Platform   : GitHub Actions | Local Development
#
# PURPOSE
#     - Discover repository JSON files.
#     - Initialize empty JSON files.
#     - Create missing MedOrbits JSON catalogs.
#     - Recover malformed JSON with timestamped backups.
#     - Normalize JSON formatting.
#     - Validate JSON syntax and duplicate keys.
#     - Reject non-standard JSON constants.
#     - Generate detailed JSON and CSV reports.
#     - Export GitHub Actions outputs.
#     - Track file changes and execution metrics.
#
# POLICY
#     - Repository-relative paths only.
#     - Symbolic links are not followed.
#     - Backups are created before recovery.
#     - Writes use atomic replacement.
#     - Dry-run does not modify repository files.
#     - No external dependencies are installed.
#     - No JSON Schema validation is claimed or performed.
#
# DEPENDENCIES
#     - Python standard library only.
#
# EXECUTION
#     python .github/scripts/schema_generator.py
#
# OPTIONS
#     —root .
#     —data-dir data
#     —backup-dir .json-recovery-backups
#     —report-dir repository-reports/schema-generator
#     —dry-run
#     —strict
#     —no-repair
#     —no-create
#     —no-normalize
#     —no-report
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

APP_NAME = “MedOrbits Global”
APP_VERSION = “3.0.0”
POLICY_ID = “MO-DATA-JSON-001”

DEFAULT_DATA_DIR = “data”
DEFAULT_BACKUP_DIR = “.json-recovery-backups”
DEFAULT_REPORT_DIR = “repository-reports/schema-generator”

MAX_JSON_SIZE = 50 * 1024 * 1024
MAX_DISCOVERY_FILES = 100000

CATALOG_FILES = (
    “countries.json”,
    “courses.json”,
    “colleges.json”,
    “universities.json”,
    “scholarships.json”,
    “hostels.json”,
    “fees.json”,
    “admission-process.json”,
    “entrance-exams.json”,
    “documents.json”,
    “career-options.json”,
    “jobs.json”,
    “faqs.json”,
    “news.json”,
    “notifications.json”,
    “testimonials.json”,
    “services.json”,
)

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “env”,
    “__pycache__”,
    “site-packages”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.nox”,
    “.hypothesis”,
    “node_modules”,
    “build”,
    “dist”,
    “coverage”,
    “htmlcov”,
    “vendor”,
    “third_party”,
    “generated”,
    “test-results”,
    “playwright-report”,
    “.next”,
    “.turbo”,
    “.cache”,
}

JSON_SUFFIX = “.json”

REPORT_JSON_NAME = “schema-generator-report.json”
REPORT_CSV_NAME = “schema-generator-files.csv”

GITHUB_OUTPUT_PATTERN = re.compile(r”^[A-Za-z_][A-Za-z0-9_]*$”)


# =============================================================================
# 02. EXECUTION REPORT
# =============================================================================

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
    “””Repository-wide JSON discovery, recovery and generation.”””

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
            “%Y%m%dT%H%M%SZ”
        )

        self.report = GeneratorReport()
        self.started_at = time.monotonic()

        self._validate_directory_configuration()

    # =========================================================================
    # 04. INITIALIZATION AND PATH MANAGEMENT
    # =========================================================================

    @staticmethod
    def _resolve_root(path: Path) -> Path:
        expanded = path.expanduser()

        if expanded.is_symlink():
            raise ValueError(
                “Repository root cannot be a symbolic link.”
            )

        try:
            resolved = expanded.resolve(strict=True)
        except OSError as exc:
            raise ValueError(
                f”Cannot resolve repository root: {exc}”
            ) from exc

        if not resolved.is_dir():
            raise ValueError(
                f”Repository root is not a directory: {resolved}”
            )

        return resolved

    @staticmethod
    def _validate_relative(value: str | Path) -> Path:
        path = Path(value)

        if path.is_absolute():
            raise ValueError(
                f”Repository-relative path required: {path}”
            )

        if “..” in path.parts:
            raise ValueError(
                f”Parent-directory traversal is not permitted: {path}”
            )

        if not path.parts or str(path) in {“”, “.”}:
            raise ValueError(
                “Directory path cannot be empty or the repository root.”
            )

        return path

    def _validate_directory_configuration(self) -> None:
        paths = {
            “data”: self.data_dir,
            “backup”: self.backup_dir,
            “report”: self.report_dir,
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
                        f”{first_name} and {second_name} directories “
                        “must not overlap.”
                    )

        for relative in paths.values():
            self.safe_path(relative)

    def safe_path(self, relative: Path | str) -> Path:
        “””Resolve a repository-relative path and reject symlink components.”””

        relative = Path(relative)

        if relative.is_absolute() or “..” in relative.parts:
            raise ValueError(
                f”Invalid repository-relative path: {relative}”
            )

        destination = self.root

        for part in relative.parts:
            if part in {“”, “.”}:
                continue

            destination = destination / part

            if destination.is_symlink():
                raise ValueError(
                    f”Symbolic link encountered: {destination}”
                )

        resolved = destination.resolve(strict=False)

        if not resolved.is_relative_to(self.root):
            raise ValueError(
                f”Path escapes repository root: {relative}”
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
    # 05. LOGGING
    # =========================================================================

    @staticmethod
    def log(message: str) -> None:
        print(
            f”[MEDORBITS] {message}”,
            flush=True,
        )

    @staticmethod
    def warning(message: str) -> None:
        print(
            f”[WARNING] {message}”,
            flush=True,
        )

    @staticmethod
    def error(message: str) -> None:
        print(
            f”[ERROR] {message}”,
            file=sys.stderr,
            flush=True,
        )

    # =========================================================================
    # 06. HASHING AND CHANGE TRACKING
    # =========================================================================

    @staticmethod
    def sha256_file(path: Path) -> str:
        digest = hashlib.sha256()

        with path.open(“rb”) as handle:
            for chunk in iter(
                lambda: handle.read(1024 * 1024),
                b””,
            ):
                digest.update(chunk)

        return digest.hexdigest()

    def record_change(self, path: Path) -> None:
        relative = self.relative_path(path)

        if relative not in self.report.changed_files:
            self.report.changed_files.append(relative)

    # =========================================================================
    # 07. ATOMIC FILE WRITER
    # =========================================================================

    def atomic_write(
        self,
        destination: Path,
        content: str,
    ) -> bool:

        relative = destination.relative_to(self.root)
        destination = self.safe_path(relative)

        if destination.exists():
            if not destination.is_file():
                raise ValueError(
                    f”Destination is not a regular file: {destination}”
                )

            if destination.stat().st_size > MAX_JSON_SIZE:
                raise ValueError(
                    f”Existing file exceeds size limit: {destination}”
                )

            existing = destination.read_text(
                encoding=“utf-8”
            )

            if existing == content:
                self.report.unchanged += 1
                return False

        if self.dry_run:
            self.log(
                f”DRY RUN: Would write {self.relative_path(destination)}”
            )
            return True

        destination.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        self.safe_path(relative)

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{destination.name}.”,
            suffix=“.tmp”,
            dir=destination.parent,
        )

        try:
            with os.fdopen(
                descriptor,
                “w”,
                encoding=“utf-8”,
                newline=“\n”,
            ) as temporary:

                temporary.write(content)
                temporary.flush()
                os.fsync(temporary.fileno())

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

    def write_json(
        self,
        relative: Path,
        data: Any,
    ) -> bool:

        destination = self.safe_path(relative)

        serialized = (
            json.dumps(
                data,
                ensure_ascii=False,
                indent=2,
                allow_nan=False,
            )
            + “\n”
        )

        return self.atomic_write(
            destination,
            serialized,
        )

    # =========================================================================
    # 08. STRICT JSON PARSING
    # =========================================================================

    @staticmethod
    def reject_constant(value: str) -> None:
        raise ValueError(
            f”Invalid JSON constant: {value}”
        )

    @staticmethod
    def reject_duplicate_keys(
        pairs: list[tuple[str, Any]],
    ) -> dict[str, Any]:

        result: dict[str, Any] = {}

        for key, value in pairs:
            if key in result:
                raise ValueError(
                    f”Duplicate JSON key: {key}”
                )

            result[key] = value

        return result

    def load_json(self, path: Path) -> Any:
        self.safe_path(
            path.relative_to(self.root)
        )

        if not path.is_file():
            raise FileNotFoundError(path)

        if path.stat().st_size > MAX_JSON_SIZE:
            raise ValueError(
                f”JSON file exceeds size limit: {path}”
            )

        with path.open(
            “r”,
            encoding=“utf-8-sig”,
        ) as source:

            return json.load(
                source,
                parse_constant=self.reject_constant,
                object_pairs_hook=self.reject_duplicate_keys,
            )

    # =========================================================================
    # 09. REPOSITORY JSON DISCOVERY
    # =========================================================================

    def discover_json_files(self) -> list[Path]:
        discovered: list[Path] = []

        def on_error(error: OSError) -> None:
            raise OSError(
                f”Repository traversal failed: {error}”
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
                if name not in EXCLUDED_DIRECTORIES
                and not (current / name).is_symlink()
            )

            for filename in sorted(filenames):
                if not filename.lower().endswith(JSON_SUFFIX):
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
                        f”JSON discovery exceeded {self.max_files} files.”
                    )

        result = sorted(
            set(discovered),
            key=lambda item: item.as_posix(),
        )

        self.report.discovered = len(result)

        self.log(
            f”Discovered {len(result)} JSON files.”
        )

        return result

    # =========================================================================
    # 10. EMPTY FILE INITIALIZATION
    # =========================================================================

    def initialize_empty_files(
        self,
        files: list[Path],
    ) -> None:

        if not self.repair:
            return

        for relative in files:
            path = self.safe_path(relative)

            try:
                if path.stat().st_size != 0:
                    continue

                changed = self.write_json(
                    relative,
                    {},
                )

                if changed:
                    self.report.initialized += 1
                    self.report.initialized_files.append(
                        relative.as_posix()
                    )

                    self.log(
                        f”INITIALIZED: {relative}”
                    )

            except (OSError, ValueError) as error:
                self.report.errors.append(
                    f”{relative}: {error}”
                )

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

                    self.log(
                        f”CREATED: {relative}”
                    )

            except (OSError, ValueError) as error:
                self.report.errors.append(
                    f”{relative}: {error}”
                )

    # =========================================================================
    # 12. MALFORMED JSON BACKUP
    # =========================================================================

    def backup_invalid(
        self,
        relative: Path,
    ) -> Path:

        source = self.safe_path(relative)

        backup_relative = (
            self.backup_dir
            / self.timestamp
            / relative
        ).with_name(
            relative.name + “.invalid”
        )

        backup = self.safe_path(backup_relative)

        if self.dry_run:
            self.log(
                f”DRY RUN: Would back up {relative}”
            )
            return backup

        backup.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        self.safe_path(backup_relative)

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{backup.name}.”,
            suffix=“.tmp”,
            dir=backup.parent,
        )

        try:
            with os.fdopen(descriptor, “wb”) as target:
                with source.open(“rb”) as original:
                    shutil.copyfileobj(
                        original,
                        target,
                    )

                target.flush()
                os.fsync(target.fileno())

            shutil.copystat(
                source,
                temporary_name,
            )

            self.safe_path(backup_relative)

            os.replace(
                temporary_name,
                backup,
            )

        except Exception:
            try:
                os.unlink(temporary_name)
            except FileNotFoundError:
                pass

            raise

        self.report.backup_files.append(
            self.relative_path(backup)
        )

        return backup

    # =========================================================================
    # 13. MALFORMED JSON RECOVERY
    # =========================================================================

    def repair_invalid_json(
        self,
        relative: Path,
        error: Exception,
    ) -> None:

        if not self.repair:
            self.report.errors.append(
                f”{relative}: {error}”
            )
            return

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

            self.warning(
                f”RECOVERY: {relative}”
            )

            self.warning(
                f”BACKUP: {backup}”
            )

            self.warning(
                f”REASON: {error}”
            )

            if self.dry_run:
                self.report.warnings.append(
                    f”Would recover malformed JSON: {relative}”
                )

        except (OSError, ValueError) as backup_error:
            self.report.errors.append(
                f”Unable to recover {relative}: {backup_error}”
            )

    # =========================================================================
    # 14. JSON VALIDATION AND NORMALIZATION
    # =========================================================================

    def process_json_file(
        self,
        relative: Path,
    ) -> None:

        path = self.safe_path(relative)

        try:
            data = self.load_json(path)

        except (
            json.JSONDecodeError,
            UnicodeDecodeError,
            ValueError,
            OSError,
        ) as error:

            self.repair_invalid_json(
                relative,
                error,
            )
            return

        if not self.normalize:
            return

        try:
            changed = self.write_json(
                relative,
                data,
            )

            if changed:
                self.report.normalized += 1

                self.report.normalized_files.append(
                    relative.as_posix()
                )

                self.log(
                    f”NORMALIZED: {relative}”
                )

        except (OSError, ValueError) as error:
            self.report.errors.append(
                f”Unable to normalize {relative}: {error}”
            )

    # =========================================================================
    # 15. FINAL VALIDATION
    # =========================================================================

    def validate_all(self) -> None:
        files = self.discover_json_files()

        for relative in files:
            path = self.safe_path(relative)

            try:
                self.load_json(path)
                self.report.validated += 1

            except Exception as error:
                self.report.errors.append(
                    f”Validation failed for {relative}: {error}”
                )

        self.log(
            f”Validated {self.report.validated} JSON files.”
        )

    # =========================================================================
    # 16. GITHUB ACTIONS OUTPUTS
    # =========================================================================

    def write_github_outputs(self) -> None:
        output_value = os.environ.get(“GITHUB_OUTPUT”)

        if not output_value:
            return

        output_path = Path(output_value)

        if output_path.is_symlink():
            raise ValueError(
                “GITHUB_OUTPUT must not be a symbolic link.”
            )

        values = {
            “changed”: str(self.report.changed).lower(),
            “successful”: str(self.report.successful).lower(),
            “generated_count”: str(self.report.generated),
            “initialized_count”: str(self.report.initialized),
            “repaired_count”: str(self.report.repaired),
            “normalized_count”: str(self.report.normalized),
            “validated_count”: str(self.report.validated),
            “unchanged_count”: str(self.report.unchanged),
            “error_count”: str(len(self.report.errors)),
            “warning_count”: str(len(self.report.warnings)),
        }

        with output_path.open(
            “a”,
            encoding=“utf-8”,
        ) as output:

            for key, value in values.items():
                if not GITHUB_OUTPUT_PATTERN.fullmatch(key):
                    raise ValueError(
                        f”Invalid GitHub Actions output name: {key}”
                    )

                output.write(
                    f”{key}={value}\n”
                )

    # =========================================================================
    # 17. JSON REPORT
    # =========================================================================

    def build_report(self) -> dict[str, Any]:
        return {
            “schema_version”: “1.0.0”,
            “application”: APP_NAME,
            “version”: APP_VERSION,
            “policy”: POLICY_ID,
            “timestamp”: datetime.now(UTC).isoformat(),
            “repository”: str(self.root),
            “configuration”: {
                “data_dir”: self.data_dir.as_posix(),
                “backup_dir”: self.backup_dir.as_posix(),
                “report_dir”: self.report_dir.as_posix(),
                “dry_run”: self.dry_run,
                “strict”: self.strict,
                “repair”: self.repair,
                “create”: self.create,
                “normalize”: self.normalize,
                “generate_report”: self.generate_report,
                “max_files”: self.max_files,
            },
            “summary”: asdict(self.report),
            “results”: {
                “successful”: self.report.successful,
                “changed”: self.report.changed,
                “generated_files”: self.report.generated_files,
                “initialized_files”: self.report.initialized_files,
                “repaired_files”: self.report.repaired_files,
                “normalized_files”: self.report.normalized_files,
                “backup_files”: self.report.backup_files,
                “changed_files”: self.report.changed_files,
                “errors”: self.report.errors,
                “warnings”: self.report.warnings,
            },
        }

    def write_report(self) -> Path:
        report_directory = self.safe_path(
            self.report_dir
        )

        report_path = (
            report_directory / REPORT_JSON_NAME
        )

        report = self.build_report()

        serialized = (
            json.dumps(
                report,
                ensure_ascii=False,
                indent=2,
                allow_nan=False,
            )
            + “\n”
        )

        self.atomic_write(
            report_path,
            serialized,
        )

        return report_path

    # =========================================================================
    # 18. CSV REPORT
    # =========================================================================

    def write_csv_report(self) -> Path:
        report_directory = self.safe_path(
            self.report_dir
        )

        report_directory.mkdir(
            parents=True,
            exist_ok=True,
        )

        report_path = (
            report_directory / REPORT_CSV_NAME
        )

        self.safe_path(
            self.report_dir / REPORT_CSV_NAME
        )

        fields = [
            “file”,
            “status”,
            “sha256”,
            “size_bytes”,
            “error”,
        ]

        rows: list[dict[str, Any]] = []

        for relative in self.discover_json_files():
            path = self.safe_path(relative)

            try:
                self.load_json(path)

                rows.append({
                    “file”: relative.as_posix(),
                    “status”: “VALID”,
                    “sha256”: self.sha256_file(path),
                    “size_bytes”: path.stat().st_size,
                    “error”: “”,
                })

            except Exception as error:
                rows.append({
                    “file”: relative.as_posix(),
                    “status”: “INVALID”,
                    “sha256”: “”,
                    “size_bytes”: (
                        path.stat().st_size
                        if path.is_file()
                        else “”
                    ),
                    “error”: str(error),
                })

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=“.schema-report.”,
            suffix=“.tmp”,
            dir=report_directory,
        )

        try:
            with os.fdopen(
                descriptor,
                “w”,
                encoding=“utf-8”,
                newline=“”,
            ) as output:

                writer = csv.DictWriter(
                    output,
                    fieldnames=fields,
                )

                writer.writeheader()
                writer.writerows(rows)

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
    # 19. EXECUTION SUMMARY
    # =========================================================================

    def print_summary(self) -> None:
        print()
        print(“=“ * 76)
        print(f”{APP_NAME} | JSON GENERATOR REPORT”)
        print(“=“ * 76)

        print(f”Version:          {APP_VERSION}”)
        print(f”Policy:           {POLICY_ID}”)
        print(f”Discovered:       {self.report.discovered}”)
        print(f”Generated:        {self.report.generated}”)
        print(f”Initialized:      {self.report.initialized}”)
        print(f”Repaired:         {self.report.repaired}”)
        print(f”Normalized:       {self.report.normalized}”)
        print(f”Validated:        {self.report.validated}”)
        print(f”Unchanged:        {self.report.unchanged}”)
        print(f”Skipped:          {self.report.skipped}”)
        print(f”Changed files:    {len(self.report.changed_files)}”)
        print(f”Backups:          {len(self.report.backup_files)}”)
        print(f”Warnings:         {len(self.report.warnings)}”)
        print(f”Errors:           {len(self.report.errors)}”)
        print(f”Duration:         {self.report.duration_seconds}s”)

        print(“-“ * 76)

        if self.report.changed_files:
            print(“CHANGED FILES:”)

            for filename in sorted(self.report.changed_files):
                print(f”  - {filename}”)

        if self.report.backup_files:
            print(“RECOVERY BACKUPS:”)

            for filename in self.report.backup_files:
                print(f”  - {filename}”)

        if self.report.warnings:
            print(“WARNINGS:”)

            for warning in self.report.warnings:
                print(f”  - {warning}”)

        if self.report.errors:
            print(“ERRORS:”)

            for error in self.report.errors:
                print(f”  - {error}”)

        print(“=“ * 76)

        if self.report.errors:
            print(“RESULT: FAILED”)
        elif self.strict and self.report.warnings:
            print(“RESULT: FAILED (STRICT MODE)”)
        else:
            print(“RESULT: PASSED”)

        print(“=“ * 76)

    # =========================================================================
    # 20. EXECUTION
    # =========================================================================

    def run(self) -> int:
        self.started_at = time.monotonic()

        self.log(
            f”Starting {APP_NAME} JSON Generator v{APP_VERSION}”
        )

        self.log(
            f”Repository: {self.root}”
        )

        try:
            discovered = self.discover_json_files()

            self.initialize_empty_files(discovered)

            self.generate_catalogs()

            discovered = self.discover_json_files()

            for relative in discovered:
                try:
                    self.process_json_file(relative)

                except Exception as error:
                    self.report.errors.append(
                        f”{relative}: {error}”
                    )

            self.validate_all()

        except Exception as error:
            self.report.errors.append(
                f”Fatal generator error: {error}”
            )

        self.report.finish(self.started_at)

        if self.generate_report and not self.dry_run:
            try:
                csv_path = self.write_csv_report()

                self.log(
                    f”CSV report: {csv_path}”
                )

                # Generate JSON last so it includes CSV report changes
                # and any report-generation errors recorded beforehand.
                json_path = self.write_report()

                self.log(
                    f”JSON report: {json_path}”
                )

            except Exception as error:
                self.report.errors.append(
                    f”Report generation failed: {error}”
                )

        self.report.finish(self.started_at)

        self.print_summary()

        try:
            self.write_github_outputs()

        except (OSError, ValueError) as error:
            self.error(
                f”Unable to write GitHub outputs: {error}”
            )

            self.report.errors.append(str(error))

        if self.report.errors:
            return 1

        if self.strict and self.report.warnings:
            return 1

        self.log(
            “JSON generation and validation completed successfully.”
        )

        return 0


# =============================================================================
# 21. COMMAND-LINE INTERFACE
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog=“schema_generator”,
        description=(
            “MedOrbits Global automated JSON catalog generator.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—data-dir”,
        default=DEFAULT_DATA_DIR,
        help=“Repository-relative JSON catalog directory.”,
    )

    parser.add_argument(
        “—backup-dir”,
        default=DEFAULT_BACKUP_DIR,
        help=“Repository-relative recovery directory.”,
    )

    parser.add_argument(
        “—report-dir”,
        default=DEFAULT_REPORT_DIR,
        help=“Repository-relative report directory.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview changes without modifying repository files.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Fail if errors or warnings are reported.”,
    )

    parser.add_argument(
        “—no-repair”,
        action=“store_true”,
        help=(
            “Do not initialize empty or repair malformed JSON files.”
        ),
    )

    parser.add_argument(
        “—no-create”,
        action=“store_true”,
        help=“Do not create missing catalog files.”,
    )

    parser.add_argument(
        “—no-normalize”,
        action=“store_true”,
        help=“Do not reformat valid JSON files.”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
        help=“Disable JSON and CSV report generation.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=MAX_DISCOVERY_FILES,
        help=“Maximum number of JSON files to discover.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”{APP_NAME} {APP_VERSION}”,
    )

    arguments = parser.parse_args()

    if not 1 <= arguments.max_files <= 1000000:
        parser.error(
            “—max-files must be between 1 and 1000000.”
        )

    return arguments


# =============================================================================
# 22. APPLICATION ENTRY POINT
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

    except (OSError, ValueError) as error:
        print(
            f”[FATAL] {error}”,
            file=sys.stderr,
        )

        return 2


if __name__ == “__main__”:
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS GLOBAL JSON CATALOG GENERATOR
# POLICY  : MO-DATA-JSON-001
# VERSION : 3.0.0
# =============================================================================
