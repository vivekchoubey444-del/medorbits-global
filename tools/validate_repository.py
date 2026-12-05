
#!/usr/bin/env python3
"""
MedOrbits Repository Health Checker
===================================

File: tools/validate_repository.py
Version: 2.1.0

Purpose:
    Validate repository structure, JSON syntax, Python syntax, and
    recommended GitHub configuration files.

Requirements:
    Python 3.10+
    Python standard library only

Usage:
    python tools/validate_repository.py
    python tools/validate_repository.py --strict
    python tools/validate_repository.py --root /path/to/MedOrbits
    python tools/validate_repository.py --quiet
    python tools/validate_repository.py --max-files 10000
    python tools/validate_repository.py --version

Exit codes:
    0 = Validation passed
    1 = Validation errors found
    2 = Invalid arguments or repository configuration error

Safety:
    - Read-only.
    - Does not execute application code.
    - Does not install dependencies.
    - Does not modify repository files.
    - Rejects symlinked roots and skips symlinked source paths.
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import stat
import sys
import tokenize
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator


VERSION = "2.1.0"

MAX_SOURCE_FILE_SIZE = 10 * 1024 * 1024
DEFAULT_MAX_FILES = 20000

IGNORED_DIRS = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    ".next",
    "coverage",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".turbo",
    ".cache",
    "vendor",
}

REQUIRED_FILES = (
    ".github/FUNDING.yml",
    ".github/SECURITY.md",
    ".github/dependabot.yml",
    ".github/workflows/repository-validation.yml",
)

REQUIRED_DIRECTORIES = (
    ".github",
    "tools",
)

SOURCE_SUFFIXES = {
    ".json",
    ".py",
}


class ValidationError(Exception):
    """Raised when repository validation cannot continue."""


class DuplicateJsonKeyError(ValueError):
    """Raised when a JSON object contains duplicate keys."""


def lexical_absolute(path: Path | str) -> Path:
    """Return an absolute path without resolving symbolic links."""
    return Path(os.path.abspath(os.path.expanduser(os.fspath(path))))


def contains_symlink(path: Path) -> bool:
    """
    Detect an existing symlink in any path component.

    Do not call resolve() before this check: resolve() follows symlinks
    and removes the lexical evidence needed to reject them.
    """
    path = lexical_absolute(path)
    current = Path(path.anchor)

    for component in path.parts[1:]:
        current = current / component

        try:
            mode = current.lstat().st_mode
        except FileNotFoundError:
            return False
        except OSError:
            return True

        if stat.S_ISLNK(mode):
            return True

    return False


def is_inside_root(root: Path, target: Path) -> bool:
    """Check lexical containment without following symlinks."""
    root = lexical_absolute(root)
    target = lexical_absolute(target)

    try:
        target.relative_to(root)
        return True
    except ValueError:
        return False


def safe_path(root: Path, target: Path) -> bool:
    """Ensure a path is inside root and has no symlink components."""
    root = lexical_absolute(root)
    target = lexical_absolute(target)

    if not is_inside_root(root, target):
        return False

    if contains_symlink(root) or contains_symlink(target):
        return False

    try:
        if not root.is_dir():
            return False
    except OSError:
        return False

    return True


def resolve_repository_root(path: Path) -> Path:
    """
    Validate a supplied root before resolving it.

    Reject symlinks in the root path, including symlinked parent
    directories. The returned path is canonical after this check.
    """
    lexical_path = lexical_absolute(path)

    if contains_symlink(lexical_path):
        raise ValidationError(
            f"Repository root contains a symbolic link: {lexical_path}"
        )

    try:
        root_stat = lexical_path.lstat()
    except OSError as exc:
        raise ValidationError(
            f"Cannot inspect repository root: {exc}"
        ) from exc

    if not stat.S_ISDIR(root_stat.st_mode):
        raise ValidationError(
            f"Repository root is not a directory: {lexical_path}"
        )

    try:
        resolved = lexical_path.resolve(strict=True)
    except (OSError, RuntimeError, ValueError) as exc:
        raise ValidationError(
            f"Cannot resolve repository root: {exc}"
        ) from exc

    return resolved


def default_repository_root() -> Path:
    """
    Derive the default repository root from this script's location.

    The script is expected at <repository>/tools/validate_repository.py.
    """
    script_path = lexical_absolute(__file__)

    if contains_symlink(script_path):
        raise ValidationError(
            "The validator script path contains a symbolic link."
        )

    return script_path.parent.parent


def parse_args() -> argparse.Namespace:
    """Parse command-line arguments."""
    try:
        default_root = default_repository_root()
    except ValidationError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise SystemExit(2) from exc

    parser = argparse.ArgumentParser(
        description=(
            "Validate MedOrbits repository structure, "
            "JSON syntax, and Python syntax."
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=default_root,
        help="Repository root directory.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help=(
            "Treat missing recommended files/directories, "
            "scan warnings, and incomplete scans as errors."
        ),
    )

    parser.add_argument(
        "--quiet",
        action="store_true",
        help="Suppress per-file progress output.",
    )

    parser.add_argument(
        "--max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help="Maximum number of JSON and Python files to inspect.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"MedOrbits Repository Health Checker {VERSION}",
    )

    args = parser.parse_args()

    if args.max_files < 1:
        parser.error("--max-files must be at least 1")

    return args


def is_repository_root(root: Path) -> bool:
    """
    Check for repository indicators using lstat().

    A .git directory or .git file is accepted. A .github directory is
    also accepted as an indicator for source archives without Git metadata.
    """
    git_path = root / ".git"
    github_path = root / ".github"

    try:
        git_mode = git_path.lstat().st_mode
    except FileNotFoundError:
        git_mode = None
    except OSError as exc:
        raise ValidationError(
            f"Cannot inspect .git entry: {exc}"
        ) from exc

    try:
        github_mode = github_path.lstat().st_mode
    except FileNotFoundError:
        github_mode = None
    except OSError as exc:
        raise ValidationError(
            f"Cannot inspect .github entry: {exc}"
        ) from exc

    git_valid = (
        git_mode is not None
        and (
            stat.S_ISDIR(git_mode)
            or stat.S_ISREG(git_mode)
        )
    )

    github_valid = (
        github_mode is not None
        and stat.S_ISDIR(github_mode)
    )

    return git_valid or github_valid


def discover_files(
    root: Path,
) -> Iterator[Path]:
    """
    Yield repository JSON and Python files.

    Symlinked directories and files are excluded. Traversal errors
    are raised instead of being silently ignored.
    """
    if not safe_path(root, root):
        raise ValidationError(
            "Repository root is unsafe or contains a symlink."
        )

    def handle_walk_error(error: OSError) -> None:
        raise ValidationError(
            f"Cannot scan directory {error.filename}: {error}"
        )

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=handle_walk_error,
    ):
        current_path = Path(current)

        if not safe_path(root, current_path):
            raise ValidationError(
                f"Unsafe directory encountered: {current_path}"
            )

        kept_directories: list[str] = []

        for directory in sorted(directories):
            candidate = current_path / directory

            if directory in IGNORED_DIRS:
                continue

            if candidate.is_symlink():
                continue

            if not safe_path(root, candidate):
                continue

            try:
                mode = candidate.lstat().st_mode
            except OSError as exc:
                raise ValidationError(
                    f"Cannot inspect directory {candidate}: {exc}"
                ) from exc

            if stat.S_ISDIR(mode):
                kept_directories.append(directory)

        directories[:] = kept_directories

        for filename in sorted(filenames):
            file_path = current_path / filename

            if file_path.suffix.lower() not in SOURCE_SUFFIXES:
                continue

            if file_path.is_symlink():
                continue

            if not safe_path(root, file_path):
                continue

            try:
                mode = file_path.lstat().st_mode
            except OSError as exc:
                raise ValidationError(
                    f"Cannot inspect file {file_path}: {exc}"
                ) from exc

            if stat.S_ISREG(mode):
                yield file_path


def read_regular_file(
    path: Path,
    root: Path,
    max_size: int = MAX_SOURCE_FILE_SIZE,
) -> bytes:
    """
    Read a regular non-symlink file with a size limit.

    O_NOFOLLOW is used where available. This reduces the risk of
    following a symlink at the final path component between checks.
    """
    if not safe_path(root, path):
        raise ValidationError(
            "Path is outside the repository or contains a symlink."
        )

    flags = os.O_RDONLY

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor: int | None = None

    try:
        descriptor = os.open(path, flags)

        file_stat = os.fstat(descriptor)

        if not stat.S_ISREG(file_stat.st_mode):
            raise ValidationError(
                "Path is not a regular file."
            )

        if file_stat.st_size > max_size:
            raise ValidationError(
                f"File exceeds the {max_size // 1024 // 1024} MB size limit."
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            chunk = os.read(
                descriptor,
                min(1024 * 1024, max_size + 1 - total),
            )

            if not chunk:
                break

            chunks.append(chunk)
            total += len(chunk)

            if total > max_size:
                raise ValidationError(
                    f"File exceeds the {max_size // 1024 // 1024} MB size limit."
                )

        return b"".join(chunks)

    except OSError as exc:
        raise ValidationError(
            f"Cannot safely read file: {exc}"
        ) from exc

    finally:
        if descriptor is not None:
            os.close(descriptor)


def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    """Reject duplicate keys instead of silently accepting the last value."""
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise DuplicateJsonKeyError(
                f"Duplicate JSON object key: {key!r}"
            )

        result[key] = value

    return result


def reject_nonstandard_json_constant(value: str) -> None:
    """Reject NaN and Infinity, which are not valid standard JSON values."""
    raise ValueError(
        f"Non-standard JSON numeric constant is not permitted: {value}"
    )


def validate_json(
    path: Path,
    root: Path,
) -> str | None:
    """Validate JSON syntax, duplicate keys, and standard numeric values."""
    try:
        raw = read_regular_file(path, root)

        # UTF-8 BOM is not accepted for JSON files.
        source = raw.decode("utf-8")

        json.loads(
            source,
            object_pairs_hook=reject_duplicate_json_keys,
            parse_constant=reject_nonstandard_json_constant,
        )

    except json.JSONDecodeError as exc:
        return f"line {exc.lineno}, column {exc.colno}: {exc.msg}"

    except (ValidationError, UnicodeError, ValueError) as exc:
        return str(exc)

    return None


def validate_python(
    path: Path,
    root: Path,
    relative: Path,
) -> str | None:
    """Parse Python source without importing or executing it."""
    try:
        raw = read_regular_file(path, root)

        # tokenize.detect_encoding respects Python coding declarations.
        encoding, _ = tokenize.detect_encoding(
            iter(raw.splitlines(keepends=True)).__next__
        )

        source = raw.decode(encoding)

        ast.parse(
            source,
            filename=relative.as_posix(),
        )

    except SyntaxError as exc:
        location = (
            f"line {exc.lineno}"
            if exc.lineno is not None
            else "unknown line"
        )

        if exc.offset is not None:
            location += f", column {exc.offset}"

        return f"{location}: {exc.msg or 'Invalid Python syntax'}"

    except (ValidationError, OSError, UnicodeError, ValueError, LookupError) as exc:
        return str(exc)

    return None


def check_required_paths(
    root: Path,
    strict: bool,
    errors: list[str],
    warnings: list[str],
) -> None:
    """Check recommended files and directories without following symlinks."""
    for relative in REQUIRED_FILES:
        target = root / relative

        if not safe_path(root, target):
            message = (
                f"Missing, invalid, or unsafe recommended file: {relative}"
            )
            (errors if strict else warnings).append(message)
            continue

        try:
            mode = target.lstat().st_mode
        except FileNotFoundError:
            mode = None
        except OSError as exc:
            errors.append(
                f"Cannot inspect required file {relative}: {exc}"
            )
            continue

        if mode is None or not stat.S_ISREG(mode):
            message = f"Missing or invalid recommended file: {relative}"
            (errors if strict else warnings).append(message)

    for relative in REQUIRED_DIRECTORIES:
        target = root / relative

        if not safe_path(root, target):
            message = (
                f"Directory missing, invalid, or unsafe: {relative}"
            )
            (errors if strict else warnings).append(message)
            continue

        try:
            mode = target.lstat().st_mode
        except FileNotFoundError:
            mode = None
        except OSError as exc:
            errors.append(
                f"Cannot inspect required directory {relative}: {exc}"
            )
            continue

        if mode is None or not stat.S_ISDIR(mode):
            message = f"Directory missing or invalid: {relative}"
            (errors if strict else warnings).append(message)


def print_summary(
    root: Path,
    strict: bool,
    discovered_files: int,
    checked_json: int,
    checked_python: int,
    errors: list[str],
    warnings: list[str],
    quiet: bool,
) -> None:
    """Print the final validation summary."""
    print("\n============================================================")
    print("MedOrbits Repository Validation")
    print("============================================================")
    print(f"Version:              {VERSION}")
    print(f"Timestamp:            {datetime.now(timezone.utc).isoformat()}")
    print(f"Repository root:      {root}")
    print(f"Source files scanned: {discovered_files}")
    print(f"JSON files checked:   {checked_json}")
    print(f"Python files checked: {checked_python}")
    print(f"Errors:               {len(errors)}")
    print(f"Warnings:             {len(warnings)}")
    print(f"Strict mode:          {'enabled' if strict else 'disabled'}")
    print("============================================================")

    for warning in warnings:
        print(f"[WARNING] {warning}")

    for error in errors:
        print(f"[ERROR] {error}")

    if errors:
        print("\n[RESULT] FAILED -- correct the reported errors.")
    else:
        print("\n[RESULT] PASSED")

        if warnings:
            print(
                "[NOTE] Warnings remain. Review them before "
                "considering the repository release-ready."
            )

        print(
            "[NOTE] Static checks do not replace application tests, "
            "dependency audits, workflow validation, or deployment checks."
        )


def validate_repository(
    root: Path,
    strict: bool,
    quiet: bool,
    max_files: int,
) -> int:
    """Validate repository files and return the process exit code."""
    try:
        root = resolve_repository_root(root)
    except ValidationError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    if not is_repository_root(root):
        print(
            "ERROR: Repository root not detected. "
            "Expected a .git entry or .github directory.\n"
            f"Path: {root}",
            file=sys.stderr,
        )
        return 2

    errors: list[str] = []
    warnings: list[str] = []

    checked_json = 0
    checked_python = 0
    discovered_files = 0
    truncated = False

    check_required_paths(
        root=root,
        strict=strict,
        errors=errors,
        warnings=warnings,
    )

    try:
        for path in discover_files(root):
            if discovered_files >= max_files:
                truncated = True
                break

            discovered_files += 1
            relative = path.relative_to(root)
            suffix = path.suffix.lower()

            if not quiet:
                print(f"[CHECK] {relative.as_posix()}")

            if suffix == ".json":
                checked_json += 1
                problem = validate_json(path, root)

                if problem:
                    errors.append(
                        f"Invalid JSON: {relative.as_posix()}: {problem}"
                    )

            elif suffix == ".py":
                checked_python += 1
                problem = validate_python(path, root, relative)

                if problem:
                    errors.append(
                        f"Invalid Python: {relative.as_posix()}: {problem}"
                    )

    except ValidationError as exc:
        print(
            f"ERROR: Repository scan could not complete: {exc}",
            file=sys.stderr,
        )
        return 2

    if truncated:
        message = (
            f"File scan limit reached ({max_files}). "
            "Some source files may not have been checked."
        )

        if strict:
            errors.append(message)
        else:
            warnings.append(message)

    print_summary(
        root=root,
        strict=strict,
        discovered_files=discovered_files,
        checked_json=checked_json,
        checked_python=checked_python,
        errors=errors,
        warnings=warnings,
        quiet=quiet,
    )

    return 1 if errors else 0


def main() -> int:
    """Application entry point."""
    args = parse_args()

    return validate_repository(
        root=args.root,
        strict=args.strict,
        quiet=args.quiet,
        max_files=args.max_files,
    )


if __name__ == "__main__":
    raise SystemExit(main())
