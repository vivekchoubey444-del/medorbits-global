#!/usr/bin/env python3
"""
MedOrbits Global -- Cryptographic Repository Manifest Generator
===============================================================

Features:
- Recursive repository scanning.
- SHA-256 file checksums.
- File size and modification metadata.
- Relative path normalization.
- File permission metadata.
- Symlink detection and exclusion.
- Configurable include/exclude patterns.
- JSON manifest generation.
- Manifest verification.
- Added, removed and modified file detection.
- Atomic manifest writing.
- Optional HMAC-SHA256 manifest authentication.
- Verification reports.
- Dry-run mode.

Manifest format:
{
    "metadata": {
        "application": "MedOrbits Global",
        "manifest_version": "1.0.0",
        "algorithm": "sha256"
    },
    "summary": {},
    "files": []
}

Commands:
    Generate:
        python src/python/scripts/generate_manifest.py \
            --root . \
            --output reports/repository-manifest.json

    Verify:
        python src/python/scripts/generate_manifest.py \
            --root . \
            --verify reports/repository-manifest.json

    Include additional files:
        python src/python/scripts/generate_manifest.py \
            --root . \
            --include "*.py" \
            --include "*.json"

    Authenticate:
        MEDORBITS_MANIFEST_KEY="your-secret-key" \
        python src/python/scripts/generate_manifest.py \
            --root . \
            --sign \
            --output reports/repository-manifest.json

Python: 3.9+
Dependencies: Python standard library only.
"""

from __future__ import annotations

import argparse
import fnmatch
import hashlib
import hmac
import json
import logging
import os
import stat
import sys
import tempfile

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger("medorbits.manifest")

APP_NAME = "MedOrbits Global"
VERSION = "1.0.0"
MANIFEST_SCHEMA_VERSION = "1.0"

DEFAULT_MAX_FILE_SIZE = 500 * 1024 * 1024

DEFAULT_EXCLUDED_DIRECTORIES = {
    ".git",
    "node_modules",
    "__pycache__",
    ".venv",
    "venv",
    ".tox",
    ".mypy_cache",
    ".pytest_cache",
    ".ruff_cache",
    ".next",
    ".nuxt",
    ".turbo",
    "coverage",
    "dist",
    "build",
    "vendor",
    "backups",
    "logs",
    "cache",
    "tmp",
    "temp",
}

DEFAULT_EXCLUDED_FILES = {
    ".DS_Store",
    "Thumbs.db",
    "desktop.ini",
}

SENSITIVE_PATH_PATTERNS = (
    ".env",
    ".env.*",
    "*credentials*",
    "*private-key*",
    "*private_key*",
    "*.pem",
    "*.p12",
    "*.pfx",
    "*.key",
)


class ManifestError(Exception):
    """Base manifest exception."""


class ManifestReadError(ManifestError):
    """Raised when a manifest cannot be read."""


class ManifestWriteError(ManifestError):
    """Raised when a manifest cannot be written."""


class ManifestValidationError(ManifestError):
    """Raised when manifest validation fails."""


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


def utc_timestamp(timestamp: float) -> str:
    """Convert a filesystem timestamp to UTC ISO-8601."""

    return datetime.fromtimestamp(
        timestamp,
        tz=timezone.utc,
    ).isoformat()


def sha256_file(
    path: Path,
    chunk_size: int = 1024 * 1024,
) -> str:
    """Calculate SHA-256 without loading the entire file."""

    digest = hashlib.sha256()

    with path.open("rb") as handle:
        for chunk in iter(
            lambda: handle.read(chunk_size),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def sha256_text(value: str) -> str:
    """Calculate SHA-256 for text."""

    return hashlib.sha256(
        value.encode("utf-8")
    ).hexdigest()


def is_within_root(
    path: Path,
    root: Path,
) -> bool:
    """Check whether a resolved path is within the repository root."""

    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def matches_patterns(
    relative_path: str,
    patterns: Sequence[str],
) -> bool:
    """Match a path against glob patterns."""

    normalized = relative_path.replace("\\", "/")

    return any(
        fnmatch.fnmatchcase(normalized, pattern)
        or fnmatch.fnmatchcase(
            Path(normalized).name,
            pattern,
        )
        for pattern in patterns
    )


def is_excluded(
    path: Path,
    root: Path,
    excluded_directories: set[str],
    excluded_files: set[str],
    exclude_patterns: Sequence[str],
) -> bool:
    """Determine whether a repository path is excluded."""

    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    if path.name in excluded_files:
        return True

    if any(
        part in excluded_directories
        for part in relative.parts[:-1]
    ):
        return True

    return matches_patterns(
        relative.as_posix(),
        exclude_patterns,
    )


def is_sensitive_path(relative_path: str) -> bool:
    """Identify paths that may contain sensitive material."""

    name = Path(relative_path).name.lower()

    return any(
        fnmatch.fnmatchcase(name, pattern.lower())
        for pattern in SENSITIVE_PATH_PATTERNS
    )


def get_file_metadata(
    path: Path,
    root: Path,
    max_file_size: int,
    include_sensitive: bool,
) -> dict[str, Any]:
    """Collect metadata and checksum for one regular file."""

    relative = path.relative_to(root).as_posix()

    if path.is_symlink():
        raise ManifestValidationError(
            f"Symbolic links are not supported: {relative}"
        )

    try:
        stat_result = path.stat(follow_symlinks=False)
    except OSError as exc:
        raise ManifestReadError(
            f"Unable to stat {relative}: {exc}"
        ) from exc

    if not stat.S_ISREG(stat_result.st_mode):
        raise ManifestValidationError(
            f"Not a regular file: {relative}"
        )

    if stat_result.st_size > max_file_size:
        raise ManifestValidationError(
            f"File exceeds size limit: {relative}"
        )

    sensitive = is_sensitive_path(relative)

    if sensitive and not include_sensitive:
        checksum = None
        integrity_status = "excluded_sensitive"
    else:
        checksum = sha256_file(path)
        integrity_status = "hashed"

    return {
        "path": relative,
        "name": path.name,
        "extension": path.suffix.lower(),
        "size_bytes": stat_result.st_size,
        "sha256": checksum,
        "modified_at": utc_timestamp(stat_result.st_mtime),
        "mode": oct(stat.S_IMODE(stat_result.st_mode)),
        "executable": bool(
            stat_result.st_mode
            & (
                stat.S_IXUSR
                | stat.S_IXGRP
                | stat.S_IXOTH
            )
        ),
        "hidden": any(
            part.startswith(".")
            for part in Path(relative).parts
        ),
        "sensitive": sensitive,
        "integrity_status": integrity_status,
    }


def discover_files(
    root: Path,
    excluded_directories: set[str],
    excluded_files: set[str],
    exclude_patterns: Sequence[str],
    include_patterns: Sequence[str],
) -> list[Path]:
    """Discover regular files without following symlinks."""

    results = []

    def on_error(error: OSError) -> None:
        LOGGER.warning(
            "Directory traversal error: %s",
            error,
        )

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=on_error,
    ):
        current_path = Path(current)

        directories[:] = [
            name
            for name in directories
            if name not in excluded_directories
            and not name.startswith(".git")
            and not (current_path / name).is_symlink()
        ]

        for filename in filenames:
            path = current_path / filename

            if path.is_symlink():
                continue

            if not path.is_file():
                continue

            if is_excluded(
                path,
                root,
                excluded_directories,
                excluded_files,
                exclude_patterns,
            ):
                continue

            relative = path.relative_to(root).as_posix()

            if include_patterns and not matches_patterns(
                relative,
                include_patterns,
            ):
                continue

            results.append(path)

    return sorted(results)


def build_summary(
    files: Sequence[dict[str, Any]],
) -> dict[str, Any]:
    """Build manifest statistics."""

    extensions = Counter(
        item["extension"] or "[no extension]"
        for item in files
    )

    return {
        "total_files": len(files),
        "hashed_files": sum(
            item["integrity_status"] == "hashed"
            for item in files
        ),
        "sensitive_files": sum(
            item["sensitive"]
            for item in files
        ),
        "excluded_sensitive_files": sum(
            item["integrity_status"] == "excluded_sensitive"
            for item in files
        ),
        "total_size_bytes": sum(
            item["size_bytes"]
            for item in files
        ),
        "total_size_mb": round(
            sum(item["size_bytes"] for item in files)
            / (1024 * 1024),
            3,
        ),
        "extensions": dict(extensions),
    }


def canonical_manifest_payload(
    manifest: dict[str, Any],
) -> bytes:
    """Serialize the unsigned manifest deterministically."""

    payload = {
        key: value
        for key, value in manifest.items()
        if key != "authentication"
    }

    return json.dumps(
        payload,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")


def sign_manifest(
    manifest: dict[str, Any],
    secret: str,
) -> dict[str, Any]:
    """Add an HMAC-SHA256 authentication signature."""

    if not secret:
        raise ManifestValidationError(
            "Manifest signing key cannot be empty."
        )

    signature = hmac.new(
        secret.encode("utf-8"),
        canonical_manifest_payload(manifest),
        hashlib.sha256,
    ).hexdigest()

    manifest["authentication"] = {
        "algorithm": "hmac-sha256",
        "signature": signature,
    }

    return manifest


def verify_manifest_signature(
    manifest: dict[str, Any],
    secret: str,
) -> bool:
    """Verify the manifest’s HMAC signature."""

    authentication = manifest.get("authentication")

    if not isinstance(authentication, dict):
        raise ManifestValidationError(
            "Manifest does not contain authentication metadata."
        )

    if authentication.get("algorithm") != "hmac-sha256":
        raise ManifestValidationError(
            "Unsupported manifest authentication algorithm."
        )

    expected = authentication.get("signature")

    if not isinstance(expected, str):
        raise ManifestValidationError(
            "Manifest signature is missing."
        )

    actual = hmac.new(
        secret.encode("utf-8"),
        canonical_manifest_payload(manifest),
        hashlib.sha256,
    ).hexdigest()

    return hmac.compare_digest(
        expected,
        actual,
    )


def validate_manifest_structure(
    manifest: Any,
) -> dict[str, Any]:
    """Validate basic manifest structure before verification."""

    if not isinstance(manifest, dict):
        raise ManifestValidationError(
            "Manifest root must be a JSON object."
        )

    metadata = manifest.get("metadata")
    files = manifest.get("files")

    if not isinstance(metadata, dict):
        raise ManifestValidationError(
            "Manifest metadata is missing or invalid."
        )

    if metadata.get("algorithm") != "sha256":
        raise ManifestValidationError(
            "Unsupported manifest hash algorithm."
        )

    if not isinstance(files, list):
        raise ManifestValidationError(
            "Manifest files must be an array."
        )

    seen_paths = set()

    for item in files:
        if not isinstance(item, dict):
            raise ManifestValidationError(
                "Manifest contains an invalid file entry."
            )

        relative = item.get("path")
        digest = item.get("sha256")

        if not isinstance(relative, str) or not relative:
            raise ManifestValidationError(
                "Manifest contains an invalid file path."
            )

        candidate = Path(relative)

        if (
            candidate.is_absolute()
            or ".." in candidate.parts
            or "\\" in relative
            or relative.startswith("/")
        ):
            raise ManifestValidationError(
                f"Unsafe manifest path: {relative}"
            )

        if relative in seen_paths:
            raise ManifestValidationError(
                f"Duplicate manifest path: {relative}"
            )

        seen_paths.add(relative)

        if digest is not None and (
            not isinstance(digest, str)
            or len(digest) != 64
            or any(
                character not in "0123456789abcdef"
                for character in digest.lower()
            )
        ):
            raise ManifestValidationError(
                f"Invalid SHA-256 value for {relative}"
            )

    return manifest


def generate_manifest(
    root: Path,
    include_patterns: Sequence[str] = (),
    exclude_patterns: Sequence[str] = (),
    include_sensitive: bool = False,
    max_file_size: int = DEFAULT_MAX_FILE_SIZE,
) -> dict[str, Any]:
    """Generate a repository manifest."""

    root = root.resolve()

    if not root.is_dir():
        raise ManifestValidationError(
            f"Repository root does not exist: {root}"
        )

    files = discover_files(
        root=root,
        excluded_directories=DEFAULT_EXCLUDED_DIRECTORIES,
        excluded_files=DEFAULT_EXCLUDED_FILES,
        exclude_patterns=exclude_patterns,
        include_patterns=include_patterns,
    )

    LOGGER.info(
        "Discovered %d files for manifest generation.",
        len(files),
    )

    records = []
    errors = []

    for index, path in enumerate(files, start=1):
        try:
            record = get_file_metadata(
                path,
                root,
                max_file_size,
                include_sensitive,
            )

            records.append(record)

            LOGGER.debug(
                "Hashed %d/%d: %s",
                index,
                len(files),
                record["path"],
            )

        except (
            OSError,
            ManifestError,
        ) as exc:
            LOGGER.warning(
                "Unable to include %s: %s",
                path,
                exc,
            )

            errors.append({
                "path": path.relative_to(root).as_posix(),
                "error": str(exc),
            })

    manifest = {
        "metadata": {
            "application": APP_NAME,
            "generator": "generate_manifest.py",
            "generator_version": VERSION,
            "manifest_schema_version": MANIFEST_SCHEMA_VERSION,
            "algorithm": "sha256",
            "generated_at": datetime.now(
                timezone.utc
            ).isoformat(),
            "repository_root": str(root),
        },
        "summary": build_summary(records),
        "files": records,
        "errors": errors,
    }

    return manifest


def atomic_write_json(
    path: Path,
    data: dict[str, Any],
) -> None:
    """Write JSON atomically."""

    if path.is_symlink():
        raise ManifestWriteError(
            "Refusing to overwrite a symbolic link."
        )

    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{path.name}.",
        suffix=".tmp",
        dir=str(path.parent),
    )

    os.close(descriptor)

    temporary = Path(temporary_name)

    try:
        with temporary.open(
            "w",
            encoding="utf-8",
        ) as handle:
            json.dump(
                data,
                handle,
                indent=2,
                ensure_ascii=False,
            )

            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())

        if path.is_symlink():
            raise ManifestWriteError(
                "Destination became a symbolic link."
            )

        os.replace(temporary, path)

    except OSError as exc:
        raise ManifestWriteError(
            f"Unable to write manifest: {exc}"
        ) from exc

    finally:
        temporary.unlink(missing_ok=True)


def load_manifest(path: Path) -> dict[str, Any]:
    """Load and validate an existing manifest."""

    if path.is_symlink():
        raise ManifestReadError(
            "Manifest cannot be a symbolic link."
        )

    if not path.is_file():
        raise ManifestReadError(
            f"Manifest does not exist: {path}"
        )

    try:
        with path.open(
            "r",
            encoding="utf-8",
        ) as handle:
            data = json.load(handle)

    except (OSError, json.JSONDecodeError) as exc:
        raise ManifestReadError(
            f"Unable to read manifest: {exc}"
        ) from exc

    return validate_manifest_structure(data)


def verify_manifest(
    root: Path,
    manifest: dict[str, Any],
    include_sensitive: bool = False,
    max_file_size: int = DEFAULT_MAX_FILE_SIZE,
) -> dict[str, Any]:
    """
    Verify current repository state against an existing manifest.

    Reports:
    - Added files.
    - Removed files.
    - Modified files.
    - Unverifiable files.
    """

    root = root.resolve()

    expected_files = {
        item["path"]: item
        for item in manifest["files"]
    }

    current_paths = set()
    added = []
    modified = []
    unverifiable = []
    unchanged = []

    for relative, expected in expected_files.items():
        target = root / relative

        try:
            resolved = target.resolve(strict=False)

            if not is_within_root(resolved, root):
                unverifiable.append({
                    "path": relative,
                    "reason": "Path escapes repository root.",
                })
                continue

            if target.is_symlink():
                unverifiable.append({
                    "path": relative,
                    "reason": "Symbolic link detected.",
                })
                continue

            if not target.exists():
                continue

            if not target.is_file():
                unverifiable.append({
                    "path": relative,
                    "reason": "Path is not a regular file.",
                })
                continue

            current_paths.add(relative)

            if target.stat().st_size > max_file_size:
                unverifiable.append({
                    "path": relative,
                    "reason": "File exceeds verification size limit.",
                })
                continue

            expected_hash = expected.get("sha256")

            if expected_hash is None:
                unverifiable.append({
                    "path": relative,
                    "reason": "Original file was excluded from hashing.",
                })
                continue

            actual_hash = sha256_file(target)

            if actual_hash == expected_hash:
                unchanged.append(relative)
            else:
                modified.append({
                    "path": relative,
                    "expected_sha256": expected_hash,
                    "actual_sha256": actual_hash,
                })

        except OSError as exc:
            unverifiable.append({
                "path": relative,
                "reason": str(exc),
            })

    # Discover additional files that are not in the manifest.
    existing_files = discover_files(
        root=root,
        excluded_directories=DEFAULT_EXCLUDED_DIRECTORIES,
        excluded_files=DEFAULT_EXCLUDED_FILES,
        exclude_patterns=(),
        include_patterns=(),
    )

    for path in existing_files:
        relative = path.relative_to(root).as_posix()

        if relative in expected_files:
            continue

        if (
            is_sensitive_path(relative)
            and not include_sensitive
        ):
            continue

        added.append(relative)

    removed = [
        relative
        for relative in expected_files
        if not (root / relative).exists()
    ]

    return {
        "verified_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "repository_root": str(root),
        "manifest_generated_at": manifest["metadata"].get(
            "generated_at"
        ),
        "summary": {
            "expected_files": len(expected_files),
            "unchanged_files": len(unchanged),
            "added_files": len(added),
            "removed_files": len(removed),
            "modified_files": len(modified),
            "unverifiable_files": len(unverifiable),
            "integrity_passed": (
                not added
                and not removed
                and not modified
                and not unverifiable
            ),
        },
        "unchanged": unchanged,
        "added": sorted(added),
        "removed": sorted(removed),
        "modified": modified,
        "unverifiable": unverifiable,
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Generate or verify a MedOrbits repository manifest."
        )
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--output",
        default="reports/repository-manifest.json",
        help="Generated manifest destination.",
    )

    parser.add_argument(
        "--verify",
        help="Verify against an existing manifest.",
    )

    parser.add_argument(
        "--report",
        help="Optional verification report destination.",
    )

    parser.add_argument(
        "--include",
        action="append",
        default=[],
        help="Include glob pattern. Can be repeated.",
    )

    parser.add_argument(
        "--exclude",
        action="append",
        default=[],
        help="Additional exclusion glob pattern.",
    )

    parser.add_argument(
        "--include-sensitive",
        action="store_true",
        help="Include hashes of sensitive filenames.",
    )

    parser.add_argument(
        "--sign",
        action="store_true",
        help="Authenticate generated manifest with HMAC-SHA256.",
    )

    parser.add_argument(
        "--verify-signature",
        action="store_true",
        help="Verify the HMAC signature before file verification.",
    )

    parser.add_argument(
        "--max-file-size",
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help="Maximum file size to hash, in bytes.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Generate manifest in memory without writing it.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    if args.max_file_size < 1:
        parser.error("--max-file-size must be positive.")

    root = Path(args.root).expanduser().resolve()

    if not root.is_dir():
        LOGGER.error(
            "Repository root does not exist: %s",
            root,
        )
        return 2

    secret = os.environ.get(
        "MEDORBITS_MANIFEST_KEY"
    )

    try:
        if args.verify:
            manifest_path = (
                Path(args.verify).expanduser().resolve()
            )

            if manifest_path.is_symlink():
                raise ManifestReadError(
                    "Manifest cannot be a symbolic link."
                )

            manifest = load_manifest(manifest_path)

            if args.verify_signature:
                if not secret:
                    raise ManifestValidationError(
                        "MEDORBITS_MANIFEST_KEY is required "
                        "for signature verification."
                    )

                if not verify_manifest_signature(
                    manifest,
                    secret,
                ):
                    LOGGER.error(
                        "Manifest authentication failed."
                    )
                    return 1

                LOGGER.info(
                    "Manifest authentication successful."
                )

            result = verify_manifest(
                root=root,
                manifest=manifest,
                include_sensitive=args.include_sensitive,
                max_file_size=args.max_file_size,
            )

            print(
                json.dumps(
                    result["summary"],
                    indent=2,
                )
            )

            if args.report:
                report_path = (
                    Path(args.report).expanduser().resolve()
                )

                atomic_write_json(
                    report_path,
                    result,
                )

                LOGGER.info(
                    "Verification report: %s",
                    report_path,
                )

            if result["summary"]["integrity_passed"]:
                LOGGER.info(
                    "Repository integrity verification passed."
                )
                return 0

            LOGGER.error(
                "Repository integrity verification failed."
            )

            if args.verbose:
                print(
                    json.dumps(
                        result,
                        indent=2,
                    )
                )

            return 1

        if args.verify_signature:
            parser.error(
                "--verify-signature requires --verify."
            )

        manifest = generate_manifest(
            root=root,
            include_patterns=args.include,
            exclude_patterns=args.exclude,
            include_sensitive=args.include_sensitive,
            max_file_size=args.max_file_size,
        )

        if args.sign:
            if not secret:
                raise ManifestValidationError(
                    "MEDORBITS_MANIFEST_KEY is required "
                    "when using --sign."
                )

            sign_manifest(
                manifest,
                secret,
            )

        LOGGER.info(
            "Manifest generated for %d files.",
            manifest["summary"]["total_files"],
        )

        LOGGER.info(
            "Total repository size: %s MB",
            manifest["summary"]["total_size_mb"],
        )

        if args.dry_run:
            LOGGER.info(
                "Dry run completed. Manifest was not written."
            )
            return 0

        output = Path(args.output).expanduser()

        if not output.is_absolute():
            output = root / output

        output = output.resolve()

        if output == root or is_within_root(output, root) and (
            output.exists() and output.is_dir()
        ):
            raise ManifestValidationError(
                "Manifest output must be a file path."
            )

        if output.is_relative_to(root):
            relative_output = output.relative_to(root).as_posix()

            if relative_output in args.exclude:
                raise ManifestValidationError(
                    "Manifest output matches an exclusion pattern."
                )

        atomic_write_json(
            output,
            manifest,
        )

        LOGGER.info(
            "Manifest successfully written: %s",
            output,
        )

        if manifest["errors"]:
            LOGGER.warning(
                "%d files could not be included.",
                len(manifest["errors"]),
            )
            return 1

        return 0

    except (
        ManifestError,
        OSError,
        ValueError,
        TypeError,
    ) as exc:
        LOGGER.error(
            "Manifest operation failed: %s",
            exc,
        )
        return 2


if __name__ == "__main__":
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning("Manifest operation interrupted.")
        sys.exit(130)
