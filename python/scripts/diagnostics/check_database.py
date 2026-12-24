#!/usr/bin/env python3
"""
Application : MedOrbits
File        : python/scripts/diagnostics/check_database.py
Version     : 2.0.0
Purpose     : Database connectivity, configuration, schema and health diagnostics.

Capabilities:
    - Detect configured database engine.
    - Validate required database configuration.
    - Test database connectivity.
    - Measure connection latency.
    - Inspect database and server version.
    - Inspect configured tables and required columns.
    - Detect missing tables and columns.
    - Inspect configured indexes.
    - Report database permissions where supported.
    - Generate JSON, CSV and console reports.
    - Support CI-friendly exit codes.
    - Perform read-only database diagnostics.

Supported engines:
    - MySQL
    - MariaDB
    - PostgreSQL

Security:
    - Credentials are read from environment variables.
    - Passwords are never included in reports.
    - SQL identifiers are validated before use.
    - Uses read-only diagnostic queries.
    - Does not execute migrations or schema modifications.
    - Does not modify application records.

Limitations:
    - Database drivers must be installed separately.
    - Schema inspection requires an explicit diagnostics JSON file.
    - Table row counts may be estimates.
    - Index inspection does not establish query performance.
    - Successful connectivity does not guarantee application-level
      database compatibility.
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import re
import sys
import time

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional


APP_NAME = "MedOrbits"
SCRIPT_VERSION = "2.0.0"

DEFAULT_TIMEOUT = 10
DEFAULT_SCHEMA_FILE = "python/config/database/diagnostics.json"

SUPPORTED_ENGINES = {
    "mysql",
    "mariadb",
    "postgresql",
    "postgres",
}

LOGGER = logging.getLogger("medorbits.database.diagnostics")


# ----------------------------------------------
# Data models
# ----------------------------------------------

@dataclass
class Finding:
    category: str
    severity: str
    message: str
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class DatabaseResult:
    engine: str = "unknown"
    host: str = ""
    port: Optional[int] = None
    database: str = ""
    connected: bool = False
    latency_ms: Optional[float] = None
    server_version: Optional[str] = None
    server_identity: Optional[str] = None
    checked_at: str = ""
    findings: list[Finding] = field(default_factory=list)
    tables: dict[str, Any] = field(default_factory=dict)
    permissions: dict[str, Any] = field(default_factory=dict)
    error: Optional[str] = None

    def add(
        self,
        category: str,
        severity: str,
        message: str,
        details: Optional[dict[str, Any]] = None,
    ) -> None:
        self.findings.append(
            Finding(
                category=category,
                severity=severity,
                message=message,
                details=details or {},
            )
        )


@dataclass
class DatabaseConfig:
    engine: str
    host: str
    port: int
    database: str
    username: str
    password: str
    timeout: int = DEFAULT_TIMEOUT


# ----------------------------------------------
# Logging
# ----------------------------------------------

def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


# ----------------------------------------------
# General utilities
# ----------------------------------------------

def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def safe_identifier(value: str) -> bool:
    return bool(
        re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", value)
    )


def safe_error(error: Exception) -> str:
    message = str(error)

    message = re.sub(
        r"(?i)(password|passwd|pwd)\s*=\s*[^;\s]+",
        r"\1=[REDACTED]",
        message,
    )

    message = re.sub(
        r"://([^:/@\s]+):([^@\s]+)@",
        r"://\1:[REDACTED]@",
        message,
    )

    return message[:1000]


def project_root() -> Path:
    return Path(__file__).resolve().parents[3]


def resolve_path(path: str, root: Path) -> Path:
    candidate = Path(path)

    if candidate.is_absolute():
        return candidate

    return root / candidate


# ----------------------------------------------
# Configuration loading
# ----------------------------------------------

def load_database_config(
    args: argparse.Namespace,
) -> DatabaseConfig:

    engine = (
        args.engine
        or os.getenv("DB_ENGINE")
        or os.getenv("DATABASE_ENGINE")
        or ""
    ).strip().lower()

    host = (
        args.host
        or os.getenv("DB_HOST")
        or os.getenv("DATABASE_HOST")
        or ""
    ).strip()

    database = (
        args.database
        or os.getenv("DB_NAME")
        or os.getenv("DATABASE_NAME")
        or ""
    ).strip()

    username = (
        args.username
        or os.getenv("DB_USER")
        or os.getenv("DATABASE_USER")
        or ""
    ).strip()

    password = (
        args.password
        or os.getenv("DB_PASSWORD")
        or os.getenv("DATABASE_PASSWORD")
        or ""
    )

    port_value = (
        args.port
        or os.getenv("DB_PORT")
        or os.getenv("DATABASE_PORT")
    )

    if not engine:
        raise ValueError(
            "Database engine is missing. Set DB_ENGINE."
        )

    if engine not in SUPPORTED_ENGINES:
        raise ValueError(
            f"Unsupported database engine: {engine}"
        )

    if not host:
        raise ValueError("Database host is missing.")

    if not database:
        raise ValueError("Database name is missing.")

    if not username:
        raise ValueError("Database username is missing.")

    if not password:
        raise ValueError("Database password is missing.")

    default_port = (
        5432
        if engine in {"postgres", "postgresql"}
        else 3306
    )

    try:
        port = int(port_value) if port_value else default_port
    except ValueError as exc:
        raise ValueError(
            "Database port must be an integer."
        ) from exc

    if not 1 <= port <= 65535:
        raise ValueError("Database port is outside the valid range.")

    timeout = args.timeout

    if timeout < 1 or timeout > 120:
        raise ValueError(
            "Connection timeout must be between 1 and 120 seconds."
        )

    return DatabaseConfig(
        engine=engine,
        host=host,
        port=port,
        database=database,
        username=username,
        password=password,
        timeout=timeout,
    )


# ----------------------------------------------
# Database driver loading
# ----------------------------------------------

def open_database_connection(config: DatabaseConfig) -> Any:
    if config.engine in {"mysql", "mariadb"}:
        return open_mysql_connection(config)

    if config.engine in {"postgres", "postgresql"}:
        return open_postgresql_connection(config)

    raise ValueError("Unsupported database engine.")


def open_mysql_connection(config: DatabaseConfig) -> Any:
    """
    Prefer PyMySQL when installed; otherwise use mysql-connector-python.
    """

    try:
        import pymysql

        return pymysql.connect(
            host=config.host,
            port=config.port,
            user=config.username,
            password=config.password,
            database=config.database,
            connect_timeout=config.timeout,
            read_timeout=config.timeout,
            write_timeout=config.timeout,
            autocommit=True,
            cursorclass=pymysql.cursors.DictCursor,
        )

    except ImportError:
        LOGGER.debug("PyMySQL unavailable; trying mysql.connector.")

    try:
        import mysql.connector

        return mysql.connector.connect(
            host=config.host,
            port=config.port,
            user=config.username,
            password=config.password,
            database=config.database,
            connection_timeout=config.timeout,
            autocommit=True,
        )

    except ImportError as exc:
        raise RuntimeError(
            "Install PyMySQL or mysql-connector-python."
        ) from exc


def open_postgresql_connection(config: DatabaseConfig) -> Any:
    """
    Prefer psycopg 3; otherwise use psycopg2.
    """

    try:
        import psycopg

        return psycopg.connect(
            host=config.host,
            port=config.port,
            user=config.username,
            password=config.password,
            dbname=config.database,
            connect_timeout=config.timeout,
            autocommit=True,
        )

    except ImportError:
        LOGGER.debug("psycopg unavailable; trying psycopg2.")

    try:
        import psycopg2

        connection = psycopg2.connect(
            host=config.host,
            port=config.port,
            user=config.username,
            password=config.password,
            dbname=config.database,
            connect_timeout=config.timeout,
        )

        connection.autocommit = True
        return connection

    except ImportError as exc:
        raise RuntimeError(
            "Install psycopg or psycopg2-binary."
        ) from exc


# ----------------------------------------------
# Cursor utilities
# ----------------------------------------------

def execute_query(
    connection: Any,
    engine: str,
    query: str,
    parameters: Optional[tuple[Any, ...]] = None,
) -> list[dict[str, Any]]:

    cursor = connection.cursor()

    try:
        cursor.execute(query, parameters or ())

        if cursor.description is None:
            return []

        columns = [
            column[0]
            for column in cursor.description
        ]

        rows = cursor.fetchall()
        results = []

        for row in rows:
            if isinstance(row, dict):
                results.append(dict(row))
            else:
                results.append(dict(zip(columns, row)))

        return results

    finally:
        cursor.close()


# ----------------------------------------------
# Connection diagnostics
# ----------------------------------------------

def check_connection(
    config: DatabaseConfig,
    result: DatabaseResult,
) -> Any:

    LOGGER.info("Testing database connection.")

    started = time.perf_counter()

    try:
        connection = open_database_connection(config)

        result.latency_ms = round(
            (time.perf_counter() - started) * 1000,
            2,
        )

        result.connected = True

        result.add(
            "connectivity",
            "INFO",
            "Database connection established.",
            {"latency_ms": result.latency_ms},
        )

        return connection

    except Exception as exc:
        result.error = safe_error(exc)

        result.add(
            "connectivity",
            "CRITICAL",
            "Database connection failed.",
            {"error": result.error},
        )

        LOGGER.error("Database connection failed: %s", result.error)

        return None


def check_server_information(
    connection: Any,
    config: DatabaseConfig,
    result: DatabaseResult,
) -> None:

    try:
        if config.engine in {"mysql", "mariadb"}:
            rows = execute_query(
                connection,
                config.engine,
                """
                SELECT
                    VERSION() AS server_version,
                    DATABASE() AS database_name,
                    CURRENT_USER() AS server_identity
                """,
            )

        else:
            rows = execute_query(
                connection,
                config.engine,
                """
                SELECT
                    VERSION() AS server_version,
                    CURRENT_DATABASE() AS database_name,
                    CURRENT_USER AS server_identity
                """,
            )

        if rows:
            result.server_version = str(
                rows[0].get("server_version", "")
            )

            result.server_identity = str(
                rows[0].get("server_identity", "")
            )

            result.add(
                "server",
                "INFO",
                "Database server information retrieved.",
                {
                    "server_version": result.server_version,
                    "database": rows[0].get("database_name"),
                    "server_identity": result.server_identity,
                },
            )

    except Exception as exc:
        result.add(
            "server",
            "WARNING",
            "Could not retrieve database server information.",
            {"error": safe_error(exc)},
        )


# ----------------------------------------------
# Database permissions
# ----------------------------------------------

def check_permissions(
    connection: Any,
    config: DatabaseConfig,
    result: DatabaseResult,
) -> None:

    try:
        if config.engine in {"mysql", "mariadb"}:
            rows = execute_query(
                connection,
                config.engine,
                "SHOW GRANTS",
            )

            grants = []

            for row in rows:
                grants.extend(
                    str(value)
                    for value in row.values()
                )

            result.permissions = {
                "available": True,
                "grants": grants,
            }

        else:
            rows = execute_query(
                connection,
                config.engine,
                """
                SELECT
                    has_database_privilege(
                        CURRENT_USER,
                        current_database(),
                        ‘CONNECT’
                    ) AS can_connect,
                    has_schema_privilege(
                        CURRENT_USER,
                        ‘public’,
                        ‘USAGE’
                    ) AS can_use_public_schema,
                    has_schema_privilege(
                        CURRENT_USER,
                        ‘public’,
                        ‘CREATE’
                    ) AS can_create_in_public_schema
                """,
            )

            result.permissions = {
                "available": True,
                **(rows[0] if rows else {}),
            }

        result.add(
            "permissions",
            "INFO",
            "Database permission metadata retrieved.",
        )

    except Exception as exc:
        result.permissions = {
            "available": False,
            "error": safe_error(exc),
        }

        result.add(
            "permissions",
            "WARNING",
            "Could not inspect database permissions.",
            {"error": safe_error(exc)},
        )


# ----------------------------------------------
# Schema configuration
# ----------------------------------------------

def load_schema_definition(
    schema_path: Optional[Path],
    result: DatabaseResult,
) -> dict[str, Any]:

    if schema_path is None:
        result.add(
            "schema",
            "INFO",
            "Schema inspection skipped; no schema configuration supplied.",
        )
        return {}

    if not schema_path.exists():
        result.add(
            "schema",
            "WARNING",
            "Schema diagnostics file does not exist.",
            {"path": str(schema_path)},
        )
        return {}

    try:
        with schema_path.open(
            "r",
            encoding="utf-8",
        ) as file:
            definition = json.load(file)

        if not isinstance(definition, dict):
            raise ValueError(
                "Schema diagnostics root must be a JSON object."
            )

        tables = definition.get("tables", {})

        if not isinstance(tables, dict):
            raise ValueError(
                "Schema diagnostics ‘tables’ must be an object."
            )

        return definition

    except (OSError, json.JSONDecodeError, ValueError) as exc:
        result.add(
            "schema",
            "ERROR",
            "Schema diagnostics configuration is invalid.",
            {"error": safe_error(exc)},
        )

        return {}


# ----------------------------------------------
# Table inspection
# ----------------------------------------------

def inspect_mysql_table(
    connection: Any,
    table_name: str,
) -> dict[str, Any]:

    if not safe_identifier(table_name):
        raise ValueError(
            f"Invalid table identifier: {table_name}"
        )

    columns = execute_query(
        connection,
        "mysql",
        """
        SELECT
            COLUMN_NAME,
            COLUMN_TYPE,
            IS_NULLABLE,
            COLUMN_KEY,
            EXTRA
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = %s
        ORDER BY ORDINAL_POSITION
        """,
        (table_name,),
    )

    indexes = execute_query(
        connection,
        "mysql",
        """
        SELECT
            INDEX_NAME,
            COLUMN_NAME,
            NON_UNIQUE,
            SEQ_IN_INDEX
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = %s
        ORDER BY INDEX_NAME, SEQ_IN_INDEX
        """,
        (table_name,),
    )

    table_info = execute_query(
        connection,
        "mysql",
        """
        SELECT
            TABLE_NAME,
            ENGINE,
            TABLE_ROWS,
            DATA_LENGTH,
            INDEX_LENGTH
        FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = %s
        """,
        (table_name,),
    )

    return {
        "exists": bool(columns),
        "columns": columns,
        "indexes": indexes,
        "metadata": table_info[0] if table_info else {},
    }


def inspect_postgresql_table(
    connection: Any,
    table_name: str,
) -> dict[str, Any]:

    if not safe_identifier(table_name):
        raise ValueError(
            f"Invalid table identifier: {table_name}"
        )

    columns = execute_query(
        connection,
        "postgresql",
        """
        SELECT
            column_name,
            data_type,
            is_nullable,
            column_default
        FROM information_schema.columns
        WHERE table_schema = ‘public’
          AND table_name = %s
        ORDER BY ordinal_position
        """,
        (table_name,),
    )

    indexes = execute_query(
        connection,
        "postgresql",
        """
        SELECT
            indexname,
            indexdef
        FROM pg_indexes
        WHERE schemaname = ‘public’
          AND tablename = %s
        ORDER BY indexname
        """,
        (table_name,),
    )

    metadata = execute_query(
        connection,
        "postgresql",
        """
        SELECT
            c.relname AS table_name,
            c.reltuples::BIGINT AS estimated_rows,
            pg_total_relation_size(c.oid) AS total_size_bytes
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = ‘public’
          AND c.relname = %s
        """,
        (table_name,),
    )

    return {
        "exists": bool(columns),
        "columns": columns,
        "indexes": indexes,
        "metadata": metadata[0] if metadata else {},
    }


def inspect_table(
    connection: Any,
    config: DatabaseConfig,
    table_name: str,
) -> dict[str, Any]:

    if config.engine in {"mysql", "mariadb"}:
        return inspect_mysql_table(connection, table_name)

    return inspect_postgresql_table(connection, table_name)


# ----------------------------------------------
# Schema validation
# ----------------------------------------------

def validate_table_definition(
    table_name: str,
    expected: dict[str, Any],
    actual: dict[str, Any],
    result: DatabaseResult,
) -> None:

    if not actual.get("exists"):
        result.add(
            "schema",
            "ERROR",
            f"Required table is missing: {table_name}",
        )
        return

    actual_columns = {
        str(column.get("COLUMN_NAME") or column.get("column_name"))
        for column in actual.get("columns", [])
    }

    expected_columns = expected.get("required_columns", [])

    if not isinstance(expected_columns, list):
        result.add(
            "schema",
            "ERROR",
            f"Invalid required_columns configuration for {table_name}.",
        )
        return

    for column_name in expected_columns:
        if not isinstance(column_name, str):
            result.add(
                "schema",
                "ERROR",
                f"Invalid column definition in {table_name}.",
            )
            continue

        if not safe_identifier(column_name):
            result.add(
                "schema",
                "ERROR",
                f"Unsafe column identifier in {table_name}.",
            )
            continue

        if column_name not in actual_columns:
            result.add(
                "schema",
                "ERROR",
                f"Required column missing: {table_name}.{column_name}",
            )

    expected_indexes = expected.get("required_indexes", [])

    if not isinstance(expected_indexes, list):
        result.add(
            "schema",
            "ERROR",
            f"Invalid required_indexes configuration for {table_name}.",
        )
        return

    actual_indexes = set()

    for index in actual.get("indexes", []):
        index_name = (
            index.get("INDEX_NAME")
            or index.get("indexname")
        )

        if index_name:
            actual_indexes.add(str(index_name))

    for index_name in expected_indexes:
        if not isinstance(index_name, str):
            continue

        if not safe_identifier(index_name):
            result.add(
                "schema",
                "ERROR",
                f"Unsafe index identifier in {table_name}.",
            )
            continue

        if index_name not in actual_indexes:
            result.add(
                "schema",
                "WARNING",
                f"Configured index missing: {table_name}.{index_name}",
            )


def inspect_schema(
    connection: Any,
    config: DatabaseConfig,
    definition: dict[str, Any],
    result: DatabaseResult,
) -> None:

    table_definitions = definition.get("tables", {})

    if not table_definitions:
        result.add(
            "schema",
            "INFO",
            "No table definitions configured for inspection.",
        )
        return

    for table_name, expected in table_definitions.items():

        if not isinstance(table_name, str):
            result.add(
                "schema",
                "ERROR",
                "Invalid table name in schema diagnostics configuration.",
            )
            continue

        if not safe_identifier(table_name):
            result.add(
                "schema",
                "ERROR",
                f"Unsafe table identifier: {table_name}",
            )
            continue

        if not isinstance(expected, dict):
            result.add(
                "schema",
                "ERROR",
                f"Invalid definition for table: {table_name}",
            )
            continue

        try:
            actual = inspect_table(
                connection,
                config,
                table_name,
            )

            result.tables[table_name] = actual

            validate_table_definition(
                table_name,
                expected,
                actual,
                result,
            )

        except Exception as exc:
            result.add(
                "schema",
                "ERROR",
                f"Could not inspect table: {table_name}",
                {"error": safe_error(exc)},
            )


# ----------------------------------------------
# Database health checks
# ----------------------------------------------

def check_basic_query(
    connection: Any,
    config: DatabaseConfig,
    result: DatabaseResult,
) -> None:

    try:
        if config.engine in {"mysql", "mariadb"}:
            query = "SELECT 1 AS health_check"
        else:
            query = "SELECT 1 AS health_check"

        rows = execute_query(
            connection,
            config.engine,
            query,
        )

        if rows and int(rows[0].get("health_check", 0)) == 1:
            result.add(
                "health",
                "INFO",
                "Basic database query executed successfully.",
            )
        else:
            result.add(
                "health",
                "ERROR",
                "Database health query returned an unexpected result.",
            )

    except Exception as exc:
        result.add(
            "health",
            "ERROR",
            "Database health query failed.",
            {"error": safe_error(exc)},
        )


def check_latency(
    result: DatabaseResult,
    warning_threshold_ms: float,
) -> None:

    if result.latency_ms is None:
        return

    if result.latency_ms > warning_threshold_ms:
        result.add(
            "performance",
            "WARNING",
            "Database connection latency exceeds the configured threshold.",
            {
                "latency_ms": result.latency_ms,
                "threshold_ms": warning_threshold_ms,
            },
        )
    else:
        result.add(
            "performance",
            "INFO",
            "Database connection latency is within the configured threshold.",
            {
                "latency_ms": result.latency_ms,
                "threshold_ms": warning_threshold_ms,
            },
        )


# ----------------------------------------------
# Main diagnostic execution
# ----------------------------------------------

def run_diagnostics(
    config: DatabaseConfig,
    schema_path: Optional[Path],
    warning_threshold_ms: float,
) -> DatabaseResult:

    result = DatabaseResult(
        engine=config.engine,
        host=config.host,
        port=config.port,
        database=config.database,
        checked_at=utc_now(),
    )

    connection = check_connection(config, result)

    if connection is None:
        return result

    try:
        check_server_information(
            connection,
            config,
            result,
        )

        check_basic_query(
            connection,
            config,
            result,
        )

        check_permissions(
            connection,
            config,
            result,
        )

        definition = load_schema_definition(
            schema_path,
            result,
        )

        if definition:
            inspect_schema(
                connection,
                config,
                definition,
                result,
            )

        check_latency(
            result,
            warning_threshold_ms,
        )

    finally:
        try:
            connection.close()
        except Exception:
            LOGGER.warning("Could not close database connection cleanly.")

    return result


# ----------------------------------------------
# Report serialization
# ----------------------------------------------

def result_to_dict(result: DatabaseResult) -> dict[str, Any]:
    return asdict(result)


def summarize_result(result: DatabaseResult) -> dict[str, int]:
    summary = {
        "INFO": 0,
        "WARNING": 0,
        "ERROR": 0,
        "CRITICAL": 0,
    }

    for finding in result.findings:
        severity = finding.severity.upper()

        if severity in summary:
            summary[severity] += 1

    return summary


# ----------------------------------------------
# Console report
# ----------------------------------------------

def print_console_report(result: DatabaseResult) -> None:

    print()
    print("=" * 72)
    print(f"{APP_NAME} DATABASE DIAGNOSTICS")
    print("=" * 72)

    print(f"Version       : {SCRIPT_VERSION}")
    print(f"Checked at    : {result.checked_at}")
    print(f"Engine        : {result.engine}")
    print(f"Host          : {result.host}")
    print(f"Port          : {result.port}")
    print(f"Database      : {result.database}")
    print(f"Connected     : {result.connected}")
    print(f"Latency       : {result.latency_ms} ms")
    print(f"Server version: {result.server_version or ‘Unavailable’}")

    if result.server_identity:
        print(f"Identity      : {result.server_identity}")

    print("-" * 72)
    print("FINDINGS")
    print("-" * 72)

    if not result.findings:
        print("No findings recorded.")

    for finding in result.findings:
        print(
            f"[{finding.severity}] "
            f"{finding.category}: {finding.message}"
        )

        if finding.details:
            print(
                "  Details: "
                + json.dumps(
                    finding.details,
                    default=str,
                    ensure_ascii=True,
                )
            )

    print("-" * 72)
    print("SUMMARY")

    for severity, count in summarize_result(result).items():
        print(f"{severity:<10}: {count}")

    print("=" * 72)


# ----------------------------------------------
# JSON report
# ----------------------------------------------

def write_json_report(
    result: DatabaseResult,
    output_path: Path,
) -> None:

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    payload = {
        "application": APP_NAME,
        "script": "check_database.py",
        "version": SCRIPT_VERSION,
        "generated_at": utc_now(),
        "summary": summarize_result(result),
        "result": result_to_dict(result),
    }

    with output_path.open(
        "w",
        encoding="utf-8",
    ) as file:
        json.dump(
            payload,
            file,
            indent=4,
            ensure_ascii=True,
            default=str,
        )

    LOGGER.info("JSON report written: %s", output_path)


# ----------------------------------------------
# CSV report
# ----------------------------------------------

def write_csv_report(
    result: DatabaseResult,
    output_path: Path,
) -> None:

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    with output_path.open(
        "w",
        encoding="utf-8",
        newline="",
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=[
                "checked_at",
                "engine",
                "host",
                "database",
                "connected",
                "latency_ms",
                "category",
                "severity",
                "message",
                "details",
            ],
        )

        writer.writeheader()

        for finding in result.findings:
            writer.writerow(
                {
                    "checked_at": result.checked_at,
                    "engine": result.engine,
                    "host": result.host,
                    "database": result.database,
                    "connected": result.connected,
                    "latency_ms": result.latency_ms,
                    "category": finding.category,
                    "severity": finding.severity,
                    "message": finding.message,
                    "details": json.dumps(
                        finding.details,
                        default=str,
                    ),
                }
            )

    LOGGER.info("CSV report written: %s", output_path)


# ----------------------------------------------
# Exit-code evaluation
# ----------------------------------------------

def evaluate_exit_code(
    result: DatabaseResult,
    strict: bool = False,
) -> int:

    if not result.connected:
        return 2

    severities = {
        finding.severity.upper()
        for finding in result.findings
    }

    if "CRITICAL" in severities or "ERROR" in severities:
        return 2

    if strict and "WARNING" in severities:
        return 1

    return 0


# ----------------------------------------------
# Command-line interface
# ----------------------------------------------

def build_argument_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits database connectivity and schema diagnostics."
        )
    )

    parser.add_argument(
        "--engine",
        choices=sorted(SUPPORTED_ENGINES),
        help="Database engine.",
    )

    parser.add_argument(
        "--host",
        help="Database host.",
    )

    parser.add_argument(
        "--port",
        type=int,
        help="Database port.",
    )

    parser.add_argument(
        "--database",
        help="Database name.",
    )

    parser.add_argument(
        "--username",
        help="Database username.",
    )

    parser.add_argument(
        "--password",
        help="Database password. Prefer DB_PASSWORD environment variable.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT,
        help="Connection timeout in seconds.",
    )

    parser.add_argument(
        "--schema-file",
        help="Path to JSON schema diagnostics configuration.",
    )

    parser.add_argument(
        "--latency-warning-ms",
        type=float,
        default=1000.0,
        help="Connection latency warning threshold.",
    )

    parser.add_argument(
        "--format",
        choices=["console", "json", "csv", "all"],
        default="console",
        help="Report output format.",
    )

    parser.add_argument(
        "--output",
        help="Output file path for JSON or CSV report.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Return a warning exit code when warnings are found.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable debug logging.",
    )

    return parser


# ----------------------------------------------
# Main entry point
# ----------------------------------------------

def main() -> int:

    parser = build_argument_parser()
    args = parser.parse_args()

    configure_logging(args.verbose)

    root = project_root()

    try:
        config = load_database_config(args)

    except ValueError as exc:
        LOGGER.error("Configuration error: %s", exc)
        return 2

    schema_path = None

    if args.schema_file:
        schema_path = resolve_path(
            args.schema_file,
            root,
        )

    elif Path(DEFAULT_SCHEMA_FILE).exists():
        schema_path = resolve_path(
            DEFAULT_SCHEMA_FILE,
            root,
        )

    if args.latency_warning_ms <= 0:
        LOGGER.error("Latency threshold must be greater than zero.")
        return 2

    result = run_diagnostics(
        config=config,
        schema_path=schema_path,
        warning_threshold_ms=args.latency_warning_ms,
    )

    if args.format in {"console", "all"}:
        print_console_report(result)

    if args.format == "json":
        output = (
            resolve_path(args.output, root)
            if args.output
            else root / "python/reports/database/database-diagnostics.json"
        )

        write_json_report(result, output)

    elif args.format == "csv":
        output = (
            resolve_path(args.output, root)
            if args.output
            else root / "python/reports/database/database-diagnostics.csv"
        )

        write_csv_report(result, output)

    elif args.format == "all":
        report_directory = root / "python/reports/database"

        write_json_report(
            result,
            report_directory / "database-diagnostics.json",
        )

        write_csv_report(
            result,
            report_directory / "database-diagnostics.csv",
        )

    return evaluate_exit_code(
        result,
        strict=args.strict,
    )


if __name__ == "__main__":
    sys.exit(main())
