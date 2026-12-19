'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/api/shared/security.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Shared security utilities for serverless API functions.
 *
 * Features:
 *   - Security response headers
 *   - CORS origin validation
 *   - HTTP method validation
 *   - Content-type validation
 *   - Request size validation
 *   - Input normalization
 *   - Safe log data redaction
 *   - Timing-safe secret comparison
 *   - Request ID validation
 *
 * Security policy:
 *   - Never trust client-supplied identity or authorization data.
 *   - Never log credentials, tokens, or sensitive applicant information.
 *   - Authentication and authorization must be handled separately.
 * =============================================================================
 */

const crypto = require('node:crypto');

const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;

const SENSITIVE_KEYS = new Set([
  'authorization',
  'password',
  'passwd',
  'token',
  'access_token',
  'refresh_token',
  'id_token',
  'secret',
  'client_secret',
  'api_key',
  'apikey',
  'private_key',
  'cookie',
  'set-cookie',
  'session',
  'session_id',
  'otp',
  'pin',
  'cvv',
  'card_number',
  'account_number',
  'aadhaar',
  'passport',
  'medical_record',
]);

const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F]/g;

/**
 * Normalize HTTP header names and values.
 */
function getHeader(req, name) {
  if (!req || !req.headers || typeof name !== 'string') {
    return undefined;
  }

  const target = name.toLowerCase();

  for (const [key, value] of Object.entries(req.headers)) {
    if (key.toLowerCase() === target) {
      return Array.isArray(value) ? value[0] : value;
    }
  }

  return undefined;
}

/**
 * Validate a request ID.
 */
function validateRequestId(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();

  if (!/^[a-zA-Z0-9._-]{1,128}$/.test(normalized)) {
    return null;
  }

  return normalized;
}

/**
 * Generate a server-controlled request ID.
 */
function createRequestId() {
  return crypto.randomUUID();
}

/**
 * Get a safe request ID.
 *
 * A supplied ID is accepted only if it matches the allowed format.
 */
function getRequestId(req) {
  return (
    validateRequestId(getHeader(req, 'x-request-id')) ||
    createRequestId()
  );
}

/**
 * Return standard security headers.
 */
function getSecurityHeaders(options = {}) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=()',
    'Cache-Control': 'no-store',
  };

  if (options.contentSecurityPolicy) {
    headers['Content-Security-Policy'] =
      String(options.contentSecurityPolicy);
  }

  if (options.hsts === true) {
    headers['Strict-Transport-Security'] =
      'max-age=31536000; includeSubDomains';
  }

  return headers;
}

/**
 * Normalize a configured origin.
 *
 * Invalid URLs are rejected.
 */
function normalizeOrigin(origin) {
  if (typeof origin !== 'string' || !origin.trim()) {
    return null;
  }

  try {
    const url = new URL(origin.trim());

    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    ) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Check whether an origin is explicitly allowed.
 *
 * Wildcard origins are intentionally unsupported.
 */
function isAllowedOrigin(origin, allowedOrigins = []) {
  const normalizedOrigin = normalizeOrigin(origin);

  if (!normalizedOrigin || !Array.isArray(allowedOrigins)) {
    return false;
  }

  return allowedOrigins.some((allowed) => {
    return normalizeOrigin(allowed) === normalizedOrigin;
  });
}

/**
 * Build CORS headers for an allowed origin.
 */
function getCorsHeaders(req, options = {}) {
  const origin = getHeader(req, 'origin');

  const allowedOrigins = Array.isArray(options.allowedOrigins)
    ? options.allowedOrigins
    : [];

  const headers = {
    Vary: 'Origin',
  };

  if (isAllowedOrigin(origin, allowedOrigins)) {
    headers['Access-Control-Allow-Origin'] =
      normalizeOrigin(origin);
  }

  if (options.allowCredentials === true) {
    headers['Access-Control-Allow-Credentials'] = 'true';
  }

  headers['Access-Control-Allow-Methods'] =
    options.allowedMethods ||
    'GET, POST, PATCH, PUT, DELETE, OPTIONS';

  headers['Access-Control-Allow-Headers'] =
    options.allowedHeaders ||
    'Content-Type, Authorization, X-Request-Id';

  headers['Access-Control-Max-Age'] = '600';

  return headers;
}

/**
 * Validate the request origin.
 *
 * Requests without an Origin header are allowed by default because
 * server-to-server clients and native mobile applications may omit it.
 * This is not an authentication or CSRF check.
 */
function validateOrigin(req, options = {}) {
  const origin = getHeader(req, 'origin');

  if (!origin) {
    return {
      valid: true,
      origin: null,
    };
  }

  const allowedOrigins = Array.isArray(options.allowedOrigins)
    ? options.allowedOrigins
    : [];

  const valid = isAllowedOrigin(origin, allowedOrigins);

  return {
    valid,
    origin: valid ? normalizeOrigin(origin) : null,
    error: valid ? null : 'ORIGIN_NOT_ALLOWED',
  };
}

/**
 * Validate HTTP method.
 */
function validateMethod(req, allowedMethods = []) {
  const method = String(req?.method || '').toUpperCase();

  const allowed = Array.isArray(allowedMethods)
    ? allowedMethods.map((item) => String(item).toUpperCase())
    : [];

  return {
    valid: allowed.includes(method),
    method,
    allowedMethods: allowed,
  };
}

/**
 * Validate request content type.
 */
function validateContentType(req, allowedTypes = [
  'application/json',
]) {
  const contentType = String(
    getHeader(req, 'content-type') || ''
  )
    .split(';')[0]
    .trim()
    .toLowerCase();

  const allowed = Array.isArray(allowedTypes)
    ? allowedTypes.map((item) => String(item).toLowerCase())
    : [];

  return {
    valid: allowed.includes(contentType),
    contentType,
  };
}

/**
 * Calculate request body size.
 */
function getBodySize(req) {
  const body = req?.body;

  if (typeof body === 'string') {
    return Buffer.byteLength(body, 'utf8');
  }

  if (Buffer.isBuffer(body)) {
    return body.length;
  }

  if (body === undefined || body === null) {
    return 0;
  }

  try {
    return Buffer.byteLength(JSON.stringify(body), 'utf8');
  } catch {
    return Infinity;
  }
}

/**
 * Validate request body size.
 *
 * This check is supplementary. Configure the hosting platform or
 * upstream gateway to enforce limits before the body is buffered.
 */
function validateBodySize(req, maxBytes = DEFAULT_MAX_BODY_BYTES) {
  const limit = Number(maxBytes);

  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new TypeError('maxBytes must be a positive safe integer.');
  }

  const declaredLength = getHeader(req, 'content-length');
  const parsedLength = declaredLength === undefined
    ? null
    : Number(declaredLength);

  if (
    declaredLength !== undefined &&
    (
      !Number.isSafeInteger(parsedLength) ||
      parsedLength < 0
    )
  ) {
    return {
      valid: false,
      size: null,
      maxBytes: limit,
      error: 'INVALID_CONTENT_LENGTH',
    };
  }

  if (parsedLength !== null && parsedLength > limit) {
    return {
      valid: false,
      size: parsedLength,
      maxBytes: limit,
      error: 'PAYLOAD_TOO_LARGE',
    };
  }

  const actualSize = getBodySize(req);

  return {
    valid: actualSize <= limit,
    size: Number.isFinite(actualSize) ? actualSize : null,
    maxBytes: limit,
    error: actualSize <= limit ? null : 'PAYLOAD_TOO_LARGE',
  };
}

/**
 * Normalize a plain string.
 *
 * This is not an HTML sanitizer and must not be used as the
 * primary defense against XSS.
 */
function normalizeString(value, options = {}) {
  if (typeof value !== 'string') {
    return '';
  }

  let result = value
    .normalize('NFC')
    .replace(CONTROL_CHARACTERS, '');

  if (options.trim !== false) {
    result = result.trim();
  }

  if (Number.isInteger(options.maxLength) && options.maxLength >= 0) {
    result = result.slice(0, options.maxLength);
  }

  return result;
}

/**
 * Check whether an object is a plain object.
 */
function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

/**
 * Recursively redact sensitive values before logging.
 */
function redactSensitiveData(value, options = {}, depth = 0) {
  const maxDepth = Number.isInteger(options.maxDepth)
    ? Math.max(1, options.maxDepth)
    : 8;

  if (depth >= maxDepth) {
    return '[MAX_DEPTH_REACHED]';
  }

  if (Array.isArray(value)) {
    return value.map((item) =>
      redactSensitiveData(item, options, depth + 1)
    );
  }

  if (!isPlainObject(value)) {
    if (typeof value === 'string') {
      return normalizeString(value, { maxLength: 2000 });
    }

    if (
      value === null ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      return value;
    }

    return '[UNSUPPORTED_VALUE]';
  }

  const result = {};

  for (const [key, item] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase().replace(/[-\s]/g, '_');

    if (SENSITIVE_KEYS.has(normalizedKey)) {
      result[key] = '[REDACTED]';
      continue;
    }

    result[key] = redactSensitiveData(
      item,
      options,
      depth + 1
    );
  }

  return result;
}

/**
 * Compare secrets without ordinary string comparison.
 */
function timingSafeEqual(left, right) {
  if (
    typeof left !== 'string' ||
    typeof right !== 'string' ||
    !left ||
    !right
  ) {
    return false;
  }

  const leftBuffer = Buffer.from(left, 'utf8');
  const rightBuffer = Buffer.from(right, 'utf8');

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

/**
 * Validate a hexadecimal SHA-256 digest.
 */
function validateSha256(value) {
  return (
    typeof value === 'string' &&
    /^[a-fA-F0-9]{64}$/.test(value)
  );
}

/**
 * Create a SHA-256 digest.
 */
function createSha256(value) {
  if (
    typeof value !== 'string' &&
    !Buffer.isBuffer(value)
  ) {
    throw new TypeError('Value must be a string or Buffer.');
  }

  return crypto
    .createHash('sha256')
    .update(value)
    .digest('hex');
}

/**
 * Safely validate a redirect URL against an explicit allowlist.
 */
function validateRedirectUrl(value, allowedOrigins = []) {
  if (typeof value !== 'string' || !value.trim()) {
    return {
      valid: false,
      url: null,
    };
  }

  try {
    const url = new URL(value);

    const validProtocol = url.protocol === 'https:';
    const validOrigin = isAllowedOrigin(
      url.origin,
      allowedOrigins
    );

    if (
      !validProtocol ||
      !validOrigin ||
      url.username ||
      url.password
    ) {
      return {
        valid: false,
        url: null,
      };
    }

    return {
      valid: true,
      url: url.toString(),
    };
  } catch {
    return {
      valid: false,
      url: null,
    };
  }
}

module.exports = Object.freeze({
  DEFAULT_MAX_BODY_BYTES,
  SENSITIVE_KEYS,

  getHeader,
  validateRequestId,
  createRequestId,
  getRequestId,

  getSecurityHeaders,

  normalizeOrigin,
  isAllowedOrigin,
  getCorsHeaders,
  validateOrigin,

  validateMethod,
  validateContentType,
  getBodySize,
  validateBodySize,

  normalizeString,
  isPlainObject,
  redactSensitiveData,

  timingSafeEqual,
  validateSha256,
  createSha256,
  validateRedirectUrl,
});
