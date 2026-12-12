from __future__ import annotations

import csv
import io
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterator, TextIO


# ============================================================
# MEDORBITS - DATA IMPORT
# File: src/python/medorbits/data_import.py
# Purpose: Safe, bounded JSON, CSV and JSONL data importing
# ============================================================


class ImportErrorBase(Exception):
    “””Base exception for data import errors.”””


class ImportFormatError(ImportErrorBase):
    “””Raised when imported data has an invalid format.”””


class ImportLimitError(ImportErrorBase):
    “””Raised when imported data exceeds configured limits.”””


@dataclass(frozen=True, slots=True)
class ImportOptions:
    “””Configuration for bounded data imports.”””

    max_file_bytes: int = 10 * 1024 * 1024
    max_records: int = 100_000
    encoding: str = “utf-8”
    allow_empty: bool = False

    def __post_init__(self) -> None:
        if (
            isinstance(self.max_file_bytes, bool)
            or not isinstance(self.max_file_bytes, int)
            or self.max_file_bytes <= 0
        ):
            raise ValueError(
                “max_file_bytes must be a positive integer.”
            )

        if (
            isinstance(self.max_records, bool)
            or not isinstance(self.max_records, int)
            or self.max_records <= 0
        ):
            raise ValueError(
                “max_records must be a positive integer.”
            )

        if (
            not isinstance(self.encoding, str)
            or not self.encoding.strip()
        ):
            raise ValueError(“encoding must not be empty.”)

        if not isinstance(self.allow_empty, bool):
            raise ValueError(“allow_empty must be a boolean.”)

        # Validate the codec name during configuration rather than
        # waiting until a file is opened.
        import codecs

        try:
            codecs.lookup(self.encoding)
        except LookupError as exc:
            raise ValueError(
                f”Unsupported text encoding: {self.encoding}”
            ) from exc


# ============================================================
# INTERNAL VALIDATION
# ============================================================

def _validate_text_size(
    text: str,
    options: ImportOptions,
) -> None:
    “””Validate the UTF-8 byte size of input text.”””

    if not isinstance(text, str):
        raise TypeError(“text must be a string.”)

    size = len(text.encode(“utf-8”))

    if size > options.max_file_bytes:
        raise ImportLimitError(
            “Input exceeds the configured “
            f”{options.max_file_bytes}-byte limit.”
        )


def _normalize_record(value: Any) -> dict[str, Any]:
    “””Ensure each imported record is a dictionary.”””

    if not isinstance(value, dict):
        raise ImportFormatError(
            “Each imported record must be a JSON object or dictionary.”
        )

    if any(not isinstance(key, str) for key in value):
        raise ImportFormatError(
            “Imported record keys must be strings.”
        )

    return value


def _validate_record_count(
    count: int,
    options: ImportOptions,
    file_format: str,
) -> None:
    “””Enforce the configured maximum number of imported records.”””

    if count > options.max_records:
        raise ImportLimitError(
            f”{file_format} record count exceeds the configured “
            f”{options.max_records}-record limit.”
        )


# ============================================================
# JSON IMPORT
# ============================================================

def _iter_json(
    text: str,
    options: ImportOptions,
) -> Iterator[dict[str, Any]]:
    “””Parse a JSON object or JSON array.”””

    try:
        data: Any = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ImportFormatError(
            f”Invalid JSON at line {exc.lineno}, “
            f”column {exc.colno}: {exc.msg}”
        ) from exc

    if isinstance(data, dict):
        _validate_record_count(1, options, “JSON”)
        yield _normalize_record(data)
        return

    if isinstance(data, list):
        if len(data) > options.max_records:
            raise ImportLimitError(
                “JSON record count exceeds the configured “
                f”{options.max_records}-record limit.”
            )

        for item in data:
            yield _normalize_record(item)

        return

    raise ImportFormatError(
        “JSON input must contain an object or an array of objects.”
    )


# ============================================================
# JSONL / NDJSON IMPORT
# ============================================================

def _iter_jsonl(
    text: str,
    options: ImportOptions,
) -> Iterator[dict[str, Any]]:
    “””Parse newline-delimited JSON objects.”””

    count = 0

    for line_number, line in enumerate(text.splitlines(), start=1):
        stripped = line.strip()

        if not stripped:
            continue

        try:
            value: Any = json.loads(stripped)
        except json.JSONDecodeError as exc:
            raise ImportFormatError(
                f”Invalid JSONL at line {line_number}: {exc.msg}”
            ) from exc

        count += 1
        _validate_record_count(count, options, “JSONL”)

        yield _normalize_record(value)


# ============================================================
# CSV IMPORT
# ============================================================

def _iter_csv(
    text: str,
    options: ImportOptions,
) -> Iterator[dict[str, Any]]:
    “””Parse CSV data using the first row as column headers.”””

    stream = io.StringIO(text, newline=“”)

    try:
        reader = csv.DictReader(stream, strict=True)

        if not reader.fieldnames:
            if options.allow_empty:
                return

            raise ImportFormatError(
                “CSV input must contain a header row.”
            )

        headers = [
            header.strip()
            for header in reader.fieldnames
            if header is not None
        ]

        if len(headers) != len(reader.fieldnames):
            raise ImportFormatError(
                “CSV contains an invalid header.”
            )

        if any(not header for header in headers):
            raise ImportFormatError(
                “CSV headers must not contain empty column names.”
            )

        if len(headers) != len(set(headers)):
            raise ImportFormatError(
                “CSV contains duplicate column names.”
            )

        reader.fieldnames = headers

        count = 0

        for row in reader:
            # DictReader uses a None key when a row has more values
            # than the header contains.
            if None in row:
                raise ImportFormatError(
                    f”CSV row {reader.line_num} contains extra columns.”
                )

            # Missing values are represented by None.
            if any(value is None for value in row.values()):
                raise ImportFormatError(
                    f”CSV row {reader.line_num} has missing column values.”
                )

            count += 1
            _validate_record_count(count, options, “CSV”)

            # The checks above guarantee that every key and value
            # is a string. Build an explicitly typed dictionary.
            record: dict[str, Any] = {
                key: value
                for key, value in row.items()
                if key is not None and value is not None
            }

            yield record

    except csv.Error as exc:
        raise ImportFormatError(
            f”Invalid CSV: {exc}”
        ) from exc


# ============================================================
# TEXT IMPORT DISPATCHER
# ============================================================

def iter_import_text(
    text: str,
    options: ImportOptions | None = None,
    file_format: str = “json”,
) -> Iterator[dict[str, Any]]:
    “””
    Parse JSON, JSONL or CSV text.

    Args:
        text: Input text.
        options: Optional import configuration.
        file_format: One of json, jsonl, ndjson or csv.

    Yields:
        Imported records as dictionaries.

    Raises:
        TypeError: If the input or format has an invalid type.
        ImportFormatError: If the input format is invalid.
        ImportLimitError: If configured limits are exceeded.
    “””

    if not isinstance(text, str):
        raise TypeError(“text must be a string.”)

    if not isinstance(file_format, str):
        raise TypeError(“file_format must be a string.”)

    options = options if options is not None else ImportOptions()

    if not isinstance(options, ImportOptions):
        raise TypeError(“options must be an ImportOptions instance.”)

    _validate_text_size(text, options)

    if not text.strip():
        if options.allow_empty:
            return

        raise ImportFormatError(“Input is empty.”)

    normalized_format = file_format.strip().lower()

    if normalized_format == “json”:
        yield from _iter_json(text, options)

    elif normalized_format in {“jsonl”, “ndjson”}:
        yield from _iter_jsonl(text, options)

    elif normalized_format == “csv”:
        yield from _iter_csv(text, options)

    else:
        raise ImportFormatError(
            f”Unsupported import format: {file_format}”
        )


# ============================================================
# STREAM IMPORT
# ============================================================

def iter_import_stream(
    source: TextIO,
    options: ImportOptions | None = None,
    file_format: str = “json”,
) -> Iterator[dict[str, Any]]:
    “””
    Parse an already-open text stream with bounded reading.

    Reads fixed-size chunks and checks the UTF-8 byte limit before
    retaining each chunk.

    The final parsing operation uses memory proportional to the input
    size; it is not fully incremental.

    Args:
        source: An already-open text stream.
        options: Optional import configuration.
        file_format: One of json, jsonl, ndjson or csv.

    Yields:
        Imported records as dictionaries.
    “””

    if not callable(getattr(source, “read”, None)):
        raise TypeError(“source must be an open text stream.”)

    if not isinstance(file_format, str):
        raise TypeError(“file_format must be a string.”)

    options = options if options is not None else ImportOptions()

    if not isinstance(options, ImportOptions):
        raise TypeError(“options must be an ImportOptions instance.”)

    chunks: list[str] = []
    total_bytes = 0
    chunk_chars = 8192

    while True:
        chunk = source.read(chunk_chars)

        if not isinstance(chunk, str):
            raise TypeError(
                “source must be a text stream opened in text mode.”
            )

        if not chunk:
            break

        chunk_bytes = len(chunk.encode(“utf-8”))
        total_bytes += chunk_bytes

        if total_bytes > options.max_file_bytes:
            raise ImportLimitError(
                “Input exceeds the configured “
                f”{options.max_file_bytes}-byte limit.”
            )

        chunks.append(chunk)

    yield from iter_import_text(
        “”.join(chunks),
        options,
        file_format=file_format,
    )


# ============================================================
# FILE IMPORT
# ============================================================

def import_file(
    file_path: str | Path,
    file_format: str | None = None,
    options: ImportOptions | None = None,
) -> list[dict[str, Any]]:
    “””
    Import a JSON, JSONL or CSV file.

    The file is read with a bounded byte limit before parsing.

    Args:
        file_path: Path to the source file.
        file_format: Optional explicit format override.
        options: Optional import configuration.

    Returns:
        A list of imported dictionaries.

    Raises:
        FileNotFoundError: If the source file does not exist.
        ImportFormatError: If the file cannot be decoded or parsed.
        ImportLimitError: If configured limits are exceeded.
    “””

    path = Path(file_path)
    options = options if options is not None else ImportOptions()

    if not isinstance(options, ImportOptions):
        raise TypeError(“options must be an ImportOptions instance.”)

    if not path.is_file():
        raise FileNotFoundError(
            f”Import file not found: {path}”
        )

    file_size = path.stat().st_size

    if file_size > options.max_file_bytes:
        raise ImportLimitError(
            “Input file exceeds the configured “
            f”{options.max_file_bytes}-byte limit.”
        )

    if file_format is not None:
        if not isinstance(file_format, str):
            raise TypeError(“file_format must be a string.”)

        selected_format = file_format.strip().lower()

    else:
        selected_format = path.suffix.lower().lstrip(“.”)

    try:
        with path.open(
            “r”,
            encoding=options.encoding,
            newline=“”,
        ) as source:
            return list(
                iter_import_stream(
                    source,
                    options,
                    file_format=selected_format,
                )
            )

    except UnicodeDecodeError as exc:
        raise ImportFormatError(
            f”Unable to decode input using {options.encoding}.”
        ) from exc


# ============================================================
# PUBLIC API
# ============================================================

__all__ = [
    “ImportErrorBase”,
    “ImportFormatError”,
    “ImportLimitError”,
    “ImportOptions”,
    “iter_import_text”,
    “iter_import_stream”,
    “import_file”,
]
