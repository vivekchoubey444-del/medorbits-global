/**
 * =============================================================================
 * MEDORBITS GLOBAL -- CENTRAL ERROR REGISTRY
 * =============================================================================
 *
 * File: src/errors/index.js
 * Version: 1.0.0
 *
 * Runtime: Node.js >= 22
 * Module system: ES Modules
 *
 * PURPOSE
 *   Provide standardized application errors across MedOrbits.
 *
 * FEATURES
 *   - Centralized application error classes.
 *   - Consistent HTTP status codes.
 *   - Machine-readable error codes.
 *   - Safe public error messages.
 *   - Structured error serialization.
 *   - Validation and authorization errors.
 *   - Database and external service errors.
 *   - Request correlation support.
 *
 * SECURITY
 *   - Internal stack traces are never included in public responses.
 *   - Sensitive error metadata is excluded from serialization.
 *   - Original errors are retained as causes for internal diagnostics.
 *
 * =============================================================================
 */

// =============================================================================
// HTTP STATUS CODES
// =============================================================================

export const HTTP_STATUS = Object.freeze({
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,

  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  NOT_ACCEPTABLE: 406,
  CONFLICT: 409,
  GONE: 410,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,

  INTERNAL_SERVER_ERROR: 500,
  NOT_IMPLEMENTED: 501,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
  GATEWAY_TIMEOUT: 504,
});

// =============================================================================
// ERROR CODES
// =============================================================================

export const ERROR_CODES = Object.freeze({
  // General
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  INVALID_REQUEST: 'INVALID_REQUEST',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  RESOURCE_CONFLICT: 'RESOURCE_CONFLICT',

  // Authentication
  AUTHENTICATION_REQUIRED: 'AUTHENTICATION_REQUIRED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  INVALID_TOKEN: 'INVALID_TOKEN',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  SESSION_EXPIRED: 'SESSION_EXPIRED',

  // Authorization
  ACCESS_DENIED: 'ACCESS_DENIED',
  INSUFFICIENT_PERMISSIONS: 'INSUFFICIENT_PERMISSIONS',
  RESOURCE_OWNERSHIP_REQUIRED: 'RESOURCE_OWNERSHIP_REQUIRED',

  // Users
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  USER_ALREADY_EXISTS: 'USER_ALREADY_EXISTS',
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',

  // Admissions and applications
  APPLICATION_NOT_FOUND: 'APPLICATION_NOT_FOUND',
  APPLICATION_ALREADY_EXISTS: 'APPLICATION_ALREADY_EXISTS',
  APPLICATION_STATE_INVALID: 'APPLICATION_STATE_INVALID',
  ADMISSION_NOT_AVAILABLE: 'ADMISSION_NOT_AVAILABLE',

  // Documents
  DOCUMENT_NOT_FOUND: 'DOCUMENT_NOT_FOUND',
  DOCUMENT_ACCESS_DENIED: 'DOCUMENT_ACCESS_DENIED',
  DOCUMENT_INVALID: 'DOCUMENT_INVALID',
  DOCUMENT_TOO_LARGE: 'DOCUMENT_TOO_LARGE',
  DOCUMENT_TYPE_NOT_ALLOWED: 'DOCUMENT_TYPE_NOT_ALLOWED',

  // Payments
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  PAYMENT_NOT_FOUND: 'PAYMENT_NOT_FOUND',
  PAYMENT_ALREADY_PROCESSED: 'PAYMENT_ALREADY_PROCESSED',
  PAYMENT_SIGNATURE_INVALID: 'PAYMENT_SIGNATURE_INVALID',

  // Database
  DATABASE_ERROR: 'DATABASE_ERROR',
  DATABASE_UNAVAILABLE: 'DATABASE_UNAVAILABLE',
  DATABASE_CONSTRAINT_ERROR: 'DATABASE_CONSTRAINT_ERROR',

  // External services
  EXTERNAL_SERVICE_ERROR: 'EXTERNAL_SERVICE_ERROR',
  EXTERNAL_SERVICE_UNAVAILABLE: 'EXTERNAL_SERVICE_UNAVAILABLE',
  EXTERNAL_SERVICE_TIMEOUT: 'EXTERNAL_SERVICE_TIMEOUT',

  // Rate limiting
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',

  // Infrastructure
  CACHE_ERROR: 'CACHE_ERROR',
  CONFIGURATION_ERROR: 'CONFIGURATION_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  REQUEST_TIMEOUT: 'REQUEST_TIMEOUT',
});

// =============================================================================
// PRIVATE HELPERS
// =============================================================================

const DEFAULT_PUBLIC_MESSAGE =
  'An unexpected error occurred. Please try again later.';

const SENSITIVE_METADATA_KEYS = new Set([
  'password',
  'passwd',
  'token',
  'access_token',
  'refresh_token',
  'authorization',
  'cookie',
  'secret',
  'api_key',
  'apikey',
  'private_key',
  'credential',
  'credentials',
  'database_url',
  'connection_string',
  'payment_details',
  'card_number',
  'cvv',
  'otp',
  'document_content',
  'document_path',
]);

function normalizeErrorCode(code) {
  if (
    typeof code !== 'string' ||
    !/^[A-Z][A-Z0-9_]{1,99}$/.test(code)
  ) {
    throw new TypeError(
      'Error code must be an uppercase identifier.'
    );
  }

  return code;
}

function normalizeStatusCode(statusCode) {
  if (
    !Number.isInteger(statusCode) ||
    statusCode < 400 ||
    statusCode > 599
  ) {
    throw new RangeError(
      'Application error status must be between 400 and 599.'
    );
  }

  return statusCode;
}

function sanitizeMetadata(metadata, depth = 0) {
  if (
    metadata === null ||
    typeof metadata !== 'object' ||
    depth > 5
  ) {
    return undefined;
  }

  if (Array.isArray(metadata)) {
    return metadata
      .slice(0, 50)
      .map((value) => {
        if (
          value === null ||
          ['string', 'number', 'boolean'].includes(typeof value)
        ) {
          return value;
        }

        return sanitizeMetadata(value, depth + 1);
      });
  }

  const result = Object.create(null);

  for (const [key, value] of Object.entries(metadata).slice(0, 50)) {
    const normalizedKey = key.toLowerCase();

    if (
      SENSITIVE_METADATA_KEYS.has(normalizedKey) ||
      normalizedKey.includes('password') ||
      normalizedKey.includes('secret') ||
      normalizedKey.includes('token')
    ) {
      continue;
    }

    if (
      value === null ||
      ['string', 'number', 'boolean'].includes(typeof value)
    ) {
      result[key] = value;
      continue;
    }

    if (Array.isArray(value) || (
      typeof value === 'object' &&
      value !== null
    )) {
      const sanitized = sanitizeMetadata(value, depth + 1);

      if (sanitized !== undefined) {
        result[key] = sanitized;
      }
    }
  }

  return result;
}

// =============================================================================
// BASE APPLICATION ERROR
// =============================================================================

export class AppError extends Error {
  constructor(message, options = {}) {
    const {
      code = ERROR_CODES.INTERNAL_ERROR,
      statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR,
      publicMessage = DEFAULT_PUBLIC_MESSAGE,
      isOperational = true,
      cause,
      details,
      requestId,
    } = options;

    super(message || DEFAULT_PUBLIC_MESSAGE, {
      cause,
    });

    this.name = new.target.name;

    this.code = normalizeErrorCode(code);

    this.statusCode = normalizeStatusCode(statusCode);

    this.publicMessage =
      typeof publicMessage === 'string' &&
      publicMessage.trim().length > 0
        ? publicMessage.trim()
        : DEFAULT_PUBLIC_MESSAGE;

    this.isOperational = Boolean(isOperational);

    this.requestId =
      typeof requestId === 'string'
        ? requestId
        : undefined;

    this.details = details === undefined
      ? undefined
      : sanitizeMetadata(details);

    Error.captureStackTrace?.(this, new.target);
  }

  /**
   * Returns a safe API response representation.
   *
   * Internal error messages, causes, and stack traces are excluded.
   */
  toJSON() {
    const response = {
      code: this.code,
      message: this.publicMessage,
      statusCode: this.statusCode,
    };

    if (this.requestId) {
      response.requestId = this.requestId;
    }

    if (this.details !== undefined) {
      response.details = this.details;
    }

    return response;
  }
}

// =============================================================================
// VALIDATION ERRORS
// =============================================================================

export class ValidationError extends AppError {
  constructor(message = 'Request validation failed.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.VALIDATION_ERROR,
      statusCode: HTTP_STATUS.UNPROCESSABLE_ENTITY,
      publicMessage: options.publicMessage ??
        'One or more submitted fields are invalid.',
    });
  }
}

// =============================================================================
// AUTHENTICATION ERRORS
// =============================================================================

export class AuthenticationError extends AppError {
  constructor(message = 'Authentication is required.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.AUTHENTICATION_REQUIRED,
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      publicMessage: options.publicMessage ??
        'Authentication is required.',
    });
  }
}

export class InvalidCredentialsError extends AppError {
  constructor(message = 'Invalid authentication credentials.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.INVALID_CREDENTIALS,
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      publicMessage: 'Invalid email or password.',
    });
  }
}

export class TokenExpiredError extends AppError {
  constructor(message = 'Authentication token has expired.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.TOKEN_EXPIRED,
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      publicMessage: 'Your session has expired. Please sign in again.',
    });
  }
}

// =============================================================================
// AUTHORIZATION ERRORS
// =============================================================================

export class AuthorizationError extends AppError {
  constructor(message = 'Access denied.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.ACCESS_DENIED,
      statusCode: HTTP_STATUS.FORBIDDEN,
      publicMessage: options.publicMessage ??
        'You do not have permission to perform this action.',
    });
  }
}

export class ResourceOwnershipError extends AppError {
  constructor(message = 'Resource ownership verification failed.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.RESOURCE_OWNERSHIP_REQUIRED,
      statusCode: HTTP_STATUS.FORBIDDEN,
      publicMessage: 'You cannot access this resource.',
    });
  }
}

// =============================================================================
// RESOURCE ERRORS
// =============================================================================

export class NotFoundError extends AppError {
  constructor(message = 'Requested resource was not found.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.RESOURCE_NOT_FOUND,
      statusCode: HTTP_STATUS.NOT_FOUND,
      publicMessage: options.publicMessage ??
        'The requested resource was not found.',
    });
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.RESOURCE_CONFLICT,
      statusCode: HTTP_STATUS.CONFLICT,
      publicMessage: options.publicMessage ??
        'The requested operation conflicts with existing data.',
    });
  }
}

// =============================================================================
// RATE LIMIT ERRORS
// =============================================================================

export class RateLimitError extends AppError {
  constructor(message = 'Request rate limit exceeded.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      publicMessage: 'Too many requests. Please try again later.',
    });
  }
}

// =============================================================================
// DATABASE ERRORS
// =============================================================================

export class DatabaseError extends AppError {
  constructor(message = 'Database operation failed.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.DATABASE_ERROR,
      statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
      publicMessage: DEFAULT_PUBLIC_MESSAGE,
    });
  }
}

export class DatabaseUnavailableError extends AppError {
  constructor(message = 'Database is unavailable.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.DATABASE_UNAVAILABLE,
      statusCode: HTTP_STATUS.SERVICE_UNAVAILABLE,
      publicMessage: 'A required service is temporarily unavailable.',
    });
  }
}

// =============================================================================
// EXTERNAL SERVICE ERRORS
// =============================================================================

export class ExternalServiceError extends AppError {
  constructor(message = 'External service operation failed.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.EXTERNAL_SERVICE_ERROR,
      statusCode: HTTP_STATUS.BAD_GATEWAY,
      publicMessage: DEFAULT_PUBLIC_MESSAGE,
    });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service is temporarily unavailable.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.SERVICE_UNAVAILABLE,
      statusCode: HTTP_STATUS.SERVICE_UNAVAILABLE,
      publicMessage: 'The service is temporarily unavailable.',
    });
  }
}

// =============================================================================
// CONFIGURATION ERRORS
// =============================================================================

export class ConfigurationError extends AppError {
  constructor(message = 'Application configuration is invalid.', options = {}) {
    super(message, {
      ...options,
      code: ERROR_CODES.CONFIGURATION_ERROR,
      statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
      publicMessage: DEFAULT_PUBLIC_MESSAGE,
      isOperational: false,
    });
  }
}

// =============================================================================
// ERROR NORMALIZATION
// =============================================================================

/**
 * Converts an unknown thrown value into an AppError.
 *
 * Unknown errors are treated as internal failures.
 *
 * @param {unknown} error
 * @returns {AppError}
 */
export function normalizeError(error) {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof Error) {
    return new AppError(error.message, {
      code: ERROR_CODES.INTERNAL_ERROR,
      statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
      publicMessage: DEFAULT_PUBLIC_MESSAGE,
      isOperational: false,
      cause: error,
    });
  }

  return new AppError('An unknown error occurred.', {
    code: ERROR_CODES.INTERNAL_ERROR,
    statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    publicMessage: DEFAULT_PUBLIC_MESSAGE,
    isOperational: false,
  });
}

/**
 * Creates a safe error response object.
 *
 * @param {unknown} error
 * @param {string} [requestId]
 * @returns {object}
 */
export function serializeError(error, requestId) {
  const normalized = normalizeError(error);

  const response = normalized.toJSON();

  if (
    typeof requestId === 'string' &&
    requestId.trim().length > 0
  ) {
    response.requestId = requestId.trim();
  }

  return response;
}

/**
 * Determines whether an error is operational.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export function isOperationalError(error) {
  return (
    error instanceof AppError &&
    error.isOperational === true
  );
}

// =============================================================================
// END OF FILE
// =============================================================================
