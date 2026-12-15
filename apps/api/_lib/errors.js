/**
 * MedOrbits Global | Central API Error Engine
 * File: apps/api/_lib/errors.js
 * Version: 3.0.0
 * Policy: MO-ERROR-001
 * Runtime: Node.js >=22.13.0 | ESM
 */

import { randomUUID } from "node:crypto";

const PRODUCTION = process.env.NODE_ENV === "production";

const STATUS = Object.freeze({
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
});

const MESSAGES = Object.freeze({
  400: "The request is invalid.",
  401: "Authentication is required.",
  403: "You are not authorized to perform this action.",
  404: "The requested resource was not found.",
  405: "The requested method is not allowed.",
  409: "The request conflicts with the current resource state.",
  413: "The request payload is too large.",
  415: "The request media type is not supported.",
  422: "The request could not be processed.",
  429: "Too many requests. Please try again later.",
  500: "An unexpected server error occurred.",
  503: "The service is temporarily unavailable.",
});

/**
 * Base application error.
 */
export class AppError extends Error {
  constructor(message, {
    statusCode = 500,
    code = "INTERNAL_SERVER_ERROR",
    details,
    expose = statusCode < 500,
    cause,
  } = {}) {
    super(message, { cause });
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.expose = expose;
    Error.captureStackTrace?.(this, AppError);
  }
}

/**
 * Specialized HTTP errors.
 */
export class BadRequestError extends AppError {
  constructor(message = MESSAGES[400], options = {}) {
    super(message, { ...options, statusCode: 400, code: "BAD_REQUEST" });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = MESSAGES[401], options = {}) {
    super(message, { ...options, statusCode: 401, code: "UNAUTHORIZED" });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = MESSAGES[403], options = {}) {
    super(message, { ...options, statusCode: 403, code: "FORBIDDEN" });
  }
}

export class NotFoundError extends AppError {
  constructor(message = MESSAGES[404], options = {}) {
    super(message, { ...options, statusCode: 404, code: "NOT_FOUND" });
  }
}

export class ConflictError extends AppError {
  constructor(message = MESSAGES[409], options = {}) {
    super(message, { ...options, statusCode: 409, code: "CONFLICT" });
  }
}

export class ValidationError extends AppError {
  constructor(message = MESSAGES[422], options = {}) {
    super(message, {
      ...options,
      statusCode: 422,
      code: "VALIDATION_ERROR",
    });
  }
}

export class RateLimitError extends AppError {
  constructor(message = MESSAGES[429], options = {}) {
    super(message, {
      ...options,
      statusCode: 429,
      code: "RATE_LIMIT_EXCEEDED",
    });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = MESSAGES[503], options = {}) {
    super(message, {
      ...options,
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  }
}

/**
 * Normalize unknown errors without exposing internal details.
 */
export function normalizeError(error) {
  if (error instanceof AppError) return error;

  return new AppError(
    "An unexpected server error occurred.",
    {
      statusCode: 500,
      code: "INTERNAL_SERVER_ERROR",
      expose: false,
      cause: error,
    },
  );
}

/**
 * Resolve or generate a request correlation ID.
 * Accepts only safe, bounded identifiers.
 */
export function getRequestId(request) {
  const candidate =
    request?.id ??
    request?.headers?.["x-request-id"];

  if (
    typeof candidate === "string" &&
    /^[a-zA-Z0-9._-]{1,128}$/.test(candidate)
  ) {
    return candidate;
  }

  return randomUUID();
}

/**
 * Standard JSON response helper.
 * Supports Express-like and Node.js response interfaces.
 */
export function sendError(response, error, {
  requestId,
} = {}) {
  const normalized = normalizeError(error);
  const status = Number.isInteger(normalized.statusCode) &&
    normalized.statusCode >= 400 &&
    normalized.statusCode <= 599
    ? normalized.statusCode
    : 500;

  const message = normalized.expose && !PRODUCTION
    ? normalized.message
    : MESSAGES[status] ?? MESSAGES[500];

  const payload = {
    success: false,
    error: {
      code: normalized.expose
        ? normalized.code
        : "INTERNAL_SERVER_ERROR",
      message,
      requestId: requestId ?? randomUUID(),
    },
  };

  if (
    !PRODUCTION &&
    normalized.expose &&
    normalized.details !== undefined
  ) {
    payload.error.details = normalized.details;
  }

  if (typeof response?.status === "function") {
    const target = response.status(status);

    if (typeof target.json === "function") {
      return target.json(payload);
    }

    return response.json(payload);
  }

  if (typeof response?.writeHead === "function") {
    response.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });

    return response.end(JSON.stringify(payload));
  }

  throw new TypeError("Unsupported HTTP response interface.");
}

/**
 * Central serverless / Express-compatible error handler.
 */
export function errorHandler(error, request, response, next) {
  const normalized = normalizeError(error);
  const requestId = getRequestId(request);

  // Log metadata only. Never log tokens, passwords or request bodies.
  const log = normalized.statusCode >= 500
    ? console.error
    : console.warn;

  log("[MedOrbits API] Request failed.", {
    requestId,
    code: normalized.code,
    statusCode: normalized.statusCode,
    method: request?.method,
    path: request?.url?.split("?")[0],
  });

  if (response?.headersSent) {
    if (typeof next === "function") return next(error);
    return;
  }

  return sendError(response, normalized, { requestId });
}

/**
 * Convert asynchronous handler failures into the central error handler.
 */
export function asyncHandler(handler) {
  if (typeof handler !== "function") {
    throw new TypeError("asyncHandler requires a function.");
  }

  return function wrappedHandler(request, response, next) {
    return Promise.resolve(
      handler(request, response, next),
    ).catch((error) => {
      if (typeof next === "function") {
        return next(error);
      }

      return errorHandler(error, request, response);
    });
  };
}

/**
 * Standard successful response helper.
 */
export function sendSuccess(response, data, {
  statusCode = 200,
  message = "Request completed successfully.",
  requestId,
} = {}) {
  const payload = {
    success: true,
    message,
    data: data ?? null,
    requestId: requestId ?? randomUUID(),
  };

  if (typeof response?.status === "function") {
    return response.status(statusCode).json(payload);
  }

  if (typeof response?.writeHead === "function") {
    response.writeHead(statusCode, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });

    return response.end(JSON.stringify(payload));
  }

  throw new TypeError("Unsupported HTTP response interface.");
}

/**
 * Public error constants.
 */
export const ERROR_STATUS = STATUS;
export const ERROR_MESSAGES = MESSAGES;

export default Object.freeze({
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
  RateLimitError,
  ServiceUnavailableError,
  normalizeError,
  getRequestId,
  sendError,
  sendSuccess,
  errorHandler,
  asyncHandler,
});
