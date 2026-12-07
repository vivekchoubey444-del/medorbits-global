
/**
 * MedOrbits -- Shared API HTTP Utilities
 * File: /app/api/__lib/http.js
 * Version: 3.0.1
 *
 * Requirements:
 * - Node.js >= 22
 * - ES Modules
 *
 * Compatible with standard Web Request and Response APIs.
 */

import { randomUUID } from "node:crypto";

import {
  HTTP_STATUS,
  ERROR_CODES,
} from "../../../config/constants.js";

const DEFAULT_JSON_HEADERS = Object.freeze({
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
});

const SENSITIVE_KEYS = new Set([
  "password",
  "passwd",
  "secret",
  "token",
  "access_token",
  "refresh_token",
  "authorization",
  "cookie",
  "session",
  "api_key",
  "apikey",
  "private_key",
  "card_number",
  "cvv",
]);

export class HttpError extends Error {
  constructor(
    message,
    statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR,
    options = {},
  ) {
    super(message, options);

    this.name = "HttpError";
    this.statusCode = statusCode;
    this.code = options.code ?? ERROR_CODES.INTERNAL_ERROR;
    this.expose = options.expose ?? statusCode < 500;
    this.details = options.details;
  }
}

function isValidStatusCode(statusCode) {
  return (
    Number.isInteger(statusCode) &&
    statusCode >= 100 &&
    statusCode <= 599
  );
}

function normalizeHeaders(headers = {}) {
  const result = new Headers(DEFAULT_JSON_HEADERS);

  const suppliedHeaders = new Headers(headers);

  for (const [name, value] of suppliedHeaders.entries()) {
    result.set(name, value);
  }

  return result;
}

function sanitizeValue(value, seen = new WeakSet()) {
  if (
    value === null ||
    typeof value !== "object"
  ) {
    return value;
  }

  if (seen.has(value)) {
    return "[Circular]";
  }

  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, seen));
  }

  const sanitized = {};

  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = "[REDACTED]";
      continue;
    }

    sanitized[key] = sanitizeValue(item, seen);
  }

  return sanitized;
}

function createRequestId(request) {
  const incoming = request?.headers?.get("x-request-id");

  if (
    incoming &&
    /^[a-zA-Z0-9._-]{1,128}$/.test(incoming)
  ) {
    return incoming;
  }

  return randomUUID();
}

function createResponse(body, status, headers = {}) {
  if (!isValidStatusCode(status)) {
    throw new TypeError("Invalid HTTP status code.");
  }

  return new Response(body, {
    status,
    headers: normalizeHeaders(headers),
  });
}

/**
 * Create a standardized JSON response.
 */
export function json(
  data,
  status = HTTP_STATUS.OK,
  headers = {},
) {
  let serialized;

  try {
    serialized = JSON.stringify(data);
  } catch (error) {
    throw new TypeError(
      "Response data could not be serialized as JSON.",
      { cause: error },
    );
  }

  if (serialized === undefined) {
    throw new TypeError(
      "Response data must be JSON serializable.",
    );
  }

  return createResponse(serialized, status, headers);
}

/**
 * Create a successful API response.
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

  const payload = {
    success: true,
    message,
    data,
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return json(payload, status, headers);
}

/**
 * Create a standardized API error response.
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

  const payload = {
    success: false,
    error: {
      code,
      message,
    },
  };

  if (details !== undefined) {
    payload.error.details = sanitizeValue(details);
  }

  if (requestId) {
    payload.requestId = requestId;
  }

  return json(payload, status, headers);
}

/**
 * Convert internal errors to safe public API responses.
 */
export function handleError(error, options = {}) {
  const {
    requestId,
    headers = {},
    logger = console,
  } = options;

  if (error instanceof HttpError) {
    return errorResponse(
      error.expose
        ? error.message
        : "An unexpected error occurred.",
      {
        status: error.statusCode,
        code: error.code,
        details: error.expose ? error.details : undefined,
        requestId,
        headers,
      },
    );
  }

  logger.error?.(
    "[MedOrbits API] Unhandled request error:",
    {
      requestId,
      name: error?.name,
      message: error?.message,
    },
  );

  return errorResponse(
    "An unexpected error occurred.",
    {
      status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
      code: ERROR_CODES.INTERNAL_ERROR,
      requestId,
      headers,
    },
  );
}

/**
 * Read and parse a JSON request body.
 */
export async function readJson(
  request,
  options = {},
) {
  const {
    maxBytes = 1_048_576,
    required = true,
  } = options;

  if (!request || typeof request.json !== "function") {
    throw new TypeError("A valid Request object is required.");
  }

  const contentType = request.headers.get("content-type") ?? "";

  if (!contentType.toLowerCase().includes("application/json")) {
    throw new HttpError(
      "Content-Type must be application/json.",
      HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
      },
    );
  }

  const contentLength = request.headers.get("content-length");

  if (contentLength !== null) {
    const declaredLength = Number(contentLength);

    if (
      !Number.isSafeInteger(declaredLength) ||
      declaredLength < 0
    ) {
      throw new HttpError(
        "Invalid Content-Length header.",
        HTTP_STATUS.BAD_REQUEST,
        {
          code: ERROR_CODES.VALIDATION_ERROR,
        },
      );
    }

    if (declaredLength > maxBytes) {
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
    rawBody = await request.text();
  } catch (cause) {
    throw new HttpError(
      "Unable to read request body.",
      HTTP_STATUS.BAD_REQUEST,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
        cause,
      },
    );
  }

  const actualBytes = Buffer.byteLength(rawBody, "utf8");

  if (actualBytes > maxBytes) {
    throw new HttpError(
      "Request body is too large.",
      HTTP_STATUS.PAYLOAD_TOO_LARGE,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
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

/**
 * Validate allowed HTTP methods.
 */
export function requireMethod(request, allowedMethods = []) {
  if (!request || typeof request.method !== "string") {
    throw new TypeError("A valid Request object is required.");
  }

  if (!Array.isArray(allowedMethods) || allowedMethods.length === 0) {
    throw new TypeError(
      "At least one allowed HTTP method is required.",
    );
  }

  const allowed = allowedMethods.map((method) =>
    String(method).toUpperCase(),
  );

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

/**
 * Add request ID and security headers to a response.
 */
export function withRequestContext(
  response,
  request,
  options = {},
) {
  if (!(response instanceof Response)) {
    throw new TypeError("A valid Response object is required.");
  }

  const requestId = createRequestId(request);

  const headers = new Headers(response.headers);

  headers.set("X-Request-ID", requestId);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set(
    "Referrer-Policy",
    "strict-origin-when-cross-origin",
  );

  if (options.noStore !== false) {
    headers.set("Cache-Control", "no-store");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Execute an API handler with standardized error handling.
 */
export async function withApiHandler(
  request,
  handler,
  options = {},
) {
  if (typeof handler !== "function") {
    throw new TypeError("API handler must be a function.");
  }

  const requestId = createRequestId(request);

  try {
    const response = await handler(request, {
      requestId,
    });

    if (!(response instanceof Response)) {
      throw new TypeError(
        "API handler must return a Response object.",
      );
    }

    return withRequestContext(
      response,
      request,
      options,
    );
  } catch (error) {
    const response = handleError(error, {
      requestId,
      logger: options.logger ?? console,
    });

    return withRequestContext(
      response,
      request,
      options,
    );
  }
}

export default Object.freeze({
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
