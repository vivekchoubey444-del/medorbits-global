/**
 * =============================================================================
 * MedOrbits Global -- Shared API HTTP Utilities
 * =============================================================================
 *
 * File:        /app/api/__lib/http.js
 * Version:     3.1.0
 * Package:     @medorbits/api
 * Classification: Internal Infrastructure
 *
 * PURPOSE
 * -----------------------------------------------------------------------------
 * Centralized HTTP utilities for MedOrbits API endpoints.
 *
 * FEATURES
 * -----------------------------------------------------------------------------
 * - Standardized JSON responses.
 * - Structured success and error envelopes.
 * - HTTP exception handling.
 * - Request ID generation and correlation.
 * - Request body size enforcement.
 * - Strict JSON content-type validation.
 * - Recursive sensitive-data redaction.
 * - HTTP method validation.
 * - Security response headers.
 * - Safe structured error logging.
 * - Request cancellation support.
 * - Standard Web Request / Response compatibility.
 *
 * REQUIREMENTS
 * -----------------------------------------------------------------------------
 * - Node.js >= 22
 * - ES Modules
 * - Standard Web APIs
 *
 * DEPENDENCIES
 * -----------------------------------------------------------------------------
 * - /config/constants.js
 *
 * SECURITY
 * -----------------------------------------------------------------------------
 * - Never expose internal stack traces.
 * - Never expose database credentials.
 * - Never trust client-supplied request IDs without validation.
 * - Enforce actual request body size limits.
 * - Avoid logging request bodies or authentication credentials.
 *
 * =============================================================================
 */

import { randomUUID } from "node:crypto";

import {
  HTTP_STATUS,
  ERROR_CODES,
} from "../../../config/constants.js";

// =============================================================================
// CONSTANTS
// =============================================================================

const DEFAULT_JSON_HEADERS = Object.freeze({
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
});

const REQUEST_ID_HEADER = "X-Request-ID";

const DEFAULT_MAX_BODY_BYTES = 1_048_576;

const MAX_REQUEST_ID_LENGTH = 128;

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{1,128}$/;

const SENSITIVE_KEYS = new Set([
  "password",
  "passwd",
  "passphrase",
  "secret",
  "token",
  "access_token",
  "refresh_token",
  "id_token",
  "authorization",
  "proxy_authorization",
  "cookie",
  "set_cookie",
  "session",
  "session_id",
  "api_key",
  "apikey",
  "client_secret",
  "private_key",
  "card_number",
  "cardnumber",
  "cvv",
  "cvc",
  "pin",
  "otp",
  "totp",
  "recovery_code",
  "security_code",
]);

const DEFAULT_ERROR_MESSAGE =
  "An unexpected error occurred.";

const DEFAULT_PUBLIC_ERROR_MESSAGE =
  "The request could not be completed.";

const JSON_CONTENT_TYPE_PATTERN =
  /^application\/(?:[a-z0-9!#$&^_.+-]+\+)?json(?:\s*;|$)/i;

// =============================================================================
// HTTP ERROR CLASS
// =============================================================================

/**
 * Standardized HTTP exception.
 */
export class HttpError extends Error {
  /**
   * @param {string} message
   * @param {number} [statusCode]
   * @param {{
   *   code?: string,
   *   expose?: boolean,
   *   details?: unknown,
   *   cause?: unknown
   * }} [options]
   */
  constructor(
    message,
    statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR,
    options = {},
  ) {
    if (typeof message !== "string" || !message.trim()) {
      throw new TypeError(
        "HTTP error message must be a non-empty string.",
      );
    }

    if (!isValidStatusCode(statusCode)) {
      throw new TypeError(
        "Invalid HTTP error status code.",
      );
    }

    super(message, {
      cause: options.cause,
    });

    this.name = "HttpError";

    this.statusCode = statusCode;

    this.code =
      options.code ?? ERROR_CODES.INTERNAL_ERROR;

    this.expose =
      options.expose ?? statusCode < 500;

    this.details = options.details;

    Error.captureStackTrace?.(
      this,
      HttpError,
    );
  }
}

// =============================================================================
// VALIDATION UTILITIES
// =============================================================================

/**
 * Validate HTTP status code.
 *
 * @param {number} statusCode
 * @returns {boolean}
 */
function isValidStatusCode(statusCode) {
  return (
    Number.isInteger(statusCode) &&
    statusCode >= 100 &&
    statusCode <= 599
  );
}

/**
 * Validate error code.
 *
 * @param {unknown} code
 * @returns {string}
 */
function normalizeErrorCode(code) {
  if (
    typeof code === "string" &&
    /^[A-Z0-9_-]{1,100}$/.test(code)
  ) {
    return code;
  }

  return ERROR_CODES.INTERNAL_ERROR;
}

/**
 * Validate request body size configuration.
 *
 * @param {number} maxBytes
 */
function validateMaxBytes(maxBytes) {
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 0
  ) {
    throw new TypeError(
      "maxBytes must be a non-negative safe integer.",
    );
  }
}

/**
 * Validate a Request object.
 *
 * @param {unknown} request
 */
function validateRequest(request) {
  if (
    !request ||
    typeof request !== "object" ||
    typeof request.headers?.get !== "function"
  ) {
    throw new TypeError(
      "A valid Request object is required.",
    );
  }
}

// =============================================================================
// HEADER UTILITIES
// =============================================================================

/**
 * Normalize response headers.
 *
 * @param {HeadersInit} [headers]
 * @returns {Headers}
 */
function normalizeHeaders(headers = {}) {
  const result = new Headers(DEFAULT_JSON_HEADERS);

  const supplied = new Headers(headers);

  for (const [name, value] of supplied.entries()) {
    result.set(name, value);
  }

  return result;
}

/**
 * Generate or validate a request identifier.
 *
 * Client-provided IDs are accepted only when they match
 * the strict identifier pattern.
 *
 * @param {Request} request
 * @returns {string}
 */
function createRequestId(request) {
  const incoming =
    request?.headers?.get("x-request-id");

  if (
    typeof incoming === "string" &&
    incoming.length <= MAX_REQUEST_ID_LENGTH &&
    REQUEST_ID_PATTERN.test(incoming)
  ) {
    return incoming;
  }

  return randomUUID();
}

/**
 * Apply standard security headers.
 *
 * @param {Headers} headers
 * @param {object} options
 */
function applySecurityHeaders(headers, options = {}) {
  headers.set(
    "X-Content-Type-Options",
    "nosniff",
  );

  headers.set(
    "X-Frame-Options",
    "DENY",
  );

  headers.set(
    "Referrer-Policy",
    "strict-origin-when-cross-origin",
  );

  if (options.noStore !== false) {
    headers.set(
      "Cache-Control",
      "no-store",
    );
  }

  return headers;
}

// =============================================================================
// RESPONSE UTILITIES
// =============================================================================

/**
 * Create a standard Response object.
 *
 * @param {BodyInit|null} body
 * @param {number} status
 * @param {HeadersInit} [headers]
 * @returns {Response}
 */
function createResponse(
  body,
  status,
  headers = {},
) {
  if (!isValidStatusCode(status)) {
    throw new TypeError(
      "Invalid HTTP status code.",
    );
  }

  if (status === 204 || status === 205 || status === 304) {
    body = null;
  }

  return new Response(body, {
    status,
    headers: normalizeHeaders(headers),
  });
}

/**
 * Create a standardized JSON response.
 *
 * @param {unknown} data
 * @param {number} [status]
 * @param {HeadersInit} [headers]
 * @returns {Response}
 */
export function json(
  data,
  status = HTTP_STATUS.OK,
  headers = {},
) {
  let serialized;

  try {
    serialized = JSON.stringify(data);
  } catch (cause) {
    throw new TypeError(
      "Response data could not be serialized as JSON.",
      { cause },
    );
  }

  if (serialized === undefined) {
    throw new TypeError(
      "Response data must be JSON serializable.",
    );
  }

  if (
    status === 204 ||
    status === 205 ||
    status === 304
  ) {
    return createResponse(
      null,
      status,
      headers,
    );
  }

  return createResponse(
    serialized,
    status,
    headers,
  );
}

/**
 * Create a standardized successful API response.
 *
 * @param {unknown} [data]
 * @param {{
 *   status?: number,
 *   message?: string,
 *   headers?: HeadersInit,
 *   meta?: unknown
 * }} [options]
 * @returns {Response}
 */
export function success(
  data = null,
  options = {},
) {
  const {
    status = HTTP_STATUS.OK,
    message = "Request completed successfully.",
    headers = {},
    meta,
  } = options;

  if (
    typeof message !== "string" ||
    !message.trim()
  ) {
    throw new TypeError(
      "Success message must be a non-empty string.",
    );
  }

  if (status < 200 || status >= 300) {
    throw new TypeError(
      "Success responses require a 2xx HTTP status.",
    );
  }

  const payload = {
    success: true,
    message,
    data,
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return json(
    payload,
    status,
    headers,
  );
}

// =============================================================================
// SENSITIVE DATA SANITIZATION
// =============================================================================

/**
 * Determine whether a property is sensitive.
 *
 * @param {string} key
 * @returns {boolean}
 */
function isSensitiveKey(key) {
  const normalized = key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();

  return SENSITIVE_KEYS.has(normalized);
}

/**
 * Recursively sanitize data.
 *
 * Uses an ancestor WeakSet to detect actual circular references
 * without incorrectly treating repeated references as circular.
 *
 * @param {unknown} value
 * @param {WeakSet<object>} ancestors
 * @returns {unknown}
 */
function sanitizeValue(
  value,
  ancestors = new WeakSet(),
) {
  if (
    value === null ||
    typeof value !== "object"
  ) {
    return value;
  }

  if (ancestors.has(value)) {
    return "[Circular]";
  }

  ancestors.add(value);

  try {
    if (Array.isArray(value)) {
      return value.map((item) =>
        sanitizeValue(item, ancestors),
      );
    }

    if (
      value instanceof Date
    ) {
      return Number.isNaN(value.getTime())
        ? null
        : value.toISOString();
    }

    if (
      value instanceof Error
    ) {
      return {
        name: value.name,
        message: "Internal error",
      };
    }

    if (
      value instanceof Map ||
      value instanceof Set
    ) {
      return "[Unsupported Object]";
    }

    const sanitized = {};

    for (const [key, item] of Object.entries(value)) {
      if (isSensitiveKey(key)) {
        sanitized[key] = "[REDACTED]";
        continue;
      }

      sanitized[key] = sanitizeValue(
        item,
        ancestors,
      );
    }

    return sanitized;
  } finally {
    ancestors.delete(value);
  }
}

// =============================================================================
// ERROR RESPONSES
// =============================================================================

/**
 * Create a standardized API error response.
 *
 * @param {string} message
 * @param {{
 *   status?: number,
 *   code?: string,
 *   details?: unknown,
 *   headers?: HeadersInit,
 *   requestId?: string
 * }} [options]
 * @returns {Response}
 */
export function errorResponse(
  message,
  options = {},
) {
  const {
    status = HTTP_STATUS.INTERNAL_SERVER_ERROR,
    code = ERROR_CODES.INTERNAL_ERROR,
    details,
    headers = {},
    requestId,
  } = options;

  if (
    typeof message !== "string" ||
    !message.trim()
  ) {
    throw new TypeError(
      "Error response message must be a non-empty string.",
    );
  }

  if (!isValidStatusCode(status)) {
    throw new TypeError(
      "Invalid HTTP status code.",
    );
  }

  const payload = {
    success: false,
    error: {
      code: normalizeErrorCode(code),
      message,
    },
  };

  if (details !== undefined) {
    payload.error.details = sanitizeValue(details);
  }

  if (
    typeof requestId === "string" &&
    REQUEST_ID_PATTERN.test(requestId)
  ) {
    payload.requestId = requestId;
  }

  return json(
    payload,
    status,
    headers,
  );
}

/**
 * Safely log an internal error.
 *
 * Does not log error messages, SQL, request bodies,
 * headers, credentials, or stack traces.
 *
 * @param {unknown} error
 * @param {object} options
 */
function logError(error, options = {}) {
  const logger = options.logger ?? console;

  const record = Object.freeze({
    event: "api.request.error",
    requestId: options.requestId,
    errorName:
      typeof error?.name === "string"
        ? error.name
        : "UnknownError",
    errorCode:
      normalizeErrorCode(error?.code),
    statusCode:
      isValidStatusCode(error?.statusCode)
        ? error.statusCode
        : HTTP_STATUS.INTERNAL_SERVER_ERROR,
  });

  try {
    logger.error?.(
      "[MedOrbits API]",
      record,
    );
  } catch {
    // Logging failures must not break API responses.
  }
}

/**
 * Convert internal errors into safe API responses.
 *
 * @param {unknown} error
 * @param {{
 *   requestId?: string,
 *   headers?: HeadersInit,
 *   logger?: Console
 * }} [options]
 * @returns {Response}
 */
export function handleError(
  error,
  options = {},
) {
  const {
    requestId,
    headers = {},
  } = options;

  if (error instanceof HttpError) {
    return errorResponse(
      error.expose
        ? error.message
        : DEFAULT_ERROR_MESSAGE,
      {
        status: error.statusCode,
        code: error.code,
        details: error.expose
          ? error.details
          : undefined,
        requestId,
        headers,
      },
    );
  }

  logError(error, {
    ...options,
    requestId,
  });

  return errorResponse(
    DEFAULT_ERROR_MESSAGE,
    {
      status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
      code: ERROR_CODES.INTERNAL_ERROR,
      requestId,
      headers,
    },
  );
}

// =============================================================================
// REQUEST BODY PARSING
// =============================================================================

/**
 * Validate JSON content type.
 *
 * Supports application/json and application/*+json.
 *
 * @param {string} contentType
 * @returns {boolean}
 */
function isJsonContentType(contentType) {
  return JSON_CONTENT_TYPE_PATTERN.test(
    contentType.trim(),
  );
}

/**
 * Read a request body with an enforced byte limit.
 *
 * @param {Request} request
 * @param {number} maxBytes
 * @returns {Promise<string>}
 */
async function readLimitedBody(
  request,
  maxBytes,
) {
  if (!request.body) {
    return "";
  }

  const reader = request.body.getReader();

  const chunks = [];

  let totalBytes = 0;

  try {
    while (true) {
      if (request.signal?.aborted) {
        throw new DOMException(
          "Request was aborted.",
          "AbortError",
        );
      }

      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > maxBytes) {
        try {
          await reader.cancel("Request body too large.");
        } catch {
          // Ignore cancellation errors.
        }

        throw new HttpError(
          "Request body is too large.",
          HTTP_STATUS.PAYLOAD_TOO_LARGE,
          {
            code: ERROR_CODES.VALIDATION_ERROR,
          },
        );
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);

  let offset = 0;

  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder(
    "utf-8",
    { fatal: true },
  ).decode(combined);
}

/**
 * Read and parse a JSON request body.
 *
 * Enforces both declared Content-Length and actual streamed
 * body size. Content-Length is not trusted as the only limit.
 *
 * @param {Request} request
 * @param {{
 *   maxBytes?: number,
 *   required?: boolean
 * }} [options]
 * @returns {Promise<unknown|null>}
 */
export async function readJson(
  request,
  options = {},
) {
  validateRequest(request);

  const {
    maxBytes = DEFAULT_MAX_BODY_BYTES,
    required = true,
  } = options;

  validateMaxBytes(maxBytes);

  if (typeof required !== "boolean") {
    throw new TypeError(
      "required must be a boolean.",
    );
  }

  const contentType =
    request.headers.get("content-type") ?? "";

  if (!isJsonContentType(contentType)) {
    throw new HttpError(
      "Content-Type must be application/json.",
      HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
      },
    );
  }

  const contentLength =
    request.headers.get("content-length");

  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength.trim())) {
      throw new HttpError(
        "Invalid Content-Length header.",
        HTTP_STATUS.BAD_REQUEST,
        {
          code: ERROR_CODES.VALIDATION_ERROR,
        },
      );
    }

    const declaredLength = Number(contentLength);

    if (
      !Number.isSafeInteger(declaredLength) ||
      declaredLength > maxBytes
    ) {
      throw new HttpError(
        "Request body is too large.",
        HTTP_STATUS.PAYLOAD_TOO_LARGE,
        {
          code: ERROR_CODES.VALIDATION_ERROR,
        },
      );
    }
  }

  let rawBody;

  try {
    rawBody = await readLimitedBody(
      request,
      maxBytes,
    );
  } catch (cause) {
    if (cause instanceof HttpError) {
      throw cause;
    }

    if (cause?.name === "AbortError") {
      throw new HttpError(
        "Request was cancelled.",
        HTTP_STATUS.BAD_REQUEST,
        {
          code: ERROR_CODES.VALIDATION_ERROR,
          cause,
        },
      );
    }

    throw new HttpError(
      "Unable to read request body.",
      HTTP_STATUS.BAD_REQUEST,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
        cause,
      },
    );
  }

  if (!rawBody.trim()) {
    if (!required) {
      return null;
    }

    throw new HttpError(
      "Request body is required.",
      HTTP_STATUS.BAD_REQUEST,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
      },
    );
  }

  try {
    return JSON.parse(rawBody);
  } catch (cause) {
    throw new HttpError(
      "Request body contains invalid JSON.",
      HTTP_STATUS.BAD_REQUEST,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
        cause,
      },
    );
  }
}

// =============================================================================
// HTTP METHOD VALIDATION
// =============================================================================

/**
 * Validate allowed HTTP methods.
 *
 * @param {Request} request
 * @param {string[]} allowedMethods
 * @returns {boolean}
 */
export function requireMethod(
  request,
  allowedMethods = [],
) {
  if (
    !request ||
    typeof request.method !== "string"
  ) {
    throw new TypeError(
      "A valid Request object is required.",
    );
  }

  if (
    !Array.isArray(allowedMethods) ||
    allowedMethods.length === 0
  ) {
    throw new TypeError(
      "At least one allowed HTTP method is required.",
    );
  }

  const allowed = [
    ...new Set(
      allowedMethods.map((method) => {
        if (
          typeof method !== "string" ||
          !/^[A-Z]+$/i.test(method.trim())
        ) {
          throw new TypeError(
            "Invalid allowed HTTP method.",
          );
        }

        return method.toUpperCase();
      }),
    ),
  ];

  const actual = request.method.toUpperCase();

  if (!allowed.includes(actual)) {
    throw new HttpError(
      "HTTP method not allowed.",
      HTTP_STATUS.METHOD_NOT_ALLOWED,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
        details: {
          allowedMethods: allowed,
        },
      },
    );
  }

  return true;
}

// =============================================================================
// REQUEST CONTEXT
// =============================================================================

/**
 * Add request correlation and security headers.
 *
 * @param {Response} response
 * @param {Request} request
 * @param {{
 *   noStore?: boolean,
 *   requestId?: string
 * }} [options]
 * @returns {Response}
 */
export function withRequestContext(
  response,
  request,
  options = {},
) {
  if (!(response instanceof Response)) {
    throw new TypeError(
      "A valid Response object is required.",
    );
  }

  const requestId =
    options.requestId ?? createRequestId(request);

  if (
    typeof requestId !== "string" ||
    !REQUEST_ID_PATTERN.test(requestId)
  ) {
    throw new TypeError(
      "Invalid request ID.",
    );
  }

  const headers = new Headers(response.headers);

  headers.set(
    REQUEST_ID_HEADER,
    requestId,
  );

  applySecurityHeaders(
    headers,
    options,
  );

  return new Response(
    response.body,
    {
      status: response.status,
      statusText: response.statusText,
      headers,
    },
  );
}

// =============================================================================
// API HANDLER WRAPPER
// =============================================================================

/**
 * Execute an API handler with centralized error handling.
 *
 * Handler signature:
 *
 * async function handler(request, { requestId }) {
 *   return success({ message: "OK" });
 * }
 *
 * @param {Request} request
 * @param {(
 *   request: Request,
 *   context: { requestId: string }
 * ) => Promise<Response>|Response} handler
 * @param {{
 *   logger?: Console,
 *   noStore?: boolean
 * }} [options]
 * @returns {Promise<Response>}
 */
export async function withApiHandler(
  request,
  handler,
  options = {},
) {
  validateRequest(request);

  if (typeof handler !== "function") {
    throw new TypeError(
      "API handler must be a function.",
    );
  }

  const requestId = createRequestId(request);

  let response;

  try {
    if (request.signal?.aborted) {
      throw new HttpError(
        "Request was cancelled.",
        HTTP_STATUS.BAD_REQUEST,
        {
          code: ERROR_CODES.VALIDATION_ERROR,
        },
      );
    }

    response = await handler(
      request,
      Object.freeze({
        requestId,
      }),
    );

    if (!(response instanceof Response)) {
      throw new TypeError(
        "API handler must return a Response object.",
      );
    }
  } catch (error) {
    response = handleError(
      error,
      {
        requestId,
        logger: options.logger ?? console,
      },
    );
  }

  return withRequestContext(
    response,
    request,
    {
      noStore: options.noStore,
      requestId,
    },
  );
}

// =============================================================================
// EXPORTS
// =============================================================================

const http = Object.freeze({
  HttpError,

  json,
  success,
  errorResponse,
  handleError,

  readJson,
  requireMethod,

  withRequestContext,
  withApiHandler,
});

export default http;

// =============================================================================
// END OF FILE
// =============================================================================
