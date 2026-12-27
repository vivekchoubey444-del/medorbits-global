#!/usr/bin/env python3
"""
MedOrbits Global - Repository Validator
========================================

File:
    local-agent/scripts/validate-repository.py

Version:
    1.4.0

Component:
    MedOrbits Local Agent

Purpose:
    Validate repository structure and identify common configuration
    and filesystem problems.

Runtime:
    Python 3.10+
    Standard library only.

Checks:
    - Required repository files and directories.
    - Optional repository files and directories.
    - Symbolic-link paths.
    - package.json syntax and structure.
    - Node.js engine compatibility declarations.
    - Basic project configuration consistency.
    - Safe creation of missing repository structure.
    - Optional JSON and TXT validation reports.

Execution:
    Read-only by default.
    Structure creation requires --create-structure.
    Report generation requires --write-report.

Security:
    - Does not execute repository scripts.
    - Does not install dependencies.
    - Does not modify existing source files.
    - Uses bounded reads for package.json.
    - Rejects symbolic-link paths.
    - Rejects paths outside the repository root.
    - Uses exclusive file creation.
    - Uses atomic report creation.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import stat
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path, PureWindowsPath
from typing import Any, Sequence


# =============================================================================
# 01. VERSION AND DEFAULTS
# =============================================================================

VERSION = "1.4.0"

MAX_PACKAGE_BYTES = 2_000_000
MAX_REPORT_BYTES = 5_000_000

EXPECTED_FILES = (
    "package.json",
    "README.md",
)

EXPECTED_DIRS = (
    "local-agent",
    "local-agent/src",
    "local-agent/tools",
)

OPTIONAL_FILES = (
    "package-lock.json",
    "local-agent/package.json",
    "local-agent/server.js",
    "local-agent/CHANGELOG.md",
)

OPTIONAL_DIRS = (
    "local-agent/public",
    "local-agent/config",
    "local-agent/scripts",
    "local-agent/src/tests",
)

NODE_ENGINE_MINIMUM_MAJOR = 20

DEFAULT_REPORT_DIR = ".local-agent/reports"


# =============================================================================
# 02. EXCEPTIONS
# =============================================================================

class ValidationError(RuntimeError):
    """Raised when repository validation cannot safely continue."""


# =============================================================================
# 03. REPOSITORY ROOT VALIDATION
# =============================================================================

def resolve_root(value: str | Path) -> Path:
    """
    Resolve and validate an existing repository root.

    Symbolic-link roots are rejected.

    Returns:
        Absolute resolved repository directory.

    Raises:
        ValidationError: If the root is invalid or inaccessible.
    """

    try:
        supplied = Path(value).expanduser()

        if supplied.is_symlink():
            raise ValidationError(
                "Symbolic-link repository roots are not accepted."
            )

        resolved = supplied.resolve(strict=True)

    except ValidationError:
        raise

    except (OSError, RuntimeError, TypeError, ValueError) as exc:
        raise ValidationError(
            f"Cannot resolve repository root: {value}"
        ) from exc

    if not resolved.is_dir():
        raise ValidationError(
            f"Repository root is not a directory: {resolved}"
        )

    return resolved


# =============================================================================
# 04. RELATIVE PATH VALIDATION
# =============================================================================

def validate_relative_path(relative: str | Path) -> Path:
    """
    Validate a repository-relative path.

    Rejects:
        - Empty paths.
        - Absolute paths.
        - Windows drive-qualified paths.
        - Parent-directory traversal.
        - Null characters.
        - Backslash-based path ambiguity.
    """

    if not isinstance(relative, (str, Path)):
        raise ValidationError(
            "Path must be a string or pathlib.Path."
        )

    raw_value = str(relative)

    if not raw_value.strip():
        raise ValidationError(
            "Repository-relative path cannot be empty."
        )

    if "\x00" in raw_value:
        raise ValidationError(
            "Null characters are not permitted in paths."
        )

    if "\\" in raw_value:
        raise ValidationError(
            "Backslashes are not permitted in repository-relative paths."
        )

    try:
        path = Path(raw_value)
        windows_path = PureWindowsPath(raw_value)

    except (TypeError, ValueError) as exc:
        raise ValidationError(
            "Invalid repository-relative path."
        ) from exc

    if path.is_absolute() or windows_path.is_absolute():
        raise ValidationError(
            "Absolute paths are not accepted."
        )

    if windows_path.drive:
        raise ValidationError(
            "Drive-qualified paths are not accepted."
        )

    if ".." in path.parts:
        raise ValidationError(
            "Parent-directory traversal is not accepted."
        )

    if not path.parts or str(path) in {"", "."}:
        raise ValidationError(
            "Path must identify a target."
        )

    return path


# =============================================================================
# 05. SYMBOLIC-LINK VALIDATION
# =============================================================================

def reject_symlink_components(
    root: Path,
    relative: str | Path,
) -> Path:
    """
    Reject existing symbolic-link components.

    Returns:
        Candidate path inside the repository root.
    """

    root = resolve_root(root)
    path = validate_relative_path(relative)

    current = root

    for component in path.parts:
        current = current / component

        try:
            metadata = current.lstat()

        except FileNotFoundError:
            continue

        except OSError as exc:
            raise ValidationError(
                f"Cannot inspect path component {current}: {exc}"
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise ValidationError(
                f"Symbolic-link paths are not accepted: {current}"
            )

    try:
        resolved = (root / path).resolve(strict=False)
        resolved.relative_to(root)

    except (OSError, RuntimeError, ValueError) as exc:
        raise ValidationError(
            f"Path escapes the repository root: {relative}"
        ) from exc

    return root / path


# =============================================================================
# 06. EXPECTED PATH TYPE REGISTRY
# =============================================================================

FILE_PATHS = frozenset(
    EXPECTED_FILES + OPTIONAL_FILES
)

DIRECTORY_PATHS = frozenset(
    EXPECTED_DIRS + OPTIONAL_DIRS
)


# =============================================================================
# 07. PATH INSPECTION
# =============================================================================

def inspect_path(
    root: Path,
    relative: str,
) -> tuple[bool, str]:
    """
    Inspect a repository-relative path without following symlinks.

    Returns:
        (exists_and_matches_expected_type, problem_description)
    """

    try:
        target = reject_symlink_components(
            root,
            relative,
        )

    except ValidationError as exc:
        if "not found" in str(exc).lower():
            return False, str(exc)

        return False, str(exc)

    try:
        metadata = target.lstat()

    except FileNotFoundError:
        return False, "Path was not found."

    except OSError as exc:
        return False, f"Cannot inspect path: {exc}"

    if relative in FILE_PATHS:
        if not stat.S_ISREG(metadata.st_mode):
            return False, "Expected a regular file."

    elif relative in DIRECTORY_PATHS:
        if not stat.S_ISDIR(metadata.st_mode):
            return False, "Expected a directory."

    return True, ""


# =============================================================================
# 08. STRUCTURED ISSUE MANAGEMENT
# =============================================================================

def add_issue(
    issues: list[dict[str, str]],
    severity: str,
    path: str,
    message: str,
) -> None:
    """Append a structured validation issue."""

    if severity not in {"error", "warning", "info"}:
        raise ValidationError(
            f"Unsupported issue severity: {severity}"
        )

    issues.append(
        {
            "severity": severity,
            "path": path,
            "message": message,
        }
    )


# =============================================================================
# 09. BOUNDED FILE READING
# =============================================================================

def read_bounded_file(
    path: Path,
    max_bytes: int = MAX_PACKAGE_BYTES,
) -> bytes:
    """
    Read a regular file with a strict byte limit.

    Uses O_NOFOLLOW where available to reduce symlink exposure.
    File contents are read only when explicitly requested by a
    validation operation, such as package.json parsing.
    """

    if isinstance(max_bytes, bool) or not isinstance(max_bytes, int):
        raise ValueError(
            "max_bytes must be an integer."
        )

    if max_bytes < 0:
        raise ValueError(
            "max_bytes must be non-negative."
        )

    descriptor: int | None = None

    try:
        flags = os.O_RDONLY

        if hasattr(os, "O_NOFOLLOW"):
            flags |= os.O_NOFOLLOW

        descriptor = os.open(path, flags)

        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise ValidationError(
                f"Not a regular file: {path}"
            )

        if metadata.st_size > max_bytes:
            raise ValidationError(
                f"File exceeds the {max_bytes}-byte limit: {path}"
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            remaining = max_bytes - total

            chunk = os.read(
                descriptor,
                min(65_536, remaining + 1),
            )

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise ValidationError(
                    f"File exceeds the {max_bytes}-byte limit: {path}"
                )

            chunks.append(chunk)

        return b"".join(chunks)

    except ValidationError:
        raise

    except OSError as exc:
        raise ValidationError(
            f"Cannot read {path}: {exc}"
        ) from exc

    finally:
        if descriptor is not None:
            os.close(descriptor)


# =============================================================================
# 10. NODE.JS ENGINE VALIDATION
# =============================================================================

def parse_node_engine(engine: Any) -> tuple[bool, str]:
    """
    Perform a conservative check of a Node.js engine declaration.

    This is not a complete npm semver implementation.

    Complex ranges are reported for manual review rather than
    treated as fully verified.
    """

    if not isinstance(engine, str) or not engine.strip():
        return False, (
            "Node.js engine declaration is empty or invalid."
        )

    value = engine.strip()

    version_match = re.search(
        r"(?:^|[\s<>=~^|])v?(\d+)(?:\.\d+)?(?:\.\d+)?",
        value,
    )

    if not version_match:
        return False, (
            "Cannot interpret the Node.js engine range automatically."
        )

    major = int(version_match.group(1))

    if major < NODE_ENGINE_MINIMUM_MAJOR:
        return False, (
            f"Declared Node.js major version {major} is older than "
            f"the recommended minimum {NODE_ENGINE_MINIMUM_MAJOR}."
        )

    complex_tokens = ("||", " - ", "*", "x", "X")

    if any(token in value for token in complex_tokens):
        return True, (
            "Node.js engine range contains advanced syntax; "
            "verify it with npm."
        )

    return True, ""


# =============================================================================
# 11. PACKAGE.JSON VALIDATION
# =============================================================================

def validate_package_json(
    root: Path,
    issues: list[dict[str, str]],
) -> dict[str, Any]:
    """Validate package.json syntax and common configuration fields."""

    exists, problem = inspect_path(
        root,
        "package.json",
    )

    if not exists:
        add_issue(
            issues,
            "error",
            "package.json",
            problem,
        )
        return {}

    package_path = root / "package.json"

    try:
        raw = read_bounded_file(package_path)

        content = raw.decode(
            "utf-8",
            errors="strict",
        )

        package = json.loads(content)

        if not isinstance(package, dict):
            raise ValueError(
                "package.json must contain a JSON object."
            )

    except (
        OSError,
        UnicodeDecodeError,
        json.JSONDecodeError,
        ValidationError,
        ValueError,
    ) as exc:

        add_issue(
            issues,
            "error",
            "package.json",
            f"Invalid package configuration: {exc}",
        )

        return {}

    # -------------------------------------------------------------------------
    # Package name.
    # -------------------------------------------------------------------------

    name = package.get("name")

    if name is not None and (
        not isinstance(name, str) or not name.strip()
    ):
        add_issue(
            issues,
            "warning",
            "package.json",
            "The package name is empty or invalid.",
        )

    # -------------------------------------------------------------------------
    # Package version.
    # -------------------------------------------------------------------------

    version = package.get("version")

    if version is not None and (
        not isinstance(version, str)
        or not re.fullmatch(
            r"\d+\.\d+\.\d+"
            r"(?:-[0-9A-Za-z.-]+)?"
            r"(?:\+[0-9A-Za-z.-]+)?",
            version,
        )
    ):
        add_issue(
            issues,
            "warning",
            "package.json",
            "The package version does not follow basic semantic version syntax.",
        )

    # -------------------------------------------------------------------------
    # Node.js engine.
    # -------------------------------------------------------------------------

    engines = package.get("engines", {})

    if engines is not None and not isinstance(engines, dict):
        add_issue(
            issues,
            "warning",
            "package.json",
            "The engines field should be a JSON object.",
        )

    elif isinstance(engines, dict):

        node_engine = engines.get("node")

        if node_engine is None:
            add_issue(
                issues,
                "warning",
                "package.json",
                "No Node.js engine requirement is declared.",
            )

        else:
            compatible, message = parse_node_engine(node_engine)

            if not compatible or message:
                add_issue(
                    issues,
                    "warning",
                    "package.json",
                    message,
                )

    # -------------------------------------------------------------------------
    # Scripts.
    # -------------------------------------------------------------------------

    scripts = package.get("scripts", {})

    if scripts is not None and not isinstance(scripts, dict):
        add_issue(
            issues,
            "warning",
            "package.json",
            "The scripts field should be a JSON object.",
        )

    # -------------------------------------------------------------------------
    # Dependencies.
    # -------------------------------------------------------------------------

    for dependency_field in (
        "dependencies",
        "devDependencies",
        "optionalDependencies",
        "peerDependencies",
    ):
        dependencies = package.get(dependency_field)

        if dependencies is not None and not isinstance(
            dependencies,
            dict,
        ):
            add_issue(
                issues,
                "warning",
                "package.json",
                f"The {dependency_field} field should be a JSON object.",
            )

    return package


# =============================================================================
# 12. REPOSITORY STRUCTURE VALIDATION
# =============================================================================

def validate_structure(
    root: Path,
    issues: list[dict[str, str]],
) -> dict[str, int]:
    """Check required and optional repository paths."""

    counts = {
        "required_files": 0,
        "required_directories": 0,
        "optional_files_found": 0,
        "optional_directories_found": 0,
    }

    # -------------------------------------------------------------------------
    # Required files.
    # -------------------------------------------------------------------------

    for relative in EXPECTED_FILES:

        exists, problem = inspect_path(
            root,
            relative,
        )

        if exists:
            counts["required_files"] += 1
        else:
            add_issue(
                issues,
                "error",
                relative,
                problem,
            )

    # -------------------------------------------------------------------------
    # Required directories.
    # -------------------------------------------------------------------------

    for relative in EXPECTED_DIRS:

        exists, problem = inspect_path(
            root,
            relative,
        )

        if exists:
            counts["required_directories"] += 1
        else:
            add_issue(
                issues,
                "warning",
                relative,
                problem,
            )

    # -------------------------------------------------------------------------
    # Optional files.
    # -------------------------------------------------------------------------

    for relative in OPTIONAL_FILES:

        exists, _ = inspect_path(
            root,
            relative,
        )

        if exists:
            counts["optional_files_found"] += 1

    # -------------------------------------------------------------------------
    # Optional directories.
    # -------------------------------------------------------------------------

    for relative in OPTIONAL_DIRS:

        exists, _ = inspect_path(
            root,
            relative,
        )

        if exists:
            counts["optional_directories_found"] += 1

    return counts


# =============================================================================
# 13. SAFE DIRECTORY CREATION
# =============================================================================

def safe_create_directory(
    root: Path,
    relative: str,
) -> str:
    """
    Create a missing repository directory.

    Existing directories are preserved.
    Existing symbolic links and regular files are rejected.
    """

    root = resolve_root(root)

    path = validate_relative_path(relative)

    current = root

    for component in path.parts:

        current = current / component

        try:
            metadata = current.lstat()

            if stat.S_ISLNK(metadata.st_mode):
                raise ValidationError(
                    f"Refusing symbolic-link directory: {current}"
                )

            if not stat.S_ISDIR(metadata.st_mode):
                raise ValidationError(
                    f"Expected a directory: {current}"
                )

        except FileNotFoundError:

            try:
                current.mkdir()

            except FileExistsError:
                metadata = current.lstat()

                if (
                    stat.S_ISLNK(metadata.st_mode)
                    or not stat.S_ISDIR(metadata.st_mode)
                ):
                    raise ValidationError(
                        f"Unsafe directory creation conflict: {current}"
                    )

            except OSError as exc:
                raise ValidationError(
                    f"Cannot create directory {current}: {exc}"
                ) from exc

    return relative


# =============================================================================
# 14. SAFE REQUIRED FILE CREATION
# =============================================================================

def safe_create_file(
    root: Path,
    relative: str,
) -> str:
    """
    Create a missing required file using exclusive creation.

    Existing files are never overwritten.

    Starter templates are deliberately limited to:
        - package.json
        - README.md
    """

    root = resolve_root(root)

    path = validate_relative_path(relative)

    target = root / path

    try:
        target.relative_to(root)

    except ValueError as exc:
        raise ValidationError(
            f"File path escapes repository root: {relative}"
        ) from exc

    if relative not in EXPECTED_FILES:
        raise ValidationError(
            f"No approved starter template exists for: {relative}"
        )

    parent_relative = path.parent

    if str(parent_relative) != ".":
        safe_create_directory(
            root,
            str(parent_relative),
        )

    parent = target.parent

    try:
        parent_metadata = parent.lstat()

    except OSError as exc:
        raise ValidationError(
            f"Cannot inspect parent directory for {relative}: {exc}"
        ) from exc

    if (
        stat.S_ISLNK(parent_metadata.st_mode)
        or not stat.S_ISDIR(parent_metadata.st_mode)
    ):
        raise ValidationError(
            f"Unsafe parent directory for file: {relative}"
        )

    if relative == "package.json":

        content = {
            "name": "medorbits",
            "version": "1.0.0",
            "private": True,
            "description": "MedOrbits repository",
            "engines": {
                "node": ">=22.0.0",
            },
        }

        payload = (
            json.dumps(
                content,
                indent=2,
                ensure_ascii=False,
            ) + "\n"
        ).encode("utf-8")

    else:

        payload = (
            "# MedOrbits\n\n"
            "Repository documentation.\n\n"
            "Update this file with the project overview, setup "
            "instructions, development workflow, and contribution policy.\n"
        ).encode("utf-8")

    descriptor: int | None = None

    try:

        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

        if hasattr(os, "O_NOFOLLOW"):
            flags |= os.O_NOFOLLOW

        descriptor = os.open(
            target,
            flags,
            0o644,
        )

        with os.fdopen(descriptor, "wb") as handle:
            descriptor = None

            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())

    except FileExistsError:
        return f"{relative} (already exists; not overwritten)"

    except OSError as exc:
        raise ValidationError(
            f"Cannot create {relative}: {exc}"
        ) from exc

    finally:
        if descriptor is not None:
            os.close(descriptor)

    return relative


# =============================================================================
# 15. OPTIONAL STRUCTURE CREATION
# =============================================================================

def create_missing_structure(
    root: Path,
) -> dict[str, list[str]]:
    """
    Create missing required files and required/optional directories.

    Optional files are not generated because files such as package-lock.json
    and server.js require project-specific content.
    """

    root = resolve_root(root)

    created = {
        "files": [],
        "directories": [],
        "skipped_optional_files": [],
    }

    # -------------------------------------------------------------------------
    # Create required and optional directories.
    # -------------------------------------------------------------------------

    for relative in EXPECTED_DIRS + OPTIONAL_DIRS:

        exists, problem = inspect_path(
            root,
            relative,
        )

        if exists:
            continue

        if problem != "Path was not found.":
            raise ValidationError(
                f"Cannot safely create directory {relative}: {problem}"
            )

        created["directories"].append(
            safe_create_directory(
                root,
                relative,
            )
        )

    # -------------------------------------------------------------------------
    # Create required files.
    # -------------------------------------------------------------------------

    for relative in EXPECTED_FILES:

        exists, problem = inspect_path(
            root,
            relative,
        )

        if exists:
            continue

        if problem != "Path was not found.":
            raise ValidationError(
                f"Cannot safely create file {relative}: {problem}"
            )

        created["files"].append(
            safe_create_file(
                root,
                relative,
            )
        )

    # -------------------------------------------------------------------------
    # Record optional files that were not created.
    # -------------------------------------------------------------------------

    for relative in OPTIONAL_FILES:

        exists, _ = inspect_path(
            root,
            relative,
        )

        if not exists:
            created["skipped_optional_files"].append(relative)

    return created


# =============================================================================
# 16. REPORT SERIALIZATION
# =============================================================================

def serialize_report(
    result: dict[str, Any],
) -> bytes:
    """Serialize validation data as bounded UTF-8 JSON."""

    try:

        content = json.dumps(
            result,
            indent=2,
            ensure_ascii=False,
            allow_nan=False,
        ) + "\n"

        payload = content.encode(
            "utf-8",
            errors="strict",
        )

    except (
        TypeError,
        ValueError,
        RecursionError,
        UnicodeEncodeError,
    ) as exc:
        raise ValidationError(
            f"Cannot serialize validation report: {exc}"
        ) from exc

    if len(payload) > MAX_REPORT_BYTES:
        raise ValidationError(
            f"Report exceeds the {MAX_REPORT_BYTES}-byte limit."
        )

    return payload


# =============================================================================
# 17. SAFE REPORT WRITING
# =============================================================================

def write_report_file(
    root: Path,
    relative: str,
    payload: bytes,
) -> Path:
    """
    Write a report atomically without overwriting existing files.

    The temporary file is created in the destination directory.
    A hard link commits the completed report without replacing an
    existing destination.

    Filesystem and directory permissions must prevent untrusted
    concurrent modifications to the repository.
    """

    root = resolve_root(root)

    if not isinstance(payload, bytes):
        raise ValidationError(
            "Report payload must be bytes."
        )

    if len(payload) > MAX_REPORT_BYTES:
        raise ValidationError(
            f"Report exceeds the {MAX_REPORT_BYTES}-byte limit."
        )

    target = validate_relative_path(relative)

    current = root

    # -------------------------------------------------------------------------
    # Validate/create report directory components.
    # -------------------------------------------------------------------------

    for component in target.parts[:-1]:

        current = current / component

        try:
            metadata = current.lstat()

            if stat.S_ISLNK(metadata.st_mode):
                raise ValidationError(
                    f"Symbolic-link report directory is not permitted: {current}"
                )

            if not stat.S_ISDIR(metadata.st_mode):
                raise ValidationError(
                    f"Report parent is not a directory: {current}"
                )

        except FileNotFoundError:

            try:
                current.mkdir()

            except FileExistsError:
                metadata = current.lstat()

                if (
                    stat.S_ISLNK(metadata.st_mode)
                    or not stat.S_ISDIR(metadata.st_mode)
                ):
                    raise ValidationError(
                        f"Unsafe report directory: {current}"
                    )

            except OSError as exc:
                raise ValidationError(
                    f"Cannot create report directory {current}: {exc}"
                ) from exc

    destination = root / target

    try:
        destination = reject_symlink_components(
            root,
            target,
        )

    except ValidationError:
        raise

    temporary_name: str | None = None

    try:

        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=destination.parent,
            prefix=f".{destination.name}.",
            suffix=".tmp",
            delete=False,
        ) as stream:

            temporary_name = stream.name

            if hasattr(os, "fchmod"):
                os.fchmod(
                    stream.fileno(),
                    0o600,
                )

            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        # Revalidate before committing.
        destination = reject_symlink_components(
            root,
            target,
        )

        if destination.exists():
            raise ValidationError(
                f"Report already exists; refusing to overwrite: {destination}"
            )

        # Atomic create-if-absent operation on the same filesystem.
        os.link(
            temporary_name,
            destination,
        )

        os.unlink(temporary_name)
        temporary_name = None

        # Synchronize parent directory where supported.
        if hasattr(os, "O_DIRECTORY"):

            directory_fd: int | None = None

            try:
                directory_fd = os.open(
                    destination.parent,
                    os.O_RDONLY | os.O_DIRECTORY,
                )

                os.fsync(directory_fd)

            except OSError:
                pass

            finally:
                if directory_fd is not None:
                    os.close(directory_fd)

        return destination

    except ValidationError:
        raise

    except FileExistsError as exc:
        raise ValidationError(
            f"Report already exists: {destination}"
        ) from exc

    except OSError as exc:
        raise ValidationError(
            f"Cannot create validation report: {exc}"
        ) from exc

    finally:

        if temporary_name is not None:

            try:
                Path(temporary_name).unlink(
                    missing_ok=True,
                )

            except OSError:
                pass


# =============================================================================
# 18. TEXT REPORT FORMATTING
# =============================================================================

def format_text_report(
    result: dict[str, Any],
) -> str:
    """Format validation results for terminal and TXT reports."""

    summary = result["summary"]

    lines = [
        f"MedOrbits Repository Validation {result['version']}",
        f"Root: {result['root']}",
        f"Valid: {'YES' if result['valid'] else 'NO'}",
        "",
        "Structure:",
        (
            f"  Required files: "
            f"{summary['required_files']}/{len(EXPECTED_FILES)}"
        ),
        (
            f"  Required directories: "
            f"{summary['required_directories']}/{len(EXPECTED_DIRS)}"
        ),
        (
            f"  Optional files found: "
            f"{summary['optional_files_found']}"
        ),
        (
            f"  Optional directories found: "
            f"{summary['optional_directories_found']}"
        ),
        "",
        f"Errors: {summary['error_count']}",
        f"Warnings: {summary['warning_count']}",
        "",
        "Issues:",
    ]

    if result["issues"]:

        for issue in result["issues"]:

            lines.append(
                f"[{issue['severity'].upper()}] "
                f"{issue['path']}: {issue['message']}"
            )

    else:
        lines.append(
            "No structural or configuration issues detected."
        )

    lines.extend(
        [
            "",
            result["note"],
        ]
    )

    return "\n".join(lines)


# =============================================================================
# 19. REPORT GENERATION
# =============================================================================

def generate_reports(
    root: Path,
    result: dict[str, Any],
    report_dir: str = DEFAULT_REPORT_DIR,
) -> dict[str, str]:
    """Generate timestamped JSON and TXT validation reports."""

    root = resolve_root(root)

    relative_dir = validate_relative_path(
        report_dir,
    )

    timestamp = datetime.now(
        timezone.utc,
    ).strftime("%Y%m%dT%H%M%SZ")

    base_name = (
        f"repository-validation-{timestamp}-{os.getpid()}"
    )

    json_relative = relative_dir / f"{base_name}.json"
    text_relative = relative_dir / f"{base_name}.txt"

    json_payload = serialize_report(result)

    text_payload = (
        format_text_report(result) + "\n"
    ).encode("utf-8")

    if len(text_payload) > MAX_REPORT_BYTES:
        raise ValidationError(
            "Text report exceeds the configured size limit."
        )

    # Create each report without overwriting existing files.
    json_path = write_report_file(
        root,
        json_relative.as_posix(),
        json_payload,
    )

    try:
        text_path = write_report_file(
            root,
            text_relative.as_posix(),
            text_payload,
        )

    except Exception:
        # Do not delete the successfully created JSON report.
        # A partial report set is reported as a failure to the caller.
        raise

    return {
        "json": json_path.relative_to(root).as_posix(),
        "text": text_path.relative_to(root).as_posix(),
    }


# =============================================================================
# 20. VALIDATION EXECUTION
# =============================================================================

def run_validation(
    root_path: str | Path,
) -> dict[str, Any]:
    """Run repository structure and package configuration checks."""

    root = resolve_root(root_path)

    issues: list[dict[str, str]] = []

    structure = validate_structure(
        root,
        issues,
    )

    package = validate_package_json(
        root,
        issues,
    )

    errors = sum(
        issue["severity"] == "error"
        for issue in issues
    )

    warnings = sum(
        issue["severity"] == "warning"
        for issue in issues
    )

    engines = package.get("engines")

    node_engine = (
        engines.get("node")
        if isinstance(engines, dict)
        else None
    )

    return {
        "version": VERSION,
        "generated_at": datetime.now(
            timezone.utc,
        ).isoformat(),
        "root": str(root),
        "valid": errors == 0,
        "summary": {
            **structure,
            "error_count": errors,
            "warning_count": warnings,
            "issue_count": len(issues),
        },
        "package": {
            "name": package.get("name"),
            "version": package.get("version"),
            "node_engine": node_engine,
        },
        "issues": issues,
        "note": (
            "Structural and configuration validation only. "
            "This tool does not execute application code, test API routes, "
            "verify dependency installation, validate deployment, or "
            "prove application security."
        ),
    }


# =============================================================================
# 21. COMMAND-LINE INTERFACE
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
        help="Repository root directory.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Print machine-readable JSON output.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    parser.add_argument(
        "--create-structure",
        action="store_true",
        help=(
            "Create missing required files and required/optional directories."
        ),
    )

    parser.add_argument(
        "--write-report",
        action="store_true",
        help="Write timestamped JSON and TXT validation reports.",
    )

    parser.add_argument(
        "--report-dir",
        default=DEFAULT_REPORT_DIR,
        help="Repository-relative directory for generated reports.",
    )

    return parser


# =============================================================================
# 22. MAIN
# =============================================================================

def main(
    argv: Sequence[str] | None = None,
) -> int:
    """Run the repository validator."""

    parser = build_parser()

    args = parser.parse_args(argv)

    try:

        root = resolve_root(args.root)

        creation_result = None

        # ---------------------------------------------------------------------
        # Optional structure creation.
        # ---------------------------------------------------------------------

        if args.create_structure:

            creation_result = create_missing_structure(
                root,
            )

        # ---------------------------------------------------------------------
        # Run validation.
        # ---------------------------------------------------------------------

        result = run_validation(root)

        if creation_result is not None:
            result["creation"] = creation_result

        # ---------------------------------------------------------------------
        # Optional report generation.
        # ---------------------------------------------------------------------

        if args.write_report:

            result["reports"] = generate_reports(
                root,
                result,
                args.report_dir,
            )

        # ---------------------------------------------------------------------
        # JSON output.
        # ---------------------------------------------------------------------

        if args.json:

            print(
                json.dumps(
                    result,
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
            )

        # ---------------------------------------------------------------------
        # Human-readable output.
        # ---------------------------------------------------------------------

        else:

            print(
                format_text_report(result)
            )

            if creation_result is not None:

                print("\nStructure creation:")

                for category, paths in creation_result.items():

                    label = category.replace(
                        "_",
                        " ",
                    ).title()

                    print(f"  {label}:")

                    if paths:

                        for path in paths:
                            print(f"    - {path}")

                    else:
                        print("    None")

            if args.write_report:

                print("\nGenerated reports:")

                for report_type, path in result["reports"].items():

                    print(
                        f"  {report_type.upper()}: {path}"
                    )

        # ---------------------------------------------------------------------
        # Exit status.
        # ---------------------------------------------------------------------

        if result["summary"]["error_count"] > 0:
            return 1

        return 0

    except (
        ValidationError,
        OSError,
        ValueError,
        TypeError,
    ) as exc:

        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )

        return 2


# =============================================================================
# 23. PUBLIC API
# =============================================================================

__all__ = [
    "VERSION",
    "EXPECTED_FILES",
    "EXPECTED_DIRS",
    "OPTIONAL_FILES",
    "OPTIONAL_DIRS",
    "ValidationError",
    "resolve_root",
    "validate_relative_path",
    "reject_symlink_components",
    "inspect_path",
    "add_issue",
    "read_bounded_file",
    "parse_node_engine",
    "validate_package_json",
    "validate_structure",
    "safe_create_directory",
    "safe_create_file",
    "create_missing_structure",
    "serialize_report",
    "write_report_file",
    "format_text_report",
    "generate_reports",
    "run_validation",
    "build_parser",
    "main",
]


# =============================================================================
# 24. ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    raise SystemExit(main())


# =============================================================================
# END OF FILE
# MEDORBITS GLOBAL - REPOSITORY VALIDATOR
# =============================================================================
