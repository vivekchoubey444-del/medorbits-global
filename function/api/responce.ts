/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: function/api/responce.ts
 * Version: 2.0.0
 *
 * Purpose:
 *   Shared HTTP response utilities for API handlers.
 *
 * Runtime:
 *   Node.js 20+
 *
 * Features:
 *   - Standard success responses.
 *   - Standard error responses.
 *   - Request ID propagation.
 *   - Pagination responses.
 *   - No-cache and security headers.
 *   - Empty responses.
 *   - File download headers.
 *   - Consistent response contracts.
 * =============================================================================
 */

import type { ServerResponse } from 'node:http';

/* =============================================================================
 * TYPES
 * =============================================================================
 */

export type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (payload: unknown) => ApiResponse;
};

export type ApiSuccessPayload<T = unknown> = {
  success: true;
  message: string;
  data: T;
  requestId?: string;
  timestamp: string;
};

export type ApiErrorPayload = {
  success: false;
  error: string;
  message: string;
  requestId?: string;
  details?: unknown;
  timestamp: string;
};

export type PaginationOptions = {
  page: number;
  limit: number;
  total: number;
};

export type PaginationMetadata = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
};

export type ApiPaginatedPayload<T> = {
  success: true;
  message: string;
  data: T[];
  pagination: PaginationMetadata;
  requestId?: string;
  timestamp: string;
};

export type ResponseOptions = {
  requestId?: string;
  headers?: Record<string, string>;
};

export type DownloadResponseOptions = {
  filename: string;
  contentType: string;
  contentLength?: number;
  cacheControl?: string;
};

/* =============================================================================
 * CONSTANTS
 * =============================================================================
 */

export const RESPONSE_CONSTANTS = Object.freeze({
  DEFAULT_SUCCESS_MESSAGE: 'Request completed successfully.',
  DEFAULT_ERROR_MESSAGE: 'An unexpected error occurred.',
  JSON_CONTENT_TYPE: 'application/json; charset=utf-8',
  MAX_MESSAGE_LENGTH: 500,
  MAX_FILENAME_LENGTH: 255,
  MAX_CONTENT_TYPE_LENGTH: 128,
});

const BASE_HEADERS: Readonly<Record<string, string>> =
  Object.freeze({
    'Content-Type': RESPONSE_CONSTANTS.JSON_CONTENT_TYPE,
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });

/* =============================================================================
 * UTILITIES
 * =============================================================================
 */

function normalizeMessage(
  message: string,
  fallback: string,
): string {
  const normalized = message.trim();

  if (!normalized) return fallback;

  return normalized.slice(
    0,
    RESPONSE_CONSTANTS.MAX_MESSAGE_LENGTH,
  );
}

function normalizeRequestId(
  requestId?: string,
): string | undefined {
  if (
    typeof requestId !== 'string' ||
    !/^[a-zA-Z0-9._:-]{1,128}$/.test(requestId)
  ) {
    return undefined;
  }

  return requestId;
}

function applyHeaders(
  res: ApiResponse,
  headers?: Record<string, string>,
): void {
  for (const [name, value] of Object.entries(BASE_HEADERS)) {
    res.setHeader(name, value);
  }

  if (!headers) return;

  for (const [name, value] of Object.entries(headers)) {
    if (
      typeof value !== 'string' ||
      /[\r\n]/.test(name) ||
      /[\r\n]/.test(value)
    ) {
      continue;
    }

    res.setHeader(name, value);
  }
}

function writeStatus(
  res: ApiResponse,
  statusCode: number,
): void {
  res.statusCode = statusCode;

  if (typeof res.status === 'function') {
    res.status(statusCode);
  }
}

function sendBody(
  res: ApiResponse,
  statusCode: number,
  payload: unknown,
  options: ResponseOptions = {},
): void {
  applyHeaders(res, options.headers);

  const requestId = normalizeRequestId(options.requestId);

  if (requestId) {
    res.setHeader('X-Request-ID', requestId);
  }

  writeStatus(res, statusCode);

  if (typeof res.json === 'function') {
    res.json(payload);
    return;
  }

  res.end(JSON.stringify(payload));
}

function isValidStatusCode(statusCode: number): boolean {
  return (
    Number.isInteger(statusCode) &&
    statusCode >= 100 &&
    statusCode <= 599
  );
}

/* =============================================================================
 * SUCCESS RESPONSE
 * =============================================================================
 */

export function sendSuccess<T>(
  res: ApiResponse,
  data: T,
  message = RESPONSE_CONSTANTS.DEFAULT_SUCCESS_MESSAGE,
  statusCode = 200,
  options: ResponseOptions = {},
): void {
  if (!isValidStatusCode(statusCode) || statusCode < 200 || statusCode >= 300) {
    throw new TypeError('A successful HTTP status code is required.');
  }

  const payload: ApiSuccessPayload<T> = {
    success: true,
    message: normalizeMessage(
      message,
      RESPONSE_CONSTANTS.DEFAULT_SUCCESS_MESSAGE,
    ),
    data,
    timestamp: new Date().toISOString(),
  };

  const requestId = normalizeRequestId(options.requestId);

  if (requestId) {
    payload.requestId = requestId;
  }

  sendBody(res, statusCode, payload, options);
}

/* =============================================================================
 * CREATED RESPONSE
 * =============================================================================
 */

export function sendCreated<T>(
  res: ApiResponse,
  data: T,
  message = 'Resource created successfully.',
  options: ResponseOptions = {},
): void {
  sendSuccess(
    res,
    data,
    message,
    201,
    options,
  );
}

/* =============================================================================
 * NO CONTENT RESPONSE
 * =============================================================================
 */

export function sendNoContent(
  res: ApiResponse,
  options: ResponseOptions = {},
): void {
  applyHeaders(res, options.headers);

  const requestId = normalizeRequestId(options.requestId);

  if (requestId) {
    res.setHeader('X-Request-ID', requestId);
  }

  writeStatus(res, 204);
  res.end();
}

/* =============================================================================
 * ERROR RESPONSE
 * =============================================================================
 */

export function sendError(
  res: ApiResponse,
  statusCode: number,
  error: string,
  message = RESPONSE_CONSTANTS.DEFAULT_ERROR_MESSAGE,
  options: ResponseOptions & {
    details?: unknown;
  } = {},
): void {
  if (
    !isValidStatusCode(statusCode) ||
    statusCode < 400
  ) {
    throw new TypeError('An error HTTP status code is required.');
  }

  const payload: ApiErrorPayload = {
    success: false,
    error: normalizeMessage(error, 'API_ERROR'),
    message: normalizeMessage(
      message,
      RESPONSE_CONSTANTS.DEFAULT_ERROR_MESSAGE,
    ),
    timestamp: new Date().toISOString(),
  };

  const requestId = normalizeRequestId(options.requestId);

  if (requestId) {
    payload.requestId = requestId;
  }

  if (options.details !== undefined) {
    payload.details = options.details;
  }

  sendBody(res, statusCode, payload, options);
}

/* =============================================================================
 * COMMON ERROR RESPONSES
 * =============================================================================
 */

export function sendBadRequest(
  res: ApiResponse,
  message = 'The request is invalid.',
  options: ResponseOptions = {},
): void {
  sendError(res, 400, 'BAD_REQUEST', message, options);
}

export function sendUnauthorized(
  res: ApiResponse,
  message = 'Authentication is required.',
  options: ResponseOptions = {},
): void {
  sendError(res, 401, 'UNAUTHORIZED', message, options);
}

export function sendForbidden(
  res: ApiResponse,
  message = 'You do not have permission to perform this action.',
  options: ResponseOptions = {},
): void {
  sendError(res, 403, 'FORBIDDEN', message, options);
}

export function sendNotFound(
  res: ApiResponse,
  message = 'The requested resource was not found.',
  options: ResponseOptions = {},
): void {
  sendError(res, 404, 'NOT_FOUND', message, options);
}

export function sendMethodNotAllowed(
  res: ApiResponse,
  allowedMethods: string[],
  options: ResponseOptions = {},
): void {
  const validMethods = allowedMethods.filter(
    (method) => /^[A-Z]+$/.test(method),
  );

  if (validMethods.length > 0) {
    res.setHeader('Allow', validMethods.join(', '));
  }

  sendError(
    res,
    405,
    'METHOD_NOT_ALLOWED',
    'The requested HTTP method is not supported.',
    options,
  );
}

export function sendConflict(
  res: ApiResponse,
  message = 'The request conflicts with the current resource state.',
  options: ResponseOptions = {},
): void {
  sendError(res, 409, 'CONFLICT', message, options);
}

export function sendPayloadTooLarge(
  res: ApiResponse,
  message = 'The request body is too large.',
  options: ResponseOptions = {},
): void {
  sendError(res, 413, 'PAYLOAD_TOO_LARGE', message, options);
}

export function sendUnprocessableEntity(
  res: ApiResponse,
  message = 'The submitted data could not be processed.',
  options: ResponseOptions = {},
): void {
  sendError(res, 422, 'UNPROCESSABLE_ENTITY', message, options);
}

export function sendRateLimited(
  res: ApiResponse,
  message = 'Too many requests. Please try again later.',
  options: ResponseOptions = {},
): void {
  sendError(res, 429, 'RATE_LIMITED', message, options);
}

export function sendInternalError(
  res: ApiResponse,
  message = RESPONSE_CONSTANTS.DEFAULT_ERROR_MESSAGE,
  options: ResponseOptions = {},
): void {
  sendError(res, 500, 'INTERNAL_SERVER_ERROR', message, options);
}

export function sendServiceUnavailable(
  res: ApiResponse,
  message = 'The service is temporarily unavailable.',
  options: ResponseOptions = {},
): void {
  sendError(res, 503, 'SERVICE_UNAVAILABLE', message, options);
}

/* =============================================================================
 * PAGINATION
 * =============================================================================
 */

export function createPaginationMetadata(
  options: PaginationOptions,
): PaginationMetadata {
  const { page, limit, total } = options;

  if (
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(limit) ||
    !Number.isSafeInteger(total) ||
    page < 1 ||
    limit < 1 ||
    total < 0
  ) {
    throw new TypeError('Invalid pagination parameters.');
  }

  const totalPages = Math.ceil(total / limit);

  return {
    page,
    limit,
    total,
    totalPages,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };
}

export function sendPaginated<T>(
  res: ApiResponse,
  data: T[],
  pagination: PaginationOptions,
  message = 'Records retrieved successfully.',
  options: ResponseOptions = {},
): void {
  if (!Array.isArray(data)) {
    throw new TypeError('Paginated response data must be an array.');
  }

  const payload: ApiPaginatedPayload<T> = {
    success: true,
    message: normalizeMessage(
      message,
      'Records retrieved successfully.',
    ),
    data,
    pagination: createPaginationMetadata(pagination),
    timestamp: new Date().toISOString(),
  };

  const requestId = normalizeRequestId(options.requestId);

  if (requestId) {
    payload.requestId = requestId;
  }

  sendBody(res, 200, payload, options);
}

/* =============================================================================
 * FILE DOWNLOAD HEADERS
 * =============================================================================
 */

function sanitizeFilename(filename: string): string {
  const safe = filename
    .replace(/[/\\]/g, '_')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[^\w.\- ()]/g, '_')
    .trim()
    .slice(0, RESPONSE_CONSTANTS.MAX_FILENAME_LENGTH);

  return safe || 'download';
}

function encodeRFC5987(value: string): string {
  return encodeURIComponent(value)
    .replace(/['()*]/g, (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
    );
}

export function setDownloadHeaders(
  res: ApiResponse,
  options: DownloadResponseOptions,
): void {
  const filename = sanitizeFilename(options.filename);
  const contentType = options.contentType.trim();

  if (
    !contentType ||
    contentType.length > RESPONSE_CONSTANTS.MAX_CONTENT_TYPE_LENGTH ||
    !/^[\w.+-]+\/[\w.+-]+$/.test(contentType)
  ) {
    throw new TypeError('Invalid download Content-Type.');
  }

  if (
    options.contentLength !== undefined &&
    (
      !Number.isSafeInteger(options.contentLength) ||
      options.contentLength < 0
    )
  ) {
    throw new TypeError('Invalid download Content-Length.');
  }

  setHeader(res, 'Content-Type', contentType);
  setHeader(
    res,
    'Content-Disposition',
    `attachment; filename="${filename}"; filename*=UTF-8''${encodeRFC5987(filename)}`,
  );
  setHeader(
    res,
    'Cache-Control',
    options.cacheControl || 'private, no-store',
  );
  setHeader(res, 'X-Content-Type-Options', 'nosniff');

  if (options.contentLength !== undefined) {
    setHeader(
      res,
      'Content-Length',
      String(options.contentLength),
    );
  }
}

/* =============================================================================
 * RESPONSE HEADER HELPERS
 * =============================================================================
 */

export function setNoCacheHeaders(res: ApiResponse): void {
  setHeader(res, 'Cache-Control', 'no-store, no-cache, must-revalidate');
  setHeader(res, 'Pragma', 'no-cache');
  setHeader(res, 'Expires', '0');
}

export function setSecurityHeaders(res: ApiResponse): void {
  setHeader(res, 'X-Content-Type-Options', 'nosniff');
  setHeader(res, 'Referrer-Policy', 'no-referrer');
  setHeader(res, 'X-Frame-Options', 'DENY');
}

/* =============================================================================
 * EXPORT COLLECTION
 * =============================================================================
 */

export const responseUtils = Object.freeze({
  sendSuccess,
  sendCreated,
  sendNoContent,
  sendError,
  sendBadRequest,
  sendUnauthorized,
  sendForbidden,
  sendNotFound,
  sendMethodNotAllowed,
  sendConflict,
  sendPayloadTooLarge,
  sendUnprocessableEntity,
  sendRateLimited,
  sendInternalError,
  sendServiceUnavailable,
  createPaginationMetadata,
  sendPaginated,
  setDownloadHeaders,
  setNoCacheHeaders,
  setSecurityHeaders,
});

export default responseUtils;
