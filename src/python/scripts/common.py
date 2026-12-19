#!/usr/bin/env python3
“””
MedOrbits Global — Shared Python Utilities
============================================

Central utility module for:
- Logging configuration.
- Project root discovery.
- Safe path resolution.
- File and directory validation.
- SHA-256 hashing.
- Atomic file writing.
- JSON loading and saving.
- Environment variable handling.
- Sensitive information redaction.
- Subprocess execution.
- Runtime version comparison.
- File size formatting.
- UTC timestamps.
- Common CLI helpers.

Python: 3.9+
Dependencies: Python standard library only.

Import:
    from src.python.scripts.common import (
        configure_logging,
        resolve_project_path,
        sha256_file,
        load_json,
        save_json,
    )
“””

from __future__ import annotations

import fnmatch
import hashlib
import json
import logging
import os
import platform
import re
import shutil
import stat
import subprocess
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


APP_NAME = “MedOrbits Global”
VERSION = “1.0.0”

DEFAULT_ENCODING = “utf-8”
DEFAULT_CHUNK_SIZE = 1024 * 1024
DEFAULT_COMMAND_TIMEOUT = 30

LOGGER_NAME = “medorbits”

SENSITIVE_KEY_PATTERN = re.compile(
    r”(?i)”
    r”(password|passwd|secret|token|api[_-]?key|”
    r”authorization|credential|private[_-]?key)”
)

SECRET_VALUE_PATTERNS = (
    re.compile(
        r”(?i)(Bearer\s+)[A-Za-z0-9._~+/=-]+”
    ),
    re.compile(
        r”(?i)(password|passwd|secret|token|api[_-]?key)”
        r”(\s*[=:]\s*)”
        r”([‘\”]?)[^\s,’\”;]+”
    ),
)


class MedOrbitsError(Exception):
    “””Base exception for shared MedOrbits utilities.”””


class PathValidationError(MedOrbitsError):
    “””Raised when a path fails validation.”””


class FileOperationError(MedOrbitsError):
    “””Raised when a file operation fails.”””


class ConfigurationError(MedOrbitsError):
    “””Raised when configuration data is invalid.”””


class CommandExecutionError(MedOrbitsError):
    “””Raised when a subprocess command fails.”””


def utc_now() -> datetime:
    “””Return the current timezone-aware UTC datetime.”””

    return datetime.now(timezone.utc)


def utc_timestamp() -> str:
    “””Return an ISO 8601 UTC timestamp.”””

    return utc_now().isoformat()


def timestamp_for_filename() -> str:
    “””Return a filesystem-friendly UTC timestamp.”””

    return utc_now().strftime(“%Y%m%dT%H%M%SZ”)


def get_logger(
    name: str = LOGGER_NAME,
) -> logging.Logger:
    “””Return a named logger.”””

    return logging.getLogger(name)


def configure_logging(
    level: int = logging.INFO,
    verbose: bool = False,
    log_file: Optional[Path] = None,
    logger_name: str = LOGGER_NAME,
) -> logging.Logger:
    “””
    Configure console logging and optional file logging.

    Existing handlers are preserved to avoid disrupting other modules.
    “””

    logger = logging.getLogger(logger_name)

    logger.setLevel(
        logging.DEBUG if verbose else level
    )

    logger.propagate = False

    if not logger.handlers:
        console_handler = logging.StreamHandler(sys.stderr)

        console_handler.setFormatter(
            logging.Formatter(
                “%(asctime)s | %(levelname)s | %(name)s | %(message)s”,
                datefmt=“%Y-%m-%d %H:%M:%S”,
            )
        )

        logger.addHandler(console_handler)

    if log_file is not None:
        log_path = Path(log_file).expanduser().resolve(
            strict=False
        )

        log_path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        existing = any(
            isinstance(handler, logging.FileHandler)
            and Path(handler.baseFilename) == log_path
            for handler in logger.handlers
        )

        if not existing:
            file_handler = logging.FileHandler(
                log_path,
                encoding=DEFAULT_ENCODING,
            )

            file_handler.setFormatter(
                logging.Formatter(
                    “%(asctime)s | %(levelname)s | %(name)s | %(message)s”
                )
            )

            logger.addHandler(file_handler)

    return logger


def find_project_root(
    start: Optional[Path] = None,
    markers: Sequence[str] = (
        “.git”,
        “package.json”,
        “pyproject.toml”,
    ),
) -> Path:
    “””
    Discover a project root using marker files or directories.

    Returns the first ancestor containing at least one marker.
    “””

    current = Path(
        start or Path(__file__)
    ).expanduser().resolve(strict=True)

    if current.is_file():
        current = current.parent

    for candidate in (current, *current.parents):
        if any((candidate / marker).exists() for marker in markers):
            return candidate

    raise PathValidationError(
        “Unable to locate project root using configured markers.”
    )


def is_within_directory(
    path: Path,
    root: Path,
) -> bool:
    “””Return True when path is contained within root.”””

    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def resolve_project_path(
    root: Path,
    value: str | Path,
    must_exist: bool = False,
    allow_symlinks: bool = False,
) -> Path:
    “””
    Resolve a path while preventing directory traversal outside root.

    This function validates a resolved path. For security-sensitive file
    operations, use no-follow file opening and revalidate immediately
    before accessing the file.
    “””

    project_root = Path(root).expanduser().resolve(strict=True)

    if not project_root.is_dir():
        raise PathValidationError(
            “Project root must be a directory.”
        )

    candidate = Path(value).expanduser()

    if not candidate.is_absolute():
        candidate = project_root / candidate

    if not allow_symlinks:
        current = candidate

        while current != project_root and current != current.parent:
            if current.is_symlink():
                raise PathValidationError(
                    f”Symbolic links are not permitted: {current}”
                )

            current = current.parent

    try:
        resolved = candidate.resolve(strict=must_exist)
    except OSError as exc:
        raise PathValidationError(
            f”Unable to resolve path: {candidate}: {exc}”
        ) from exc

    if not is_within_directory(resolved, project_root):
        raise PathValidationError(
            f”Path escapes project root: {value}”
        )

    return resolved


def validate_regular_file(
    path: Path,
    allow_empty: bool = True,
) -> Path:
    “””Validate that a path points to a regular non-symlink file.”””

    path = Path(path)

    if path.is_symlink():
        raise PathValidationError(
            f”Symbolic link is not permitted: {path}”
        )

    try:
        metadata = path.stat(follow_symlinks=False)
    except OSError as exc:
        raise PathValidationError(
            f”Cannot inspect file: {path}: {exc}”
        ) from exc

    if not stat.S_ISREG(metadata.st_mode):
        raise PathValidationError(
            f”Path is not a regular file: {path}”
        )

    if not allow_empty and metadata.st_size == 0:
        raise PathValidationError(
            f”File must not be empty: {path}”
        )

    return path


def validate_directory(
    path: Path,
    create: bool = False,
) -> Path:
    “””Validate a directory and optionally create it.”””

    path = Path(path).expanduser()

    if path.is_symlink():
        raise PathValidationError(
            f”Symbolic-link directory is not permitted: {path}”
        )

    if create:
        path.mkdir(parents=True, exist_ok=True)

    if not path.is_dir():
        raise PathValidationError(
            f”Directory does not exist: {path}”
        )

    return path.resolve(strict=True)


def sha256_file(
    path: Path,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
) -> str:
    “””Calculate a file’s SHA-256 checksum using bounded memory.”””

    if chunk_size < 1:
        raise ValueError(“chunk_size must be positive.”)

    path = validate_regular_file(Path(path))

    flags = os.O_RDONLY

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    try:
        descriptor = os.open(str(path), flags)
    except OSError as exc:
        raise FileOperationError(
            f”Unable to open file: {path}: {exc}”
        ) from exc

    digest = hashlib.sha256()

    try:
        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise FileOperationError(
                f”Not a regular file: {path}”
            )

        with os.fdopen(
            descriptor,
            “rb”,
            closefd=False,
        ) as handle:
            while True:
                chunk = handle.read(chunk_size)

                if not chunk:
                    break

                digest.update(chunk)

    finally:
        os.close(descriptor)

    return digest.hexdigest()


def sha256_text(
    value: str,
    encoding: str = DEFAULT_ENCODING,
) -> str:
    “””Calculate SHA-256 for a string.”””

    return hashlib.sha256(
        value.encode(encoding)
    ).hexdigest()


def file_size(path: Path) -> int:
    “””Return regular file size in bytes.”””

    path = validate_regular_file(Path(path))
    return path.stat(follow_symlinks=False).st_size


def format_bytes(size: int) -> str:
    “””Format bytes using human-readable units.”””

    if size < 0:
        raise ValueError(“Size cannot be negative.”)

    units = (
        “B”,
        “KB”,
        “MB”,
        “GB”,
        “TB”,
        “PB”,
    )

    value = float(size)

    for unit in units:
        if value < 1024 or unit == units[-1]:
            return f”{value:.2f} {unit}”

        value /= 1024

    return f”{value:.2f} PB”


def matches_patterns(
    value: str,
    patterns: Sequence[str],
) -> bool:
    “””Match a string against glob-style patterns.”””

    normalized = value.replace(“\\”, “/“)

    return any(
        fnmatch.fnmatch(normalized, pattern.replace(“\\”, “/“))
        for pattern in patterns
    )


def redact_secrets(
    value: Any,
    replacement: str = “[REDACTED]”,
) -> Any:
    “””
    Recursively redact sensitive values.

    Dictionary keys matching sensitive-key patterns have their values
    replaced. String values are also checked for common credential formats.
    “””

    if isinstance(value, dict):
        result = {}

        for key, item in value.items():
            if SENSITIVE_KEY_PATTERN.search(str(key)):
                result[key] = replacement
            else:
                result[key] = redact_secrets(
                    item,
                    replacement=replacement,
                )

        return result

    if isinstance(value, list):
        return [
            redact_secrets(item, replacement)
            for item in value
        ]

    if isinstance(value, tuple):
        return tuple(
            redact_secrets(item, replacement)
            for item in value
        )

    if isinstance(value, str):
        redacted = value

        for pattern in SECRET_VALUE_PATTERNS:
            redacted = pattern.sub(
                lambda match: (
                    match.group(1)
                    + replacement
                )
                if match.lastindex == 1
                else (
                    match.group(1)
                    + match.group(2)
                    + replacement
                ),
                redacted,
            )

        return redacted

    return value


def load_json(
    path: Path,
    default: Any = None,
    strict: bool = True,
    max_bytes: int = 20 * 1024 * 1024,
) -> Any:
    “””
    Load JSON from a regular file.

    In strict mode, invalid JSON raises ConfigurationError.
    In non-strict mode, the provided default is returned.
    “””

    try:
        path = validate_regular_file(Path(path))

        metadata = path.stat(follow_symlinks=False)

        if metadata.st_size > max_bytes:
            raise ConfigurationError(
                f”JSON file exceeds size limit: {path}”
            )

        with path.open(
            “r”,
            encoding=DEFAULT_ENCODING,
        ) as handle:
            return json.load(handle)

    except (
        OSError,
        UnicodeDecodeError,
        json.JSONDecodeError,
        PathValidationError,
        ConfigurationError,
    ) as exc:
        if strict:
            raise ConfigurationError(
                f”Unable to load JSON from {path}: {exc}”
            ) from exc

        return default


def save_json(
    path: Path,
    data: Any,
    indent: int = 2,
    ensure_ascii: bool = False,
    create_parent: bool = True,
) -> Path:
    “””Save JSON using a temporary file and atomic replacement.”””

    path = Path(path).expanduser()

    if path.is_symlink():
        raise FileOperationError(
            f”Refusing to overwrite symbolic link: {path}”
        )

    parent = path.parent

    if create_parent:
        parent.mkdir(parents=True, exist_ok=True)

    if not parent.is_dir():
        raise FileOperationError(
            f”Output directory does not exist: {parent}”
        )

    if path.exists() and not path.is_file():
        raise FileOperationError(
            f”Output path is not a regular file: {path}”
        )

    temporary_path: Optional[Path] = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=DEFAULT_ENCODING,
            newline=“\n”,
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=parent,
            delete=False,
        ) as handle:
            temporary_path = Path(handle.name)

            json.dump(
                data,
                handle,
                indent=indent,
                ensure_ascii=ensure_ascii,
            )

            handle.write(“\n”)
            handle.flush()
            os.fsync(handle.fileno())

        if path.is_symlink():
            raise FileOperationError(
                f”Output became a symbolic link: {path}”
            )

        os.replace(temporary_path, path)
        temporary_path = None

        return path

    except (OSError, TypeError, ValueError) as exc:
        raise FileOperationError(
            f”Unable to save JSON to {path}: {exc}”
        ) from exc

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


def save_text(
    path: Path,
    content: str,
    encoding: str = DEFAULT_ENCODING,
    create_parent: bool = True,
) -> Path:
    “””Save text using atomic replacement.”””

    path = Path(path).expanduser()

    if path.is_symlink():
        raise FileOperationError(
            f”Refusing to overwrite symbolic link: {path}”
        )

    parent = path.parent

    if create_parent:
        parent.mkdir(parents=True, exist_ok=True)

    if not parent.is_dir():
        raise FileOperationError(
            f”Output directory does not exist: {parent}”
        )

    if path.exists() and not path.is_file():
        raise FileOperationError(
            f”Output path is not a regular file: {path}”
        )

    temporary_path: Optional[Path] = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=encoding,
            newline=“”,
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=parent,
            delete=False,
        ) as handle:
            temporary_path = Path(handle.name)
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if path.is_symlink():
            raise FileOperationError(
                f”Output became a symbolic link: {path}”
            )

        os.replace(temporary_path, path)
        temporary_path = None

        return path

    except OSError as exc:
        raise FileOperationError(
            f”Unable to save text to {path}: {exc}”
        ) from exc

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


def get_env(
    name: str,
    default: Optional[str] = None,
    required: bool = False,
    allow_empty: bool = False,
) -> Optional[str]:
    “””Read an environment variable with validation.”””

    value = os.environ.get(name, default)

    if required and value is None:
        raise ConfigurationError(
            f”Required environment variable is missing: {name}”
        )

    if required and not allow_empty and not value:
        raise ConfigurationError(
            f”Required environment variable is empty: {name}”
        )

    if not allow_empty and value == “”:
        return default

    return value


def get_env_bool(
    name: str,
    default: bool = False,
) -> bool:
    “””Read a boolean environment variable.”””

    value = os.environ.get(name)

    if value is None:
        return default

    normalized = value.strip().lower()

    if normalized in {“1”, “true”, “yes”, “on”, “enabled”}:
        return True

    if normalized in {“0”, “false”, “no”, “off”, “disabled”}:
        return False

    raise ConfigurationError(
        f”Invalid boolean environment variable: {name}”
    )


def get_env_int(
    name: str,
    default: Optional[int] = None,
    minimum: Optional[int] = None,
    maximum: Optional[int] = None,
) -> Optional[int]:
    “””Read and validate an integer environment variable.”””

    value = os.environ.get(name)

    if value is None:
        return default

    try:
        result = int(value)
    except ValueError as exc:
        raise ConfigurationError(
            f”Environment variable must be an integer: {name}”
        ) from exc

    if minimum is not None and result < minimum:
        raise ConfigurationError(
            f”{name} must be at least {minimum}.”
        )

    if maximum is not None and result > maximum:
        raise ConfigurationError(
            f”{name} must not exceed {maximum}.”
        )

    return result


def run_command(
    command: Sequence[str],
    cwd: Optional[Path] = None,
    timeout: int = DEFAULT_COMMAND_TIMEOUT,
    env: Optional[dict[str, str]] = None,
    check: bool = False,
) -> subprocess.CompletedProcess:
    “””
    Execute a subprocess without shell expansion.

    Arguments must be supplied as a sequence, not a shell command string.
    Environment variables are inherited unless an explicit environment
    mapping is supplied.
    “””

    if isinstance(command, (str, bytes)) or not command:
        raise ValueError(
            “command must be a non-empty sequence of arguments.”
        )

    if timeout < 1:
        raise ValueError(“timeout must be positive.”)

    executable = shutil.which(str(command[0]))

    if executable is None:
        raise CommandExecutionError(
            f”Executable not found: {command[0]}”
        )

    working_directory = (
        Path(cwd).expanduser().resolve(strict=True)
        if cwd is not None
        else None
    )

    if working_directory is not None and not working_directory.is_dir():
        raise PathValidationError(
            “Command working directory must be a directory.”
        )

    try:
        result = subprocess.run(
            [executable, *map(str, command[1:])],
            cwd=working_directory,
            env=env,
            capture_output=True,
            text=True,
            timeout=timeout,
            shell=False,
            check=False,
        )

    except subprocess.TimeoutExpired as exc:
        raise CommandExecutionError(
            f”Command timed out after {timeout} seconds.”
        ) from exc

    except OSError as exc:
        raise CommandExecutionError(
            f”Command execution failed: {exc}”
        ) from exc

    if check and result.returncode != 0:
        raise CommandExecutionError(
            f”Command failed with exit code {result.returncode}: “
            f”{result.stderr.strip()}”
        )

    return result


def parse_version(value: str) -> tuple[int, ...]:
    “””Extract numeric version components.”””

    value = value.strip().lstrip(“vV”)

    match = re.match(
        r”^(\d+(?:\.\d+)*)”,
        value,
    )

    if not match:
        raise ValueError(
            f”Invalid version string: {value}”
        )

    return tuple(
        int(part)
        for part in match.group(1).split(“.”)
    )


def version_at_least(
    actual: str | Sequence[int],
    required: str | Sequence[int],
) -> bool:
    “””Compare version strings or numeric version tuples.”””

    actual_version = (
        parse_version(actual)
        if isinstance(actual, str)
        else tuple(actual)
    )

    required_version = (
        parse_version(required)
        if isinstance(required, str)
        else tuple(required)
    )

    length = max(
        len(actual_version),
        len(required_version),
    )

    actual_version += (0,) * (length - len(actual_version))
    required_version += (0,) * (length - len(required_version))

    return actual_version >= required_version


def get_platform_info() -> dict[str, str]:
    “””Return normalized platform metadata.”””

    return {
        “system”: platform.system(),
        “release”: platform.release(),
        “machine”: platform.machine(),
        “architecture”: platform.architecture()[0],
        “python_version”: platform.python_version(),
        “python_implementation”: platform.python_implementation(),
    }


def atomic_copy(
    source: Path,
    destination: Path,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
) -> Path:
    “””Copy a regular file using a temporary destination file.”””

    source = validate_regular_file(Path(source))

    destination = Path(destination).expanduser()

    if destination.is_symlink():
        raise FileOperationError(
            f”Destination cannot be a symbolic link: {destination}”
        )

    if chunk_size < 1:
        raise ValueError(“chunk_size must be positive.”)

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    if destination.exists() and not destination.is_file():
        raise FileOperationError(
            f”Destination is not a regular file: {destination}”
        )

    temporary_path: Optional[Path] = None

    try:
        flags = os.O_RDONLY

        if hasattr(os, “O_NOFOLLOW”):
            flags |= os.O_NOFOLLOW

        descriptor = os.open(str(source), flags)

        try:
            metadata = os.fstat(descriptor)

            if not stat.S_ISREG(metadata.st_mode):
                raise FileOperationError(
                    f”Source is not a regular file: {source}”
                )

            with os.fdopen(
                descriptor,
                “rb”,
                closefd=False,
            ) as source_handle:
                with tempfile.NamedTemporaryFile(
                    mode=“wb”,
                    prefix=f”.{destination.name}.”,
                    suffix=“.tmp”,
                    dir=destination.parent,
                    delete=False,
                ) as destination_handle:
                    temporary_path = Path(destination_handle.name)

                    shutil.copyfileobj(
                        source_handle,
                        destination_handle,
                        length=chunk_size,
                    )

                    destination_handle.flush()
                    os.fsync(destination_handle.fileno())

        finally:
            os.close(descriptor)

        if destination.is_symlink():
            raise FileOperationError(
                “Destination became a symbolic link.”
            )

        os.replace(temporary_path, destination)
        temporary_path = None

        return destination

    except OSError as exc:
        raise FileOperationError(
            f”Unable to copy {source} to {destination}: {exc}”
        ) from exc

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


def create_report_summary(
    results: Sequence[dict[str, Any]],
) -> dict[str, int]:
    “””Summarize standardized check results.”””

    return {
        “total”: len(results),
        “passed”: sum(
            item.get(“status”) == “PASS”
            for item in results
        ),
        “warnings”: sum(
            item.get(“status”) == “WARN”
            for item in results
        ),
        “failed”: sum(
            item.get(“status”) == “FAIL”
            for item in results
        ),
    }


def export_json_report(
    data: Any,
    output: Path,
) -> Path:
    “””Export a JSON report after redacting sensitive values.”””

    return save_json(
        output,
        redact_secrets(data),
    )


def export_csv_report(
    rows: Sequence[dict[str, Any]],
    output: Path,
    fields: Optional[Sequence[str]] = None,
) -> Path:
    “””Export CSV data atomically.”””

    output = Path(output).expanduser()

    if output.is_symlink():
        raise FileOperationError(
            “CSV output cannot be a symbolic link.”
        )

    output.parent.mkdir(parents=True, exist_ok=True)

    if fields is None:
        fields = list(rows[0].keys()) if rows else []

    if not fields:
        raise ValueError(
            “CSV fields must be provided when there are no rows.”
        )

    temporary_path: Optional[Path] = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=DEFAULT_ENCODING,
            newline=“”,
            prefix=f”.{output.name}.”,
            suffix=“.tmp”,
            dir=output.parent,
            delete=False,
        ) as handle:
            import csv

            temporary_path = Path(handle.name)

            writer = csv.DictWriter(
                handle,
                fieldnames=list(fields),
                extrasaction=“ignore”,
            )

            writer.writeheader()

            for row in rows:
                writer.writerow(
                    redact_secrets(row)
                )

            handle.flush()
            os.fsync(handle.fileno())

        if output.is_symlink():
            raise FileOperationError(
                “CSV output became a symbolic link.”
            )

        os.replace(temporary_path, output)
        temporary_path = None

        return output

    except (OSError, ValueError) as exc:
        raise FileOperationError(
            f”Unable to export CSV: {exc}”
        ) from exc

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


def get_exit_code(
    failed: int,
    warnings: int = 0,
    strict: bool = False,
) -> int:
    “””Calculate a consistent CI exit code.”””

    if failed > 0:
        return 1

    if strict and warnings > 0:
        return 1

    return 0


def main() -> int:
    “””Run a basic common-module self-check.”””

    logger = configure_logging()

    try:
        logger.info(“%s shared utilities v%s”, APP_NAME, VERSION)

        logger.info(
            “Python version: %s”,
            platform.python_version(),
        )

        logger.info(
            “Platform: %s”,
            platform.platform(),
        )

        logger.info(
            “UTC timestamp: %s”,
            utc_timestamp(),
        )

        logger.info(
            “Memory-safe file hashing: available”
        )

        logger.info(
            “Atomic file operations: available”
        )

        logger.info(
            “JSON utilities: available”
        )

        logger.info(
            “Secret redaction: available”
        )

        logger.info(
            “Subprocess execution: available”
        )

        logger.info(
            “Version comparison: %s”,
            version_at_least(“20.10.0”, “20.0.0”),
        )

        logger.info(“Common utility module loaded successfully.”)

        return 0

    except Exception:
        logger.exception(“Common module self-check failed.”)
        return 1


__all__ = [
    “APP_NAME”,
    “VERSION”,
    “DEFAULT_ENCODING”,
    “DEFAULT_CHUNK_SIZE”,
    “DEFAULT_COMMAND_TIMEOUT”,
    “MedOrbitsError”,
    “PathValidationError”,
    “FileOperationError”,
    “ConfigurationError”,
    “CommandExecutionError”,
    “utc_now”,
    “utc_timestamp”,
    “timestamp_for_filename”,
    “get_logger”,
    “configure_logging”,
    “find_project_root”,
    “is_within_directory”,
    “resolve_project_path”,
    “validate_regular_file”,
    “validate_directory”,
    “sha256_file”,
    “sha256_text”,
    “file_size”,
    “format_bytes”,
    “matches_patterns”,
    “redact_secrets”,
    “load_json”,
    “save_json”,
    “save_text”,
    “get_env”,
    “get_env_bool”,
    “get_env_int”,
    “run_command”,
    “parse_version”,
    “version_at_least”,
    “get_platform_info”,
    “atomic_copy”,
    “create_report_summary”,
    “export_json_report”,
    “export_csv_report”,
    “get_exit_code”,
]


if __name__ == “__main__”:
    sys.exit(main())
