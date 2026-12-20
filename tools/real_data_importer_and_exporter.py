#!/usr/bin/env python3
# MedOrbits Global
# Real Data Importer, Exporter and Compilation Validator
# =======================================================
#
# File:
#     tools/real_data_importer_and_exporter.py
#
# Version:
#     2.0.0
#
# Policy:
#     MO-DATA-IMPORT-EXPORT-001
#
# Compatibility:
#     Python >= 3.10
#     Standard library by default.
#     Optional jsonschema package for JSON Schema validation.
#
# Features:
#     - Import JSON, CSV and JSON Lines (JSONL).
#     - Export JSON, CSV and JSONL.
#     - Convert between supported formats.
#     - Strict JSON parsing and duplicate-key detection.
#     - Structural data validation.
#     - Optional JSON Schema validation.
#     - CSV header and row-width validation.
#     - UTF-8 and UTF-8-BOM support.
#     - Repository-boundary enforcement.
#     - Symbolic-link protection.
#     - Atomic file writes.
#     - Timestamped, SHA-256-verified backups.
#     - Safe destination replacement.
#     - Dry-run operations.
#     - Configurable input size limits.
#     - Python source compilation without execution.
#     - Recursive compilation discovery.
#     - Excluded directory support.
#     - Machine-readable JSON reports.
#     - No network access.
#     - No imported-data execution.
#     - No automatic database writes.
#
# Commands:
#     python tools/real_data_importer_and_exporter.py —help
#
#     python tools/real_data_importer_and_exporter.py import \
#         assets/data/colleges.csv \
#         assets/data/colleges.json
#
#     python tools/real_data_importer_and_exporter.py export \
#         assets/data/colleges.json \
#         storage/exports/colleges.csv
#
#     python tools/real_data_importer_and_exporter.py validate \
#         assets/data/colleges.json
#
#     python tools/real_data_importer_and_exporter.py validate \
#         assets/data/colleges.json \
#         —schema config/schemas/colleges.schema.json
#
#     python tools/real_data_importer_and_exporter.py compile
#
#     python tools/real_data_importer_and_exporter.py compile \
#         —path scripts \
#         —path tools
#
#     python tools/real_data_importer_and_exporter.py compile \
#         —exclude tests \
#         —exclude migrations
#
#     python tools/real_data_importer_and_exporter.py import \
#         input.csv output.json —dry-run
#
#     python tools/real_data_importer_and_exporter.py import \
#         input.csv output.json —force
#
# Safety:
#     - No automatic deletion of user data.
#     - No network requests.
#     - No execution of imported data.
#     - No automatic database modifications.
#     - No silent overwriting.
#     - Existing destinations are backed up before replacement.
#     - Input size limits are enforced.
#     - Temporary files are cleaned up where possible.

from __future__ import annotations

import argparse
import ast
import csv
from collections.abc import Mapping
from datetime import UTC, datetime
import hashlib
import io
import json
import math
import os
from pathlib import Path
import shutil
import stat
import sys
import tempfile
import tokenize
from typing import Any
import uuid


# =============================================================================
# APPLICATION CONFIGURATION
# =============================================================================

SCRIPT_PATH = Path(__file__).resolve()
REPO_ROOT = SCRIPT_PATH.parent.parent.resolve()

TOOL_NAME = “MedOrbits Real Data Importer and Exporter”
TOOL_VERSION = “2.0.0”
POLICY_ID = “MO-DATA-IMPORT-EXPORT-001”

SUPPORTED_EXTENSIONS = {
    “.json”,
    “.jsonl”,
    “.csv”,
}

DEFAULT_MAX_INPUT_BYTES = 100 * 1024 * 1024

MAX_CSV_FIELD_SIZE = DEFAULT_MAX_INPUT_BYTES

DEFAULT_EXCLUDED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “node_modules”,
    “.tox”,
    “.mypy_cache”,
    “.pytest_cache”,
    “.ruff_cache”,
    “.next”,
    “.turbo”,
    “dist”,
    “build”,
    “coverage”,
}

EXIT_OK = 0
EXIT_ERROR = 1
EXIT_USAGE = 2
EXIT_INTERRUPTED = 130

csv.field_size_limit(MAX_CSV_FIELD_SIZE)


# =============================================================================
# EXCEPTIONS
# =============================================================================

class DataToolError(Exception):
    “””Expected operational error.”””


class DataValidationError(DataToolError):
    “””Data validation failure.”””


# =============================================================================
# GENERAL UTILITIES
# =============================================================================

def utc_now() -> str:
    return datetime.now(UTC).isoformat()


def log(message: str) -> None:
    print(
        f”[MedOrbits Data] {message}”,
        file=sys.stderr,
    )


def emit_json(value: Any) -> None:
    print(
        json.dumps(
            value,
            ensure_ascii=False,
            indent=2,
            sort_keys=True,
            allow_nan=False,
        )
    )


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    try:
        with path.open(“rb”) as source:
            for chunk in iter(
                lambda: source.read(1024 * 1024),
                b””,
            ):
                digest.update(chunk)

    except OSError as exc:
        raise DataToolError(
            f”Cannot calculate file checksum: {exc}”
        ) from exc

    return digest.hexdigest()


def relative_path(path: Path) -> str:
    try:
        return path.relative_to(REPO_ROOT).as_posix()
    except ValueError as exc:
        raise DataToolError(
            f”Path is outside repository: {path}”
        ) from exc


def validate_repository() -> None:
    if not REPO_ROOT.is_dir():
        raise DataToolError(
            f”Repository root does not exist: {REPO_ROOT}”
        )

    if REPO_ROOT.is_symlink():
        raise DataToolError(
            “Repository root cannot be a symbolic link.”
        )


def validate_extension(path: Path) -> str:
    extension = path.suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise DataToolError(
            f”Unsupported format: {extension or ‘(no extension)’}. “
            f”Supported formats: {‘, ‘.join(sorted(SUPPORTED_EXTENSIONS))}”
        )

    return extension


# =============================================================================
# REPOSITORY PATH SECURITY
# =============================================================================

def resolve_repo_path(
    value: str,
    *,
    must_exist: bool,
    allow_repo_root: bool = False,
) -> Path:
    “””
    Resolve repository-relative or absolute paths.

    Reject:
        - Path traversal outside the repository.
        - Symbolic links in existing path components.
        - Non-regular source files.
        - Invalid repository-root file operations.
    “””

    if not value:
        raise DataToolError(“A file path cannot be empty.”)

    raw = Path(value).expanduser()

    candidate = (
        raw
        if raw.is_absolute()
        else REPO_ROOT / raw
    )

    candidate = Path(
        os.path.abspath(candidate)
    )

    try:
        relative = candidate.relative_to(REPO_ROOT)
    except ValueError as exc:
        raise DataToolError(
            f”Path escapes repository root: {value}”
        ) from exc

    if candidate == REPO_ROOT and not allow_repo_root:
        raise DataToolError(
            “Repository root cannot be used as a file.”
        )

    current = REPO_ROOT

    for part in relative.parts:
        current = current / part

        try:
            if current.is_symlink():
                raise DataToolError(
                    f”Symbolic links are prohibited: {current}”
                )
        except OSError as exc:
            raise DataToolError(
                f”Cannot inspect path component: {current}”
            ) from exc

    if must_exist:
        if not candidate.exists():
            raise DataToolError(
                f”File does not exist: {candidate}”
            )

        if not candidate.is_file():
            raise DataToolError(
                f”Expected a regular file: {candidate}”
            )

        try:
            resolved = candidate.resolve(strict=True)
            resolved.relative_to(REPO_ROOT)
        except (OSError, ValueError) as exc:
            raise DataToolError(
                f”File resolves outside repository: {candidate}”
            ) from exc

    return candidate


def ensure_safe_directories(directory: Path) -> None:
    “””
    Create missing parent directories one component at a time.

    Recheck each component to reject symbolic links.
    “””

    directory = resolve_repo_path(
        str(directory),
        must_exist=False,
        allow_repo_root=True,
    )

    relative = directory.relative_to(REPO_ROOT)
    current = REPO_ROOT

    for part in relative.parts:
        current = current / part

        if current.is_symlink():
            raise DataToolError(
                f”Symbolic-link directory rejected: {current}”
            )

        if current.exists():
            if not current.is_dir():
                raise DataToolError(
                    f”Expected a directory: {current}”
                )
        else:
            try:
                current.mkdir()
            except FileExistsError:
                if not current.is_dir() or current.is_symlink():
                    raise DataToolError(
                        f”Unsafe directory creation race: {current}”
                    )
            except OSError as exc:
                raise DataToolError(
                    f”Cannot create directory {current}: {exc}”
                ) from exc

        if current.is_symlink():
            raise DataToolError(
                f”Symbolic-link directory rejected: {current}”
            )


# =============================================================================
# INPUT HANDLING
# =============================================================================

def read_input(
    path: Path,
    *,
    max_bytes: int = DEFAULT_MAX_INPUT_BYTES,
) -> bytes:
    try:
        file_stat = path.stat()
    except OSError as exc:
        raise DataToolError(
            f”Cannot inspect input file: {exc}”
        ) from exc

    if not stat.S_ISREG(file_stat.st_mode):
        raise DataToolError(
            “Input must be a regular file.”
        )

    if file_stat.st_size > max_bytes:
        raise DataToolError(
            f”Input exceeds maximum size of {max_bytes} bytes.”
        )

    try:
        with path.open(“rb”) as source:
            data = source.read(max_bytes + 1)

    except OSError as exc:
        raise DataToolError(
            f”Cannot read input file: {exc}”
        ) from exc

    if len(data) > max_bytes:
        raise DataToolError(
            “Input exceeded its permitted size while reading.”
        )

    return data


def decode_text(
    data: bytes,
    source: str,
) -> str:
    try:
        return data.decode(“utf-8-sig”)

    except UnicodeDecodeError as exc:
        raise DataToolError(
            f”{source} is not valid UTF-8 text.”
        ) from exc


# =============================================================================
# STRICT JSON PARSING
# =============================================================================

def reject_nonstandard_json_constant(
    value: str,
) -> None:
    raise ValueError(
        f”Non-standard JSON constant: {value}”
    )


def reject_duplicate_json_keys(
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


def parse_json_strict(
    text: str,
    source: str,
) -> Any:
    try:
        return json.loads(
            text,
            parse_constant=reject_nonstandard_json_constant,
            object_pairs_hook=reject_duplicate_json_keys,
        )

    except json.JSONDecodeError as exc:
        raise DataToolError(
            f”Invalid JSON in {source}: “
            f”line {exc.lineno}, “
            f”column {exc.colno}: “
            f”{exc.msg}”
        ) from exc

    except ValueError as exc:
        raise DataToolError(
            f”Invalid JSON in {source}: {exc}”
        ) from exc

    except RecursionError as exc:
        raise DataToolError(
            f”JSON nesting is too deep in {source}.”
        ) from exc


# =============================================================================
# JSON LINES PARSING
# =============================================================================

def parse_jsonl(
    text: str,
    source: str,
) -> list[Any]:
    records: list[Any] = []

    for line_number, line in enumerate(
        text.splitlines(),
        start=1,
    ):
        if not line.strip():
            continue

        try:
            record = json.loads(
                line,
                parse_constant=reject_nonstandard_json_constant,
                object_pairs_hook=reject_duplicate_json_keys,
            )

            records.append(record)

        except (
            json.JSONDecodeError,
            ValueError,
            RecursionError,
        ) as exc:
            raise DataToolError(
                f”Invalid JSONL in {source}, “
                f”line {line_number}: {exc}”
            ) from exc

    return records


# =============================================================================
# CSV PARSING
# =============================================================================

def parse_csv(
    text: str,
    source: str,
) -> list[dict[str, str]]:
    stream = io.StringIO(
        text,
        newline=“”,
    )

    try:
        reader = csv.DictReader(
            stream,
            strict=True,
        )

        headers = reader.fieldnames

        if not headers:
            raise DataToolError(
                f”CSV file has no header row: {source}”
            )

        normalized_headers = [
            header.strip()
            if isinstance(header, str)
            else “”
            for header in headers
        ]

        if any(not header for header in normalized_headers):
            raise DataToolError(
                f”CSV contains empty column names: {source}”
            )

        if len(set(normalized_headers)) != len(normalized_headers):
            raise DataToolError(
                f”CSV contains duplicate column names: {source}”
            )

        if normalized_headers != headers:
            raise DataToolError(
                f”CSV headers contain leading or trailing whitespace: {source}”
            )

        rows: list[dict[str, str]] = []

        for line_number, row in enumerate(
            reader,
            start=2,
        ):
            if None in row:
                raise DataToolError(
                    f”CSV row {line_number} has extra columns.”
                )

            if any(
                value is None
                for value in row.values()
            ):
                raise DataToolError(
                    f”CSV row {line_number} has missing columns.”
                )

            rows.append(dict(row))

        return rows

    except csv.Error as exc:
        raise DataToolError(
            f”Invalid CSV in {source}: {exc}”
        ) from exc


# =============================================================================
# DATA LOADING
# =============================================================================

def parse_data(
    data: bytes,
    extension: str,
    source: str,
) -> Any:
    text = decode_text(
        data,
        source,
    )

    if extension == “.json”:
        return parse_json_strict(
            text,
            source,
        )

    if extension == “.jsonl”:
        return parse_jsonl(
            text,
            source,
        )

    if extension == “.csv”:
        return parse_csv(
            text,
            source,
        )

    raise DataToolError(
        f”Unsupported format: {extension}”
    )


def load_data(
    path: Path,
    *,
    max_bytes: int = DEFAULT_MAX_INPUT_BYTES,
) -> Any:
    extension = validate_extension(path)

    return parse_data(
        read_input(
            path,
            max_bytes=max_bytes,
        ),
        extension,
        relative_path(path),
    )


# =============================================================================
# STRUCTURAL VALIDATION
# =============================================================================

def inspect_values(
    value: Any,
    *,
    path: str = “$”,
    errors: list[str],
) -> None:
    “””
    Recursively detect values that cannot be represented safely in JSON.
    “””

    if isinstance(value, float):
        if not math.isfinite(value):
            errors.append(
                f”Non-finite numeric value at {path}.”
            )

    elif isinstance(value, Mapping):
        for key, item in value.items():
            if not isinstance(key, str):
                errors.append(
                    f”Non-string object key at {path}.”
                )
                continue

            inspect_values(
                item,
                path=f”{path}.{key}”,
                errors=errors,
            )

    elif isinstance(value, list):
        for index, item in enumerate(value):
            inspect_values(
                item,
                path=f”{path}[{index}]”,
                errors=errors,
            )


def validate_data(
    data: Any,
) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []

    if isinstance(data, list):
        record_count = len(data)

        if not data:
            warnings.append(
                “Dataset is empty.”
            )

        non_object_indices = [
            index
            for index, item in enumerate(data)
            if not isinstance(item, Mapping)
        ]

        if non_object_indices:
            errors.append(
                “Record arrays must contain JSON objects. “
                f”Invalid indices: {non_object_indices[:20]}”
            )

        object_records = [
            item
            for item in data
            if isinstance(item, Mapping)
        ]

        if object_records:
            first_keys = set(
                object_records[0].keys()
            )

            for index, record in enumerate(
                object_records[1:],
                start=1,
            ):
                if set(record.keys()) != first_keys:
                    warnings.append(
                        “Record fields differ from the first object “
                        f”at object-record index {index}.”
                    )

    elif isinstance(data, Mapping):
        record_count = 1

        if not data:
            warnings.append(
                “Top-level object is empty.”
            )

    else:
        record_count = 0

        errors.append(
            “Top-level data must be a JSON object or an array of records.”
        )

    inspect_values(
        data,
        errors=errors,
    )

    return {
        “valid”: not errors,
        “record_count”: record_count,
        “errors”: errors,
        “warnings”: warnings,
    }


# =============================================================================
# OPTIONAL JSON SCHEMA VALIDATION
# =============================================================================

def validate_schema(
    data: Any,
    schema_path: str | None,
) -> dict[str, Any]:
    if not schema_path:
        return {
            “enabled”: False,
            “valid”: None,
            “errors”: [],
        }

    path = resolve_repo_path(
        schema_path,
        must_exist=True,
    )

    if path.suffix.lower() != “.json”:
        raise DataToolError(
            “JSON Schema files must use the .json extension.”
        )

    schema = load_data(path)

    if not isinstance(schema, Mapping):
        raise DataToolError(
            “JSON Schema must be a JSON object.”
        )

    try:
        import jsonschema

    except ImportError as exc:
        raise DataToolError(
            “JSON Schema validation requires the optional “
            “’jsonschema’ package. Install it using: “
            “python -m pip install jsonschema”
        ) from exc

    try:
        validator_class = jsonschema.validators.validator_for(
            schema
        )

        validator_class.check_schema(
            schema
        )

        validator = validator_class(
            schema
        )

        errors = []

        for error in validator.iter_errors(data):
            location = “$”

            for part in error.absolute_path:
                if isinstance(part, int):
                    location += f”[{part}]”
                else:
                    location += f”.{part}”

            errors.append(
                {
                    “location”: location,
                    “message”: error.message,
                    “validator”: error.validator,
                }
            )

        errors.sort(
            key=lambda item: (
                item[“location”],
                item[“message”],
            )
        )

        return {
            “enabled”: True,
            “schema”: relative_path(path),
            “valid”: not errors,
            “errors”: errors[:100],
            “total_errors”: len(errors),
        }

    except jsonschema.SchemaError as exc:
        raise DataToolError(
            f”Invalid JSON Schema: {exc.message}”
        ) from exc


# =============================================================================
# DATA SERIALIZATION
# =============================================================================

def normalize_for_records(
    data: Any,
) -> list[dict[str, Any]]:
    if isinstance(data, list):
        if not all(
            isinstance(item, Mapping)
            for item in data
        ):
            raise DataToolError(
                “CSV and JSONL export require an array of JSON objects.”
            )

        return [
            dict(item)
            for item in data
        ]

    if isinstance(data, Mapping):
        return [
            dict(data)
        ]

    raise DataToolError(
        “Export requires a JSON object or an array of JSON objects.”
    )


def serialize_data(
    data: Any,
    extension: str,
) -> bytes:
    if extension == “.json”:
        try:
            text = json.dumps(
                data,
                ensure_ascii=False,
                indent=2,
                allow_nan=False,
            ) + “\n”

        except (
            TypeError,
            ValueError,
            RecursionError,
        ) as exc:
            raise DataToolError(
                f”Cannot serialize JSON: {exc}”
            ) from exc

        return text.encode(“utf-8”)

    records = normalize_for_records(
        data
    )

    if extension == “.jsonl”:
        try:
            text = “”.join(
                json.dumps(
                    record,
                    ensure_ascii=False,
                    allow_nan=False,
                    separators=(“,”, “:”),
                ) + “\n”
                for record in records
            )

        except (
            TypeError,
            ValueError,
            RecursionError,
        ) as exc:
            raise DataToolError(
                f”Cannot serialize JSONL: {exc}”
            ) from exc

        return text.encode(“utf-8”)

    if extension == “.csv”:
        if not records:
            raise DataToolError(
                “Cannot infer CSV headers from an empty dataset.”
            )

        headers: list[str] = []

        for record in records:
            for key in record:
                if not isinstance(key, str):
                    raise DataToolError(
                        “CSV column names must be strings.”
                    )

                if key not in headers:
                    headers.append(key)

        stream = io.StringIO(
            newline=“”
        )

        writer = csv.DictWriter(
            stream,
            fieldnames=headers,
            extrasaction=“raise”,
            lineterminator=“\n”,
        )

        writer.writeheader()

        for record in records:
            output_row: dict[str, str] = {}

            for key, value in record.items():
                if value is None:
                    output_row[key] = “”

                elif isinstance(
                    value,
                    (dict, list),
                ):
                    output_row[key] = json.dumps(
                        value,
                        ensure_ascii=False,
                        allow_nan=False,
                        separators=(“,”, “:”),
                    )

                elif isinstance(value, bool):
                    output_row[key] = (
                        “true”
                        if value
                        else “false”
                    )

                else:
                    output_row[key] = str(value)

            writer.writerow(
                output_row
            )

        return stream.getvalue().encode(“utf-8”)

    raise DataToolError(
        f”Unsupported output format: {extension}”
    )


# =============================================================================
# BACKUP MANAGEMENT
# =============================================================================

def make_backup(
    path: Path,
) -> dict[str, Any]:
    “””
    Create a unique backup without replacing existing backups.

    Verify backup contents against the original SHA-256 checksum.
    “””

    if path.is_symlink():
        raise DataToolError(
            “Cannot back up a symbolic-link destination.”
        )

    if not path.is_file():
        raise DataToolError(
            “Backup source must be a regular file.”
        )

    original_hash = sha256_file(path)

    timestamp = datetime.now(
        UTC
    ).strftime(“%Y%m%dT%H%M%SZ”)

    backup = path.with_name(
        f”{path.name}.{timestamp}.{uuid.uuid4().hex[:8]}.bak”
    )

    try:
        with path.open(“rb”) as source:
            with backup.open(“xb”) as target:
                shutil.copyfileobj(
                    source,
                    target,
                    length=1024 * 1024,
                )

                target.flush()
                os.fsync(target.fileno())

        backup_hash = sha256_file(
            backup
        )

        if backup_hash != original_hash:
            raise DataToolError(
                “Backup integrity verification failed.”
            )

        return {
            “path”: relative_path(backup),
            “sha256”: backup_hash,
            “bytes”: backup.stat().st_size,
            “verified”: True,
        }

    except Exception as exc:
        try:
            backup.unlink(
                missing_ok=True
            )
        except OSError:
            log(
                f”Warning: incomplete backup could not be cleaned: {backup}”
            )

        if isinstance(exc, DataToolError):
            raise

        raise DataToolError(
            f”Backup creation failed: {exc}”
        ) from exc


# =============================================================================
# FILESYSTEM SYNCHRONIZATION
# =============================================================================

def fsync_directory(
    directory: Path,
) -> None:
    “””
    Synchronize directory metadata where supported.

    Some platforms do not support opening directories for fsync.
    “””

    if os.name == “nt”:
        return

    descriptor = -1

    try:
        descriptor = os.open(
            str(directory),
            os.O_RDONLY,
        )

        os.fsync(
            descriptor
        )

    except OSError:
        log(
            f”Warning: directory synchronization unavailable: {directory}”
        )

    finally:
        if descriptor >= 0:
            os.close(descriptor)


# =============================================================================
# ATOMIC OUTPUT
# =============================================================================

def atomic_write(
    destination: Path,
    content: bytes,
    *,
    force: bool,
    dry_run: bool,
) -> dict[str, Any]:
    “””
    Safely write output using a temporary file and atomic replacement.

    Existing destinations require —force and receive a verified backup.
    “””

    destination = resolve_repo_path(
        str(destination),
        must_exist=False,
    )

    if destination.exists():
        if not destination.is_file():
            raise DataToolError(
                f”Destination is not a regular file: {destination}”
            )

        if destination.is_symlink():
            raise DataToolError(
                f”Symbolic-link destination rejected: {destination}”
            )

    if destination.exists() and not force:
        raise DataToolError(
            f”Destination already exists: {destination}. “
            “Use —force to back it up before replacement.”
        )

    result: dict[str, Any] = {
        “destination”: relative_path(destination),
        “bytes”: len(content),
        “sha256”: sha256_bytes(content),
        “dry_run”: dry_run,
        “backup”: None,
        “written”: False,
    }

    if dry_run:
        return result

    ensure_safe_directories(
        destination.parent
    )

    destination = resolve_repo_path(
        str(destination),
        must_exist=False,
    )

    if destination.exists() and not force:
        raise DataToolError(
            “Destination appeared during operation. Refusing overwrite.”
        )

    backup = None
    previous_mode = None

    if destination.exists():
        previous_mode = stat.S_IMODE(
            destination.stat().st_mode
        )

        backup = make_backup(
            destination
        )

        result[“backup”] = backup

    descriptor = -1
    temporary_path: Path | None = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{destination.name}.”,
            suffix=“.tmp”,
            dir=str(destination.parent),
        )

        temporary_path = Path(
            temporary_name
        )

        with os.fdopen(
            descriptor,
            “wb”,
        ) as output:
            descriptor = -1

            output.write(
                content
            )

            output.flush()

            os.fsync(
                output.fileno()
            )

        if temporary_path.is_symlink():
            raise DataToolError(
                “Temporary output unexpectedly became a symbolic link.”
            )

        if temporary_path.read_bytes() != content:
            raise DataToolError(
                “Temporary output integrity verification failed.”
            )

        if previous_mode is not None:
            os.chmod(
                temporary_path,
                previous_mode,
            )

        destination = resolve_repo_path(
            str(destination),
            must_exist=False,
        )

        if destination.exists() and backup is None:
            raise DataToolError(
                “Destination appeared during operation. Refusing overwrite.”
            )

        if destination.exists() and destination.is_symlink():
            raise DataToolError(
                “Destination became a symbolic link during operation.”
            )

        os.replace(
            temporary_path,
            destination,
        )

        temporary_path = None

        fsync_directory(
            destination.parent
        )

        if sha256_file(destination) != result[“sha256”]:
            raise DataToolError(
                “Final output integrity verification failed.”
            )

        result[“written”] = True

        return result

    except DataToolError:
        raise

    except OSError as exc:
        raise DataToolError(
            f”Atomic write failed: {exc}”
        ) from exc

    finally:
        if descriptor >= 0:
            os.close(
                descriptor
            )

        if temporary_path is not None:
            try:
                temporary_path.unlink(
                    missing_ok=True
                )

            except OSError:
                log(
                    f”Warning: temporary file cleanup failed: {temporary_path}”
                )


# =============================================================================
# COMMON VALIDATION PIPELINE
# =============================================================================

def run_validation(
    data: Any,
    *,
    schema: str | None,
) -> dict[str, Any]:
    structural = validate_data(
        data
    )

    schema_result = validate_schema(
        data,
        schema,
    )

    valid = (
        structural[“valid”]
        and (
            schema_result[“valid”] is not False
        )
    )

    return {
        “valid”: valid,
        “structural”: structural,
        “schema”: schema_result,
    }


def validate_source(
    source: Path,
    *,
    schema: str | None,
    max_bytes: int,
) -> tuple[Any, dict[str, Any], bytes]:
    source_bytes = read_input(
        source,
        max_bytes=max_bytes,
    )

    data = parse_data(
        source_bytes,
        validate_extension(source),
        relative_path(source),
    )

    validation = run_validation(
        data,
        schema=schema,
    )

    return (
        data,
        validation,
        source_bytes,
    )


# =============================================================================
# VALIDATE COMMAND
# =============================================================================

def command_validate(
    args: argparse.Namespace,
) -> int:
    source = resolve_repo_path(
        args.source,
        must_exist=True,
    )

    data, validation, source_bytes = validate_source(
        source,
        schema=args.schema,
        max_bytes=args.max_input_mib * 1024 * 1024,
    )

    report = {
        “tool”: TOOL_NAME,
        “version”: TOOL_VERSION,
        “policy”: POLICY_ID,
        “status”: (
            “passed”
            if validation[“valid”]
            else “failed”
        ),
        “source”: relative_path(source),
        “format”: source.suffix.lower().lstrip(“.”),
        “sha256”: sha256_bytes(source_bytes),
        “validation”: validation,
        “record_count”: validation[“structural”][“record_count”],
        “checked_at”: utc_now(),
    }

    emit_json(
        report
    )

    return (
        EXIT_OK
        if validation[“valid”]
        else EXIT_ERROR
    )


# =============================================================================
# IMPORT COMMAND
# =============================================================================

def command_import(
    args: argparse.Namespace,
) -> int:
    source = resolve_repo_path(
        args.source,
        must_exist=True,
    )

    destination = resolve_repo_path(
        args.destination,
        must_exist=False,
    )

    if source == destination:
        raise DataToolError(
            “Source and destination must be different files.”
        )

    output_extension = validate_extension(
        destination
    )

    data, validation, source_bytes = validate_source(
        source,
        schema=args.schema,
        max_bytes=args.max_input_mib * 1024 * 1024,
    )

    if not validation[“valid”]:
        emit_json(
            {
                “status”: “rejected”,
                “source”: relative_path(source),
                “validation”: validation,
                “completed_at”: utc_now(),
            }
        )

        return EXIT_ERROR

    output = serialize_data(
        data,
        output_extension,
    )

    if len(output) > args.max_output_mib * 1024 * 1024:
        raise DataToolError(
            “Serialized output exceeds the configured output-size limit.”
        )

    # Reparse generated data before writing.
    check_data = parse_data(
        output,
        output_extension,
        f”generated:{relative_path(destination)}”,
    )

    check_validation = validate_data(
        check_data
    )

    if not check_validation[“valid”]:
        raise DataToolError(
            “Generated output failed structural validation.”
        )

    result = atomic_write(
        destination,
        output,
        force=args.force,
        dry_run=args.dry_run,
    )

    emit_json(
        {
            “tool”: TOOL_NAME,
            “version”: TOOL_VERSION,
            “policy”: POLICY_ID,
            “status”: (
                “preview”
                if args.dry_run
                else “imported”
            ),
            “source”: relative_path(source),
            “source_format”: source.suffix.lower().lstrip(“.”),
            “source_sha256”: sha256_bytes(source_bytes),
            “destination_format”: output_extension.lstrip(“.”),
            “validation”: validation,
            “output_validation”: check_validation,
            “output”: result,
            “completed_at”: utc_now(),
        }
    )

    return EXIT_OK


# =============================================================================
# EXPORT COMMAND
# =============================================================================

def command_export(
    args: argparse.Namespace,
) -> int:
    source = resolve_repo_path(
        args.source,
        must_exist=True,
    )

    destination = resolve_repo_path(
        args.destination,
        must_exist=False,
    )

    if source == destination:
        raise DataToolError(
            “Source and destination must be different files.”
        )

    output_extension = validate_extension(
        destination
    )

    data, validation, source_bytes = validate_source(
        source,
        schema=args.schema,
        max_bytes=args.max_input_mib * 1024 * 1024,
    )

    if not validation[“valid”]:
        raise DataValidationError(
            “Source data failed validation.”
        )

    output = serialize_data(
        data,
        output_extension,
    )

    if len(output) > args.max_output_mib * 1024 * 1024:
        raise DataToolError(
            “Serialized output exceeds the configured output-size limit.”
        )

    check_data = parse_data(
        output,
        output_extension,
        f”generated:{relative_path(destination)}”,
    )

    check_validation = validate_data(
        check_data
    )

    if not check_validation[“valid”]:
        raise DataToolError(
            “Exported data failed structural validation.”
        )

    result = atomic_write(
        destination,
        output,
        force=args.force,
        dry_run=args.dry_run,
    )

    emit_json(
        {
            “tool”: TOOL_NAME,
            “version”: TOOL_VERSION,
            “policy”: POLICY_ID,
            “status”: (
                “preview”
                if args.dry_run
                else “exported”
            ),
            “source”: relative_path(source),
            “source_format”: source.suffix.lower().lstrip(“.”),
            “source_sha256”: sha256_bytes(source_bytes),
            “destination_format”: output_extension.lstrip(“.”),
            “validation”: validation,
            “output_validation”: check_validation,
            “output”: result,
            “completed_at”: utc_now(),
        }
    )

    return EXIT_OK


# =============================================================================
# PYTHON COMPILATION DISCOVERY
# =============================================================================

def is_excluded(
    path: Path,
    excluded: set[str],
) -> bool:
    return any(
        part in excluded
        for part in path.parts
    )


def discover_python_files(
    paths: list[str],
    excluded: set[str],
) -> list[Path]:
    “””
    Recursively discover Python source files.

    os.walk is used with followlinks=False to avoid traversing
    symbolic-link directories.
    “””

    if not paths:
        paths = [“.”]

    discovered: set[Path] = set()

    for item in paths:
        target = resolve_repo_path(
            item,
            must_exist=True,
            allow_repo_root=True,
        )

        if target.is_file():
            if target.suffix != “.py”:
                raise DataToolError(
                    f”Compilation target is not Python: {target}”
                )

            discovered.add(
                target
            )

            continue

        for root, directories, filenames in os.walk(
            target,
            followlinks=False,
        ):
            root_path = Path(root)

            directories[:] = [
                directory
                for directory in directories
                if (
                    directory not in excluded
                    and not (root_path / directory).is_symlink()
                )
            ]

            for filename in filenames:
                if not filename.endswith(“.py”):
                    continue

                candidate = root_path / filename

                if candidate.is_symlink():
                    continue

                if is_excluded(
                    candidate.relative_to(REPO_ROOT),
                    excluded,
                ):
                    continue

                discovered.add(
                    candidate
                )

    return sorted(
        discovered
    )


# =============================================================================
# PYTHON SOURCE COMPILATION
# =============================================================================

def compile_python_file(
    path: Path,
) -> dict[str, Any]:
    “””
    Compile Python source in memory.

    This function does not execute source code and does not write bytecode.
    “””

    try:
        source_bytes = read_input(
            path
        )

        encoding, _ = tokenize.detect_encoding(
            io.BytesIO(source_bytes).readline
        )

        source = source_bytes.decode(
            encoding
        )

        # AST parsing provides an explicit syntax-validation stage.
        ast.parse(
            source,
            filename=relative_path(path),
        )

        # Compile without execution or bytecode output.
        compile(
            source,
            relative_path(path),
            “exec”,
            dont_inherit=True,
        )

        return {
            “file”: relative_path(path),
            “status”: “passed”,
            “sha256”: sha256_bytes(source_bytes),
            “error”: None,
        }

    except SyntaxError as exc:
        return {
            “file”: relative_path(path),
            “status”: “failed”,
            “error”: {
                “type”: “SyntaxError”,
                “message”: exc.msg,
                “line”: exc.lineno,
                “column”: exc.offset,
                “end_line”: exc.end_lineno,
                “end_column”: exc.end_offset,
                “source_line”: exc.text.strip()
                if exc.text
                else None,
            },
        }

    except (
        UnicodeDecodeError,
        SyntaxError,
        DataToolError,
        OSError,
    ) as exc:
        return {
            “file”: relative_path(path),
            “status”: “failed”,
            “error”: {
                “type”: type(exc).__name__,
                “message”: str(exc),
            },
        }


# =============================================================================
# COMPILE COMMAND
# =============================================================================

def command_compile(
    args: argparse.Namespace,
) -> int:
    excluded = (
        DEFAULT_EXCLUDED_DIRECTORIES
        | set(args.exclude)
    )

    files = discover_python_files(
        args.path,
        excluded,
    )

    results = [
        compile_python_file(path)
        for path in files
    ]

    passed = sum(
        1
        for item in results
        if item[“status”] == “passed”
    )

    failed = len(results) - passed

    report = {
        “tool”: TOOL_NAME,
        “version”: TOOL_VERSION,
        “policy”: POLICY_ID,
        “status”: (
            “passed”
            if failed == 0
            else “failed”
        ),
        “checked_at”: utc_now(),
        “python_version”: sys.version.split()[0],
        “files_checked”: len(files),
        “files_passed”: passed,
        “files_failed”: failed,
        “excluded_directories”: sorted(excluded),
        “execution_performed”: False,
        “bytecode_written”: False,
        “results”: results,
    }

    emit_json(
        report
    )

    return (
        EXIT_OK
        if failed == 0
        else EXIT_ERROR
    )


# =============================================================================
# CLI CONFIGURATION
# =============================================================================

def add_validation_options(
    parser: argparse.ArgumentParser,
) -> None:
    parser.add_argument(
        “—schema”,
        help=“Optional repository-relative JSON Schema file.”,
    )

    parser.add_argument(
        “—max-input-mib”,
        type=int,
        default=100,
        metavar=“MIB”,
        help=“Maximum input file size in MiB (default: 100).”,
    )


def add_write_options(
    parser: argparse.ArgumentParser,
) -> None:
    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Back up an existing destination before replacement.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Validate and preview without writing output.”,
    )

    parser.add_argument(
        “—max-output-mib”,
        type=int,
        default=200,
        metavar=“MIB”,
        help=“Maximum serialized output size in MiB (default: 200).”,
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog=“real_data_importer_and_exporter”,
        description=(
            “MedOrbits repository data importer, exporter, “
            “validator and Python compilation checker.”
        ),
        epilog=(
            “All file operations are restricted to the repository root. “
            “Existing destinations require —force.”
        ),
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”{TOOL_NAME} {TOOL_VERSION}”,
    )

    subparsers = parser.add_subparsers(
        dest=“command”,
        required=True,
    )

    # -————————————————————————
    # IMPORT
    # -————————————————————————

    import_parser = subparsers.add_parser(
        “import”,
        help=“Import and convert JSON, JSONL or CSV data.”,
    )

    import_parser.add_argument(
        “source”,
        help=“Source file.”,
    )

    import_parser.add_argument(
        “destination”,
        help=“Destination file.”,
    )

    add_validation_options(
        import_parser
    )

    add_write_options(
        import_parser
    )

    import_parser.set_defaults(
        handler=command_import
    )

    # -————————————————————————
    # EXPORT
    # -————————————————————————

    export_parser = subparsers.add_parser(
        “export”,
        help=“Export a supported data file to another format.”,
    )

    export_parser.add_argument(
        “source”,
        help=“Source file.”,
    )

    export_parser.add_argument(
        “destination”,
        help=“Destination file.”,
    )

    add_validation_options(
        export_parser
    )

    add_write_options(
        export_parser
    )

    export_parser.set_defaults(
        handler=command_export
    )

    # -————————————————————————
    # VALIDATE
    # -————————————————————————

    validate_parser = subparsers.add_parser(
        “validate”,
        help=“Validate a JSON, JSONL or CSV file.”,
    )

    validate_parser.add_argument(
        “source”,
        help=“Source file.”,
    )

    add_validation_options(
        validate_parser
    )

    validate_parser.set_defaults(
        handler=command_validate
    )

    # -————————————————————————
    # COMPILE
    # -————————————————————————

    compile_parser = subparsers.add_parser(
        “compile”,
        help=“Compile-check Python files without executing them.”,
    )

    compile_parser.add_argument(
        “—path”,
        action=“append”,
        default=[],
        help=(
            “Python file or directory relative to repository root. “
            “Can be specified multiple times.”
        ),
    )

    compile_parser.add_argument(
        “—exclude”,
        action=“append”,
        default=[],
        help=(
            “Directory name to exclude from recursive compilation. “
            “Can be specified multiple times.”
        ),
    )

    compile_parser.set_defaults(
        handler=command_compile
    )

    return parser


# =============================================================================
# MAIN ENTRY POINT
# =============================================================================

def main() -> int:
    try:
        validate_repository()

        parser = build_parser()

        args = parser.parse_args()

        if hasattr(args, “max_input_mib”):
            if args.max_input_mib < 1:
                raise DataToolError(
                    “—max-input-mib must be at least 1.”
                )

        if hasattr(args, “max_output_mib”):
            if args.max_output_mib < 1:
                raise DataToolError(
                    “—max-output-mib must be at least 1.”
                )

        if args.command == “compile”:
            for directory in args.exclude:
                if (
                    not directory
                    or Path(directory).name != directory
                    or directory in {“.”, “..”}
                ):
                    raise DataToolError(
                        “Exclude entries must be individual directory names.”
                    )

        return int(
            args.handler(args)
        )

    except DataToolError as exc:
        log(
            str(exc)
        )

        return EXIT_ERROR

    except KeyboardInterrupt:
        log(
            “Interrupted. No further operations will be started.”
        )

        return EXIT_INTERRUPTED

    except BrokenPipeError:
        return EXIT_ERROR

    except OSError as exc:
        log(
            f”Operating system error: {exc}”
        )

        return EXIT_ERROR


if __name__ == “__main__”:
    raise SystemExit(
        main()
    )
