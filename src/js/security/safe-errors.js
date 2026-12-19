'use strict';

/**
 * MedOrbits Safe Error Handling
 *
 * Provides sanitized, user-safe error messages and structured
 * error normalization for browser and Node.js applications.
 */

export const SAFE_ERROR_CODES = Object.freeze({
  UNKNOWN: 'UNKNOWN_ERROR',
  VALIDATION: 'VALIDATION_ERROR',
  AUTHENTICATION: 'AUTHENTICATION_ERROR',
  AUTHORIZATION: 'AUTHORIZATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMIT: 'RATE_LIMIT',
  NETWORK: 'NETWORK_ERROR',
  TIMEOUT: 'TIMEOUT_ERROR',
  SERVER: 'SERVER_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  FILE_UPLOAD: 'FILE_UPLOAD_ERROR',
});

const SAFE_MESSAGES = Object.freeze({
  [SAFE_ERROR_CODES.UNKNOWN]:
    'Something went wrong. Please try again.',

  [SAFE_ERROR_CODES.VALIDATION]:
    'Please check the information you entered.',

  [SAFE_ERROR_CODES.AUTHENTICATION]:
    'Authentication failed. Please sign in again.',

  [SAFE_ERROR_CODES.AUTHORIZATION]:
    'You are not authorized to perform this action.',

  [SAFE_ERROR_CODES.NOT_FOUND]:
    'The requested resource could not be found.',

  [SAFE_ERROR_CODES.CONFLICT]:
    'This operation conflicts with existing information.',

  [SAFE_ERROR_CODES.RATE_LIMIT]:
    'Too many requests. Please try again later.',

  [SAFE_ERROR_CODES.NETWORK]:
    'Unable to connect. Check your internet connection.',

  [SAFE_ERROR_CODES.TIMEOUT]:
    'The request took too long. Please try again.',

  [SAFE_ERROR_CODES.SERVER]:
    'The service encountered an error. Please try again later.',

  [SAFE_ERROR_CODES.SERVICE_UNAVAILABLE]:
    'The service is temporarily unavailable.',

  [SAFE_ERROR_CODES.FILE_UPLOAD]:
    'The file could not be uploaded. Please check and try again.',
});

const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'set-cookie',
  'secret',
  'apikey',
  'api_key',
  'credential',
  'cvv',
  'cardnumber',
  'card_number',
  'sessionid',
  'session_id',
  'medicalrecord',
  'medical_record',
  'documentcontent',
  'document_content',
]);

const HTTP_STATUS_CODES = Object.freeze({
  400: SAFE_ERROR_CODES.VALIDATION,
  401: SAFE_ERROR_CODES.AUTHENTICATION,
  403: SAFE_ERROR_CODES.AUTHORIZATION,
  404: SAFE_ERROR_CODES.NOT_FOUND,
  409: SAFE_ERROR_CODES.CONFLICT,
  413: SAFE_ERROR_CODES.FILE_UPLOAD,
  422: SAFE_ERROR_CODES.VALIDATION,
  429: SAFE_ERROR_CODES.RATE_LIMIT,
  500: SAFE_ERROR_CODES.SERVER,
  502: SAFE_ERROR_CODES.SERVICE_UNAVAILABLE,
  503: SAFE_ERROR_CODES.SERVICE_UNAVAILABLE,
  504: SAFE_ERROR_CODES.TIMEOUT,
});

function normalizeCode(code) {
  if (typeof code !== 'string') {
    return SAFE_ERROR_CODES.UNKNOWN;
  }

  return Object.values(SAFE_ERROR_CODES).includes(code)
    ? code
    : SAFE_ERROR_CODES.UNKNOWN;
}

function normalizeStatus(status) {
  const value = Number(status);

  return Number.isInteger(value) && value >= 100 && value <= 599
    ? value
    : null;
}

/**
 * Convert an unknown error into a safe error code.
 */
export function getSafeErrorCode(error) {
  if (!error || typeof error !== 'object') {
    return SAFE_ERROR_CODES.UNKNOWN;
  }

  if (typeof error.code === 'string') {
    const code = normalizeCode(error.code);

    if (code !== SAFE_ERROR_CODES.UNKNOWN) {
      return code;
    }
  }

  const status = normalizeStatus(
    error.status ?? error.statusCode,
  );

  if (status && HTTP_STATUS_CODES[status]) {
    return HTTP_STATUS_CODES[status];
  }

  if (
    error.name === 'AbortError' ||
    error.name === 'TimeoutError'
  ) {
    return SAFE_ERROR_CODES.TIMEOUT;
  }

  if (
    error.name === 'TypeError' &&
    typeof error.message === 'string' &&
    /fetch|network/i.test(error.message)
  ) {
    return SAFE_ERROR_CODES.NETWORK;
  }

  return SAFE_ERROR_CODES.UNKNOWN;
}

/**
 * Return a safe user-facing error message.
 *
 * Never display raw server or exception messages by default.
 */
export function getSafeErrorMessage(error, options = {}) {
  const code = normalizeCode(options.code ?? getSafeErrorCode(error));

  return SAFE_MESSAGES[code] ?? SAFE_MESSAGES[SAFE_ERROR_CODES.UNKNOWN];
}

/**
 * Normalize an error for UI consumption.
 */
export function normalizeSafeError(error, options = {}) {
  const code = normalizeCode(options.code ?? getSafeErrorCode(error));

  return Object.freeze({
    code,
    message: getSafeErrorMessage(error, { code }),
    status: normalizeStatus(
      options.status ?? error?.status ?? error?.statusCode,
    ),
    retryable: isRetryableError(code),
  });
}

/**
 * Determine whether retrying may be appropriate.
 */
export function isRetryableError(code) {
  return [
    SAFE_ERROR_CODES.NETWORK,
    SAFE_ERROR_CODES.TIMEOUT,
    SAFE_ERROR_CODES.RATE_LIMIT,
    SAFE_ERROR_CODES.SERVER,
    SAFE_ERROR_CODES.SERVICE_UNAVAILABLE,
  ].includes(normalizeCode(code));
}

/**
 * Check whether an object key may contain sensitive information.
 */
export function isSensitiveKey(key) {
  if (typeof key !== 'string') {
    return false;
  }

  const normalized = key
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();

  return SENSITIVE_KEYS.has(normalized);
}

/**
 * Redact sensitive values from structured metadata.
 *
 * This function is intended for JSON-like metadata.
 * It does not sanitize arbitrary strings containing secrets.
 */
export function redactSensitiveData(value, options = {}) {
  const { replacement = '[REDACTED]' } = options;
  const seen = new WeakSet();

  function redact(input) {
    if (
      input === null ||
      typeof input !== 'object'
    ) {
      return input;
    }

    if (seen.has(input)) {
      return '[CIRCULAR]';
    }

    seen.add(input);

    if (Array.isArray(input)) {
      return input.map(redact);
    }

    const output = {};

    for (const [key, item] of Object.entries(input)) {
      output[key] = isSensitiveKey(key)
        ? replacement
        : redact(item);
    }

    return output;
  }

  return redact(value);
}

/**
 * Create a safe error response for application interfaces.
 */
export function createSafeErrorResponse(error, options = {}) {
  const normalized = normalizeSafeError(error, options);

  return Object.freeze({
    success: false,
    error: Object.freeze({
      code: normalized.code,
      message: normalized.message,
      status: normalized.status,
      retryable: normalized.retryable,
    }),
  });
}

/**
 * Safely extract an error from an API response.
 *
 * Only recognized status codes are used. Server-provided messages
 * and error objects are not forwarded to the user.
 */
export function getApiSafeError(response) {
  const status = normalizeStatus(response?.status);
  const code = status
    ? HTTP_STATUS_CODES[status] ?? SAFE_ERROR_CODES.UNKNOWN
    : SAFE_ERROR_CODES.UNKNOWN;

  return Object.freeze({
    code,
    message: SAFE_MESSAGES[code],
    status,
    retryable: isRetryableError(code),
  });
}

/**
 * Safely log error metadata without exposing raw messages or stacks.
 *
 * The logger should be an application-controlled logging interface.
 */
export function logSafeError(logger, error, context = {}) {
  if (!logger || typeof logger.error !== 'function') {
    return false;
  }

  const normalized = normalizeSafeError(error);

  logger.error('Application error.', {
    ...redactSensitiveData(context),
    code: normalized.code,
    status: normalized.status,
    retryable: normalized.retryable,
  });

  return true;
}

export default Object.freeze({
  SAFE_ERROR_CODES,
  getSafeErrorCode,
  getSafeErrorMessage,
  normalizeSafeError,
  isRetryableError,
  isSensitiveKey,
  redactSensitiveData,
  createSafeErrorResponse,
  getApiSafeError,
  logSafeError,
});
