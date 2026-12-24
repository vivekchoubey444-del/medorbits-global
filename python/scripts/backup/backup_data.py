#!/usr/bin/env python3
"""
MEDORBITS GLOBAL
Component : Automated Backup & Recovery Manager
File      : backup_data.py
Version   : 2.0.0
Python    : 3.12+
Policy    : Fail-closed, verified, atomic filesystem backups
Encoding  : UTF-8
"""

from __future__ import annotations

import argparse
import fnmatch
import hashlib
import json
import logging
import os
import sys
import tempfile
import time
import zipfile

from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any

SCRIPT_PATH = Path(__file__).resolve()
PROJECT_ROOT = SCRIPT_PATH.parents[3]
DEFAULT_SOURCE = PROJECT_ROOT
DEFAULT_DESTINATION = PROJECT_ROOT / "var" / "backups"
DEFAULT_CONFIG = PROJECT_ROOT / "config" / "backup.json"

APP = "medorbits.backup"
PREFIX = "medorbits_backup_"
MANIFEST = "manifest.json"
LOG = logging.getLogger(APP)

EXCLUDED_DIRS = {
    ".git", ".hg", ".svn", "__pycache__", ".pytest_cache",
    ".mypy_cache", ".ruff_cache", ".tox", ".venv", "venv",
    "node_modules", ".next", "dist", "build", "coverage", ".cache",
}
EXCLUDED_FILES = {
    ".env", ".env.local", ".env.production", ".env.development",
    "credentials.json", "secrets.json", "id_rsa", "id_ed25519",
}
EXCLUDED_SUFFIXES = {
    ".pem", ".key", ".p12", ".pfx", ".pyc", ".pyo", ".tmp",
    ".swp", ".bak",
}
DEFAULT_PATTERNS = [
    "*.secret", "*password*", "*credential*", "*private_key*",
    "*access_token*", "*refresh_token*",
]

DEFAULT_CONFIG: dict[str, Any] = {
    "source": str(DEFAULT_SOURCE),
    "destination": str(DEFAULT_DESTINATION),
    "keep_last": 14,
    "max_age_days": 90,
    "compression": "deflated",
    "compression_level": 6,
    "exclude_patterns": [],
    "verify_after_backup": True,
    "lock_timeout_seconds": 0,
    "allow_empty_backup": False,
}


def now() -> datetime:
    return datetime.now(timezone.utc)


def configure_logging(verbose: bool, log_file: Path | None) -> None:
    handlers: list[logging.Handler] = [logging.StreamHandler(sys.stderr)]
    if log_file:
        log_file.parent.mkdir(parents=True, exist_ok=True)
        handlers.append(logging.FileHandler(log_file, encoding="utf-8"))
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)sZ | %(levelname)s | %(name)s | %(message)s",
        handlers=handlers,
        force=True,
    )


def load_config(path: Path) -> dict[str, Any]:
    config = dict(DEFAULT_CONFIG)
    if path.exists():
        if path.is_symlink() or not path.is_file():
            raise ValueError("Config must be a regular file, not a symlink.")
        with path.open("r", encoding="utf-8") as handle:
            loaded = json.load(handle)
        if not isinstance(loaded, dict):
            raise ValueError("Config root must be a JSON object.")
        config.update(loaded)

    if os.getenv("MEDORBITS_BACKUP_SOURCE"):
        config["source"] = os.environ["MEDORBITS_BACKUP_SOURCE"]
    if os.getenv("MEDORBITS_BACKUP_DESTINATION"):
        config["destination"] = os.environ["MEDORBITS_BACKUP_DESTINATION"]
    if os.getenv("MEDORBITS_BACKUP_KEEP_LAST"):
        config["keep_last"] = int(os.environ["MEDORBITS_BACKUP_KEEP_LAST"])

    validate_config(config)
    return config


def validate_config(config: dict[str, Any]) -> None:
    if int(config["keep_last"]) < 1:
        raise ValueError("keep_last must be at least 1.")
    if int(config["max_age_days"]) < 0:
        raise ValueError("max_age_days cannot be negative.")
    if int(config["compression_level"]) not in range(10):
        raise ValueError("compression_level must be 0–9.")
    if config["compression"] not in {"stored", "deflated"}:
        raise ValueError("compression must be stored or deflated.")
    if not isinstance(config["exclude_patterns"], list):
        raise ValueError("exclude_patterns must be a list.")
    if not all(isinstance(x, str) for x in config["exclude_patterns"]):
        raise ValueError("All exclusion patterns must be strings.")


def resolve_paths(config: dict[str, Any]) -> tuple[Path, Path]:
    source = Path(config["source"]).expanduser().resolve(strict=True)
    destination_input = Path(config["destination"]).expanduser()
    if destination_input.is_symlink():
        raise ValueError("Backup destination cannot be a symlink.")
    destination = destination_input.resolve()

    if not source.is_dir():
        raise ValueError("Source must be a directory.")
    if destination == source or destination == Path(destination.anchor):
        raise ValueError("Invalid backup destination.")
    if destination.exists() and (destination.is_symlink() or not destination.is_dir()):
        raise ValueError("Destination must be a real directory, not a symlink.")
    return source, destination


def within(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def excluded(path: Path, source: Path, destination: Path,
             custom_patterns: list[str]) -> bool:
    rel = path.relative_to(source)
    if any(part in EXCLUDED_DIRS for part in rel.parts[:-1]):
        return True
    if path.name in EXCLUDED_FILES or path.name.startswith(".env"):
        return True
    if path.suffix.lower() in EXCLUDED_SUFFIXES or path.name == ".DS_Store":
        return True

    resolved = path.resolve(strict=False)
    if resolved == destination or within(resolved, destination):
        return True

    for pattern in DEFAULT_PATTERNS + custom_patterns:
        if fnmatch.fnmatch(path.name.lower(), pattern.lower()):
            return True
        if fnmatch.fnmatch(rel.as_posix().lower(), pattern.lower()):
            return True
    return False


def collect_files(source: Path, destination: Path,
                  patterns: list[str]) -> list[Path]:
    selected: list[Path] = []
    for root, dirs, names in os.walk(source, topdown=True, followlinks=False):
        root_path = Path(root)
        safe_dirs = []
        for name in dirs:
            item = root_path / name
            if item.is_symlink() or name in EXCLUDED_DIRS:
                continue
            if not excluded(item, source, destination, patterns):
                safe_dirs.append(name)
        dirs[:] = safe_dirs

        for name in names:
            item = root_path / name
            if item.is_symlink():
                LOG.warning("Skipping symlink: %s", item)
                continue
            if item.is_file() and not excluded(item, source, destination, patterns):
                selected.append(item)
    return sorted(selected, key=lambda p: p.relative_to(source).as_posix())


class Lock:
    """Exclusive lock; stale locks require operator review."""
    def __init__(self, path: Path, timeout: int = 0):
        self.path = path
        self.timeout = max(0, timeout)
        self.fd: int | None = None

    def __enter__(self):
        deadline = time.monotonic() + self.timeout
        while True:
            try:
                self.path.parent.mkdir(parents=True, exist_ok=True)
                self.fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
                os.write(self.fd, json.dumps({
                    "pid": os.getpid(), "created_at": now().isoformat()
                }).encode())
                os.fsync(self.fd)
                return self
            except FileExistsError:
                if time.monotonic() >= deadline:
                    raise RuntimeError(
                        f"Lock exists: {self.path}. Check the owner before removing it."
                    )
                time.sleep(1)

    def __exit__(self, exc_type, exc, tb):
        if self.fd is not None:
            os.close(self.fd)
        self.path.unlink(missing_ok=True)


def safe_member(name: str) -> bool:
    if not name or "\\" in name:
        return False
    p = PurePosixPath(name)
    return (
        not p.is_absolute()
        and all(part not in {"", ".", ".."} for part in p.parts)
        and not (p.parts and ":" in p.parts[0])
    )


def verify_archive(path: Path) -> bool:
    try:
        if path.is_symlink() or not path.is_file():
            raise ValueError("Archive is not a regular file.")
        with zipfile.ZipFile(path, "r") as archive:
            names = archive.namelist()
            if len(names) != len(set(names)):
                raise ValueError("Duplicate ZIP members.")
            if any(not safe_member(name) for name in names):
                raise ValueError("Unsafe ZIP member.")
            bad = archive.testzip()
            if bad:
                raise ValueError(f"ZIP CRC failure: {bad}")

            manifest = json.loads(archive.read(MANIFEST).decode("utf-8"))
            entries = manifest["files"]
            if manifest["file_count"] != len(entries):
                raise ValueError("Manifest count mismatch.")

            expected = set()
            for entry in entries:
                name = entry["path"]
                if not safe_member(name) or name == MANIFEST or name in expected:
                    raise ValueError(f"Invalid or duplicate manifest path: {name}")
                expected.add(name)

                digest = hashlib.sha256()
                size = 0
                with archive.open(name, "r") as member:
                    while True:
                        chunk = member.read(1024 * 1024)
                        if not chunk:
                            break
                        digest.update(chunk)
                        size += len(chunk)

                if size != entry["size"] or digest.hexdigest() != entry["sha256"]:
                    raise ValueError(f"Integrity mismatch: {name}")

            if set(names) - {MANIFEST} != expected:
                raise ValueError("Archive contents differ from manifest.")
        return True
    except Exception as exc:
        LOG.error("Verification failed for %s: %s", path, exc)
        return False


def add_file(archive: zipfile.ZipFile, path: Path,
             source: Path) -> dict[str, Any]:
    rel = path.relative_to(source).as_posix()
    before = path.stat()
    digest = hashlib.sha256()
    size = 0

    with path.open("rb") as src, archive.open(rel, "w") as dst:
        while True:
            chunk = src.read(1024 * 1024)
            if not chunk:
                break
            dst.write(chunk)
            digest.update(chunk)
            size += len(chunk)

    after = path.stat()
    if (before.st_size != after.st_size
            or before.st_mtime_ns != after.st_mtime_ns
            or size != after.st_size):
        raise RuntimeError(f"File changed during backup: {rel}")

    return {
        "path": rel,
        "size": size,
        "mtime_ns": after.st_mtime_ns,
        "sha256": digest.hexdigest(),
    }


def create_backup(source: Path, destination: Path, files: list[Path],
                  config: dict[str, Any]) -> Path:
    destination.mkdir(parents=True, exist_ok=True, mode=0o700)
    if destination.is_symlink():
        raise ValueError("Destination cannot be a symlink.")

    stamp = now().strftime("%Y%m%dT%H%M%SZ")
    final = destination / f"{PREFIX}{stamp}.zip"
    if final.exists():
        raise FileExistsError(f"Refusing to overwrite {final}")

    fd, temp_name = tempfile.mkstemp(
        prefix=".medorbits_backup_", suffix=".tmp", dir=destination
    )
    os.close(fd)
    temporary = Path(temp_name)

    try:
        compression = (
            zipfile.ZIP_STORED if config["compression"] == "stored"
            else zipfile.ZIP_DEFLATED
        )
        entries = []
        with zipfile.ZipFile(
            temporary, "w", compression=compression,
            compresslevel=(int(config["compression_level"])
                           if compression == zipfile.ZIP_DEFLATED else None),
            allowZip64=True,
        ) as archive:
            for item in files:
                entries.append(add_file(archive, item, source))

            manifest = {
                "organization": "MedOrbits Global",
                "component": "Automated Backup & Recovery Manager",
                "version": "2.0.0",
                "created_at": now().isoformat(),
                "hash_algorithm": "SHA-256",
                "compression": config["compression"],
                "file_count": len(entries),
                "files": entries,
            }
            archive.writestr(MANIFEST, json.dumps(manifest, indent=2))

        with temporary.open("rb") as handle:
            os.fsync(handle.fileno())

        if config["verify_after_backup"] and not verify_archive(temporary):
            raise RuntimeError("Temporary archive failed verification.")

        if final.exists():
            raise FileExistsError(f"Refusing to overwrite {final}")
        os.replace(temporary, final)

        try:
            dfd = os.open(destination, os.O_RDONLY)
            try:
                os.fsync(dfd)
            finally:
                os.close(dfd)
        except OSError:
            LOG.warning("Directory fsync unavailable.")

        return final
    finally:
        temporary.unlink(missing_ok=True)


def backups_in(destination: Path) -> list[Path]:
    if not destination.exists():
        return []
    return sorted(
        [p for p in destination.glob(f"{PREFIX}*.zip")
         if p.is_file() and not p.is_symlink()],
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )


def retention(destination: Path, keep_last: int, max_age_days: int) -> None:
    if keep_last < 1:
        raise ValueError("keep_last must be at least 1.")
    items = backups_in(destination)
    protected = set(items[:keep_last])
    cutoff = time.time() - max_age_days * 86400 if max_age_days else None

    for item in items:
        if item in protected:
            continue
        if cutoff is not None and item.stat().st_mtime >= cutoff:
            continue
        if not verify_archive(item):
            LOG.error("Preserving unverified archive: %s", item)
            continue
        item.unlink()
        LOG.info("Removed expired backup: %s", item.name)


def run_backup(config: dict[str, Any], dry_run: bool = False) -> Path | None:
    source, destination = resolve_paths(config)
    files = collect_files(source, destination, config["exclude_patterns"])
    LOG.info("Source: %s", source)
    LOG.info("Destination: %s", destination)
    LOG.info("Files selected: %d", len(files))

    if not files and not config["allow_empty_backup"]:
        raise RuntimeError("No files selected; refusing empty backup.")

    if dry_run:
        for item in files:
            LOG.info("DRY RUN: %s", item.relative_to(source))
        return None

    destination.mkdir(parents=True, exist_ok=True, mode=0o700)
    with Lock(destination / ".medorbits_backup.lock",
              int(config["lock_timeout_seconds"])):
        archive = create_backup(source, destination, files, config)
        if not verify_archive(archive):
            raise RuntimeError("Published archive failed verification.")
        retention(destination, int(config["keep_last"]),
                  int(config["max_age_days"]))
        LOG.info("Backup successful: %s", archive)
        return archive


def restore(archive_path: Path, target_root: Path, overwrite: bool) -> int:
    archive_path = archive_path.expanduser()
    if archive_path.is_symlink():
        raise ValueError("Archive cannot be a symlink.")
    archive_path = archive_path.resolve(strict=True)
    if not verify_archive(archive_path):
        raise RuntimeError("Restore refused: archive failed verification.")

    target_root = target_root.expanduser()
    if target_root.is_symlink():
        raise ValueError("Restore root cannot be a symlink.")
    target_root = target_root.resolve()
    target_root.mkdir(parents=True, exist_ok=True)
    if not target_root.is_dir():
        raise ValueError("Restore root must be a real directory.")

    count = 0
    with zipfile.ZipFile(archive_path, "r") as archive:
        manifest = json.loads(archive.read(MANIFEST).decode("utf-8"))
        for entry in manifest["files"]:
            name = entry["path"]
            if not safe_member(name):
                raise ValueError(f"Unsafe restore path: {name}")
            parts = PurePosixPath(name).parts
            target = target_root.joinpath(*parts)

            current = target_root
            for part in parts[:-1]:
                current = current / part
                if current.is_symlink():
                    raise ValueError(f"Symlink in restore path: {current}")
                if current.exists() and not current.is_dir():
                    raise ValueError(f"Non-directory restore parent: {current}")

            target.parent.mkdir(parents=True, exist_ok=True)
            current = target_root
            for part in parts[:-1]:
                current = current / part
                if current.is_symlink() or not current.is_dir():
                    raise ValueError(f"Unsafe restore parent: {current}")

            if target.is_symlink():
                raise ValueError(f"Refusing symlink target: {target}")
            if target.exists() and not overwrite:
                raise FileExistsError(f"Target exists; use --overwrite: {target}")

            fd, temp_name = tempfile.mkstemp(
                prefix=".medorbits_restore_", dir=target.parent
            )
            temp = Path(temp_name)
            digest = hashlib.sha256()
            size = 0
            try:
                with os.fdopen(fd, "wb") as output:
                    with archive.open(name, "r") as src:
                        while True:
                            chunk = src.read(1024 * 1024)
                            if not chunk:
                                break
                            output.write(chunk)
                            digest.update(chunk)
                            size += len(chunk)
                    output.flush()
                    os.fsync(output.fileno())

                if size != entry["size"] or digest.hexdigest() != entry["sha256"]:
                    raise RuntimeError(f"Restore integrity failure: {name}")
                if target.exists() and not overwrite:
                    raise FileExistsError(target)
                os.replace(temp, target)
                count += 1
            finally:
                temp.unlink(missing_ok=True)

    return count


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="MedOrbits Automated Backup & Recovery Manager"
    )
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    parser.add_argument("--source", type=Path)
    parser.add_argument("--destination", type=Path)
    parser.add_argument("--keep-last", type=int)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--verbose", action="store_true")
    parser.add_argument("--log-file", type=Path)

    sub = parser.add_subparsers(dest="command")
    sub.add_parser("backup")
    sub.add_parser("list")
    sub.add_parser("status")
    sub.add_parser("verify")

    restore_parser = sub.add_parser("restore")
    restore_parser.add_argument("--archive", type=Path, required=True)
    restore_parser.add_argument("--target", type=Path, required=True)
    restore_parser.add_argument("--overwrite", action="store_true")

    args = parser.parse_args(argv)

    try:
        config = load_config(args.config)
        if args.source:
            config["source"] = str(args.source)
        if args.destination:
            config["destination"] = str(args.destination)
        if args.keep_last is not None:
            config["keep_last"] = args.keep_last
        validate_config(config)

        source, destination = resolve_paths(config)
        configure_logging(args.verbose, args.log_file)
        command = args.command or "backup"

        if command == "backup":
            run_backup(config, args.dry_run)
            return 0

        if command == "list":
            for item in backups_in(destination):
                valid = verify_archive(item)
                print(f"{item.name} | {item.stat().st_size} bytes | "
                      f"{'VERIFIED' if valid else 'INVALID'}")
            return 0

        if command == "status":
            items = backups_in(destination)
            print(f"Destination: {destination}")
            print(f"Backup count: {len(items)}")
            if items:
                latest = items[0]
                age = (time.time() - latest.stat().st_mtime) / 3600
                print(f"Latest: {latest.name}")
                print(f"Age: {age:.1f} hours")
                print(f"Verified: {'YES' if verify_archive(latest) else 'NO'}")
            else:
                print("Status: NO BACKUPS")
            return 0

        if command == "verify":
            items = backups_in(destination)
            if not items:
                LOG.error("No backups found.")
                return 2
            results = [verify_archive(item) for item in items]
            return 0 if all(results) else 1

        if command == "restore":
            count = restore(args.archive, args.target, args.overwrite)
            LOG.info("Restore completed: %d files.", count)
            return 0

        parser.error("Unknown command.")
        return 2

    except KeyboardInterrupt:
        LOG.error("Operation interrupted.")
        return 130
    except Exception:
        LOG.exception("Operation failed.")
        return 1


if __name__ == "__main__":
    sys.exit(main())

# END OF FILE
