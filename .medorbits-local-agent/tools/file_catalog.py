#!/usr/bin/env python3
"""
MedOrbits Global - Repository File Catalog
===========================================

File:
    local-agent/tools/file_catalog.py

Version:
    1.4.0

Component:
    MedOrbits Local Agent

Purpose:
    Generate a JSON catalog of repository files without directly reading
    discovered file contents.

Runtime:
    Python 3.10+

Dependencies:
    Uses repository_manager.py for repository scanning and report writing.

Features:
    - Repository-relative file cataloguing.
    - Configurable maximum file count.
    - JSON report generation.
    - Repository-root path validation.
    - Output destination validation.
    - Symbolic-link protection.
    - Command-line interface.
    - Module and standalone execution support.

Safety:
    - Does not execute discovered repository files.
    - Does not install packages.
    - Does not directly inspect discovered file contents.
    - Rejects absolute output paths.
    - Rejects parent-directory traversal.
    - Rejects symbolic-link output paths.
    - Enforces repository-root containment.
    - Delegates filesystem operations to repository_manager.py.
"""

from __future__ import annotations

import argparse
import sys

from pathlib import Path
from typing import Sequence


# =============================================================================
# 01. VERSION AND DEFAULTS
# =============================================================================

__version__ = "1.4.0"

DEFAULT_MAX_FILES = 10_000

MIN_MAX_FILES = 1
MAX_MAX_FILES = 100_000

DEFAULT_OUTPUT = "repository-catalog.json"


# =============================================================================
# 02. REPOSITORY MANAGER IMPORTS
# =============================================================================
#
# Supported execution:
#
#   python local-agent/tools/file_catalog.py
#
#   python -m tools.file_catalog
#
#   python -m local-agent.tools.file_catalog
#
# The relative import is preferred when running as a package.
#
# =============================================================================

try:
    from .repository_manager import (
        RepositoryError,
        build_catalog,
        resolve_root,
        write_report,
    )

except ImportError as direct_import_fallback:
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
# 03. ARGUMENT PARSER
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
# 04. ARGUMENT VALIDATION
# =============================================================================

def validate_arguments(args: argparse.Namespace) -> None:
    """
    Validate command-line values before repository operations.

    Raises:
        ValueError: If any supplied argument is invalid.
    """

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
        raise ValueError(
            "Repository root must be a non-empty path."
        )

    if "\x00" in args.output or "\x00" in args.root:
        raise ValueError(
            "Repository root and output path cannot contain null characters."
        )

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


# =============================================================================
# 05. OUTPUT PATH VALIDATION
# =============================================================================

def validate_output_path(
    root: str | Path,
    output_path: str,
) -> Path:
    """
    Validate the output destination.

    Requirements:
        - Repository root must exist.
        - Repository root must be a directory.
        - Output path must be relative.
        - Parent-directory traversal is prohibited.
        - Existing symbolic-link components are prohibited.
        - Destination must remain inside the repository root.
        - Existing destination must be a regular file.

    Returns:
        Resolved repository-relative output destination.

    Raises:
        ValueError: If the destination violates security requirements.

    Note:
        Final filesystem safety must also be enforced by write_report().
        This validation alone cannot eliminate filesystem race conditions.
    """

    if not isinstance(output_path, str) or not output_path.strip():
        raise ValueError(
            "Output path must be a non-empty string."
        )

    if "\x00" in output_path:
        raise ValueError(
            "Output path contains an invalid null character."
        )

    try:
        root_path = Path(root).resolve(strict=True)

    except (OSError, RuntimeError, TypeError, ValueError) as exc:
        raise ValueError(
            f"Cannot resolve repository root: {root}"
        ) from exc

    if not root_path.is_dir():
        raise ValueError(
            f"Repository root is not a directory: {root_path}"
        )

    supplied = Path(output_path)

    if supplied.is_absolute() or supplied.anchor:
        raise ValueError(
            "Output path must be repository-relative."
        )

    if ".." in supplied.parts:
        raise ValueError(
            "Output path cannot contain parent-directory traversal."
        )

    if not supplied.parts or supplied.name in {"", ".", ".."}:
        raise ValueError(
            "Output path must identify a valid file."
        )

    if supplied.suffix.lower() != ".json":
        raise ValueError(
            "Output path must use the .json extension."
        )

    current = root_path

    for component in supplied.parts:
        current = current / component

        try:
            if current.is_symlink():
                raise ValueError(
                    "Symbolic-link output paths are not permitted: "
                    f"{current}"
                )

        except OSError as exc:
            raise ValueError(
                f"Cannot inspect output path: {current}"
            ) from exc

    target = root_path / supplied

    try:
        resolved_target = target.resolve(strict=False)

        resolved_target.relative_to(root_path)

    except (OSError, RuntimeError, ValueError) as exc:
        raise ValueError(
            "Output path is outside the repository root."
        ) from exc

    if resolved_target.exists() and not resolved_target.is_file():
        raise ValueError(
            "Output destination is not a regular file: "
            f"{resolved_target}"
        )

    return resolved_target


# =============================================================================
# 06. CATALOG VALIDATION
# =============================================================================

def validate_catalog(
    catalog: object,
    max_files: int,
) -> dict:
    """
    Validate the catalog structure returned by repository_manager.

    Raises:
        ValueError: If the catalog has an invalid structure.
    """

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
# 07. REPORT OUTPUT VALIDATION
# =============================================================================

def validate_report_output(
    root: Path,
    requested_output: Path,
    actual_output: str | Path,
) -> Path:
    """
    Validate the output path returned by repository_manager.

    The returned path must:
        - Exist.
        - Be a regular file.
        - Have a JSON extension.
        - Remain inside the repository root.
        - Match the requested output destination.
    """

    if actual_output is None:
        raise ValueError(
            "Repository manager did not return an output path."
        )

    try:
        actual = Path(actual_output).resolve(strict=True)

        actual_relative = actual.relative_to(root)

        expected = requested_output.resolve(strict=False)

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise ValueError(
            "Report writer returned an invalid output path "
            "or a path outside the repository root."
        ) from exc

    if not actual.is_file():
        raise ValueError(
            "Catalog report was not created as a regular file."
        )

    if actual.suffix.lower() != ".json":
        raise ValueError(
            "Report writer returned a non-JSON output file."
        )

    if actual != expected:
        raise ValueError(
            "Report writer returned a different output destination "
            "than the requested path."
        )

    if ".." in actual_relative.parts:
        raise ValueError(
            "Report writer returned an unsafe relative path."
        )

    return actual


# =============================================================================
# 08. CATALOG EXECUTION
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

    This module does not directly read discovered repository file contents.

    Returns:
        0: Catalog generated successfully.

    Raises:
        RepositoryError: For repository-manager failures.
        ValueError: For invalid repository or report results.
    """

    # -------------------------------------------------------------------------
    # Resolve repository root.
    # -------------------------------------------------------------------------

    root = resolve_root(root_path)

    if not root:
        raise ValueError(
            "Repository manager returned an invalid repository root."
        )

    try:
        root = Path(root).resolve(strict=True)

    except (OSError, RuntimeError, TypeError, ValueError) as exc:
        raise ValueError(
            "Cannot resolve the repository root."
        ) from exc

    if not root.is_dir():
        raise ValueError(
            f"Repository root is not a directory: {root}"
        )

    # -------------------------------------------------------------------------
    # Validate output destination.
    # -------------------------------------------------------------------------

    validated_output = validate_output_path(
        root,
        output_path,
    )

    # -------------------------------------------------------------------------
    # Build catalog.
    # -------------------------------------------------------------------------

    catalog = build_catalog(
        root,
        max_files,
    )

    catalog = validate_catalog(
        catalog,
        max_files,
    )

    # -------------------------------------------------------------------------
    # Write report.
    # -------------------------------------------------------------------------

    output = write_report(
        root,
        output_path,
        catalog,
    )

    # -------------------------------------------------------------------------
    # Validate generated report.
    # -------------------------------------------------------------------------

    output_resolved = validate_report_output(
        root,
        validated_output,
        output,
    )

    relative_output = output_resolved.relative_to(root)

    # -------------------------------------------------------------------------
    # Display execution summary.
    # -------------------------------------------------------------------------

    print(
        f"Catalog created: {relative_output.as_posix()}"
    )

    print(
        f"Files catalogued: {catalog['file_count']}"
    )

    return 0


# =============================================================================
# 09. MAIN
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
# 10. ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# MEDORBITS LOCAL AGENT - REPOSITORY FILE CATALOG
# =============================================================================
