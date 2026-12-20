#!/usr/bin/env python3

# =============================================================================
# MEDORBITS - OFFLINE / ONLINE / HYBRID ENGINE
# File: local-agent/work_offline_online_both.py
# Version: 3.0.0
#
# Runtime:
#     Python >= 3.10
#
# PURPOSE
#     Provide resilient online, offline, and hybrid operation for MedOrbits.
#
# FEATURES
#     - Online, offline, and hybrid operating modes.
#     - Automatic connectivity detection.
#     - Persistent SQLite cache.
#     - Offline request queue.
#     - Automatic background synchronization.
#     - Bounded retries and request timeouts.
#     - Local cache fallback.
#     - Async HTTP execution.
#     - Thread-safe SQLite access.
#     - Structured logging.
#     - Request idempotency identifiers.
#     - Queue recovery after application restart.
#     - Atomic queue claiming with unique claim tokens.
#     - Retry scheduling and maximum-attempt handling.
#     - Safe API endpoint validation.
#     - SQLite schema migration.
#     - Graceful asynchronous shutdown.
#
# SECURITY
#     - SQL statements use bound parameters.
#     - No dynamically constructed SQL statements.
#     - API redirects are disabled.
#     - HTTPS required for non-local API endpoints.
#     - API endpoint traversal is rejected.
#     - HTTP client does not inherit proxy settings implicitly.
#     - JSON serialization rejects NaN and Infinity.
#     - API errors are not logged with request credentials.
#     - Queue idempotency keys are reused during synchronization.
#
# DEPENDENCY
#     httpx>=0.27,<1.0
#
# ENVIRONMENT
#     MEDORBITS_LOCAL_DATA
#     MEDORBITS_DATABASE_PATH
#     MEDORBITS_API_URL
#     MEDORBITS_API_KEY
#     MEDORBITS_CONNECTIVITY_TIMEOUT
#     MEDORBITS_REQUEST_TIMEOUT
#     MEDORBITS_CACHE_TTL
#     MEDORBITS_MAX_RETRIES
#     MEDORBITS_SYNC_INTERVAL
#     MEDORBITS_QUEUE_BATCH_SIZE
#     MEDORBITS_QUEUE_MAX_ATTEMPTS
#     MEDORBITS_QUEUE_CLAIM_TIMEOUT
#     MEDORBITS_QUEUE_RETRY_BASE
#     AGENT_MODE
#     LOG_LEVEL
# =============================================================================

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import os
import random
import sqlite3
import stat
import time
import uuid

from contextlib import contextmanager
from enum import Enum
from pathlib import Path
from typing import Any, Iterator
from urllib.parse import unquote, urlsplit

import httpx


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “3.0.0”

BASE_DIR = Path(__file__).resolve().parent

DATA_DIR = Path(
    os.getenv(
        “MEDORBITS_LOCAL_DATA”,
        str(BASE_DIR / “data”),
    )
).expanduser()

CACHE_DIR = DATA_DIR / “cache”

DATABASE_PATH = Path(
    os.getenv(
        “MEDORBITS_DATABASE_PATH”,
        str(DATA_DIR / “offline_database.sqlite3”),
    )
).expanduser()

API_BASE_URL = os.getenv(
    “MEDORBITS_API_URL”,
    “https://medorbits.in/api/“,
).strip()

if not API_BASE_URL:
    raise ValueError(“MEDORBITS_API_URL cannot be empty.”)

API_BASE_URL = API_BASE_URL.rstrip(“/“) + “/“

API_KEY = os.getenv(
    “MEDORBITS_API_KEY”,
    “”,
).strip()

CONNECTIVITY_TIMEOUT = float(
    os.getenv(“MEDORBITS_CONNECTIVITY_TIMEOUT”, “5”)
)

REQUEST_TIMEOUT = float(
    os.getenv(“MEDORBITS_REQUEST_TIMEOUT”, “20”)
)

CACHE_TTL = int(
    os.getenv(“MEDORBITS_CACHE_TTL”, “86400”)
)

MAX_RETRIES = int(
    os.getenv(“MEDORBITS_MAX_RETRIES”, “3”)
)

SYNC_INTERVAL = int(
    os.getenv(“MEDORBITS_SYNC_INTERVAL”, “60”)
)

QUEUE_BATCH_SIZE = int(
    os.getenv(“MEDORBITS_QUEUE_BATCH_SIZE”, “50”)
)

QUEUE_MAX_ATTEMPTS = int(
    os.getenv(“MEDORBITS_QUEUE_MAX_ATTEMPTS”, “10”)
)

QUEUE_CLAIM_TIMEOUT = int(
    os.getenv(“MEDORBITS_QUEUE_CLAIM_TIMEOUT”, “300”)
)

QUEUE_RETRY_BASE = int(
    os.getenv(“MEDORBITS_QUEUE_RETRY_BASE”, “5”)
)

DEFAULT_MODE = os.getenv(
    “AGENT_MODE”,
    “hybrid”,
).strip().lower()


def validate_configuration() -> None:
    positive_values = {
        “CONNECTIVITY_TIMEOUT”: CONNECTIVITY_TIMEOUT,
        “REQUEST_TIMEOUT”: REQUEST_TIMEOUT,
        “CACHE_TTL”: CACHE_TTL,
        “SYNC_INTERVAL”: SYNC_INTERVAL,
        “QUEUE_BATCH_SIZE”: QUEUE_BATCH_SIZE,
        “QUEUE_MAX_ATTEMPTS”: QUEUE_MAX_ATTEMPTS,
        “QUEUE_CLAIM_TIMEOUT”: QUEUE_CLAIM_TIMEOUT,
        “QUEUE_RETRY_BASE”: QUEUE_RETRY_BASE,
    }

    for name, value in positive_values.items():
        if value <= 0:
            raise ValueError(
                f”{name} must be greater than zero.”
            )

    if MAX_RETRIES < 0:
        raise ValueError(“MAX_RETRIES cannot be negative.”)

    if len(API_BASE_URL) > 2048:
        raise ValueError(“API base URL is too long.”)

    if len(API_KEY) > 8192:
        raise ValueError(“API key is too long.”)

    if any(char in API_KEY for char in “\r\n”):
        raise ValueError(“API key contains invalid characters.”)

    if DEFAULT_MODE not in {
        “online”,
        “offline”,
        “hybrid”,
    }:
        raise ValueError(“AGENT_MODE must be online, offline or hybrid.”)

    parsed = urlsplit(API_BASE_URL)

    try:
        hostname = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise ValueError(“Invalid API base URL.”) from exc

    if (
        parsed.scheme not in {“http”, “https”}
        or not hostname
        or parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
        or “\\” in API_BASE_URL
        or any(ord(char) < 32 for char in API_BASE_URL)
    ):
        raise ValueError(“Invalid API base URL.”)

    if port is not None and not (1 <= port <= 65535):
        raise ValueError(“Invalid API port.”)

    local_hosts = {
        “localhost”,
        “127.0.0.1”,
        “::1”,
    }

    if parsed.scheme == “http” and hostname.lower() not in local_hosts:
        raise ValueError(
            “HTTPS is required for non-local API endpoints.”
        )

    if parsed.scheme == “https” and port == 80:
        raise ValueError(“HTTPS endpoint cannot use port 80.”)


validate_configuration()

DATA_DIR.mkdir(parents=True, exist_ok=True)
CACHE_DIR.mkdir(parents=True, exist_ok=True)


# =============================================================================
# ENDPOINT VALIDATION
# =============================================================================

def validate_endpoint(endpoint: str) -> str:
    “””
    Validate a relative API endpoint.

    Absolute URLs, network-path references, fragments, control characters,
    backslashes and decoded path traversal are rejected.
    “””

    if not isinstance(endpoint, str) or not endpoint:
        raise ValueError(
            “Endpoint must be a non-empty string.”
        )

    if len(endpoint) > 2048:
        raise ValueError(“Endpoint is too long.”)

    if any(
        ord(char) < 32 or ord(char) == 127
        for char in endpoint
    ):
        raise ValueError(
            “Endpoint contains control characters.”
        )

    if “\\” in endpoint:
        raise ValueError(
            “Backslashes are not allowed in API endpoints.”
        )

    try:
        parsed = urlsplit(endpoint)
    except ValueError as exc:
        raise ValueError(“Invalid API endpoint.”) from exc

    if parsed.scheme or parsed.netloc:
        raise ValueError(
            “Absolute URLs are not allowed.”
        )

    if endpoint.startswith(“//“):
        raise ValueError(
            “Network-path references are not allowed.”
        )

    if parsed.fragment:
        raise ValueError(
            “URL fragments are not allowed.”
        )

    decoded_path = unquote(parsed.path)

    if “\\” in decoded_path or “\x00” in decoded_path:
        raise ValueError(
            “Invalid characters in endpoint path.”
        )

    if any(
        segment in {“.”, “..”}
        for segment in decoded_path.split(“/“)
    ):
        raise ValueError(
            “Path traversal is not allowed.”
        )

    return endpoint.lstrip(“/“)


# =============================================================================
# LOGGING
# =============================================================================

logger = logging.getLogger(
    “medorbits.local_agent.offline_online”
)

logger.setLevel(
    getattr(
        logging,
        os.getenv(“LOG_LEVEL”, “INFO”).upper(),
        logging.INFO,
    )
)

if not logger.handlers:
    handler = logging.StreamHandler()

    handler.setFormatter(
        logging.Formatter(
            “%(asctime)s | %(levelname)s | “
            “%(name)s | %(message)s”
        )
    )

    logger.addHandler(handler)

logger.propagate = False


# =============================================================================
# OPERATING MODES
# =============================================================================

class OperatingMode(str, Enum):
    ONLINE = “online”
    OFFLINE = “offline”
    HYBRID = “hybrid”


class ConnectionStatus(str, Enum):
    CONNECTED = “connected”
    DISCONNECTED = “disconnected”
    UNKNOWN = “unknown”


# =============================================================================
# EXCEPTIONS
# =============================================================================

class OfflineError(Exception):
    “””Raised when online connectivity is unavailable.”””


class SynchronizationError(Exception):
    “””Raised when queue synchronization cannot complete.”””


class CacheError(Exception):
    “””Raised when cache operations fail.”””


class EndpointError(ValueError):
    “””Raised when an unsafe API endpoint is supplied.”””


# =============================================================================
# SQLITE STORAGE
# =============================================================================

class OfflineDatabase:
    “””
    Persistent SQLite storage for cache, queue and metadata.

    Connections are created and closed for each operation.
    SQLite writes use transactions and bound parameters.
    “””

    def __init__(
        self,
        database_path: str | Path = DATABASE_PATH,
    ) -> None:

        self.database_path = Path(
            database_path
        ).expanduser().absolute()

        self.database_path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        self._validate_database_path()
        self._initialize()

    def _validate_database_path(self) -> None:
        try:
            metadata = self.database_path.lstat()
        except FileNotFoundError:
            return

        if stat.S_ISLNK(metadata.st_mode):
            raise ValueError(
                “SQLite database cannot be a symbolic link.”
            )

        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError(
                “SQLite database path must be a regular file.”
            )

    @contextmanager
    def _connection(self) -> Iterator[sqlite3.Connection]:
        self._validate_database_path()

        db = sqlite3.connect(
            self.database_path,
            timeout=30,
        )

        db.row_factory = sqlite3.Row

        try:
            db.execute(“PRAGMA foreign_keys = ON”)
            db.execute(“PRAGMA busy_timeout = 30000”)

            yield db

            db.commit()

        except Exception:
            db.rollback()
            raise

        finally:
            db.close()

    def _initialize(self) -> None:
        with self._connection() as db:
            db.execute(“PRAGMA journal_mode = WAL”)

            db.executescript(
                “””
                CREATE TABLE IF NOT EXISTS cache (
                    cache_key TEXT PRIMARY KEY,
                    payload TEXT NOT NULL,
                    created_at REAL NOT NULL,
                    expires_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS offline_queue (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    idempotency_key TEXT NOT NULL UNIQUE,
                    method TEXT NOT NULL,
                    endpoint TEXT NOT NULL,
                    payload TEXT,
                    status TEXT NOT NULL DEFAULT ‘pending’,
                    attempts INTEGER NOT NULL DEFAULT 0,
                    created_at REAL NOT NULL,
                    updated_at REAL NOT NULL,
                    last_error TEXT,
                    claimed_at REAL,
                    claim_token TEXT,
                    next_attempt_at REAL NOT NULL DEFAULT 0
                );

                CREATE INDEX IF NOT EXISTS
                    idx_offline_queue_status
                ON offline_queue (
                    status,
                    next_attempt_at,
                    id
                );

                CREATE TABLE IF NOT EXISTS metadata (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at REAL NOT NULL
                );
                “””
            )

            self._migrate_schema(db)

    @staticmethod
    def _migrate_schema(
        db: sqlite3.Connection,
    ) -> None:
        “””
        Add columns introduced in v3 without deleting existing queue data.
        “””

        rows = db.execute(
            “PRAGMA table_info(offline_queue)”
        ).fetchall()

        existing_columns = {
            row[“name”]
            for row in rows
        }

        migrations = {
            “claim_token”: (
                “ALTER TABLE offline_queue “
                “ADD COLUMN claim_token TEXT”
            ),
            “next_attempt_at”: (
                “ALTER TABLE offline_queue “
                “ADD COLUMN next_attempt_at REAL NOT NULL DEFAULT 0”
            ),
        }

        for column, statement in migrations.items():
            if column not in existing_columns:
                db.execute(statement)

        db.execute(
            “””
            CREATE INDEX IF NOT EXISTS
                idx_offline_queue_status
            ON offline_queue (
                status,
                next_attempt_at,
                id
            )
            “””
        )

    # -————————————————————————
    # CACHE
    # -————————————————————————

    def set_cache(
        self,
        key: str,
        value: Any,
        ttl: int = CACHE_TTL,
    ) -> None:

        if not isinstance(key, str) or not key:
            raise ValueError(“Cache key must be non-empty.”)

        if ttl <= 0:
            raise ValueError(“Cache TTL must be positive.”)

        try:
            payload = json.dumps(
                value,
                ensure_ascii=False,
                allow_nan=False,
            )
        except (TypeError, ValueError) as exc:
            raise CacheError(
                “Cache value cannot be serialized.”
            ) from exc

        now = time.time()

        try:
            with self._connection() as db:
                db.execute(
                    “””
                    INSERT INTO cache (
                        cache_key,
                        payload,
                        created_at,
                        expires_at
                    )
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(cache_key)
                    DO UPDATE SET
                        payload = excluded.payload,
                        created_at = excluded.created_at,
                        expires_at = excluded.expires_at
                    “””,
                    (
                        key,
                        payload,
                        now,
                        now + ttl,
                    ),
                )

        except sqlite3.Error as exc:
            raise CacheError(
                “Unable to save cache entry.”
            ) from exc

    def get_cache(self, key: str) -> Any:
        try:
            with self._connection() as db:
                row = db.execute(
                    “””
                    SELECT payload, expires_at
                    FROM cache
                    WHERE cache_key = ?
                    “””,
                    (key,),
                ).fetchone()

                if row is None:
                    return None

                if row[“expires_at”] <= time.time():
                    db.execute(
                        “””
                        DELETE FROM cache
                        WHERE cache_key = ?
                        “””,
                        (key,),
                    )
                    return None

                return json.loads(row[“payload”])

        except (sqlite3.Error, json.JSONDecodeError) as exc:
            raise CacheError(
                “Unable to read cache entry.”
            ) from exc

    def clear_expired_cache(self) -> int:
        with self._connection() as db:
            cursor = db.execute(
                “””
                DELETE FROM cache
                WHERE expires_at <= ?
                “””,
                (time.time(),),
            )

            return cursor.rowcount

    # -————————————————————————
    # OFFLINE QUEUE
    # -————————————————————————

    def enqueue(
        self,
        method: str,
        endpoint: str,
        payload: Any = None,
    ) -> dict[str, Any]:

        method = method.upper()

        if method not in {
            “POST”,
            “PUT”,
            “PATCH”,
            “DELETE”,
        }:
            raise ValueError(
                “Unsupported offline queue method.”
            )

        endpoint = validate_endpoint(endpoint)

        try:
            serialized = (
                json.dumps(
                    payload,
                    ensure_ascii=False,
                    allow_nan=False,
                )
                if payload is not None
                else None
            )
        except (TypeError, ValueError) as exc:
            raise ValueError(
                “Queue payload cannot be serialized.”
            ) from exc

        idempotency_key = str(uuid.uuid4())
        now = time.time()

        with self._connection() as db:
            cursor = db.execute(
                “””
                INSERT INTO offline_queue (
                    idempotency_key,
                    method,
                    endpoint,
                    payload,
                    status,
                    attempts,
                    created_at,
                    updated_at,
                    next_attempt_at
                )
                VALUES (?, ?, ?, ?, ‘pending’, 0, ?, ?, ?)
                “””,
                (
                    idempotency_key,
                    method,
                    endpoint,
                    serialized,
                    now,
                    now,
                    now,
                ),
            )

            return {
                “id”: cursor.lastrowid,
                “idempotency_key”: idempotency_key,
            }

    def get_pending(
        self,
        limit: int = QUEUE_BATCH_SIZE,
    ) -> list[dict[str, Any]]:

        if (
            not isinstance(limit, int)
            or isinstance(limit, bool)
            or limit <= 0
        ):
            raise ValueError(
                “Queue limit must be a positive integer.”
            )

        with self._connection() as db:
            rows = db.execute(
                “””
                SELECT *
                FROM offline_queue
                WHERE status = ‘pending’
                  AND attempts < ?
                  AND next_attempt_at <= ?
                ORDER BY id ASC
                LIMIT ?
                “””,
                (
                    QUEUE_MAX_ATTEMPTS,
                    time.time(),
                    limit,
                ),
            ).fetchall()

            return [dict(row) for row in rows]

    def claim_pending(
        self,
        limit: int = QUEUE_BATCH_SIZE,
    ) -> list[dict[str, Any]]:
        “””
        Atomically claim pending requests.

        SQL is static. Every variable value is bound using placeholders.
        A unique claim token prevents workers from accidentally selecting
        another worker’s claimed rows.
        “””

        if (
            not isinstance(limit, int)
            or isinstance(limit, bool)
            or limit <= 0
        ):
            raise ValueError(
                “Queue limit must be a positive integer.”
            )

        now = time.time()
        stale_before = now - QUEUE_CLAIM_TIMEOUT
        claim_token = str(uuid.uuid4())

        with self._connection() as db:
            db.execute(“BEGIN IMMEDIATE”)

            # Recover abandoned processing entries.
            db.execute(
                “””
                UPDATE offline_queue
                SET status = ‘pending’,
                    claimed_at = NULL,
                    claim_token = NULL,
                    updated_at = ?
                WHERE status = ‘processing’
                  AND claimed_at <= ?
                  AND attempts < ?
                “””,
                (
                    now,
                    stale_before,
                    QUEUE_MAX_ATTEMPTS,
                ),
            )

            # Mark exhausted requests as permanently failed.
            db.execute(
                “””
                UPDATE offline_queue
                SET status = ‘failed’,
                    last_error = ‘Maximum attempts exceeded’,
                    updated_at = ?,
                    claimed_at = NULL,
                    claim_token = NULL
                WHERE status IN (‘pending’, ‘processing’)
                  AND attempts >= ?
                “””,
                (
                    now,
                    QUEUE_MAX_ATTEMPTS,
                ),
            )

            # Claim a bounded batch using a static subquery.
            db.execute(
                “””
                UPDATE offline_queue
                SET status = ‘processing’,
                    attempts = attempts + 1,
                    claimed_at = ?,
                    claim_token = ?,
                    updated_at = ?
                WHERE id IN (
                    SELECT id
                    FROM offline_queue
                    WHERE status = ‘pending’
                      AND attempts < ?
                      AND next_attempt_at <= ?
                    ORDER BY id ASC
                    LIMIT ?
                )
                AND status = ‘pending’
                “””,
                (
                    now,
                    claim_token,
                    now,
                    QUEUE_MAX_ATTEMPTS,
                    now,
                    limit,
                ),
            )

            rows = db.execute(
                “””
                SELECT *
                FROM offline_queue
                WHERE status = ‘processing’
                  AND claim_token = ?
                ORDER BY id ASC
                “””,
                (claim_token,),
            ).fetchall()

            return [dict(row) for row in rows]

    def update_queue_status(
        self,
        item_id: int,
        status: str,
        error: str | None = None,
        retry_delay: int = 0,
    ) -> None:

        allowed = {
            “pending”,
            “processing”,
            “completed”,
            “failed”,
        }

        if status not in allowed:
            raise ValueError(“Invalid queue status.”)

        if retry_delay < 0:
            raise ValueError(
                “Retry delay cannot be negative.”
            )

        now = time.time()

        safe_error = (
            error[:500]
            if error
            else None
        )

        next_attempt_at = (
            now + retry_delay
            if status == “pending”
            else 0
        )

        with self._connection() as db:
            db.execute(
                “””
                UPDATE offline_queue
                SET status = ?,
                    last_error = ?,
                    updated_at = ?,
                    claimed_at = NULL,
                    claim_token = NULL,
                    next_attempt_at = ?
                WHERE id = ?
                “””,
                (
                    status,
                    safe_error,
                    now,
                    next_attempt_at,
                    item_id,
                ),
            )

    def queue_statistics(self) -> dict[str, int]:
        with self._connection() as db:
            rows = db.execute(
                “””
                SELECT status, COUNT(*) AS total
                FROM offline_queue
                GROUP BY status
                “””
            ).fetchall()

            return {
                row[“status”]: row[“total”]
                for row in rows
            }

    # -————————————————————————
    # METADATA
    # -————————————————————————

    def set_metadata(
        self,
        key: str,
        value: Any,
    ) -> None:

        payload = json.dumps(
            value,
            ensure_ascii=False,
            allow_nan=False,
        )

        with self._connection() as db:
            db.execute(
                “””
                INSERT INTO metadata (
                    key,
                    value,
                    updated_at
                )
                VALUES (?, ?, ?)
                ON CONFLICT(key)
                DO UPDATE SET
                    value = excluded.value,
                    updated_at = excluded.updated_at
                “””,
                (
                    key,
                    payload,
                    time.time(),
                ),
            )

    def get_metadata(self, key: str) -> Any:
        with self._connection() as db:
            row = db.execute(
                “””
                SELECT value
                FROM metadata
                WHERE key = ?
                “””,
                (key,),
            ).fetchone()

            return (
                json.loads(row[“value”])
                if row
                else None
            )


# =============================================================================
# CONNECTIVITY MONITOR
# =============================================================================

class ConnectivityMonitor:
    def __init__(
        self,
        client: httpx.AsyncClient,
    ) -> None:

        self.client = client
        self.status = ConnectionStatus.UNKNOWN
        self.last_checked: float | None = None

    async def check(self) -> bool:
        self.last_checked = time.time()

        try:
            response = await self.client.get(
                “health”,
                timeout=CONNECTIVITY_TIMEOUT,
            )

            self.status = (
                ConnectionStatus.CONNECTED
                if response.is_success
                else ConnectionStatus.DISCONNECTED
            )

            return response.is_success

        except (httpx.HTTPError, OSError):
            self.status = ConnectionStatus.DISCONNECTED
            return False


# =============================================================================
# ONLINE API ENGINE
# =============================================================================

class OnlineEngine:
    ALLOWED_METHODS = {
        “GET”,
        “POST”,
        “PUT”,
        “PATCH”,
        “DELETE”,
    }

    def __init__(self) -> None:
        headers = {
            “Accept”: “application/json”,
            “Content-Type”: “application/json”,
        }

        if API_KEY:
            headers[“Authorization”] = f”Bearer {API_KEY}”

        self.client = httpx.AsyncClient(
            base_url=API_BASE_URL,
            headers=headers,
            timeout=httpx.Timeout(REQUEST_TIMEOUT),
            follow_redirects=False,
            trust_env=False,
        )

    @staticmethod
    def validate_endpoint(endpoint: str) -> str:
        try:
            return validate_endpoint(endpoint)
        except ValueError as exc:
            raise EndpointError(str(exc)) from exc

    async def request(
        self,
        method: str,
        endpoint: str,
        payload: Any = None,
        idempotency_key: str | None = None,
    ) -> Any:

        method = method.upper()

        if method not in self.ALLOWED_METHODS:
            raise ValueError(“Unsupported HTTP method.”)

        endpoint = self.validate_endpoint(endpoint)

        headers: dict[str, str] = {}

        if idempotency_key:
            if (
                not isinstance(idempotency_key, str)
                or len(idempotency_key) > 256
                or any(
                    ord(char) < 33 or ord(char) > 126
                    for char in idempotency_key
                )
            ):
                raise ValueError(“Invalid idempotency key.”)

            headers[“Idempotency-Key”] = idempotency_key

        response = await self.client.request(
            method,
            endpoint,
            json=payload,
            headers=headers,
        )

        response.raise_for_status()

        if response.status_code == 204 or not response.content:
            return None

        content_type = response.headers.get(
            “content-type”,
            “”,
        )

        if “json” not in content_type.lower():
            return response.text

        try:
            return response.json()
        except ValueError as exc:
            raise ValueError(
                “API returned invalid JSON.”
            ) from exc

    async def close(self) -> None:
        await self.client.aclose()


# =============================================================================
# OFFLINE / ONLINE / HYBRID CONTROLLER
# =============================================================================

class MedOrbitsOperatingEngine:
    def __init__(
        self,
        mode: OperatingMode = OperatingMode.HYBRID,
        database_path: str | Path = DATABASE_PATH,
    ) -> None:

        self.mode = OperatingMode(mode)

        self.database = OfflineDatabase(
            database_path
        )

        self.online = OnlineEngine()

        self.monitor = ConnectivityMonitor(
            self.online.client
        )

        self.is_online = False

        self._sync_lock = asyncio.Lock()

        self._background_task: asyncio.Task | None = None

        self._closed = False

    # -————————————————————————
    # DATABASE HELPERS
    # -————————————————————————

    async def _db(
        self,
        function,
        *args,
    ) -> Any:

        return await asyncio.to_thread(
            function,
            *args,
        )

    # -————————————————————————
    # INITIALIZATION
    # -————————————————————————

    async def initialize(self) -> dict[str, Any]:
        self._ensure_open()

        await self._db(
            self.database.clear_expired_cache
        )

        if self.mode != OperatingMode.OFFLINE:
            self.is_online = await self.monitor.check()
        else:
            self.is_online = False
            self.monitor.status = ConnectionStatus.DISCONNECTED

        logger.info(
            “Engine initialized | mode=%s | online=%s”,
            self.mode.value,
            self.is_online,
        )

        return self.status()

    # -————————————————————————
    # MODE MANAGEMENT
    # -————————————————————————

    async def set_mode(
        self,
        mode: OperatingMode,
    ) -> dict[str, Any]:

        self._ensure_open()

        new_mode = OperatingMode(mode)

        if new_mode == OperatingMode.ONLINE:
            connected = await self.monitor.check()

            if not connected:
                raise OfflineError(
                    “Online mode requires API connectivity.”
                )

            self.is_online = True

        elif new_mode == OperatingMode.OFFLINE:
            self.is_online = False
            self.monitor.status = ConnectionStatus.DISCONNECTED

        else:
            self.is_online = await self.monitor.check()

        self.mode = new_mode

        return self.status()

    def status(self) -> dict[str, Any]:
        self._ensure_open()

        return {
            “version”: VERSION,
            “mode”: self.mode.value,
            “connection”: self.monitor.status.value,
            “online”: self.is_online,
            “database”: str(self.database.database_path),
            “queue”: self.database.queue_statistics(),
        }

    def _ensure_open(self) -> None:
        if self._closed:
            raise RuntimeError(
                “Operating engine is closed.”
            )

    # -————————————————————————
    # REQUEST PROCESSOR
    # -————————————————————————

    async def execute(
        self,
        method: str,
        endpoint: str,
        payload: Any = None,
        cache_key: str | None = None,
        cache_ttl: int = CACHE_TTL,
        queue_if_offline: bool = False,
        idempotency_key: str | None = None,
    ) -> dict[str, Any]:

        self._ensure_open()

        method = method.upper()

        if method not in OnlineEngine.ALLOWED_METHODS:
            raise ValueError(“Unsupported HTTP method.”)

        endpoint = self.online.validate_endpoint(endpoint)

        if cache_ttl <= 0:
            raise ValueError(“Cache TTL must be positive.”)

        if method != “GET” and cache_key:
            raise ValueError(
                “Cache keys are only supported for GET.”
            )

        if method == “GET” and idempotency_key:
            raise ValueError(
                “Idempotency keys are not needed for GET.”
            )

        if self.mode == OperatingMode.OFFLINE:
            return await self._offline_request(
                method,
                endpoint,
                payload,
                cache_key,
                queue_if_offline,
            )

        if self.mode == OperatingMode.HYBRID:
            self.is_online = await self.monitor.check()

            if not self.is_online:
                return await self._offline_request(
                    method,
                    endpoint,
                    payload,
                    cache_key,
                    queue_if_offline,
                )

        # GET is safe to retry. Other methods are retried only when the
        # caller supplies a key that the API server enforces.
        retry_allowed = (
            method == “GET”
            or bool(idempotency_key)
        )

        attempts = (
            MAX_RETRIES + 1
            if retry_allowed
            else 1
        )

        last_error: Exception | None = None

        for attempt in range(attempts):
            try:
                result = await self.online.request(
                    method,
                    endpoint,
                    payload,
                    idempotency_key=idempotency_key,
                )

                self.is_online = True
                self.monitor.status = ConnectionStatus.CONNECTED

                if method == “GET” and cache_key:
                    await self._db(
                        self.database.set_cache,
                        cache_key,
                        result,
                        cache_ttl,
                    )

                return {
                    “success”: True,
                    “source”: “online”,
                    “data”: result,
                }

            except httpx.HTTPStatusError as exc:
                status_code = exc.response.status_code
                last_error = exc

                transient = (
                    status_code in {408, 425, 429}
                    or status_code >= 500
                )

                if not transient:
                    raise

                if attempt == attempts - 1:
                    break

            except (
                httpx.TimeoutException,
                httpx.NetworkError,
            ) as exc:
                last_error = exc

                if attempt == attempts - 1:
                    break

            except httpx.RequestError as exc:
                last_error = exc
                break

            if attempt < attempts - 1:
                delay = min(
                    (2 ** attempt) + random.random(),
                    10,
                )
                await asyncio.sleep(delay)

        self.is_online = False
        self.monitor.status = ConnectionStatus.DISCONNECTED

        if self.mode == OperatingMode.ONLINE:
            raise OfflineError(
                “Online API request failed.”
            ) from last_error

        return await self._offline_request(
            method,
            endpoint,
            payload,
            cache_key,
            queue_if_offline,
        )

    # -————————————————————————
    # OFFLINE REQUEST PROCESSOR
    # -————————————————————————

    async def _offline_request(
        self,
        method: str,
        endpoint: str,
        payload: Any,
        cache_key: str | None,
        queue_if_offline: bool,
    ) -> dict[str, Any]:

        if method == “GET” and cache_key:
            cached = await self._db(
                self.database.get_cache,
                cache_key,
            )

            if cached is not None:
                return {
                    “success”: True,
                    “source”: “offline_cache”,
                    “data”: cached,
                }

        if (
            queue_if_offline
            and method in {
                “POST”,
                “PUT”,
                “PATCH”,
                “DELETE”,
            }
        ):
            queued = await self._db(
                self.database.enqueue,
                method,
                endpoint,
                payload,
            )

            return {
                “success”: True,
                “source”: “offline_queue”,
                “queued”: True,
                “queue_id”: queued[“id”],
                “idempotency_key”: queued[“idempotency_key”],
                “message”: (
                    “Request saved for synchronization.”
                ),
            }

        return {
            “success”: False,
            “source”: “offline”,
            “error”: “Data unavailable offline.”,
            “data”: None,
        }

    # -————————————————————————
    # SYNCHRONIZATION
    # -————————————————————————

    @staticmethod
    def _queue_retry_delay(attempts: int) -> int:
        “””
        Exponential backoff with a bounded delay and jitter.
        “””
        exponent = min(max(attempts - 1, 0), 10)

        base = QUEUE_RETRY_BASE * (2 ** exponent)

        return min(
            int(base + random.uniform(0, QUEUE_RETRY_BASE)),
            3600,
        )

    async def synchronize(self) -> dict[str, Any]:
        self._ensure_open()

        if self.mode == OperatingMode.OFFLINE:
            return {
                “success”: False,
                “message”: (
                    “Synchronization disabled in offline mode.”
                ),
            }

        async with self._sync_lock:
            if not await self.monitor.check():
                self.is_online = False

                return {
                    “success”: False,
                    “message”: “Internet connection unavailable.”,
                }

            self.is_online = True

            pending = await self._db(
                self.database.claim_pending,
                QUEUE_BATCH_SIZE,
            )

            synchronized = 0
            failed = 0
            retrying = 0

            for item in pending:
                if self._closed:
                    break

                try:
                    payload = (
                        json.loads(item[“payload”])
                        if item[“payload”] is not None
                        else None
                    )

                    await self.online.request(
                        item[“method”],
                        item[“endpoint”],
                        payload,
                        idempotency_key=item[“idempotency_key”],
                    )

                    await self._db(
                        self.database.update_queue_status,
                        item[“id”],
                        “completed”,
                        None,
                    )

                    synchronized += 1

                except asyncio.CancelledError:
                    await self._db(
                        self.database.update_queue_status,
                        item[“id”],
                        “pending”,
                        “Synchronization cancelled.”,
                        0,
                    )
                    raise

                except httpx.HTTPStatusError as exc:
                    code = exc.response.status_code

                    permanent = (
                        400 <= code < 500
                        and code not in {408, 425, 429}
                    )

                    exhausted = (
                        item[“attempts”] >= QUEUE_MAX_ATTEMPTS
                    )

                    if permanent or exhausted:
                        status = “failed”
                        retry_delay = 0
                    else:
                        status = “pending”
                        retry_delay = self._queue_retry_delay(
                            item[“attempts”]
                        )

                    await self._db(
                        self.database.update_queue_status,
                        item[“id”],
                        status,
                        f”HTTP {code}”,
                        retry_delay,
                    )

                    if status == “failed”:
                        failed += 1
                    else:
                        retrying += 1

                    if code in {401, 403}:
                        logger.error(
                            “Queue synchronization authentication failure.”
                        )

                    if code in {408, 425, 429} or code >= 500:
                        if code >= 500 or code in {408, 425}:
                            self.is_online = False
                            self.monitor.status = (
                                ConnectionStatus.DISCONNECTED
                            )
                            break

                except (
                    httpx.TimeoutException,
                    httpx.NetworkError,
                    httpx.RequestError,
                ) as exc:
                    exhausted = (
                        item[“attempts”] >= QUEUE_MAX_ATTEMPTS
                    )

                    status = (
                        “failed”
                        if exhausted
                        else “pending”
                    )

                    retry_delay = (
                        0
                        if exhausted
                        else self._queue_retry_delay(
                            item[“attempts”]
                        )
                    )

                    await self._db(
                        self.database.update_queue_status,
                        item[“id”],
                        status,
                        type(exc).__name__,
                        retry_delay,
                    )

                    if exhausted:
                        failed += 1
                    else:
                        retrying += 1

                    self.is_online = False
                    self.monitor.status = (
                        ConnectionStatus.DISCONNECTED
                    )

                    break

                except (ValueError, TypeError, json.JSONDecodeError) as exc:
                    await self._db(
                        self.database.update_queue_status,
                        item[“id”],
                        “failed”,
                        type(exc).__name__,
                    )

                    failed += 1

                except Exception as exc:
                    logger.exception(
                        “Queue item processing failed | id=%s”,
                        item[“id”],
                    )

                    await self._db(
                        self.database.update_queue_status,
                        item[“id”],
                        “failed”,
                        type(exc).__name__,
                    )

                    failed += 1

            summary = {
                “timestamp”: time.time(),
                “synchronized”: synchronized,
                “failed”: failed,
                “retrying”: retrying,
                “total”: len(pending),
            }

            await self._db(
                self.database.set_metadata,
                “last_sync”,
                summary,
            )

            return {
                “success”: (
                    failed == 0
                    and retrying == 0
                    and self.is_online
                ),
                **summary,
            }

    # -————————————————————————
    # BACKGROUND SYNCHRONIZATION
    # -————————————————————————

    async def background_sync(self) -> None:
        while not self._closed:
            if self.mode != OperatingMode.OFFLINE:
                try:
                    await self.synchronize()

                except asyncio.CancelledError:
                    raise

                except Exception:
                    logger.exception(
                        “Background synchronization failed.”
                    )

            await asyncio.sleep(SYNC_INTERVAL)

    def start_background_sync(self) -> asyncio.Task:
        self._ensure_open()

        if (
            self._background_task is None
            or self._background_task.done()
        ):
            self._background_task = asyncio.create_task(
                self.background_sync(),
                name=“medorbits-background-sync”,
            )

        return self._background_task

    async def stop_background_sync(self) -> None:
        task = self._background_task

        if task is None:
            return

        self._background_task = None

        task.cancel()

        try:
            await task
        except asyncio.CancelledError:
            pass

    # -————————————————————————
    # CLEAN SHUTDOWN
    # -————————————————————————

    async def close(self) -> None:
        if self._closed:
            return

        self._closed = True

        await self.stop_background_sync()
        await self.online.close()

        logger.info(
            “MedOrbits operating engine closed.”
        )

    async def __aenter__(self):
        self._ensure_open()
        await self.initialize()
        return self

    async def __aexit__(
        self,
        exc_type,
        exc_value,
        traceback,
    ) -> None:
        await self.close()


# =============================================================================
# PUBLIC API
# =============================================================================

async def create_engine(
    mode: str = DEFAULT_MODE,
    database_path: str | Path = DATABASE_PATH,
    background_sync: bool = False,
) -> MedOrbitsOperatingEngine:

    engine = MedOrbitsOperatingEngine(
        mode=OperatingMode(mode.lower()),
        database_path=database_path,
    )

    try:
        await engine.initialize()

        if background_sync:
            engine.start_background_sync()

        return engine

    except Exception:
        await engine.close()
        raise


# =============================================================================
# COMMAND LINE
# =============================================================================

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Run the MedOrbits offline/online/hybrid engine.”
        )
    )

    parser.add_argument(
        “—mode”,
        choices=[
            “online”,
            “offline”,
            “hybrid”,
        ],
        default=DEFAULT_MODE,
        help=“Operating mode.”,
    )

    parser.add_argument(
        “—database”,
        default=str(DATABASE_PATH),
        help=“SQLite database path.”,
    )

    parser.add_argument(
        “—no-background-sync”,
        action=“store_true”,
        help=“Disable background synchronization.”,
    )

    parser.add_argument(
        “—status-only”,
        action=“store_true”,
        help=“Print engine status without making an API request.”,
    )

    return parser.parse_args()


# =============================================================================
# STANDALONE EXECUTION
# =============================================================================

async def run_standalone(
    args: argparse.Namespace,
) -> int:

    engine = await create_engine(
        mode=args.mode,
        database_path=args.database,
        background_sync=not args.no_background_sync,
    )

    try:
        print(“\nMEDORBITS OPERATING ENGINE”)
        print(“=“ * 48)

        print(
            json.dumps(
                engine.status(),
                indent=4,
                ensure_ascii=False,
            )
        )

        if args.status_only:
            return 0

        if engine.mode == OperatingMode.OFFLINE:
            print(
                “\nOffline mode active. “
                “No online API request was attempted.”
            )
            return 0

        result = await engine.execute(
            method=“GET”,
            endpoint=“courses”,
            cache_key=“medorbits_courses”,
            cache_ttl=CACHE_TTL,
        )

        print(“\nCOURSES”)
        print(“-“ * 48)

        print(
            json.dumps(
                result,
                indent=4,
                ensure_ascii=False,
            )
        )

        sync_result = await engine.synchronize()

        print(“\nSYNCHRONIZATION”)
        print(“-“ * 48)

        print(
            json.dumps(
                sync_result,
                indent=4,
                ensure_ascii=False,
            )
        )

        return 0

    finally:
        await engine.close()


def main() -> int:
    args = parse_args()

    try:
        return asyncio.run(
            run_standalone(args)
        )

    except KeyboardInterrupt:
        logger.info(
            “Application interrupted by user.”
        )
        return 130

    except Exception:
        logger.exception(
            “MedOrbits operating engine failed.”
        )
        return 1


if __name__ == “__main__”:
    raise SystemExit(main())
