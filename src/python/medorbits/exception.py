“””MedOrbits exception hierarchy.

File: src/python/medorbits/exception.py

Purpose:
    Provide consistent, safe exceptions for MedOrbits Python services.

Security:
    - Never include secrets, credentials, tokens, or connection strings in
      public error messages.
    - Avoid exposing internal implementation details to API clients.
    - Preserve exception chaining for internal debugging.
    - Keep exception types independent of web frameworks.
“””

from __future__ import annotations

from typing import ClassVar, Final


__all__ = [
    “MedOrbitsError”,
    “ConfigurationError”,
    “ValidationError”,
    “AuthenticationError”,
    “AuthorizationError”,
    “ResourceNotFoundError”,
    “ResourceConflictError”,
    “RateLimitError”,
    “DependencyError”,
    “DependencyTimeoutError”,
    “ServiceUnavailableError”,
    “ImportDataError”,
    “ExportDataError”,
    “StorageError”,
    “ExternalServiceError”,
    “ErrorCode”,
    “safe_error_message”,
]


# ============================================================
# ERROR CODES
# ============================================================

class ErrorCode:
    “””Stable, non-sensitive application error codes.”””

    INTERNAL: Final[str] = “INTERNAL_ERROR”
    CONFIGURATION: Final[str] = “CONFIGURATION_ERROR”
    VALIDATION: Final[str] = “VALIDATION_ERROR”
    AUTHENTICATION: Final[str] = “AUTHENTICATION_ERROR”
    AUTHORIZATION: Final[str] = “AUTHORIZATION_ERROR”
    NOT_FOUND: Final[str] = “NOT_FOUND”
    CONFLICT: Final[str] = “CONFLICT”
    RATE_LIMITED: Final[str] = “RATE_LIMITED”
    DEPENDENCY: Final[str] = “DEPENDENCY_ERROR”
    DEPENDENCY_TIMEOUT: Final[str] = “DEPENDENCY_TIMEOUT”
    SERVICE_UNAVAILABLE: Final[str] = “SERVICE_UNAVAILABLE”
    IMPORT_FAILED: Final[str] = “IMPORT_FAILED”
    EXPORT_FAILED: Final[str] = “EXPORT_FAILED”
    STORAGE: Final[str] = “STORAGE_ERROR”
    EXTERNAL_SERVICE: Final[str] = “EXTERNAL_SERVICE_ERROR”


# ============================================================
# PUBLIC ERROR MESSAGE SANITIZATION
# ============================================================

def safe_error_message(
    message: str,
    *,
    fallback: str = “The request could not be completed.”,
    max_length: int = 300,
) -> str:
    “””Normalize a public-facing error message.

    This function removes control characters and bounds message length.

    It does not automatically detect or redact every possible secret.
    Callers must use fixed, reviewed public messages rather than raw
    exception text.
    “””

    if not isinstance(message, str):
        raise TypeError(“message must be a string.”)

    if not isinstance(fallback, str) or not fallback.strip():
        raise ValueError(“fallback must be a non-empty string.”)

    if (
        isinstance(max_length, bool)
        or not isinstance(max_length, int)
        or not 1 <= max_length <= 2000
    ):
        raise ValueError(“max_length must be between 1 and 2000.”)

    def normalize(value: str) -> str:
        cleaned = “”.join(
            character
            for character in value
            if character == “\t” or ord(character) >= 32
        )

        cleaned = cleaned.replace(“\x7f”, “”)
        return “ “.join(cleaned.split()).strip()

    cleaned = normalize(message)

    if not cleaned:
        cleaned = normalize(fallback)

    if len(cleaned) > max_length:
        cleaned = cleaned[:max_length].rstrip()

    return cleaned or “The request could not be completed.”


# ============================================================
# BASE EXCEPTION
# ============================================================

class MedOrbitsError(Exception):
    “””Base exception for expected MedOrbits application failures.”””

    # These are ClassVar rather than Final because subclasses override them.
    default_code: ClassVar[str] = ErrorCode.INTERNAL
    default_public_message: ClassVar[str] = (
        “An unexpected application error occurred.”
    )

    def __init__(
        self,
        message: str | None = None,
        *,
        code: str | None = None,
        public_message: str | None = None,
    ) -> None:
        internal_message = (
            message
            if message is not None
            else self.default_public_message
        )

        if not isinstance(internal_message, str):
            raise TypeError(“Exception message must be a string.”)

        if code is not None:
            if (
                not isinstance(code, str)
                or not code
                or len(code) > 64
                or not code.replace(“_”, “”).isalnum()
                or not code.isascii()
            ):
                raise ValueError(“Exception code is invalid.”)

        if public_message is not None and not isinstance(
            public_message,
            str,
        ):
            raise TypeError(“Public error message must be a string.”)

        self.code = code if code is not None else self.default_code

        self.public_message = safe_error_message(
            (
                public_message
                if public_message is not None
                else self.default_public_message
            )
        )

        # Internal messages are available to trusted server-side exception
        # handling only. Never serialize str(exc) directly to API clients.
        super().__init__(internal_message)


# ============================================================
# APPLICATION EXCEPTIONS
# ============================================================

class ConfigurationError(MedOrbitsError):
    “””Invalid or incomplete application configuration.”””

    default_code: ClassVar[str] = ErrorCode.CONFIGURATION
    default_public_message: ClassVar[str] = (
        “Application configuration is invalid.”
    )


class ValidationError(MedOrbitsError):
    “””Request, payload, or domain validation failure.”””

    default_code: ClassVar[str] = ErrorCode.VALIDATION
    default_public_message: ClassVar[str] = (
        “The supplied data is invalid.”
    )


class AuthenticationError(MedOrbitsError):
    “””Missing or invalid authentication credentials.”””

    default_code: ClassVar[str] = ErrorCode.AUTHENTICATION
    default_public_message: ClassVar[str] = (
        “Authentication is required or invalid.”
    )


class AuthorizationError(MedOrbitsError):
    “””Authenticated caller lacks required permissions.”””

    default_code: ClassVar[str] = ErrorCode.AUTHORIZATION
    default_public_message: ClassVar[str] = (
        “You are not authorized to perform this action.”
    )


class ResourceNotFoundError(MedOrbitsError):
    “””Requested resource does not exist or is not accessible.”””

    default_code: ClassVar[str] = ErrorCode.NOT_FOUND
    default_public_message: ClassVar[str] = (
        “The requested resource was not found.”
    )


class ResourceConflictError(MedOrbitsError):
    “””Request conflicts with the current resource state.”””

    default_code: ClassVar[str] = ErrorCode.CONFLICT
    default_public_message: ClassVar[str] = (
        “The request conflicts with the current resource state.”
    )


class RateLimitError(MedOrbitsError):
    “””Caller has exceeded an application rate limit.”””

    default_code: ClassVar[str] = ErrorCode.RATE_LIMITED
    default_public_message: ClassVar[str] = (
        “Too many requests. Please try again later.”
    )


class DependencyError(MedOrbitsError):
    “””A required application dependency failed.”””

    default_code: ClassVar[str] = ErrorCode.DEPENDENCY
    default_public_message: ClassVar[str] = (
        “A required dependency is unavailable.”
    )


class DependencyTimeoutError(DependencyError):
    “””A dependency operation exceeded its configured timeout.”””

    default_code: ClassVar[str] = ErrorCode.DEPENDENCY_TIMEOUT
    default_public_message: ClassVar[str] = (
        “A required dependency timed out.”
    )


class ServiceUnavailableError(MedOrbitsError):
    “””The application cannot currently fulfill a request.”””

    default_code: ClassVar[str] = ErrorCode.SERVICE_UNAVAILABLE
    default_public_message: ClassVar[str] = (
        “The service is temporarily unavailable.”
    )


class ImportDataError(MedOrbitsError):
    “””A data import operation failed.”””

    default_code: ClassVar[str] = ErrorCode.IMPORT_FAILED
    default_public_message: ClassVar[str] = (
        “The data could not be imported.”
    )


class ExportDataError(MedOrbitsError):
    “””A data export operation failed.”””

    default_code: ClassVar[str] = ErrorCode.EXPORT_FAILED
    default_public_message: ClassVar[str] = (
        “The data could not be exported.”
    )


class StorageError(MedOrbitsError):
    “””A local or remote storage operation failed.”””

    default_code: ClassVar[str] = ErrorCode.STORAGE
    default_public_message: ClassVar[str] = (
        “A storage operation could not be completed.”
    )


class ExternalServiceError(MedOrbitsError):
    “””An external API or service operation failed.”””

    default_code: ClassVar[str] = ErrorCode.EXTERNAL_SERVICE
    default_public_message: ClassVar[str] = (
        “An external service request failed.”
    )


# ============================================================
# PUBLIC API
# ============================================================

__all__ = [
    “MedOrbitsError”,
    “ConfigurationError”,
    “ValidationError”,
    “AuthenticationError”,
    “AuthorizationError”,
    “ResourceNotFoundError”,
    “ResourceConflictError”,
    “RateLimitError”,
    “DependencyError”,
    “DependencyTimeoutError”,
    “ServiceUnavailableError”,
    “ImportDataError”,
    “ExportDataError”,
    “StorageError”,
    “ExternalServiceError”,
    “ErrorCode”,
    “safe_error_message”,
]
