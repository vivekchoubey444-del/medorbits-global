
"""
MEDORBITS — LOCAL AGENT API ENGINE
File: /local-agent/API_agent.py

Purpose:
    Central asynchronous API communication layer.

Features:
    - Async HTTP requests
    - Centralized environment configuration
    - Bearer-token authentication
    - Request timeouts and bounded retries
    - Secure URL and endpoint validation
    - JSON response validation
    - Health checks
    - Education and admission APIs
    - Job and career APIs
    - AI provider integration through MedOrbits API
    - Structured logging
    - Safe error handling

Requirements:
    Python >= 3.10
    httpx >= 0.27.0
"""

from __future__ import annotations

import asyncio
import logging
import os
import random
import time
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlsplit

import httpx


# ============================================================
# CONFIGURATION
# ============================================================

def _env_bool(name: str, default: bool = True) -> bool:
    value = os.getenv(name)

    if value is None:
        return default

    normalized = value.strip().lower()

    if normalized in {"true", "1", "yes", "on"}:
        return True

    if normalized in {"false", "0", "no", "off"}:
        return False

    raise ValueError(f"Invalid boolean environment variable: {name}")


def _validate_base_url(value: str) -> str:
    value = value.strip()

    if not value:
        raise ValueError("MEDORBITS_API_URL cannot be empty.")

    parsed = urlsplit(value)

    if parsed.scheme not in {"https", "http"}:
        raise ValueError("API URL must use HTTP or HTTPS.")

    if not parsed.hostname:
        raise ValueError("API URL must contain a valid hostname.")

    if parsed.username or parsed.password:
        raise ValueError("Credentials must not be embedded in the API URL.")

    if parsed.query or parsed.fragment:
        raise ValueError("API base URL cannot contain a query or fragment.")

    if parsed.scheme == "http" and parsed.hostname not in {
        "localhost",
        "127.0.0.1",
        "::1",
    }:
        raise ValueError("HTTP is only permitted for localhost API URLs.")

    return value.rstrip("/") + "/"


@dataclass(frozen=True)
class APIConfig:
    base_url: str
    api_key: str | None = None
    timeout: float = 20.0
    max_retries: int = 3
    retry_delay: float = 1.0
    verify_ssl: bool = True

    @classmethod
    def from_environment(cls) -> "APIConfig":
        return cls(
            base_url=_validate_base_url(
                os.getenv(
                    "MEDORBITS_API_URL",
                    "https://medorbits.in/api/",
                )
            ),
            api_key=os.getenv("MEDORBITS_API_KEY") or None,
            timeout=float(os.getenv("API_TIMEOUT", "20")),
            max_retries=int(os.getenv("API_MAX_RETRIES", "3")),
            retry_delay=float(os.getenv("API_RETRY_DELAY", "1")),
            verify_ssl=_env_bool("API_VERIFY_SSL", True),
        )

    def validate(self) -> None:
        _validate_base_url(self.base_url)

        if self.timeout <= 0:
            raise ValueError("API timeout must be positive.")

        if self.max_retries < 0 or self.max_retries > 10:
            raise ValueError("API_MAX_RETRIES must be between 0 and 10.")

        if self.retry_delay < 0:
            raise ValueError("API_RETRY_DELAY cannot be negative.")

        if self.api_key is not None and not self.api_key.strip():
            raise ValueError("API key cannot be empty.")


# ============================================================
# LOGGING
# ============================================================

logger = logging.getLogger("medorbits.local_agent.api")

if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(
        logging.Formatter(
            "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
        )
    )
    logger.addHandler(handler)

logger.setLevel(
    getattr(
        logging,
        os.getenv("LOG_LEVEL", "INFO").upper(),
        logging.INFO,
    )
)

logger.propagate = False


# ============================================================
# API EXCEPTIONS
# ============================================================

class APIError(Exception):
    """Base API exception."""


class APIConnectionError(APIError):
    """Network or connection failure."""


class APIAuthenticationError(APIError):
    """API authentication failure."""


class APIRateLimitError(APIError):
    """API rate limit exceeded."""


class APIResponseError(APIError):
    """Invalid or unsuccessful API response."""


# ============================================================
# API CLIENT
# ============================================================

class MedOrbitsAPI:
    RETRYABLE_STATUS_CODES = {
        408,
        425,
        429,
        500,
        502,
        503,
        504,
    }

    ALLOWED_METHODS = {
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
    }

    def __init__(self, config: APIConfig | None = None):
        self.config = config or APIConfig.from_environment()
        self.config.validate()

        self.client: httpx.AsyncClient | None = None
        self._connect_lock = asyncio.Lock()

    async def __aenter__(self) -> "MedOrbitsAPI":
        await self.connect()
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        await self.close()

    # ———————————————————
    # CONNECTION MANAGEMENT
    # ———————————————————

    async def connect(self) -> None:
        async with self._connect_lock:
            if self.client is not None and not self.client.is_closed:
                return

            headers = {
                "Accept": "application/json",
                "Content-Type": "application/json",
                "User-Agent": "MedOrbits-Local-Agent/1.2",
            }

            if self.config.api_key:
                headers["Authorization"] = (
                    f"Bearer {self.config.api_key}"
                )

            self.client = httpx.AsyncClient(
                headers=headers,
                timeout=httpx.Timeout(self.config.timeout),
                verify=self.config.verify_ssl,
                follow_redirects=False,
                trust_env=False,
                limits=httpx.Limits(
                    max_connections=20,
                    max_keepalive_connections=10,
                ),
            )

            logger.info("MedOrbits API client connected.")

    async def close(self) -> None:
        async with self._connect_lock:
            if self.client is not None:
                await self.client.aclose()
                self.client = None

            logger.info("MedOrbits API client closed.")

    # ———————————————————
    # URL VALIDATION
    # ———————————————————

    def _build_url(self, endpoint: str) -> str:
        if not isinstance(endpoint, str) or not endpoint.strip():
            raise ValueError("API endpoint cannot be empty.")

        endpoint = endpoint.strip()

        if "\\" in endpoint:
            raise ValueError("Invalid API endpoint.")

        parsed = urlsplit(endpoint)

        if parsed.scheme or parsed.netloc:
            raise ValueError("Absolute endpoint URLs are not allowed.")

        if parsed.query or parsed.fragment:
            raise ValueError(
                "Pass query parameters using the params argument."
            )

        path = parsed.path.lstrip("/")

        if not path:
            raise ValueError("API endpoint path cannot be empty.")

        segments = path.split("/")

        if any(segment in {".", ".."} for segment in segments):
            raise ValueError("Invalid API endpoint path.")

        if any(
            ord(character) < 32
            for character in path
        ):
            raise ValueError("Invalid API endpoint characters.")

        return self.config.base_url + path

    # ———————————————————
    # RETRY DELAY
    # ———————————————————

    def _retry_delay(
        self,
        attempt: int,
        response: httpx.Response | None = None,
    ) -> float:
        delay = min(
            self.config.retry_delay * (2 ** attempt),
            15.0,
        )

        if response is not None:
            retry_after = response.headers.get("Retry-After")

            if retry_after:
                try:
                    delay = min(max(float(retry_after), 0), 30)
                except ValueError:
                    pass

        # Small jitter reduces synchronized retry bursts.
        return delay + random.uniform(0, min(delay * 0.1, 0.5))

    # ———————————————————
    # REQUEST ENGINE
    # ———————————————————

    async def request(
        self,
        method: str,
        endpoint: str,
        *,
        params: dict[str, Any] | None = None,
        json: dict[str, Any] | list[Any] | None = None,
        data: Any = None,
        headers: dict[str, str] | None = None,
        require_json: bool = True,
    ) -> Any:

        method = method.upper()

        if method not in self.ALLOWED_METHODS:
            raise ValueError("Unsupported HTTP method.")

        if json is not None and data is not None:
            raise ValueError(
                "Use either json or data, not both."
            )

        url = self._build_url(endpoint)

        if self.client is None or self.client.is_closed:
            await self.connect()

        # A retry on a non-idempotent POST/PUT/PATCH/DELETE may
        # duplicate an operation if the server processed the
        # request but the response was lost. Retry only safe
        # methods unless the caller supplies an idempotency key.
        request_headers = dict(headers or {})

        has_idempotency_key = any(
            key.lower() == "idempotency-key"
            for key in request_headers
        )

        retry_allowed = (
            method in {"GET", "HEAD", "OPTIONS", "DELETE"}
            or has_idempotency_key
        )

        max_attempts = (
            self.config.max_retries + 1
            if retry_allowed
            else 1
        )

        for attempt in range(max_attempts):
            started = time.monotonic()

            try:
                response = await self.client.request(
                    method,
                    url,
                    params=params,
                    json=json,
                    data=data,
                    headers=request_headers,
                )

                elapsed = time.monotonic() - started

                logger.info(
                    "API %s completed with HTTP %s in %.3fs",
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
                            "Retryable API response HTTP %s; "
                            "retrying in %.2fs.",
                            response.status_code,
                            delay,
                        )

                        await asyncio.sleep(delay)
                        continue

                if response.status_code in {401, 403}:
                    raise APIAuthenticationError(
                        "API authentication failed."
                    )

                if response.status_code == 429:
                    raise APIRateLimitError(
                        "API rate limit exceeded."
                    )

                if not response.is_success:
                    raise APIResponseError(
                        f"API returned HTTP {response.status_code}."
                    )

                if response.status_code == 204:
                    return None

                if not response.content:
                    return None

                if require_json:
                    content_type = response.headers.get(
                        "content-type",
                        "",
                    ).lower()

                    if "application/json" not in content_type:
                        raise APIResponseError(
                            "API response was not declared as JSON."
                        )

                    try:
                        result = response.json()
                    except ValueError as exc:
                        raise APIResponseError(
                            "API returned invalid JSON."
                        ) from exc

                    if not isinstance(
                        result,
                        (dict, list, str, int, float, bool, type(None)),
                    ):
                        raise APIResponseError(
                            "API returned an unsupported JSON value."
                        )

                    return result

                return response.text

            except (
                APIAuthenticationError,
                APIRateLimitError,
                APIResponseError,
            ):
                raise

            except httpx.TimeoutException as exc:
                if attempt >= max_attempts - 1:
                    logger.error(
                        "API request timed out after all attempts."
                    )
                    raise APIConnectionError(
                        "MedOrbits API request timed out."
                    ) from exc

                delay = self._retry_delay(attempt)

                logger.warning(
                    "API timeout; retrying in %.2fs.",
                    delay,
                )

                await asyncio.sleep(delay)

            except httpx.NetworkError as exc:
                if attempt >= max_attempts - 1:
                    logger.error(
                        "API network connection failed."
                    )
                    raise APIConnectionError(
                        "Unable to connect to MedOrbits API."
                    ) from exc

                delay = self._retry_delay(attempt)

                logger.warning(
                    "API network error; retrying in %.2fs.",
                    delay,
                )

                await asyncio.sleep(delay)

            except httpx.HTTPError as exc:
                logger.error(
                    "Unexpected HTTP client error: %s",
                    type(exc).__name__,
                )

                raise APIConnectionError(
                    "MedOrbits API communication failed."
                ) from exc

        raise APIConnectionError(
            "API request exhausted retry attempts."
        )

    # ========================================================
    # HTTP METHODS
    # ========================================================

    async def get(self, endpoint: str, **kwargs: Any) -> Any:
        return await self.request("GET", endpoint, **kwargs)

    async def post(
        self,
        endpoint: str,
        payload: Any = None,
        **kwargs: Any,
    ) -> Any:
        return await self.request(
            "POST",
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
            "PUT",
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
            "PATCH",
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
            "DELETE",
            endpoint,
            **kwargs,
        )

    # ========================================================
    # HEALTH CHECK
    # ========================================================

    async def health_check(self) -> dict[str, Any]:
        try:
            result = await self.get(
                "health",
                require_json=True,
            )

            return {
                "service": "MedOrbits API",
                "status": "healthy",
                "response": result,
            }

        except APIError as exc:
            return {
                "service": "MedOrbits API",
                "status": "unavailable",
                "error": str(exc),
            }

    # ========================================================
    # EDUCATION SERVICES
    # ========================================================

    async def get_courses(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get("courses", params=params)

    async def get_colleges(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get("colleges", params=params)

    async def get_universities(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get("universities", params=params)

    async def get_scholarships(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get("scholarships", params=params)

    async def get_admission_process(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get("admission-process", params=params)

    async def get_entrance_exams(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get("entrance-exams", params=params)

    async def get_fees(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get("fees", params=params)

    # ========================================================
    # JOB AND CAREER SERVICES
    # ========================================================

    async def get_jobs(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get("jobs", params=params)

    async def get_career_options(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get("career-options", params=params)

    async def get_recruitment_services(
        self,
        params: dict[str, Any] | None = None,
    ) -> Any:
        return await self.get(
            "services/recruitment",
            params=params,
        )

    # ========================================================
    # SEARCH SERVICES
    # ========================================================

    async def search(
        self,
        query: str,
        category: str | None = None,
    ) -> Any:
        if not isinstance(query, str) or not query.strip():
            raise ValueError("Search query cannot be empty.")

        params: dict[str, Any] = {
            "q": query.strip(),
        }

        if category is not None:
            if not isinstance(category, str) or not category.strip():
                raise ValueError("Search category cannot be empty.")

            params["category"] = category.strip()

        return await self.get(
            "search",
            params=params,
        )

    # ========================================================
    # AI SERVICES
    # ========================================================

    async def ask_ai(
        self,
        message: str,
        conversation_id: str | None = None,
    ) -> Any:
        if not isinstance(message, str) or not message.strip():
            raise ValueError("Message cannot be empty.")

        payload: dict[str, Any] = {
            "message": message.strip(),
        }

        if conversation_id is not None:
            if not isinstance(conversation_id, str):
                raise ValueError("conversation_id must be a string.")

            payload["conversation_id"] = conversation_id

        return await self.post(
            "agent/chat",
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


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nMedOrbits API check interrupted.")
