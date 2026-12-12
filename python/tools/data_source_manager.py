#!/usr/bin/env python3
“””
MedOrbits Central Data Source Manager
=====================================

File:
    python/tools/data_source_manager.py

Version:
    1.2.0

Purpose:
    Discover, load, validate, catalog, and expose JSON datasets.

Compatibility:
    Python 3.10+

Security:
    - Standard library only.
    - Read-only access to source datasets.
    - Rejects paths outside the repository root.
    - Prevents catalog exports from overwriting discovered datasets.
    - Rejects non-standard JSON constants.
    - Does not access networks, credentials, or external services.
“””

from __future__ import annotations

import argparse
import copy
import hashlib
import json
import os
import re
import sys
import tempfile
import threading

from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from types import MappingProxyType
from typing import Any, Iterable, Mapping


# =============================================================================
# APPLICATION CONSTANTS
# =============================================================================

APP_NAME = “MedOrbits Data Source Manager”
APP_VERSION = “1.2.0”

DEFAULT_DATA_DIRECTORIES = (
    “assets/data”,
    “assets”,
    “data”,
    “datasets”,
    “python/data”,
    “config/data”,
)

DEFAULT_IGNORED_DIRECTORIES = frozenset({
    “.git”,
    “.venv”,
    “venv”,
    “env”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “dist”,
    “build”,
    “coverage”,
})

DATASET_NAME_PATTERN = re.compile(
    r”^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,199}$”
)

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_OPERATIONAL_ERROR = 2


# =============================================================================
# PROJECT PATHS
# =============================================================================

SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent.parent


# =============================================================================
# EXCEPTIONS
# =============================================================================

class DataSourceError(RuntimeError):
    “””Base exception for data-source failures.”””


class DatasetNotFoundError(DataSourceError, KeyError):
    “””Requested dataset could not be found.”””


class DatasetLoadError(DataSourceError):
    “””Dataset could not be loaded.”””


class DuplicateDatasetError(DataSourceError):
    “””Dataset resolution is ambiguous.”””


class InvalidDatasetNameError(DataSourceError, ValueError):
    “””Dataset identifier is invalid.”””


# =============================================================================
# DATA MODELS
# =============================================================================

@dataclass(frozen=True, slots=True)
class DatasetRecord:
    “””Metadata describing a discovered JSON dataset.”””

    name: str
    relative_path: str
    absolute_path: str
    size_bytes: int
    modified_at: str
    sha256: str
    top_level_type: str | None
    top_level_keys: tuple[str, ...] = ()
    valid_json: bool = True
    error: str | None = None


@dataclass(frozen=True, slots=True)
class DatasetIssue:
    “””A discovery, validation, or loading issue.”””

    severity: str
    code: str
    path: str
    message: str


# =============================================================================
# JSON UTILITIES
# =============================================================================

def _reject_json_constant(value: str) -> None:
    “””Reject non-standard JSON constants.”””

    raise ValueError(
        f”Non-standard JSON constant is not permitted: {value}”
    )


def _decode_json(raw: bytes) -> Any:
    “””Decode strict UTF-8 JSON.”””

    text = raw.decode(“utf-8-sig”)

    return json.loads(
        text,
        parse_constant=_reject_json_constant,
    )


def _sha256(raw: bytes) -> str:
    “””Return a SHA-256 digest.”””

    return hashlib.sha256(raw).hexdigest()


# =============================================================================
# CENTRAL DATA SOURCE MANAGER
# =============================================================================

class DataSourceManager:
    “””Centralized, read-only JSON data access for MedOrbits.”””

    def __init__(
        self,
        root: str | Path,
        *,
        data_directories: Iterable[str | Path] | None = None,
        recursive: bool = True,
        ignore_directories: Iterable[str] | None = None,
        include_hidden: bool = False,
    ) -> None:

        try:
            self.root = Path(root).expanduser().resolve()
        except (OSError, RuntimeError) as exc:
            raise DataSourceError(
                “Unable to resolve repository root.”
            ) from exc

        if not self.root.is_dir():
            raise DataSourceError(
                “Repository root is not a directory.”
            )

        if data_directories is None:
            configured = list(DEFAULT_DATA_DIRECTORIES)

            configured.extend(
                item.strip()
                for item in os.environ.get(
                    “MEDORBITS_DATA_DIRS”,
                    “”,
                ).split(os.pathsep)
                if item.strip()
            )

            self.data_directories = tuple(
                dict.fromkeys(configured)
            )

        else:
            self.data_directories = tuple(
                data_directories
            )

        self.recursive = recursive

        self.ignore_directories = set(
            DEFAULT_IGNORED_DIRECTORIES
            if ignore_directories is None
            else ignore_directories
        )

        self.include_hidden = include_hidden

        self._lock = threading.RLock()

        self._records: dict[
            str,
            list[DatasetRecord],
        ] = {}

        self._cache: dict[
            str,
            tuple[str, Any],
        ] = {}

        self._aliases: dict[str, str] = {}

        self._issues: list[DatasetIssue] = []

        self.refresh()

    # =========================================================================
    # PATH VALIDATION
    # =========================================================================

    def _safe_path(self, path: Path) -> Path:
        “””Resolve a path and ensure it remains inside the repository.”””

        try:
            resolved = path.resolve()
            resolved.relative_to(self.root)

        except (ValueError, OSError, RuntimeError) as exc:
            raise DataSourceError(
                “Requested path is outside the repository root “
                “or cannot be resolved.”
            ) from exc

        return resolved

    @staticmethod
    def _validate_name(name: str) -> str:
        “””Validate and normalize a dataset identifier.”””

        if not isinstance(name, str):
            raise InvalidDatasetNameError(
                “Dataset name must be a string.”
            )

        normalized = name.strip().replace(“\\”, “/“)

        parts = normalized.split(“/“)

        if (
            not normalized
            or normalized.startswith(“/“)
            or any(part in {“”, “.”, “..”} for part in parts)
            or not all(
                DATASET_NAME_PATTERN.fullmatch(part)
                for part in parts
            )
        ):
            raise InvalidDatasetNameError(
                f”Invalid dataset name: {name!r}”
            )

        return normalized

    # =========================================================================
    # DATA DIRECTORY DISCOVERY
    # =========================================================================

    def _configured_roots(
        self,
        issues: list[DatasetIssue],
    ) -> list[Path]:
        “””Resolve configured data directories.”””

        roots: list[Path] = []

        for directory in self.data_directories:
            try:
                candidate = Path(directory).expanduser()

                if not candidate.is_absolute():
                    candidate = self.root / candidate

                candidate = self._safe_path(candidate)

            except (OSError, RuntimeError, DataSourceError):
                issues.append(DatasetIssue(
                    severity=“WARNING”,
                    code=“DATA_DIRECTORY_OUTSIDE_ROOT”,
                    path=str(directory),
                    message=(
                        “Configured directory is outside the “
                        “repository or cannot be resolved.”
                    ),
                ))
                continue

            if candidate.is_dir() and candidate not in roots:
                roots.append(candidate)

        return roots

    # =========================================================================
    # DATASET DISCOVERY
    # =========================================================================

    def refresh(self) -> None:
        “””
        Rediscover datasets and atomically replace the catalog.

        Overlapping configured directories are deduplicated by their
        resolved physical file paths.
        “””

        records: dict[
            str,
            list[DatasetRecord],
        ] = defaultdict(list)

        issues: list[DatasetIssue] = []

        roots = self._configured_roots(issues)

        discovered_paths: set[Path] = set()

        for directory in roots:
            candidates = (
                directory.rglob(“*.json”)
                if self.recursive
                else directory.glob(“*.json”)
            )

            try:
                sorted_candidates = sorted(candidates)

            except OSError:
                issues.append(DatasetIssue(
                    “ERROR”,
                    “DIRECTORY_SCAN_FAILED”,
                    self._relative_path(directory),
                    “Unable to scan configured data directory.”,
                ))
                continue

            for path in sorted_candidates:
                try:
                    if not path.is_file():
                        continue

                    relative_parts = (
                        path.relative_to(self.root).parts
                    )

                    if any(
                        part in self.ignore_directories
                        for part in relative_parts
                    ):
                        continue

                    if (
                        not self.include_hidden
                        and any(
                            part.startswith(“.”)
                            for part in relative_parts
                        )
                    ):
                        continue

                    safe_path = self._safe_path(path)

                    if safe_path in discovered_paths:
                        continue

                    discovered_paths.add(safe_path)

                    raw = safe_path.read_bytes()
                    stat = safe_path.stat()

                except (
                    OSError,
                    RuntimeError,
                    DataSourceError,
                ):
                    issues.append(DatasetIssue(
                        “ERROR”,
                        “DATASET_READ_FAILED”,
                        path.name,
                        “Dataset could not be read safely.”,
                    ))
                    continue

                relative_path = safe_path.relative_to(
                    self.root
                ).as_posix()

                name = safe_path.relative_to(
                    directory
                ).with_suffix(“”).as_posix()

                try:
                    payload = _decode_json(raw)

                    top_type = type(payload).__name__

                    keys = (
                        tuple(
                            sorted(
                                str(key)
                                for key in payload
                            )
                        )
                        if isinstance(payload, dict)
                        else ()
                    )

                    valid = True
                    error = None

                except (
                    UnicodeDecodeError,
                    json.JSONDecodeError,
                    ValueError,
                ):
                    top_type = None
                    keys = ()
                    valid = False
                    error = (
                        “Invalid JSON, non-standard JSON constant, “
                        “or UTF-8 encoding.”
                    )

                    issues.append(DatasetIssue(
                        severity=“ERROR”,
                        code=“INVALID_JSON”,
                        path=relative_path,
                        message=error,
                    ))

                record = DatasetRecord(
                    name=name,
                    relative_path=relative_path,
                    absolute_path=str(safe_path),
                    size_bytes=stat.st_size,
                    modified_at=datetime.fromtimestamp(
                        stat.st_mtime,
                        timezone.utc,
                    ).isoformat(),
                    sha256=_sha256(raw),
                    top_level_type=top_type,
                    top_level_keys=keys,
                    valid_json=valid,
                    error=error,
                )

                records[name].append(record)

        finalized = {
            name: sorted(
                entries,
                key=lambda entry: entry.relative_path,
            )
            for name, entries in records.items()
        }

        with self._lock:
            self._records = finalized
            self._issues = issues
            self._cache.clear()

    def _relative_path(self, path: Path) -> str:
        “””Return a repository-relative path.”””

        try:
            return path.relative_to(self.root).as_posix()
        except ValueError:
            return path.name

    # =========================================================================
    # ALIASES
    # =========================================================================

    def register_alias(
        self,
        alias: str,
        dataset_name: str,
    ) -> None:
        “””Register an explicit dataset alias.”””

        alias = self._validate_name(alias)
        dataset_name = self._validate_name(dataset_name)

        with self._lock:
            if (
                alias in self._records
                or alias in self._aliases
            ):
                raise DuplicateDatasetError(
                    f”Alias conflicts with an existing name: {alias}”
                )

            target = self._resolve_alias(dataset_name)

            if target not in self._records:
                raise DatasetNotFoundError(
                    f”Alias target does not exist: {dataset_name}”
                )

            self._aliases[alias] = target

    def _resolve_alias(self, name: str) -> str:
        “””Resolve an alias while detecting cycles.”””

        seen: set[str] = set()

        while name in self._aliases:
            if name in seen:
                raise DataSourceError(
                    “Alias cycle detected.”
                )

            seen.add(name)
            name = self._aliases[name]

        return name

    # =========================================================================
    # CATALOG QUERIES
    # =========================================================================

    def names(
        self,
        *,
        include_invalid: bool = True,
    ) -> tuple[str, ...]:
        “””Return sorted dataset identifiers.”””

        with self._lock:
            if include_invalid:
                return tuple(sorted(self._records))

            return tuple(sorted(
                name
                for name, entries in self._records.items()
                if any(
                    record.valid_json
                    for record in entries
                )
            ))

    def records(
        self,
        name: str | None = None,
    ) -> tuple[DatasetRecord, ...]:
        “””Return dataset metadata.”””

        with self._lock:
            if name is None:
                return tuple(
                    record
                    for dataset_name in sorted(self._records)
                    for record in self._records[dataset_name]
                )

            normalized = self._resolve_alias(
                self._validate_name(name)
            )

            entries = self._records.get(normalized)

            if not entries:
                raise DatasetNotFoundError(
                    f”Dataset not found: {normalized}”
                )

            return tuple(entries)

    # =========================================================================
    # DATASET RESOLUTION
    # =========================================================================

    def _select_record(
        self,
        name: str,
        source: str | Path | None = None,
    ) -> DatasetRecord:
        “””Select one unambiguous dataset record.”””

        normalized = self._validate_name(name)

        with self._lock:
            normalized = self._resolve_alias(normalized)

            entries = list(
                self._records.get(normalized, [])
            )

        if source is not None:
            source_path = Path(source).expanduser()

            if not source_path.is_absolute():
                source_path = self.root / source_path

            resolved_source = self._safe_path(source_path)

            matches = [
                record
                for record in entries
                if Path(record.absolute_path) == resolved_source
            ]

            if not matches:
                raise DatasetNotFoundError(
                    f”No matching dataset source for {normalized}.”
                )

            record = matches[0]

            if not record.valid_json:
                raise DatasetLoadError(
                    f”Invalid JSON: {record.relative_path}”
                )

            return record

        valid = [
            record
            for record in entries
            if record.valid_json
        ]

        if not valid:
            if entries:
                raise DatasetLoadError(
                    f”No valid JSON source exists for {normalized}.”
                )

            raise DatasetNotFoundError(
                f”Dataset not found: {normalized}”
            )

        if len(valid) != 1:
            locations = “, “.join(
                record.relative_path
                for record in valid
            )

            raise DuplicateDatasetError(
                f”Ambiguous dataset {normalized!r}: {locations}. “
                “Specify source= to select one.”
            )

        return valid[0]

    # =========================================================================
    # DATASET LOADING
    # =========================================================================

    def load(
        self,
        name: str,
        *,
        source: str | Path | None = None,
        use_cache: bool = True,
    ) -> Any:
        “””
        Load a JSON dataset.

        Returned data is deep-copied to prevent callers from modifying
        the internal cached object.

        A refresh is required if a source changes after discovery.
        “””

        record = self._select_record(
            name,
            source,
        )

        cache_key = record.relative_path

        with self._lock:
            cached = self._cache.get(cache_key)

            if (
                use_cache
                and cached is not None
                and cached[0] == record.sha256
            ):
                return copy.deepcopy(cached[1])

        try:
            raw = Path(record.absolute_path).read_bytes()

            digest = _sha256(raw)

            if digest != record.sha256:
                raise DatasetLoadError(
                    f”Dataset changed after discovery: “
                    f”{record.relative_path}. Call refresh() and retry.”
                )

            payload = _decode_json(raw)

        except DatasetLoadError:
            raise

        except (
            OSError,
            UnicodeDecodeError,
            json.JSONDecodeError,
            ValueError,
        ) as exc:
            raise DatasetLoadError(
                f”Unable to load {record.relative_path}.”
            ) from exc

        if use_cache:
            with self._lock:
                self._cache[cache_key] = (
                    digest,
                    copy.deepcopy(payload),
                )

        return copy.deepcopy(payload)

    def get(
        self,
        name: str,
        default: Any = None,
        *,
        source: str | Path | None = None,
    ) -> Any:
        “””Return a dataset or default when it is missing or ambiguous.”””

        try:
            return self.load(
                name,
                source=source,
            )

        except (
            DatasetNotFoundError,
            DuplicateDatasetError,
        ):
            return default

    def require(
        self,
        names: Iterable[str],
    ) -> Mapping[str, Any]:
        “””Load all required datasets or report failures.”””

        loaded: dict[str, Any] = {}
        failures: list[str] = []

        for name in names:
            try:
                loaded[name] = self.load(name)

            except DataSourceError as exc:
                failures.append(
                    f”{name}: {exc}”
                )

        if failures:
            raise DatasetLoadError(
                “Required datasets could not be loaded:\n- “
                + “\n- “.join(failures)
            )

        return MappingProxyType(loaded)

    def load_all(self) -> Mapping[str, Any]:
        “””Load all valid, unambiguous datasets.”””

        with self._lock:
            names = tuple(sorted(self._records))

        loaded: dict[str, Any] = {}

        for name in names:
            try:
                loaded[name] = self.load(name)

            except DataSourceError:
                continue

        return MappingProxyType(loaded)

    # =========================================================================
    # VALIDATION
    # =========================================================================

    def validate(
        self,
        *,
        required_datasets: Iterable[str] = (),
        expected_types: Mapping[str, type] | None = None,
    ) -> tuple[DatasetIssue, ...]:
        “””
        Validate JSON syntax, duplicate names, required names,
        and expected top-level types.
        “””

        with self._lock:
            issues = list(self._issues)

            snapshot = {
                name: tuple(entries)
                for name, entries in self._records.items()
            }

        for name, entries in snapshot.items():
            valid = [
                entry
                for entry in entries
                if entry.valid_json
            ]

            if len(valid) > 1:
                issues.append(DatasetIssue(
                    severity=“ERROR”,
                    code=“DUPLICATE_DATASET_NAME”,
                    path=name,
                    message=(
                        “Multiple valid JSON files resolve “
                        “to the same dataset name.”
                    ),
                ))

        for name in required_datasets:
            try:
                self._select_record(name)

            except DataSourceError as exc:
                issues.append(DatasetIssue(
                    severity=“ERROR”,
                    code=“REQUIRED_DATASET_UNAVAILABLE”,
                    path=name,
                    message=str(exc),
                ))

        for name, expected_type in (
            expected_types or {}
        ).items():

            if not isinstance(expected_type, type):
                issues.append(DatasetIssue(
                    severity=“ERROR”,
                    code=“INVALID_EXPECTED_TYPE”,
                    path=name,
                    message=“Expected type must be a Python type.”,
                ))
                continue

            try:
                payload = self.load(name)

            except DataSourceError as exc:
                issues.append(DatasetIssue(
                    severity=“ERROR”,
                    code=“EXPECTED_TYPE_UNAVAILABLE”,
                    path=name,
                    message=str(exc),
                ))
                continue

            if not isinstance(payload, expected_type):
                issues.append(DatasetIssue(
                    severity=“ERROR”,
                    code=“DATASET_TYPE_MISMATCH”,
                    path=name,
                    message=(
                        f”Expected {expected_type.__name__}; “
                        f”received {type(payload).__name__}.”
                    ),
                ))

        return tuple(issues)

    # =========================================================================
    # CATALOG EXPORT
    # =========================================================================

    def catalog(self) -> dict[str, Any]:
        “””Return a JSON-serializable catalog snapshot.”””

        with self._lock:
            records = [
                asdict(record)
                for name in sorted(self._records)
                for record in self._records[name]
            ]

            aliases = dict(self._aliases)

            issues = [
                asdict(issue)
                for issue in self._issues
            ]

            snapshot = dict(self._records)

        duplicates = {
            name: [
                record.relative_path
                for record in entries
                if record.valid_json
            ]
            for name, entries in snapshot.items()
            if sum(
                record.valid_json
                for record in entries
            ) > 1
        }

        return {
            “application”: APP_NAME,
            “version”: APP_VERSION,
            “schema_version”: “1.0.0”,
            “generated_at”: datetime.now(
                timezone.utc
            ).isoformat(),
            “repository_root”: str(self.root),
            “configured_data_directories”: list(
                self.data_directories
            ),
            “dataset_count”: len(records),
            “unique_dataset_names”: len(snapshot),
            “duplicate_dataset_names”: duplicates,
            “aliases”: aliases,
            “datasets”: records,
            “issues”: issues,
        }

    def export_catalog(
        self,
        output: str | Path,
    ) -> Path:
        “””
        Export catalog atomically.

        The output cannot overwrite a discovered source dataset.
        “””

        destination = Path(output).expanduser()

        if not destination.is_absolute():
            destination = self.root / destination

        destination = self._safe_path(destination)

        if destination.suffix.lower() != “.json”:
            raise DataSourceError(
                “Catalog output must have a .json extension.”
            )

        with self._lock:
            source_paths = {
                Path(record.absolute_path).resolve()
                for entries in self._records.values()
                for record in entries
            }

        if destination in source_paths:
            raise DataSourceError(
                “Catalog output cannot overwrite “
                “a discovered source dataset.”
            )

        destination.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        content = (
            json.dumps(
                self.catalog(),
                indent=2,
                ensure_ascii=False,
                allow_nan=False,
            )
            + “\n”
        )

        temporary_path: Path | None = None

        try:
            with tempfile.NamedTemporaryFile(
                mode=“w”,
                encoding=“utf-8”,
                newline=“\n”,
                dir=destination.parent,
                prefix=f”.{destination.name}.”,
                suffix=“.tmp”,
                delete=False,
            ) as temporary_file:

                temporary_path = Path(
                    temporary_file.name
                )

                temporary_file.write(content)
                temporary_file.flush()
                os.fsync(temporary_file.fileno())

            os.replace(
                temporary_path,
                destination,
            )

            temporary_path = None

        finally:
            if (
                temporary_path is not None
                and temporary_path.exists()
            ):
                temporary_path.unlink()

        return destination


# =============================================================================
# DEFAULT MANAGER
# =============================================================================

_default_manager: DataSourceManager | None = None
_default_lock = threading.Lock()


def get_manager(
    root: str | Path | None = None,
    *,
    refresh: bool = False,
) -> DataSourceManager:
    “””Return the default manager or a manager for an explicit root.”””

    global _default_manager

    if root is not None:
        manager = DataSourceManager(root)

        if refresh:
            manager.refresh()

        return manager

    with _default_lock:
        if _default_manager is None:
            _default_manager = DataSourceManager(
                PROJECT_ROOT
            )

        manager = _default_manager

    if refresh:
        manager.refresh()

    return manager


def load_dataset(
    name: str,
    default: Any = None,
) -> Any:
    “””Load a dataset from the default manager.”””

    return get_manager().get(
        name,
        default,
    )


# =============================================================================
# COMMAND-LINE INTERFACE
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
    “””Build the command-line argument parser.”””

    parser = argparse.ArgumentParser(
        prog=“medorbits-data”,
        description=(
            APP_NAME
            + “ - central JSON data source manager.”
        ),
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”{APP_NAME} {APP_VERSION}”,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=PROJECT_ROOT,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—list”,
        action=“store_true”,
        help=“List discovered datasets.”,
    )

    parser.add_argument(
        “—validate”,
        action=“store_true”,
        help=“Validate discovered JSON datasets.”,
    )

    parser.add_argument(
        “—catalog”,
        action=“store_true”,
        help=“Export the data catalog.”,
    )

    parser.add_argument(
        “—output”,
        type=Path,
        default=Path(“reports/data-catalog.json”),
        help=“Catalog output path.”,
    )

    parser.add_argument(
        “—include-hidden”,
        action=“store_true”,
        help=“Include hidden paths.”,
    )

    parser.add_argument(
        “—flat”,
        action=“store_true”,
        help=“Scan only the top level of each data directory.”,
    )

    return parser


def parse_args(
    argv: list[str] | None = None,
) -> argparse.Namespace:
    “””Parse command-line arguments.”””

    return build_parser().parse_args(argv)


# =============================================================================
# COMMAND EXECUTION
# =============================================================================

def main(
    argv: list[str] | None = None,
) -> int:
    “””Execute the data-source manager CLI.”””

    try:
        args = parse_args(argv)

        manager = DataSourceManager(
            args.root,
            recursive=not args.flat,
            include_hidden=args.include_hidden,
        )

        if args.list:
            for name in manager.names():
                print(name)

                for record in manager.records(name):
                    status = (
                        “valid”
                        if record.valid_json
                        else “INVALID”
                    )

                    print(
                        f”  [{status}] “
                        f”{record.relative_path}”
                    )

        if args.validate:
            issues = manager.validate()

            if not issues:
                print(
                    “All discovered JSON datasets “
                    “passed validation.”
                )

            else:
                for issue in issues:
                    print(
                        f”[{issue.severity}] “
                        f”{issue.code}: “
                        f”{issue.path}: “
                        f”{issue.message}”
                    )

                if any(
                    issue.severity == “ERROR”
                    for issue in issues
                ):
                    return EXIT_FAILURE

        if args.catalog or not (
            args.list or args.validate
        ):
            output = manager.export_catalog(
                args.output
            )

            print(
                f”Data catalog written to: {output}”
            )

        return EXIT_SUCCESS

    except KeyboardInterrupt:
        print(
            “Operation interrupted.”,
            file=sys.stderr,
        )

        return 130

    except (
        OSError,
        DataSourceError,
        ValueError,
    ) as exc:
        print(
            f”Data source manager failed: {exc}”,
            file=sys.stderr,
        )

        return EXIT_OPERATIONAL_ERROR

    except Exception as exc:
        print(
            “Unexpected data source manager failure: “
            f”{type(exc).__name__}”,
            file=sys.stderr,
        )

        return EXIT_OPERATIONAL_ERROR


# =============================================================================
# MAIN
# =============================================================================

if __name__ == “__main__”:
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS CENTRAL DATA SOURCE MANAGER
# =============================================================================
