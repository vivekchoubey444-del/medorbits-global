# =============================================================================
# MEDORBITS GLOBAL
# Repository Data Integrity Tests
# File: tests/test_repository_integrity.py
# Version: 5.0.0
# Policy: MO-TEST-REPOSITORY-INTEGRITY-005
#
# PURPOSE
#   - Validate repository data files and document references.
#   - Validate canonical data registry and verification policies.
#   - Validate source registry URL publication policy.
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

DATA_MANIFEST = Path("data/manifest.json")
SOURCE_REGISTRY = Path("data/sources/source-registry.json")
VERIFICATION_REGISTRY = Path("data/sources/verification-status.json")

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

REQUIRED_DATA_MODULES = (
    "education",
    "admissions",
    "fees",
    "reference",
    "sources",
    "archive",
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
# Canonical data registry integrity
# =============================================================================

def test_data_manifest_current_registries_exist() -> None:
    """Ensure every canonical current registry in the data manifest exists."""
    manifest = require_object(
        load_json(DATA_MANIFEST),
        str(DATA_MANIFEST),
    )
    registry = require_object(
        manifest.get("registry"),
        f"{DATA_MANIFEST}: registry",
    )
    current_registries = require_object(
        registry.get("current_registries"),
        f"{DATA_MANIFEST}: registry.current_registries",
    )

    assert current_registries, "At least one current data registry is required."

    for module, relative_path in current_registries.items():
        assert isinstance(module, str) and module.strip(), (
            "Current registry module names must be non-empty strings."
        )
        assert isinstance(relative_path, str) and relative_path.strip(), (
            f"Current registry path for {module!r} must be a non-empty string."
        )
        target = repository_path(relative_path)
        assert target.is_file(), (
            f"Current registry for {module!r} does not exist: {relative_path}"
        )


def test_unverified_source_statuses_are_not_publishable() -> None:
    """Ensure only explicitly verified source status permits publication."""
    registry = require_object(
        load_json(VERIFICATION_REGISTRY),
        str(VERIFICATION_REGISTRY),
    )
    statuses = require_list(
        registry.get("verification_statuses"),
        f"{VERIFICATION_REGISTRY}: verification_statuses",
    )
    assert statuses, "At least one verification status must be configured."

    status_ids: set[str] = set()
    for position, raw_status in enumerate(statuses):
        status = require_object(
            raw_status,
            f"verification_statuses[{position}]",
        )
        status_id = status.get("id")
        publication_allowed = status.get("publication_allowed")

        assert isinstance(status_id, str) and status_id.strip(), (
            f"verification_statuses[{position}]: id must be a non-empty string."
        )
        assert status_id not in status_ids, (
            f"Duplicate verification status id: {status_id}"
        )
        status_ids.add(status_id)
        assert type(publication_allowed) is bool, (
            f"verification_statuses[{position}]: publication_allowed must be boolean."
        )
        if status_id != "verified":
            assert publication_allowed is False, (
                f"Unverified status {status_id!r} must not permit publication."
            )

    assert "verified" in status_ids, (
        "The verification registry must define the verified status."
    )


def test_data_manifest_contains_required_modules() -> None:
    """Ensure required data modules and their declared roots exist."""
    manifest = require_object(
        load_json(DATA_MANIFEST),
        str(DATA_MANIFEST),
    )
    modules = require_list(
        manifest.get("modules"),
        f"{DATA_MANIFEST}: modules",
    )
    by_id: dict[str, dict] = {}

    for position, raw_module in enumerate(modules):
        module = require_object(raw_module, f"modules[{position}]")
        module_id = module.get("id")
        assert isinstance(module_id, str) and module_id.strip(), (
            f"modules[{position}]: id must be a non-empty string."
        )
        assert module_id not in by_id, f"Duplicate data module id: {module_id}"
        by_id[module_id] = module

    missing = set(REQUIRED_DATA_MODULES) - set(by_id)
    assert not missing, f"Required data modules are missing: {sorted(missing)}"

    for module_id in REQUIRED_DATA_MODULES:
        module = by_id[module_id]
        relative_root = module.get("root")
        assert isinstance(relative_root, str) and relative_root.strip(), (
            f"Module {module_id!r} must declare a root directory."
        )
        assert repository_path(relative_root).is_dir(), (
            f"Module root does not exist for {module_id!r}: {relative_root}"
        )
        current_registry = module.get("current_registry")
        if current_registry is not None:
            assert isinstance(current_registry, str) and current_registry.strip()
            assert repository_path(current_registry).is_file(), (
                f"Current registry does not exist for {module_id!r}: "
                f"{current_registry}"
            )


def test_source_registry_allows_empty_but_validates_publication_policy() -> None:
    """Validate source registry policy without inventing source records."""
    registry = require_object(
        load_json(SOURCE_REGISTRY),
        str(SOURCE_REGISTRY),
    )
    validation = require_object(
        registry.get("validation"),
        f"{SOURCE_REGISTRY}: validation",
    )
    assert validation.get("allow_empty_sources") is True, (
        "The source registry must explicitly declare whether empty sources are allowed."
    )
    assert validation.get("publish_on_validation_failure") is False, (
        "Source publication must be disabled when validation fails."
    )
    required_checks = require_list(
        validation.get("required_checks"),
        f"{SOURCE_REGISTRY}: validation.required_checks",
    )
    assert "SOURCE_URL_VALIDATION" in required_checks, (
        "Source URL validation must be part of the required validation checks."
    )

    sources = require_list(
        registry.get("sources"),
        f"{SOURCE_REGISTRY}: sources",
    )
    if not sources:
        return

    for position, raw_source in enumerate(sources):
        source = require_object(raw_source, f"sources[{position}]")
        url = source.get("url") or source.get("source_url") or source.get("official_url")
        if url is not None:
            assert is_https_url(url), (
                f"sources[{position}]: source URL must use HTTPS: {url!r}"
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

    assert REQUIRED_DATA_MODULES, (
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
