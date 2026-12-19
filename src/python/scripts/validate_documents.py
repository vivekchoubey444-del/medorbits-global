#!/usr/bin/env python3
“””
MedOrbits Global — Document Validation Engine
================================================

Features:
- PDF, DOCX, XLSX, CSV, JSON, TXT and image validation.
- File extension and signature verification.
- MIME-type detection using file signatures.
- File size limits.
- SHA-256 checksum generation.
- Optional checksum verification.
- PDF structure validation.
- Office Open XML archive integrity checks.
- ZIP entry path traversal detection.
- Suspicious macro and embedded executable detection.
- Image format signature validation.
- Filename validation.
- Empty and corrupt document detection.
- Recursive directory scanning.
- JSON and CSV reports.
- Strict validation mode.
- No document modification.

Python: 3.9+
Dependencies: Python standard library only.

Examples:

    python src/python/scripts/validate_documents.py \
        —path data/documents

    python src/python/scripts/validate_documents.py \
        —path data/documents/student.pdf

    python src/python/scripts/validate_documents.py \
        —path data/documents \
        —recursive

    python src/python/scripts/validate_documents.py \
        —path data/documents \
        —format json \
        —output reports/document-validation.json

    python src/python/scripts/validate_documents.py \
        —path data/documents \
        —strict

    python src/python/scripts/validate_documents.py \
        —path data/documents \
        —checksum-manifest data/document-checksums.json \
        —verify-checksums
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import mimetypes
import os
import re
import stat
import sys
import zipfile

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger(“medorbits.validate_documents”)

APP_NAME = “MedOrbits Global”
VERSION = “1.0.0”

CHUNK_SIZE = 1024 * 1024
DEFAULT_MAX_FILE_SIZE = 50 * 1024 * 1024
DEFAULT_MAX_FILES = 10_000
MAX_REPORT_ISSUES = 100_000
MAX_ZIP_ENTRIES = 10_000
MAX_ZIP_UNCOMPRESSED_SIZE = 500 * 1024 * 1024
MAX_ZIP_COMPRESSION_RATIO = 200

FILENAME_PATTERN = re.compile(
    r”^[A-Za-z0-9][A-Za-z0-9._ ()-]*$”
)

ALLOWED_EXTENSIONS = {
    “.pdf”,
    “.docx”,
    “.xlsx”,
    “.pptx”,
    “.csv”,
    “.json”,
    “.txt”,
    “.png”,
    “.jpg”,
    “.jpeg”,
    “.gif”,
    “.webp”,
}

SIGNATURES = {
    “.pdf”: (
        b”%PDF-“,
    ),
    “.png”: (
        b”\x89PNG\r\n\x1a\n”,
    ),
    “.jpg”: (
        b”\xff\xd8\xff”,
    ),
    “.jpeg”: (
        b”\xff\xd8\xff”,
    ),
    “.gif”: (
        b”GIF87a”,
        b”GIF89a”,
    ),
    “.webp”: (
        b”RIFF”,
    ),
}

OFFICE_EXTENSIONS = {
    “.docx”,
    “.xlsx”,
    “.pptx”,
}

OFFICE_REQUIRED_ENTRIES = {
    “.docx”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “word/document.xml”,
    },
    “.xlsx”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “xl/workbook.xml”,
    },
    “.pptx”: {
        “[Content_Types].xml”,
        “_rels/.rels”,
        “ppt/presentation.xml”,
    },
}

SUSPICIOUS_EXTENSIONS = {
    “.exe”,
    “.dll”,
    “.bat”,
    “.cmd”,
    “.ps1”,
    “.sh”,
    “.js”,
    “.vbs”,
    “.scr”,
    “.msi”,
    “.com”,
    “.jar”,
    “.php”,
    “.py”,
}

DEFAULT_EXCLUDED_DIRECTORIES = {
    “.git”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “node_modules”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
}


class DocumentValidationError(Exception):
    “””Base validation exception.”””


class DocumentPathError(DocumentValidationError):
    “””Unsafe or inaccessible document path.”””


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )


def utc_now() -> str:
    return datetime.now(
        timezone.utc
    ).isoformat()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open(“rb”) as handle:
        for chunk in iter(
            lambda: handle.read(CHUNK_SIZE),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


def add_issue(
    issues: list[dict[str, Any]],
    code: str,
    message: str,
    severity: str = “error”,
) -> None:
    if len(issues) >= MAX_REPORT_ISSUES:
        return

    issues.append({
        “code”: code,
        “severity”: severity,
        “message”: message,
    })


def validate_filename(
    filename: str,
    issues: list[dict[str, Any]],
) -> None:
    if not filename:
        add_issue(
            issues,
            “DOC001”,
            “Filename is empty.”,
        )
        return

    if filename.startswith(“.”):
        add_issue(
            issues,
            “DOC002”,
            “Hidden filenames are not accepted.”,
        )

    if filename in {“.”, “..”}:
        add_issue(
            issues,
            “DOC003”,
            “Invalid filename.”,
        )

    if not FILENAME_PATTERN.fullmatch(filename):
        add_issue(
            issues,
            “DOC004”,
            “Filename contains unsupported characters.”,
            “warning”,
        )

    if len(filename) > 255:
        add_issue(
            issues,
            “DOC005”,
            “Filename exceeds 255 characters.”,
        )

    if “\x00” in filename:
        add_issue(
            issues,
            “DOC006”,
            “Filename contains a null character.”,
        )


def validate_file_type(
    path: Path,
    issues: list[dict[str, Any]],
) -> Optional[str]:
    extension = path.suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        add_issue(
            issues,
            “DOC010”,
            f”Unsupported file extension: {extension or ‘(none)’}”,
        )
        return None

    guessed_type, _ = mimetypes.guess_type(
        path.name
    )

    LOGGER.debug(
        “Extension MIME guess for %s: %s”,
        path.name,
        guessed_type,
    )

    return extension


def read_signature(path: Path) -> bytes:
    with path.open(“rb”) as handle:
        return handle.read(16)


def validate_signature(
    path: Path,
    extension: str,
    issues: list[dict[str, Any]],
) -> None:
    signature = read_signature(path)

    if extension in SIGNATURES:
        expected_signatures = SIGNATURES[extension]

        if not any(
            signature.startswith(expected)
            for expected in expected_signatures
        ):
            add_issue(
                issues,
                “DOC020”,
                “File signature does not match its extension.”,
            )
            return

        if extension == “.webp”:
            if signature[8:12] != b”WEBP”:
                add_issue(
                    issues,
                    “DOC021”,
                    “Invalid WebP file signature.”,
                )

    elif extension in OFFICE_EXTENSIONS:
        if not signature.startswith(b”PK”):
            add_issue(
                issues,
                “DOC022”,
                “Office document is not a ZIP-based OOXML file.”,
            )

    elif extension == “.json”:
        try:
            with path.open(
                “r”,
                encoding=“utf-8-sig”,
            ) as handle:
                json.load(handle)

        except (
            UnicodeError,
            json.JSONDecodeError,
            OSError,
        ) as exc:
            add_issue(
                issues,
                “DOC023”,
                f”Invalid JSON document: {exc}”,
            )

    elif extension == “.csv”:
        validate_csv(path, issues)

    elif extension == “.txt”:
        validate_text(path, issues)


def validate_csv(
    path: Path,
    issues: list[dict[str, Any]],
) -> None:
    try:
        with path.open(
            “r”,
            encoding=“utf-8-sig”,
            newline=“”,
        ) as handle:
            reader = csv.reader(handle)

            first_row = next(
                reader,
                None,
            )

            if first_row is None:
                add_issue(
                    issues,
                    “DOC030”,
                    “CSV document is empty.”,
                )
                return

            if not any(
                cell.strip()
                for cell in first_row
            ):
                add_issue(
                    issues,
                    “DOC031”,
                    “CSV header contains no usable values.”,
                )

            header_count = len(first_row)

            for row_number, row in enumerate(
                reader,
                start=2,
            ):
                if len(row) != header_count:
                    add_issue(
                        issues,
                        “DOC032”,
                        f”CSV row {row_number} has an inconsistent column count.”,
                        “warning”,
                    )

    except (
        UnicodeError,
        csv.Error,
        OSError,
    ) as exc:
        add_issue(
            issues,
            “DOC033”,
            f”CSV parsing failed: {exc}”,
        )


def validate_text(
    path: Path,
    issues: list[dict[str, Any]],
) -> None:
    try:
        with path.open(
            “r”,
            encoding=“utf-8”,
        ) as handle:
            for _ in range(100):
                if not handle.readline():
                    break

    except UnicodeError as exc:
        add_issue(
            issues,
            “DOC040”,
            f”Text file is not valid UTF-8: {exc}”,
        )

    except OSError as exc:
        add_issue(
            issues,
            “DOC041”,
            f”Unable to read text document: {exc}”,
        )


def validate_pdf(
    path: Path,
    issues: list[dict[str, Any]],
) -> None:
    try:
        with path.open(“rb”) as handle:
            header = handle.read(1024)

            if b”%PDF-“ not in header:
                add_issue(
                    issues,
                    “DOC050”,
                    “PDF header is missing or misplaced.”,
                )

            handle.seek(0, os.SEEK_END)
            file_size = handle.tell()

            if file_size < 10:
                add_issue(
                    issues,
                    “DOC051”,
                    “PDF document is too small.”,
                )
                return

            handle.seek(max(0, file_size - 4096))
            trailer = handle.read()

            if b”%%EOF” not in trailer:
                add_issue(
                    issues,
                    “DOC052”,
                    “PDF end-of-file marker is missing.”,
                    “warning”,
                )

            if b”startxref” not in trailer:
                add_issue(
                    issues,
                    “DOC053”,
                    “PDF cross-reference marker is missing.”,
                    “warning”,
                )

    except OSError as exc:
        add_issue(
            issues,
            “DOC054”,
            f”PDF inspection failed: {exc}”,
        )


def safe_zip_entry_name(name: str) -> bool:
    if not name or “\x00” in name:
        return False

    normalized = name.replace(“\\”, “/“)
    path = PurePosixPath(normalized)

    if path.is_absolute():
        return False

    if re.match(r”^[A-Za-z]:”, normalized):
        return False

    if any(
        part in {“”, “.”, “..”}
        for part in normalized.split(“/“)
        if part != “”
    ):
        return False

    return True


def validate_office_archive(
    path: Path,
    extension: str,
    issues: list[dict[str, Any]],
) -> None:
    try:
        with zipfile.ZipFile(path, “r”) as archive:
            entries = archive.infolist()

            if len(entries) > MAX_ZIP_ENTRIES:
                add_issue(
                    issues,
                    “DOC060”,
                    “Office document contains too many archive entries.”,
                )
                return

            total_uncompressed = 0
            names = set()

            for entry in entries:
                name = entry.filename

                if not safe_zip_entry_name(name):
                    add_issue(
                        issues,
                        “DOC061”,
                        “Archive contains an unsafe entry path.”,
                    )
                    continue

                if name in names:
                    add_issue(
                        issues,
                        “DOC062”,
                        “Archive contains duplicate entry names.”,
                    )

                names.add(name)

                total_uncompressed += entry.file_size

                if entry.flag_bits & 0x1:
                    add_issue(
                        issues,
                        “DOC063”,
                        “Encrypted archive entries are not supported.”,
                    )

                if entry.file_size > 0:
                    ratio = (
                        entry.file_size
                        / max(entry.compress_size, 1)
                    )

                    if ratio > MAX_ZIP_COMPRESSION_RATIO:
                        add_issue(
                            issues,
                            “DOC064”,
                            “Archive entry has an excessive compression ratio.”,
                        )

                if entry.file_size > MAX_ZIP_UNCOMPRESSED_SIZE:
                    add_issue(
                        issues,
                        “DOC065”,
                        “Archive entry exceeds the uncompressed size limit.”,
                    )

                unix_mode = (
                    entry.external_attr >> 16
                )

                file_type = stat.S_IFMT(
                    unix_mode
                )

                if file_type == stat.S_IFLNK:
                    add_issue(
                        issues,
                        “DOC066”,
                        “Archive contains a symbolic link.”,
                    )

                basename = Path(name).name.lower()

                if (
                    Path(basename).suffix.lower()
                    in SUSPICIOUS_EXTENSIONS
                ):
                    add_issue(
                        issues,
                        “DOC067”,
                        “Archive contains an executable or script.”,
                        “warning”,
                    )

                if basename.endswith(
                    “vbaproject.bin”
                ):
                    add_issue(
                        issues,
                        “DOC068”,
                        “Archive contains a VBA macro project.”,
                        “warning”,
                    )

            if total_uncompressed > MAX_ZIP_UNCOMPRESSED_SIZE:
                add_issue(
                    issues,
                    “DOC069”,
                    “Total uncompressed archive size exceeds the limit.”,
                )

            required = OFFICE_REQUIRED_ENTRIES[
                extension
            ]

            missing = required - names

            if missing:
                add_issue(
                    issues,
                    “DOC070”,
                    “Office document is missing required OOXML components.”,
                )

            try:
                corrupt_entry = archive.testzip()

                if corrupt_entry:
                    add_issue(
                        issues,
                        “DOC071”,
                        “Archive CRC validation failed.”,
                    )

            except (
                RuntimeError,
                zipfile.BadZipFile,
            ) as exc:
                add_issue(
                    issues,
                    “DOC072”,
                    f”Archive integrity check failed: {exc}”,
                )

    except (
        zipfile.BadZipFile,
        OSError,
        RuntimeError,
    ) as exc:
        add_issue(
            issues,
            “DOC073”,
            f”Invalid Office archive: {exc}”,
        )


def validate_image(
    path: Path,
    extension: str,
    issues: list[dict[str, Any]],
) -> None:
    try:
        with path.open(“rb”) as handle:
            header = handle.read(16)

            if extension in {“.jpg”, “.jpeg”}:
                handle.seek(-2, os.SEEK_END)
                ending = handle.read(2)

                if ending != b”\xff\xd9”:
                    add_issue(
                        issues,
                        “DOC080”,
                        “JPEG end marker is missing.”,
                        “warning”,
                    )

            elif extension == “.gif”:
                if not header.startswith(
                    (b”GIF87a”, b”GIF89a”)
                ):
                    add_issue(
                        issues,
                        “DOC081”,
                        “Invalid GIF header.”,
                    )

            elif extension == “.png”:
                if not header.startswith(
                    b”\x89PNG\r\n\x1a\n”
                ):
                    add_issue(
                        issues,
                        “DOC082”,
                        “Invalid PNG header.”,
                    )

    except (
        OSError,
        ValueError,
    ) as exc:
        add_issue(
            issues,
            “DOC083”,
            f”Image inspection failed: {exc}”,
        )


def validate_document(
    path: Path,
    max_file_size: int,
    expected_checksum: Optional[str] = None,
) -> dict[str, Any]:
    issues: list[dict[str, Any]] = []

    result = {
        “filename”: path.name,
        “relative_path”: None,
        “extension”: path.suffix.lower(),
        “size_bytes”: None,
        “sha256”: None,
        “mime_type”: mimetypes.guess_type(
            path.name
        )[0],
        “valid”: False,
        “issues”: issues,
    }

    try:
        if path.is_symlink():
            add_issue(
                issues,
                “DOC090”,
                “Symbolic-link documents are not accepted.”,
            )
            return result

        if not path.is_file():
            add_issue(
                issues,
                “DOC091”,
                “Path is not a regular file.”,
            )
            return result

        stat_result = path.stat()

        if not stat.S_ISREG(stat_result.st_mode):
            add_issue(
                issues,
                “DOC092”,
                “Document is not a regular file.”,
            )
            return result

        size = stat_result.st_size

        result[“size_bytes”] = size

        if size == 0:
            add_issue(
                issues,
                “DOC093”,
                “Document is empty.”,
            )
            return result

        if size > max_file_size:
            add_issue(
                issues,
                “DOC094”,
                f”Document exceeds the {max_file_size}-byte limit.”,
            )
            return result

        validate_filename(
            path.name,
            issues,
        )

        extension = validate_file_type(
            path,
            issues,
        )

        if extension is None:
            return result

        digest = sha256_file(path)

        result[“sha256”] = digest

        if expected_checksum:
            expected = expected_checksum.lower().strip()

            if not re.fullmatch(
                r”[a-f0-9]{64}”,
                expected,
            ):
                add_issue(
                    issues,
                    “DOC095”,
                    “Expected checksum must be a SHA-256 hexadecimal digest.”,
                )

            elif digest != expected:
                add_issue(
                    issues,
                    “DOC096”,
                    “SHA-256 checksum mismatch.”,
                )

        validate_signature(
            path,
            extension,
            issues,
        )

        if extension == “.pdf”:
            validate_pdf(
                path,
                issues,
            )

        elif extension in OFFICE_EXTENSIONS:
            validate_office_archive(
                path,
                extension,
                issues,
            )

        elif extension in {
            “.png”,
            “.jpg”,
            “.jpeg”,
            “.gif”,
            “.webp”,
        }:
            validate_image(
                path,
                extension,
                issues,
            )

        result[“valid”] = not any(
            issue[“severity”] == “error”
            for issue in issues
        )

        return result

    except (
        OSError,
        PermissionError,
    ) as exc:
        add_issue(
            issues,
            “DOC099”,
            f”Unable to inspect document: {exc}”,
        )

        return result


def discover_documents(
    root: Path,
    recursive: bool,
    max_files: int,
) -> list[Path]:
    if root.is_symlink():
        raise DocumentPathError(
            “Scan root cannot be a symbolic link.”
        )

    if root.is_file():
        return [root]

    if not root.is_dir():
        raise DocumentPathError(
            f”Path does not exist or is not accessible: {root}”
        )

    documents = []

    if recursive:
        def on_error(error: OSError) -> None:
            raise DocumentPathError(
                f”Directory scan failed: {error}”
            )

        for current, directories, filenames in os.walk(
            root,
            topdown=True,
            followlinks=False,
            onerror=on_error,
        ):
            current_path = Path(current)

            directories[:] = [
                name
                for name in directories
                if name not in DEFAULT_EXCLUDED_DIRECTORIES
                and not name.startswith(“.”)
                and not (current_path / name).is_symlink()
            ]

            for filename in filenames:
                path = current_path / filename

                if path.is_symlink():
                    continue

                if path.is_file():
                    documents.append(path)

                if len(documents) > max_files:
                    raise DocumentPathError(
                        “Maximum document count exceeded.”
                    )

    else:
        for path in root.iterdir():
            if (
                path.is_file()
                and not path.is_symlink()
            ):
                documents.append(path)

    return sorted(
        documents,
        key=lambda item: str(item).casefold(),
    )


def load_checksum_manifest(
    path: Optional[Path],
) -> dict[str, str]:
    if path is None:
        return {}

    if path.is_symlink() or not path.is_file():
        raise DocumentPathError(
            “Checksum manifest must be a regular file.”
        )

    try:
        with path.open(
            “r”,
            encoding=“utf-8”,
        ) as handle:
            data = json.load(handle)

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
    ) as exc:
        raise DocumentPathError(
            f”Unable to read checksum manifest: {exc}”
        ) from exc

    if not isinstance(data, dict):
        raise DocumentPathError(
            “Checksum manifest must be a JSON object.”
        )

    files = data.get(“files”, data)

    if not isinstance(files, dict):
        raise DocumentPathError(
            “Checksum manifest files must be an object.”
        )

    checksums = {}

    for relative, record in files.items():
        if isinstance(record, dict):
            digest = record.get(“sha256”)
        else:
            digest = record

        if not isinstance(relative, str):
            raise DocumentPathError(
                “Invalid checksum manifest path.”
            )

        if not isinstance(digest, str) or not re.fullmatch(
            r”[a-fA-F0-9]{64}”,
            digest,
        ):
            raise DocumentPathError(
                f”Invalid checksum for {relative}.”
            )

        checksums[relative.replace(“\\”, “/“)] = digest.lower()

    return checksums


def build_report(
    root: Path,
    results: list[dict[str, Any]],
) -> dict[str, Any]:
    issue_counts = Counter()
    severity_counts = Counter()

    valid_count = 0

    for result in results:
        if result[“valid”]:
            valid_count += 1

        for issue in result[“issues”]:
            issue_counts[issue[“code”]] += 1
            severity_counts[issue[“severity”]] += 1

    return {
        “metadata”: {
            “application”: APP_NAME,
            “script”: “validate_documents.py”,
            “version”: VERSION,
            “generated_at”: utc_now(),
        },
        “source”: {
            “path”: str(root),
        },
        “summary”: {
            “documents_scanned”: len(results),
            “valid_documents”: valid_count,
            “invalid_documents”: len(results) - valid_count,
            “errors”: severity_counts.get(“error”, 0),
            “warnings”: severity_counts.get(“warning”, 0),
            “issue_codes”: dict(issue_counts),
        },
        “documents”: results,
    }


def write_atomic(
    destination: Path,
    content: bytes,
) -> None:
    import tempfile

    if destination.is_symlink():
        raise DocumentValidationError(
            “Report destination cannot be a symbolic link.”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{destination.name}.”,
        suffix=“.tmp”,
        dir=str(destination.parent),
    )

    os.close(descriptor)
    temporary = Path(temporary_name)

    try:
        with temporary.open(“wb”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if destination.is_symlink():
            raise DocumentValidationError(
                “Report destination became a symbolic link.”
            )

        os.replace(
            temporary,
            destination,
        )

    finally:
        temporary.unlink(missing_ok=True)


def write_json_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    content = (
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ) + “\n”
    ).encode(“utf-8”)

    write_atomic(
        destination,
        content,
    )


def write_csv_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    import io

    buffer = io.StringIO(newline=“”)

    columns = [
        “filename”,
        “relative_path”,
        “extension”,
        “size_bytes”,
        “sha256”,
        “mime_type”,
        “valid”,
        “issue_codes”,
        “issues”,
    ]

    writer = csv.DictWriter(
        buffer,
        fieldnames=columns,
    )

    writer.writeheader()

    for document in report[“documents”]:
        writer.writerow({
            “filename”: document[“filename”],
            “relative_path”: document[“relative_path”],
            “extension”: document[“extension”],
            “size_bytes”: document[“size_bytes”],
            “sha256”: document[“sha256”],
            “mime_type”: document[“mime_type”],
            “valid”: document[“valid”],
            “issue_codes”: “; “.join(
                issue[“code”]
                for issue in document[“issues”]
            ),
            “issues”: “; “.join(
                issue[“message”]
                for issue in document[“issues”]
            ),
        })

    write_atomic(
        destination,
        buffer.getvalue().encode(“utf-8-sig”),
    )


def print_summary(
    report: dict[str, Any],
) -> None:
    summary = report[“summary”]

    print(“\nMEDORBITS DOCUMENT VALIDATION”)
    print(“=“ * 48)

    print(
        f”Documents scanned: {summary[‘documents_scanned’]}”
    )

    print(
        f”Valid documents:   {summary[‘valid_documents’]}”
    )

    print(
        f”Invalid documents: {summary[‘invalid_documents’]}”
    )

    print(
        f”Errors:            {summary[‘errors’]}”
    )

    print(
        f”Warnings:          {summary[‘warnings’]}”
    )

    print(“\nDOCUMENT RESULTS”)

    for document in report[“documents”]:
        status = (
            “VALID”
            if document[“valid”]
            else “INVALID”
        )

        print(
            f”[{status}] {document[‘relative_path’]}”
        )

        for issue in document[“issues”]:
            print(
                f”    {issue[‘code’]}: {issue[‘message’]}”
            )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Validate uploaded MedOrbits documents.”
        )
    )

    parser.add_argument(
        “—path”,
        required=True,
        help=“Document file or directory.”,
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Scan directories recursively.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
    )

    parser.add_argument(
        “—checksum-manifest”,
        help=“JSON file containing expected SHA-256 checksums.”,
    )

    parser.add_argument(
        “—verify-checksums”,
        action=“store_true”,
        help=“Verify checksums against the manifest.”,
    )

    parser.add_argument(
        “—format”,
        choices=[
            “console”,
            “json”,
            “csv”,
        ],
        default=“console”,
    )

    parser.add_argument(
        “—output”,
        help=“Report destination.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings as validation failures.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    if args.max_file_size < 1:
        parser.error(
            “—max-file-size must be positive.”
        )

    if args.max_files < 1:
        parser.error(
            “—max-files must be positive.”
        )

    if args.verify_checksums and not args.checksum_manifest:
        parser.error(
            “—verify-checksums requires —checksum-manifest.”
        )

    if args.format in {“json”, “csv”} and not args.output:
        parser.error(
            “—output is required for JSON and CSV reports.”
        )

    try:
        root = Path(
            args.path
        ).expanduser()

        if root.is_symlink():
            raise DocumentPathError(
                “Input path cannot be a symbolic link.”
            )

        root = root.resolve(
            strict=True
        )

        documents = discover_documents(
            root,
            args.recursive,
            args.max_files,
        )

        checksum_path = (
            Path(args.checksum_manifest).expanduser()
            if args.checksum_manifest
            else None
        )

        checksums = load_checksum_manifest(
            checksum_path
        )

        results = []

        for document in documents:
            try:
                relative = (
                    document.relative_to(root).as_posix()
                    if root.is_dir()
                    else document.name
                )

                expected_checksum = (
                    checksums.get(relative)
                    if args.verify_checksums
                    else None
                )

                result = validate_document(
                    document,
                    args.max_file_size,
                    expected_checksum,
                )

                result[“relative_path”] = relative

                if (
                    args.verify_checksums
                    and expected_checksum is None
                ):
                    add_issue(
                        result[“issues”],
                        “DOC097”,
                        “No expected checksum found in manifest.”,
                    )

                result[“valid”] = not any(
                    issue[“severity”] == “error”
                    for issue in result[“issues”]
                )

                results.append(result)

            except OSError as exc:
                LOGGER.error(
                    “Unable to inspect %s: %s”,
                    document,
                    exc,
                )

                results.append({
                    “filename”: document.name,
                    “relative_path”: str(document),
                    “extension”: document.suffix.lower(),
                    “size_bytes”: None,
                    “sha256”: None,
                    “mime_type”: None,
                    “valid”: False,
                    “issues”: [{
                        “code”: “DOC098”,
                        “severity”: “error”,
                        “message”: str(exc),
                    }],
                })

        report = build_report(
            root,
            results,
        )

        print_summary(report)

        if args.format in {“json”, “csv”}:
            output = Path(
                args.output
            ).expanduser()

            if not output.is_absolute():
                output = Path.cwd() / output

            output = output.resolve()

            if root.is_file() and output == root:
                raise DocumentValidationError(
                    “Report cannot overwrite the input document.”
                )

            if root.is_dir() and (
                output == root
                or root in output.parents
            ):
                raise DocumentValidationError(
                    “Report must not be written inside the scanned directory.”
                )

            if args.format == “json”:
                write_json_report(
                    report,
                    output,
                )
            else:
                write_csv_report(
                    report,
                    output,
                )

            LOGGER.info(
                “Report saved: %s”,
                output,
            )

        errors = report[“summary”][“errors”]
        warnings = report[“summary”][“warnings”]

        if errors or (args.strict and warnings):
            LOGGER.error(
                “Document validation failed.”
            )
            return 1

        LOGGER.info(
            “Document validation completed successfully.”
        )

        return 0

    except (
        DocumentValidationError,
        DocumentPathError,
        OSError,
        ValueError,
    ) as exc:
        LOGGER.error(
            “Document validation failed: %s”,
            exc,
        )
        return 2


if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            “Document validation interrupted.”
        )
        sys.exit(130)
