
#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS GLOBAL | ADVANCED JSON SCHEMA GENERATOR
File: /.github/scripts/schema_generator.py
Version: 1.0.0
Python: >= 3.12
Platform: GitHub Actions | Local Development

PURPOSE
    - Discover repository JSON files.
    - Initialize empty JSON files.
    - Create missing MedOrbits JSON catalogs.
    - Repair malformed JSON with recoverable backups.
    - Normalize JSON formatting.
    - Validate JSON syntax and duplicate keys.
    - Validate generated catalog files.
    - Export GitHub Actions outputs.
    - Generate an execution summary.

EXECUTION
    python .github/scripts/schema_generator.py

OPTIONS
    —root .
    —data-dir data
    —backup-dir .json-recovery-backups
    —dry-run
    —strict
    —no-repair
    —no-create
    —no-normalize

SECURITY
    - Prevents repository path traversal.
    - Does not follow symbolic links.
    - Preserves malformed source files before repair.
    - Does not invent application records.
    - Does not access credentials or secrets.

IMPORTANT
    Git commit and push are handled by the GitHub Actions workflow.
===============================================================================
“””

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import tempfile

from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


# =============================================================================
# 01. APPLICATION CONSTANTS
# =============================================================================

APP_NAME = “MedOrbits Global”
APP_VERSION = “1.0.0”

DEFAULT_DATA_DIR = “data”
DEFAULT_BACKUP_DIR = “.json-recovery-backups”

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
    “.json-recovery-backups”,
}

JSON_SUFFIX = “.json”


# =============================================================================
# 02. EXECUTION STATE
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

    changed_files: list[str] = field(default_factory=list)
    generated_files: list[str] = field(default_factory=list)
    repaired_files: list[str] = field(default_factory=list)
    backup_files: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    started_at: str = field(
        default_factory=lambda: datetime.now(UTC).isoformat()
    )

    finished_at: str | None = None

    @property
    def changed(self) -> bool:
        return bool(self.changed_files)

    @property
    def successful(self) -> bool:
        return not self.errors

    def finish(self) -> None:
        self.finished_at = datetime.now(UTC).isoformat()


# =============================================================================
# 03. JSON SCHEMA GENERATOR
# =============================================================================

class SchemaGenerator:
    “””Repository-wide JSON discovery, repair, generation and validation.”””

    def __init__(
        self,
        root: Path,
        data_dir: str = DEFAULT_DATA_DIR,
        backup_dir: str = DEFAULT_BACKUP_DIR,
        *,
        dry_run: bool = False,
        strict: bool = False,
        repair: bool = True,
        create: bool = True,
        normalize: bool = True,
    ) -> None:

        self.root = root.resolve()

        self.data_dir = Path(data_dir)
        self.backup_dir = Path(backup_dir)

        self.dry_run = dry_run
        self.strict = strict
        self.repair = repair
        self.create = create
        self.normalize = normalize

        self.timestamp = datetime.now(UTC).strftime(
            “%Y%m%dT%H%M%SZ”
        )

        self.report = GeneratorReport()

        if not self.root.is_dir():
            raise ValueError(
                f”Repository root does not exist: {self.root}”
            )

        if self.data_dir.is_absolute():
            raise ValueError(
                “Data directory must be repository-relative.”
            )

        if self.backup_dir.is_absolute():
            raise ValueError(
                “Backup directory must be repository-relative.”
            )

        if self.data_dir == self.backup_dir:
            raise ValueError(
                “Data and backup directories must be different.”
            )

    # =========================================================================
    # 04. LOGGING
    # =========================================================================

    @staticmethod
    def log(message: str) -> None:
        print(f”[MEDORBITS] {message}”, flush=True)

    @staticmethod
    def warning(message: str) -> None:
        print(f”[WARNING] {message}”, flush=True)

    @staticmethod
    def error(message: str) -> None:
        print(f”[ERROR] {message}”, file=sys.stderr, flush=True)

    # =========================================================================
    # 05. SAFE PATH RESOLUTION
    # =========================================================================

    def safe_path(self, relative: Path) -> Path:
        “””Resolve a path without permitting repository escape.”””

        if relative.is_absolute():
            raise ValueError(
                f”Absolute paths are not permitted: {relative}”
            )

        destination = (self.root / relative).resolve()

        if not destination.is_relative_to(self.root):
            raise ValueError(
                f”Path escapes repository root: {relative}”
            )

        return destination

    def check_existing_path(self, path: Path) -> None:
        “””Reject symlinks in the destination path.”””

        current = self.root

        for part in path.relative_to(self.root).parts:
            current = current / part

            if current.is_symlink():
                raise ValueError(
                    f”Symbolic links are not supported: {current}”
                )

    # =========================================================================
    # 06. CHANGE TRACKING
    # =========================================================================

    def record_change(self, path: Path) -> None:
        relative = str(path.relative_to(self.root))

        if relative not in self.report.changed_files:
            self.report.changed_files.append(relative)

    # =========================================================================
    # 07. ATOMIC JSON WRITER
    # =========================================================================

    def write_json(
        self,
        relative: Path,
        data: Any,
    ) -> bool:

        destination = self.safe_path(relative)

        self.check_existing_path(destination)

        serialized = (
            json.dumps(
                data,
                ensure_ascii=False,
                indent=2,
                allow_nan=False,
            )
            + “\n”
        )

        if destination.is_file():
            existing = destination.read_text(
                encoding=“utf-8”
            )

            if existing == serialized:
                self.report.unchanged += 1
                return False

        if self.dry_run:
            self.log(f”DRY RUN: Would write {relative}”)
            return True

        destination.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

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

                temporary.write(serialized)
                temporary.flush()
                os.fsync(temporary.fileno())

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
        with path.open(
            “r”,
            encoding=“utf-8”,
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

        for directory, directories, filenames in os.walk(
            self.root,
            followlinks=False,
        ):

            current = Path(directory)

            directories[:] = sorted(
                name
                for name in directories
                if name not in EXCLUDED_DIRECTORIES
                and not (current / name).is_symlink()
            )

            for filename in filenames:

                if not filename.lower().endswith(JSON_SUFFIX):
                    continue

                candidate = current / filename

                if candidate.is_symlink():
                    continue

                if not candidate.is_file():
                    continue

                relative = candidate.relative_to(self.root)

                if self.backup_dir in relative.parents:
                    continue

                discovered.append(relative)

        result = sorted(set(discovered))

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
                    self.log(f”INITIALIZED: {relative}”)

            except OSError as error:
                self.report.errors.append(
                    f”{relative}: {error}”
                )

    # =========================================================================
    # 11. MISSING CATALOG GENERATION
    # =========================================================================

    def generate_catalogs(self) -> None:

        if not self.create:
            return

        catalog_root = self.safe_path(
            self.data_dir
        )

        self.check_existing_path(catalog_root)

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
                        str(relative)
                    )

                    self.log(f”CREATED: {relative}”)

            except (OSError, ValueError) as error:
                self.report.errors.append(
                    f”{relative}: {error}”
                )

    # =========================================================================
    # 12. INVALID JSON BACKUP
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
        )

        backup = self.safe_path(
            backup_relative.parent
            / f”{backup_relative.name}.invalid”
        )

        self.check_existing_path(source)

        if self.dry_run:
            self.log(
                f”DRY RUN: Would back up {relative}”
            )
            return backup

        backup.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        shutil.copy2(
            source,
            backup,
        )

        self.report.backup_files.append(
            str(backup.relative_to(self.root))
        )

        return backup

    # =========================================================================
    # 13. JSON REPAIR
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

            self.write_json(
                relative,
                {},
            )

            if not self.dry_run:
                self.report.repaired += 1

                self.report.repaired_files.append(
                    str(relative)
                )

            self.warning(
                f”REPAIRED: {relative}”
            )

            self.warning(
                f”BACKUP: {backup}”
            )

            self.warning(
                f”REASON: {error}”
            )

        except (OSError, ValueError) as backup_error:
            self.report.errors.append(
                f”Unable to repair {relative}: {backup_error}”
            )

    # =========================================================================
    # 14. VALIDATION AND NORMALIZATION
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
                self.log(f”NORMALIZED: {relative}”)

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

        output_path = os.environ.get(
            “GITHUB_OUTPUT”
        )

        if not output_path:
            return

        values = {
            “changed”: str(self.report.changed).lower(),
            “generated_count”: str(self.report.generated),
            “initialized_count”: str(self.report.initialized),
            “repaired_count”: str(self.report.repaired),
            “normalized_count”: str(self.report.normalized),
            “validated_count”: str(self.report.validated),
            “error_count”: str(len(self.report.errors)),
        }

        with Path(output_path).open(
            “a”,
            encoding=“utf-8”,
        ) as output:

            for key, value in values.items():
                output.write(
                    f”{key}={value}\n”
                )

    # =========================================================================
    # 17. EXECUTION SUMMARY
    # =========================================================================

    def print_summary(self) -> None:

        self.report.finish()

        print()
        print(“=“ * 72)
        print(f”{APP_NAME} | JSON GENERATOR REPORT”)
        print(“=“ * 72)

        print(f”Version:       {APP_VERSION}”)
        print(f”Discovered:    {self.report.discovered}”)
        print(f”Generated:     {self.report.generated}”)
        print(f”Initialized:   {self.report.initialized}”)
        print(f”Repaired:      {self.report.repaired}”)
        print(f”Normalized:    {self.report.normalized}”)
        print(f”Validated:     {self.report.validated}”)
        print(f”Unchanged:     {self.report.unchanged}”)
        print(f”Changed files: {len(self.report.changed_files)}”)
        print(f”Errors:        {len(self.report.errors)}”)

        print(“-“ * 72)

        if self.report.changed_files:
            print(“CHANGED FILES:”)

            for filename in sorted(
                self.report.changed_files
            ):
                print(f”  - {filename}”)

        if self.report.backup_files:
            print(“RECOVERY BACKUPS:”)

            for filename in self.report.backup_files:
                print(f”  - {filename}”)

        if self.report.errors:
            print(“ERRORS:”)

            for error in self.report.errors:
                print(f”  - {error}”)

        print(“=“ * 72)

    # =========================================================================
    # 18. MAIN EXECUTION
    # =========================================================================

    def run(self) -> int:

        self.log(
            f”Starting {APP_NAME} JSON Generator v{APP_VERSION}”
        )

        self.log(
            f”Repository: {self.root}”
        )

        try:
            discovered = self.discover_json_files()

            self.initialize_empty_files(
                discovered
            )

            self.generate_catalogs()

            # Rediscover after creating new catalogs.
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

        self.print_summary()

        self.write_github_outputs()

        if self.report.errors:
            return 1

        if self.strict and self.report.warnings:
            return 1

        self.log(
            “JSON generation and validation completed successfully.”
        )

        return 0


# =============================================================================
# 19. COMMAND-LINE INTERFACE
# =============================================================================

def parse_arguments() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        prog=“schema_generator”,
        description=(
            “MedOrbits Global automated JSON schema generator.”
        ),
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
        “—dry-run”,
        action=“store_true”,
        help=“Preview changes without modifying files.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Enable strict execution behavior.”,
    )

    parser.add_argument(
        “—no-repair”,
        action=“store_true”,
        help=“Do not repair empty or malformed JSON files.”,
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

    return parser.parse_args()


# =============================================================================
# 20. APPLICATION ENTRY POINT
# =============================================================================

def main() -> int:

    arguments = parse_arguments()

    try:
        generator = SchemaGenerator(
            root=Path(arguments.root),
            data_dir=arguments.data_dir,
            backup_dir=arguments.backup_dir,
            dry_run=arguments.dry_run,
            strict=arguments.strict,
            repair=not arguments.no_repair,
            create=not arguments.no_create,
            normalize=not arguments.no_normalize,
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
# END OF MEDORBITS JSON SCHEMA GENERATOR
# =============================================================================
