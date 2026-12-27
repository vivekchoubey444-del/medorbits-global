#!/usr/bin/env python3

# =============================================================================
# MEDORBITS LOCAL AGENT
# File: local-agent/tools/file_catalog.py
# Version: 1.3.0
#
# Repository File Catalog
#
# Purpose:
#     Generate a JSON catalog of repository files without reading file contents.
#
# Runtime:
#     Python 3.10+
#     Uses repository_manager.py for repository scanning and report writing.
#
# FEATURES
#     - Repository-relative file cataloguing.
#     - Configurable maximum file count.
#     - JSON report generation.
#     - Repository-root path validation.
#     - Command-line interface.
#     - Module and standalone execution support.
#
# SAFETY
#     - Does not execute discovered repository files.
#     - Does not install packages.
#     - Does not inspect file contents directly.
#     - Rejects absolute output paths.
#     - Rejects parent-directory traversal.
#     - Rejects symbolic-link output paths.
#     - Delegates filesystem safety to repository_manager.py.
# =============================================================================

from __future__ import annotations

import argparse
import sys

from pathlib import Path
from typing import Sequence


# =============================================================================
# VERSION AND DEFAULTS
# =============================================================================

__version__ = "1.3.0"

DEFAULT_MAX_FILES = 10_000

MIN_MAX_FILES = 1
MAX_MAX_FILES = 100_000

DEFAULT_OUTPUT = "repository-catalog.json"


# =============================================================================
# REPOSITORY MANAGER IMPORTS
# =============================================================================

# Supports:
#   python tools/file_catalog.py
#   python -m tools.file_catalog

try:
    from .repository_manager import (
        RepositoryError,
        build_catalog,
        resolve_root,
        write_report,
    )

except ImportError as relative_import_error:
    try:
        from repository_manager import (
            RepositoryError,
            build_catalog,
            resolve_root,
            write_report,
        )

    except ImportError as direct_import_error:
        raise ImportError(
            "Cannot import repository_manager.py. "
            "Ensure the module exists in the tools directory "
            "and its dependencies are available."
        ) from direct_import_error


# =============================================================================
# ARGUMENT PARSER
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
    """Create the command-line argument parser."""

    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "root",
        nargs="?",
        default=".",
        help="Repository directory to catalogue.",
    )

    parser.add_argument(
        "-o",
        "--output",
        default=DEFAULT_OUTPUT,
        help="Repository-relative output JSON file.",
    )

    parser.add_argument(
        "-m",
        "--max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help=(
            "Maximum number of repository files to catalogue "
            f"({MIN_MAX_FILES}-{MAX_MAX_FILES})."
        ),
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {__version__}",
    )

    return parser


# =============================================================================
# ARGUMENT VALIDATION
# =============================================================================

def validate_arguments(args: argparse.Namespace) -> None:
    """Validate command-line values before repository operations."""

    if (
        isinstance(args.max_files, bool)
        or not isinstance(args.max_files, int)
    ):
        raise ValueError("--max-files must be an integer.")

    if not MIN_MAX_FILES <= args.max_files <= MAX_MAX_FILES:
        raise ValueError(
            f"--max-files must be between "
            f"{MIN_MAX_FILES} and {MAX_MAX_FILES}."
        )

    if not isinstance(args.output, str) or not args.output.strip():
        raise ValueError("--output must be a non-empty path.")

    if not isinstance(args.root, str) or not args.root.strip():
        raise ValueError("Repository root must be a non-empty path.")

    output_path = Path(args.output)

    if output_path.is_absolute():
        raise ValueError(
            "--output must be a repository-relative path."
        )

    if output_path.anchor:
        raise ValueError(
            "--output must not contain a filesystem anchor."
        )

    if ".." in output_path.parts:
        raise ValueError(
            "--output cannot contain parent-directory traversal."
        )

    if not output_path.name or output_path.name in {".", ".."}:
        raise ValueError(
            "--output must identify a valid file."
        )

    if output_path.suffix.lower() != ".json":
        raise ValueError(
            "--output must use the .json extension."
        )

    if "\x00" in args.output:
        raise ValueError(
            "--output contains an invalid null character."
        )


# =============================================================================
# OUTPUT PATH VALIDATION
# =============================================================================

def validate_output_path(
    root: str | Path,
    output_path: str,
) -> Path:
    """
    Validate the output destination.

    The destination must remain inside the repository root.
    Existing symbolic-link components are rejected.

    Final filesystem operation safety is delegated to write_report().
    """

    root_path = Path(root).resolve(strict=True)

    if not root_path.is_dir():
        raise ValueError(
            f"Repository root is not a directory: {root_path}"
        )

    supplied = Path(output_path)

    if supplied.is_absolute():
        raise ValueError(
            "Output path must be repository-relative."
        )

    if ".." in supplied.parts:
        raise ValueError(
            "Output path cannot contain parent-directory traversal."
        )

    target = root_path / supplied

    current = root_path

    for component in supplied.parts:
        current = current / component

        try:
            if current.is_symlink():
                raise ValueError(
                    f"Symbolic-link output path is not permitted: {current}"
                )

        except OSError as exc:
            raise ValueError(
                f"Cannot inspect output path: {current}"
            ) from exc

    try:
        resolved_target = target.resolve(strict=False)

        resolved_target.relative_to(root_path)

    except (OSError, RuntimeError, ValueError) as exc:
        raise ValueError(
            "Output path is outside the repository root."
        ) from exc

    if resolved_target.exists():
        if not resolved_target.is_file():
            raise ValueError(
                f"Output destination is not a regular file: {resolved_target}"
            )

    return resolved_target


# =============================================================================
# CATALOG VALIDATION
# =============================================================================

def validate_catalog(
    catalog: object,
    max_files: int,
) -> dict:
    """Validate the catalog structure returned by repository_manager."""

    if not isinstance(catalog, dict):
        raise ValueError(
            "Repository catalog returned an invalid result."
        )

    file_count = catalog.get("file_count")

    if (
        isinstance(file_count, bool)
        or not isinstance(file_count, int)
        or file_count < 0
    ):
        raise ValueError(
            "Repository catalog contains an invalid file_count."
        )

    if file_count > max_files:
        raise ValueError(
            f"Catalog returned {file_count} files, exceeding "
            f"the configured limit of {max_files}."
        )

    return catalog


# =============================================================================
# CATALOG EXECUTION
# =============================================================================

def run_catalog(
    root_path: str | Path,
    output_path: str,
    max_files: int,
) -> int:
    """
    Build and write the repository catalog.

    Repository scanning and report writing are delegated to
    repository_manager.py.

    This module does not directly read repository file contents.
    """

    root = resolve_root(root_path)

    if not root:
        raise ValueError(
            "Repository manager returned an invalid repository root."
        )

    root = Path(root).resolve(strict=True)

    if not root.is_dir():
        raise ValueError(
            f"Repository root is not a directory: {root}"
        )

    validated_output = validate_output_path(
        root,
        output_path,
    )

    catalog = build_catalog(
        root,
        max_files,
    )

    catalog = validate_catalog(
        catalog,
        max_files,
    )

    output = write_report(
        root,
        output_path,
        catalog,
    )

    if output is None:
        raise ValueError(
            "Repository manager did not return an output path."
        )

    try:
        output_resolved = Path(output).resolve(strict=True)

        relative_output = output_resolved.relative_to(root)

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise ValueError(
            "Report writer returned an invalid output path "
            "or a path outside the repository root."
        ) from exc

    if not output_resolved.is_file():
        raise ValueError(
            "Catalog report was not created as a regular file."
        )

    if output_resolved.suffix.lower() != ".json":
        raise ValueError(
            "Report writer returned a non-JSON output file."
        )

    # Ensure the manager did not redirect the output to a different
    # destination than the one requested.
    if output_resolved != validated_output:
        raise ValueError(
            "Report writer returned a different output destination "
            "than the requested path."
        )

    print(
        f"Catalog created: {relative_output.as_posix()}"
    )

    print(
        f"Files catalogued: {catalog[‘file_count’]}"
    )

    return 0


# =============================================================================
# MAIN
# =============================================================================

def main(
    argv: Sequence[str] | None = None,
) -> int:
    """Run the repository catalog command."""

    parser = build_parser()

    args = parser.parse_args(argv)

    try:
        validate_arguments(args)

        return run_catalog(
            root_path=args.root,
            output_path=args.output,
            max_files=args.max_files,
        )

    except RepositoryError as exc:
        print(
            f"REPOSITORY ERROR: {exc}",
            file=sys.stderr,
        )

        return 1

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )

        return 1


# =============================================================================
# ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())
