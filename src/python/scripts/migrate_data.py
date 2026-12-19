#!/usr/bin/env python3
“””
MedOrbits Global — Database Migration Manager
==============================================

Features:
- Version-controlled SQLite migrations.
- Ordered migration discovery.
- SQL migration files.
- Python migration modules.
- Migration checksums.
- Migration history tracking.
- Transactional migration execution.
- Rollback of failed migrations.
- Dry-run mode.
- Database backups.
- Migration status reporting.
- Duplicate version detection.
- Migration integrity verification.
- Safe SQL file execution.
- JSON migration reports.

Directory structure:

src/
└── python/
    └── migrations/
        ├── 0001_initial_schema.sql
        ├── 0002_add_college_status.sql
        └── 0003_add_student_table.sql

Python: 3.9+
Dependencies: Python standard library only.

Examples:

    python src/python/scripts/migrate_data.py status

    python src/python/scripts/migrate_data.py upgrade

    python src/python/scripts/migrate_data.py upgrade —target 3

    python src/python/scripts/migrate_data.py verify

    python src/python/scripts/migrate_data.py upgrade —dry-run

    python src/python/scripts/migrate_data.py create \
        —name add_student_table
“””

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import re
import shutil
import sqlite3
import sys
import tempfile

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger(“medorbits.migrate_data”)

APP_NAME = “MedOrbits Global”
VERSION = “1.0.0”

MIGRATION_PATTERN = re.compile(
    r”^(?P<version>\d{4,})_(?P<name>[a-zA-Z0-9_-]+)”
    r”\.(?P<extension>sql|py)$”
)

MIGRATION_TABLE = “schema_migrations”
DEFAULT_MIGRATION_DIRECTORY = “src/python/migrations”

MAX_MIGRATION_SIZE = 10 * 1024 * 1024
MAX_MIGRATIONS = 10000


class MigrationError(Exception):
    “””Base migration exception.”””


class MigrationValidationError(MigrationError):
    “””Migration validation failure.”””


class MigrationExecutionError(MigrationError):
    “””Migration execution failure.”””


@dataclass(frozen=True)
class Migration:
    version: int
    name: str
    extension: str
    path: Path
    checksum: str

    @property
    def filename(self) -> str:
        return self.path.name


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open(“rb”) as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b””,
        ):
            digest.update(chunk)

    return digest.hexdigest()


def validate_database(path: Path) -> None:
    if path.is_symlink():
        raise MigrationValidationError(
            “Database cannot be a symbolic link.”
        )

    if not path.exists():
        raise MigrationValidationError(
            f”Database does not exist: {path}”
        )

    if not path.is_file():
        raise MigrationValidationError(
            “Database must be a regular file.”
        )


def validate_migration_directory(path: Path) -> None:
    if path.is_symlink():
        raise MigrationValidationError(
            “Migration directory cannot be a symbolic link.”
        )

    if not path.is_dir():
        raise MigrationValidationError(
            f”Migration directory does not exist: {path}”
        )


def discover_migrations(
    directory: Path,
) -> list[Migration]:
    “””Discover and validate migration files.”””

    validate_migration_directory(directory)

    migrations = []
    versions = set()

    for path in sorted(directory.iterdir()):
        if path.is_symlink():
            LOGGER.warning(
                “Ignoring symbolic link: %s”,
                path.name,
            )
            continue

        if not path.is_file():
            continue

        match = MIGRATION_PATTERN.fullmatch(
            path.name
        )

        if not match:
            continue

        if path.stat().st_size > MAX_MIGRATION_SIZE:
            raise MigrationValidationError(
                f”Migration exceeds size limit: {path.name}”
            )

        version = int(match.group(“version”))

        if version in versions:
            raise MigrationValidationError(
                f”Duplicate migration version: {version}”
            )

        versions.add(version)

        migrations.append(
            Migration(
                version=version,
                name=match.group(“name”),
                extension=match.group(“extension”),
                path=path,
                checksum=sha256_file(path),
            )
        )

        if len(migrations) > MAX_MIGRATIONS:
            raise MigrationValidationError(
                “Maximum migration count exceeded.”
            )

    return sorted(
        migrations,
        key=lambda item: item.version,
    )


def connect_database(
    database: Path,
) -> sqlite3.Connection:
    “””Open SQLite connection with safe defaults.”””

    validate_database(database)

    connection = sqlite3.connect(
        str(database),
        timeout=30,
    )

    connection.row_factory = sqlite3.Row

    connection.execute(
        “PRAGMA foreign_keys = ON”
    )

    connection.execute(
        “PRAGMA busy_timeout = 30000”
    )

    return connection


def ensure_migration_table(
    connection: sqlite3.Connection,
) -> None:
    connection.execute(
        f”””
        CREATE TABLE IF NOT EXISTS “{MIGRATION_TABLE}” (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            filename TEXT NOT NULL,
            checksum TEXT NOT NULL,
            applied_at TEXT NOT NULL,
            execution_seconds REAL NOT NULL DEFAULT 0
        )
        “””
    )

    connection.commit()


def get_applied_migrations(
    connection: sqlite3.Connection,
) -> dict[int, dict[str, Any]]:
    ensure_migration_table(connection)

    rows = connection.execute(
        f”””
        SELECT
            version,
            name,
            filename,
            checksum,
            applied_at,
            execution_seconds
        FROM “{MIGRATION_TABLE}”
        ORDER BY version
        “””
    ).fetchall()

    return {
        int(row[“version”]): dict(row)
        for row in rows
    }


def verify_migrations(
    migrations: list[Migration],
    applied: dict[int, dict[str, Any]],
) -> list[dict[str, Any]]:
    “””Check applied migration checksums and missing files.”””

    discovered = {
        migration.version: migration
        for migration in migrations
    }

    issues = []

    for version, record in applied.items():
        migration = discovered.get(version)

        if migration is None:
            issues.append({
                “version”: version,
                “status”: “missing_file”,
                “message”: (
                    “Applied migration file is missing.”
                ),
            })
            continue

        if migration.checksum != record[“checksum”]:
            issues.append({
                “version”: version,
                “status”: “checksum_mismatch”,
                “message”: (
                    “Applied migration file has changed.”
                ),
            })

    return issues


def create_backup(
    database: Path,
) -> Path:
    “””Create a consistent SQLite backup.”””

    timestamp = datetime.now(
        timezone.utc
    ).strftime(“%Y%m%dT%H%M%SZ”)

    backup = database.with_name(
        f”{database.stem}.{timestamp}.backup{database.suffix}”
    )

    if backup.exists() or backup.is_symlink():
        raise MigrationExecutionError(
            f”Backup already exists: {backup}”
        )

    source = None
    destination = None

    try:
        source = sqlite3.connect(
            database.resolve().as_uri() + “?mode=ro”,
            uri=True,
        )

        destination = sqlite3.connect(
            str(backup)
        )

        source.backup(destination)
        destination.commit()

        return backup

    except sqlite3.Error as exc:
        backup.unlink(missing_ok=True)

        raise MigrationExecutionError(
            f”Database backup failed: {exc}”
        ) from exc

    finally:
        if source is not None:
            source.close()

        if destination is not None:
            destination.close()


def execute_sql_migration(
    connection: sqlite3.Connection,
    migration: Migration,
) -> None:
    “””Execute SQL migration inside the active transaction.”””

    sql = migration.path.read_text(
        encoding=“utf-8-sig”
    )

    if not sql.strip():
        raise MigrationValidationError(
            f”Empty migration file: {migration.filename}”
        )

    # executescript() implicitly commits transactions in sqlite3.
    # Execute complete SQL statements individually instead.
    statement = “”

    for line in sql.splitlines(keepends=True):
        statement += line

        if sqlite3.complete_statement(statement):
            if statement.strip():
                connection.execute(statement)

            statement = “”

    if statement.strip():
        raise MigrationValidationError(
            f”Incomplete SQL statement in {migration.filename}”
        )


def execute_python_migration(
    connection: sqlite3.Connection,
    migration: Migration,
) -> None:
    “””
    Execute a Python migration module.

    Expected interface:

        def upgrade(connection):
            connection.execute(...)
    “””

    import importlib.util

    spec = importlib.util.spec_from_file_location(
        f”medorbits_migration_{migration.version}”,
        migration.path,
    )

    if spec is None or spec.loader is None:
        raise MigrationValidationError(
            f”Unable to load migration: {migration.filename}”
        )

    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    upgrade = getattr(
        module,
        “upgrade”,
        None,
    )

    if not callable(upgrade):
        raise MigrationValidationError(
            f”{migration.filename} must define upgrade(connection).”
        )

    upgrade(connection)


def apply_migration(
    connection: sqlite3.Connection,
    migration: Migration,
    dry_run: bool = False,
) -> dict[str, Any]:
    “””Apply one migration transactionally.”””

    import time

    started = time.perf_counter()

    try:
        connection.execute(“BEGIN IMMEDIATE”)

        if migration.extension == “sql”:
            execute_sql_migration(
                connection,
                migration,
            )

        elif migration.extension == “py”:
            execute_python_migration(
                connection,
                migration,
            )

        else:
            raise MigrationValidationError(
                f”Unsupported migration type: {migration.extension}”
            )

        elapsed = round(
            time.perf_counter() - started,
            6,
        )

        if not dry_run:
            connection.execute(
                f”””
                INSERT INTO “{MIGRATION_TABLE}” (
                    version,
                    name,
                    filename,
                    checksum,
                    applied_at,
                    execution_seconds
                )
                VALUES (?, ?, ?, ?, ?, ?)
                “””,
                (
                    migration.version,
                    migration.name,
                    migration.filename,
                    migration.checksum,
                    utc_now(),
                    elapsed,
                ),
            )

            connection.commit()

        else:
            connection.rollback()

        return {
            “version”: migration.version,
            “name”: migration.name,
            “filename”: migration.filename,
            “status”: (
                “dry_run”
                if dry_run
                else “applied”
            ),
            “execution_seconds”: elapsed,
        }

    except Exception as exc:
        connection.rollback()

        if isinstance(exc, MigrationError):
            raise

        raise MigrationExecutionError(
            f”Migration {migration.filename} failed: {exc}”
        ) from exc


def run_upgrade(
    database: Path,
    migrations: list[Migration],
    target: Optional[int] = None,
    dry_run: bool = False,
    backup: bool = True,
) -> list[dict[str, Any]]:
    “””Apply pending migrations in ascending order.”””

    connection = connect_database(database)

    results = []

    try:
        applied = get_applied_migrations(
            connection
        )

        issues = verify_migrations(
            migrations,
            applied,
        )

        if issues:
            raise MigrationValidationError(
                f”Migration integrity check failed: {issues}”
            )

        pending = [
            migration
            for migration in migrations
            if migration.version not in applied
        ]

        if target is not None:
            pending = [
                migration
                for migration in pending
                if migration.version <= target
            ]

        if not pending:
            LOGGER.info(
                “No pending migrations.”
            )
            return results

        if backup and not dry_run:
            backup_path = create_backup(database)

            LOGGER.info(
                “Database backup created: %s”,
                backup_path,
            )

        for migration in pending:
            LOGGER.info(
                “Applying migration %s: %s”,
                migration.version,
                migration.filename,
            )

            result = apply_migration(
                connection,
                migration,
                dry_run=dry_run,
            )

            results.append(result)

            LOGGER.info(
                “Migration status: %s”,
                result[“status”],
            )

        return results

    finally:
        connection.close()


def show_status(
    database: Path,
    migrations: list[Migration],
) -> list[dict[str, Any]]:
    “””Display applied and pending migrations.”””

    connection = connect_database(database)

    try:
        applied = get_applied_migrations(
            connection
        )

        issues = verify_migrations(
            migrations,
            applied,
        )

        issue_versions = {
            item[“version”]: item[“status”]
            for item in issues
        }

        rows = []

        for migration in migrations:
            record = applied.get(
                migration.version
            )

            if migration.version in issue_versions:
                status = issue_versions[
                    migration.version
                ]

            elif record:
                status = “applied”

            else:
                status = “pending”

            rows.append({
                “version”: migration.version,
                “name”: migration.name,
                “filename”: migration.filename,
                “status”: status,
                “applied_at”: (
                    record[“applied_at”]
                    if record else None
                ),
            })

        for version, record in applied.items():
            if version not in {
                migration.version
                for migration in migrations
            }:
                rows.append({
                    “version”: version,
                    “name”: record[“name”],
                    “filename”: record[“filename”],
                    “status”: “missing_file”,
                    “applied_at”: record[“applied_at”],
                })

        return sorted(
            rows,
            key=lambda item: item[“version”],
        )

    finally:
        connection.close()


def create_migration(
    directory: Path,
    name: str,
) -> Path:
    “””Create a new numbered SQL migration file.”””

    if not re.fullmatch(
        r”[a-zA-Z0-9_-]+”,
        name,
    ):
        raise MigrationValidationError(
            “Migration name may contain only letters, “
            “numbers, underscores and hyphens.”
        )

    directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    if directory.is_symlink():
        raise MigrationValidationError(
            “Migration directory cannot be a symbolic link.”
        )

    migrations = discover_migrations(
        directory
    )

    next_version = (
        max(
            migration.version
            for migration in migrations
        ) + 1
        if migrations
        else 1
    )

    filename = (
        f”{next_version:04d}_{name}.sql”
    )

    destination = directory / filename

    if destination.exists() or destination.is_symlink():
        raise MigrationValidationError(
            “Migration file already exists.”
        )

    content = f”””— MedOrbits Global
— Migration: {filename}
— Created: {utc_now()}

— Add schema changes below.

“””

    descriptor = os.open(
        destination,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL,
        0o600,
    )

    with os.fdopen(
        descriptor,
        “w”,
        encoding=“utf-8”,
    ) as handle:
        handle.write(content)

    return destination


def write_report(
    report: dict[str, Any],
    destination: Path,
) -> None:
    if destination.is_symlink():
        raise MigrationExecutionError(
            “Report destination cannot be a symbolic link.”
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    content = json.dumps(
        report,
        indent=2,
        ensure_ascii=False,
        default=str,
    ).encode(“utf-8”)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{destination.name}.”,
        suffix=“.tmp”,
        dir=str(destination.parent),
    )

    os.close(descriptor)

    temporary = Path(temporary_name)

    try:
        with temporary.open(“wb”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if destination.is_symlink():
            raise MigrationExecutionError(
                “Report destination became a symbolic link.”
            )

        os.replace(
            temporary,
            destination,
        )

    finally:
        temporary.unlink(missing_ok=True)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Manage MedOrbits SQLite database migrations.”
        )
    )

    parser.add_argument(
        “—database”,
        default=“data/medorbits.db”,
        help=“SQLite database path.”,
    )

    parser.add_argument(
        “—migrations”,
        default=DEFAULT_MIGRATION_DIRECTORY,
        help=“Migration directory.”,
    )

    parser.add_argument(
        “—target”,
        type=int,
        help=“Maximum migration version to apply.”,
    )

    parser.add_argument(
        “—report”,
        help=“Optional JSON report output.”,
    )

    parser.add_argument(
        “—no-backup”,
        action=“store_true”,
        help=“Skip database backup before upgrade.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Execute migrations and roll back changes.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
    )

    subparsers = parser.add_subparsers(
        dest=“command”,
        required=True,
    )

    subparsers.add_parser(
        “status”,
        help=“Show migration status.”,
    )

    subparsers.add_parser(
        “upgrade”,
        help=“Apply pending migrations.”,
    )

    subparsers.add_parser(
        “verify”,
        help=“Verify migration checksums.”,
    )

    create_parser = subparsers.add_parser(
        “create”,
        help=“Create a new SQL migration.”,
    )

    create_parser.add_argument(
        “—name”,
        required=True,
        help=“Migration name.”,
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    database = Path(
        args.database
    ).expanduser().resolve()

    migration_directory = Path(
        args.migrations
    ).expanduser().resolve()

    try:
        if args.command == “create”:
            destination = create_migration(
                migration_directory,
                args.name,
            )

            LOGGER.info(
                “Migration created: %s”,
                destination,
            )

            return 0

        validate_database(database)

        migrations = discover_migrations(
            migration_directory
        )

        if args.command == “status”:
            rows = show_status(
                database,
                migrations,
            )

            print(“\nMEDORBITS MIGRATION STATUS”)
            print(“=“ * 72)

            for row in rows:
                print(
                    f”{row[‘version’]:>6} | “
                    f”{row[‘status’]:<18} | “
                    f”{row[‘filename’]}”
                )

            print()
            return 0

        if args.command == “verify”:
            connection = connect_database(
                database
            )

            try:
                applied = get_applied_migrations(
                    connection
                )

                issues = verify_migrations(
                    migrations,
                    applied,
                )

            finally:
                connection.close()

            if issues:
                print(
                    json.dumps(
                        issues,
                        indent=2,
                    )
                )

                return 1

            LOGGER.info(
                “Migration integrity verification passed.”
            )

            return 0

        if args.command == “upgrade”:
            results = run_upgrade(
                database=database,
                migrations=migrations,
                target=args.target,
                dry_run=args.dry_run,
                backup=not args.no_backup,
            )

            report = {
                “metadata”: {
                    “application”: APP_NAME,
                    “script”: “migrate_data.py”,
                    “version”: VERSION,
                    “generated_at”: utc_now(),
                },
                “database”: str(database),
                “dry_run”: args.dry_run,
                “migrations”: results,
                “summary”: {
                    “total”: len(results),
                    “applied”: sum(
                        item[“status”] == “applied”
                        for item in results
                    ),
                    “previewed”: sum(
                        item[“status”] == “dry_run”
                        for item in results
                    ),
                },
            }

            if args.report:
                write_report(
                    report,
                    Path(args.report).expanduser().resolve(),
                )

            print(
                json.dumps(
                    report[“summary”],
                    indent=2,
                )
            )

            return 0

        return 2

    except (
        MigrationError,
        OSError,
        sqlite3.Error,
        ValueError,
    ) as exc:
        LOGGER.error(
            “Migration operation failed: %s”,
            exc,
        )

        return 2


if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            “Migration operation interrupted.”
        )

        sys.exit(130)
