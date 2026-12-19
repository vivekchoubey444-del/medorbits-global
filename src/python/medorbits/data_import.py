“””
MedOrbits Global
File: src/python/medorbits/data_import.py
Version: 3.2.2

Purpose:
    - Import structured JSON and CSV datasets.
    - Validate imported records.
    - Detect duplicate records.
    - Process records in configurable batches.
    - Support dry-run and preview operations.
    - Generate structured import reports.
    - Provide an adapter interface for database persistence.

Security:
    - Restrict file access to configured import directories.
    - Enforce file size and record limits.
    - Reject unsupported file types.
    - Never execute imported content.
    - Keep database persistence outside this module.

Dependencies:
    Python standard library only.
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import sys

from collections import Counter
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import (
    Any,
    Callable,
    Iterable,
    Mapping,
    Optional,
    Sequence,
)


__version__ = “3.2.2”

LOGGER = logging.getLogger(“medorbits.data_import”)


# ============================================================================
# CONFIGURATION
# ============================================================================

@dataclass(frozen=True)
class ImportConfig:
    “””Configuration for a data import operation.”””

    allowed_extensions: tuple[str, ...] = (“.json”, “.csv”)

    max_file_size_bytes: int = 50 * 1024 * 1024

    max_records: int = 100_000

    batch_size: int = 500

    encoding: str = “utf-8-sig”

    allow_empty_file: bool = False

    reject_duplicate_headers: bool = True

    reject_unknown_fields: bool = False

    skip_empty_rows: bool = True

    require_object_records: bool = True

    def __post_init__(self) -> None:
        if self.max_file_size_bytes <= 0:
            raise ValueError(“Maximum file size must be positive.”)

        if self.max_records <= 0:
            raise ValueError(“Maximum record count must be positive.”)

        if self.batch_size <= 0:
            raise ValueError(“Batch size must be positive.”)

        if not self.allowed_extensions:
            raise ValueError(“At least one extension is required.”)

        for extension in self.allowed_extensions:
            if (
                not extension.startswith(“.”)
                or extension != extension.lower()
            ):
                raise ValueError(
                    f”Invalid allowed extension: {extension}”
                )


DEFAULT_CONFIG = ImportConfig()


# ============================================================================
# EXCEPTIONS
# ============================================================================

class DataImportError(Exception):
    “””Base exception for data import failures.”””


class ImportFileError(DataImportError):
    “””Raised when an import file cannot be accessed or parsed.”””


class ImportValidationError(DataImportError):
    “””Raised when imported data fails validation.”””


class ImportLimitError(DataImportError):
    “””Raised when an import exceeds configured limits.”””


class DuplicateRecordError(DataImportError):
    “””Raised when duplicate records are detected.”””


class ImportPersistenceError(DataImportError):
    “””Raised when a persistence adapter fails.”””


# ============================================================================
# DATA STRUCTURES
# ============================================================================

@dataclass
class RecordError:
    “””Represents a record-level import error.”””

    record_number: int

    message: str

    field: Optional[str] = None

    code: str = “INVALID_RECORD”

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class ImportReport:
    “””Structured summary of an import operation.”””

    source: str

    format: str

    started_at: str

    completed_at: Optional[str] = None

    total_records: int = 0

    valid_records: int = 0

    invalid_records: int = 0

    duplicate_records: int = 0

    imported_records: int = 0

    skipped_records: int = 0

    dry_run: bool = True

    success: bool = False

    errors: list[RecordError] = field(default_factory=list)

    warnings: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            “source”: self.source,
            “format”: self.format,
            “started_at”: self.started_at,
            “completed_at”: self.completed_at,
            “total_records”: self.total_records,
            “valid_records”: self.valid_records,
            “invalid_records”: self.invalid_records,
            “duplicate_records”: self.duplicate_records,
            “imported_records”: self.imported_records,
            “skipped_records”: self.skipped_records,
            “dry_run”: self.dry_run,
            “success”: self.success,
            “errors”: [
                error.to_dict()
                for error in self.errors
            ],
            “warnings”: list(self.warnings),
        }


@dataclass(frozen=True)
class ValidationResult:
    “””Result returned by a record validator.”””

    valid: bool

    errors: tuple[str, ...] = ()

    normalized_record: Optional[dict[str, Any]] = None


# ============================================================================
# GENERAL UTILITIES
# ============================================================================

def utc_now() -> str:
    “””Return an ISO-8601 UTC timestamp.”””

    return datetime.now(timezone.utc).isoformat()


def calculate_file_hash(path: Path) -> str:
    “””Calculate SHA-256 for an import file.”””

    digest = hashlib.sha256()

    try:
        with path.open(“rb”) as file:
            for chunk in iter(
                lambda: file.read(1024 * 1024),
                b””,
            ):
                digest.update(chunk)

    except OSError as exc:
        raise ImportFileError(
            “Unable to calculate import file hash.”
        ) from exc

    return digest.hexdigest()


def normalize_field_name(value: str) -> str:
    “””Normalize a dataset field name.”””

    if not isinstance(value, str):
        raise ImportValidationError(
            “Field names must be strings.”
        )

    normalized = value.strip()

    if not normalized:
        raise ImportValidationError(
            “Empty field names are not allowed.”
        )

    if “\x00” in normalized:
        raise ImportValidationError(
            “Invalid field name.”
        )

    if normalized.startswith(“$”):
        raise ImportValidationError(
            “Reserved field names are not allowed.”
        )

    if normalized in {
        “__proto__”,
        “prototype”,
        “constructor”,
    }:
        raise ImportValidationError(
            “Unsafe field name.”
        )

    return normalized


def validate_record_shape(
    record: Any,
    *,
    require_object: bool = True,
) -> dict[str, Any]:
    “””Validate the basic shape of an imported record.”””

    if not isinstance(record, dict):
        if require_object:
            raise ImportValidationError(
                “Each record must be a JSON object or CSV row.”
            )

        return {“value”: record}

    normalized: dict[str, Any] = {}

    for key, value in record.items():
        normalized_key = normalize_field_name(key)

        if normalized_key in normalized:
            raise ImportValidationError(
                f”Duplicate normalized field: {normalized_key}”
            )

        normalized[normalized_key] = value

    return normalized


def normalize_value(value: Any) -> Any:
    “””
    Normalize common imported values.

    Does not guess dates, currencies, identifiers, or
    educational eligibility values.
    “””

    if isinstance(value, str):
        return value.strip()

    if isinstance(value, list):
        return [
            normalize_value(item)
            for item in value
        ]

    if isinstance(value, dict):
        return {
            normalize_field_name(key): normalize_value(item)
            for key, item in value.items()
        }

    return value


# ============================================================================
# FILE SECURITY
# ============================================================================

def resolve_import_file(
    source: str | Path,
    allowed_directory: str | Path,
    config: ImportConfig = DEFAULT_CONFIG,
) -> Path:
    “””
    Resolve and validate a source file.

    The resolved file must remain inside the configured
    import directory, including when symbolic links exist.
    “””

    try:
        base = Path(allowed_directory).resolve(strict=True)
        candidate = Path(source)

        if not candidate.is_absolute():
            candidate = base / candidate

        resolved = candidate.resolve(strict=True)

    except (OSError, RuntimeError) as exc:
        raise ImportFileError(
            “Import file or import directory does not exist.”
        ) from exc

    if not base.is_dir():
        raise ImportFileError(
            “Import directory is not a directory.”
        )

    try:
        resolved.relative_to(base)
    except ValueError as exc:
        raise ImportFileError(
            “Import file is outside the permitted directory.”
        ) from exc

    if not resolved.is_file():
        raise ImportFileError(
            “Import source must be a regular file.”
        )

    if resolved.suffix.lower() not in config.allowed_extensions:
        raise ImportFileError(
            “Unsupported import file format.”
        )

    if resolved.stat().st_size > config.max_file_size_bytes:
        raise ImportLimitError(
            “Import file exceeds the configured size limit.”
        )

    return resolved


# ============================================================================
# JSON IMPORT
# ============================================================================

def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate JSON object keys.”””

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ImportValidationError(
                f”Duplicate JSON key: {key}”
            )

        result[key] = value

    return result


def reject_nonstandard_json_constant(value: str) -> None:
    “””Reject NaN and Infinity JSON extensions.”””

    raise ImportValidationError(
        f”Non-standard JSON constant: {value}”
    )


def load_json_records(
    path: Path,
    config: ImportConfig = DEFAULT_CONFIG,
) -> list[dict[str, Any]]:
    “””Load records from a JSON file.”””

    try:
        with path.open(
            “r”,
            encoding=config.encoding,
        ) as file:
            data = json.load(
                file,
                object_pairs_hook=reject_duplicate_json_keys,
                parse_constant=reject_nonstandard_json_constant,
            )

    except (
        json.JSONDecodeError,
        UnicodeDecodeError,
        OSError,
        RecursionError,
        ValueError,
    ) as exc:
        raise ImportFileError(
            “Unable to parse JSON import file.”
        ) from exc

    if isinstance(data, dict):
        records = data.get(“records”, [data])

    elif isinstance(data, list):
        records = data

    else:
        raise ImportValidationError(
            “JSON root must be an object or array.”
        )

    if not isinstance(records, list):
        raise ImportValidationError(
            “JSON records must be an array.”
        )

    if not records and not config.allow_empty_file:
        raise ImportValidationError(
            “The import file contains no records.”
        )

    if len(records) > config.max_records:
        raise ImportLimitError(
            “Import record count exceeds the configured limit.”
        )

    return [
        validate_record_shape(
            record,
            require_object=config.require_object_records,
        )
        for record in records
    ]


# ============================================================================
# CSV IMPORT
# ============================================================================

def load_csv_records(
    path: Path,
    config: ImportConfig = DEFAULT_CONFIG,
) -> list[dict[str, Any]]:
    “””Load records from a CSV file.”””

    records: list[dict[str, Any]] = []

    try:
        with path.open(
            “r”,
            encoding=config.encoding,
            newline=“”,
        ) as file:

            reader = csv.reader(
                file,
                strict=True,
            )

            headers = next(reader, None)

            if not headers:
                if config.allow_empty_file:
                    return []

                raise ImportValidationError(
                    “CSV header row is missing.”
                )

            normalized_headers = [
                normalize_field_name(header)
                for header in headers
            ]

            if (
                config.reject_duplicate_headers
                and len(normalized_headers) != len(set(normalized_headers))
            ):
                raise ImportValidationError(
                    “CSV contains duplicate column names.”
                )

            if len(normalized_headers) != len(set(normalized_headers)):
                raise ImportValidationError(
                    “CSV column names must be unique.”
                )

            for row_number, row in enumerate(reader, start=2):
                if config.skip_empty_rows and not any(
                    cell.strip() for cell in row
                ):
                    continue

                if len(row) != len(normalized_headers):
                    raise ImportValidationError(
                        f”CSV row {row_number} has an invalid column count.”
                    )

                record = dict(zip(normalized_headers, row))

                records.append(
                    validate_record_shape(
                        record,
                        require_object=True,
                    )
                )

                if len(records) > config.max_records:
                    raise ImportLimitError(
                        “Import record count exceeds the configured limit.”
                    )

    except (
        csv.Error,
        UnicodeDecodeError,
        OSError,
        RecursionError,
    ) as exc:
        raise ImportFileError(
            “Unable to parse CSV import file.”
        ) from exc

    if not records and not config.allow_empty_file:
        raise ImportValidationError(
            “CSV contains no data records.”
        )

    return records


# ============================================================================
# RECORD VALIDATION
# ============================================================================

def validate_records(
    records: Sequence[dict[str, Any]],
    validator: Optional[
        Callable[[dict[str, Any]], Any]
    ] = None,
    *,
    allowed_fields: Optional[set[str]] = None,
    reject_unknown_fields: bool = False,
) -> tuple[list[dict[str, Any]], list[RecordError]]:
    “””
    Validate imported records.

    A custom validator may return:
        True
        False
        ValidationResult
        A normalized dictionary

    It may also raise an exception to reject a record.
    “””

    valid_records: list[dict[str, Any]] = []
    errors: list[RecordError] = []

    for index, original in enumerate(records, start=1):
        try:
            record = normalize_value(
                validate_record_shape(original)
            )

            if allowed_fields is not None:
                unknown_fields = (
                    set(record.keys()) - allowed_fields
                )

                if unknown_fields and reject_unknown_fields:
                    raise ImportValidationError(
                        “Unknown fields: “
                        + “, “.join(sorted(unknown_fields))
                    )

            if validator is not None:
                result = validator(dict(record))

                if isinstance(result, ValidationResult):
                    if not result.valid:
                        raise ImportValidationError(
                            “; “.join(result.errors)
                        )

                    if result.normalized_record is not None:
                        record = validate_record_shape(
                            result.normalized_record
                        )

                elif isinstance(result, dict):
                    record = validate_record_shape(result)

                elif result is False:
                    raise ImportValidationError(
                        “Custom record validation failed.”
                    )

                elif result is not True and result is not None:
                    raise ImportValidationError(
                        “Validator returned an unsupported result.”
                    )

            valid_records.append(record)

        except Exception as exc:
            errors.append(
                RecordError(
                    record_number=index,
                    message=str(exc)[:500],
                    code=“RECORD_VALIDATION_FAILED”,
                )
            )

    return valid_records, errors


# ============================================================================
# DUPLICATE DETECTION
# ============================================================================

def create_record_fingerprint(
    record: Mapping[str, Any],
    key_fields: Optional[Sequence[str]] = None,
) -> str:
    “””Create a stable SHA-256 fingerprint for a record.”””

    if not isinstance(record, Mapping):
        raise ImportValidationError(
            “Fingerprint input must be a mapping.”
        )

    if key_fields:
        payload = {
            field: record.get(field)
            for field in key_fields
        }
    else:
        payload = dict(record)

    try:
        serialized = json.dumps(
            payload,
            sort_keys=True,
            ensure_ascii=False,
            separators=(“,”, “:”),
            allow_nan=False,
        )

    except (TypeError, ValueError) as exc:
        raise ImportValidationError(
            “Record cannot be fingerprinted.”
        ) from exc

    return hashlib.sha256(
        serialized.encode(“utf-8”)
    ).hexdigest()


def remove_duplicate_records(
    records: Sequence[dict[str, Any]],
    key_fields: Optional[Sequence[str]] = None,
) -> tuple[list[dict[str, Any]], int]:
    “””Remove duplicate records while preserving input order.”””

    seen: set[str] = set()
    unique_records: list[dict[str, Any]] = []
    duplicate_count = 0

    for record in records:
        fingerprint = create_record_fingerprint(
            record,
            key_fields,
        )

        if fingerprint in seen:
            duplicate_count += 1
            continue

        seen.add(fingerprint)
        unique_records.append(record)

    return unique_records, duplicate_count


# ============================================================================
# BATCH PROCESSING
# ============================================================================

def iter_batches(
    records: Sequence[dict[str, Any]],
    batch_size: int = DEFAULT_CONFIG.batch_size,
) -> Iterable[list[dict[str, Any]]]:
    “””Yield records in fixed-size batches.”””

    if batch_size <= 0:
        raise ValueError(
            “Batch size must be greater than zero.”
        )

    for start in range(0, len(records), batch_size):
        yield list(records[start:start + batch_size])


# ============================================================================
# IMPORT ENGINE
# ============================================================================

class DataImporter:
    “””
    Main data import engine.

    The persistence callback receives one batch of validated
    records and must either commit the complete batch or roll
    it back. Cross-batch atomicity is the adapter’s responsibility.
    “””

    def __init__(
        self,
        *,
        allowed_directory: str | Path,
        config: ImportConfig = DEFAULT_CONFIG,
        validator: Optional[
            Callable[[dict[str, Any]], Any]
        ] = None,
        persistence_callback: Optional[
            Callable[[list[dict[str, Any]]], Any]
        ] = None,
        duplicate_key_fields: Optional[
            Sequence[str]
        ] = None,
        allowed_fields: Optional[set[str]] = None,
    ) -> None:

        self.allowed_directory = Path(allowed_directory)
        self.config = config
        self.validator = validator
        self.persistence_callback = persistence_callback
        self.duplicate_key_fields = duplicate_key_fields
        self.allowed_fields = allowed_fields

    def load(self, source: str | Path) -> tuple[Path, list[dict[str, Any]]]:
        “””Resolve and load an import file.”””

        path = resolve_import_file(
            source,
            self.allowed_directory,
            self.config,
        )

        if path.suffix.lower() == “.json”:
            records = load_json_records(
                path,
                self.config,
            )

        elif path.suffix.lower() == “.csv”:
            records = load_csv_records(
                path,
                self.config,
            )

        else:
            raise ImportFileError(
                “Unsupported import format.”
            )

        return path, records

    def import_file(
        self,
        source: str | Path,
        *,
        dry_run: bool = True,
        stop_on_error: bool = False,
        remove_duplicates: bool = True,
    ) -> ImportReport:
        “””Execute a complete import operation.”””

        started_at = utc_now()

        report = ImportReport(
            source=str(source),
            format=Path(source).suffix.lower().lstrip(“.”),
            started_at=started_at,
            dry_run=dry_run,
        )

        try:
            path, records = self.load(source)

            report.source = path.name
            report.total_records = len(records)

            valid_records, errors = validate_records(
                records,
                validator=self.validator,
                allowed_fields=self.allowed_fields,
                reject_unknown_fields=(
                    self.config.reject_unknown_fields
                ),
            )

            report.errors.extend(errors)
            report.invalid_records = len(errors)

            if stop_on_error and errors:
                raise ImportValidationError(
                    “Import stopped because validation errors were found.”
                )

            if remove_duplicates:
                valid_records, duplicate_count = (
                    remove_duplicate_records(
                        valid_records,
                        self.duplicate_key_fields,
                    )
                )

                report.duplicate_records = duplicate_count

            report.valid_records = len(valid_records)
            report.skipped_records = (
                report.invalid_records +
                report.duplicate_records
            )

            if not dry_run:
                if self.persistence_callback is None:
                    raise ImportPersistenceError(
                        “Persistence callback is required for live imports.”
                    )

                for batch_number, batch in enumerate(
                    iter_batches(
                        valid_records,
                        self.config.batch_size,
                    ),
                    start=1,
                ):
                    try:
                        result = self.persistence_callback(
                            [dict(record) for record in batch]
                        )

                        if result is False:
                            raise ImportPersistenceError(
                                f”Batch {batch_number} was rejected.”
                            )

                        report.imported_records += len(batch)

                    except Exception as exc:
                        raise ImportPersistenceError(
                            f”Persistence failed for batch {batch_number}.”
                        ) from exc

            report.success = (
                report.invalid_records == 0
                and report.imported_records == len(valid_records)
            )

            if dry_run:
                report.success = report.invalid_records == 0

        except DataImportError as exc:
            report.success = False
            report.warnings.append(str(exc))

            LOGGER.warning(
                “Data import failed: %s”,
                type(exc).__name__,
            )

            if stop_on_error:
                raise

        except Exception as exc:
            report.success = False
            report.warnings.append(
                “Unexpected import failure.”
            )

            LOGGER.exception(
                “Unexpected data import failure.”
            )

            if stop_on_error:
                raise DataImportError(
                    “Unexpected data import failure.”
                ) from exc

        finally:
            report.completed_at = utc_now()

        return report


# ============================================================================
# REPORT EXPORT
# ============================================================================

def export_import_report(
    report: ImportReport,
    destination: str | Path,
) -> Path:
    “””Write an import report as JSON.”””

    path = Path(destination)

    try:
        path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        temporary = path.with_name(
            f”.{path.name}.{os.getpid()}.tmp”
        )

        with temporary.open(
            “w”,
            encoding=“utf-8”,
        ) as file:
            json.dump(
                report.to_dict(),
                file,
                ensure_ascii=False,
                indent=2,
            )

            file.write(“\n”)
            file.flush()
            os.fsync(file.fileno())

        temporary.replace(path)

    except OSError as exc:
        raise ImportFileError(
            “Unable to export import report.”
        ) from exc

    return path


# ============================================================================
# COMMAND-LINE INTERFACE
# ============================================================================

def build_argument_parser() -> argparse.ArgumentParser:
    “””Create the command-line argument parser.”””

    parser = argparse.ArgumentParser(
        description=“MedOrbits structured data import utility.”
    )

    parser.add_argument(
        “source”,
        help=“Import file inside the configured import directory.”,
    )

    parser.add_argument(
        “—import-dir”,
        default=“data/staging”,
        help=“Permitted import directory.”,
    )

    parser.add_argument(
        “—report”,
        default=None,
        help=“Optional JSON report output path.”,
    )

    parser.add_argument(
        “—live”,
        action=“store_true”,
        help=“Request a live import.”,
    )

    parser.add_argument(
        “—batch-size”,
        type=int,
        default=DEFAULT_CONFIG.batch_size,
    )

    parser.add_argument(
        “—stop-on-error”,
        action=“store_true”,
        help=“Stop when validation or import fails.”,
    )

    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    “””Run the command-line import preview.”””

    parser = build_argument_parser()
    args = parser.parse_args(argv)

    config = ImportConfig(
        batch_size=args.batch_size,
    )

    if args.live:
        parser.error(
            “Live CLI imports require an explicitly configured “
            “application persistence adapter. Use DataImporter “
            “from application code.”
        )

    importer = DataImporter(
        allowed_directory=args.import_dir,
        config=config,
    )

    try:
        report = importer.import_file(
            args.source,
            dry_run=True,
            stop_on_error=args.stop_on_error,
        )

        print(
            json.dumps(
                report.to_dict(),
                ensure_ascii=False,
                indent=2,
            )
        )

        if args.report:
            export_import_report(
                report,
                args.report,
            )

        return 0 if report.success else 1

    except DataImportError:
        LOGGER.error(
            “Import operation could not be completed.”
        )
        return 1


# ============================================================================
# PUBLIC API
# ============================================================================

__all__ = [
    “ImportConfig”,
    “DEFAULT_CONFIG”,
    “DataImportError”,
    “ImportFileError”,
    “ImportValidationError”,
    “ImportLimitError”,
    “DuplicateRecordError”,
    “ImportPersistenceError”,
    “RecordError”,
    “ImportReport”,
    “ValidationResult”,
    “DataImporter”,
    “utc_now”,
    “calculate_file_hash”,
    “normalize_field_name”,
    “validate_record_shape”,
    “normalize_value”,
    “resolve_import_file”,
    “load_json_records”,
    “load_csv_records”,
    “validate_records”,
    “create_record_fingerprint”,
    “remove_duplicate_records”,
    “iter_batches”,
    “export_import_report”,
    “build_argument_parser”,
    “main”,
]


if __name__ == “__main__”:
    logging.basicConfig(
        level=logging.INFO,
        format=“%(asctime)s %(levelname)s %(name)s: %(message)s”,
    )

    sys.exit(main())
