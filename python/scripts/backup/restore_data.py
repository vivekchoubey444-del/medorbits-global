#!/usr/bin/env python3
"""
MedOrbits Global -- Data Restore Utility
=========================================

Features:
- Restore files from ZIP backups.
- ZIP archive integrity verification.
- SHA-256 checksum verification.
- Path traversal protection.
- Symbolic-link rejection.
- Duplicate archive path detection.
- ZIP bomb protection.
- Selective file restoration.
- Include and exclude patterns.
- Existing-file overwrite protection.
- Pre-restore backup creation.
- Atomic file restoration.
- Dry-run preview.
- JSON restore reports.
- Restore summary and exit codes.

Python: 3.9+
Dependencies: Python standard library only.

Examples:

    # Preview restoration
    python src/python/scripts/restore_data.py \
        --archive backups/medorbits-backup.zip \
        --target .

    # Restore files
    python src/python/scripts/restore_data.py \
        --archive backups/medorbits-backup.zip \
        --target . \
        --apply

    # Restore selected directory
    python src/python/scripts/restore_data.py \
        --archive backups/medorbits-backup.zip \
        --target . \
        --include "data/*" \
        --apply

    # Allow replacing existing files
    python src/python/scripts/restore_data.py \
        --archive backups/medorbits-backup.zip \
        --target . \
        --overwrite \
        --apply

    # Verify archive without restoring
    python src/python/scripts/restore_data.py \
        --archive backups/medorbits-backup.zip \
        --verify-only
"""

from __future__ import annotations

import argparse
import fnmatch
import hashlib
import json
import logging
import os
import re
import shutil
import stat
import sys
import tempfile
import zipfile

from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger("medorbits.restore_data")

APP_NAME = "MedOrbits Global"
VERSION = "1.0.0"

MAX_ARCHIVE_BYTES = 5 * 1024 * 1024 * 1024
MAX_TOTAL_UNCOMPRESSED_BYTES = 10 * 1024 * 1024 * 1024
MAX_FILE_BYTES = 1024 * 1024 * 1024
MAX_FILES = 100_000
MAX_COMPRESSION_RATIO = 200
CHUNK_SIZE = 1024 * 1024

MANIFEST_NAMES = {
    "manifest.json",
    "backup_manifest.json",
    "checksums.json",
}


class RestoreError(Exception):
    """Base restore exception."""


class RestoreValidationError(RestoreError):
    """Invalid backup or restore configuration."""


class RestoreExecutionError(RestoreError):
    """Restore operation failure."""


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as handle:
        for chunk in iter(
            lambda: handle.read(CHUNK_SIZE),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def validate_archive_path(name: str) -> PurePosixPath:
    """Reject unsafe archive paths."""

    if not name or "\x00" in name:
        raise RestoreValidationError(
            "Archive contains an empty or invalid path."
        )

    normalized = name.replace("\\", "/")

    if normalized.startswith("/"):
        raise RestoreValidationError(
            f"Absolute archive path rejected: {name}"
        )

    if re.match(r"^[A-Za-z]:", normalized):
        raise RestoreValidationError(
            f"Windows absolute path rejected: {name}"
        )

    path = PurePosixPath(normalized)

    if any(part in {"", ".", ".."} for part in path.parts):
        raise RestoreValidationError(
            f"Unsafe archive path rejected: {name}"
        )

    if not path.parts:
        raise RestoreValidationError(
            f"Invalid archive path: {name}"
        )

    return path


def is_symlink_info(info: zipfile.ZipInfo) -> bool:
    """Identify Unix symbolic-link entries."""

    mode = info.external_attr >> 16

    return stat.S_ISLNK(mode)


def is_regular_file_info(info: zipfile.ZipInfo) -> bool:
    """Accept ordinary files and directory entries only."""

    mode = info.external_attr >> 16

    if mode == 0:
        return True

    file_type = stat.S_IFMT(mode)

    return file_type in {
        0,
        stat.S_IFREG,
        stat.S_IFDIR,
    }


def validate_archive_file(
    archive: Path,
    max_bytes: int,
) -> None:
    if archive.is_symlink():
        raise RestoreValidationError(
            "Backup archive cannot be a symbolic link."
        )

    if not archive.is_file():
        raise RestoreValidationError(
            f"Backup archive not found: {archive}"
        )

    if archive.stat().st_size > max_bytes:
        raise RestoreValidationError(
            "Backup archive exceeds the configured size limit."
        )

    if not zipfile.is_zipfile(archive):
        raise RestoreValidationError(
            "Backup file is not a valid ZIP archive."
        )


def safe_target_path(
    root: Path,
    relative: PurePosixPath,
) -> Path:
    """Resolve a restore path and ensure it remains inside target root."""

    root = root.resolve(strict=True)

    destination = root.joinpath(
        *relative.parts
    )

    # Check existing ancestors for symlinks before resolving.
    current = root

    for part in relative.parts:
        current = current / part

        if current.is_symlink():
            raise RestoreValidationError(
                f"Symbolic-link destination rejected: {current}"
            )

    resolved = destination.resolve(
        strict=False
    )

    try:
        resolved.relative_to(root)
    except ValueError as exc:
        raise RestoreValidationError(
            f"Restore path escapes target directory: {relative}"
        ) from exc

    return resolved


def matches_patterns(
    relative_path: str,
    patterns: Sequence[str],
) -> bool:
    return any(
        fnmatch.fnmatchcase(
            relative_path,
            pattern,
        )
        or fnmatch.fnmatchcase(
            Path(relative_path).name,
            pattern,
        )
        for pattern in patterns
    )


def selected_path(
    relative_path: str,
    include_patterns: Sequence[str],
    exclude_patterns: Sequence[str],
) -> bool:
    if include_patterns and not matches_patterns(
        relative_path,
        include_patterns,
    ):
        return False

    if exclude_patterns and matches_patterns(
        relative_path,
        exclude_patterns,
    ):
        return False

    return True


def inspect_archive(
    archive: zipfile.ZipFile,
    max_files: int,
    max_total_bytes: int,
    max_file_bytes: int,
) -> list[dict[str, Any]]:
    """Inspect every archive entry before extracting any content."""

    infos = archive.infolist()

    if len(infos) > max_files:
        raise RestoreValidationError(
            "Archive contains too many entries."
        )

    records = []
    seen_paths = set()
    total_size = 0

    for info in infos:
        if info.is_dir():
            continue

        relative = validate_archive_path(
            info.filename
        )

        normalized = relative.as_posix()

        if normalized in seen_paths:
            raise RestoreValidationError(
                f"Duplicate archive path: {normalized}"
            )

        seen_paths.add(normalized)

        if is_symlink_info(info):
            raise RestoreValidationError(
                f"Symbolic link in archive rejected: {normalized}"
            )

        if not is_regular_file_info(info):
            raise RestoreValidationError(
                f"Unsupported archive entry type: {normalized}"
            )

        if info.flag_bits & 0x1:
            raise RestoreValidationError(
                f"Encrypted archive entry is unsupported: {normalized}"
            )

        if info.file_size > max_file_bytes:
            raise RestoreValidationError(
                f"Archive entry exceeds file size limit: {normalized}"
            )

        total_size += info.file_size

        if total_size > max_total_bytes:
            raise RestoreValidationError(
                "Archive exceeds total uncompressed size limit."
            )

        if info.file_size > 0:
            if info.compress_size == 0:
                raise RestoreValidationError(
                    f"Invalid compressed size: {normalized}"
                )

            ratio = info.file_size / info.compress_size

            if ratio > MAX_COMPRESSION_RATIO:
                raise RestoreValidationError(
                    f"Suspicious compression ratio: {normalized}"
                )

        records.append({
            "info": info,
            "path": normalized,
            "size_bytes": info.file_size,
            "compressed_bytes": info.compress_size,
        })

    return records


def find_manifest(
    records: list[dict[str, Any]],
) -> Optional[str]:
    """Find a recognized checksum manifest in the archive."""

    candidates = [
        item["path"]
        for item in records
        if PurePosixPath(item["path"]).name.lower()
        in MANIFEST_NAMES
    ]

    if len(candidates) > 1:
        raise RestoreValidationError(
            "Multiple possible checksum manifests found. "
            "Archive format is ambiguous."
        )

    return candidates[0] if candidates else None


def parse_manifest(
    archive: zipfile.ZipFile,
    manifest_path: Optional[str],
) -> dict[str, str]:
    """
    Read supported checksum manifest structures.

    Supported examples:

        {"files": [{"path": "data/a.json", "sha256": "..."}]}

        {"files": {"data/a.json": "..."}}

        {"data/a.json": "..."}
    """

    if not manifest_path:
        return {}

    try:
        raw = archive.read(manifest_path)

        data = json.loads(
            raw.decode("utf-8")
        )

    except (
        KeyError,
        UnicodeError,
        json.JSONDecodeError,
    ) as exc:
        raise RestoreValidationError(
            "Unable to parse archive checksum manifest."
        ) from exc

    if not isinstance(data, dict):
        raise RestoreValidationError(
            "Checksum manifest must be a JSON object."
        )

    entries = data.get(
        "files",
        data,
    )

    checksums = {}

    if isinstance(entries, list):
        for entry in entries:
            if not isinstance(entry, dict):
                continue

            path = (
                entry.get("path")
                or entry.get("relative_path")
                or entry.get("file")
            )

            checksum = (
                entry.get("sha256")
                or entry.get("checksum")
                or entry.get("hash")
            )

            if path and checksum:
                checksums[str(path)] = str(checksum)

    elif isinstance(entries, dict):
        for path, value in entries.items():
            if isinstance(value, str):
                checksums[str(path)] = value

            elif isinstance(value, dict):
                checksum = (
                    value.get("sha256")
                    or value.get("checksum")
                    or value.get("hash")
                )

                if checksum:
                    checksums[str(path)] = str(checksum)

    else:
        raise RestoreValidationError(
            "Unsupported checksum manifest structure."
        )

    for path, checksum in checksums.items():
        validate_archive_path(path)

        if not re.fullmatch(
            r"[a-fA-F0-9]{64}",
            checksum,
        ):
            raise RestoreValidationError(
                f"Invalid SHA-256 checksum for {path}"
            )

    return checksums


def verify_archive(
    archive: zipfile.ZipFile,
    records: list[dict[str, Any]],
    checksums: dict[str, str],
) -> dict[str, Any]:
    """Check ZIP CRC and any supplied SHA-256 checksums."""

    try:
        bad_member = archive.testzip()

    except (OSError, zipfile.BadZipFile, RuntimeError) as exc:
        raise RestoreValidationError(
            f"ZIP integrity verification failed: {exc}"
        ) from exc

    if bad_member:
        raise RestoreValidationError(
            f"ZIP CRC check failed: {bad_member}"
        )

    verified = 0
    unverifiable = 0
    failures = []

    for record in records:
        path = record["path"]

        if path not in checksums:
            unverifiable += 1
            continue

        digest = hashlib.sha256()

        with archive.open(record["info"]) as handle:
            for chunk in iter(
                lambda: handle.read(CHUNK_SIZE),
                b"",
            ):
                digest.update(chunk)

        actual = digest.hexdigest()
        expected = checksums[path].lower()

        if actual != expected:
            failures.append(path)
        else:
            verified += 1

    return {
        "crc_passed": True,
        "checksums_verified": verified,
        "checksums_unavailable": unverifiable,
        "checksum_failures": failures,
        "manifest_available": bool(checksums),
        "sha256_verification_passed": not failures,
    }


def create_pre_restore_backup(
    target_root: Path,
    selected_files: list[dict[str, Any]],
) -> Optional[Path]:
    """Back up existing files before replacing them."""

    existing = [
        item
        for item in selected_files
        if item["destination"].is_file()
    ]

    if not existing:
        return None

    backup_dir = target_root / "backups" / "pre-restore"

    backup_dir.mkdir(
        parents=True,
        exist_ok=True,
    )

    timestamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%dT%H%M%SZ")

    backup_path = backup_dir / (
        f"pre-restore-{timestamp}.zip"
    )

    if backup_path.exists() or backup_path.is_symlink():
        raise RestoreExecutionError(
            "Pre-restore backup already exists."
        )

    temporary = backup_path.with_name(
        f".{backup_path.name}.tmp"
    )

    try:
        with zipfile.ZipFile(
            temporary,
            mode="x",
            compression=zipfile.ZIP_DEFLATED,
        ) as backup:
            for item in existing:
                destination = item["destination"]

                relative = destination.relative_to(
                    target_root
                )

                backup.write(
                    destination,
                    arcname=relative.as_posix(),
                )

        os.replace(
            temporary,
            backup_path,
        )

        return backup_path

    except Exception:
        temporary.unlink(missing_ok=True)
        backup_path.unlink(missing_ok=True)
        raise


def restore_one_file(
    archive: zipfile.ZipFile,
    info: zipfile.ZipInfo,
    destination: Path,
    expected_size: int,
) -> str:
    """Restore one file using a temporary file and atomic replacement."""

    if destination.is_symlink():
        raise RestoreExecutionError(
            f"Destination is a symbolic link: {destination}"
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    if destination.is_symlink():
        raise RestoreExecutionError(
            f"Destination parent contains a symbolic link: {destination}"
        )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{destination.name}.",
        suffix=".restore",
        dir=str(destination.parent),
    )

    os.close(descriptor)

    temporary = Path(temporary_name)
    digest = hashlib.sha256()
    written = 0

    try:
        with archive.open(info) as source:
            with temporary.open("wb") as output:
                while True:
                    chunk = source.read(CHUNK_SIZE)

                    if not chunk:
                        break

                    written += len(chunk)

                    if written > expected_size:
                        raise RestoreExecutionError(
                            f"Unexpected data size: {info.filename}"
                        )

                    digest.update(chunk)
                    output.write(chunk)

                output.flush()
                os.fsync(output.fileno())

        if written != expected_size:
            raise RestoreExecutionError(
                f"Restored file size mismatch: {info.filename}"
            )

        if destination.is_symlink():
            raise RestoreExecutionError(
                "Destination became a symbolic link."
            )

        os.replace(
            temporary,
            destination,
        )

        return digest.hexdigest()

    except Exception:
        temporary.unlink(missing_ok=True)
        raise


def build_restore_plan(
    root: Path,
    records: list[dict[str, Any]],
    include_patterns: Sequence[str],
    exclude_patterns: Sequence[str],
    overwrite: bool,
) -> list[dict[str, Any]]:
    """Build and validate the full restore plan."""

    plan = []

    for record in records:
        relative = record["path"]

        if not selected_path(
            relative,
            include_patterns,
            exclude_patterns,
        ):
            continue

        relative_path = validate_archive_path(
            relative
        )

        destination = safe_target_path(
            root,
            relative_path,
        )

        if destination.exists() and not destination.is_file():
            raise RestoreValidationError(
                f"Destination is not a regular file: {destination}"
            )

        if destination.exists() and not overwrite:
            status = "skipped_exists"
        else:
            status = "ready"

        plan.append({
            "path": relative,
            "destination": destination,
            "size_bytes": record["size_bytes"],
            "info": record["info"],
            "status": status,
        })

    return plan


def execute_restore(
    archive: zipfile.ZipFile,
    plan: list[dict[str, Any]],
    target_root: Path,
    overwrite: bool,
    dry_run: bool,
    backup_existing: bool,
    checksums: dict[str, str],
) -> dict[str, Any]:
    """Execute the selected restore plan."""

    ready = [
        item
        for item in plan
        if item["status"] == "ready"
    ]

    skipped = [
        item
        for item in plan
        if item["status"] == "skipped_exists"
    ]

    if dry_run:
        return {
            "restored": 0,
            "skipped": len(skipped),
            "failed": 0,
            "backup": None,
            "files": [
                {
                    "path": item["path"],
                    "status": item["status"],
                    "size_bytes": item["size_bytes"],
                }
                for item in plan
            ],
        }

    if skipped and not overwrite:
        LOGGER.info(
            "%d existing files will be skipped.",
            len(skipped),
        )

    backup_path = None

    if backup_existing and overwrite:
        backup_path = create_pre_restore_backup(
            target_root,
            ready,
        )

    restored = 0
    failures = []
    file_results = []

    for item in ready:
        relative = item["path"]

        try:
            digest = restore_one_file(
                archive=archive,
                info=item["info"],
                destination=item["destination"],
                expected_size=item["size_bytes"],
            )

            expected = checksums.get(relative)

            if expected and digest != expected.lower():
                raise RestoreExecutionError(
                    f"SHA-256 mismatch after restore: {relative}"
                )

            restored += 1

            file_results.append({
                "path": relative,
                "status": "restored",
                "sha256": digest,
            })

        except Exception as exc:
            LOGGER.error(
                "Failed to restore %s: %s",
                relative,
                exc,
            )

            failures.append({
                "path": relative,
                "error": str(exc),
            })

            file_results.append({
                "path": relative,
                "status": "failed",
            })

    file_results.extend(
        {
            "path": item["path"],
            "status": "skipped_exists",
        }
        for item in skipped
    )

    return {
        "restored": restored,
        "skipped": len(skipped),
        "failed": len(failures),
        "backup": (
            str(backup_path)
            if backup_path
            else None
        ),
        "failures": failures,
        "files": file_results,
    }


def write_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    if destination.is_symlink():
        raise RestoreExecutionError(
            "Report destination cannot be a symbolic link."
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    content = (
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
            default=str,
        ) + "\n"
    ).encode("utf-8")

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{destination.name}.",
        suffix=".tmp",
        dir=str(destination.parent),
    )

    os.close(descriptor)

    temporary = Path(temporary_name)

    try:
        with temporary.open("wb") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if destination.is_symlink():
            raise RestoreExecutionError(
                "Report destination became a symbolic link."
            )

        os.replace(
            temporary,
            destination,
        )

    finally:
        temporary.unlink(missing_ok=True)


def print_plan(plan: list[dict[str, Any]]) -> None:
    print("\nMEDORBITS RESTORE PLAN")
    print("=" * 75)

    for item in plan:
        print(
            f"{item[‘status’]:<18} "
            f"{item[‘size_bytes’]:>12} bytes  "
            f"{item[‘path’]}"
        )

    print("-" * 75)

    print(
        f"Total files: {len(plan)}"
    )

    print(
        "Total size: "
        f"{sum(item[‘size_bytes’] for item in plan):,} bytes"
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Restore MedOrbits Global files from ZIP backups."
        )
    )

    parser.add_argument(
        "--archive",
        required=True,
        help="ZIP backup archive.",
    )

    parser.add_argument(
        "--target",
        default=".",
        help="Restore destination root.",
    )

    parser.add_argument(
        "--include",
        action="append",
        default=[],
        help="Include path pattern. Repeatable.",
    )

    parser.add_argument(
        "--exclude",
        action="append",
        default=[],
        help="Exclude path pattern. Repeatable.",
    )

    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Allow replacing existing files.",
    )

    parser.add_argument(
        "--no-backup",
        action="store_true",
        help="Do not back up existing files before overwrite.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Execute restoration. Without this, only preview.",
    )

    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Verify archive integrity without restoring.",
    )

    parser.add_argument(
        "--report",
        help="Optional JSON report output path.",
    )

    parser.add_argument(
        "--max-archive-bytes",
        type=int,
        default=MAX_ARCHIVE_BYTES,
    )

    parser.add_argument(
        "--max-total-bytes",
        type=int,
        default=MAX_TOTAL_UNCOMPRESSED_BYTES,
    )

    parser.add_argument(
        "--max-file-bytes",
        type=int,
        default=MAX_FILE_BYTES,
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    for value in (
        args.max_archive_bytes,
        args.max_total_bytes,
        args.max_file_bytes,
    ):
        if value < 1:
            parser.error("Size limits must be positive.")

    archive_path = Path(
        args.archive
    ).expanduser().resolve()

    target_root = Path(
        args.target
    ).expanduser().resolve()

    try:
        validate_archive_file(
            archive_path,
            args.max_archive_bytes,
        )

        if target_root.is_symlink():
            raise RestoreValidationError(
                "Target root cannot be a symbolic link."
            )

        target_root.mkdir(
            parents=True,
            exist_ok=True,
        )

        with zipfile.ZipFile(
            archive_path,
            mode="r",
        ) as archive:

            records = inspect_archive(
                archive,
                max_files=MAX_FILES,
                max_total_bytes=args.max_total_bytes,
                max_file_bytes=args.max_file_bytes,
            )

            manifest_path = find_manifest(records)

            checksums = parse_manifest(
                archive,
                manifest_path,
            )

            verification = verify_archive(
                archive,
                records,
                checksums,
            )

            if verification["checksum_failures"]:
                raise RestoreValidationError(
                    "SHA-256 verification failed for archive entries: "
                    + ", ".join(
                        verification["checksum_failures"]
                    )
                )

            if args.verify_only:
                print(
                    json.dumps(
                        verification,
                        indent=2,
                    )
                )

                return 0

            plan = build_restore_plan(
                root=target_root,
                records=records,
                include_patterns=args.include,
                exclude_patterns=args.exclude,
                overwrite=args.overwrite,
            )

            # Do not restore the archive’s checksum manifest as an
            # ordinary project file.
            if manifest_path:
                plan = [
                    item
                    for item in plan
                    if item["path"] != manifest_path
                ]

            print_plan(plan)

            dry_run = not args.apply

            result = execute_restore(
                archive=archive,
                plan=plan,
                target_root=target_root,
                overwrite=args.overwrite,
                dry_run=dry_run,
                backup_existing=not args.no_backup,
                checksums=checksums,
            )

            report = {
                "metadata": {
                    "application": APP_NAME,
                    "script": "restore_data.py",
                    "version": VERSION,
                    "generated_at": utc_now(),
                },
                "archive": {
                    "filename": archive_path.name,
                    "size_bytes": archive_path.stat().st_size,
                    "manifest": manifest_path,
                    "verification": verification,
                },
                "destination": str(target_root),
                "dry_run": dry_run,
                "summary": {
                    "files_selected": len(plan),
                    "restored": result["restored"],
                    "skipped": result["skipped"],
                    "failed": result["failed"],
                },
                "backup": result.get("backup"),
                "files": result["files"],
                "failures": result.get("failures", []),
            }

            if args.report:
                write_report(
                    report,
                    Path(args.report).expanduser().resolve(),
                )

            print("\nRESTORE SUMMARY")
            print("=" * 42)

            for key, value in report["summary"].items():
                print(
                    f"{key.replace(‘_’, ‘ ‘).title():<22}: {value}"
                )

            if dry_run:
                LOGGER.info(
                    "Preview completed. No project files were restored."
                )

            elif result["failed"]:
                LOGGER.error(
                    "Restore completed with file failures."
                )
                return 1

            else:
                LOGGER.info(
                    "Restore completed successfully."
                )

            return 0

    except (
        RestoreError,
        OSError,
        zipfile.BadZipFile,
        ValueError,
    ) as exc:
        LOGGER.error(
            "Restore failed: %s",
            exc,
        )
        return 2


if __name__ == "__main__":
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            "Restore interrupted."
        )
        sys.exit(130)
