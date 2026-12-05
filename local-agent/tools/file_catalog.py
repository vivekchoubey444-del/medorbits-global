
#!/usr/bin/env python3
"""
MedOrbits Local Agent — Repository File Catalog

Generate a JSON catalog of repository files without reading file contents.

Python 3.10+
Uses repository_manager.py for repository scanning and report writing.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Sequence


__version__ = "1.2.0"

DEFAULT_MAX_FILES = 10_000
MIN_MAX_FILES = 1
MAX_MAX_FILES = 100_000
DEFAULT_OUTPUT = "repository-catalog.json"


# Support both:
#   python tools/file_catalog.py
#   python -m tools.file_catalog
try:
    from .repository_manager import (
        RepositoryError,
        build_catalog,
        resolve_root,
        write_report,
    )
except ImportError:
    try:
        from repository_manager import (
            RepositoryError,
            build_catalog,
            resolve_root,
            write_report,
        )
    except ImportError as exc:
        raise ImportError(
            "Cannot import repository_manager.py. "
            "Ensure it exists in the tools directory."
        ) from exc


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
        "—output",
        default=DEFAULT_OUTPUT,
        help="Repository-relative output JSON file.",
    )

    parser.add_argument(
        "—max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help=(
            "Maximum number of repository files to catalogue "
            f"({MIN_MAX_FILES}-{MAX_MAX_FILES})."
        ),
    )

    parser.add_argument(
        "—version",
        action="version",
        version=f"%(prog)s {__version__}",
    )

    return parser


def validate_arguments(args: argparse.Namespace) -> None:
    """Validate command-line values before repository operations."""
    if not MIN_MAX_FILES <= args.max_files <= MAX_MAX_FILES:
        raise ValueError(
            f"—max-files must be between "
            f"{MIN_MAX_FILES} and {MAX_MAX_FILES}"
        )

    if not isinstance(args.output, str) or not args.output.strip():
        raise ValueError("—output must be a non-empty path")

    output_path = Path(args.output)

    if output_path.is_absolute():
        raise ValueError("—output must be a repository-relative path")

    if ".." in output_path.parts:
        raise ValueError("—output cannot contain parent-directory traversal")

    if not output_path.name:
        raise ValueError("—output must identify a file")


def run_catalog(
    root_path: str | Path,
    output_path: str,
    max_files: int,
) -> int:
    """
    Build and write the repository catalog.

    The actual path-containment and symlink guarantees depend on
    repository_manager.resolve_root(), build_catalog(), and write_report().
    """
    root = resolve_root(root_path)

    catalog = build_catalog(root, max_files)

    if not isinstance(catalog, dict):
        raise ValueError("Repository catalog returned an invalid result")

    file_count = catalog.get("file_count")

    if (
        isinstance(file_count, bool)
        or not isinstance(file_count, int)
        or file_count < 0
    ):
        raise ValueError("Repository catalog contains an invalid file_count")

    if file_count > max_files:
        raise ValueError(
            f"Catalog returned {file_count} files, exceeding "
            f"the configured limit of {max_files}"
        )

    output = write_report(root, output_path, catalog)

    try:
        output_path_resolved = Path(output).resolve()
        root_resolved = Path(root).resolve()
        relative_output = output_path_resolved.relative_to(root_resolved)
    except (OSError, ValueError, TypeError) as exc:
        raise ValueError(
            "The report writer returned an output path outside "
            "the repository root or an invalid path"
        ) from exc

    print(f"Catalog created: {relative_output.as_posix()}")
    print(f"Files catalogued: {file_count}")

    return 0


def main(argv: Sequence[str] | None = None) -> int:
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

    except (RepositoryError, OSError, ValueError, TypeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
