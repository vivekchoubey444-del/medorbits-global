#!/usr/bin/env python3

# =============================================================================
# MEDORBITS LOCAL AGENT
# File: local-agent/tools/compatible_share.py
# Version: 1.3.0
#
# Runtime:
#     Python 3.10+
#     Dependencies: Python standard library only.
#
# PURPOSE
#     Reusable, security-conscious shared utilities.
#
# FEATURES
#     - Repository-root-confined path validation.
#     - Symbolic-link rejection.
#     - Bounded UTF-8 file reads.
#     - Strict JSON parsing.
#     - Duplicate JSON key detection.
#     - Atomic UTF-8 and JSON writes.
#     - Structured operation results.
#
# SECURITY
#     - Rejects paths outside an optional permitted root.
#     - Rejects symbolic links in protected path components.
#     - Rejects non-regular files.
#     - Does not overwrite existing files unless explicitly requested.
#     - Uses bounded reads and strict JSON serialization.
#     - Does not execute commands or install packages.
#
# LIMITATIONS
#     Path checks reduce common filesystem risks but cannot completely
#     eliminate time-of-check/time-of-use races on all platforms.
# =============================================================================

from __future__ import annotations

import json
import os
import stat
import tempfile

from pathlib import Path
from typing import Any


# =============================================================================
# VERSION AND DEFAULTS
# =============================================================================

__version__ = “1.3.0”

DEFAULT_MAX_BYTES = 5_000_000
DEFAULT_JSON_INDENT = 2
DEFAULT_READ_CHUNK_SIZE = 65_536


# =============================================================================
# EXCEPTIONS
# =============================================================================

class CompatibilityError(Exception):
    “””Raised when a shared utility operation cannot be completed safely.”””


# =============================================================================
# VALIDATION HELPERS
# =============================================================================

def _validate_max_bytes(max_bytes: int) -> None:
    “””Validate a file-size limit.”””

    if isinstance(max_bytes, bool) or not isinstance(max_bytes, int):
        raise TypeError(“max_bytes must be an integer”)

    if max_bytes < 0:
        raise ValueError(“max_bytes must be non-negative”)


def _validate_root(root: str | Path) -> Path:
    “””Resolve and validate an existing permitted directory.”””

    try:
        supplied = Path(root).expanduser()

        if supplied.is_symlink():
            raise CompatibilityError(
                f”Symbolic-link root is not permitted: {supplied}”
            )

        allowed_root = supplied.resolve(strict=True)

        if not allowed_root.is_dir():
            raise CompatibilityError(
                f”Permitted root is not a directory: {allowed_root}”
            )

        return allowed_root

    except CompatibilityError:
        raise
    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise CompatibilityError(
            f”Cannot resolve permitted root: {root}”
        ) from exc


def _absolute_path(
    path: str | Path,
    root: Path | None = None,
) -> Path:
    “””
    Convert a supplied path to an absolute lexical path.

    This intentionally does not resolve symbolic links. Symbolic-link
    inspection must happen before canonical path resolution.
    “””

    try:
        supplied = Path(path).expanduser()

        if not supplied.is_absolute():
            base = root if root is not None else Path.cwd()
            supplied = base / supplied

        return Path(os.path.abspath(os.fspath(supplied)))

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise CompatibilityError(
            f”Invalid filesystem path: {path}”
        ) from exc


def _ensure_within_root(
    target: Path,
    root: Path,
) -> None:
    “””Ensure a lexical path is contained within the permitted root.”””

    try:
        target.relative_to(root)
    except ValueError as exc:
        raise CompatibilityError(
            f”Path is outside the permitted root: {target}”
        ) from exc


def _reject_symlink_components(
    target: Path,
    root: Path | None = None,
) -> None:
    “””
    Reject existing symbolic-link components.

    With a permitted root, inspect every component below that root.
    Without a permitted root, inspect from the filesystem anchor.
    “””

    if root is not None:
        _ensure_within_root(target, root)

        current = root
        components = target.relative_to(root).parts

        if current.is_symlink():
            raise CompatibilityError(
                f”Symbolic-link root is not permitted: {current}”
            )

    else:
        current = Path(target.anchor)
        components = target.parts[1:]

    for component in components:
        current = current / component

        try:
            metadata = current.lstat()

        except FileNotFoundError:
            # Missing components are permitted during path validation.
            continue

        except OSError as exc:
            raise CompatibilityError(
                f”Cannot inspect path component {current}: {exc}”
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise CompatibilityError(
                f”Symbolic-link paths are not permitted: {current}”
            )


def _resolve_for_operation(
    path: str | Path,
    root: str | Path | None,
) -> tuple[Path, Path | None]:
    “””
    Resolve a path after inspecting its original lexical components.

    This avoids resolving through an existing symlink before detecting it.
    “””

    allowed_root = _validate_root(root) if root is not None else None

    target = _absolute_path(path, allowed_root)

    if allowed_root is not None:
        _ensure_within_root(target, allowed_root)

    _reject_symlink_components(target, allowed_root)

    try:
        resolved = target.resolve(strict=False)

    except (OSError, RuntimeError, ValueError) as exc:
        raise CompatibilityError(
            f”Cannot resolve filesystem path: {target}”
        ) from exc

    if allowed_root is not None:
        try:
            resolved.relative_to(allowed_root)
        except ValueError as exc:
            raise CompatibilityError(
                f”Resolved path is outside permitted root: {resolved}”
            ) from exc

    return resolved, allowed_root


def validate_path(
    path: str | Path,
    root: str | Path | None = None,
) -> Path:
    “””
    Validate and return an absolute canonical path.

    This function does not perform a file operation and cannot guarantee
    that the filesystem remains unchanged after it returns.
    “””

    target, allowed_root = _resolve_for_operation(path, root)

    _reject_symlink_components(target, allowed_root)

    return target


# =============================================================================
# STRICT JSON HELPERS
# =============================================================================

def _reject_json_constant(value: str) -> None:
    “””Reject non-standard JSON constants.”””

    raise ValueError(
        f”Non-standard JSON constant is not allowed: {value}”
    )


def _reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate keys in JSON objects.”””

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON object key: {key!r}”
            )

        result[key] = value

    return result


# =============================================================================
# FILE READING
# =============================================================================

def read_text(
    path: str | Path,
    *,
    root: str | Path | None = None,
    max_bytes: int = DEFAULT_MAX_BYTES,
) -> str:
    “””
    Read a regular UTF-8 file with a strict byte limit.

    Uses O_NOFOLLOW where supported to reject a final-component symlink
    at open time.
    “””

    _validate_max_bytes(max_bytes)

    target, allowed_root = _resolve_for_operation(path, root)

    flags = os.O_RDONLY

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor: int | None = None

    try:
        descriptor = os.open(target, flags)

        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise CompatibilityError(
                f”Target is not a regular file: {target}”
            )

        if metadata.st_size > max_bytes:
            raise CompatibilityError(
                f”File exceeds the configured size limit: {target}”
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            remaining = max_bytes - total

            chunk = os.read(
                descriptor,
                min(DEFAULT_READ_CHUNK_SIZE, remaining + 1),
            )

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise CompatibilityError(
                    f”File exceeds the configured size limit: {target}”
                )

            chunks.append(chunk)

        data = b””.join(chunks)

    except CompatibilityError:
        raise

    except OSError as exc:
        raise CompatibilityError(
            f”Cannot read {target}: {exc}”
        ) from exc

    finally:
        if descriptor is not None:
            os.close(descriptor)

    _reject_symlink_components(target, allowed_root)

    try:
        return data.decode(“utf-8”, errors=“strict”)

    except UnicodeDecodeError as exc:
        raise CompatibilityError(
            f”File is not valid UTF-8: {target}”
        ) from exc


def read_json(
    path: str | Path,
    *,
    root: str | Path | None = None,
    max_bytes: int = DEFAULT_MAX_BYTES,
) -> Any:
    “””Read and parse strict UTF-8 JSON.”””

    content = read_text(
        path,
        root=root,
        max_bytes=max_bytes,
    )

    try:
        return json.loads(
            content,
            parse_constant=_reject_json_constant,
            object_pairs_hook=_reject_duplicate_keys,
        )

    except json.JSONDecodeError as exc:
        raise CompatibilityError(
            f”Invalid JSON in {path}, “
            f”line {exc.lineno}, “
            f”column {exc.colno}: {exc.msg}”
        ) from exc

    except ValueError as exc:
        raise CompatibilityError(
            f”Invalid JSON value in {path}: {exc}”
        ) from exc


# =============================================================================
# ATOMIC FILE WRITING
# =============================================================================

def write_text_atomic(
    path: str | Path,
    content: str,
    *,
    root: str | Path | None = None,
    overwrite: bool = False,
    create_directories: bool = False,
    max_bytes: int = DEFAULT_MAX_BYTES,
) -> Path:
    “””
    Atomically write UTF-8 text.

    overwrite=False:
        Create the target only if it does not already exist.

    overwrite=True:
        Atomically replace an existing regular file.

    Temporary files are created in the destination directory so the
    final operation stays on the same filesystem.
    “””

    if not isinstance(content, str):
        raise TypeError(“content must be a string”)

    if not isinstance(overwrite, bool):
        raise TypeError(“overwrite must be a boolean”)

    if not isinstance(create_directories, bool):
        raise TypeError(“create_directories must be a boolean”)

    _validate_max_bytes(max_bytes)

    try:
        encoded = content.encode(“utf-8”, errors=“strict”)

    except UnicodeEncodeError as exc:
        raise CompatibilityError(
            “Content cannot be encoded as UTF-8”
        ) from exc

    if len(encoded) > max_bytes:
        raise CompatibilityError(
            f”Content exceeds configured size limit: {max_bytes} bytes”
        )

    target, allowed_root = _resolve_for_operation(path, root)

    if target == target.parent:
        raise CompatibilityError(
            “Filesystem root cannot be used as a file target”
        )

    if target.exists() and target.is_dir():
        raise CompatibilityError(
            f”Target is a directory: {target}”
        )

    if not target.parent.exists():
        if not create_directories:
            raise CompatibilityError(
                f”Parent directory does not exist: {target.parent}”
            )

        try:
            target.parent.mkdir(
                parents=True,
                exist_ok=True,
            )

        except OSError as exc:
            raise CompatibilityError(
                f”Cannot create parent directory {target.parent}: {exc}”
            ) from exc

    _reject_symlink_components(target, allowed_root)

    if not target.parent.is_dir():
        raise CompatibilityError(
            f”Parent path is not a directory: {target.parent}”
        )

    temporary_name: str | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“wb”,
            dir=target.parent,
            prefix=f”.{target.name}.”,
            suffix=“.tmp”,
            delete=False,
        ) as stream:

            temporary_name = stream.name

            stream.write(encoded)
            stream.flush()
            os.fsync(stream.fileno())

        _reject_symlink_components(target, allowed_root)

        if target.exists():
            metadata = target.lstat()

            if stat.S_ISLNK(metadata.st_mode):
                raise CompatibilityError(
                    f”Symbolic-link target is not permitted: {target}”
                )

            if not stat.S_ISREG(metadata.st_mode):
                raise CompatibilityError(
                    f”Target is not a regular file: {target}”
                )

            if not overwrite:
                raise CompatibilityError(
                    f”Target already exists; explicit overwrite required: {target}”
                )

        elif target.is_symlink():
            raise CompatibilityError(
                f”Symbolic-link target is not permitted: {target}”
            )

        if overwrite:
            os.replace(
                temporary_name,
                target,
            )

            temporary_name = None

        else:
            # Atomic create-if-absent.
            # A concurrent existing target causes the operation to fail.
            os.link(
                temporary_name,
                target,
            )

            os.unlink(temporary_name)
            temporary_name = None

        return target

    except CompatibilityError:
        raise

    except OSError as exc:
        raise CompatibilityError(
            f”Cannot write {target}: {exc}”
        ) from exc

    finally:
        if temporary_name is not None:
            try:
                Path(temporary_name).unlink(missing_ok=True)
            except OSError:
                pass


def write_json_atomic(
    path: str | Path,
    data: Any,
    *,
    root: str | Path | None = None,
    indent: int = DEFAULT_JSON_INDENT,
    overwrite: bool = False,
    create_directories: bool = False,
    max_bytes: int = DEFAULT_MAX_BYTES,
) -> Path:
    “””Serialize strict JSON and atomically write it to disk.”””

    if isinstance(indent, bool) or not isinstance(indent, int) or indent < 0:
        raise ValueError(
            “indent must be a non-negative integer”
        )

    try:
        content = json.dumps(
            data,
            ensure_ascii=False,
            indent=indent,
            allow_nan=False,
        ) + “\n”

    except (TypeError, ValueError, RecursionError) as exc:
        raise CompatibilityError(
            f”Data cannot be serialized as strict JSON: {exc}”
        ) from exc

    return write_text_atomic(
        path,
        content,
        root=root,
        overwrite=overwrite,
        create_directories=create_directories,
        max_bytes=max_bytes,
    )


# =============================================================================
# STRUCTURED OPERATION RESULTS
# =============================================================================

def operation_result(
    success: bool,
    message: str,
    **details: Any,
) -> dict[str, Any]:
    “””Create a consistent machine-readable operation result.”””

    if not isinstance(success, bool):
        raise TypeError(“success must be a boolean”)

    if not isinstance(message, str):
        raise TypeError(“message must be a string”)

    return {
        “success”: success,
        “message”: message,
        “details”: details,
    }


# =============================================================================
# STANDALONE DIAGNOSTIC
# =============================================================================

def main() -> int:
    “””Display utility information without modifying the filesystem.”””

    print(“MedOrbits Local Agent - Compatible Shared Utilities”)
    print(f”Version: {__version__}”)
    print(“Python compatibility: 3.10+”)
    print(“Dependency requirement: Standard library only”)
    print(“Path validation: Available”)
    print(“Bounded UTF-8 reads: Available”)
    print(“Strict JSON parsing: Available”)
    print(“Atomic UTF-8 writes: Available”)
    print(“Atomic JSON writes: Available”)
    print(“Structured operation results: Available”)

    return 0


# =============================================================================
# PUBLIC API
# =============================================================================

__all__ = [
    “__version__”,
    “DEFAULT_MAX_BYTES”,
    “DEFAULT_JSON_INDENT”,
    “DEFAULT_READ_CHUNK_SIZE”,
    “CompatibilityError”,
    “validate_path”,
    “read_text”,
    “read_json”,
    “write_text_atomic”,
    “write_json_atomic”,
    “operation_result”,
    “main”,
]


if __name__ == “__main__”:
    raise SystemExit(main())
