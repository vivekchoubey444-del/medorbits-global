#!/usr/bin/env python3
“””
MedOrbits Global — Database Health Checker
===========================================

Features:
- PostgreSQL, MySQL and SQLite support.
- Connection and query health checks.
- Connection latency measurement.
- Database metadata reporting.
- Optional required-table validation.
- Configurable connection timeout.
- Environment-variable based credentials.
- JSON and CSV reporting.
- CI-friendly exit codes.
- No database modifications.

Python: 3.9+

Optional drivers:
    PostgreSQL: psycopg[binary]>=3.2,<4
    MySQL:      mysql-connector-python>=9,<10

SQLite uses Python’s standard library.

Examples:
    python src/python/scripts/check_database.py \
        —engine sqlite \
        —database data/medorbits.db

    python src/python/scripts/check_database.py \
        —engine postgres \
        —host localhost \
        —database medorbits \
        —user postgres \
        —password-env DB_PASSWORD

    python src/python/scripts/check_database.py \
        —engine mysql \
        —host localhost \
        —database medorbits \
        —user root \
        —password-env DB_PASSWORD

    python src/python/scripts/check_database.py \
        —engine sqlite \
        —database data/medorbits.db \
        —required-table users \
        —required-table applications

Environment variables:
    DB_PASSWORD
    DB_HOST
    DB_PORT
    DB_NAME
    DB_USER
    DB_ENGINE
    DATABASE_URL

Security:
    - Never prints passwords or connection strings.
    - Never executes schema changes.
    - Uses parameterized queries where applicable.
    - Does not modify application records.
“””

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re
import sqlite3
import sys
import time

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Sequence
from urllib.parse import unquote, urlsplit


APP_NAME = “MedOrbits Database Health Checker”
VERSION = “1.0.0”

DEFAULT_TIMEOUT = 10
DEFAULT_PASSWORD_ENV = “DB_PASSWORD”

SUPPORTED_ENGINES = {
    “sqlite”,
    “postgres”,
    “mysql”,
}

LOGGER = logging.getLogger(“medorbits.database_checker”)


@dataclass
class DatabaseConfig:
    “””Database connection configuration.”””

    engine: str
    database: str
    host: Optional[str] = None
    port: Optional[int] = None
    user: Optional[str] = None
    password: Optional[str] = None
    timeout: int = DEFAULT_TIMEOUT
    required_tables: tuple[str, ...] = ()


@dataclass
class DatabaseResult:
    “””Database health check result.”””

    engine: str
    database: str
    success: bool
    connection_success: bool
    query_success: bool
    response_time_ms: Optional[float]
    server_version: Optional[str]
    required_tables: list[str]
    missing_tables: list[str]
    checked_at: str
    error: Optional[str]


class DatabaseCheckError(Exception):
    “””Raised for database checker configuration errors.”””


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


def validate_identifier(identifier: str) -> str:
    “””Validate a database table identifier.”””

    if not isinstance(identifier, str):
        raise DatabaseCheckError(“Table name must be a string.”)

    if not re.fullmatch(r”[A-Za-z_][A-Za-z0-9_]*”, identifier):
        raise DatabaseCheckError(
            f”Invalid table identifier: {identifier}”
        )

    return identifier


def validate_timeout(value: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise DatabaseCheckError(“Timeout must be an integer.”)

    if not 1 <= value <= 300:
        raise DatabaseCheckError(
            “Timeout must be between 1 and 300 seconds.”
        )

    return value


def parse_database_url(url: str) -> dict:
    “””Parse a supported database URL without logging credentials.”””

    if not isinstance(url, str) or not url.strip():
        raise DatabaseCheckError(“DATABASE_URL is empty.”)

    parsed = urlsplit(url)

    scheme = parsed.scheme.lower()

    engine_map = {
        “postgres”: “postgres”,
        “postgresql”: “postgres”,
        “mysql”: “mysql”,
        “sqlite”: “sqlite”,
    }

    if scheme not in engine_map:
        raise DatabaseCheckError(
            “Unsupported DATABASE_URL scheme.”
        )

    engine = engine_map[scheme]

    if engine == “sqlite”:
        if parsed.netloc not in (“”, “localhost”):
            raise DatabaseCheckError(
                “Remote SQLite database URLs are not supported.”
            )

        database = unquote(parsed.path)

        if database in (“”, “/“):
            raise DatabaseCheckError(
                “SQLite database path is missing.”
            )

        if database.startswith(“//“):
            database = database[1:]

        return {
            “engine”: “sqlite”,
            “database”: database,
        }

    try:
        port = parsed.port
    except ValueError as exc:
        raise DatabaseCheckError(
            “DATABASE_URL contains an invalid port.”
        ) from exc

    return {
        “engine”: engine,
        “database”: unquote(parsed.path.lstrip(“/“)),
        “host”: parsed.hostname,
        “port”: port,
        “user”: unquote(parsed.username or “”),
        “password”: unquote(parsed.password or “”),
    }


def build_config(args: argparse.Namespace) -> DatabaseConfig:
    “””Build database configuration from CLI and environment.”””

    url = args.database_url or os.environ.get(“DATABASE_URL”)

    if url:
        values = parse_database_url(url)
    else:
        values = {
            “engine”: args.engine or os.environ.get(“DB_ENGINE”, “sqlite”),
            “database”: args.database or os.environ.get(
                “DB_NAME”,
                “data/medorbits.db”,
            ),
            “host”: args.host or os.environ.get(“DB_HOST”),
            “port”: args.port or os.environ.get(“DB_PORT”),
            “user”: args.user or os.environ.get(“DB_USER”),
            “password”: None,
        }

    # Explicit command-line options override URL/environment defaults.
    for key in (“engine”, “database”, “host”, “user”):
        value = getattr(args, key, None)

        if value is not None:
            values[key] = value

    if args.port is not None:
        values[“port”] = args.port

    engine = str(values.get(“engine”, “sqlite”)).lower()

    if engine not in SUPPORTED_ENGINES:
        raise DatabaseCheckError(
            f”Unsupported database engine: {engine}”
        )

    database = values.get(“database”)

    if not isinstance(database, str) or not database.strip():
        raise DatabaseCheckError(“Database name or path is required.”)

    port = values.get(“port”)

    if port is not None:
        try:
            port = int(port)
        except (ValueError, TypeError) as exc:
            raise DatabaseCheckError(“Invalid database port.”) from exc

        if not 1 <= port <= 65535:
            raise DatabaseCheckError(“Database port is out of range.”)

    password = values.get(“password”)

    if password is None:
        password_env = args.password_env

        if password_env:
            password = os.environ.get(password_env)

            if password is None:
                raise DatabaseCheckError(
                    f”Password environment variable is missing: “
                    f”{password_env}”
                )

    timeout = validate_timeout(args.timeout)

    required_tables = tuple(
        validate_identifier(table)
        for table in (args.required_table or [])
    )

    if engine in {“postgres”, “mysql”}:
        if not values.get(“host”):
            raise DatabaseCheckError(
                f”{engine} requires a database host.”
            )

        if not values.get(“user”):
            raise DatabaseCheckError(
                f”{engine} requires a database user.”
            )

    return DatabaseConfig(
        engine=engine,
        database=database,
        host=values.get(“host”),
        port=port,
        user=values.get(“user”),
        password=password,
        timeout=timeout,
        required_tables=required_tables,
    )


def check_sqlite(config: DatabaseConfig) -> tuple[str, list[str]]:
    “””Check SQLite connectivity and required tables.”””

    database_path = Path(config.database).expanduser()

    if not database_path.is_absolute():
        database_path = Path.cwd() / database_path

    if not database_path.is_file():
        raise DatabaseCheckError(
            f”SQLite database file does not exist: {database_path}”
        )

    if database_path.is_symlink():
        raise DatabaseCheckError(
            “SQLite database symlinks are not permitted.”
        )

    connection = sqlite3.connect(
        f”file:{database_path.resolve().as_posix()}?mode=ro”,
        uri=True,
        timeout=config.timeout,
    )

    try:
        connection.execute(“PRAGMA query_only = ON”)

        cursor = connection.execute(“SELECT sqlite_version()”)
        version = str(cursor.fetchone()[0])

        existing_tables = {
            row[0]
            for row in connection.execute(
                “””
                SELECT name
                FROM sqlite_master
                WHERE type = ?
                “””,
                (“table”,),
            )
        }

        missing = [
            table
            for table in config.required_tables
            if table not in existing_tables
        ]

        return version, missing

    finally:
        connection.close()


def check_postgres(config: DatabaseConfig) -> tuple[str, list[str]]:
    “””Check PostgreSQL connectivity and required tables.”””

    try:
        import psycopg
    except ImportError as exc:
        raise DatabaseCheckError(
            “PostgreSQL driver missing. Install with: “
            “pip install ‘psycopg[binary]>=3.2,<4’”
        ) from exc

    connection = psycopg.connect(
        host=config.host,
        port=config.port or 5432,
        dbname=config.database,
        user=config.user,
        password=config.password,
        connect_timeout=config.timeout,
        sslmode=“prefer”,
        options=“-c default_transaction_read_only=on”,
    )

    try:
        with connection.cursor() as cursor:
            cursor.execute(“SELECT version()”)
            version = str(cursor.fetchone()[0]).splitlines()[0]

            missing = []

            for table in config.required_tables:
                cursor.execute(
                    “””
                    SELECT EXISTS (
                        SELECT 1
                        FROM information_schema.tables
                        WHERE table_schema = current_schema()
                        AND table_name = %s
                    )
                    “””,
                    (table,),
                )

                if not cursor.fetchone()[0]:
                    missing.append(table)

            return version, missing

    finally:
        connection.close()


def check_mysql(config: DatabaseConfig) -> tuple[str, list[str]]:
    “””Check MySQL connectivity and required tables.”””

    try:
        import mysql.connector
    except ImportError as exc:
        raise DatabaseCheckError(
            “MySQL driver missing. Install with: “
            “pip install ‘mysql-connector-python>=9,<10’”
        ) from exc

    connection = mysql.connector.connect(
        host=config.host,
        port=config.port or 3306,
        database=config.database,
        user=config.user,
        password=config.password,
        connection_timeout=config.timeout,
    )

    try:
        cursor = connection.cursor()

        try:
            # Use a read-only transaction for health checks.
            cursor.execute(“SET SESSION TRANSACTION READ ONLY”)
            connection.start_transaction(readonly=True)

            cursor.execute(“SELECT VERSION()”)
            version = str(cursor.fetchone()[0])

            missing = []

            for table in config.required_tables:
                cursor.execute(
                    “””
                    SELECT COUNT(*)
                    FROM information_schema.tables
                    WHERE table_schema = DATABASE()
                    AND table_name = %s
                    “””,
                    (table,),
                )

                if cursor.fetchone()[0] == 0:
                    missing.append(table)

            connection.rollback()

            return version, missing

        finally:
            cursor.close()

    finally:
        connection.close()


def check_database(config: DatabaseConfig) -> DatabaseResult:
    “””Execute database health checks.”””

    checked_at = datetime.now(timezone.utc).isoformat()

    connection_success = False
    query_success = False
    response_time_ms = None
    server_version = None
    missing_tables: list[str] = []
    error = None

    start = time.perf_counter()

    try:
        if config.engine == “sqlite”:
            server_version, missing_tables = check_sqlite(config)

        elif config.engine == “postgres”:
            server_version, missing_tables = check_postgres(config)

        elif config.engine == “mysql”:
            server_version, missing_tables = check_mysql(config)

        connection_success = True
        query_success = True

        if missing_tables:
            error = (
                “Required tables missing: “
                + “, “.join(missing_tables)
            )

    except Exception as exc:
        error = str(exc)

        LOGGER.debug(
            “Database check exception”,
            exc_info=True,
        )

    finally:
        response_time_ms = round(
            (time.perf_counter() - start) * 1000,
            2,
        )

    success = (
        connection_success
        and query_success
        and not missing_tables
        and error is None
    )

    return DatabaseResult(
        engine=config.engine,
        database=config.database,
        success=success,
        connection_success=connection_success,
        query_success=query_success,
        response_time_ms=response_time_ms,
        server_version=server_version,
        required_tables=list(config.required_tables),
        missing_tables=missing_tables,
        checked_at=checked_at,
        error=error,
    )


def write_json(result: DatabaseResult, output: Path) -> None:
    “””Write JSON report atomically.”””

    output.parent.mkdir(parents=True, exist_ok=True)

    report = {
        “application”: APP_NAME,
        “version”: VERSION,
        “generated_at”: datetime.now(timezone.utc).isoformat(),
        “result”: asdict(result),
    }

    temporary = output.with_name(output.name + “.tmp”)

    try:
        with temporary.open(“w”, encoding=“utf-8”) as handle:
            json.dump(
                report,
                handle,
                indent=2,
                ensure_ascii=False,
            )
            handle.write(“\n”)

        os.replace(temporary, output)

    finally:
        temporary.unlink(missing_ok=True)


def write_csv(result: DatabaseResult, output: Path) -> None:
    “””Write CSV report atomically.”””

    output.parent.mkdir(parents=True, exist_ok=True)

    temporary = output.with_name(output.name + “.tmp”)

    try:
        with temporary.open(
            “w”,
            newline=“”,
            encoding=“utf-8”,
        ) as handle:
            writer = csv.DictWriter(
                handle,
                fieldnames=list(asdict(result).keys()),
            )

            writer.writeheader()

            row = asdict(result)
            row[“required_tables”] = json.dumps(
                row[“required_tables”]
            )
            row[“missing_tables”] = json.dumps(
                row[“missing_tables”]
            )

            writer.writerow(row)

        os.replace(temporary, output)

    finally:
        temporary.unlink(missing_ok=True)


def print_result(result: DatabaseResult) -> None:
    “””Display health check results.”””

    status = “PASS” if result.success else “FAIL”

    print(“\n” + “=“ * 68)
    print(f”{APP_NAME} v{VERSION}”)
    print(“=“ * 68)

    print(f”\nStatus:           {status}”)
    print(f”Engine:           {result.engine}”)
    print(f”Database:         {result.database}”)
    print(f”Connection:       {result.connection_success}”)
    print(f”Query:            {result.query_success}”)
    print(f”Response time:    {result.response_time_ms} ms”)
    print(f”Server version:   {result.server_version or ‘N/A’}”)

    if result.required_tables:
        print(
            “Required tables:  “
            + “, “.join(result.required_tables)
        )

    if result.missing_tables:
        print(
            “Missing tables:   “
            + “, “.join(result.missing_tables)
        )

    if result.error:
        print(f”Error:            {result.error}”)

    print(f”Checked at:       {result.checked_at}”)
    print(“=“ * 68)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“Check MedOrbits database connectivity and health.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—engine”,
        choices=sorted(SUPPORTED_ENGINES),
        help=“Database engine.”,
    )

    parser.add_argument(
        “—database”,
        help=“Database name or SQLite database file.”,
    )

    parser.add_argument(
        “—database-url”,
        help=“Database connection URL. Prefer DATABASE_URL environment variable.”,
    )

    parser.add_argument(
        “—host”,
        help=“Database host.”,
    )

    parser.add_argument(
        “—port”,
        type=int,
        help=“Database port.”,
    )

    parser.add_argument(
        “—user”,
        help=“Database username.”,
    )

    parser.add_argument(
        “—password-env”,
        default=DEFAULT_PASSWORD_ENV,
        help=“Environment variable containing the database password.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
        help=“Connection timeout in seconds.”,
    )

    parser.add_argument(
        “—required-table”,
        action=“append”,
        help=“Required table name. Can be specified multiple times.”,
    )

    parser.add_argument(
        “—format”,
        choices=(“console”, “json”, “csv”),
        default=“console”,
        help=“Report format.”,
    )

    parser.add_argument(
        “—output”,
        type=Path,
        help=“Report output path.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable debug logging.”,
    )

    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    try:
        config = build_config(args)

        LOGGER.info(
            “Checking %s database connectivity.”,
            config.engine,
        )

        result = check_database(config)

        print_result(result)

        if args.output:
            if args.format == “json”:
                write_json(result, args.output)

            elif args.format == “csv”:
                write_csv(result, args.output)

            else:
                raise DatabaseCheckError(
                    “—output requires —format json or csv.”
                )

            LOGGER.info(“Report saved: %s”, args.output)

        elif args.format != “console”:
            raise DatabaseCheckError(
                “—format json or csv requires —output.”
            )

        return 0 if result.success else 1

    except DatabaseCheckError as exc:
        LOGGER.error(“%s”, exc)
        return 2

    except KeyboardInterrupt:
        LOGGER.warning(“Database check interrupted.”)
        return 130

    except Exception:
        LOGGER.exception(“Unexpected database checker failure.”)
        return 2


if __name__ == “__main__”:
    sys.exit(main())
