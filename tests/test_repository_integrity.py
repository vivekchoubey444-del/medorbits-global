# =============================================================================
# MEDORBITS GLOBAL
# Repository Data Integrity Tests
# File: tests/test_repository_integrity.py
# Version: 5.0.0
# Policy: MO-TEST-REPOSITORY-INTEGRITY-005
#
# PURPOSE
#   - Validate repository data files and document references.
#   - Validate document verification statuses.
#   - Validate HTTPS sources in the global directory.
#   - Detect enquiry-related data in publicly served directories.
#   - Reject symlink-based path escapes.
#   - Detect malformed JSON and duplicate JSON object keys.
#
# EXECUTION
#   python -m pytest tests/test_repository_integrity.py -v
#
# REQUIREMENTS
#   - Python >= 3.12
#   - pytest
#
# SECURITY NOTES
#   - URL validation is structural; it does not contact remote servers.
#   - Public-directory scanning does not follow directory symlinks.
#   - Document paths must resolve to regular files inside the repository.
#   - These tests do not establish that a source is authoritative or accurate.
# =============================================================================

from __future__ import annotations

import json
import os
import re
import stat
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit

import pytest


# =============================================================================
# Configuration
# =============================================================================

ROOT = Path(__file__).resolve().parents[1]

DOCUMENT_INDEX = Path("data/document-index.json")
GLOBAL_DIRECTORY = Path("data/global-directory.json")

ALLOWED_VERIFICATION = frozenset(
    {
        "verified",
        "content_reviewed",
        "not_verified",
    }
)

PUBLIC_DIRECTORIES = (
    "data",
    "public",
    "assets",
    "pages",
)

SENSITIVE_DATA_EXTENSIONS = frozenset(
    {
        ".json",
        ".jsonl",
        ".csv",
    }
)

SENSITIVE_FILENAME_MARKERS = (
    "enquir",
)

REQUIRED_DIRECTORY_GROUPS = (
    "colleges",
    "courses",
    "jobs",
)

MAX_JSON_FILE_SIZE = 25 * 1024 * 1024

INVALID_PERCENT_ESCAPE = re.compile(r"%(?![0-9a-fA-F]{2})")

CONTROL_CHARACTERS = re.compile(r"[\x00-\x1f\x7f]")


# =============================================================================
# Shared helpers
# =============================================================================

def is_inside_repository(path: Path) -> bool:
    """Return whether a resolved path is inside the repository root."""
    try:
        path.relative_to(ROOT)
    except ValueError:
        return False

    return True


def reject_symlink_components(path: Path) -> None:
    """
    Reject symlinks in every existing path component.

    This prevents a repository-relative path from silently traversing
    a symlink to a location outside the repository.
    """
    absolute_path = Path(os.path.abspath(path))
    repository_root = Path(os.path.abspath(ROOT))

    try:
        relative = absolute_path.relative_to(repository_root)
    except ValueError as exc:
        raise AssertionError(
            f"Path escapes repository root: {path}"
        ) from exc

    current = repository_root

    if current.is_symlink():
        raise AssertionError(
            f"Repository root must not be a symlink: {current}"
        )

    for component in relative.parts:
        current = current / component

        try:
            metadata = current.lstat()
        except FileNotFoundError:
            break

        if stat.S_ISLNK(metadata.st_mode):
            raise AssertionError(
                f"Symlink is not permitted in repository paths: {current}"
            )


def repository_path(relative_path: str | Path) -> Path:
    """
    Resolve a repository-relative path without permitting traversal
    or symlink-based escapes.
    """
    supplied = Path(relative_path)

    assert not supplied.is_absolute(), (
        f"Expected a repository-relative path: {relative_path}"
    )

    candidate = ROOT / supplied

    reject_symlink_components(candidate)

    resolved = candidate.resolve(strict=False)

    assert is_inside_repository(resolved), (
        f"Path escapes repository root: {relative_path}"
    )

    return resolved


def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    """Build a JSON object while rejecting duplicate keys."""
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f"Duplicate JSON object key: {key!r}"
            )

        result[key] = value

    return result


def load_json(relative_path: str | Path) -> object:
    """
    Load a UTF-8 JSON file from inside the repository.

    Rejects:
      - Missing files.
      - Symlinks in the file path.
      - Non-regular files.
      - Files exceeding the configured size limit.
      - Invalid UTF-8.
      - Invalid JSON.
      - Duplicate JSON object keys.
    """
    path = repository_path(relative_path)

    assert path.exists(), (
        f"Required JSON file does not exist: {relative_path}"
    )

    assert path.is_file(), (
        f"Required JSON path is not a regular file: {relative_path}"
    )

    file_size = path.stat().st_size

    assert file_size <= MAX_JSON_FILE_SIZE, (
        f"JSON file exceeds the {MAX_JSON_FILE_SIZE}-byte limit: "
        f"{relative_path} ({file_size} bytes)"
    )

    try:
        content = path.read_text(encoding="utf-8")

    except UnicodeDecodeError as exc:
        pytest.fail(
            f"Invalid UTF-8 encoding in {relative_path}: {exc}",
            pytrace=False,
        )

    try:
        return json.loads(
            content,
            object_pairs_hook=reject_duplicate_json_keys,
        )

    except json.JSONDecodeError as exc:
        pytest.fail(
            f"Invalid JSON in {relative_path}: "
            f"line {exc.lineno}, column {exc.colno}: {exc.msg}",
            pytrace=False,
        )

    except ValueError as exc:
        pytest.fail(
            f"Invalid JSON structure in {relative_path}: {exc}",
            pytrace=False,
        )


def require_object(value: object, description: str) -> dict:
    """Require a JSON object and return it."""
    assert isinstance(value, dict), (
        f"{description} must be a JSON object."
    )

    return value


def require_list(value: object, description: str) -> list:
    """Require a JSON array and return it."""
    assert isinstance(value, list), (
        f"{description} must be a JSON array."
    )

    return value


def is_https_url(value: object) -> bool:
    """
    Validate an absolute HTTPS URL with a valid hostname.

    This function does not make a network request and does not verify
    source ownership, authenticity, availability, or trustworthiness.
    """
    if not isinstance(value, str):
        return False

    value = value.strip()

    if not value:
        return False

    if CONTROL_CHARACTERS.search(value):
        return False

    if any(character.isspace() for character in value):
        return False

    if "\\" in value:
        return False

    try:
        parsed = urlsplit(value)

        hostname = parsed.hostname

        # Accessing .port validates the port representation and range.
        port = parsed.port

    except ValueError:
        return False

    if parsed.scheme.lower() != "https":
        return False

    if not parsed.netloc or not hostname:
        return False

    if parsed.username is not None or parsed.password is not None:
        return False

    if port is not None and not 1 <= port <= 65535:
        return False

    if hostname.startswith(".") or hostname.endswith("."):
        return False

    return True


def document_target(document_url: object) -> Path:
    """
    Resolve a document URL to a repository file.

    Accepted format:
        /relative/path/to/document.pdf

    Rejected formats include:
        //external.example/document.pdf
        /../../outside/file.pdf
        /%2e%2e/outside/file.pdf
        /folder\\file.pdf
        /file.pdf?download=1
        /file.pdf#section
    """
    assert isinstance(document_url, str), (
        f"Document URL must be a string: {document_url!r}"
    )

    assert document_url, (
        "Document URL must not be empty."
    )

    assert document_url.startswith("/"), (
        f"Document URL must begin with '/': {document_url!r}"
    )

    assert not document_url.startswith("//"), (
        f"Protocol-relative document URL is not permitted: "
        f"{document_url!r}"
    )

    assert not CONTROL_CHARACTERS.search(document_url), (
        f"Control characters are not permitted in document URLs: "
        f"{document_url!r}"
    )

    assert "\\" not in document_url, (
        f"Backslashes are not permitted in document URLs: "
        f"{document_url!r}"
    )

    assert "?" not in document_url and "#" not in document_url, (
        f"Document URL must not contain a query string or fragment: "
        f"{document_url!r}"
    )

    assert INVALID_PERCENT_ESCAPE.search(document_url) is None, (
        f"Malformed percent escape in document URL: {document_url!r}"
    )

    decoded_path = unquote(document_url, encoding="utf-8", errors="strict")

    assert decoded_path.startswith("/"), (
        f"Decoded document URL must begin with '/': {document_url!r}"
    )

    assert "\\" not in decoded_path, (
        f"Encoded backslashes are not permitted: {document_url!r}"
    )

    assert not CONTROL_CHARACTERS.search(decoded_path), (
        f"Encoded control characters are not permitted: "
        f"{document_url!r}"
    )

    relative_path = decoded_path.lstrip("/")

    assert relative_path, (
        "Document URL must identify a repository file."
    )

    segments = relative_path.split("/")

    assert all(segments), (
        f"Empty path segments are not permitted: {document_url!r}"
    )

    assert all(segment not in {".", ".."} for segment in segments), (
        f"Path traversal is not permitted: {document_url!r}"
    )

    assert ":" not in segments[0], (
        f"Drive-qualified paths are not permitted: {document_url!r}"
    )

    target = repository_path(Path(*segments))

    return target


def load_document_index() -> tuple[dict, list]:
    """Load and validate the document-index structure."""
    index = require_object(
        load_json(DOCUMENT_INDEX),
        str(DOCUMENT_INDEX),
    )

    documents = require_list(
        index.get("documents"),
        f"{DOCUMENT_INDEX}: documents",
    )

    return index, documents


def load_global_directory() -> dict:
    """Load and validate the global-directory structure."""
    return require_object(
        load_json(GLOBAL_DIRECTORY),
        str(GLOBAL_DIRECTORY),
    )


# =============================================================================
# Document index integrity
# =============================================================================

def test_document_index_matches_files_on_disk() -> None:
    """Ensure every indexed document resolves to an existing file."""
    index, documents = load_document_index()

    total = index.get("total")

    assert type(total) is int, (
        f"{DOCUMENT_INDEX}: total must be an integer."
    )

    assert total == len(documents), (
        f"{DOCUMENT_INDEX}: total={total}, "
        f"but documents contains {len(documents)} entries."
    )

    assert documents, (
        f"{DOCUMENT_INDEX}: document index must not be empty."
    )

    seen_urls: set[str] = set()
    seen_targets: set[Path] = set()

    for position, raw_document in enumerate(documents):
        document = require_object(
            raw_document,
            f"documents[{position}]",
        )

        document_url = document.get("url")

        assert isinstance(document_url, str), (
            f"documents[{position}]: missing or invalid URL."
        )

        assert document_url not in seen_urls, (
            f"Duplicate document URL: {document_url}"
        )

        seen_urls.add(document_url)

        target = document_target(document_url)

        assert target.is_file(), (
            f"Document does not exist on disk: {document_url}"
        )

        assert target not in seen_targets, (
            f"Multiple document URLs resolve to the same file: "
            f"{document_url}"
        )

        seen_targets.add(target)


def test_documents_are_never_overstated_as_verified() -> None:
    """Restrict document verification labels to approved values."""
    _, documents = load_document_index()

    for position, raw_document in enumerate(documents):
        document = require_object(
            raw_document,
            f"documents[{position}]",
        )

        status = document.get("verificationStatus")

        assert isinstance(status, str), (
            f"documents[{position}]: verificationStatus "
            "must be a string."
        )

        assert status in ALLOWED_VERIFICATION, (
            f"documents[{position}]: unsupported verification status "
            f"{status!r}. Allowed values: "
            f"{sorted(ALLOWED_VERIFICATION)}"
        )


# =============================================================================
# Global directory integrity
# =============================================================================

def test_global_directory_contains_required_groups() -> None:
    """Ensure required global directory groups exist and contain records."""
    directory = load_global_directory()

    for group in REQUIRED_DIRECTORY_GROUPS:
        records = require_list(
            directory.get(group),
            f"{GLOBAL_DIRECTORY}: {group}",
        )

        assert records, (
            f"{GLOBAL_DIRECTORY}: '{group}' must not be empty."
        )

        for position, record in enumerate(records):
            require_object(
                record,
                f"{group}[{position}]",
            )


def test_global_directory_records_link_to_https_sources() -> None:
    """
    Require every college, course, and job record to have an HTTPS source.

    HTTPS validation is structural only. It does not verify source
    ownership, authenticity, availability, or factual accuracy.
    """
    directory = load_global_directory()

    for group in REQUIRED_DIRECTORY_GROUPS:
        records = require_list(
            directory.get(group),
            f"{GLOBAL_DIRECTORY}: {group}",
        )

        for position, raw_record in enumerate(records):
            record = require_object(
                raw_record,
                f"{group}[{position}]",
            )

            source = record.get("source")

            assert is_https_url(source), (
                f"{group}[{position}]: source must be a valid "
                f"absolute HTTPS URL. Received: {source!r}"
            )


# =============================================================================
# Public-directory privacy checks
# =============================================================================

def test_no_enquiry_data_in_publicly_served_folders() -> None:
    """
    Prevent enquiry-related JSON, JSONL, and CSV files from appearing
    inside designated public repository directories.

    Missing optional directories are skipped.

    Symlinks are not followed. Any symlink encountered in a configured
    public directory is reported as a violation because its destination
    may expose files outside the scanned directory.
    """
    violations: list[str] = []

    for folder in PUBLIC_DIRECTORIES:
        directory = repository_path(folder)

        if not directory.exists():
            continue

        assert directory.is_dir(), (
            f"Configured public path is not a directory: {folder}"
        )

        for current_root, directory_names, filenames in os.walk(
            directory,
            topdown=True,
            followlinks=False,
        ):
            current_path = Path(current_root)

            safe_directories: list[str] = []

            for directory_name in directory_names:
                child = current_path / directory_name

                if child.is_symlink():
                    violations.append(
                        f"{child.relative_to(ROOT).as_posix()} "
                        "(directory symlink)"
                    )
                    continue

                safe_directories.append(directory_name)

            directory_names[:] = safe_directories

            for filename in filenames:
                path = current_path / filename

                if path.is_symlink():
                    violations.append(
                        f"{path.relative_to(ROOT).as_posix()} "
                        "(file symlink)"
                    )
                    continue

                if not path.is_file():
                    continue

                extension = path.suffix.lower()

                if extension not in SENSITIVE_DATA_EXTENSIONS:
                    continue

                normalized_filename = path.name.casefold()

                if any(
                    marker.casefold() in normalized_filename
                    for marker in SENSITIVE_FILENAME_MARKERS
                ):
                    violations.append(
                        path.relative_to(ROOT).as_posix()
                    )

    assert not violations, (
        "Potential enquiry-related data or symlinks found in "
        "publicly served directories:\n"
        + "\n".join(sorted(violations))
    )


# =============================================================================
# Repository configuration integrity
# =============================================================================

def test_repository_root_exists() -> None:
    """Ensure the test suite resolves the expected repository root."""
    assert ROOT.is_dir(), (
        f"Repository root does not exist: {ROOT}"
    )

    assert not ROOT.is_symlink(), (
        f"Repository root must not be a symlink: {ROOT}"
    )


def test_integrity_configuration_is_valid() -> None:
    """Ensure the integrity policy itself has valid configuration."""
    assert ALLOWED_VERIFICATION, (
        "At least one verification status must be configured."
    )

    assert all(
        isinstance(status, str) and status.strip()
        for status in ALLOWED_VERIFICATION
    ), (
        "Verification statuses must be non-empty strings."
    )

    assert PUBLIC_DIRECTORIES, (
        "At least one public directory must be configured."
    )

    assert all(
        isinstance(folder, str) and folder.strip()
        for folder in PUBLIC_DIRECTORIES
    ), (
        "Public directory entries must be non-empty strings."
    )

    assert SENSITIVE_DATA_EXTENSIONS, (
        "Sensitive data extensions must be configured."
    )

    assert all(
        extension.startswith(".") and extension == extension.lower()
        for extension in SENSITIVE_DATA_EXTENSIONS
    ), (
        "Sensitive extensions must be lowercase and start with '.'."
    )

    assert SENSITIVE_FILENAME_MARKERS, (
        "Sensitive filename markers must be configured."
    )

    assert REQUIRED_DIRECTORY_GROUPS, (
        "At least one required global directory group must be configured."
    )

    assert MAX_JSON_FILE_SIZE > 0, (
        "MAX_JSON_FILE_SIZE must be greater than zero."
    )


# =============================================================================
# HTTPS validator unit tests
# =============================================================================

@pytest.mark.parametrize(
    "value",
    [
        "https://example.com",
        "https://example.com/source",
        "HTTPS://example.com/source",
        "https://example.com:443/source",
        "https://example.com/source?ref=directory",
    ],
)
def test_https_validator_accepts_valid_urls(value: str) -> None:
    """Accept structurally valid absolute HTTPS URLs."""
    assert is_https_url(value)


@pytest.mark.parametrize(
    "value",
    [
        "",
        None,
        123,
        "http://example.com",
        "ftp://example.com",
        "javascript:alert(1)",
        "//example.com/source",
        "https:///missing-host",
        "https://",
        "https://user:password@example.com",
        "https://example.com:99999",
        "https://example.com/invalid path",
        "https://example.com\\@attacker.example",
        "https://example.com/\nmalformed",
    ],
)
def test_https_validator_rejects_invalid_urls(value: object) -> None:
    """Reject malformed, unsafe, or non-HTTPS URL values."""
    assert not is_https_url(value)


# =============================================================================
# Document URL validator unit tests
# =============================================================================

@pytest.mark.parametrize(
    "value",
    [
        "https://example.com/document.pdf",
        "//example.com/document.pdf",
        "/../outside/document.pdf",
        "/%2e%2e/outside/document.pdf",
        "/folder/%2E%2E/document.pdf",
        "/folder\\document.pdf",
        "/folder%5cdocument.pdf",
        "/document.pdf?download=1",
        "/document.pdf#page=2",
        "/folder//document.pdf",
        "/%00document.pdf",
        "/C:/outside/document.pdf",
    ],
)
def test_document_url_rejects_unsafe_values(value: str) -> None:
    """Reject unsafe document URL formats."""
    with pytest.raises(AssertionError):
        document_target(value)
