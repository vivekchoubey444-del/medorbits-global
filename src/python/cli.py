“””
MedOrbits Global
File: src/python/cli.py
Version: 3.2.2

Purpose:
    - Provide a centralized Python CLI.
    - Run data import previews.
    - Validate JSON and CSV datasets.
    - Inspect import file metadata.
    - Generate structured reports.
    - Support future maintenance commands.

Usage:
    python -m medorbits.cli —help

    python -m medorbits.cli data-import colleges.csv
    python -m medorbits.cli data-validate colleges.csv
    python -m medorbits.cli file-info colleges.csv

Dependencies:
    Python standard library and MedOrbits modules.
“””

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import sys

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


__version__ = “3.2.2”

LOGGER = logging.getLogger(“medorbits.cli”)


# ============================================================================
# PATHS AND CONFIGURATION
# ============================================================================

PACKAGE_DIR = Path(__file__).resolve().parent

PROJECT_ROOT = PACKAGE_DIR.parents[2]

DEFAULT_IMPORT_DIRECTORY = PROJECT_ROOT / “data” / “staging”

DEFAULT_REPORT_DIRECTORY = (
    PROJECT_ROOT / “data” / “reports”
)

EXIT_SUCCESS = 0
EXIT_ERROR = 1
EXIT_INVALID_ARGUMENT = 2
EXIT_VALIDATION_FAILED = 3


# ============================================================================
# OUTPUT UTILITIES
# ============================================================================

def utc_now() -> str:
    “””Return an ISO-8601 UTC timestamp.”””

    return datetime.now(timezone.utc).isoformat()


def emit_json(
    payload: Any,
    *,
    pretty: bool = True,
) -> None:
    “””Print structured JSON output.”””

    print(
        json.dumps(
            payload,
            ensure_ascii=False,
            indent=2 if pretty else None,
            default=str,
        )
    )


def emit_message(
    message: str,
    *,
    error: bool = False,
) -> None:
    “””Print a human-readable message.”””

    stream = sys.stderr if error else sys.stdout

    print(message, file=stream)


def configure_logging(
    level: str = “WARNING”,
) -> None:
    “””Configure application logging.”””

    normalized = level.upper()

    if normalized not in {
        “DEBUG”,
        “INFO”,
        “WARNING”,
        “ERROR”,
        “CRITICAL”,
    }:
        raise ValueError(“Invalid logging level.”)

    logging.basicConfig(
        level=getattr(logging, normalized),
        format=(
            “%(asctime)s “
            “%(levelname)s “
            “%(name)s: %(message)s”
        ),
    )


# ============================================================================
# FILE UTILITIES
# ============================================================================

def resolve_file(
    source: str | Path,
    allowed_directory: str | Path,
) -> Path:
    “””
    Resolve a file while restricting access to a directory.

    Symbolic links resolving outside the permitted directory
    are rejected.
    “””

    try:
        base = Path(allowed_directory).resolve(strict=True)

        candidate = Path(source)

        if not candidate.is_absolute():
            candidate = base / candidate

        resolved = candidate.resolve(strict=True)

        resolved.relative_to(base)

    except (OSError, RuntimeError, ValueError) as exc:
        raise ValueError(
            “File is missing or outside the permitted directory.”
        ) from exc

    if not base.is_dir() or not resolved.is_file():
        raise ValueError(“Invalid file or import directory.”)

    return resolved


def calculate_sha256(path: Path) -> str:
    “””Calculate SHA-256 for a file.”””

    digest = hashlib.sha256()

    with path.open(“rb”) as file:
        for chunk in iter(
            lambda: file.read(1024 * 1024),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


def get_file_info(
    source: str | Path,
    allowed_directory: str | Path,
) -> dict[str, Any]:
    “””Return safe metadata about an import file.”””

    path = resolve_file(
        source,
        allowed_directory,
    )

    stat = path.stat()

    return {
        “name”: path.name,
        “extension”: path.suffix.lower(),
        “size_bytes”: stat.st_size,
        “size_kb”: round(stat.st_size / 1024, 2),
        “modified_at”: datetime.fromtimestamp(
            stat.st_mtime,
            timezone.utc,
        ).isoformat(),
        “sha256”: calculate_sha256(path),
    }


# ============================================================================
# IMPORT MODULE LOADER
# ============================================================================

def load_import_module():
    “””
    Import the MedOrbits data import module.

    Supports package execution and direct module execution.
    “””

    try:
        from .data_import import (
            DataImporter,
            ImportConfig,
            ImportFileError,
            ImportValidationError,
        )

    except ImportError:
        try:
            from medorbits.data_import import (
                DataImporter,
                ImportConfig,
                ImportFileError,
                ImportValidationError,
            )

        except ImportError as exc:
            raise RuntimeError(
                “Unable to load medorbits.data_import.”
            ) from exc

    return (
        DataImporter,
        ImportConfig,
        ImportFileError,
        ImportValidationError,
    )


# ============================================================================
# COMMAND HANDLERS
# ============================================================================

def command_data_import(args: argparse.Namespace) -> int:
    “””Run a structured data import preview.”””

    (
        DataImporter,
        ImportConfig,
        _,
        _,
    ) = load_import_module()

    config = ImportConfig(
        batch_size=args.batch_size,
        max_records=args.max_records,
        max_file_size_bytes=args.max_file_size,
    )

    importer = DataImporter(
        allowed_directory=args.import_dir,
        config=config,
    )

    report = importer.import_file(
        args.source,
        dry_run=True,
        stop_on_error=args.stop_on_error,
        remove_duplicates=not args.keep_duplicates,
    )

    payload = report.to_dict()

    if args.json:
        emit_json(payload)
    else:
        emit_message(“MedOrbits Data Import”)
        emit_message(“-———————“)
        emit_message(f”Source: {report.source}”)
        emit_message(f”Format: {report.format}”)
        emit_message(f”Total: {report.total_records}”)
        emit_message(f”Valid: {report.valid_records}”)
        emit_message(f”Invalid: {report.invalid_records}”)
        emit_message(f”Duplicates: {report.duplicate_records}”)
        emit_message(f”Dry run: {report.dry_run}”)
        emit_message(f”Success: {report.success}”)

    if args.report:
        from .data_import import export_import_report

        export_import_report(
            report,
            args.report,
        )

    return (
        EXIT_SUCCESS
        if report.success
        else EXIT_VALIDATION_FAILED
    )


def command_data_validate(args: argparse.Namespace) -> int:
    “””Validate a dataset without persistence.”””

    (
        DataImporter,
        ImportConfig,
        _,
        _,
    ) = load_import_module()

    importer = DataImporter(
        allowed_directory=args.import_dir,
        config=ImportConfig(
            max_records=args.max_records,
            max_file_size_bytes=args.max_file_size,
        ),
    )

    report = importer.import_file(
        args.source,
        dry_run=True,
        stop_on_error=False,
        remove_duplicates=False,
    )

    if args.json:
        emit_json(report.to_dict())
    else:
        emit_message(
            “Validation passed.”
            if report.success
            else “Validation failed.”,
            error=not report.success,
        )

        emit_message(
            f”Valid records: {report.valid_records}”
        )

        emit_message(
            f”Invalid records: {report.invalid_records}”
        )

        for error in report.errors[:20]:
            emit_message(
                f”Record {error.record_number}: {error.message}”,
                error=True,
            )

    return (
        EXIT_SUCCESS
        if report.success
        else EXIT_VALIDATION_FAILED
    )


def command_file_info(args: argparse.Namespace) -> int:
    “””Display import file metadata.”””

    info = get_file_info(
        args.source,
        args.import_dir,
    )

    if args.json:
        emit_json(info)
    else:
        for key, value in info.items():
            emit_message(f”{key}: {value}”)

    return EXIT_SUCCESS


def command_version(args: argparse.Namespace) -> int:
    “””Display CLI version information.”””

    payload = {
        “application”: “MedOrbits Global”,
        “version”: __version__,
        “python”: sys.version.split()[0],
        “platform”: sys.platform,
    }

    if args.json:
        emit_json(payload)
    else:
        emit_message(
            f”MedOrbits CLI {__version__}”
        )

        emit_message(
            f”Python {payload[‘python’]}”
        )

    return EXIT_SUCCESS


def command_health(args: argparse.Namespace) -> int:
    “””Check local Python runtime readiness.”””

    checks = {
        “python_version”: sys.version_info >= (3, 10),
        “project_root_exists”: PROJECT_ROOT.is_dir(),
        “package_directory_exists”: PACKAGE_DIR.is_dir(),
        “import_directory_exists”: DEFAULT_IMPORT_DIRECTORY.is_dir(),
    }

    payload = {
        “status”: (
            “healthy”
            if all(checks.values())
            else “degraded”
        ),
        “timestamp”: utc_now(),
        “checks”: checks,
    }

    if args.json:
        emit_json(payload)
    else:
        emit_message(
            f”Status: {payload[‘status’]}”
        )

        for name, passed in checks.items():
            emit_message(
                f”{name}: {‘OK’ if passed else ‘NOT READY’}”
            )

    return (
        EXIT_SUCCESS
        if all(checks.values())
        else EXIT_ERROR
    )


# ============================================================================
# ARGUMENT PARSER
# ============================================================================

def add_common_arguments(
    parser: argparse.ArgumentParser,
) -> None:
    “””Add common command arguments.”””

    parser.add_argument(
        “—import-dir”,
        type=Path,
        default=DEFAULT_IMPORT_DIRECTORY,
        help=“Permitted import directory.”,
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Output machine-readable JSON.”,
    )


def build_parser() -> argparse.ArgumentParser:
    “””Build the MedOrbits CLI parser.”””

    parser = argparse.ArgumentParser(
        prog=“medorbits”,
        description=(
            “MedOrbits Global Python utilities.”
        ),
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {__version__}”,
    )

    parser.add_argument(
        “—log-level”,
        default=“WARNING”,
        choices=[
            “DEBUG”,
            “INFO”,
            “WARNING”,
            “ERROR”,
            “CRITICAL”,
        ],
        help=“Logging verbosity.”,
    )

    subparsers = parser.add_subparsers(
        dest=“command”,
        required=True,
    )

    # ————————————————————————
    # data-import
    # ————————————————————————

    import_parser = subparsers.add_parser(
        “data-import”,
        help=“Preview a structured data import.”,
    )

    add_common_arguments(import_parser)

    import_parser.add_argument(
        “source”,
        help=“CSV or JSON file.”,
    )

    import_parser.add_argument(
        “—batch-size”,
        type=int,
        default=500,
    )

    import_parser.add_argument(
        “—max-records”,
        type=int,
        default=100_000,
    )

    import_parser.add_argument(
        “—max-file-size”,
        type=int,
        default=50 * 1024 * 1024,
    )

    import_parser.add_argument(
        “—report”,
        type=Path,
        default=None,
    )

    import_parser.add_argument(
        “—stop-on-error”,
        action=“store_true”,
    )

    import_parser.add_argument(
        “—keep-duplicates”,
        action=“store_true”,
    )

    import_parser.set_defaults(
        handler=command_data_import,
    )

    # ————————————————————————
    # data-validate
    # ————————————————————————

    validate_parser = subparsers.add_parser(
        “data-validate”,
        help=“Validate a CSV or JSON dataset.”,
    )

    add_common_arguments(validate_parser)

    validate_parser.add_argument(
        “source”,
        help=“CSV or JSON file.”,
    )

    validate_parser.add_argument(
        “—max-records”,
        type=int,
        default=100_000,
    )

    validate_parser.add_argument(
        “—max-file-size”,
        type=int,
        default=50 * 1024 * 1024,
    )

    validate_parser.set_defaults(
        handler=command_data_validate,
    )

    # ————————————————————————
    # file-info
    # ————————————————————————

    info_parser = subparsers.add_parser(
        “file-info”,
        help=“Inspect an import file.”,
    )

    add_common_arguments(info_parser)

    info_parser.add_argument(
        “source”,
        help=“File to inspect.”,
    )

    info_parser.set_defaults(
        handler=command_file_info,
    )

    # ————————————————————————
    # health
    # ————————————————————————

    health_parser = subparsers.add_parser(
        “health”,
        help=“Check local Python runtime readiness.”,
    )

    health_parser.add_argument(
        “—json”,
        action=“store_true”,
    )

    health_parser.set_defaults(
        handler=command_health,
    )

    # ————————————————————————
    # version
    # ————————————————————————

    version_parser = subparsers.add_parser(
        “version”,
        help=“Display version information.”,
    )

    version_parser.add_argument(
        “—json”,
        action=“store_true”,
    )

    version_parser.set_defaults(
        handler=command_version,
    )

    return parser


# ============================================================================
# CLI ENTRY POINT
# ============================================================================

def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    “””Execute the selected CLI command.”””

    parser = build_parser()

    try:
        args = parser.parse_args(argv)

        configure_logging(args.log_level)

        handler = getattr(
            args,
            “handler”,
            None,
        )

        if handler is None:
            parser.print_help()
            return EXIT_INVALID_ARGUMENT

        return handler(args)

    except KeyboardInterrupt:
        emit_message(
            “Operation cancelled.”,
            error=True,
        )
        return 130

    except (
        ValueError,
        OSError,
        RuntimeError,
    ) as exc:
        LOGGER.error(
            “CLI operation failed: %s”,
            type(exc).__name__,
        )

        emit_message(
            str(exc),
            error=True,
        )

        return EXIT_ERROR

    except Exception:
        LOGGER.exception(
            “Unexpected CLI failure.”
        )

        emit_message(
            “An unexpected error occurred.”,
            error=True,
        )

        return EXIT_ERROR


# ============================================================================
# PUBLIC API
# ============================================================================

__all__ = [
    “PROJECT_ROOT”,
    “PACKAGE_DIR”,
    “DEFAULT_IMPORT_DIRECTORY”,
    “DEFAULT_REPORT_DIRECTORY”,
    “EXIT_SUCCESS”,
    “EXIT_ERROR”,
    “EXIT_INVALID_ARGUMENT”,
    “EXIT_VALIDATION_FAILED”,
    “utc_now”,
    “emit_json”,
    “emit_message”,
    “configure_logging”,
    “resolve_file”,
    “calculate_sha256”,
    “get_file_info”,
    “build_parser”,
    “main”,
]


if __name__ == “__main__”:
    sys.exit(main())
