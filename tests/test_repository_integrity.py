“””
MedOrbits — Repository Data Integrity Tests
File: tests/test_repository_integrity.py

Purpose:
    Validate repository data files, document references, source URLs,
    verification-status declarations, and public-directory privacy.

Execution:
    python -m pytest tests/test_repository_integrity.py -v

Policy:
    - Public document references must resolve to files inside the repository.
    - Document verification status must use an approved value.
    - Global directory records must reference HTTPS sources.
    - Private enquiry-related data files must not exist in publicly
      served repository directories.

Dependencies:
    Python 3.12+
    pytest
“””

from __future__ import annotations

import json
from pathlib import Path
from urllib.parse import urlsplit

import pytest


# —————————————————————————
# Configuration
# —————————————————————————

ROOT = Path(__file__).resolve().parents[1]

DOCUMENT_INDEX = Path(“data/document-index.json”)
GLOBAL_DIRECTORY = Path(“data/global-directory.json”)

ALLOWED_VERIFICATION = frozenset(
    {
        “verified”,
        “content_reviewed”,
        “not_verified”,
    }
)

PUBLIC_DIRECTORIES = (
    “data”,
    “public”,
    “assets”,
    “pages”,
)

SENSITIVE_DATA_EXTENSIONS = frozenset(
    {
        “.json”,
        “.jsonl”,
        “.csv”,
    }
)

SENSITIVE_FILENAME_MARKERS = (
    “enquir”,
)


# —————————————————————————
# Shared helpers
# —————————————————————————

def repository_path(relative_path: str | Path) -> Path:
    “””
    Resolve a repository-relative path without allowing path traversal.
    “””
    candidate = (ROOT / relative_path).resolve()
    repository_root = ROOT.resolve()

    try:
        candidate.relative_to(repository_root)
    except ValueError as exc:
        raise AssertionError(
            f”Path escapes repository root: {relative_path}”
        ) from exc

    return candidate


def load_json(relative_path: str | Path) -> object:
    “””
    Load a UTF-8 JSON file from inside the repository.

    Raises an informative assertion if the file is missing or invalid.
    “””
    path = repository_path(relative_path)

    assert path.is_file(), (
        f”Required JSON file does not exist: {relative_path}”
    )

    try:
        return json.loads(path.read_text(encoding=“utf-8”))
    except json.JSONDecodeError as exc:
        pytest.fail(
            f”Invalid JSON in {relative_path}: “
            f”line {exc.lineno}, column {exc.colno}: {exc.msg}”,
            pytrace=False,
        )
    except UnicodeDecodeError as exc:
        pytest.fail(
            f”Invalid UTF-8 encoding in {relative_path}: {exc}”,
            pytrace=False,
        )


def require_object(value: object, description: str) -> dict:
    “””Require a JSON object and return it.”””
    assert isinstance(value, dict), (
        f”{description} must be a JSON object.”
    )

    return value


def require_list(value: object, description: str) -> list:
    “””Require a JSON array and return it.”””
    assert isinstance(value, list), (
        f”{description} must be a JSON array.”
    )

    return value


def is_https_url(value: object) -> bool:
    “””
    Validate an absolute HTTPS URL with a hostname.

    This performs structural validation only. It does not establish
    that the destination exists, is trustworthy, or is authoritative.
    “””
    if not isinstance(value, str) or not value.strip():
        return False

    try:
        parsed = urlsplit(value.strip())
    except ValueError:
        return False

    return (
        parsed.scheme.lower() == “https”
        and bool(parsed.hostname)
        and not any(character.isspace() for character in value)
    )


def document_target(document_url: object) -> Path:
    “””
    Resolve a document URL to a repository file.

    Document URLs must be repository-relative web paths beginning
    with ‘/‘ and must not escape the repository root.
    “””
    assert isinstance(document_url, str), (
        f”Document URL must be a string: {document_url!r}”
    )

    assert document_url.startswith(“/“), (
        f”Document URL must begin with ‘/‘: {document_url!r}”
    )

    assert not document_url.startswith(“//“), (
        f”Protocol-relative document URL is not permitted: “
        f”{document_url!r}”
    )

    assert “\\” not in document_url, (
        f”Backslashes are not permitted in document URLs: “
        f”{document_url!r}”
    )

    assert “?” not in document_url and “#” not in document_url, (
        f”Document URL must not contain a query string or fragment: “
        f”{document_url!r}”
    )

    relative_path = document_url.lstrip(“/“)

    assert relative_path, (
        “Document URL must identify a repository file.”
    )

    return repository_path(relative_path)


# —————————————————————————
# Document index integrity
# —————————————————————————

def test_document_index_matches_files_on_disk() -> None:
    “””
    Ensure the document index accurately references existing files.
    “””
    index = require_object(
        load_json(DOCUMENT_INDEX),
        str(DOCUMENT_INDEX),
    )

    documents = require_list(
        index.get(“documents”),
        f”{DOCUMENT_INDEX}: documents”,
    )

    total = index.get(“total”)

    assert type(total) is int, (
        f”{DOCUMENT_INDEX}: total must be an integer.”
    )

    assert total == len(documents), (
        f”{DOCUMENT_INDEX}: total={total}, “
        f”but documents contains {len(documents)} entries.”
    )

    assert documents, (
        f”{DOCUMENT_INDEX}: document index must not be empty.”
    )

    seen_urls: set[str] = set()

    for position, raw_document in enumerate(documents):
        document = require_object(
            raw_document,
            f”documents[{position}]”,
        )

        document_url = document.get(“url”)

        assert isinstance(document_url, str), (
            f”documents[{position}]: missing or invalid URL.”
        )

        assert document_url not in seen_urls, (
            f”Duplicate document URL: {document_url}”
        )

        seen_urls.add(document_url)

        target = document_target(document_url)

        assert target.is_file(), (
            f”Document does not exist on disk: {document_url}”
        )


def test_documents_are_never_overstated_as_verified() -> None:
    “””
    Restrict document verification labels to approved status values.
    “””
    index = require_object(
        load_json(DOCUMENT_INDEX),
        str(DOCUMENT_INDEX),
    )

    documents = require_list(
        index.get(“documents”),
        f”{DOCUMENT_INDEX}: documents”,
    )

    for position, raw_document in enumerate(documents):
        document = require_object(
            raw_document,
            f”documents[{position}]”,
        )

        status = document.get(“verificationStatus”)

        assert isinstance(status, str), (
            f”documents[{position}]: verificationStatus “
            “must be a string.”
        )

        assert status in ALLOWED_VERIFICATION, (
            f”documents[{position}]: unsupported verification status “
            f”{status!r}. Allowed values: “
            f”{sorted(ALLOWED_VERIFICATION)}”
        )


# —————————————————————————
# Global directory integrity
# —————————————————————————

def test_global_directory_contains_required_groups() -> None:
    “””
    Ensure required global directory groups exist and contain records.
    “””
    directory = require_object(
        load_json(GLOBAL_DIRECTORY),
        str(GLOBAL_DIRECTORY),
    )

    for group in (“colleges”, “courses”, “jobs”):
        records = require_list(
            directory.get(group),
            f”{GLOBAL_DIRECTORY}: {group}”,
        )

        assert records, (
            f”{GLOBAL_DIRECTORY}: ‘{group}’ must not be empty.”
        )

        for position, record in enumerate(records):
            require_object(
                record,
                f”{group}[{position}]”,
            )


def test_global_directory_records_link_to_https_sources() -> None:
    “””
    Require every college, course, and job record to have an HTTPS source.

    HTTPS validation checks URL structure only. It does not verify
    source ownership, authenticity, availability, or factual accuracy.
    “””
    directory = require_object(
        load_json(GLOBAL_DIRECTORY),
        str(GLOBAL_DIRECTORY),
    )

    for group in (“colleges”, “courses”, “jobs”):
        records = require_list(
            directory.get(group),
            f”{GLOBAL_DIRECTORY}: {group}”,
        )

        for position, raw_record in enumerate(records):
            record = require_object(
                raw_record,
                f”{group}[{position}]”,
            )

            source = record.get(“source”)

            assert is_https_url(source), (
                f”{group}[{position}]: source must be a valid “
                f”absolute HTTPS URL. Received: {source!r}”
            )


# —————————————————————————
# Public-directory privacy checks
# —————————————————————————

def test_no_enquiry_data_in_publicly_served_folders() -> None:
    “””
    Prevent enquiry-related JSON, JSONL, and CSV files from appearing
    inside designated public repository directories.

    Missing optional directories are skipped. Existing directories
    are scanned recursively.
    “””
    violations: list[str] = []

    for folder in PUBLIC_DIRECTORIES:
        directory = repository_path(folder)

        if not directory.exists():
            continue

        assert directory.is_dir(), (
            f”Configured public path is not a directory: {folder}”
        )

        for path in directory.rglob(“*”):
            if not path.is_file():
                continue

            filename = path.name.lower()
            extension = path.suffix.lower()

            if extension not in SENSITIVE_DATA_EXTENSIONS:
                continue

            if any(
                marker in filename
                for marker in SENSITIVE_FILENAME_MARKERS
            ):
                violations.append(
                    path.relative_to(ROOT).as_posix()
                )

    assert not violations, (
        “Potential enquiry-related data files found in “
        “publicly served directories:\n”
        + “\n”.join(sorted(violations))
    )


# —————————————————————————
# Repository configuration integrity
# —————————————————————————

def test_repository_root_exists() -> None:
    “””Ensure the test suite resolves the expected repository root.”””
    assert ROOT.is_dir(), (
        f”Repository root does not exist: {ROOT}”
    )


def test_integrity_configuration_is_valid() -> None:
    “””
    Ensure the integrity policy itself has valid configuration.
    “””
    assert ALLOWED_VERIFICATION, (
        “At least one verification status must be configured.”
    )

    assert PUBLIC_DIRECTORIES, (
        “At least one public directory must be configured.”
    )

    assert SENSITIVE_DATA_EXTENSIONS, (
        “Sensitive data extensions must be configured.”
    )

    assert SENSITIVE_FILENAME_MARKERS, (
        “Sensitive filename markers must be configured.”
    )
