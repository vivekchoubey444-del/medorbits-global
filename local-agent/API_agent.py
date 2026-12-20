#!/usr/bin/env python3

# =============================================================================
# MEDORBITS LOCAL AGENT - API INTEGRATION
# File: local-agent/API_agent.py
# Version: 1.0.0
#
# Purpose:
#     Provide a secure, bounded HTTP API client for the local agent.
#
# Runtime:
#     Python >= 3.12
#
# Dependencies:
#     Python standard library only.
#     No third-party dependencies required.
#
# CAPABILITIES
#     - API health checks.
#     - Task submission.
#     - Task listing and status.
#     - Task cancellation.
#     - Authentication token support.
#     - Request timeouts and response limits.
#     - Structured API errors.
#     - Retry handling for safe GET requests.
#
# SECURITY
#     - HTTPS required for non-loopback hosts.
#     - Localhost access supported.
#     - No automatic redirects.
#     - No arbitrary URL execution.
#     - No shell execution.
#     - No credential logging.
#     - Explicit API host allowlist.
# =============================================================================

from __future__ import annotations

import json
import os
import re
import ssl
import time

from dataclasses import dataclass
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import (
    HTTPRedirectHandler,
    HTTPSHandler,
    Request,
    build_opener,
)


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “1.0.0”

DEFAULT_BASE_URL = “http://127.0.0.1:8000/api/agent”

DEFAULT_TIMEOUT = 15
DEFAULT_CONNECT_TIMEOUT = 5
DEFAULT_MAX_RESPONSE_BYTES = 1_000_000
DEFAULT_MAX_REQUEST_BYTES = 1_000_000
DEFAULT_MAX_RETRIES = 2

ALLOWED_TASKS = {
    “validate”,
    “audit”,
    “check”,
    “catalog”,
}

ALLOWED_METHODS = {
    “GET”,
    “POST”,
}

TASK_ID_PATTERN = re.compile(r”^[A-Za-z0-9_-]{1,128}$”)


# =============================================================================
# ERRORS
# =============================================================================

class APIAgentError(Exception):
    “””Base API client exception.”””


class APIConfigurationError(APIAgentError):
    “””Invalid API configuration.”””


class APIConnectionError(APIAgentError):
    “””Unable to connect to the API.”””


class APIResponseError(APIAgentError):
    “””Invalid or unexpected API response.”””


class APIAuthenticationError(APIAgentError):
    “””Authentication was rejected.”””


class APIRateLimitError(APIAgentError):
    “””API rate limit was exceeded.”””


class APIServerError(APIAgentError):
    “””API server returned an error.”””


# =============================================================================
# DATA MODELS
# =============================================================================

@dataclass(frozen=True)
class APIResponse:
    status_code: int
    data: dict[str, Any] | list[Any] | None
    headers: dict[str, str]


# =============================================================================
# URL VALIDATION
# =============================================================================

def validate_base_url(value: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise APIConfigurationError(“API base URL is required.”)

    parsed = urlsplit(value.strip())

    if parsed.scheme not in {“http”, “https”}:
        raise APIConfigurationError(
            “API URL must use HTTP or HTTPS.”
        )

    if not parsed.hostname:
        raise APIConfigurationError(
            “API URL must contain a hostname.”
        )

    if parsed.username or parsed.password:
        raise APIConfigurationError(
            “Credentials must not be embedded in the API URL.”
        )

    if parsed.query or parsed.fragment:
        raise APIConfigurationError(
            “API base URL cannot contain a query or fragment.”
        )

    hostname = parsed.hostname.lower()

    loopback_hosts = {
        “localhost”,
        “127.0.0.1”,
        “::1”,
    }

    if parsed.scheme != “https” and hostname not in loopback_hosts:
        raise APIConfigurationError(
            “Non-loopback API hosts must use HTTPS.”
        )

    if parsed.port is not None and not (
        1 <= parsed.port <= 65535
    ):
        raise APIConfigurationError(“Invalid API port.”)

    return value.rstrip(“/“)


# =============================================================================
# HTTP TRANSPORT
# =============================================================================

class NoRedirectHandler(HTTPRedirectHandler):
    “””Reject redirects instead of forwarding credentials.”””

    def redirect_request(
        self,
        request: Request,
        response: Any,
        code: int,
        message: str,
        headers: Any,
        new_url: str,
    ) -> None:
        return None


class APITransport:
    def __init__(
        self,
        base_url: str,
        token: str | None = None,
        timeout: int = DEFAULT_TIMEOUT,
        max_response_bytes: int = DEFAULT_MAX_RESPONSE_BYTES,
        max_request_bytes: int = DEFAULT_MAX_REQUEST_BYTES,
        max_retries: int = DEFAULT_MAX_RETRIES,
    ):
        self.base_url = validate_base_url(base_url)

        if timeout < 1 or timeout > 120:
            raise APIConfigurationError(
                “Timeout must be between 1 and 120 seconds.”
            )

        if not 1 <= max_response_bytes <= 10_000_000:
            raise APIConfigurationError(
                “Invalid response size limit.”
            )

        if not 1 <= max_request_bytes <= 10_000_000:
            raise APIConfigurationError(
                “Invalid request size limit.”
            )

        if not 0 <= max_retries <= 5:
            raise APIConfigurationError(
                “Retry count must be between 0 and 5.”
            )

        if token is not None and (
            not isinstance(token, str)
            or not token.strip()
            or len(token) > 8192
            or any(ord(char) < 32 for char in token)
        ):
            raise APIConfigurationError(
                “Invalid authentication token.”
            )

        self.token = token
        self.timeout = timeout
        self.max_response_bytes = max_response_bytes
        self.max_request_bytes = max_request_bytes
        self.max_retries = max_retries

        context = ssl.create_default_context()

        self.opener = build_opener(
            NoRedirectHandler(),
            HTTPSHandler(context=context),
        )

    def _headers(self) -> dict[str, str]:
        headers = {
            “Accept”: “application/json”,
            “User-Agent”: f”MedOrbits-Local-Agent/{VERSION}”,
            “Cache-Control”: “no-store”,
        }

        if self.token:
            headers[“Authorization”] = f”Bearer {self.token}”

        return headers

    def _decode_response(
        self,
        status_code: int,
        headers: Any,
        body: bytes,
    ) -> APIResponse:
        if len(body) > self.max_response_bytes:
            raise APIResponseError(
                “API response exceeded configured size limit.”
            )

        content_type = headers.get(“Content-Type”, “”)

        if body and “application/json” not in content_type.lower():
            raise APIResponseError(
                “API returned an unexpected content type.”
            )

        if not body:
            data = None
        else:
            try:
                data = json.loads(body.decode(“utf-8”))
            except (
                UnicodeDecodeError,
                json.JSONDecodeError,
                RecursionError,
            ) as exc:
                raise APIResponseError(
                    “API returned invalid JSON.”
                ) from exc

            if not isinstance(data, (dict, list)):
                raise APIResponseError(
                    “API response must be a JSON object or array.”
                )

        return APIResponse(
            status_code=status_code,
            data=data,
            headers={
                “content-type”: content_type,
                “request-id”: headers.get(“X-Request-ID”, “”),
            },
        )

    def request(
        self,
        method: str,
        endpoint: str,
        payload: dict[str, Any] | None = None,
    ) -> APIResponse:
        method = method.upper()

        if method not in ALLOWED_METHODS:
            raise APIConfigurationError(
                f”HTTP method is not permitted: {method}”
            )

        if not isinstance(endpoint, str) or not endpoint.startswith(“/“):
            raise APIConfigurationError(
                “Endpoint must be an absolute API-relative path.”
            )

        if “?” in endpoint or “#” in endpoint:
            raise APIConfigurationError(
                “Query strings and fragments are not allowed here.”
            )

        if any(
            part in {“.”, “..”}
            for part in endpoint.split(“/“)
        ):
            raise APIConfigurationError(
                “Path traversal is prohibited.”
            )

        body = None

        if payload is not None:
            if method != “POST”:
                raise APIConfigurationError(
                    “Payloads are only supported for POST requests.”
                )

            if not isinstance(payload, dict):
                raise APIConfigurationError(
                    “Request payload must be a JSON object.”
                )

            body = json.dumps(
                payload,
                ensure_ascii=False,
                allow_nan=False,
            ).encode(“utf-8”)

            if len(body) > self.max_request_bytes:
                raise APIConfigurationError(
                    “Request payload exceeds size limit.”
                )

        headers = self._headers()

        if body is not None:
            headers[“Content-Type”] = “application/json”

        url = self.base_url + endpoint

        attempts = self.max_retries + 1 if method == “GET” else 1

        for attempt in range(attempts):
            request = Request(
                url,
                data=body,
                headers=headers,
                method=method,
            )

            try:
                with self.opener.open(
                    request,
                    timeout=self.timeout,
                ) as response:
                    response_body = response.read(
                        self.max_response_bytes + 1
                    )

                    return self._decode_response(
                        response.status,
                        response.headers,
                        response_body,
                    )

            except HTTPError as exc:
                code = exc.code

                if code in {301, 302, 303, 307, 308}:
                    raise APIResponseError(
                        “API redirects are not permitted.”
                    ) from exc

                if code in {401, 403}:
                    raise APIAuthenticationError(
                        “API authentication or authorization failed.”
                    ) from exc

                if code == 429:
                    raise APIRateLimitError(
                        “API rate limit exceeded.”
                    ) from exc

                if code >= 500:
                    raise APIServerError(
                        f”API server returned HTTP {code}.”
                    ) from exc

                raise APIResponseError(
                    f”API request failed with HTTP {code}.”
                ) from exc

            except (URLError, TimeoutError, OSError) as exc:
                if attempt + 1 >= attempts:
                    raise APIConnectionError(
                        “Unable to connect to the MedOrbits API.”
                    ) from exc

                time.sleep(min(2 ** attempt, 4))

        raise APIConnectionError(“API request failed.”)


# =============================================================================
# API CLIENT
# =============================================================================

class MedOrbitsAPI:
    def __init__(
        self,
        base_url: str | None = None,
        token: str | None = None,
        timeout: int = DEFAULT_TIMEOUT,
    ):
        configured_url = (
            base_url
            or os.getenv(“AGENT_API_URL”)
            or DEFAULT_BASE_URL
        )

        configured_token = (
            token
            if token is not None
            else os.getenv(“AGENT_API_TOKEN”)
        )

        self.transport = APITransport(
            base_url=configured_url,
            token=configured_token,
            timeout=timeout,
        )

    @staticmethod
    def _require_object(
        data: Any,
        operation: str,
    ) -> dict[str, Any]:
        if not isinstance(data, dict):
            raise APIResponseError(
                f”{operation} returned an unexpected response.”
            )

        return data

    def health(self) -> dict[str, Any]:
        response = self.transport.request(
            “GET”,
            “/status”,
        )

        return self._require_object(
            response.data,
            “Health check”,
        )

    def list_tasks(self) -> list[dict[str, Any]]:
        response = self.transport.request(
            “GET”,
            “/tasks”,
        )

        data = response.data

        if isinstance(data, list):
            tasks = data
        elif isinstance(data, dict):
            tasks = data.get(“tasks”)
        else:
            tasks = None

        if not isinstance(tasks, list):
            raise APIResponseError(
                “Task listing response is invalid.”
            )

        if not all(isinstance(task, dict) for task in tasks):
            raise APIResponseError(
                “Task listing contains invalid entries.”
            )

        return tasks

    def get_task(self, task_id: str) -> dict[str, Any]:
        self._validate_task_id(task_id)

        response = self.transport.request(
            “GET”,
            f”/tasks/{quote(task_id, safe=‘’)}”,
        )

        return self._require_object(
            response.data,
            “Task lookup”,
        )

    def create_task(
        self,
        task_type: str,
    ) -> dict[str, Any]:
        if task_type not in ALLOWED_TASKS:
            raise APIConfigurationError(
                f”Task type is not allowlisted: {task_type}”
            )

        response = self.transport.request(
            “POST”,
            “/tasks”,
            {
                “type”: task_type,
                “readOnly”: True,
            },
        )

        return self._require_object(
            response.data,
            “Task creation”,
        )

    def cancel_task(
        self,
        task_id: str,
    ) -> dict[str, Any]:
        self._validate_task_id(task_id)

        response = self.transport.request(
            “POST”,
            f”/tasks/{quote(task_id, safe=‘’)}/cancel”,
            {
                “readOnly”: True,
            },
        )

        return self._require_object(
            response.data,
            “Task cancellation”,
        )

    @staticmethod
    def _validate_task_id(task_id: str) -> None:
        if not isinstance(task_id, str):
            raise APIConfigurationError(
                “Task ID must be a string.”
            )

        if not TASK_ID_PATTERN.fullmatch(task_id):
            raise APIConfigurationError(
                “Invalid task ID.”
            )


# =============================================================================
# COMMAND LINE
# =============================================================================

def build_parser() -> Any:
    import argparse

    parser = argparse.ArgumentParser(
        prog=“API_agent.py”,
        description=“MedOrbits Local Agent API client”,
        allow_abbrev=False,
    )

    parser.add_argument(
        “—url”,
        default=None,
        help=“API base URL.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
        help=“Request timeout in seconds.”,
    )

    subparsers = parser.add_subparsers(
        dest=“command”,
        required=True,
    )

    subparsers.add_parser(“health”)
    subparsers.add_parser(“tasks”)

    create = subparsers.add_parser(“create”)
    create.add_argument(
        “—type”,
        required=True,
        choices=sorted(ALLOWED_TASKS),
    )

    get = subparsers.add_parser(“get”)
    get.add_argument(“—id”, required=True)

    cancel = subparsers.add_parser(“cancel”)
    cancel.add_argument(“—id”, required=True)

    return parser


def print_result(data: Any) -> None:
    print(
        json.dumps(
            data,
            ensure_ascii=False,
            indent=2,
        )
    )


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        client = MedOrbitsAPI(
            base_url=args.url,
            timeout=args.timeout,
        )

        if args.command == “health”:
            result = client.health()

        elif args.command == “tasks”:
            result = client.list_tasks()

        elif args.command == “create”:
            result = client.create_task(args.type)

        elif args.command == “get”:
            result = client.get_task(args.id)

        elif args.command == “cancel”:
            result = client.cancel_task(args.id)

        else:
            parser.error(“Unsupported command.”)
            return 2

        print_result(result)
        return 0

    except APIAgentError as exc:
        print(f”API ERROR: {exc}”)
        return 1

    except KeyboardInterrupt:
        print(“\nCancelled.”)
        return 130


if __name__ == “__main__”:
    raise SystemExit(main())
