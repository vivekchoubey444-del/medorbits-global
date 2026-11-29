
#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS - OFFLINE / ONLINE / HYBRID ENGINE
File: local-agent/work_offline_online_both.py
Version: 2.0.0

Python: >= 3.10

Features:
    - Online, offline and hybrid operating modes
    - Automatic connectivity detection
    - Persistent SQLite cache
    - Offline request queue
    - Automatic background synchronization
    - Retry and timeout handling
    - Local data access
    - Online API integration
    - Graceful fallback
    - Async HTTP execution
    - Thread-safe SQLite operations
    - Structured logging
    - Request idempotency identifiers
    - Queue recovery after application restart
    - Safe API endpoint validation
    - Configurable environment settings

Dependencies:
    httpx >= 0.27

===============================================================================
“””

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import random
import sqlite3
import time
import uuid

from enum import Enum
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import httpx


# =============================================================================
# CONFIGURATION
# =============================================================================

BASE_DIR = Path(__file__).resolve().parent

DATA_DIR = Path(
    os.getenv(“MEDORBITS_LOCAL_DATA”, str(BASE_DIR / “data”))
).expanduser()

CACHE_DIR = DATA_DIR / “cache”

DATABASE_PATH = Path(
    os.getenv(
        “MEDORBITS_DATABASE_PATH”,
        str(DATA_DIR / “offline_database.sqlite3”)
    )
).expanduser()

API_BASE_URL = os.getenv(
    “MEDORBITS_API_URL”,
    “https://medorbits.in/api/“
).strip().rstrip(“/“) + “/“

API_KEY = os.getenv(“MEDORBITS_API_KEY”, “”).strip()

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

DEFAULT_MODE = os.getenv(
    “AGENT_MODE”, “hybrid”
).strip().lower()

for value, name in [
    (CONNECTIVITY_TIMEOUT, “CONNECTIVITY_TIMEOUT”),
    (REQUEST_TIMEOUT, “REQUEST_TIMEOUT”),
]:
    if value <= 0:
        raise ValueError(f”{name} must be greater than zero.”)

for value, name in [
    (CACHE_TTL, “CACHE_TTL”),
    (MAX_RETRIES, “MAX_RETRIES”),
    (SYNC_INTERVAL, “SYNC_INTERVAL”),
    (QUEUE_BATCH_SIZE, “QUEUE_BATCH_SIZE”),
    (QUEUE_MAX_ATTEMPTS, “QUEUE_MAX_ATTEMPTS”),
    (QUEUE_CLAIM_TIMEOUT, “QUEUE_CLAIM_TIMEOUT”),
]:
    if value <= 0:
        raise ValueError(f”{name} must be greater than zero.”)

if len(API_BASE_URL) > 2048:
    raise ValueError(“API base URL is too long.”)

BASE_URL_PARTS = urlsplit(API_BASE_URL)

if (
    BASE_URL_PARTS.scheme not in {“http”, “https”}
    or not BASE_URL_PARTS.netloc
    or BASE_URL_PARTS.username
    or BASE_URL_PARTS.password
    or BASE_URL_PARTS.query
    or BASE_URL_PARTS.fragment
):
    raise ValueError(“Invalid API base URL.”)

if BASE_URL_PARTS.scheme == “http” and not (
    BASE_URL_PARTS.hostname in {“localhost”, “127.0.0.1”, “::1”}
):
    raise ValueError(“HTTPS is required for non-local API endpoints.”)

DATA_DIR.mkdir(parents=True, exist_ok=True)
CACHE_DIR.mkdir(parents=True, exist_ok=True)


# =============================================================================
# LOGGING
# =============================================================================

logger = logging.getLogger(
    “medorbits.local_agent.offline_online”
)

logger.setLevel(
    getattr(logging, os.getenv(“LOG_LEVEL”, “INFO”).upper(), logging.INFO)
)

if not logger.handlers:
    handler = logging.StreamHandler()

    handler.setFormatter(
        logging.Formatter(
            “%(asctime)s | %(levelname)s | %(name)s | %(message)s”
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
    “””Raised when synchronization cannot complete.”””


class CacheError(Exception):
    “””Raised when cache operations fail.”””


class EndpointError(ValueError):
    “””Raised when an unsafe API endpoint is supplied.”””


# =============================================================================
# SQLITE STORAGE
# =============================================================================

class OfflineDatabase:

    def __init__(
        self,
        database_path: str | Path = DATABASE_PATH
    ):

        self.database_path = Path(database_path)

        self.database_path.parent.mkdir(
            parents=True,
            exist_ok=True
        )

        self._initialize()

    def _connect(self):

        connection = sqlite3.connect(
            self.database_path,
            timeout=30
        )

        connection.row_factory = sqlite3.Row

        connection.execute(“PRAGMA foreign_keys = ON”)
        connection.execute(“PRAGMA busy_timeout = 30000”)

        return connection

    def _initialize(self):

        with self._connect() as db:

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

                    claimed_at REAL

                );

                CREATE INDEX IF NOT EXISTS
                    idx_offline_queue_status
                ON offline_queue(status, id);

                CREATE TABLE IF NOT EXISTS metadata (

                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at REAL NOT NULL

                );
                “””
            )

    # -————————————————————————
    # CACHE
    # -————————————————————————

    def set_cache(
        self,
        key: str,
        value: Any,
        ttl: int = CACHE_TTL
    ):

        if ttl <= 0:
            raise ValueError(“Cache TTL must be positive.”)

        payload = json.dumps(
            value,
            ensure_ascii=False,
            allow_nan=False
        )

        now = time.time()

        try:

            with self._connect() as db:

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
                    (key, payload, now, now + ttl)
                )

        except (sqlite3.Error, ValueError, TypeError) as exc:

            raise CacheError(“Unable to save cache entry.”) from exc

    def get_cache(self, key: str):

        with self._connect() as db:

            row = db.execute(
                “””
                SELECT payload, expires_at
                FROM cache
                WHERE cache_key = ?
                “””,
                (key,)
            ).fetchone()

        if row is None:
            return None

        if row[“expires_at”] <= time.time():

            with self._connect() as db:
                db.execute(
                    “DELETE FROM cache WHERE cache_key = ?”,
                    (key,)
                )

            return None

        try:
            return json.loads(row[“payload”])

        except json.JSONDecodeError as exc:
            raise CacheError(“Invalid cached JSON.”) from exc

    def clear_expired_cache(self):

        with self._connect() as db:

            cursor = db.execute(
                “DELETE FROM cache WHERE expires_at <= ?”,
                (time.time(),)
            )

            return cursor.rowcount

    # -————————————————————————
    # OFFLINE QUEUE
    # -————————————————————————

    def enqueue(
        self,
        method: str,
        endpoint: str,
        payload: Any = None
    ):

        method = method.upper()

        if method not in {“POST”, “PUT”, “PATCH”, “DELETE”}:
            raise ValueError(“Unsupported queue method.”)

        serialized = (
            json.dumps(
                payload,
                ensure_ascii=False,
                allow_nan=False
            )
            if payload is not None
            else None
        )

        idempotency_key = str(uuid.uuid4())
        now = time.time()

        with self._connect() as db:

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
                    updated_at

                )
                VALUES (?, ?, ?, ?, ‘pending’, 0, ?, ?)
                “””,
                (
                    idempotency_key,
                    method,
                    endpoint,
                    serialized,
                    now,
                    now
                )
            )

            return {
                “id”: cursor.lastrowid,
                “idempotency_key”: idempotency_key
            }

    def get_pending(self, limit: int = QUEUE_BATCH_SIZE):

        with self._connect() as db:

            rows = db.execute(
                “””
                SELECT *
                FROM offline_queue

                WHERE status = ‘pending’
                  AND attempts < ?

                ORDER BY id ASC
                LIMIT ?
                “””,
                (QUEUE_MAX_ATTEMPTS, limit)
            ).fetchall()

        return [dict(row) for row in rows]

    def claim_pending(self, limit: int = QUEUE_BATCH_SIZE):

        now = time.time()
        stale_before = now - QUEUE_CLAIM_TIMEOUT

        with self._connect() as db:

            db.execute(“BEGIN IMMEDIATE”)

            # Recover requests left processing after a crash.
            db.execute(
                “””
                UPDATE offline_queue

                SET status = ‘pending’,
                    claimed_at = NULL,
                    updated_at = ?

                WHERE status = ‘processing’
                  AND claimed_at <= ?
                  AND attempts < ?
                “””,
                (now, stale_before, QUEUE_MAX_ATTEMPTS)
            )

            db.execute(
                “””
                UPDATE offline_queue

                SET status = ‘failed’,
                    last_error = ‘Maximum attempts exceeded’,
                    updated_at = ?,
                    claimed_at = NULL

                WHERE status IN (‘pending’, ‘processing’)
                  AND attempts >= ?
                “””,
                (now, QUEUE_MAX_ATTEMPTS)
            )

            rows = db.execute(
                “””
                SELECT id
                FROM offline_queue

                WHERE status = ‘pending’
                  AND attempts < ?

                ORDER BY id ASC
                LIMIT ?
                “””,
                (QUEUE_MAX_ATTEMPTS, limit)
            ).fetchall()

            ids = [row[“id”] for row in rows]

            if ids:

                placeholders = “,”.join(“?” for _ in ids)

                db.execute(
                    f”””
                    UPDATE offline_queue

                    SET status = ‘processing’,
                        attempts = attempts + 1,
                        claimed_at = ?,
                        updated_at = ?

                    WHERE id IN ({placeholders})
                    “””,
                    (now, now, *ids)
                )

            if not ids:
                return []

            claimed = db.execute(
                “””
                SELECT *
                FROM offline_queue

                WHERE status = ‘processing’
                  AND claimed_at = ?
                ORDER BY id ASC
                “””,
                (now,)
            ).fetchall()

            return [dict(row) for row in claimed]

    def update_queue_status(
        self,
        item_id: int,
        status: str,
        error: str | None = None
    ):

        allowed = {
            “pending”,
            “processing”,
            “completed”,
            “failed”
        }

        if status not in allowed:
            raise ValueError(“Invalid queue status.”)

        with self._connect() as db:

            db.execute(
                “””
                UPDATE offline_queue

                SET status = ?,
                    last_error = ?,
                    updated_at = ?,
                    claimed_at = NULL

                WHERE id = ?
                “””,
                (
                    status,
                    error[:500] if error else None,
                    time.time(),
                    item_id
                )
            )

    def queue_statistics(self):

        with self._connect() as db:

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

    def set_metadata(self, key: str, value: Any):

        payload = json.dumps(
            value,
            ensure_ascii=False,
            allow_nan=False
        )

        with self._connect() as db:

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
                (key, payload, time.time())
            )

    def get_metadata(self, key: str):

        with self._connect() as db:

            row = db.execute(
                “””
                SELECT value
                FROM metadata
                WHERE key = ?
                “””,
                (key,)
            ).fetchone()

        return json.loads(row[“value”]) if row else None


# =============================================================================
# CONNECTIVITY MONITOR
# =============================================================================

class ConnectivityMonitor:

    def __init__(self, client: httpx.AsyncClient):

        self.client = client

        self.status = ConnectionStatus.UNKNOWN

        self.last_checked = None

    async def check(self) -> bool:

        self.last_checked = time.time()

        try:

            response = await self.client.get(
                “health”,
                timeout=CONNECTIVITY_TIMEOUT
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
        “DELETE”
    }

    def __init__(self):

        headers = {
            “Accept”: “application/json”,
            “Content-Type”: “application/json”
        }

        if API_KEY:
            headers[“Authorization”] = f”Bearer {API_KEY}”

        self.client = httpx.AsyncClient(
            base_url=API_BASE_URL,
            headers=headers,
            timeout=httpx.Timeout(REQUEST_TIMEOUT),
            follow_redirects=False,
            trust_env=True
        )

    @staticmethod
    def validate_endpoint(endpoint: str) -> str:

        if not isinstance(endpoint, str) or not endpoint:
            raise EndpointError(“Endpoint must be a non-empty string.”)

        if len(endpoint) > 2048:
            raise EndpointError(“Endpoint is too long.”)

        if any(ord(char) < 32 or ord(char) == 127 for char in endpoint):
            raise EndpointError(“Endpoint contains control characters.”)

        if “\\” in endpoint:
            raise EndpointError(“Backslashes are not allowed.”)

        parsed = urlsplit(endpoint)

        if parsed.scheme or parsed.netloc:
            raise EndpointError(“Absolute URLs are not allowed.”)

        if endpoint.startswith(“//“):
            raise EndpointError(“Network-path URLs are not allowed.”)

        path = parsed.path

        if any(
            segment in {“.”, “..”}
            for segment in path.split(“/“)
        ):
            raise EndpointError(“Path traversal is not allowed.”)

        return endpoint.lstrip(“/“)

    async def request(
        self,
        method: str,
        endpoint: str,
        payload: Any = None,
        idempotency_key: str | None = None
    ):

        method = method.upper()

        if method not in self.ALLOWED_METHODS:
            raise ValueError(“Unsupported HTTP method.”)

        endpoint = self.validate_endpoint(endpoint)

        headers = {}

        if idempotency_key:
            headers[“Idempotency-Key”] = idempotency_key

        response = await self.client.request(
            method,
            endpoint,
            json=payload,
            headers=headers
        )

        response.raise_for_status()

        if response.status_code == 204 or not response.content:
            return None

        content_type = response.headers.get(“content-type”, “”)

        if “json” not in content_type.lower():
            return response.text

        try:
            return response.json()

        except ValueError:
            raise ValueError(“API returned invalid JSON.”)

    async def close(self):

        await self.client.aclose()


# =============================================================================
# OFFLINE / ONLINE / HYBRID CONTROLLER
# =============================================================================

class MedOrbitsOperatingEngine:

    def __init__(
        self,
        mode: OperatingMode = OperatingMode.HYBRID,
        database_path: str | Path = DATABASE_PATH
    ):

        self.mode = OperatingMode(mode)

        self.database = OfflineDatabase(database_path)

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

    async def _db(self, function, *args):

        return await asyncio.to_thread(
            function,
            *args
        )

    # -————————————————————————
    # INITIALIZATION
    # -————————————————————————

    async def initialize(self):

        await self._db(
            self.database.clear_expired_cache
        )

        if self.mode != OperatingMode.OFFLINE:

            self.is_online = await self.monitor.check()

        else:

            self.is_online = False

        logger.info(
            “Engine initialized | Mode: %s | Online: %s”,
            self.mode.value,
            self.is_online
        )

        return self.status()

    # -————————————————————————
    # MODE MANAGEMENT
    # -————————————————————————

    async def set_mode(self, mode: OperatingMode):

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

        else:

            self.is_online = await self.monitor.check()

        self.mode = new_mode

        return self.status()

    def status(self):

        return {
            “mode”: self.mode.value,
            “connection”: self.monitor.status.value,
            “online”: self.is_online,
            “database”: str(self.database.database_path),
            “queue”: self.database.queue_statistics()
        }

    def _ensure_open(self):

        if self._closed:
            raise RuntimeError(“Operating engine is closed.”)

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
        queue_if_offline: bool = False
    ):

        self._ensure_open()

        method = method.upper()

        if method not in OnlineEngine.ALLOWED_METHODS:
            raise ValueError(“Unsupported HTTP method.”)

        endpoint = OnlineEngine.validate_endpoint(endpoint)

        if cache_ttl <= 0:
            raise ValueError(“Cache TTL must be positive.”)

        if method != “GET” and cache_key:
            raise ValueError(“Cache keys are only supported for GET.”)

        if self.mode == OperatingMode.OFFLINE:

            return await self._offline_request(
                method,
                endpoint,
                payload,
                cache_key,
                queue_if_offline
            )

        if self.mode == OperatingMode.HYBRID:

            self.is_online = await self.monitor.check()

            if not self.is_online:

                return await self._offline_request(
                    method,
                    endpoint,
                    payload,
                    cache_key,
                    queue_if_offline
                )

        for attempt in range(MAX_RETRIES + 1):

            try:

                result = await self.online.request(
                    method,
                    endpoint,
                    payload
                )

                self.is_online = True

                if method == “GET” and cache_key:

                    await self._db(
                        self.database.set_cache,
                        cache_key,
                        result,
                        cache_ttl
                    )

                return {
                    “success”: True,
                    “source”: “online”,
                    “data”: result
                }

            except httpx.HTTPStatusError as exc:

                status_code = exc.response.status_code

                # Permanent client errors must not trigger offline fallback.
                if 400 <= status_code < 500:

                    raise

                if attempt == MAX_RETRIES:

                    if self.mode == OperatingMode.ONLINE:

                        raise OfflineError(
                            f”API request failed with HTTP {status_code}.”
                        ) from exc

                    break

            except (httpx.TimeoutException, httpx.NetworkError) as exc:

                if attempt == MAX_RETRIES:

                    self.is_online = False

                    if self.mode == OperatingMode.ONLINE:

                        raise OfflineError(
                            “Online request failed.”
                        ) from exc

                    break

            await asyncio.sleep(
                min((2 ** attempt) + random.random(), 10)
            )

        return await self._offline_request(
            method,
            endpoint,
            payload,
            cache_key,
            queue_if_offline
        )

    # -————————————————————————
    # OFFLINE REQUEST PROCESSOR
    # -————————————————————————

    async def _offline_request(
        self,
        method,
        endpoint,
        payload,
        cache_key,
        queue_if_offline
    ):

        if method == “GET” and cache_key:

            cached = await self._db(
                self.database.get_cache,
                cache_key
            )

            if cached is not None:

                return {
                    “success”: True,
                    “source”: “offline_cache”,
                    “data”: cached
                }

        if queue_if_offline and method in {
            “POST”,
            “PUT”,
            “PATCH”,
            “DELETE”
        }:

            queued = await self._db(
                self.database.enqueue,
                method,
                endpoint,
                payload
            )

            return {
                “success”: True,
                “source”: “offline_queue”,
                “queued”: True,
                “queue_id”: queued[“id”],
                “idempotency_key”: queued[“idempotency_key”],
                “message”: “Request saved for synchronization.”
            }

        return {
            “success”: False,
            “source”: “offline”,
            “error”: “Data unavailable offline.”,
            “data”: None
        }

    # -————————————————————————
    # SYNCHRONIZATION
    # -————————————————————————

    async def synchronize(self):

        self._ensure_open()

        if self.mode == OperatingMode.OFFLINE:

            return {
                “success”: False,
                “message”: “Synchronization disabled in offline mode.”
            }

        async with self._sync_lock:

            if not await self.monitor.check():

                self.is_online = False

                return {
                    “success”: False,
                    “message”: “Internet connection unavailable.”
                }

            self.is_online = True

            pending = await self._db(
                self.database.claim_pending,
                QUEUE_BATCH_SIZE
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
                        idempotency_key=item[“idempotency_key”]
                    )

                    await self._db(
                        self.database.update_queue_status,
                        item[“id”],
                        “completed”,
                        None
                    )

                    synchronized += 1

                except httpx.HTTPStatusError as exc:

                    code = exc.response.status_code

                    permanent = code in {
                        400, 401, 403, 404, 409, 422
                    }

                    exhausted = (
                        item[“attempts”] >= QUEUE_MAX_ATTEMPTS
                    )

                    status = (
                        “failed”
                        if permanent or exhausted
                        else “pending”
                    )

                    await self._db(
                        self.database.update_queue_status,
                        item[“id”],
                        status,
                        f”HTTP {code}”
                    )

                    if status == “failed”:
                        failed += 1
                    else:
                        retrying += 1

                    if code in {401, 403}:
                        logger.error(
                            “Queue synchronization authentication failure.”
                        )

                except (httpx.TimeoutException, httpx.NetworkError) as exc:

                    exhausted = (
                        item[“attempts”] >= QUEUE_MAX_ATTEMPTS
                    )

                    status = “failed” if exhausted else “pending”

                    await self._db(
                        self.database.update_queue_status,
                        item[“id”],
                        status,
                        type(exc).__name__
                    )

                    if exhausted:
                        failed += 1
                    else:
                        retrying += 1

                    self.is_online = False

                    # Stop processing when the connection fails.
                    break

                except Exception as exc:

                    logger.exception(
                        “Queue item processing failed | ID: %s”,
                        item[“id”]
                    )

                    await self._db(
                        self.database.update_queue_status,
                        item[“id”],
                        “failed”,
                        type(exc).__name__
                    )

                    failed += 1

            summary = {
                “timestamp”: time.time(),
                “synchronized”: synchronized,
                “failed”: failed,
                “retrying”: retrying,
                “total”: len(pending)
            }

            await self._db(
                self.database.set_metadata,
                “last_sync”,
                summary
            )

            return {
                “success”: failed == 0 and retrying == 0,
                **summary
            }

    # -————————————————————————
    # BACKGROUND SYNCHRONIZATION
    # -————————————————————————

    async def background_sync(self):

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

    def start_background_sync(self):

        self._ensure_open()

        if (
            self._background_task is None
            or self._background_task.done()
        ):

            self._background_task = asyncio.create_task(
                self.background_sync(),
                name=“medorbits-background-sync”
            )

        return self._background_task

    async def stop_background_sync(self):

        if self._background_task is not None:

            self._background_task.cancel()

            try:
                await self._background_task

            except asyncio.CancelledError:
                pass

            self._background_task = None

    # -————————————————————————
    # CLEAN SHUTDOWN
    # -————————————————————————

    async def close(self):

        if self._closed:
            return

        self._closed = True

        await self.stop_background_sync()

        await self.online.close()

        logger.info(“MedOrbits operating engine closed.”)


# =============================================================================
# PUBLIC API
# =============================================================================

async def create_engine(
    mode: str = DEFAULT_MODE,
    database_path: str | Path = DATABASE_PATH,
    background_sync: bool = False
):

    engine = MedOrbitsOperatingEngine(
        mode=OperatingMode(mode.lower()),
        database_path=database_path
    )

    await engine.initialize()

    if background_sync:
        engine.start_background_sync()

    return engine


# =============================================================================
# STANDALONE EXECUTION
# =============================================================================

async def main():

    engine = await create_engine(
        mode=DEFAULT_MODE,
        background_sync=True
    )

    try:

        print(“\nMEDORBITS OPERATING ENGINE”)

        print(
            json.dumps(
                engine.status(),
                indent=4
            )
        )

        result = await engine.execute(
            method=“GET”,
            endpoint=“courses”,
            cache_key=“medorbits_courses”,
            cache_ttl=CACHE_TTL
        )

        print(“\nCOURSES:”)

        print(
            json.dumps(
                result,
                indent=4,
                ensure_ascii=False
            )
        )

        sync_result = await engine.synchronize()

        print(“\nSYNCHRONIZATION:”)

        print(
            json.dumps(
                sync_result,
                indent=4
            )
        )

    finally:

        await engine.close()


# =============================================================================
# ENTRY POINT
# =============================================================================

if __name__ == “__main__”:

    try:

        asyncio.run(main())

    except KeyboardInterrupt:

        logger.info(“Application interrupted by user.”)

    except Exception:

        logger.exception(“MedOrbits operating engine failed.”)

        raise
