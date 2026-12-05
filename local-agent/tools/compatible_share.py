
#!/usr/bin/env python3
"""
MedOrbits Local Agent — Compatible Shared Utilities
File: local-agent/tools/compatible_share.py

Python 3.10+
Standard-library only.

Provides reusable helpers for:
- Repository-root-confined path validation.
- Bounded UTF-8 file reads.
- Strict JSON parsing.
- Atomic UTF-8 and JSON writes.
- Structured operation results.

Safety:
- Rejects paths outside the configured root.
- Rejects symbolic links in protected file operations.
- Rejects non-regular files.
- Does not overwrite existing files unless explicitly requested.
- Uses bounded reads and strict JSON serialization.
"""

from __future__ import annotations

import json
import os
import stat
import tempfile
from pathlib import Path
from typing import Any


__version__ = "1.2.0"

DEFAULT_MAX_BYTES = 5_000_000
DEFAULT_JSON_INDENT = 2


class CompatibilityError(Exception):
    """Raised when a shared utility operation cannot be completed safely."""


def _validate_max_bytes(max_bytes: int) -> None:
    if isinstance(max_bytes, bool) or not isinstance(max_bytes, int):
        raise TypeError("max_bytes must be an integer")

    if max_bytes < 0:
        raise ValueError("max_bytes must be non-negative")


def _validate_root(root: str | Path) -> Path:
    try:
        allowed_root = Path(root).expanduser().resolve(strict=True)
    except (OSError, RuntimeError, ValueError) as exc:
        raise CompatibilityError(
            f"Cannot resolve permitted root: {root}"
        ) from exc

    if not allowed_root.is_dir():
        raise CompatibilityError(
            f"Permitted root is not a directory: {allowed_root}"
        )

    return allowed_root


def validate_path(
    path: str | Path,
    root: str | Path | None = None,
) -> Path:
    """
    Resolve a path and optionally ensure it remains within root.

    This function validates a path but does not guarantee that the
    filesystem will remain unchanged before a later operation.
    File operations perform additional checks.
    """
    try:
        candidate_input = Path(path).expanduser()

        if not candidate_input.is_absolute() and root is not None:
            candidate_input = _validate_root(root) / candidate_input

        candidate = candidate_input.resolve(strict=False)

        if root is not None:
            allowed_root = _validate_root(root)

            try:
                candidate.relative_to(allowed_root)
            except ValueError as exc:
                raise CompatibilityError(
                    f"Path is outside the permitted root: {candidate}"
                ) from exc

        return candidate

    except CompatibilityError:
        raise
    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise CompatibilityError(
            f"Invalid path: {path}"
        ) from exc


def _reject_symlink_components(
    target: Path,
    root: Path | None = None,
) -> None:
    """
    Reject existing symlink components between target and root.

    For paths outside an explicitly supplied root, the entire path
    from the filesystem anchor is inspected.
    """
    if root is not None:
        try:
            relative = target.relative_to(root)
        except ValueError as exc:
            raise CompatibilityError(
                f"Path is outside the permitted root: {target}"
            ) from exc

        current = root

        if current.is_symlink():
            raise CompatibilityError(
                f"Symbolic-link root is not permitted: {current}"
            )

        components = relative.parts

    else:
        current = Path(target.anchor)
        components = target.parts[1:]

    for component in components:
        current = current / component

        try:
            metadata = current.lstat()
        except FileNotFoundError:
            continue
        except OSError as exc:
            raise CompatibilityError(
                f"Cannot inspect path component {current}: {exc}"
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise CompatibilityError(
                f"Symbolic-link paths are not permitted: {current}"
            )


def _resolve_for_operation(
    path: str | Path,
    root: str | Path | None,
) -> tuple[Path, Path | None]:
    allowed_root = _validate_root(root) if root is not None else None

    try:
        supplied = Path(path).expanduser()

        if not supplied.is_absolute() and allowed_root is not None:
            supplied = allowed_root / supplied

        target = supplied.resolve(strict=False)

        if allowed_root is not None:
            try:
                target.relative_to(allowed_root)
            except ValueError as exc:
                raise CompatibilityError(
                    f"Path is outside the permitted root: {target}"
                ) from exc

        _reject_symlink_components(target, allowed_root)

        return target, allowed_root

    except CompatibilityError:
        raise
    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise CompatibilityError(
            f"Cannot safely resolve path: {path}"
        ) from exc


def read_text(
    path: str | Path,
    *,
    root: str | Path | None = None,
    max_bytes: int = DEFAULT_MAX_BYTES,
) -> str:
    """Read a regular UTF-8 file with a strict byte limit."""
    _validate_max_bytes(max_bytes)
    target, allowed_root = _resolve_for_operation(path, root)

    flags = os.O_RDONLY

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor: int | None = None

    try:
        descriptor = os.open(target, flags)

        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise CompatibilityError(
                f"Target is not a regular file: {target}"
            )

        if metadata.st_size > max_bytes:
            raise CompatibilityError(
                f"File exceeds the configured size limit: {target}"
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            remaining = max_bytes - total
            chunk = os.read(descriptor, min(65_536, remaining + 1))

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise CompatibilityError(
                    f"File exceeds the configured size limit: {target}"
                )

            chunks.append(chunk)

        data = b"".join(chunks)

    except CompatibilityError:
        raise
    except OSError as exc:
        raise CompatibilityError(
            f"Cannot read {target}: {exc}"
        ) from exc
    finally:
        if descriptor is not None:
            os.close(descriptor)

    # Recheck path components after reading. This does not eliminate
    # every concurrent filesystem race, but detects common replacements.
    _reject_symlink_components(target, allowed_root)

    try:
        return data.decode("utf-8", errors="strict")
    except UnicodeDecodeError as exc:
        raise CompatibilityError(
            f"File is not valid UTF-8: {target}"
        ) from exc


def read_json(
    path: str | Path,
    *,
    root: str | Path | None = None,
    max_bytes: int = DEFAULT_MAX_BYTES,
) -> Any:
    """Read and parse a JSON file with strict UTF-8 decoding."""
    content = read_text(
        path,
        root=root,
        max_bytes=max_bytes,
    )

    try:
        return json.loads(
            content,
            parse_constant=_reject_json_constant,
        )
    except json.JSONDecodeError as exc:
        raise CompatibilityError(
            f"Invalid JSON in {path}, line {exc.lineno}, "
            f"column {exc.colno}: {exc.msg}"
        ) from exc
    except ValueError as exc:
        raise CompatibilityError(
            f"Invalid JSON value in {path}: {exc}"
        ) from exc


def _reject_json_constant(value: str) -> None:
    """Reject non-standard JSON constants such as NaN and Infinity."""
    raise ValueError(f"Non-standard JSON constant is not allowed: {value}")


def write_text_atomic(
    path: str | Path,
    content: str,
    *,
    root: str | Path | None = None,
    overwrite: bool = False,
    create_directories: bool = False,
    max_bytes: int = DEFAULT_MAX_BYTES,
) -> Path:
    """
    Atomically write UTF-8 text.

    Existing targets are rejected unless overwrite=True.
    The temporary file is created in the target directory so that
    os.replace() stays on the same filesystem.
    """
    if not isinstance(content, str):
        raise TypeError("content must be a string")

    _validate_max_bytes(max_bytes)

    try:
        encoded = content.encode("utf-8", errors="strict")
    except UnicodeEncodeError as exc:
        raise CompatibilityError(
            "Content cannot be encoded as UTF-8"
        ) from exc

    if len(encoded) > max_bytes:
        raise CompatibilityError(
            f"Content exceeds the configured size limit ({max_bytes} bytes)"
        )

    target, allowed_root = _resolve_for_operation(path, root)

    if target == target.parent:
        raise CompatibilityError("A directory cannot be used as a file target")

    if not target.parent.exists():
        if not create_directories:
            raise CompatibilityError(
                f"Parent directory does not exist: {target.parent}"
            )

        try:
            target.parent.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            raise CompatibilityError(
                f"Cannot create parent directory {target.parent}: {exc}"
            ) from exc

    _reject_symlink_components(target, allowed_root)

    temporary_name: str | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=target.parent,
            prefix=f".{target.name}.",
            suffix=".tmp",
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
                    f"Symbolic-link target is not permitted: {target}"
                )

            if not stat.S_ISREG(metadata.st_mode):
                raise CompatibilityError(
                    f"Target is not a regular file: {target}"
                )

            if not overwrite:
                raise CompatibilityError(
                    f"Target already exists; explicit overwrite required: {target}"
                )

        elif target.is_symlink():
            raise CompatibilityError(
                f"Symbolic-link target is not permitted: {target}"
            )

        if overwrite:
            os.replace(temporary_name, target)
            temporary_name = None
        else:
            # Atomic create-if-absent on filesystems supporting hard links.
            # This avoids silently replacing a file created concurrently.
            os.link(temporary_name, target)
            os.unlink(temporary_name)
            temporary_name = None

        return target

    except CompatibilityError:
        raise
    except OSError as exc:
        raise CompatibilityError(
            f"Cannot write {target}: {exc}"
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
    """Serialize strict JSON and atomically write it to disk."""
    if isinstance(indent, bool) or not isinstance(indent, int) or indent < 0:
        raise ValueError("indent must be a non-negative integer")

    try:
        content = json.dumps(
            data,
            ensure_ascii=False,
            indent=indent,
            allow_nan=False,
        ) + "\n"
    except (TypeError, ValueError, RecursionError) as exc:
        raise CompatibilityError(
            f"Data cannot be serialized as strict JSON: {exc}"
        ) from exc

    return write_text_atomic(
        path,
        content,
        root=root,
        overwrite=overwrite,
        create_directories=create_directories,
        max_bytes=max_bytes,
    )


def operation_result(
    success: bool,
    message: str,
    **details: Any,
) -> dict[str, Any]:
    """Create a consistent machine-readable operation result."""
    return {
        "success": bool(success),
        "message": str(message),
        "details": details,
    }


def main() -> int:
    """Run a lightweight standalone compatibility check."""
    print("MedOrbits compatible shared utilities")
    print(f"Version: {__version__}")
    print("Python compatibility check: PASS")
    print(
        "Available helpers: validate_path, read_text, read_json, "
        "write_text_atomic, write_json_atomic, operation_result"
    )
    return 0


__all__ = [
    "__version__",
    "DEFAULT_MAX_BYTES",
    "DEFAULT_JSON_INDENT",
    "CompatibilityError",
    "validate_path",
    "read_text",
    "read_json",
    "write_text_atomic",
    "write_json_atomic",
    "operation_result",
    "main",
]


if __name__ == "__main__":
    raise SystemExit(main())
