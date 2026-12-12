“””
MEDORBITS — LOCAL AGENT API ENGINE
File: /local-agent/API_agent.py
Version: 2.0.0

Purpose:
    Central asynchronous API communication layer.

Runtime:
    Python >= 3.12
    httpx >= 0.27.0

Security:
    - HTTPS required outside localhost.
    - Bearer-token authentication.
    - Strict endpoint validation.
    - Redirects disabled.
    - Environment proxy inheritance disabled.
    - Bounded retries and response sizes.
    - Safe error messages.
    - No automatic retries for unsafe operations.
“””

from __future__ import annotations

import asyncio
import logging
import math
import os
import random
import re
import time

from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any
from urllib.parse import unquote, urlsplit

import httpx


# ============================================================
# CONSTANTS
# ============================================================

API_VERSION = “2.0.0”
USER_AGENT = f”MedOrbits-Local-Agent/{API_VERSION}”

DEFAULT_API_URL = “https://medorbits.in/api/“

MAX_RETRIES = 10
MAX_TIMEOUT = 120.0
MAX_RETRY_DELAY = 30.0

MAX_RESPONSE_BYTES = 10 * 1024 * 1024
MAX_REQUEST_BODY_BYTES = 10 * 1024 * 1024

MAX_CONNECTIONS = 20
MAX_KEEPALIVE_CONNECTIONS = 10

ALLOWED_METHODS = {
    “GET”,
    “POST”,
    “PUT”,
    “PATCH”,
    “DELETE”,
}

RETRYABLE_STATUS_CODES = {
    408,
    425,
    429,
    500,
    502,
    503,
    504,
}

SAFE_RETRY_METHODS = {
    “GET”,
    “HEAD”,
    “OPTIONS”,
    “DELETE”,
}

LOCAL_HOSTS = {
    “localhost”,
    “127.0.0.1”,
    “::1”,
}

ENDPOINT_SEGMENT_PATTERN = re.compile(
    r”^[A-Za-z0-9._~-]+$”
)

IDEMPOTENCY_KEY_PATTERN = re.compile(
    r”^[A-Za-z0-9._:-]{1,255}$”
)


# ============================================================
# ENVIRONMENT HELPERS
# ============================================================

def _env_bool(
    name: str,
    default: bool = True,
) -> bool:
    value = os.getenv(name)

    if value is None:
        return default

    normalized = value.strip().lower()

    if normalized in {“true”, “1”, “yes”, “on”}:
        return True

    if normalized in {“false”, “0”, “no”, “off”}:
        return False

    raise ValueError(
        f”Invalid boolean environment variable: {name}”
    )


def _env_float(
    name: str,
    default: float,
    *,
    minimum: float,
    maximum: float,
) -> float:
    raw = os.getenv(name)

    try:
        value = default if raw is None else float(raw)
    except (TypeError, ValueError) as exc:
        raise ValueError(
            f”Invalid numeric environment variable: {name}”
        ) from exc

    if not math.isfinite(value):
        raise ValueError(
            f”{name} must be a finite number.”
        )

    if not minimum <= value <= maximum:
        raise ValueError(
            f”{name} must be between {minimum} and {maximum}.”
        )

    return value


def _env_int(
    name: str,
    default: int,
    *,
    minimum: int,
    maximum: int,
) -> int:
    raw = os.getenv(name)

    try:
        value = default if raw is None else int(raw)
    except (TypeError, ValueError) as exc:
        raise ValueError(
            f”Invalid integer environment variable: {name}”
        ) from exc

    if not minimum <= value <= maximum:
        raise ValueError(
            f”{name} must be between {minimum} and {maximum}.”
        )

    return value


# ============================================================
# URL VALIDATION
# ============================================================

def _validate_base_url(value: str) -> str:
    if not isinstance(value, str):
        raise ValueError(“API base URL must be a string.”)

    value = value.strip()

    if not value:
        raise ValueError(
            “MEDORBITS_API_URL cannot be empty.”
        )

    if any(ord(char) < 32 for char in value):
        raise ValueError(“API URL contains control characters.”)

    if “\\” in value:
        raise ValueError(“API URL contains an invalid character.”)

    try:
        parsed = urlsplit(value)
        hostname = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise ValueError(“Invalid API base URL.”) from exc

    if parsed.scheme.lower() not in {“https”, “http”}:
        raise ValueError(
            “API URL must use HTTP or HTTPS.”
        )

    if not hostname:
        raise ValueError(
            “API URL must contain a valid hostname.”
        )

    if parsed.username or parsed.password:
        raise ValueError(
            “Credentials must not be embedded in the API URL.”
        )

    if parsed.query or parsed.fragment:
        raise ValueError(
            “API base URL cannot contain a query or fragment.”
        )

    if port is not None and not 1 <= port <= 65535:
        raise ValueError(“Invalid API URL port.”)

    hostname = hostname.lower()

    if parsed.scheme.lower() == “http” and hostname not in LOCAL_HOSTS:
        raise ValueError(
            “HTTP is only permitted for localhost API URLs.”
        )

    if “%” in parsed.netloc:
        raise ValueError(
            “Encoded characters are not permitted in API authority.”
        )

    if any(char.isspace() for char in parsed.netloc):
        raise ValueError(
            “API hostname cannot contain whitespace.”
        )

    path = parsed.path or “/“

    decoded_path = unquote(path)

    if “\\” in decoded_path:
        raise ValueError(“Invalid API base path.”)

    if any(
        segment in {“.”, “..”}
        for segment in decoded_path.split(“/“)
    ):
        raise ValueError(
            “API base URL contains an unsafe path segment.”
        )

    return value.rstrip(“/“) + “/“


# ============================================================
# CONFIGURATION
# ============================================================

@dataclass(frozen=True)
class APIConfig:
    base_url: str
    api_key: str | None = None
    timeout: float = 20.0
    max_retries: int = 3
    retry_delay: float = 1.0
    verify_ssl: bool = True
    max_response_bytes: int = MAX_RESPONSE_BYTES
    max_request_bytes: int = MAX_REQUEST_BODY_BYTES

    @classmethod
    def from_environment(cls) -> “APIConfig”:
        api_key = os.getenv(“MEDORBITS_API_KEY”)

        if api_key is not None:
            api_key = api_key.strip() or None

        return cls(
            base_url=_validate_base_url(
                os.getenv(
                    “MEDORBITS_API_URL”,
                    DEFAULT_API_URL,
                )
            ),
            api_key=api_key,
            timeout=_env_float(
                “API_TIMEOUT”,
                20.0,
                minimum=0.1,
                maximum=MAX_TIMEOUT,
            ),
            max_retries=_env_int(
                “API_MAX_RETRIES”,
                3,
                minimum=0,
                maximum=MAX_RETRIES,
            ),
            retry_delay=_env_float(
                “API_RETRY_DELAY”,
                1.0,
                minimum=0.0,
                maximum=MAX_RETRY_DELAY,
            ),
            verify_ssl=_env_bool(
                “API_VERIFY_SSL”,
                True,
            ),
            max_response_bytes=_env_int(
                “API_MAX_RESPONSE_BYTES”,
                MAX_RESPONSE_BYTES,
                minimum=1024,
                maximum=100 * 1024 * 1024,
            ),
            max_request_bytes=_env_int(
                “API_MAX_REQUEST_BYTES”,
                MAX_REQUEST_BODY_BYTES,
                minimum=1024,
                maximum=100 * 1024 * 1024,
            ),
        )

    def validate(self) -> None:
        _validate_base_url(self.base_url)

        if not math.isfinite(self.timeout):
            raise ValueError(“API timeout must be finite.”)

        if not 0 < self.timeout <= MAX_TIMEOUT:
            raise ValueError(
                f”API timeout must be between 0 and {MAX_TIMEOUT}.”
            )

        if not 0 <= self.max_retries <= MAX_RETRIES:
            raise ValueError(
                f”API_MAX_RETRIES must be between 0 and {MAX_RETRIES}.”
            )

        if (
            not math.isfinite(self.retry_delay)
            or not 0 <= self.retry_delay <= MAX_RETRY_DELAY
        ):
            raise ValueError(“Invalid API retry delay.”)

        if self.api_key is not None:
            if not self.api_key.strip():
                raise ValueError(“API key cannot be empty.”)

            if any(ord(char) < 33 or ord(char) > 126 for char in self.api_key):
                raise ValueError(“API key contains invalid characters.”)

        if not 1024 <= self.max_response_bytes <= 100 * 1024 * 1024:
            raise ValueError(“Invalid maximum response size.”)

        if not 1024 <= self.max_request_bytes <= 100 * 1024 * 1024:
            raise ValueError(“Invalid maximum request size.”)


# ============================================================
# LOGGING
# ============================================================

logger = logging.getLogger(
    “medorbits.local_agent.api”
)

if not logger.handlers:
    handler = logging.StreamHandler()

    handler.setFormatter(
        logging.Formatter(
            “%(asctime)s | %(levelname)s | %(name)s | %(message)s”
        )
    )

    logger.addHandler(handler)

logger.setLevel(
    getattr(
        logging,
        os.getenv(“LOG_LEVEL”, “INFO”).upper(),
        logging.INFO,
    )
)

logger.propagate = False


# ============================================================
# API EXCEPTIONS
# ============================================================

class APIError(Exception):
    “””Base exception for API communication.”””


class APIConnectionError(APIError):
    “””Network, timeout, or connection failure.”””


class APIAuthenticationError(APIError):
    “””API authentication failure.”””


class APIRateLimitError(APIError):
    “””API rate limit exceeded.”””


class APIResponseError(APIError):
    “””Invalid or unsuccessful API response.”””


class APIResponseTooLargeError(APIResponseError):
    “””API response exceeded the configured size limit.”””


# ============================================================
# API CLIENT
# ============================================================

class MedOrbitsAPI:
    RETRYABLE_STATUS_CODES = RETRYABLE_STATUS_CODES
    ALLOWED_METHODS = ALLOWED_METHODS

    def __init__(
        self,
        config: APIConfig | None = None,
    ) -> None:
        self.config = config or APIConfig.from_environment()
        self.config.validate()

        self.client: httpx.AsyncClient | None = None

        self._connect_lock = asyncio.Lock()
        self._request_lock = asyncio.Lock()

    async def __aenter__(self) -> “MedOrbitsAPI”:
        await self.connect()
        return self

    async def __aexit__(
        self,
        exc_type: Any,
        exc: Any,
        traceback: Any,
    ) -> None:
        await self.close()

    # ———————————————————
    # CONNECTION MANAGEMENT
    # ———————————————————

    async def connect(self) -> None:
        async with self._connect_lock:
            if (
                self.client is not None
                and not self.client.is_closed
            ):
                return

            headers = {
                “Accept”: “application/json”,
                “User-Agent”: USER_AGENT,
            }

            if self.config.api_key:
                headers[“Authorization”] = (
                    f”Bearer {self.config.api_key}”
                )

            self.client = httpx.AsyncClient(
                headers=headers,
                timeout=httpx.Timeout(
                    self.config.timeout
                ),
                verify=self.config.verify_ssl,
                follow_redirects=False,
                trust_env=False,
                limits=httpx.Limits(
                    max_connections=MAX_CONNECTIONS,
                    max_keepalive_connections=MAX_KEEPALIVE_CONNECTIONS,
                ),
            )

            logger.info(
                “MedOrbits API client connected.”
            )

    async def close(self) -> None:
        async with self._connect_lock:
            if self.client is not None:
                client = self.client
                self.client = None

                await client.aclose()

            logger.info(
                “MedOrbits API client closed.”
            )

    async def _get_client(self) -> httpx.AsyncClient:
        async with self._connect_lock:
            if (
                self.client is None
                or self.client.is_closed
            ):
                headers = {
                    “Accept”: “application/json”,
                    “User-Agent”: USER_AGENT,
                }

                if self.config.api_key:
                    headers[“Authorization”] = (
                        f”Bearer {self.config.api_key}”
                    )

                self.client = httpx.AsyncClient(
                    headers=headers,
                    timeout=httpx.Timeout(
                        self.config.timeout
                    ),
                    verify=self.config.verify_ssl,
                    follow_redirects=False,
                    trust_env=False,
                    limits=httpx.Limits(
                        max_connections=MAX_CONNECTIONS,
                        max_keepalive_connections=MAX_KEEPALIVE_CONNECTIONS,
                    ),
                )

            return self.client

    # ———————————————————
    # ENDPOINT VALIDATION
    # ———————————————————

    def _build_url(self, endpoint: str) -> str:
        if not isinstance(endpoint, str):
            raise ValueError(
                “API endpoint must be a string.”
            )

        endpoint = endpoint.strip()

        if not endpoint:
            raise ValueError(
                “API endpoint cannot be empty.”
            )

        if “\\” in endpoint:
            raise ValueError(“Invalid API endpoint.”)

        if any(ord(char) < 32 for char in endpoint):
            raise ValueError(
                “API endpoint contains control characters.”
            )

        try:
            parsed = urlsplit(endpoint)
        except ValueError as exc:
            raise ValueError(
                “Invalid API endpoint.”
            ) from exc

        if parsed.scheme or parsed.netloc:
            raise ValueError(
                “Absolute endpoint URLs are not allowed.”
            )

        if parsed.query or parsed.fragment:
            raise ValueError(
                “Pass query parameters using the params argument.”
            )

        if endpoint.startswith(“//“):
            raise ValueError(
                “Protocol-relative endpoints are not allowed.”
            )

        path = parsed.path

        if path.startswith(“/“):
            path = path.lstrip(“/“)

        if not path:
            raise ValueError(
                “API endpoint path cannot be empty.”
            )

        decoded_path = unquote(path)

        if “\\” in decoded_path:
            raise ValueError(“Invalid API endpoint path.”)

        if any(
            ord(char) < 32
            for char in decoded_path
        ):
            raise ValueError(
                “Invalid API endpoint characters.”
            )

        segments = decoded_path.split(“/“)

        for segment in segments:
            if segment in {“”, “.”, “..”}:
                raise ValueError(
                    “Invalid API endpoint path segment.”
                )

            if not ENDPOINT_SEGMENT_PATTERN.fullmatch(segment):
                raise ValueError(
                    “API endpoint contains unsupported characters.”
                )

        return self.config.base_url + path

    # ———————————————————
    # REQUEST VALIDATION
    # ———————————————————

    @staticmethod
    def _validate_headers(
        headers: dict[str, str] | None,
    ) -> dict[str, str]:
        if headers is None:
            return {}

        if not isinstance(headers, dict):
            raise ValueError(
                “Request headers must be a dictionary.”
            )

        normalized: dict[str, str] = {}

        for key, value in headers.items():
            if not isinstance(key, str) or not isinstance(value, str):
                raise ValueError(
                    “Header names and values must be strings.”
                )

            if not key or any(
                ord(char) < 33 or ord(char) > 126
                for char in key
            ):
                raise ValueError(
                    “Invalid HTTP header name.”
                )

            if “\r” in value or “\n” in value:
                raise ValueError(
                    “Invalid HTTP header value.”
                )

            if key.lower() in {
                “host”,
                “authorization”,
                “proxy-authorization”,
            }:
                raise ValueError(
                    f”Overriding the {key} header is not permitted.”
                )

            normalized[key] = value

        return normalized

    def _retry_delay(
        self,
        attempt: int,
        response: httpx.Response | None = None,
    ) -> float:
        delay = min(
            self.config.retry_delay * (2 ** attempt),
            MAX_RETRY_DELAY,
        )

        if response is not None:
            retry_after = response.headers.get(
                “Retry-After”
            )

            if retry_after:
                try:
                    delay = min(
                        max(float(retry_after), 0.0),
                        MAX_RETRY_DELAY,
                    )
                except ValueError:
                    try:
                        retry_date = parsedate_to_datetime(
                            retry_after
                        )

                        if retry_date.tzinfo is None:
                            retry_date = retry_date.replace(
                                tzinfo=timezone.utc
                            )

                        seconds = (
                            retry_date
                            - datetime.now(timezone.utc)
                        ).total_seconds()

                        delay = min(
                            max(seconds, 0.0),
                            MAX_RETRY_DELAY,
                        )
                    except (
                        TypeError,
                        ValueError,
                        OverflowError,
                    ):
                        pass

        jitter = random.uniform(
            0.0,
            min(delay * 0.1, 0.5),
        )

        return min(
            delay + jitter,
            MAX_RETRY_DELAY,
        )

    # ———————————————————
    # RESPONSE HANDLING
    # ———————————————————

    async def _read_response(
        self,
        response: httpx.Response,
    ) -> bytes:
        content_length = response.headers.get(
            “content-length”
        )

        if content_length:
            try:
                if int(content_length) > self.config.max_response_bytes:
                    raise APIResponseTooLargeError(
                        “API response exceeded the configured size limit.”
                    )
            except ValueError:
                raise APIResponseError(
                    “API returned an invalid Content-Length header.”
                )

        body = bytearray()

        async for chunk in response.aiter_bytes():
            body.extend(chunk)

            if len(body) > self.config.max_response_bytes:
                raise APIResponseTooLargeError(
                    “API response exceeded the configured size limit.”
                )

        return bytes(body)

    @staticmethod
    def _decode_json(
        body: bytes,
        content_type: str,
    ) -> Any:
        media_type = (
            content_type.split(“;”, 1)[0]
            .strip()
            .lower()
        )

        if (
            media_type != “application/json”
            and not media_type.endswith(“+json”)
        ):
            raise APIResponseError(
                “API response was not declared as JSON.”
            )

        try:
            import json

            return json.loads(body)
        except (ValueError, UnicodeDecodeError) as exc:
            raise APIResponseError(
                “API returned invalid JSON.”
            ) from exc

    # ———————————————————
    # REQUEST ENGINE
    # ———————————————————

    async def request(
        self,
        method: str,
        endpoint: str,
        *,
        params: dict[str, Any] | None = None,
        json: Any = None,
        data: Any = None,
        headers: dict[str, str] | None = None,
        require_json: bool = True,
    ) -> Any:

        if not isinstance(method, str):
            raise ValueError(
                “HTTP method must be a string.”
            )

        method = method.upper().strip()

        if method not in self.ALLOWED_METHODS:
            raise ValueError(
                “Unsupported HTTP method.”
            )

        if json is not None and data is not None:
            raise ValueError(
                “Use either json or data, not both.”
            )

        if params is not None and not isinstance(params, dict):
            raise ValueError(
                “Query parameters must be a dictionary.”
            )

        url = self._build_url(endpoint)

        request_headers = self._validate_headers(headers)

        idempotency_key = next(
            (
                value
                for key, value in request_headers.items()
                if key.lower() == “idempotency-key”
            ),
            None,
        )

        if idempotency_key is not None:
            if not IDEMPOTENCY_KEY_PATTERN.fullmatch(
                idempotency_key
            ):
                raise ValueError(
                    “Invalid Idempotency-Key header.”
                )

        retry_allowed = (
            method in SAFE_RETRY_METHODS
            or idempotency_key is not None
        )

        max_attempts = (
            self.config.max_retries + 1
            if retry_allowed
            else 1
        )

        if json is not None:
            import json as json_module

            try:
                encoded = json_module.dumps(
                    json,
                    ensure_ascii=False,
                    allow_nan=False,
                    separators=(“,”, “:”),
                ).encode(“utf-8”)
            except (TypeError, ValueError) as exc:
                raise ValueError(
                    “Request JSON is not serializable.”
                ) from exc

            if len(encoded) > self.config.max_request_bytes:
                raise ValueError(
                    “Request body exceeds the configured size limit.”
                )

        if data is not None and isinstance(data, (bytes, bytearray)):
            if len(data) > self.config.max_request_bytes:
                raise ValueError(
                    “Request body exceeds the configured size limit.”
                )

        for attempt in range(max_attempts):
            started = time.monotonic()

            try:
                client = await self._get_client()

                async with client.stream(
                    method,
                    url,
                    params=params,
                    json=json,
                    data=data,
                    headers=request_headers,
                ) as response:

                    elapsed = time.monotonic() - started

                    logger.info(
                        “API %s completed with HTTP %s in %.3fs”,
                        method,
                        response.status_code,
                        elapsed,
                    )

                    if response.status_code in self.RETRYABLE_STATUS_CODES:
                        if attempt < max_attempts - 1:
                            delay = self._retry_delay(
                                attempt,
                                response,
                            )

                            logger.warning(
                                “Retryable API response HTTP %s; “
                                “retrying in %.2fs.”,
                                response.status_code,
                                delay,
                            )

                            await asyncio.sleep(delay)
                            continue

                    if response.status_code in {401, 403}:
                        raise APIAuthenticationError(
                            “API authentication failed.”
                        )

                    if response.status_code == 429:
                        raise APIRateLimitError(
                            “API rate limit exceeded.”
                        )

                    if not response.is_success:
                        raise APIResponseError(
                            f”API returned HTTP {response.status_code}.”
                        )

                    if response.status_code == 204:
                        return None

                    body = await self._read_response(response)

                    if not body:
                        return None

                    if require_json:
                        return self._decode_json(
                            body,
                            response.headers.get(
                                “content-type”,
                                “”,
                            ),
                        )

                    return body.decode(
                        response.encoding or “utf-8”,
                        errors=“replace”,
                    )

            except (
                APIAuthenticationError,
                APIRateLimitError,
                APIResponseError,
            ):
                raise

            except httpx.TimeoutException as exc:
                if attempt >= max_attempts - 1:
                    logger.error(
                        “API request timed out.”
                    )

                    raise APIConnectionError(
                        “MedOrbits API request timed out.”
                    ) from exc

                delay = self._retry_delay(attempt)

                logger.warning(
                    “API timeout; retrying in %.2fs.”,
                    delay,
                )

                await asyncio.sleep(delay)

            except httpx.NetworkError as exc:
                if attempt >= max_attempts - 1:
                    logger.error(
                        “API network connection failed.”
                    )

                    raise APIConnectionError(
                        “Unable to connect to MedOrbits API.”
                    ) from exc

                delay = self._retry_delay(attempt)

                logger.warning(
                    “API network error; retrying in %.2fs.”,
                    delay,
                )

                await asyncio.sleep(delay)

            except httpx.HTTPError as exc:
                logger.error(
                    “HTTP client error: %s”,
                    type(exc).__name__,
                )

                raise APIConnectionError(
                    “MedOrbits API communication failed.”
                ) from exc

        raise APIConnectionError(
            “API request exhausted retry attempts.”
        )

    # ———————————————————
    # HTTP METHODS
    # ———————————————————

    async def get(
        self,
        endpoint: str,
        **kwargs: Any,
    ) -> Any:
        return await self.request(
            “GET”,
            endpoint,
            **kwargs,
        )

    async def post(
        self,
        endpoint: str,
        payload: Any = None,
        **kwargs: Any,
    ) -> Any:
        return await self.request(
            “POST”,
            endpoint,
            json=payload,
            **kwargs,
        )

    async def put(
        self,
        endpoint: str,
        payload: Any = None,
        **kwargs: Any,
    ) -> Any:
        return await self.request(
            “PUT”,
            endpoint,
            json=payload,
            **kwargs,
        )

    async def patch(
        self,
        endpoint: str,
        payload: Any = None,
        **kwargs: Any,
    ) -> Any:
        return await self.request(
            “PATCH”,
            endpoint,
            json=payload,
            **kwargs,
        )

    async def delete(
        self,
        endpoint: str,
        **kwargs: Any,
    ) -> Any:
        return await self.request(
            “DELETE”,
            endpoint,
            **kwargs,
        )

    # ———————————————————
    # HEALTH CHECK
    # ———————————————————

    async def health_check(self) -> dict[str, Any]:
        try:
            result = await self.get(
                “health”,
                require_json=True,
            )

            return {
                “service”: “MedOrbits API”,
                “status”: “healthy”,
                “response”: result,
            }

        except APIError as exc:
            return {
                “service”: “MedOrbits API”,
                “status”: “unavailable”,
                “error”: str(exc),
            }

    # ———————————————————
    # EDUCATION SERVICES
    # ———————————————————

    async def get_courses(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            “courses”,
            params=params,
        )

    async def get_colleges(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            “colleges”,
            params=params,
        )

    async def get_universities(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            “universities”,
            params=params,
        )

    async def get_scholarships(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            “scholarships”,
            params=params,
        )

    async def get_admission_process(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            “admission-process”,
            params=params,
        )

    async def get_entrance_exams(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            “entrance-exams”,
            params=params,
        )

    async def get_fees(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            “fees”,
            params=params,
        )

    # ———————————————————
    # JOB AND CAREER SERVICES
    # ———————————————————

    async def get_jobs(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            “jobs”,
            params=params,
        )

    async def get_career_options(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            “career-options”,
            params=params,
        )

    async def get_recruitment_services(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            “services/recruitment”,
            params=params,
        )

    # ———————————————————
    # SEARCH SERVICES
    # ———————————————————

    async def search(
        self,
        query: str,
        category: str | None = None,
    ) -> Any:
        if not isinstance(query, str) or not query.strip():
            raise ValueError(
                “Search query cannot be empty.”
            )

        params: dict[str, Any] = {
            “q”: query.strip(),
        }

        if category is not None:
            if not isinstance(category, str) or not category.strip():
                raise ValueError(
                    “Search category cannot be empty.”
                )

            params[“category”] = category.strip()

        return await self.get(
            “search”,
            params=params,
        )

    # ———————————————————
    # AI SERVICES
    # ———————————————————

    async def ask_ai(
        self,
        message: str,
        conversation_id: str | None = None,
    ) -> Any:
        if not isinstance(message, str) or not message.strip():
            raise ValueError(
                “AI message cannot be empty.”
            )

        payload: dict[str, Any] = {
            “message”: message.strip(),
        }

        if conversation_id is not None:
            if (
                not isinstance(conversation_id, str)
                or not conversation_id.strip()
                or len(conversation_id) > 256
            ):
                raise ValueError(
                    “Invalid conversation_id.”
                )

            payload[“conversation_id”] = (
                conversation_id.strip()
            )

        return await self.post(
            “agent/chat”,
            payload,
        )


# ============================================================
# CONVENIENCE ENTRY POINTS
# ============================================================

async def get_api_health() -> dict[str, Any]:
    async with MedOrbitsAPI() as api:
        return await api.health_check()


async def main() -> None:
    result = await get_api_health()

    print(result)


# ============================================================
# CLI ENTRY POINT
# ============================================================

if __name__ == “__main__”:
    try:
        asyncio.run(main())

    except KeyboardInterrupt:
        print(
            “\nMedOrbits API check interrupted.”
        )
