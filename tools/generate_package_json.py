#!/usr/bin/env python3
# ===============================================================================
# MedOrbits Package JSON Generator
# File: tools/generate_package_json.py
# Version: 2.3.0
# Python: >=3.10
#
# PURPOSE
# - Generate or safely update the root package.json.
#
# FEATURES
# - Preserve valid existing package metadata.
# - Preserve dependencies, devDependencies, and custom scripts.
# - Detect project files and add applicable scripts.
# - Validate generated JSON before writing.
# - Detect duplicate JSON keys.
# - Create exclusive timestamped backups before replacement.
# - Avoid unnecessary rewrites.
# - Reject symbolic-link package files and project detection paths.
# - Use same-directory temporary files and atomic replacement.
# - Warn when package-lock.json may need review.
#
# SAFETY
# - Does not install packages.
# - Does not execute project scripts.
# - Does not delete repository files.
# - Does not overwrite existing backups.
# - Does not modify package-lock.json.
# - Does not silently discard malformed dependency configuration.
# - Defaults to preview mode unless —apply is supplied.
#
# USAGE
#     python tools/generate_package_json.py —dry-run
#     python tools/generate_package_json.py —apply
#     python tools/generate_package_json.py —root .
#     python tools/generate_package_json.py —force —apply
# ===============================================================================

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile
from typing import Any


VERSION = “2.3.0”

MAX_PACKAGE_SIZE = 5 * 1024 * 1024
MAX_BACKUP_SIZE = 5 * 1024 * 1024
READ_CHUNK_SIZE = 64 * 1024
MAX_DETECTED_PATHS = 100

DEFAULT_PACKAGE: dict[str, Any] = {
    “name”: “medorbits”,
    “version”: “1.0.0”,
    “private”: True,
    “description”: (
        “MedOrbits education, medical admissions, careers “
        “and consultancy platform.”
    ),
    “engines”: {
        “node”: “>=22.0.0”,
        “npm”: “>=10.8.0”,
    },
    “scripts”: {},
    “dependencies”: {},
    “devDependencies”: {},
}

OBJECT_SECTIONS = (
    “scripts”,
    “dependencies”,
    “devDependencies”,
    “optionalDependencies”,
    “peerDependencies”,
    “peerDependenciesMeta”,
    “overrides”,
    “resolutions”,
    “engines”,
)

PACKAGE_NAME_PATTERN = re.compile(
    r”^[a-z0-9][a-z0-9._-]{0,213}$”
)

PROJECT_FILES = (
    “server.js”,
    “index.js”,
    “app.js”,
    “vite.config.js”,
    “vite.config.mjs”,
    “vite.config.ts”,
    “eslint.config.js”,
    “eslint.config.mjs”,
    “eslint.config.cjs”,
    “tsconfig.json”,
    “vitest.config.js”,
    “vitest.config.mjs”,
    “vitest.config.ts”,
    “jest.config.js”,
    “jest.config.cjs”,
    “jest.config.mjs”,
    “pytest.ini”,
    “pyproject.toml”,
    “tools/TEST.sh”,
    “tools/VERIFY.sh”,
    “tests”,
)


# =============================================================================
# LOGGING
# =============================================================================

def info(message: str) -> None:
    print(f”[INFO] {message}”)


def success(message: str) -> None:
    print(f”[PASS] {message}”)


def warning(message: str) -> None:
    print(f”[WARN] {message}”)


def error(message: str) -> None:
    print(f”[FAIL] {message}”, file=sys.stderr)


# =============================================================================
# ARGUMENTS
# =============================================================================

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Generate or safely update the MedOrbits package.json.”
        )
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path.cwd(),
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=(
            “Apply changes. Without this option, “
            “the tool previews changes.”
        ),
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=(
            “Back up and replace malformed package.json. “
            “Requires —apply.”
        ),
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview generated package.json without writing files.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args()

    if args.apply and args.dry_run:
        parser.error(“—apply and —dry-run cannot be used together.”)

    if args.force and not args.apply:
        parser.error(“—force requires —apply.”)

    return args


# =============================================================================
# ROOT VALIDATION
# =============================================================================

def resolve_root(value: Path) -> Path:
    “””Resolve the repository root and reject a symlink root.”””

    candidate = value.expanduser().absolute()

    try:
        metadata = candidate.lstat()
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect repository root: {exc}”
        ) from exc

    if stat.S_ISLNK(metadata.st_mode):
        raise ValueError(
            “Symbolic-link repository roots are not permitted.”
        )

    if not stat.S_ISDIR(metadata.st_mode):
        raise ValueError(
            f”Repository root is not a directory: {candidate}”
        )

    try:
        root = candidate.resolve(strict=True)
    except (OSError, RuntimeError, ValueError) as exc:
        raise ValueError(
            f”Cannot resolve repository root: {exc}”
        ) from exc

    if not root.is_dir():
        raise ValueError(
            “Resolved repository root is not a directory.”
        )

    return root


# =============================================================================
# FILESYSTEM SAFETY
# =============================================================================

def inspect_regular_file(file_path: Path) -> bool:
    “””
    Return True for a regular non-symlink file.

    Missing files return False.
    “””

    try:
        metadata = file_path.lstat()
    except FileNotFoundError:
        return False
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect {file_path}: {exc}”
        ) from exc

    if stat.S_ISLNK(metadata.st_mode):
        raise ValueError(
            f”Symbolic-link files are not permitted: {file_path}”
        )

    if not stat.S_ISREG(metadata.st_mode):
        raise ValueError(
            f”Expected a regular file: {file_path}”
        )

    return True


def inspect_directory(directory: Path) -> bool:
    “””Return True for a real directory, rejecting symlinks.”””

    try:
        metadata = directory.lstat()
    except FileNotFoundError:
        return False
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect directory {directory}: {exc}”
        ) from exc

    if stat.S_ISLNK(metadata.st_mode):
        raise ValueError(
            f”Symbolic-link directory is not permitted: {directory}”
        )

    if not stat.S_ISDIR(metadata.st_mode):
        return False

    return True


def safe_project_path(
    root: Path,
    relative: str,
) -> Path:
    “””
    Resolve a repository-relative detection path.

    Reject symlink components and paths escaping the repository root.
    “””

    relative_path = Path(relative)

    if relative_path.is_absolute():
        raise ValueError(
            f”Absolute project detection path rejected: {relative}”
        )

    if any(part in {“”, “.”, “..”} for part in relative_path.parts):
        raise ValueError(
            f”Unsafe project detection path: {relative}”
        )

    current = root

    for index, part in enumerate(relative_path.parts):
        current = current / part

        try:
            metadata = current.lstat()
        except FileNotFoundError:
            return current
        except OSError as exc:
            raise ValueError(
                f”Cannot inspect project path {current}: {exc}”
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise ValueError(
                f”Symbolic-link project path rejected: {current}”
            )

        is_last = index == len(relative_path.parts) - 1

        if not is_last and not stat.S_ISDIR(metadata.st_mode):
            return current

    try:
        current.resolve(strict=False).relative_to(root)
    except (OSError, RuntimeError, ValueError) as exc:
        raise ValueError(
            f”Project path escapes repository root: {relative}”
        ) from exc

    return current


def is_regular_file(root: Path, relative: str) -> bool:
    candidate = safe_project_path(root, relative)

    try:
        metadata = candidate.lstat()
    except FileNotFoundError:
        return False
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect project file {relative}: {exc}”
        ) from exc

    return stat.S_ISREG(metadata.st_mode)


def is_directory(root: Path, relative: str) -> bool:
    candidate = safe_project_path(root, relative)

    try:
        metadata = candidate.lstat()
    except FileNotFoundError:
        return False
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect project directory {relative}: {exc}”
        ) from exc

    return stat.S_ISDIR(metadata.st_mode)


def read_regular_file(file_path: Path) -> str:
    “””Read a bounded regular file without following a final symlink.”””

    if not inspect_regular_file(file_path):
        return “”

    flags = os.O_RDONLY | getattr(os, “O_NOFOLLOW”, 0)
    descriptor: int | None = None

    try:
        descriptor = os.open(file_path, flags)
        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError(
                “Package destination is not a regular file.”
            )

        if metadata.st_size > MAX_PACKAGE_SIZE:
            raise ValueError(
                “Existing package.json exceeds the 5 MiB size limit.”
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            chunk = os.read(descriptor, READ_CHUNK_SIZE)

            if not chunk:
                break

            total += len(chunk)

            if total > MAX_PACKAGE_SIZE:
                raise ValueError(
                    “package.json exceeded the size limit while reading.”
                )

            chunks.append(chunk)

        return b””.join(chunks).decode(“utf-8-sig”)

    except UnicodeDecodeError as exc:
        raise ValueError(
            “Existing package.json is not valid UTF-8.”
        ) from exc

    except OSError as exc:
        raise ValueError(
            f”Cannot read package.json safely: {exc}”
        ) from exc

    finally:
        if descriptor is not None:
            os.close(descriptor)


# =============================================================================
# DUPLICATE JSON KEY DETECTION
# =============================================================================

def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate keys at every JSON object level.”””

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON key detected: {key}”
            )

        result[key] = value

    return result


# =============================================================================
# PACKAGE READING
# =============================================================================

def read_package(
    package_path: Path,
) -> tuple[dict[str, Any] | None, bool]:
    “””
    Returns:
        (package_data, malformed)

    Missing file:
        ({}, False)

    Malformed file:
        (None, True)
    “””

    if not inspect_regular_file(package_path):
        return {}, False

    try:
        content = read_regular_file(package_path)

        data = json.loads(
            content,
            object_pairs_hook=reject_duplicate_keys,
        )

    except (
        json.JSONDecodeError,
        UnicodeError,
        ValueError,
    ) as exc:
        error(f”Existing package.json is malformed: {exc}”)
        return None, True

    if not isinstance(data, dict):
        error(
            “Existing package.json must contain a JSON object.”
        )
        return None, True

    return data, False


# =============================================================================
# PACKAGE NAME
# =============================================================================

def valid_package_name(name: str) -> str:
    “””Validate and normalize an npm package name.”””

    if not isinstance(name, str):
        raise ValueError(“Package name must be a string.”)

    name = name.strip().lower()

    if name.startswith(“@“):
        parts = name[1:].split(“/“)

        if (
            len(parts) != 2
            or len(name) > 214
            or any(
                not PACKAGE_NAME_PATTERN.fullmatch(part)
                for part in parts
            )
        ):
            raise ValueError(
                f”Invalid scoped npm package name: {name}”
            )

        return name

    name = re.sub(
        r”[^a-z0-9._-]+”,
        “-“,
        name,
    ).strip(“-.”)

    if not name:
        return “medorbits”

    name = name[:214]

    if not PACKAGE_NAME_PATTERN.fullmatch(name):
        raise ValueError(
            f”Invalid npm package name: {name}”
        )

    return name


# =============================================================================
# EXISTING CONFIGURATION VALIDATION
# =============================================================================

def validate_existing_sections(
    package: dict[str, Any],
) -> list[str]:
    “””Validate known package.json sections without discarding data.”””

    issues: list[str] = []

    for section in OBJECT_SECTIONS:
        if section not in package:
            continue

        value = package[section]

        if not isinstance(value, dict):
            issues.append(
                f’Existing package.json “{section}” must be an object.’
            )

    for field in (“name”, “version”, “description”):
        if field in package and not isinstance(package[field], str):
            issues.append(
                f’”{field}” must be a string.’
            )

    if “private” in package and not isinstance(
        package[“private”],
        bool,
    ):
        issues.append(
            ‘”private” must be a boolean.’
        )

    if “type” in package and package[“type”] not in {
        “commonjs”,
        “module”,
    }:
        issues.append(
            ‘”type” must be “commonjs” or “module”.’
        )

    scripts = package.get(“scripts”, {})

    if isinstance(scripts, dict):
        for name, command in scripts.items():
            if not isinstance(name, str) or not isinstance(command, str):
                issues.append(
                    “Every script name and command must be strings.”
                )
                break

    for section in (
        “dependencies”,
        “devDependencies”,
        “optionalDependencies”,
        “peerDependencies”,
    ):
        values = package.get(section, {})

        if isinstance(values, dict):
            for name, version in values.items():
                if not isinstance(name, str) or not isinstance(
                    version,
                    str,
                ):
                    issues.append(
                        f’”{section}” must contain string package names ‘
                        “and version specifications.”
                    )
                    break

    engines = package.get(“engines”, {})

    if isinstance(engines, dict):
        for name, version in engines.items():
            if not isinstance(name, str) or not isinstance(version, str):
                issues.append(
                    ‘”engines” must contain string names and values.’
                )
                break

    return issues


# =============================================================================
# PROJECT FILE DETECTION
# =============================================================================

def detect_scripts(root: Path) -> dict[str, str]:
    “””
    Detect scripts only when their actual entry points exist.

    These commands are registered in package.json but never executed here.
    “””

    scripts: dict[str, str] = {}

    # Backend entry point.
    for filename in (
        “server.js”,
        “index.js”,
        “app.js”,
    ):
        if is_regular_file(root, filename):
            scripts[“start”] = f”node {filename}”
            scripts[“check:server”] = f”node —check {filename}”
            break

    # Vite project.
    vite_configs = (
        “vite.config.js”,
        “vite.config.mjs”,
        “vite.config.ts”,
    )

    if any(
        is_regular_file(root, item)
        for item in vite_configs
    ):
        scripts[“dev”] = “vite”
        scripts[“build”] = “vite build”
        scripts[“preview”] = “vite preview”

    # ESLint configuration.
    eslint_configs = (
        “eslint.config.js”,
        “eslint.config.mjs”,
        “eslint.config.cjs”,
    )

    if any(
        is_regular_file(root, item)
        for item in eslint_configs
    ):
        scripts[“lint”] = “eslint .”

    # TypeScript.
    if is_regular_file(root, “tsconfig.json”):
        scripts[“check:types”] = “tsc —noEmit”

    # Existing test runners.
    vitest_configs = (
        “vitest.config.js”,
        “vitest.config.mjs”,
        “vitest.config.ts”,
    )

    jest_configs = (
        “jest.config.js”,
        “jest.config.cjs”,
        “jest.config.mjs”,
    )

    if any(
        is_regular_file(root, item)
        for item in vitest_configs
    ):
        scripts[“test”] = “vitest run”

    elif any(
        is_regular_file(root, item)
        for item in jest_configs
    ):
        scripts[“test”] = “jest”

    elif (
        is_directory(root, “tests”)
        and (
            is_regular_file(root, “pytest.ini”)
            or is_regular_file(root, “pyproject.toml”)
        )
    ):
        scripts[“test:python”] = “python -m pytest”

    # Existing project-specific scripts.
    if is_regular_file(root, “tools/TEST.sh”):
        scripts[“test:repository”] = “bash tools/TEST.sh”

    if is_regular_file(root, “tools/VERIFY.sh”):
        scripts[“verify:repository”] = “bash tools/VERIFY.sh”

    if len(scripts) > MAX_DETECTED_PATHS:
        raise ValueError(
            “Detected script count exceeds the configured limit.”
        )

    return scripts


# =============================================================================
# PACKAGE CONSTRUCTION
# =============================================================================

def build_package(
    root: Path,
    existing: dict[str, Any],
) -> dict[str, Any]:
    “””Build the manifest while preserving valid existing configuration.”””

    package = json.loads(
        json.dumps(DEFAULT_PACKAGE)
    )

    package.update(existing)

    package[“name”] = valid_package_name(
        package.get(“name”) or root.name
    )

    if not package.get(“version”):
        package[“version”] = “1.0.0”

    package.setdefault(“private”, True)

    # Existing engine declarations are preserved.
    engines = package.setdefault(“engines”, {})

    for name, version in DEFAULT_PACKAGE[“engines”].items():
        engines.setdefault(name, version)

    package.setdefault(“scripts”, {})
    package.setdefault(“dependencies”, {})
    package.setdefault(“devDependencies”, {})

    detected_scripts = detect_scripts(root)

    for name, command in detected_scripts.items():
        package[“scripts”].setdefault(name, command)

    # This script is registered but never executed by this generator.
    package[“scripts”].setdefault(
        “check:package”,
        (
            “node -e “
            “\”JSON.parse(require(‘node:fs’).readFileSync(“
            “’package.json’, ‘utf8’)); “
            “console.log(‘package.json is valid’)\””
        ),
    )

    return package


# =============================================================================
# BACKUP
# =============================================================================

def create_backup(package_path: Path) -> Path:
    “””
    Create an exclusive timestamped backup.

    Backup permissions are restricted to the current user.
    Existing backups are never overwritten.
    “””

    if not inspect_regular_file(package_path):
        raise ValueError(
            “Cannot back up a missing package.json.”
        )

    timestamp = datetime.now(
        timezone.utc
    ).strftime(“%Y%m%dT%H%M%S%fZ”)

    base_name = f”{package_path.name}.{timestamp}.bak”
    counter = 0

    source_descriptor: int | None = None
    target_descriptor: int | None = None
    backup_path: Path | None = None
    backup_complete = False

    try:
        source_flags = (
            os.O_RDONLY
            | getattr(os, “O_NOFOLLOW”, 0)
        )

        source_descriptor = os.open(
            package_path,
            source_flags,
        )

        source_metadata = os.fstat(source_descriptor)

        if not stat.S_ISREG(source_metadata.st_mode):
            raise ValueError(
                “Backup source is not a regular file.”
            )

        if source_metadata.st_size > MAX_BACKUP_SIZE:
            raise ValueError(
                “Backup source exceeds the size limit.”
            )

        while True:
            suffix = f”.{counter}” if counter else “”

            backup_path = package_path.with_name(
                base_name + suffix
            )

            target_flags = (
                os.O_WRONLY
                | os.O_CREAT
                | os.O_EXCL
                | getattr(os, “O_NOFOLLOW”, 0)
            )

            try:
                target_descriptor = os.open(
                    backup_path,
                    target_flags,
                    0o600,
                )
                break

            except FileExistsError:
                counter += 1

        total = 0

        while True:
            chunk = os.read(
                source_descriptor,
                READ_CHUNK_SIZE,
            )

            if not chunk:
                break

            total += len(chunk)

            if total > MAX_BACKUP_SIZE:
                raise ValueError(
                    “Backup source exceeded the size limit.”
                )

            view = memoryview(chunk)

            while view:
                written = os.write(
                    target_descriptor,
                    view,
                )

                if written <= 0:
                    raise OSError(
                        “Backup write did not make progress.”
                    )

                view = view[written:]

        os.fsync(target_descriptor)

        os.close(target_descriptor)
        target_descriptor = None

        os.close(source_descriptor)
        source_descriptor = None

        backup_complete = True
        return backup_path

    finally:
        if target_descriptor is not None:
            os.close(target_descriptor)

        if source_descriptor is not None:
            os.close(source_descriptor)

        if not backup_complete and backup_path is not None:
            try:
                backup_path.unlink()
            except OSError:
                pass


# =============================================================================
# ATOMIC PACKAGE WRITING
# =============================================================================

def write_package(
    root: Path,
    package_path: Path,
    serialized: str,
) -> None:
    “””
    Write through a same-directory temporary file and atomic replacement.

    The temporary file is created exclusively. The destination is checked
    again before replacement. Filesystem races involving other processes
    cannot be completely eliminated with portable path-based operations.
    “””

    inspect_regular_file(package_path)

    existing_mode = 0o644

    if package_path.exists():
        existing_metadata = package_path.lstat()

        if not stat.S_ISREG(existing_metadata.st_mode):
            raise ValueError(
                “Existing package.json is not a regular file.”
            )

        existing_mode = stat.S_IMODE(
            existing_metadata.st_mode
        )

    descriptor: int | None = None
    temporary_path: Path | None = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=“.package-json-“,
            suffix=“.tmp”,
            dir=root,
        )

        temporary_path = Path(temporary_name)

        os.fchmod(
            descriptor,
            existing_mode,
        )

        with os.fdopen(
            descriptor,
            “w”,
            encoding=“utf-8”,
            newline=“\n”,
        ) as handle:
            descriptor = None

            handle.write(serialized)
            handle.flush()
            os.fsync(handle.fileno())

        # Confirm the destination has not become a symlink.
        inspect_regular_file(package_path)

        os.replace(
            temporary_path,
            package_path,
        )

        temporary_path = None

        # Best-effort directory synchronization.
        try:
            directory_descriptor = os.open(
                root,
                os.O_RDONLY,
            )

            try:
                os.fsync(directory_descriptor)
            finally:
                os.close(directory_descriptor)

        except OSError:
            pass

    finally:
        if descriptor is not None:
            os.close(descriptor)

        if temporary_path is not None:
            try:
                temporary_path.unlink()
            except OSError:
                pass


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    args = parse_args()

    try:
        root = resolve_root(args.root)
    except ValueError as exc:
        error(str(exc))
        return 2

    package_path = root / “package.json”
    lock_path = root / “package-lock.json”

    info(f”MedOrbits Package JSON Generator v{VERSION}”)
    info(f”Repository: {root}”)

    try:
        existing, malformed = read_package(package_path)

        if malformed and not args.force:
            error(
                “Existing package.json is malformed. “
                “Use —force —apply to back it up and replace it.”
            )
            return 1

        if malformed:
            existing = {}
            warning(
                “Malformed package.json will be replaced after backup.”
            )

        if existing is None:
            existing = {}

        if not malformed:
            issues = validate_existing_sections(existing)

            if issues:
                for issue in issues:
                    error(issue)

                error(
                    “Existing configuration was preserved. “
                    “Correct these fields before regenerating.”
                )

                return 1

        package = build_package(
            root,
            existing,
        )

        serialized = (
            json.dumps(
                package,
                indent=2,
                ensure_ascii=False,
                allow_nan=False,
            )
            + “\n”
        )

        if len(serialized.encode(“utf-8”)) > MAX_PACKAGE_SIZE:
            raise ValueError(
                “Generated package.json exceeds the 5 MiB size limit.”
            )

        # Validate the exact generated JSON.
        validated = json.loads(
            serialized,
            object_pairs_hook=reject_duplicate_keys,
        )

        if not isinstance(validated, dict):
            raise ValueError(
                “Generated package.json is not a JSON object.”
            )

        # Confirm existing top-level fields are preserved.
        if not malformed:
            missing_fields = set(existing) - set(validated)

            if missing_fields:
                raise ValueError(
                    “Existing metadata would be lost: “
                    + “, “.join(sorted(missing_fields))
                )

        info(f”Package name: {package[‘name’]}”)
        info(f”Package version: {package[‘version’]}”)
        info(f”Scripts configured: {len(package[‘scripts’])}”)
        info(
            “Dependencies preserved: “
            f”{len(package[‘dependencies’])}”
        )
        info(
            “Development dependencies preserved: “
            f”{len(package[‘devDependencies’])}”
        )

        if lock_path.exists() or lock_path.is_symlink():
            if lock_path.is_symlink():
                warning(
                    “package-lock.json is a symbolic link. “
                    “It was not read or modified.”
                )
            else:
                warning(
                    “package-lock.json exists. Review its root metadata “
                    “after changing package.json.”
                )

        if package_path.exists():
            current = read_regular_file(package_path)

            if current == serialized:
                success(“package.json is already up to date.”)
                info(“No backup or file replacement was necessary.”)
                return 0

        if not args.apply:
            print(“\nDRY-RUN: Generated package.json preview\n”)
            print(serialized)
            info(“No files were modified.”)
            info(“Use —apply to write the generated manifest.”)
            return 0

        # Back up an existing package before replacement.
        if package_path.exists():
            backup = create_backup(package_path)
            success(f”Backup created: {backup.name}”)

        write_package(
            root,
            package_path,
            serialized,
        )

        success(f”Generated: {package_path}”)
        success(“Generated JSON passed structural validation.”)

        print(“\nSafety summary:”)
        print(“- Existing top-level metadata preserved.”)
        print(“- Existing dependencies preserved.”)
        print(“- Existing custom scripts preserved.”)
        print(“- No packages installed.”)
        print(“- No project scripts executed.”)
        print(“- package-lock.json was not modified.”)
        print(“- No repository files were deleted.”)

        return 0

    except (OSError, ValueError, TypeError) as exc:
        error(f”Package generation failed: {exc}”)
        return 1


if __name__ == “__main__”:
    raise SystemExit(main())