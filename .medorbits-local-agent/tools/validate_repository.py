#!/usr/bin/env python3

# =============================================================================
# MEDORBITS GLOBAL
# File: /local-agent/scripts/validate-repository.py
# Version: 1.0.0
#
# Purpose:
#     Validate repository structure and report common configuration problems.
#
# Runtime:
#     Python 3.10+
#     Standard library only
#
# Checks:
#     - Required repository files and directories.
#     - Symbolic-link paths.
#     - package.json syntax and structure.
#     - Node.js engine compatibility declarations.
#     - Basic project configuration consistency.
#     - Optional safe creation of missing repository structure.
#     - Optional JSON and TXT validation reports.
#
# Execution:
#     Read-only by default.
#     Creation and report generation require explicit CLI flags.
#
# Security:
#     - Does not modify existing source files.
#     - Does not install dependencies.
#     - Does not execute repository scripts.
#     - Validates paths before optional filesystem operations.
# =============================================================================

from __future__ import annotations

import argparse
import json
import os
import re
import stat
import sys

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


VERSION = "1.3.0"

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

# These are recommendations, not mandatory files.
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


class ValidationError(RuntimeError):
    """Raised when repository validation cannot safely continue."""


# Support both:
#   python tools/validate_repository.py
#   python -m tools.validate_repository
try:
    from .repository_manager import (
        RepositoryError,
        resolve_root,
    )
except ImportError:
    try:
        from repository_manager import (
            RepositoryError,
            resolve_root,
        )
    except ImportError as exc:
        raise ImportError(
            "Cannot import repository_manager.py. "
            "Ensure it exists in the tools directory."
        ) from exc


def add_issue(
    issues: list[dict[str, str]],
    severity: str,
    path: str,
    message: str,
) -> None:
    """Append a structured validation issue."""
    issues.append({
        "severity": severity,
        "path": path,
        "message": message,
    })


def inspect_path(root: Path, relative: str) -> tuple[bool, str]:
    """
    Inspect a repository-relative path without following symlinks.

    Returns:
        (exists_and_matches_expected_type, problem_description)
    """
    target = root / relative

    try:
        target.relative_to(root)
    except ValueError:
        return False, "Path escapes the repository root."

    current = root

    for component in Path(relative).parts:
        current = current / component

        try:
            metadata = current.lstat()
        except FileNotFoundError:
            return False, "Path was not found."
        except OSError as exc:
            return False, f"Cannot inspect path: {exc}"

        if stat.S_ISLNK(metadata.st_mode):
            return False, "Symbolic-link paths are not accepted."

    try:
        metadata = target.lstat()
    except OSError as exc:
        return False, f"Cannot inspect path: {exc}"

    if relative in EXPECTED_FILES or relative in OPTIONAL_FILES:
        if not stat.S_ISREG(metadata.st_mode):
            return False, "Expected a regular file."

    elif relative in EXPECTED_DIRS or relative in OPTIONAL_DIRS:
        if not stat.S_ISDIR(metadata.st_mode):
            return False, "Expected a directory."

    return True, ""


def read_bounded_file(
    path: Path,
    max_bytes: int = MAX_PACKAGE_BYTES,
) -> bytes:
    """Read a regular file with a strict byte limit."""
    if isinstance(max_bytes, bool) or not isinstance(max_bytes, int):
        raise ValueError("max_bytes must be an integer")

    if max_bytes < 0:
        raise ValueError("max_bytes must be non-negative")

    descriptor = None

    try:
        flags = os.O_RDONLY

        if hasattr(os, "O_NOFOLLOW"):
            flags |= os.O_NOFOLLOW

        descriptor = os.open(path, flags)
        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise ValidationError(f"Not a regular file: {path}")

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
        raise ValidationError(f"Cannot read {path}: {exc}") from exc
    finally:
        if descriptor is not None:
            os.close(descriptor)


def parse_node_engine(engine: Any) -> tuple[bool, str]:
    """
    Perform a conservative check of a declared Node.js engine range.

    This is not a complete npm semver parser. Complex ranges are
    reported for manual review rather than incorrectly interpreted.
    """
    if not isinstance(engine, str) or not engine.strip():
        return False, "Node.js engine declaration is empty or invalid."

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

    if any(token in value for token in ("||", " - ", "*", "x", "X")):
        return True, (
            "Node.js engine range contains advanced syntax; "
            "verify it with npm."
        )

    return True, ""


def validate_package_json(
    root: Path,
    issues: list[dict[str, str]],
) -> dict[str, Any]:
    """Validate package.json syntax and common fields."""
    package_path = root / "package.json"

    exists, problem = inspect_path(root, "package.json")

    if not exists:
        add_issue(issues, "error", "package.json", problem)
        return {}

    try:
        raw = read_bounded_file(package_path)
        content = raw.decode("utf-8", errors="strict")
        package = json.loads(content)

        if not isinstance(package, dict):
            raise ValueError("package.json must contain a JSON object.")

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

    version = package.get("version")

    if version is not None and (
        not isinstance(version, str)
        or not re.fullmatch(
            r"\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?",
            version,
        )
    ):
        add_issue(
            issues,
            "warning",
            "package.json",
            "The package version does not follow basic semantic version syntax.",
        )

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

    scripts = package.get("scripts", {})

    if scripts is not None and not isinstance(scripts, dict):
        add_issue(
            issues,
            "warning",
            "package.json",
            "The scripts field should be a JSON object.",
        )

    return package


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

    for relative in EXPECTED_FILES:
        exists, problem = inspect_path(root, relative)

        if exists:
            counts["required_files"] += 1
        else:
            add_issue(issues, "error", relative, problem)

    for relative in EXPECTED_DIRS:
        exists, problem = inspect_path(root, relative)

        if exists:
            counts["required_directories"] += 1
        else:
            add_issue(issues, "warning", relative, problem)

    for relative in OPTIONAL_FILES:
        exists, _ = inspect_path(root, relative)

        if exists:
            counts["optional_files_found"] += 1

    for relative in OPTIONAL_DIRS:
        exists, _ = inspect_path(root, relative)

        if exists:
            counts["optional_directories_found"] += 1

    return counts


def _safe_create_directory(root: Path, relative: str) -> str:
    """Create one missing repository directory without following links."""
    target = root / relative

    try:
        target.relative_to(root)
    except ValueError as exc:
        raise ValidationError(
            f"Directory path escapes repository root: {relative}"
        ) from exc

    current = root

    for component in Path(relative).parts:
        current = current / component

        try:
            metadata = current.lstat()

            if stat.S_ISLNK(metadata.st_mode):
                raise ValidationError(
                    f"Refusing symbolic-link directory: {current}"
                )

            if not stat.S_ISDIR(metadata.st_mode):
                raise ValidationError(
                    f"Expected a directory but found another file type: {current}"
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

    return relative


def _safe_create_file(root: Path, relative: str) -> str:
    """
    Create a missing required file exclusively.

    Existing files are never overwritten. A minimal README is created;
    package.json receives a neutral valid starter configuration.
    """
    target = root / relative

    try:
        target.relative_to(root)
    except ValueError as exc:
        raise ValidationError(
            f"File path escapes repository root: {relative}"
        ) from exc

    parent_relative = str(Path(relative).parent)

    if parent_relative != ".":
        _safe_create_directory(root, parent_relative)

    parent = target.parent

    try:
        metadata = parent.lstat()
    except OSError as exc:
        raise ValidationError(
            f"Cannot inspect parent directory for {relative}: {exc}"
        ) from exc

    if (
        stat.S_ISLNK(metadata.st_mode)
        or not stat.S_ISDIR(metadata.st_mode)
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
                "node": ">=22.0.0"
            },
        }
        payload = (
            json.dumps(content, indent=2, ensure_ascii=False) + "\n"
        ).encode("utf-8")

    elif relative == "README.md":
        payload = (
            "# MedOrbits\n\n"
            "Repository documentation.\n\n"
            "Update this file with the project overview, setup instructions, "
            "development workflow, and contribution guidelines.\n"
        ).encode("utf-8")

    else:
        raise ValidationError(
            f"No safe starter template is defined for: {relative}"
        )

    descriptor = None

    try:
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

        if hasattr(os, "O_NOFOLLOW"):
            flags |= os.O_NOFOLLOW

        descriptor = os.open(target, flags, 0o644)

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


def create_missing_structure(root: Path) -> dict[str, list[str]]:
    """
    Create missing required files and required/optional directories.

    Optional files are deliberately not generated because files such as
    package-lock.json and server.js require project-specific content.
    """
    created = {
        "files": [],
        "directories": [],
        "skipped_optional_files": [],
    }

    for relative in EXPECTED_DIRS + OPTIONAL_DIRS:
        exists, problem = inspect_path(root, relative)

        if exists:
            continue

        if problem == "Symbolic-link paths are not accepted.":
            raise ValidationError(
                f"Refusing to create through symbolic link: {relative}"
            )

        created["directories"].append(
            _safe_create_directory(root, relative)
        )

    for relative in EXPECTED_FILES:
        exists, problem = inspect_path(root, relative)

        if exists:
            continue

        if problem == "Symbolic-link paths are not accepted.":
            raise ValidationError(
                f"Refusing to create through symbolic link: {relative}"
            )

        created["files"].append(
            _safe_create_file(root, relative)
        )

    for relative in OPTIONAL_FILES:
        exists, _ = inspect_path(root, relative)

        if not exists:
            created["skipped_optional_files"].append(relative)

    return created


def write_report_file(
    path: Path,
    payload: bytes,
) -> None:
    """Write a report without overwriting an existing file."""
    if len(payload) > MAX_REPORT_BYTES:
        raise ValidationError(
            f"Report exceeds the {MAX_REPORT_BYTES}-byte limit: {path}"
        )

    parent = path.parent

    if parent.is_symlink():
        raise ValidationError(
            f"Refusing symbolic-link report directory: {parent}"
        )

    parent.mkdir(parents=True, exist_ok=True)

    if parent.is_symlink() or not parent.is_dir():
        raise ValidationError(
            f"Unsafe report directory: {parent}"
        )

    descriptor = None

    try:
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL

        if hasattr(os, "O_NOFOLLOW"):
            flags |= os.O_NOFOLLOW

        descriptor = os.open(path, flags, 0o600)

        with os.fdopen(descriptor, "wb") as handle:
            descriptor = None
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())

    except FileExistsError as exc:
        raise ValidationError(
            f"Report already exists; refusing to overwrite: {path}"
        ) from exc
    except OSError as exc:
        raise ValidationError(
            f"Cannot write report {path}: {exc}"
        ) from exc
    finally:
        if descriptor is not None:
            os.close(descriptor)


def generate_reports(
    root: Path,
    result: dict[str, Any],
    report_dir: str = DEFAULT_REPORT_DIR,
) -> dict[str, str]:
    """Generate timestamped JSON and TXT reports."""
    relative_dir = Path(report_dir)

    if relative_dir.is_absolute() or ".." in relative_dir.parts:
        raise ValidationError(
            "Report directory must be a safe repository-relative path."
        )

    if not relative_dir.parts:
        raise ValidationError("Report directory cannot be empty.")

    current = root

    for component in relative_dir.parts:
        current = current / component

        if current.exists() or current.is_symlink():
            metadata = current.lstat()

            if stat.S_ISLNK(metadata.st_mode):
                raise ValidationError(
                    f"Refusing symbolic-link report path: {current}"
                )

            if not stat.S_ISDIR(metadata.st_mode):
                raise ValidationError(
                    f"Report path component is not a directory: {current}"
                )

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    base_name = f"repository-validation-{stamp}-{os.getpid()}"

    json_path = root / relative_dir / f"{base_name}.json"
    text_path = root / relative_dir / f"{base_name}.txt"

    json_payload = (
        json.dumps(
            result,
            indent=2,
            ensure_ascii=False,
            allow_nan=False,
        ) + "\n"
    ).encode("utf-8")

    text_payload = (
        format_text_report(result) + "\n"
    ).encode("utf-8")

    write_report_file(json_path, json_payload)
    write_report_file(text_path, text_payload)

    return {
        "json": str(json_path.relative_to(root)),
        "text": str(text_path.relative_to(root)),
    }


def run_validation(root_path: str | Path) -> dict[str, Any]:
    """Run all repository validation checks."""
    root = resolve_root(root_path)

    issues: list[dict[str, str]] = []

    structure = validate_structure(root, issues)
    package = validate_package_json(root, issues)

    errors = sum(
        issue["severity"] == "error"
        for issue in issues
    )

    warnings = sum(
        issue["severity"] == "warning"
        for issue in issues
    )

    return {
        "version": VERSION,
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
            "node_engine": (
                package.get("engines", {}).get("node")
                if isinstance(package.get("engines"), dict)
                else None
            ),
        },
        "issues": issues,
        "note": (
            "Structural and configuration validation only. "
            "This does not execute application code, test API routes, "
            "verify deployment, or prove security."
        ),
    }


def format_text_report(result: dict[str, Any]) -> str:
    """Format validation results for terminal display."""
    summary = result["summary"]

    lines = [
        f"MedOrbits Repository Validation {result[‘version’]}",
        f"Root: {result[‘root’]}",
        f"Valid: {‘YES’ if result[‘valid’] else ‘NO’}",
        "",
        "Structure:",
        f"  Required files: {summary[‘required_files’]}/{len(EXPECTED_FILES)}",
        f"  Required directories: "
        f"{summary[‘required_directories’]}/{len(EXPECTED_DIRS)}",
        f"  Optional files found: {summary[‘optional_files_found’]}",
        f"  Optional directories found: "
        f"{summary[‘optional_directories_found’]}",
        "",
        f"Errors: {summary[‘error_count’]}",
        f"Warnings: {summary[‘warning_count’]}",
        "",
        "Issues:",
    ]

    if result["issues"]:
        for issue in result["issues"]:
            lines.append(
                f"[{issue[‘severity’].upper()}] "
                f"{issue[‘path’]}: {issue[‘message’]}"
            )
    else:
        lines.append("No structural or configuration issues detected.")

    lines.extend([
        "",
        result["note"],
    ])

    return "\n".join(lines)


def main(argv: Sequence[str] | None = None) -> int:
    """Run the repository validator."""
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
        help="Create missing required files and required/optional directories.",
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

    args = parser.parse_args(argv)

    try:
        root = resolve_root(args.root)

        creation_result = None

        if args.create_structure:
            creation_result = create_missing_structure(root)

        result = run_validation(root)

        if creation_result is not None:
            result["creation"] = creation_result

        if args.write_report:
            result["reports"] = generate_reports(
                root,
                result,
                args.report_dir,
            )

        if args.json:
            print(
                json.dumps(
                    result,
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
            )
        else:
            print(format_text_report(result))

            if creation_result is not None:
                print("\nStructure creation:")
                for category, paths in creation_result.items():
                    print(f"  {category.replace(‘_’, ‘ ‘).title()}:")
                    if paths:
                        for path in paths:
                            print(f"    - {path}")
                    else:
                        print("    None")

            if args.write_report:
                print("\nGenerated reports:")
                for report_type, path in result["reports"].items():
                    print(f"  {report_type.upper()}: {path}")

        if result["summary"]["error_count"] > 0:
            return 1

        return 0

    except (
        RepositoryError,
        ValidationError,
        OSError,
        ValueError,
    ) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2


__all__ = [
    "VERSION",
    "EXPECTED_FILES",
    "EXPECTED_DIRS",
    "OPTIONAL_FILES",
    "OPTIONAL_DIRS",
    "ValidationError",
    "add_issue",
    "inspect_path",
    "read_bounded_file",
    "parse_node_engine",
    "validate_package_json",
    "validate_structure",
    "create_missing_structure",
    "generate_reports",
    "run_validation",
    "format_text_report",
    "main",
]


if __name__ == "__main__":
    raise SystemExit(main())
