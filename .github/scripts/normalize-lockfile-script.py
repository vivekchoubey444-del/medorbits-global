#!/usr/bin/env python3
#
# =============================================================================
# MEDORBITS GLOBAL
# PYTHON SOURCE UNICODE NORMALIZER
# =============================================================================
#
# File           : .github/scripts/normalize-python-source.py
# Version        : 4.0.0
# Policy         : MO-PYTHON-UNICODE-NORMALIZATION-001
# Status         : ACTIVE
#
# PURPOSE
#   Normalize selected Unicode punctuation in Python source files to
#   ASCII-safe equivalents while preserving valid source structure.
#
# FEATURES
#   - Unicode punctuation replacement.
#   - ASCII-safe source output.
#   - NFKD normalization for compatible accented characters.
#   - Rejects unsupported non-ASCII characters rather than silently
#     deleting meaningful text.
#   - Python syntax validation before modification.
#   - Exclusive backup creation.
#   - Atomic source replacement.
#   - Original file permission preservation.
#   - Symbolic-link rejection.
#   - Temporary-file cleanup.
#   - UTF-8 input validation.
#
# REQUIREMENTS
#   Python >= 3.10
#
# USAGE
#   python .github/scripts/normalize-python-source.py source.py
#
# EXIT CODES
#   0 = Normalization completed successfully.
#   1 = Syntax or normalization validation failure.
#   2 = Configuration, filesystem or execution error.
#
# SECURITY
#   - Does not execute source code.
#   - Does not install dependencies.
#   - Does not overwrite existing backups.
#   - Does not follow a symbolic-link source file.
#
# =============================================================================

from __future__ import annotations

import argparse
import os
import stat
import sys
import tempfile
import unicodedata

from pathlib import Path


# =============================================================================
# 01. CONSTANTS
# =============================================================================

PROJECT_NAME = "MedOrbits"

VERSION = "4.0.0"

POLICY = "MO-PYTHON-UNICODE-NORMALIZATION-001"

MAX_SOURCE_SIZE = 10 * 1024 * 1024

BACKUP_SUFFIX = ".unicode-backup"

EXIT_SUCCESS = 0

EXIT_VALIDATION_FAILURE = 1

EXIT_CONFIGURATION_ERROR = 2


# =============================================================================
# 02. UNICODE REPLACEMENTS
# =============================================================================

REPLACEMENTS: dict[str, str] = {
    # Curly quotation marks.
    "\u201c": '"',
    "\u201d": '"',
    "\u2018": "'",
    "\u2019": "'",

    # Dashes and minus signs.
    "\u2010": "-",
    "\u2011": "-",
    "\u2012": "-",
    "\u2013": "-",
    "\u2014": "-",
    "\u2015": "-",
    "\u2212": "-",

    # Punctuation and spacing.
    "\u2022": "*",
    "\u00b7": "|",
    "\u2026": "...",
    "\u00a0": " ",

    # Box drawing characters.
    "\u2500": "-",
    "\u2501": "-",
    "\u2550": "=",

    "\u2502": "|",
    "\u2551": "|",

    "\u256d": "+",
    "\u256e": "+",
    "\u2570": "+",
    "\u256f": "+",

    "\u251c": "+",
    "\u2524": "+",
    "\u253c": "+",

    "\u2514": "+",
    "\u2518": "+",
    "\u250c": "+",
    "\u2510": "+",
}


# =============================================================================
# 03. NORMALIZATION
# =============================================================================

def normalize(source: str) -> str:
    """
    Normalize selected Unicode characters to ASCII equivalents.

    NFKD normalization handles compatible accented Latin characters.
    Combining marks are discarded during ASCII conversion.

    Remaining unsupported non-ASCII characters cause an error instead
    of being silently deleted.
    """

    if not isinstance(source, str):
        raise TypeError(
            "Source content must be a string."
        )

    # Replace explicitly supported Unicode punctuation.
    for old, new in REPLACEMENTS.items():
        source = source.replace(old, new)

    # Apply compatibility decomposition.
    source = unicodedata.normalize(
        "NFKD",
        source,
    )

    # Identify unsupported characters before ASCII conversion.
    unsupported: dict[str, int] = {}

    for character in source:
        if ord(character) <= 127:
            continue

        if unicodedata.category(character) == "Mn":
            continue

        unsupported[character] = ord(character)

    if unsupported:
        details = ", ".join(
            f"U+{codepoint:04X} ({character!r})"
            for character, codepoint in list(
                unsupported.items()
            )[:20]
        )

        raise ValueError(
            "Unsupported non-ASCII characters remain after "
            f"normalization: {details}. "
            "Add an explicit replacement before continuing."
        )

    # Remove decomposed combining marks and produce ASCII.
    try:
        cleaned = source.encode(
            "ascii",
            errors="ignore",
        ).decode("ascii")

    except UnicodeError as exc:
        raise ValueError(
            f"Unable to convert source to ASCII: {exc}"
        ) from exc

    return cleaned


# =============================================================================
# 04. SOURCE FILE VALIDATION
# =============================================================================

def validate_source_path(path: Path) -> Path:
    """
    Validate source path and reject symbolic-link components.

    Return an absolute path without resolving through a symbolic link.
    """

    try:
        absolute = Path(
            os.path.abspath(
                os.fspath(path.expanduser())
            )
        )

        information = absolute.lstat()

    except (OSError, RuntimeError) as exc:
        raise ValueError(
            f"Unable to inspect source file: {exc}"
        ) from exc

    if stat.S_ISLNK(information.st_mode):
        raise ValueError(
            "Symbolic-link source files are not permitted."
        )

    if not stat.S_ISREG(information.st_mode):
        raise ValueError(
            "Source path must identify a regular file."
        )

    # Reject symbolic links in parent directory components.
    current = absolute.parent

    while True:
        try:
            parent_information = current.lstat()

        except OSError as exc:
            raise ValueError(
                f"Unable to inspect source directory: {exc}"
            ) from exc

        if stat.S_ISLNK(parent_information.st_mode):
            raise ValueError(
                "Symbolic-link parent directories are not permitted."
            )

        if not stat.S_ISDIR(parent_information.st_mode):
            raise ValueError(
                "Source parent component is not a directory."
            )

        if current.parent == current:
            break

        current = current.parent

    if information.st_size > MAX_SOURCE_SIZE:
        raise ValueError(
            f"Source exceeds the {MAX_SOURCE_SIZE}-byte limit."
        )

    return absolute


def read_source(path: Path) -> tuple[str, bytes]:
    """Read and decode source using UTF-8."""

    try:
        original_bytes = path.read_bytes()

    except OSError as exc:
        raise ValueError(
            f"Unable to read source file: {exc}"
        ) from exc

    if len(original_bytes) > MAX_SOURCE_SIZE:
        raise ValueError(
            f"Source exceeds the {MAX_SOURCE_SIZE}-byte limit."
        )

    try:
        original_text = original_bytes.decode("utf-8")

    except UnicodeDecodeError as exc:
        raise ValueError(
            f"Source is not valid UTF-8: {exc}"
        ) from exc

    return original_text, original_bytes


# =============================================================================
# 05. SYNTAX VALIDATION
# =============================================================================

def validate_python_syntax(
    source: str,
    filename: str,
) -> None:
    """
    Compile source for syntax validation only.

    The source is not executed.
    """

    compile(
        source,
        filename,
        "exec",
        dont_inherit=True,
        optimize=0,
    )


# =============================================================================
# 06. BACKUP CREATION
# =============================================================================

def create_backup(
    backup_path: Path,
    original_bytes: bytes,
    file_mode: int,
) -> None:
    """
    Create a backup without overwriting an existing file.

    Exclusive creation prevents accidental backup replacement.
    """

    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor: int | None = None

    try:
        descriptor = os.open(
            backup_path,
            flags,
            stat.S_IMODE(file_mode),
        )

        with os.fdopen(
            descriptor,
            "wb",
        ) as backup_file:
            descriptor = None

            backup_file.write(original_bytes)
            backup_file.flush()
            os.fsync(backup_file.fileno())

        os.chmod(
            backup_path,
            stat.S_IMODE(file_mode),
        )

    except FileExistsError as exc:
        raise ValueError(
            f"Backup already exists: {backup_path}"
        ) from exc

    except OSError as exc:
        raise ValueError(
            f"Unable to create backup: {exc}"
        ) from exc

    finally:
        if descriptor is not None:
            os.close(descriptor)


# =============================================================================
# 07. ATOMIC SOURCE REPLACEMENT
# =============================================================================

def atomic_replace_source(
    path: Path,
    cleaned: bytes,
    file_mode: int,
) -> None:
    """
    Write normalized content to a temporary file and atomically replace
    the original source file.

    The temporary file is created in the same directory to keep the
    replacement on the same filesystem.
    """

    temporary_path: Path | None = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f".{path.name}.",
            suffix=".normalize-tmp",
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        with os.fdopen(
            descriptor,
            "wb",
        ) as temporary_file:
            temporary_file.write(cleaned)
            temporary_file.flush()
            os.fsync(temporary_file.fileno())

        os.chmod(
            temporary_path,
            stat.S_IMODE(file_mode),
        )

        # Recheck the source immediately before replacement.
        information = path.lstat()

        if stat.S_ISLNK(information.st_mode):
            raise ValueError(
                "Source became a symbolic link before replacement."
            )

        if not stat.S_ISREG(information.st_mode):
            raise ValueError(
                "Source is no longer a regular file."
            )

        os.replace(
            temporary_path,
            path,
        )

        temporary_path = None

        # Best-effort directory metadata synchronization.
        if hasattr(os, "O_DIRECTORY"):
            try:
                directory_fd = os.open(
                    path.parent,
                    os.O_RDONLY | os.O_DIRECTORY,
                )

                try:
                    os.fsync(directory_fd)

                finally:
                    os.close(directory_fd)

            except OSError:
                pass

    except (OSError, ValueError) as exc:
        raise ValueError(
            f"Unable to replace source file: {exc}"
        ) from exc

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(
                    missing_ok=True
                )

            except OSError:
                pass


# =============================================================================
# 08. NORMALIZATION WORKFLOW
# =============================================================================

def normalize_file(path: Path) -> int:
    """Validate, normalize, back up and replace one Python source file."""

    try:
        source_path = validate_source_path(path)

        original_text, original_bytes = read_source(
            source_path
        )

        information = source_path.stat()

        original_mode = stat.S_IMODE(
            information.st_mode
        )

        cleaned_text = normalize(
            original_text
        )

        # Validate syntax before any modification.
        try:
            validate_python_syntax(
                cleaned_text,
                str(source_path),
            )

        except SyntaxError as exc:
            print(
                "ERROR: Normalized source failed syntax validation.",
                file=sys.stderr,
            )

            print(
                f"  File: {exc.filename or source_path}",
                file=sys.stderr,
            )

            if exc.lineno is not None:
                print(
                    f"  Line: {exc.lineno}",
                    file=sys.stderr,
                )

            if exc.offset is not None:
                print(
                    f"  Column: {exc.offset}",
                    file=sys.stderr,
                )

            if exc.msg:
                print(
                    f"  Error: {exc.msg}",
                    file=sys.stderr,
                )

            return EXIT_VALIDATION_FAILURE

        cleaned_bytes = cleaned_text.encode(
            "ascii"
        )

        if cleaned_bytes == original_bytes:
            print(
                f"No normalization required: {source_path}"
            )

            print(
                "Python syntax validation: PASSED"
            )

            return EXIT_SUCCESS

        backup_path = Path(
            str(source_path) + BACKUP_SUFFIX
        )

        # Do not replace an existing backup.
        if backup_path.exists() or backup_path.is_symlink():
            print(
                f"ERROR: Backup already exists: {backup_path}",
                file=sys.stderr,
            )
            return EXIT_CONFIGURATION_ERROR

        # Prepare the replacement before creating the backup.
        # This ensures that a temporary-write failure leaves the original
        # file untouched and does not create an unnecessary backup.
        temporary_path: Path | None = None

        try:
            descriptor, temporary_name = tempfile.mkstemp(
                prefix=f".{source_path.name}.",
                suffix=".normalize-tmp",
                dir=source_path.parent,
            )

            temporary_path = Path(temporary_name)

            with os.fdopen(
                descriptor,
                "wb",
            ) as temporary_file:
                temporary_file.write(cleaned_bytes)
                temporary_file.flush()
                os.fsync(temporary_file.fileno())

            os.chmod(
                temporary_path,
                original_mode,
            )

            # Exclusive backup creation.
            create_backup(
                backup_path,
                original_bytes,
                original_mode,
            )

            # Revalidate source before committing.
            latest_information = source_path.lstat()

            if stat.S_ISLNK(latest_information.st_mode):
                raise ValueError(
                    "Source became a symbolic link before replacement."
                )

            if not stat.S_ISREG(latest_information.st_mode):
                raise ValueError(
                    "Source is no longer a regular file."
                )

            if (
                latest_information.st_size
                != information.st_size
            ):
                raise ValueError(
                    "Source size changed during normalization."
                )

            os.replace(
                temporary_path,
                source_path,
            )

            temporary_path = None

        finally:
            if temporary_path is not None:
                try:
                    temporary_path.unlink(
                        missing_ok=True
                    )

                except OSError:
                    pass

        print(
            f"Normalized: {source_path}"
        )

        print(
            f"Original backup: {backup_path}"
        )

        print(
            f"Original bytes: {len(original_bytes)}"
        )

        print(
            f"Normalized bytes: {len(cleaned_bytes)}"
        )

        print(
            "ASCII validation: PASSED"
        )

        print(
            "Python syntax validation: PASSED"
        )

        return EXIT_SUCCESS

    except (
        OSError,
        UnicodeError,
        RuntimeError,
        ValueError,
    ) as exc:
        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )
        return EXIT_CONFIGURATION_ERROR


# =============================================================================
# 09. COMMAND-LINE INTERFACE
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    """Parse command-line arguments."""

    parser = argparse.ArgumentParser(
        description=(
            "Normalize selected Unicode punctuation in "
            "MedOrbits Python source files."
        )
    )

    parser.add_argument(
        "source",
        type=Path,
        help="Python source file to normalize.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=VERSION,
    )

    return parser.parse_args()


# =============================================================================
# 10. MAIN
# =============================================================================

def main() -> int:
    """Application entry point."""

    args = parse_arguments()

    return normalize_file(
        args.source
    )


# =============================================================================
# 11. PROCESS ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS PYTHON SOURCE UNICODE NORMALIZER
# POLICY  : MO-PYTHON-UNICODE-NORMALIZATION-001
# VERSION : 4.0.0
# =============================================================================
