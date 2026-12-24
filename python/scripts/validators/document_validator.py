#!/usr/bin/env python3
“””
MedOrbits Global
Document Validator
==================

Path:
    python/scripts/validators/document_validator.py

Purpose:
    Validate documents and uploaded files before they enter
    MedOrbits storage, counselling, admission, verification,
    recruitment, or administrative workflows.

Runtime:
    Python 3.12+

Dependencies:
    Python standard library only.

Security:
    - Read-only source validation.
    - No automatic document repair.
    - No archive extraction.
    - No execution of uploaded content.
    - No automatic acceptance based on extension alone.
“””

from __future__ import annotations

import argparse
import bz2
import csv
import gzip
import hashlib
import io
import json
import lzma
import logging
import os
import re
import tarfile
import zipfile

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable
from xml.etree import ElementTree


APP_NAME = “MedOrbits Global”
SCRIPT_NAME = “document_validator”
SCRIPT_VERSION = “2.1.0”

LOGGER_NAME = “medorbits.validators.document_validator”

DEFAULT_MAX_FILE_SIZE = 50 * 1024 * 1024
DEFAULT_MAX_FILES = 10_000

# ———————————————————————
# Supported extensions
# ———————————————————————

SUPPORTED_EXTENSIONS = {
    # PDF
    “.pdf”,

    # Images
    “.jpg”, “.jpeg”, “.jpe”, “.jfif”,
    “.png”, “.gif”, “.bmp”, “.webp”,
    “.tif”, “.tiff”, “.ico”,
    “.heic”, “.heif”, “.avif”,
    “.svg”,

    # Microsoft documents
    “.doc”, “.docx”, “.docm”, “.dot”, “.dotx”,
    “.xls”, “.xlsx”, “.xlsm”, “.xlsb”,
    “.ppt”, “.pptx”, “.pptm”, “.pps”, “.ppsx”,

    # OpenDocument
    “.odt”, “.ott”, “.ods”, “.ots”,
    “.odp”, “.otp”,

    # Text documents
    “.txt”, “.md”, “.markdown”, “.rst”,
    “.log”, “.ini”, “.cfg”, “.conf”,
    “.rtf”,

    # Structured data
    “.csv”, “.tsv”,
    “.json”, “.jsonl”, “.ndjson”,
    “.xml”, “.yaml”, “.yml”, “.toml”,

    # Web documents and assets
    “.html”, “.htm”, “.css”, “.js”,

    # Archives
    “.zip”, “.rar”, “.7z”,
    “.tar”, “.gz”, “.bz2”, “.xz”,
}

# Formats receiving full package-level ZIP validation.
OFFICE_REQUIRED_COMPONENTS = {
    “.docx”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “word/document.xml”,
    },
    “.docm”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “word/document.xml”,
    },
    “.dotx”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “word/document.xml”,
    },
    “.xlsx”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “xl/workbook.xml”,
    },
    “.xlsm”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “xl/workbook.xml”,
    },
    “.pptx”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “ppt/presentation.xml”,
    },
    “.pptm”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “ppt/presentation.xml”,
    },
    “.ppsx”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “ppt/presentation.xml”,
    },
}

# Image file signatures.
IMAGE_SIGNATURES = {
    “.jpg”: (b”\xff\xd8\xff”,),
    “.jpeg”: (b”\xff\xd8\xff”,),
    “.jpe”: (b”\xff\xd8\xff”,),
    “.jfif”: (b”\xff\xd8\xff”,),
    “.png”: (b”\x89PNG\r\n\x1a\n”,),
    “.gif”: (b”GIF87a”, b”GIF89a”),
    “.bmp”: (b”BM”,),
    “.tif”: (b”II*\x00”, b”MM\x00*”),
    “.tiff”: (b”II*\x00”, b”MM\x00*”),
    “.ico”: (b”\x00\x00\x01\x00”,),
}

PDF_SIGNATURES = (b”%PDF-“,)

# Legacy Microsoft Office files commonly use OLE Compound File format.
OLE_SIGNATURE = b”\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1”

# Archive signatures.
ARCHIVE_SIGNATURES = {
    “.7z”: (b”7z\xbc\xaf\x27\x1c”,),
    “.rar”: (b”Rar!\x1a\x07\x00”, b”Rar!\x1a\x07\x01\x00”),
    “.gz”: (b”\x1f\x8b”,),
    “.bz2”: (b”BZh”,),
    “.xz”: (b”\xfd7zXZ\x00”,),
}

SHA256_PATTERN = re.compile(r”^[a-fA-F0-9]{64}$”)


# ———————————————————————
# Exceptions
# ———————————————————————

class DocumentValidationError(Exception):
    “””Base exception for document validation failures.”””


class DocumentConfigurationError(DocumentValidationError):
    “””Invalid validator configuration.”””


class DocumentReadError(DocumentValidationError):
    “””Unable to read a document.”””


# ———————————————————————
# Result models
# ———————————————————————

@dataclass(slots=True)
class ValidationIssue:
    code: str
    message: str
    severity: str = “error”


@dataclass(slots=True)
class DocumentValidationResult:
    file_path: str
    file_name: str
    extension: str
    file_size: int
    valid: bool
    status: str
    validation_level: str
    sha256: str | None
    issues: list[ValidationIssue]
    validated_at: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


# ———————————————————————
# Validator
# ———————————————————————

class DocumentValidator:
    “””Read-only validation of supported document formats.”””

    def __init__(
        self,
        *,
        max_file_size: int = DEFAULT_MAX_FILE_SIZE,
        verify_checksum: bool = False,
        expected_checksum: str | None = None,
        strict: bool = False,
    ) -> None:

        if max_file_size <= 0:
            raise DocumentConfigurationError(
                “Maximum file size must be greater than zero.”
            )

        if expected_checksum is not None:
            if not SHA256_PATTERN.fullmatch(expected_checksum):
                raise DocumentConfigurationError(
                    “Expected SHA-256 must contain 64 hexadecimal characters.”
                )
            verify_checksum = True

        self.max_file_size = max_file_size
        self.verify_checksum = verify_checksum
        self.expected_checksum = (
            expected_checksum.lower()
            if expected_checksum
            else None
        )
        self.strict = strict

    @staticmethod
    def _timestamp() -> str:
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _add_issue(
        issues: list[ValidationIssue],
        code: str,
        message: str,
        severity: str = “error”,
    ) -> None:
        issues.append(
            ValidationIssue(
                code=code,
                message=message,
                severity=severity,
            )
        )

    @staticmethod
    def _read_signature(path: Path, length: int = 32) -> bytes:
        try:
            with path.open(“rb”) as file:
                return file.read(length)
        except OSError as exc:
            raise DocumentReadError(
                f”Unable to read file signature: {exc}”
            ) from exc

    def _calculate_sha256(self, path: Path) -> str:
        digest = hashlib.sha256()

        try:
            with path.open(“rb”) as file:
                while chunk := file.read(1024 * 1024):
                    digest.update(chunk)
        except OSError as exc:
            raise DocumentReadError(
                f”Unable to calculate SHA-256: {exc}”
            ) from exc

        return digest.hexdigest()

    # ——————————————————————
    # PDF
    # ——————————————————————

    def _validate_pdf(
        self,
        path: Path,
        issues: list[ValidationIssue],
    ) -> None:

        signature = self._read_signature(path, 8)

        if not any(signature.startswith(item) for item in PDF_SIGNATURES):
            self._add_issue(
                issues,
                “INVALID_PDF_SIGNATURE”,
                “PDF header signature is missing or invalid.”,
            )
            return

        try:
            with path.open(“rb”) as file:
                file.seek(max(0, path.stat().st_size - 4096))
                ending = file.read()

            if b”%%EOF” not in ending:
                self._add_issue(
                    issues,
                    “PDF_EOF_MISSING”,
                    “PDF end-of-file marker was not found near the end.”,
                    “warning”,
                )

        except OSError as exc:
            self._add_issue(
                issues,
                “PDF_READ_ERROR”,
                str(exc),
            )

    # ——————————————————————
    # Images
    # ——————————————————————

    def _validate_image(
        self,
        path: Path,
        extension: str,
        issues: list[ValidationIssue],
    ) -> str:

        signature = self._read_signature(path, 32)

        if extension in IMAGE_SIGNATURES:
            valid = any(
                signature.startswith(item)
                for item in IMAGE_SIGNATURES[extension]
            )

            if not valid:
                self._add_issue(
                    issues,
                    “INVALID_IMAGE_SIGNATURE”,
                    “Image signature does not match its extension.”,
                )

            return “signature”

        if extension == “.webp”:
            if not (
                signature.startswith(b”RIFF”)
                and signature[8:12] == b”WEBP”
            ):
                self._add_issue(
                    issues,
                    “INVALID_WEBP_SIGNATURE”,
                    “WebP RIFF/WEBP signature is invalid.”,
                )
            return “signature”

        if extension in {“.heic”, “.heif”, “.avif”}:
            if len(signature) < 12 or signature[4:8] != b”ftyp”:
                self._add_issue(
                    issues,
                    “INVALID_ISOBMFF_SIGNATURE”,
                    “HEIC/HEIF/AVIF ISO Base Media File signature is invalid.”,
                )
                return “signature”

            brand = signature[8:12]

            allowed_brands = {
                “.heic”: {b”heic”, b”heix”, b”hevc”, b”hevx”, b”mif1”},
                “.heif”: {b”heic”, b”heix”, b”mif1”, b”msf1”},
                “.avif”: {b”avif”, b”avis”},
            }

            if brand not in allowed_brands[extension]:
                self._add_issue(
                    issues,
                    “IMAGE_BRAND_MISMATCH”,
                    “Image container brand does not match the extension.”,
                )

            return “signature”

        return “unsupported”

    # ——————————————————————
    # Office Open XML
    # ——————————————————————

    def _validate_office(
        self,
        path: Path,
        extension: str,
        issues: list[ValidationIssue],
    ) -> str:

        required = OFFICE_REQUIRED_COMPONENTS[extension]

        try:
            with zipfile.ZipFile(path, “r”) as archive:

                bad_member = archive.testzip()

                if bad_member:
                    self._add_issue(
                        issues,
                        “OFFICE_PACKAGE_CRC_ERROR”,
                        f”Corrupt package member: {bad_member}”,
                    )
                    return “structural”

                members = set(archive.namelist())

                missing = required - members

                if missing:
                    self._add_issue(
                        issues,
                        “OFFICE_COMPONENT_MISSING”,
                        “Missing components: “
                        + “, “.join(sorted(missing)),
                    )
                    return “structural”

                for component in required:
                    try:
                        ElementTree.fromstring(
                            archive.read(component)
                        )
                    except (ElementTree.ParseError, KeyError):
                        self._add_issue(
                            issues,
                            “OFFICE_XML_INVALID”,
                            f”Invalid XML package component: {component}”,
                        )

        except zipfile.BadZipFile:
            self._add_issue(
                issues,
                “INVALID_OFFICE_PACKAGE”,
                “Office document is not a valid ZIP package.”,
            )

        except OSError as exc:
            self._add_issue(
                issues,
                “OFFICE_READ_ERROR”,
                str(exc),
            )

        return “structural”

    # ——————————————————————
    # ZIP archives
    # ——————————————————————

    def _validate_zip(
        self,
        path: Path,
        issues: list[ValidationIssue],
    ) -> str:

        try:
            with zipfile.ZipFile(path, “r”) as archive:

                bad_member = archive.testzip()

                if bad_member:
                    self._add_issue(
                        issues,
                        “ZIP_CRC_ERROR”,
                        f”Corrupt ZIP member: {bad_member}”,
                    )

        except zipfile.BadZipFile:
            self._add_issue(
                issues,
                “INVALID_ZIP”,
                “File is not a valid ZIP archive.”,
            )

        except OSError as exc:
            self._add_issue(
                issues,
                “ZIP_READ_ERROR”,
                str(exc),
            )

        return “structural”

    # ——————————————————————
    # Other archive formats
    # ——————————————————————

    def _validate_archive(
        self,
        path: Path,
        extension: str,
        issues: list[ValidationIssue],
    ) -> str:

        signature = self._read_signature(path, 16)

        if extension in ARCHIVE_SIGNATURES:
            valid = any(
                signature.startswith(item)
                for item in ARCHIVE_SIGNATURES[extension]
            )

            if not valid:
                self._add_issue(
                    issues,
                    “INVALID_ARCHIVE_SIGNATURE”,
                    “Archive signature does not match its extension.”,
                )

            return “signature”

        if extension == “.tar”:
            try:
                with tarfile.open(path, mode=“r:”) as archive:
                    archive.next()
            except tarfile.TarError as exc:
                self._add_issue(
                    issues,
                    “INVALID_TAR”,
                    f”TAR validation failed: {exc}”,
                )
            except OSError as exc:
                self._add_issue(
                    issues,
                    “TAR_READ_ERROR”,
                    str(exc),
                )

            return “structural”

        return “unsupported”

    # ——————————————————————
    # Legacy Office formats
    # ——————————————————————

    def _validate_legacy_office(
        self,
        path: Path,
        issues: list[ValidationIssue],
    ) -> str:

        signature = self._read_signature(path, 8)

        if not signature.startswith(OLE_SIGNATURE):
            self._add_issue(
                issues,
                “INVALID_LEGACY_OFFICE_SIGNATURE”,
                “Legacy Office OLE signature is missing.”,
            )
            return “signature”

        self._add_issue(
            issues,
            “LEGACY_OFFICE_NOT_DEEP_VALIDATED”,
            “Legacy Office signature verified; internal document “
            “structure has not been fully inspected.”,
            “warning”,
        )

        return “signature”

    # ——————————————————————
    # Text and structured formats
    # ——————————————————————

    def _validate_text(
        self,
        path: Path,
        issues: list[ValidationIssue],
    ) -> str:

        try:
            with path.open(
                “r”,
                encoding=“utf-8-sig”,
                errors=“strict”,
            ) as file:
                for _ in file:
                    pass

        except UnicodeDecodeError as exc:
            self._add_issue(
                issues,
                “INVALID_TEXT_ENCODING”,
                str(exc),
            )

        except OSError as exc:
            self._add_issue(
                issues,
                “TEXT_READ_ERROR”,
                str(exc),
            )

        return “encoding”

    def _validate_json(
        self,
        path: Path,
        issues: list[ValidationIssue],
    ) -> str:

        try:
            with path.open(
                “r”,
                encoding=“utf-8-sig”,
            ) as file:
                json.load(file)

        except json.JSONDecodeError as exc:
            self._add_issue(
                issues,
                “INVALID_JSON”,
                f”Line {exc.lineno}, column {exc.colno}: {exc.msg}”,
            )

        except UnicodeDecodeError as exc:
            self._add_issue(
                issues,
                “INVALID_JSON_ENCODING”,
                str(exc),
            )

        except OSError as exc:
            self._add_issue(
                issues,
                “JSON_READ_ERROR”,
                str(exc),
            )

        return “structural”

    def _validate_json_lines(
        self,
        path: Path,
        issues: list[ValidationIssue],
    ) -> str:

        try:
            with path.open(
                “r”,
                encoding=“utf-8-sig”,
            ) as file:

                for line_number, line in enumerate(file, start=1):
                    if not line.strip():
                        continue

                    try:
                        json.loads(line)
                    except json.JSONDecodeError as exc:
                        self._add_issue(
                            issues,
                            “INVALID_JSON_LINE”,
                            f”Line {line_number}: {exc.msg}”,
                        )

                        if self.strict:
                            break

        except UnicodeDecodeError as exc:
            self._add_issue(
                issues,
                “INVALID_JSONL_ENCODING”,
                str(exc),
            )

        except OSError as exc:
            self._add_issue(
                issues,
                “JSONL_READ_ERROR”,
                str(exc),
            )

        return “structural”

    def _validate_xml(
        self,
        path: Path,
        issues: list[ValidationIssue],
    ) -> str:

        try:
            ElementTree.parse(path)

        except ElementTree.ParseError as exc:
            self._add_issue(
                issues,
                “INVALID_XML”,
                str(exc),
            )

        except OSError as exc:
            self._add_issue(
                issues,
                “XML_READ_ERROR”,
                str(exc),
            )

        return “structural”

    def _validate_csv(
        self,
        path: Path,
        issues: list[ValidationIssue],
        delimiter: str = “,”,
    ) -> str:

        try:
            with path.open(
                “r”,
                encoding=“utf-8-sig”,
                newline=“”,
            ) as file:

                reader = csv.reader(
                    file,
                    delimiter=delimiter,
                    strict=True,
                )

                header = next(reader, None)

                if not header:
                    self._add_issue(
                        issues,
                        “CSV_EMPTY”,
                        “File does not contain a header row.”,
                    )
                    return “structural”

                normalized = [item.strip() for item in header]

                if len(normalized) != len(set(normalized)):
                    self._add_issue(
                        issues,
                        “CSV_DUPLICATE_HEADERS”,
                        “Duplicate column names detected.”,
                    )

                for line_number, row in enumerate(reader, start=2):
                    if len(row) != len(header):
                        self._add_issue(
                            issues,
                            “CSV_COLUMN_COUNT_MISMATCH”,
                            f”Line {line_number}: expected “
                            f”{len(header)} columns, received {len(row)}.”,
                        )

                        if self.strict:
                            break

        except csv.Error as exc:
            self._add_issue(
                issues,
                “CSV_PARSE_ERROR”,
                str(exc),
            )

        except UnicodeDecodeError as exc:
            self._add_issue(
                issues,
                “CSV_ENCODING_ERROR”,
                str(exc),
            )

        except OSError as exc:
            self._add_issue(
                issues,
                “CSV_READ_ERROR”,
                str(exc),
            )

        return “structural”

    # ——————————————————————
    # Format dispatcher
    # ——————————————————————

    def _validate_by_extension(
        self,
        path: Path,
        extension: str,
        issues: list[ValidationIssue],
    ) -> str:

        if extension == “.pdf”:
            self._validate_pdf(path, issues)
            return “signature”

        if extension in OFFICE_REQUIRED_COMPONENTS:
            return self._validate_office(
                path,
                extension,
                issues,
            )

        if extension in IMAGE_SIGNATURES or extension in {
            “.webp”, “.heic”, “.heif”, “.avif”,
        }:
            return self._validate_image(
                path,
                extension,
                issues,
            )

        if extension == “.svg”:
            self._validate_xml(path, issues)
            return “structural”

        if extension == “.zip”:
            return self._validate_zip(path, issues)

        if extension in {
            “.7z”, “.rar”, “.tar”, “.gz”, “.bz2”, “.xz”,
        }:
            return self._validate_archive(
                path,
                extension,
                issues,
            )

        if extension in {
            “.doc”, “.dot”, “.xls”, “.ppt”, “.pps”,
        }:
            return self._validate_legacy_office(
                path,
                issues,
            )

        if extension == “.json”:
            return self._validate_json(path, issues)

        if extension in {“.jsonl”, “.ndjson”}:
            return self._validate_json_lines(path, issues)

        if extension in {“.csv”, “.tsv”}:
            return self._validate_csv(
                path,
                issues,
                delimiter=“\t” if extension == “.tsv” else “,”,
            )

        if extension == “.xml”:
            self._validate_xml(path, issues)
            return “structural”

        return self._validate_text(path, issues)

    # ——————————————————————
    # Public validation method
    # ——————————————————————

    def validate(
        self,
        file_path: str | Path,
    ) -> DocumentValidationResult:

        path = Path(file_path).expanduser().absolute()

        issues: list[ValidationIssue] = []
        extension = path.suffix.lower()

        file_size = 0
        checksum: str | None = None
        validation_level = “none”

        try:
            if path.is_symlink():
                self._add_issue(
                    issues,
                    “SYMLINK_NOT_ALLOWED”,
                    “Symbolic-link paths are not accepted.”,
                )

            elif not path.exists():
                self._add_issue(
                    issues,
                    “FILE_NOT_FOUND”,
                    “Document does not exist.”,
                )

            elif not path.is_file():
                self._add_issue(
                    issues,
                    “NOT_A_FILE”,
                    “Provided path is not a regular file.”,
                )

            else:
                file_size = path.stat().st_size

                if file_size == 0:
                    self._add_issue(
                        issues,
                        “EMPTY_DOCUMENT”,
                        “Document is empty.”,
                    )

                elif file_size > self.max_file_size:
                    self._add_issue(
                        issues,
                        “FILE_SIZE_EXCEEDED”,
                        f”Maximum permitted size is “
                        f”{self.max_file_size} bytes.”,
                    )

                elif extension not in SUPPORTED_EXTENSIONS:
                    self._add_issue(
                        issues,
                        “UNSUPPORTED_EXTENSION”,
                        f”Unsupported extension: {extension or ‘[none]’}.”,
                    )

                elif not os.access(path, os.R_OK):
                    self._add_issue(
                        issues,
                        “FILE_NOT_READABLE”,
                        “Document is not readable.”,
                    )

                else:
                    validation_level = self._validate_by_extension(
                        path,
                        extension,
                        issues,
                    )

                    if self.verify_checksum:
                        checksum = self._calculate_sha256(path)

                        if (
                            self.expected_checksum
                            and checksum.lower() != self.expected_checksum
                        ):
                            self._add_issue(
                                issues,
                                “CHECKSUM_MISMATCH”,
                                “SHA-256 checksum does not match.”,
                            )

        except OSError as exc:
            self._add_issue(
                issues,
                “FILE_SYSTEM_ERROR”,
                str(exc),
            )

        valid = not any(
            issue.severity == “error”
            for issue in issues
        )

        return DocumentValidationResult(
            file_path=str(path),
            file_name=path.name,
            extension=extension,
            file_size=file_size,
            valid=valid,
            status=“VALID” if valid else “INVALID”,
            validation_level=validation_level,
            sha256=checksum,
            issues=issues,
            validated_at=self._timestamp(),
        )


# ———————————————————————
# Discovery
# ———————————————————————

def discover_documents(
    source: Path,
    *,
    recursive: bool,
    max_files: int,
) -> list[Path]:

    if source.is_symlink():
        raise DocumentConfigurationError(
            “Symbolic-link input paths are not accepted.”
        )

    if source.is_file():
        return [source]

    if not source.is_dir():
        raise DocumentConfigurationError(
            f”Invalid input path: {source}”
        )

    iterator: Iterable[Path] = (
        source.rglob(“*”)
        if recursive
        else source.iterdir()
    )

    documents: list[Path] = []

    for path in iterator:
        if path.is_symlink():
            continue

        if not path.is_file():
            continue

        if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            continue

        documents.append(path)

        if len(documents) > max_files:
            raise DocumentConfigurationError(
                f”Document count exceeds limit: {max_files}”
            )

    return sorted(documents)


# ———————————————————————
# Reports
# ———————————————————————

def _atomic_write(
    destination: Path,
    content: str,
) -> None:

    destination = destination.expanduser().absolute()

    if destination.is_symlink():
        raise DocumentConfigurationError(
            “Report destination cannot be a symbolic link.”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = destination.with_name(
        f”.{destination.name}.{os.getpid()}.tmp”
    )

    if temporary.exists() or temporary.is_symlink():
        raise DocumentConfigurationError(
            “Temporary report destination already exists.”
        )

    try:
        with temporary.open(
            “x”,
            encoding=“utf-8”,
            newline=“”,
        ) as file:
            file.write(content)
            file.flush()
            os.fsync(file.fileno())

        os.replace(temporary, destination)

    except Exception:
        temporary.unlink(missing_ok=True)
        raise


def write_json_report(
    results: list[DocumentValidationResult],
    output_path: Path,
) -> None:

    report = {
        “application”: APP_NAME,
        “script”: SCRIPT_NAME,
        “version”: SCRIPT_VERSION,
        “generated_at”: datetime.now(timezone.utc).isoformat(),
        “summary”: {
            “total”: len(results),
            “valid”: sum(item.valid for item in results),
            “invalid”: sum(not item.valid for item in results),
        },
        “documents”: [
            result.to_dict()
            for result in results
        ],
    }

    _atomic_write(
        output_path,
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + “\n”,
    )


def write_csv_report(
    results: list[DocumentValidationResult],
    output_path: Path,
) -> None:

    fields = [
        “file_path”,
        “file_name”,
        “extension”,
        “file_size”,
        “valid”,
        “status”,
        “validation_level”,
        “sha256”,
        “issue_count”,
        “issue_codes”,
        “issue_messages”,
        “validated_at”,
    ]

    buffer = io.StringIO(newline=“”)

    writer = csv.DictWriter(
        buffer,
        fieldnames=fields,
    )

    writer.writeheader()

    for result in results:
        writer.writerow({
            “file_path”: result.file_path,
            “file_name”: result.file_name,
            “extension”: result.extension,
            “file_size”: result.file_size,
            “valid”: result.valid,
            “status”: result.status,
            “validation_level”: result.validation_level,
            “sha256”: result.sha256 or “”,
            “issue_count”: len(result.issues),
            “issue_codes”: “; “.join(
                issue.code for issue in result.issues
            ),
            “issue_messages”: “; “.join(
                issue.message for issue in result.issues
            ),
            “validated_at”: result.validated_at,
        })

    _atomic_write(output_path, buffer.getvalue())


# ———————————————————————
# Logging and CLI
# ———————————————————————

def configure_logging(verbose: bool) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(name)s | %(message)s”,
    )


def build_argument_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        prog=SCRIPT_NAME,
        description=(
            “MedOrbits Global document and upload validation utility.”
        ),
    )

    parser.add_argument(
        “—source”,
        required=True,
        help=“File or directory to validate.”,
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Scan subdirectories recursively.”,
    )

    parser.add_argument(
        “—max-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help=“Maximum file size in bytes.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum number of discovered files.”,
    )

    parser.add_argument(
        “—checksum”,
        action=“store_true”,
        help=“Calculate SHA-256 checksums.”,
    )

    parser.add_argument(
        “—expected-sha256”,
        help=“Expected SHA-256 for a single file.”,
    )

    parser.add_argument(
        “—report”,
        help=“Optional report output path.”,
    )

    parser.add_argument(
        “—report-format”,
        choices=(“json”, “csv”),
        default=“json”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Stop certain format checks at the first error.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”{APP_NAME} {SCRIPT_VERSION}”,
    )

    return parser


def main(argv: list[str] | None = None) -> int:

    parser = build_argument_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    logger = logging.getLogger(LOGGER_NAME)

    try:
        if args.max_files <= 0:
            raise DocumentConfigurationError(
                “—max-files must be greater than zero.”
            )

        if args.max_size <= 0:
            raise DocumentConfigurationError(
                “—max-size must be greater than zero.”
            )

        source = Path(args.source).expanduser().absolute()

        documents = discover_documents(
            source,
            recursive=args.recursive,
            max_files=args.max_files,
        )

        if not documents:
            logger.warning(“No supported documents found.”)
            return 1

        if args.expected_sha256 and len(documents) != 1:
            raise DocumentConfigurationError(
                “—expected-sha256 requires exactly one document.”
            )

        validator = DocumentValidator(
            max_file_size=args.max_size,
            verify_checksum=args.checksum,
            expected_checksum=args.expected_sha256,
            strict=args.strict,
        )

        results: list[DocumentValidationResult] = []

        for document in documents:
            result = validator.validate(document)
            results.append(result)

            logger.log(
                logging.INFO if result.valid else logging.ERROR,
                “%s | %s | %s bytes | level=%s”,
                result.status,
                result.file_name,
                result.file_size,
                result.validation_level,
            )

            if args.verbose:
                for issue in result.issues:
                    logger.debug(
                        “%s | %s | %s”,
                        issue.severity.upper(),
                        issue.code,
                        issue.message,
                    )

        valid_count = sum(item.valid for item in results)
        invalid_count = len(results) - valid_count

        logger.info(
            “Completed: total=%s valid=%s invalid=%s”,
            len(results),
            valid_count,
            invalid_count,
        )

        if args.report:
            report_path = Path(args.report).expanduser().absolute()

            if args.report_format == “json”:
                write_json_report(results, report_path)
            else:
                write_csv_report(results, report_path)

            logger.info(“Report saved: %s”, report_path)

        return 0 if invalid_count == 0 else 1

    except DocumentConfigurationError as exc:
        logger.error(“Configuration error: %s”, exc)
        return 2

    except DocumentValidationError as exc:
        logger.error(“Validation error: %s”, exc)
        return 1

    except KeyboardInterrupt:
        logger.warning(“Validation interrupted.”)
        return 130

    except OSError as exc:
        logger.exception(“Operating-system error: %s”, exc)
        return 2

    except Exception:
        logger.exception(“Unexpected validation failure.”)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
