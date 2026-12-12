“””MedOrbits — Data Export Module.

File: src/python/medorbits/data_export.py

Purpose:
    Export application records as JSON, CSV, or JSONL.

Security:
    - Validate export options.
    - Enforce configurable record and output-size limits.
    - Avoid closing caller-owned streams.
    - Never silently discard records.
    - Keep serialization errors explicit.
“””

from __future__ import annotations

import csv
import io
import json
from dataclasses import dataclass
from typing import Any, Iterable, Iterator, Mapping, TextIO


# ============================================================
# Exceptions
# ============================================================

class ExportError(Exception):
    “””Base exception for export operations.”””


class ExportFormatError(ExportError):
    “””Raised when an unsupported export format is requested.”””


class ExportLimitError(ExportError):
    “””Raised when an export exceeds configured limits.”””


class ExportSerializationError(ExportError):
    “””Raised when a record cannot be serialized.”””


# ============================================================
# Configuration
# ============================================================

@dataclass(frozen=True, slots=True)
class ExportOptions:
    “””Immutable configuration for data exports.”””

    format: str = “json”
    include_header: bool = True
    ensure_ascii: bool = False
    indent: int | None = 2
    delimiter: str = “,”
    max_records: int = 100_000
    max_output_bytes: int = 50 * 1024 * 1024
    fieldnames: tuple[str, ...] | None = None

    def __post_init__(self) -> None:
        normalized_format = self.format.strip().lower()

        if normalized_format not in {“json”, “csv”, “jsonl”}:
            raise ExportFormatError(“Unsupported export format.”)

        object.__setattr__(self, “format”, normalized_format)

        if self.indent is not None and self.indent < 0:
            raise ValueError(“indent must be non-negative or None.”)

        if len(self.delimiter) != 1:
            raise ValueError(“CSV delimiter must be exactly one character.”)

        if self.max_records <= 0:
            raise ValueError(“max_records must be greater than zero.”)

        if self.max_output_bytes <= 0:
            raise ValueError(“max_output_bytes must be greater than zero.”)

        if self.fieldnames is not None:
            if not self.fieldnames:
                raise ValueError(“fieldnames cannot be empty.”)

            if any(not isinstance(name, str) or not name for name in self.fieldnames):
                raise ValueError(“All field names must be non-empty strings.”)

            if len(self.fieldnames) != len(set(self.fieldnames)):
                raise ValueError(“Field names must be unique.”)


# ============================================================
# Internal helpers
# ============================================================

def _validate_record(
    record: Mapping[str, Any],
    index: int,
) -> dict[str, Any]:
    “””Validate and copy a record before serialization.”””

    if not isinstance(record, Mapping):
        raise ExportSerializationError(
            f”Record {index} must be a mapping.”
        )

    result: dict[str, Any] = {}

    for key, value in record.items():
        if not isinstance(key, str):
            raise ExportSerializationError(
                f”Record {index} contains a non-string key.”
            )

        result[key] = value

    return result


def _serialize_json(
    value: Any,
    options: ExportOptions,
) -> str:
    “””Serialize JSON-compatible data safely.”””

    try:
        return json.dumps(
            value,
            ensure_ascii=options.ensure_ascii,
            indent=options.indent,
            allow_nan=False,
        )
    except (TypeError, ValueError, OverflowError, RecursionError) as exc:
        raise ExportSerializationError(
            “Unable to serialize export data as JSON.”
        ) from exc


def _encode_chunk(
    chunk: str,
    options: ExportOptions,
) -> int:
    “””Calculate UTF-8 output size.”””

    try:
        return len(chunk.encode(“utf-8”))
    except UnicodeEncodeError as exc:
        raise ExportSerializationError(
            “Export contains text that cannot be encoded as UTF-8.”
        ) from exc


# ============================================================
# JSON export
# ============================================================

def export_json(
    records: Iterable[Mapping[str, Any]],
    options: ExportOptions | None = None,
) -> str:
    “””Serialize records as a JSON array.”””

    options = options if options is not None else ExportOptions(format=“json”)

    validated_records: list[dict[str, Any]] = []

    for index, record in enumerate(records, start=1):
        if index > options.max_records:
            raise ExportLimitError(
                “Export exceeds the configured “
                f”{options.max_records}-record limit.”
            )

        validated_records.append(
            _validate_record(record, index)
        )

    text = _serialize_json(validated_records, options)

    if _encode_chunk(text, options) > options.max_output_bytes:
        raise ExportLimitError(
            “JSON export exceeds the configured output-size limit.”
        )

    return text


# ============================================================
# CSV export
# ============================================================

def iter_csv(
    records: Iterable[Mapping[str, Any]],
    options: ExportOptions | None = None,
) -> Iterator[str]:
    “””Yield CSV output one header or data row at a time.”””

    options = options if options is not None else ExportOptions(format=“csv”)

    if options.format != “csv”:
        raise ExportFormatError(
            “iter_csv requires CSV export options.”
        )

    iterator = iter(records)

    try:
        first_record = next(iterator)
    except StopIteration:
        if options.include_header and options.fieldnames:
            output = io.StringIO(newline=“”)
            writer = csv.DictWriter(
                output,
                fieldnames=list(options.fieldnames),
                delimiter=options.delimiter,
                extrasaction=“raise”,
                lineterminator=“\n”,
            )
            writer.writeheader()
            yield output.getvalue()
        return

    first = _validate_record(first_record, 1)

    fieldnames = (
        list(options.fieldnames)
        if options.fieldnames is not None
        else list(first.keys())
    )

    if not fieldnames:
        raise ExportFormatError(
            “CSV export requires at least one column.”
        )

    if len(fieldnames) != len(set(fieldnames)):
        raise ExportFormatError(
            “CSV export contains duplicate column names.”
        )

    if any(not isinstance(name, str) or not name for name in fieldnames):
        raise ExportFormatError(
            “CSV column names must be non-empty strings.”
        )

    output = io.StringIO(newline=“”)
    writer = csv.DictWriter(
        output,
        fieldnames=fieldnames,
        delimiter=options.delimiter,
        extrasaction=“raise”,
        lineterminator=“\n”,
    )

    if options.include_header:
        writer.writeheader()
        yield output.getvalue()
        output.seek(0)
        output.truncate(0)

    count = 0

    for index, record in enumerate(
        _prepend(first, iterator),
        start=1,
    ):
        if index > options.max_records:
            raise ExportLimitError(
                “Export exceeds the configured “
                f”{options.max_records}-record limit.”
            )

        validated = (
            first if index == 1 else _validate_record(record, index)
        )

        output.seek(0)
        output.truncate(0)

        try:
            writer.writerow(validated)
        except (TypeError, ValueError, csv.Error) as exc:
            raise ExportSerializationError(
                f”Unable to serialize CSV record {index}.”
            ) from exc

        yield output.getvalue()
        count += 1

    if count == 0 and options.include_header:
        return


def _prepend(
    first: Mapping[str, Any],
    remaining: Iterator[Mapping[str, Any]],
) -> Iterator[Mapping[str, Any]]:
    “””Yield the first record followed by the remaining records.”””

    yield first
    yield from remaining


# ============================================================
# JSONL export
# ============================================================

def iter_jsonl(
    records: Iterable[Mapping[str, Any]],
    options: ExportOptions | None = None,
) -> Iterator[str]:
    “””Yield newline-delimited JSON records.”””

    options = options if options is not None else ExportOptions(format=“jsonl”)

    if options.format != “jsonl”:
        raise ExportFormatError(
            “iter_jsonl requires JSONL export options.”
        )

    for index, record in enumerate(records, start=1):
        if index > options.max_records:
            raise ExportLimitError(
                “Export exceeds the configured “
                f”{options.max_records}-record limit.”
            )

        validated = _validate_record(record, index)
        yield _serialize_json(validated, options) + “\n”


# ============================================================
# Stream export
# ============================================================

def write_export(
    records: Iterable[Mapping[str, Any]],
    destination: TextIO,
    options: ExportOptions | None = None,
) -> int:
    “””
    Write an export to an already-open text destination.

    Returns the number of exported data records, excluding CSV headers.

    The caller remains responsible for authorization, destination
    permissions, retention, and cleanup if serialization fails.
    “””

    if not callable(getattr(destination, “write”, None)):
        raise TypeError(
            “destination must be an open text stream.”
        )

    options = options if options is not None else ExportOptions()

    if options.format not in {“json”, “csv”, “jsonl”}:
        raise ExportFormatError(“Unsupported export format.”)

    total_bytes = 0

    def write_chunk(chunk: str) -> None:
        nonlocal total_bytes

        chunk_bytes = _encode_chunk(chunk, options)

        if total_bytes + chunk_bytes > options.max_output_bytes:
            raise ExportLimitError(
                “Export exceeds the configured output-size limit.”
            )

        try:
            written = destination.write(chunk)
        except (OSError, ValueError) as exc:
            raise ExportError(
                “Unable to write export to destination.”
            ) from exc

        if written is not None and written != len(chunk):
            raise ExportError(
                “Destination did not accept the complete export chunk.”
            )

        total_bytes += chunk_bytes

    if options.format == “json”:
        text = export_json(records, options)
        write_chunk(text)

        try:
            parsed = json.loads(text)
        except json.JSONDecodeError as exc:
            raise ExportSerializationError(
                “Generated JSON export could not be validated.”
            ) from exc

        if not isinstance(parsed, list):
            raise ExportSerializationError(
                “JSON export must contain an array.”
            )

        return len(parsed)

    if options.format == “csv”:
        count = 0

        for index, chunk in enumerate(iter_csv(records, options)):
            write_chunk(chunk)

            if not (options.include_header and index == 0):
                count += 1

        return count

    if options.format == “jsonl”:
        count = 0

        for chunk in iter_jsonl(records, options):
            write_chunk(chunk)
            count += 1

        return count

    raise ExportFormatError(“Unsupported export format.”)


# ============================================================
# Public API
# ============================================================

__all__ = [
    “ExportError”,
    “ExportError”,
    “ExportFormatError”,
    “ExportLimitError”,
    “ExportSerializationError”,
    “ExportOptions”,
    “export_json”,
    “iter_csv”,
    “iter_jsonl”,
    “write_export”,
]
