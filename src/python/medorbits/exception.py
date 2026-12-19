“””
MedOrbits Global
File: src/python/medorbits/exception.py

Centralized application exception hierarchy.

Python: >=3.9
“””

from __future__ import annotations

from typing import Any, Dict, Optional


class MedOrbitsError(Exception):
    “””Base exception for all MedOrbits application errors.”””

    default_message = “An unexpected MedOrbits error occurred.”
    default_code = “MEDORBITS_ERROR”
    default_status_code = 500

    def __init__(
        self,
        message: Optional[str] = None,
        *,
        code: Optional[str] = None,
        status_code: Optional[int] = None,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        self.message = message or self.default_message
        self.code = code or self.default_code
        self.status_code = (
            status_code
            if status_code is not None
            else self.default_status_code
        )
        self.details = details or {}

        super().__init__(self.message)

    def to_dict(self) -> Dict[str, Any]:
        “””Return a serializable error representation.”””
        return {
            “error”: {
                “code”: self.code,
                “message”: self.message,
                “details”: self.details,
            }
        }


# =============================================================================
# VALIDATION EXCEPTIONS
# =============================================================================

class ValidationError(MedOrbitsError):
    “””Raised when input or business data fails validation.”””

    default_message = “Validation failed.”
    default_code = “VALIDATION_ERROR”
    default_status_code = 422


class InvalidInputError(ValidationError):
    “””Raised when supplied input is invalid.”””

    default_message = “Invalid input.”
    default_code = “INVALID_INPUT”


class MissingFieldError(ValidationError):
    “””Raised when a required field is missing.”””

    default_message = “A required field is missing.”
    default_code = “MISSING_FIELD”


class InvalidFormatError(ValidationError):
    “””Raised when data has an invalid format.”””

    default_message = “Invalid data format.”
    default_code = “INVALID_FORMAT”


class SchemaValidationError(ValidationError):
    “””Raised when data does not match its expected schema.”””

    default_message = “Schema validation failed.”
    default_code = “SCHEMA_VALIDATION_ERROR”


# =============================================================================
# AUTHENTICATION AND AUTHORIZATION
# =============================================================================

class AuthenticationError(MedOrbitsError):
    “””Raised when authentication fails.”””

    default_message = “Authentication failed.”
    default_code = “AUTHENTICATION_ERROR”
    default_status_code = 401


class AuthorizationError(MedOrbitsError):
    “””Raised when an operation is not permitted.”””

    default_message = “You are not authorized to perform this action.”
    default_code = “AUTHORIZATION_ERROR”
    default_status_code = 403


class PermissionDeniedError(AuthorizationError):
    “””Raised when a required permission is unavailable.”””

    default_message = “Permission denied.”
    default_code = “PERMISSION_DENIED”


class TokenError(AuthenticationError):
    “””Raised when an authentication token is invalid.”””

    default_message = “Invalid or expired authentication token.”
    default_code = “TOKEN_ERROR”


# =============================================================================
# RESOURCE AND RECORD EXCEPTIONS
# =============================================================================

class NotFoundError(MedOrbitsError):
    “””Raised when a requested resource cannot be found.”””

    default_message = “Requested resource was not found.”
    default_code = “RESOURCE_NOT_FOUND”
    default_status_code = 404


class AlreadyExistsError(MedOrbitsError):
    “””Raised when a resource already exists.”””

    default_message = “Resource already exists.”
    default_code = “RESOURCE_ALREADY_EXISTS”
    default_status_code = 409


class ConflictError(MedOrbitsError):
    “””Raised when an operation conflicts with existing state.”””

    default_message = “A resource conflict occurred.”
    default_code = “RESOURCE_CONFLICT”
    default_status_code = 409


class DuplicateRecordError(ConflictError):
    “””Raised when a duplicate record is detected.”””

    default_message = “Duplicate record detected.”
    default_code = “DUPLICATE_RECORD”


# =============================================================================
# CONFIGURATION AND ENVIRONMENT
# =============================================================================

class ConfigurationError(MedOrbitsError):
    “””Raised when application configuration is invalid.”””

    default_message = “Application configuration is invalid.”
    default_code = “CONFIGURATION_ERROR”


class MissingConfigurationError(ConfigurationError):
    “””Raised when required configuration is unavailable.”””

    default_message = “Required configuration is missing.”
    default_code = “MISSING_CONFIGURATION”


class EnvironmentError(MedOrbitsError):
    “””Raised when the execution environment is invalid.”””

    default_message = “Environment validation failed.”
    default_code = “ENVIRONMENT_ERROR”


# =============================================================================
# DATABASE EXCEPTIONS
# =============================================================================

class DatabaseError(MedOrbitsError):
    “””Base exception for database operations.”””

    default_message = “A database operation failed.”
    default_code = “DATABASE_ERROR”
    default_status_code = 500


class DatabaseConnectionError(DatabaseError):
    “””Raised when a database connection cannot be established.”””

    default_message = “Unable to connect to the database.”
    default_code = “DATABASE_CONNECTION_ERROR”
    default_status_code = 503


class DatabaseQueryError(DatabaseError):
    “””Raised when a database query fails.”””

    default_message = “Database query execution failed.”
    default_code = “DATABASE_QUERY_ERROR”


class DatabaseIntegrityError(DatabaseError):
    “””Raised when a database integrity constraint fails.”””

    default_message = “Database integrity constraint failed.”
    default_code = “DATABASE_INTEGRITY_ERROR”
    default_status_code = 409


class MigrationError(DatabaseError):
    “””Raised when a database migration fails.”””

    default_message = “Database migration failed.”
    default_code = “MIGRATION_ERROR”


# =============================================================================
# FILE AND STORAGE EXCEPTIONS
# =============================================================================

class FileOperationError(MedOrbitsError):
    “””Raised when a file operation fails.”””

    default_message = “File operation failed.”
    default_code = “FILE_OPERATION_ERROR”


class FileNotFoundError(MedOrbitsError):
    “””Raised when an expected file is missing.”””

    default_message = “Required file was not found.”
    default_code = “FILE_NOT_FOUND”
    default_status_code = 404


class FileAccessError(MedOrbitsError):
    “””Raised when a file cannot be accessed.”””

    default_message = “File access denied.”
    default_code = “FILE_ACCESS_ERROR”
    default_status_code = 403


class FileIntegrityError(FileOperationError):
    “””Raised when file integrity verification fails.”””

    default_message = “File integrity verification failed.”
    default_code = “FILE_INTEGRITY_ERROR”


class UnsupportedFileTypeError(ValidationError):
    “””Raised when a file type is not supported.”””

    default_message = “Unsupported file type.”
    default_code = “UNSUPPORTED_FILE_TYPE”


# =============================================================================
# EXTERNAL SERVICE AND API EXCEPTIONS
# =============================================================================

class ExternalServiceError(MedOrbitsError):
    “””Raised when an external service fails.”””

    default_message = “External service request failed.”
    default_code = “EXTERNAL_SERVICE_ERROR”
    default_status_code = 502


class ExternalServiceUnavailableError(ExternalServiceError):
    “””Raised when an external service is unavailable.”””

    default_message = “External service is temporarily unavailable.”
    default_code = “EXTERNAL_SERVICE_UNAVAILABLE”
    default_status_code = 503


class ExternalServiceTimeoutError(ExternalServiceError):
    “””Raised when an external service request times out.”””

    default_message = “External service request timed out.”
    default_code = “EXTERNAL_SERVICE_TIMEOUT”
    default_status_code = 504


class APIError(MedOrbitsError):
    “””Raised when an API operation fails.”””

    default_message = “API request failed.”
    default_code = “API_ERROR”


class RateLimitError(MedOrbitsError):
    “””Raised when an operation exceeds its rate limit.”””

    default_message = “Rate limit exceeded.”
    default_code = “RATE_LIMIT_EXCEEDED”
    default_status_code = 429


# =============================================================================
# DATA PROCESSING EXCEPTIONS
# =============================================================================

class DataProcessingError(MedOrbitsError):
    “””Raised when data processing fails.”””

    default_message = “Data processing failed.”
    default_code = “DATA_PROCESSING_ERROR”


class DataImportError(DataProcessingError):
    “””Raised when data import fails.”””

    default_message = “Data import failed.”
    default_code = “DATA_IMPORT_ERROR”


class DataExportError(DataProcessingError):
    “””Raised when data export fails.”””

    default_message = “Data export failed.”
    default_code = “DATA_EXPORT_ERROR”


class DataIntegrityError(DataProcessingError):
    “””Raised when data integrity validation fails.”””

    default_message = “Data integrity validation failed.”
    default_code = “DATA_INTEGRITY_ERROR”


# =============================================================================
# BUSINESS LOGIC EXCEPTIONS
# =============================================================================

class BusinessRuleError(MedOrbitsError):
    “””Raised when a business rule is violated.”””

    default_message = “Business rule validation failed.”
    default_code = “BUSINESS_RULE_ERROR”
    default_status_code = 422


class AdmissionError(BusinessRuleError):
    “””Raised when an admission workflow cannot proceed.”””

    default_message = “Admission operation could not be completed.”
    default_code = “ADMISSION_ERROR”


class ApplicationError(BusinessRuleError):
    “””Raised when an application workflow fails.”””

    default_message = “Application operation could not be completed.”
    default_code = “APPLICATION_ERROR”


class PaymentError(MedOrbitsError):
    “””Raised when a payment operation fails.”””

    default_message = “Payment operation failed.”
    default_code = “PAYMENT_ERROR”
    default_status_code = 402


class IntegrationError(MedOrbitsError):
    “””Raised when an application integration fails.”””

    default_message = “Integration operation failed.”
    default_code = “INTEGRATION_ERROR”


# =============================================================================
# RESOURCE AND EXECUTION EXCEPTIONS
# =============================================================================

class ResourceLimitError(MedOrbitsError):
    “””Raised when an application resource limit is exceeded.”””

    default_message = “Resource limit exceeded.”
    default_code = “RESOURCE_LIMIT_EXCEEDED”
    default_status_code = 429


class TimeoutError(MedOrbitsError):
    “””Raised when an application operation times out.”””

    default_message = “Operation timed out.”
    default_code = “OPERATION_TIMEOUT”
    default_status_code = 504


class ServiceUnavailableError(MedOrbitsError):
    “””Raised when an application service is unavailable.”””

    default_message = “Service is temporarily unavailable.”
    default_code = “SERVICE_UNAVAILABLE”
    default_status_code = 503


# =============================================================================
# EXPORTS
# =============================================================================

__all__ = [
    “MedOrbitsError”,
    “ValidationError”,
    “InvalidInputError”,
    “MissingFieldError”,
    “InvalidFormatError”,
    “SchemaValidationError”,
    “AuthenticationError”,
    “AuthorizationError”,
    “PermissionDeniedError”,
    “TokenError”,
    “NotFoundError”,
    “AlreadyExistsError”,
    “ConflictError”,
    “DuplicateRecordError”,
    “ConfigurationError”,
    “MissingConfigurationError”,
    “EnvironmentError”,
    “DatabaseError”,
    “DatabaseConnectionError”,
    “DatabaseQueryError”,
    “DatabaseIntegrityError”,
    “MigrationError”,
    “FileOperationError”,
    “FileNotFoundError”,
    “FileAccessError”,
    “FileIntegrityError”,
    “UnsupportedFileTypeError”,
    “ExternalServiceError”,
    “ExternalServiceUnavailableError”,
    “ExternalServiceTimeoutError”,
    “APIError”,
    “RateLimitError”,
    “DataProcessingError”,
    “DataImportError”,
    “DataExportError”,
    “DataIntegrityError”,
    “BusinessRuleError”,
    “AdmissionError”,
    “ApplicationError”,
    “PaymentError”,
    “IntegrationError”,
    “ResourceLimitError”,
    “TimeoutError”,
    “ServiceUnavailableError”,
]
