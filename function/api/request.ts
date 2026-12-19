/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: function/api/request.ts
 * Version: 2.0.0
 *
 * Purpose:
 *   Shared HTTP request utilities for serverless API handlers.
 *
 * Features:
 *   - Request and response types.
 *   - Request ID generation.
 *   - HTTP method normalization.
 *   - URL and query parsing.
 *   - JSON body parsing.
 *   - Request size validation.
 *   - Header access utilities.
 *   - Content-Type validation.
 *   - Client IP extraction.
 *   - Input normalization.
 *   - Safe request metadata.
 *
 * Runtime:
 *   Node.js 20+
 * =============================================================================
 */

import type { IncomingMessage, ServerResponse } from 'node:http';

/* =============================================================================
 * TYPES
 * =============================================================================
 */

export type ApiRequest = IncomingMessage & {
  method?: string;
  url?: string;
  query?: Record<string, unknown>;
  body?: unknown;
};

export type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (payload: unknown) => ApiResponse;
};

export type HttpMethod =
  | 'GET'
  | 'HEAD'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'
  | 'OPTIONS';

export type ParsedUrl = {
  pathname: string;
  searchParams: URLSearchParams;
};

export type JsonObject = Record<string, unknown>;

export type RequestMetadata = {
  requestId: string;
  method: HttpMethod;
  pathname: string;
  userAgent: string | null;
  contentType: string | null;
  contentLength: number | null;
};

export type BodyParserOptions = {
  maxBytes?: number;
  allowEmpty?: boolean;
  requireJson?: boolean;
};

export type HeaderValue = string | string[] | undefined;

/* =============================================================================
 * CONSTANTS
 * =============================================================================
 */

export const REQUEST_CONSTANTS = Object.freeze({
  DEFAULT_MAX_BODY_BYTES: 1_048_576,
  MAX_BODY_BYTES: 10_485_760,
  MAX_REQUEST_ID_LENGTH: 128,
  MAX_PATH_LENGTH: 2_048,
  MAX_HEADER_LENGTH: 8_192,
  DEFAULT_ENCODING: 'utf-8',
});

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._:-]+$/;

/* =============================================================================
 * ERRORS
 * =============================================================================
 */

export class RequestError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    message: string,
    statusCode = 400,
    code = 'INVALID_REQUEST',
    details?: unknown,
  ) {
    super(message);

    this.name = 'RequestError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(
  message = 'The request is invalid.',
  code = 'INVALID_REQUEST',
): RequestError {
  return new RequestError(message, 400, code);
}

export function payloadTooLarge(): RequestError {
  return new RequestError(
    'The request body exceeds the permitted size.',
    413,
    'PAYLOAD_TOO_LARGE',
  );
}

export function unsupportedMediaType(): RequestError {
  return new RequestError(
    'The request must use application/json.',
    415,
    'UNSUPPORTED_MEDIA_TYPE',
  );
}

/* =============================================================================
 * REQUEST ID
 * =============================================================================
 */

export function createRequestId(): string {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `mo-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

export function getHeader(
  req: ApiRequest,
  name: string,
): HeaderValue {
  return req.headers[name.toLowerCase()];
}

export function getRequestId(req: ApiRequest): string {
  const supplied = getHeader(req, 'x-request-id');

  if (
    typeof supplied === 'string' &&
    supplied.length > 0 &&
    supplied.length <= REQUEST_CONSTANTS.MAX_REQUEST_ID_LENGTH &&
    REQUEST_ID_PATTERN.test(supplied)
  ) {
    return supplied;
  }

  return createRequestId();
}

/* =============================================================================
 * HTTP METHOD
 * =============================================================================
 */

const SUPPORTED_METHODS = new Set<HttpMethod>([
  'GET',
  'HEAD',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'OPTIONS',
]);

export function getMethod(req: ApiRequest): HttpMethod {
  const method = (req.method || 'GET').toUpperCase();

  if (!SUPPORTED_METHODS.has(method as HttpMethod)) {
    throw new RequestError(
      'The HTTP method is not supported.',
      405,
      'METHOD_NOT_ALLOWED',
    );
  }

  return method as HttpMethod;
}

export function isMethod(
  req: ApiRequest,
  ...methods: HttpMethod[]
): boolean {
  return methods.includes(getMethod(req));
}

export function requireMethod(
  req: ApiRequest,
  ...methods: HttpMethod[]
): void {
  const method = getMethod(req);

  if (!methods.includes(method)) {
    throw new RequestError(
      `Method ${method} is not allowed.`,
      405,
      'METHOD_NOT_ALLOWED',
      { allowedMethods: methods },
    );
  }
}

/* =============================================================================
 * URL AND QUERY PARSING
 * =============================================================================
 */

export function parseRequestUrl(req: ApiRequest): ParsedUrl {
  const rawUrl = req.url || '/';

  if (rawUrl.length > REQUEST_CONSTANTS.MAX_PATH_LENGTH) {
    throw new RequestError(
      'The request URL is too long.',
      414,
      'URI_TOO_LONG',
    );
  }

  let parsed: URL;

  try {
    parsed = new URL(rawUrl, 'http://localhost');
  } catch {
    throw badRequest(
      'The request URL is invalid.',
      'INVALID_URL',
    );
  }

  return {
    pathname: parsed.pathname,
    searchParams: parsed.searchParams,
  };
}

export function getPathname(req: ApiRequest): string {
  return parseRequestUrl(req).pathname;
}

export function getQueryParam(
  req: ApiRequest,
  name: string,
): string | null {
  return parseRequestUrl(req).searchParams.get(name);
}

export function getQueryParams(
  req: ApiRequest,
): Record<string, string | string[]> {
  const params = parseRequestUrl(req).searchParams;
  const result: Record<string, string | string[]> = {};

  for (const [key, value] of params.entries()) {
    const existing = result[key];

    if (existing === undefined) {
      result[key] = value;
    } else if (Array.isArray(existing)) {
      existing.push(value);
    } else {
      result[key] = [existing, value];
    }
  }

  return result;
}

/* =============================================================================
 * CONTENT TYPE
 * =============================================================================
 */

export function getContentType(req: ApiRequest): string | null {
  const value = getHeader(req, 'content-type');

  if (typeof value !== 'string') {
    return null;
  }

  return value
    .split(';')[0]
    .trim()
    .toLowerCase();
}

export function requireJsonContentType(req: ApiRequest): void {
  const contentType = getContentType(req);

  if (contentType !== 'application/json') {
    throw unsupportedMediaType();
  }
}

/* =============================================================================
 * CONTENT LENGTH
 * =============================================================================
 */

export function getContentLength(req: ApiRequest): number | null {
  const value = getHeader(req, 'content-length');

  if (typeof value !== 'string') {
    return null;
  }

  if (!/^\d+$/.test(value)) {
    throw badRequest(
      'The Content-Length header is invalid.',
      'INVALID_CONTENT_LENGTH',
    );
  }

  const length = Number(value);

  if (!Number.isSafeInteger(length)) {
    throw badRequest(
      'The Content-Length header is invalid.',
      'INVALID_CONTENT_LENGTH',
    );
  }

  return length;
}

export function validateContentLength(
  req: ApiRequest,
  maxBytes = REQUEST_CONSTANTS.DEFAULT_MAX_BODY_BYTES,
): void {
  const length = getContentLength(req);

  if (length !== null && length > maxBytes) {
    throw payloadTooLarge();
  }
}

/* =============================================================================
 * JSON BODY PARSING
 * =============================================================================
 *
 * Supports:
 *   - Already parsed object bodies.
 *   - JSON string bodies.
 *   - Buffer bodies.
 *
 * Does not consume a raw IncomingMessage stream.
 * Raw stream parsing requires a dedicated streaming body parser.
 * =============================================================================
 */

function isPlainObject(value: unknown): value is JsonObject {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function getBodyByteLength(body: unknown): number | null {
  if (typeof body === 'string') {
    return Buffer.byteLength(body, REQUEST_CONSTANTS.DEFAULT_ENCODING);
  }

  if (Buffer.isBuffer(body)) {
    return body.byteLength;
  }

  return null;
}

export function parseJsonBody(
  req: ApiRequest,
  options: BodyParserOptions = {},
): JsonObject {
  const {
    maxBytes = REQUEST_CONSTANTS.DEFAULT_MAX_BODY_BYTES,
    allowEmpty = false,
    requireJson = true,
  } = options;

  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes <= 0 ||
    maxBytes > REQUEST_CONSTANTS.MAX_BODY_BYTES
  ) {
    throw new TypeError('Invalid maximum request body size.');
  }

  if (requireJson) {
    requireJsonContentType(req);
  }

  validateContentLength(req, maxBytes);

  const body = req.body;

  if (
    body === undefined ||
    body === null ||
    body === ''
  ) {
    if (allowEmpty) return {};

    throw badRequest(
      'A JSON request body is required.',
      'EMPTY_REQUEST_BODY',
    );
  }

  const byteLength = getBodyByteLength(body);

  if (byteLength !== null && byteLength > maxBytes) {
    throw payloadTooLarge();
  }

  let parsed: unknown;

  if (typeof body === 'string') {
    try {
      parsed = JSON.parse(body);
    } catch {
      throw badRequest(
        'The request body contains invalid JSON.',
        'INVALID_JSON',
      );
    }
  } else if (Buffer.isBuffer(body)) {
    try {
      parsed = JSON.parse(
        body.toString(REQUEST_CONSTANTS.DEFAULT_ENCODING),
      );
    } catch {
      throw badRequest(
        'The request body contains invalid JSON.',
        'INVALID_JSON',
      );
    }
  } else {
    parsed = body;
  }

  if (!isPlainObject(parsed)) {
    throw badRequest(
      'The JSON request body must be an object.',
      'INVALID_JSON_OBJECT',
    );
  }

  return parsed;
}

/* =============================================================================
 * INPUT NORMALIZATION
 * =============================================================================
 */

export function normalizeString(
  value: unknown,
  maxLength = 2_000,
): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .trim()
    .slice(0, Math.max(0, maxLength));
}

export function normalizeEmail(value: unknown): string {
  return normalizeString(value, 254).toLowerCase();
}

export function normalizePhone(value: unknown): string {
  return normalizeString(value, 32)
    .replace(/[^\d+().\-\s]/g, '')
    .trim();
}

export function normalizeBoolean(value: unknown): boolean {
  return value === true ||
    value === 1 ||
    value === '1' ||
    (
      typeof value === 'string' &&
      value.trim().toLowerCase() === 'true'
    );
}

export function normalizeStringArray(
  value: unknown,
  maxItems = 100,
  maxLength = 200,
): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .slice(0, maxItems)
    .map((item) => normalizeString(item, maxLength))
    .filter(Boolean);
}

/* =============================================================================
 * CLIENT INFORMATION
 * =============================================================================
 */

export function getUserAgent(req: ApiRequest): string | null {
  const value = getHeader(req, 'user-agent');

  if (typeof value !== 'string') {
    return null;
  }

  return value.slice(0, REQUEST_CONSTANTS.MAX_HEADER_LENGTH);
}

/**
 * Forwarded IP headers are untrusted unless the deployment's reverse proxy
 * is explicitly configured to overwrite them.
 *
 * Prefer the platform's trusted client-IP integration where available.
 */
export function getClientIp(req: ApiRequest): string | null {
  const direct = req.socket?.remoteAddress;

  if (typeof direct === 'string' && direct.length <= 64) {
    return direct;
  }

  return null;
}

/* =============================================================================
 * REQUEST METADATA
 * =============================================================================
 */

export function getRequestMetadata(
  req: ApiRequest,
): RequestMetadata {
  const contentLength = getContentLength(req);

  return {
    requestId: getRequestId(req),
    method: getMethod(req),
    pathname: getPathname(req),
    userAgent: getUserAgent(req),
    contentType: getContentType(req),
    contentLength,
  };
}

/* =============================================================================
 * EXPORT COLLECTION
 * =============================================================================
 */

export const requestUtils = Object.freeze({
  createRequestId,
  getHeader,
  getRequestId,
  getMethod,
  isMethod,
  requireMethod,
  parseRequestUrl,
  getPathname,
  getQueryParam,
  getQueryParams,
  getContentType,
  requireJsonContentType,
  getContentLength,
  validateContentLength,
  parseJsonBody,
  normalizeString,
  normalizeEmail,
  normalizePhone,
  normalizeBoolean,
  normalizeStringArray,
  getUserAgent,
  getClientIp,
  getRequestMetadata,
});

export default requestUtils;
