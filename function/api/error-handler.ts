/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: function/api/error-handler.ts
 * Version: 2.0.0
 *
 * Purpose:
 *   Centralized API error handling and response utilities.
 *
 * Features:
 *   - Standardized API error class.
 *   - HTTP status and error-code mapping.
 *   - Safe client-facing error responses.
 *   - Request correlation IDs.
 *   - Structured server-side logging.
 *   - Validation and authorization error handling.
 *   - External service failure handling.
 *   - Production-safe error messages.
 *
 * Runtime:
 *   Node.js 20+
 *
 * IMPORTANT:
 *   This module does not implement authentication, authorization,
 *   rate limiting, or persistent logging.
 * =============================================================================
 */

/* =============================================================================
 * TYPES
 * =============================================================================
 */

export type ApiErrorCode =
  | 'INVALID_REQUEST'
  | 'VALIDATION_ERROR'
  | 'AUTHENTICATION_REQUIRED'
  | 'ACCESS_DENIED'
  | 'RESOURCE_NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'CONFLICT'
  | 'UPSTREAM_FAILURE'
  | 'UPSTREAM_TIMEOUT'
  | 'SERVICE_UNAVAILABLE'
  | 'CONFIGURATION_ERROR'
  | 'INTERNAL_ERROR';

export interface ApiErrorOptions {
  statusCode?: number;
  code?: ApiErrorCode;
  details?: unknown;
  expose?: boolean;
  cause?: unknown;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId: string;
}

export interface ApiErrorRequest {
  method?: string;
  url?: string;
  headers?: Record<string, unknown>;
  requestId?: string;
}

export interface ApiErrorResponseWriter {
  statusCode?: number;
  status?: (code: number) => ApiErrorResponseWriter;
  setHeader?: (name: string, value: string) => void;
  json?: (payload: ApiErrorResponse) => unknown;
  end?: (payload?: string) => unknown;
}

export interface ErrorLogEntry {
  timestamp: string;
  level: 'error' | 'warn';
  requestId: string;
  method: string;
  path: string;
  statusCode: number;
  code: string;
  message: string;
  errorName: string;
}

export interface ErrorHandlerOptions {
  includeDetails?: boolean;
  logErrors?: boolean;
}

/* =============================================================================
 * CONSTANTS
 * =============================================================================
 */

export const API_ERROR_CONSTANTS = Object.freeze({
  DEFAULT_STATUS: 500,
  DEFAULT_CODE: 'INTERNAL_ERROR' as ApiErrorCode,
  DEFAULT_MESSAGE: 'An unexpected error occurred.',
  VALIDATION_STATUS: 422,
  MAX_REQUEST_ID_LENGTH: 128,
  MAX_ERROR_MESSAGE_LENGTH: 500,
  MAX_PATH_LENGTH: 500,
});

/* =============================================================================
 * STATUS CODE MAPPING
 * =============================================================================
 */

const ERROR_STATUS_MAP: Record<ApiErrorCode, number> = {
  INVALID_REQUEST: 400,
  VALIDATION_ERROR: 422,
  AUTHENTICATION_REQUIRED: 401,
  ACCESS_DENIED: 403,
  RESOURCE_NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  UNSUPPORTED_MEDIA_TYPE: 415,
  PAYLOAD_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  CONFLICT: 409,
  UPSTREAM_FAILURE: 502,
  UPSTREAM_TIMEOUT: 504,
  SERVICE_UNAVAILABLE: 503,
  CONFIGURATION_ERROR: 500,
  INTERNAL_ERROR: 500,
};

const PUBLIC_MESSAGES: Record<ApiErrorCode, string> = {
  INVALID_REQUEST: 'The request is invalid.',
  VALIDATION_ERROR: 'Please check the submitted information.',
  AUTHENTICATION_REQUIRED: 'Authentication is required.',
  ACCESS_DENIED: 'You do not have permission to perform this action.',
  RESOURCE_NOT_FOUND: 'The requested resource was not found.',
  METHOD_NOT_ALLOWED: 'The requested method is not supported.',
  UNSUPPORTED_MEDIA_TYPE: 'The request content type is not supported.',
  PAYLOAD_TOO_LARGE: 'The submitted request is too large.',
  RATE_LIMITED: 'Too many requests. Please try again later.',
  CONFLICT: 'The request conflicts with the current resource state.',
  UPSTREAM_FAILURE: 'An external service could not process the request.',
  UPSTREAM_TIMEOUT: 'An external service took too long to respond.',
  SERVICE_UNAVAILABLE: 'The service is temporarily unavailable.',
  CONFIGURATION_ERROR: 'The service is not configured correctly.',
  INTERNAL_ERROR: 'An unexpected error occurred. Please try again later.',
};

const EXPOSED_ERROR_CODES = new Set<ApiErrorCode>([
  'INVALID_REQUEST',
  'VALIDATION_ERROR',
  'AUTHENTICATION_REQUIRED',
  'ACCESS_DENIED',
  'RESOURCE_NOT_FOUND',
  'METHOD_NOT_ALLOWED',
  'UNSUPPORTED_MEDIA_TYPE',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'CONFLICT',
]);

/* =============================================================================
 * API ERROR CLASS
 * =============================================================================
 */

export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: ApiErrorCode;
  readonly details?: unknown;
  readonly expose: boolean;

  constructor(
    message: string,
    options: ApiErrorOptions = {},
  ) {
    super(message, {
      cause: options.cause,
    });

    this.name = 'ApiError';

    this.code = options.code ?? API_ERROR_CONSTANTS.DEFAULT_CODE;

    this.statusCode =
      options.statusCode ??
      ERROR_STATUS_MAP[this.code] ??
      API_ERROR_CONSTANTS.DEFAULT_STATUS;

    this.details = options.details;

    this.expose =
      options.expose ??
      EXPOSED_ERROR_CODES.has(this.code);

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/* =============================================================================
 * COMMON ERROR FACTORIES
 * =============================================================================
 */

export function badRequest(
  message = 'The request is invalid.',
  details?: unknown,
): ApiError {
  return new ApiError(message, {
    code: 'INVALID_REQUEST',
    statusCode: 400,
    details,
    expose: true,
  });
}

export function validationError(
  message = 'Please check the submitted information.',
  details?: unknown,
): ApiError {
  return new ApiError(message, {
    code: 'VALIDATION_ERROR',
    statusCode: 422,
    details,
    expose: true,
  });
}

export function unauthorized(
  message = 'Authentication is required.',
): ApiError {
  return new ApiError(message, {
    code: 'AUTHENTICATION_REQUIRED',
    statusCode: 401,
    expose: true,
  });
}

export function forbidden(
  message = 'You do not have permission to perform this action.',
): ApiError {
  return new ApiError(message, {
    code: 'ACCESS_DENIED',
    statusCode: 403,
    expose: true,
  });
}

export function notFound(
  message = 'The requested resource was not found.',
): ApiError {
  return new ApiError(message, {
    code: 'RESOURCE_NOT_FOUND',
    statusCode: 404,
    expose: true,
  });
}

export function methodNotAllowed(
  message = 'The requested method is not supported.',
): ApiError {
  return new ApiError(message, {
    code: 'METHOD_NOT_ALLOWED',
    statusCode: 405,
    expose: true,
  });
}

export function payloadTooLarge(): ApiError {
  return new ApiError(
    'The submitted request is too large.',
    {
      code: 'PAYLOAD_TOO_LARGE',
      statusCode: 413,
      expose: true,
    },
  );
}

export function rateLimited(): ApiError {
  return new ApiError(
    'Too many requests. Please try again later.',
    {
      code: 'RATE_LIMITED',
      statusCode: 429,
      expose: true,
    },
  );
}

export function upstreamFailure(
  cause?: unknown,
): ApiError {
  return new ApiError(
    'An external service could not process the request.',
    {
      code: 'UPSTREAM_FAILURE',
      statusCode: 502,
      expose: false,
      cause,
    },
  );
}

export function upstreamTimeout(
  cause?: unknown,
): ApiError {
  return new ApiError(
    'An external service took too long to respond.',
    {
      code: 'UPSTREAM_TIMEOUT',
      statusCode: 504,
      expose: false,
      cause,
    },
  );
}

export function serviceUnavailable(
  cause?: unknown,
): ApiError {
  return new ApiError(
    'The service is temporarily unavailable.',
    {
      code: 'SERVICE_UNAVAILABLE',
      statusCode: 503,
      expose: false,
      cause,
    },
  );
}

export function internalError(
  cause?: unknown,
): ApiError {
  return new ApiError(
    API_ERROR_CONSTANTS.DEFAULT_MESSAGE,
    {
      code: 'INTERNAL_ERROR',
      statusCode: 500,
      expose: false,
      cause,
    },
  );
}

/* =============================================================================
 * REQUEST IDENTIFICATION
 * =============================================================================
 */

export function getRequestId(
  req?: ApiErrorRequest,
): string {
  const supplied = req?.requestId;

  if (
    typeof supplied === 'string' &&
    supplied.length > 0 &&
    supplied.length <= API_ERROR_CONSTANTS.MAX_REQUEST_ID_LENGTH &&
    /^[a-zA-Z0-9._:-]+$/.test(supplied)
  ) {
    return supplied;
  }

  const headerValue = req?.headers?.['x-request-id'];

  if (
    typeof headerValue === 'string' &&
    headerValue.length > 0 &&
    headerValue.length <= API_ERROR_CONSTANTS.MAX_REQUEST_ID_LENGTH &&
    /^[a-zA-Z0-9._:-]+$/.test(headerValue)
  ) {
    return headerValue;
  }

  return globalThis.crypto?.randomUUID?.() ??
    `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/* =============================================================================
 * ERROR NORMALIZATION
 * =============================================================================
 */

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (error instanceof SyntaxError) {
    return badRequest('The request contains invalid JSON.');
  }

  if (error instanceof Error) {
    return internalError(error);
  }

  return internalError(error);
}

function safeMessage(error: ApiError): string {
  if (error.expose) {
    return error.message.slice(
      0,
      API_ERROR_CONSTANTS.MAX_ERROR_MESSAGE_LENGTH,
    );
  }

  return PUBLIC_MESSAGES[error.code] ??
    API_ERROR_CONSTANTS.DEFAULT_MESSAGE;
}

/* =============================================================================
 * SAFE ERROR DETAILS
 * =============================================================================
 */

function sanitizeDetails(
  details: unknown,
): unknown {
  if (details === undefined || details === null) {
    return undefined;
  }

  if (Array.isArray(details)) {
    return details.map((item) => sanitizeDetails(item));
  }

  if (typeof details === 'string') {
    return details.slice(0, 300);
  }

  if (
    typeof details === 'number' ||
    typeof details === 'boolean'
  ) {
    return details;
  }

  if (typeof details !== 'object') {
    return undefined;
  }

  if (details instanceof Error) {
    return undefined;
  }

  if (
    Object.getPrototypeOf(details) !== Object.prototype &&
    Object.getPrototypeOf(details) !== null
  ) {
    return undefined;
  }

  const result: Record<string, unknown> = Object.create(null);

  const sensitiveKeys = new Set([
    'password',
    'token',
    'authorization',
    'secret',
    'access_token',
    'refresh_token',
    'otp',
    'email',
    'phone',
    'mobile',
    'document',
    'file',
    'cookie',
    'headers',
  ]);

  for (const [key, value] of Object.entries(details)) {
    if (sensitiveKeys.has(key.toLowerCase())) {
      continue;
    }

    if (
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype'
    ) {
      continue;
    }

    result[key] = sanitizeDetails(value);
  }

  return result;
}

/* =============================================================================
 * RESPONSE CREATION
 * =============================================================================
 */

export function createErrorResponse(
  error: unknown,
  requestId: string,
  options: ErrorHandlerOptions = {},
): ApiErrorResponse {
  const normalized = normalizeApiError(error);

  const response: ApiErrorResponse = {
    success: false,
    error: {
      code: normalized.code,
      message: safeMessage(normalized),
    },
    requestId,
  };

  if (
    options.includeDetails === true &&
    normalized.expose &&
    normalized.details !== undefined
  ) {
    response.error.details = sanitizeDetails(
      normalized.details,
    );
  }

  return response;
}

/* =============================================================================
 * STRUCTURED ERROR LOGGING
 * =============================================================================
 */

function safePath(url?: string): string {
  if (!url) return '/';

  try {
    const parsed = new URL(url, 'http://localhost');
    return parsed.pathname.slice(
      0,
      API_ERROR_CONSTANTS.MAX_PATH_LENGTH,
    );
  } catch {
    return '/';
  }
}

export function createErrorLogEntry(
  error: unknown,
  req: ApiErrorRequest | undefined,
  requestId: string,
): ErrorLogEntry {
  const normalized = normalizeApiError(error);

  return {
    timestamp: new Date().toISOString(),
    level: normalized.statusCode >= 500 ? 'error' : 'warn',
    requestId,
    method: typeof req?.method === 'string'
      ? req.method.slice(0, 20)
      : 'UNKNOWN',
    path: safePath(req?.url),
    statusCode: normalized.statusCode,
    code: normalized.code,
    message: normalized.expose
      ? normalized.message.slice(0, 300)
      : 'An internal API error occurred.',
    errorName: normalized.name,
  };
}

export function logApiError(
  error: unknown,
  req: ApiErrorRequest | undefined,
  requestId: string,
): void {
  const entry = createErrorLogEntry(
    error,
    req,
    requestId,
  );

  const serialized = JSON.stringify(entry);

  if (entry.level === 'error') {
    console.error(serialized);
  } else {
    console.warn(serialized);
  }
}

/* =============================================================================
 * HTTP ERROR HANDLER
 * =============================================================================
 */

export function handleApiError(
  error: unknown,
  req: ApiErrorRequest | undefined,
  res: ApiErrorResponseWriter,
  options: ErrorHandlerOptions = {},
): ApiErrorResponse {
  const normalized = normalizeApiError(error);
  const requestId = getRequestId(req);

  if (options.logErrors !== false) {
    logApiError(normalized, req, requestId);
  }

  const response = createErrorResponse(
    normalized,
    requestId,
    options,
  );

  res.statusCode = normalized.statusCode;

  res.setHeader?.(
    'Content-Type',
    'application/json; charset=utf-8',
  );

  res.setHeader?.('Cache-Control', 'no-store');
  res.setHeader?.('X-Content-Type-Options', 'nosniff');
  res.setHeader?.('X-Request-ID', requestId);

  if (typeof res.status === 'function') {
    res.status(normalized.statusCode);
  }

  if (typeof res.json === 'function') {
    res.json(response);
  } else {
    res.end?.(JSON.stringify(response));
  }

  return response;
}

/* =============================================================================
 * ASYNC HANDLER WRAPPER
 * =============================================================================
 */

export type AsyncApiHandler<TRequest, TResponse> = (
  req: TRequest,
  res: TResponse,
) => Promise<unknown> | unknown;

export function withApiErrorHandling<
  TRequest extends ApiErrorRequest,
  TResponse extends ApiErrorResponseWriter,
>(
  handler: AsyncApiHandler<TRequest, TResponse>,
  options: ErrorHandlerOptions = {},
): AsyncApiHandler<TRequest, TResponse> {
  return async (req, res) => {
    try {
      return await handler(req, res);
    } catch (error) {
      return handleApiError(
        error,
        req,
        res,
        options,
      );
    }
  };
}

/* =============================================================================
 * EXPORT COLLECTION
 * =============================================================================
 */

export const errorHandler = Object.freeze({
  normalizeApiError,
  getRequestId,
  createErrorResponse,
  createErrorLogEntry,
  logApiError,
  handleApiError,
  withApiErrorHandling,
});

export default errorHandler;
