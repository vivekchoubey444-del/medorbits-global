/**
 * =============================================================================
 * MEDORBITS -- EXPRESS APPLICATION
 * =============================================================================
 *
 * File: src/app.js
 * Version: 4.0.0
 *
 * Runtime: Node.js >= 22
 * Module system: ES Modules
 * Framework: Express
 *
 * RESPONSIBILITIES
 *   - Configure Express application settings.
 *   - Apply security headers and CORS.
 *   - Validate HTTP request content types.
 *   - Parse JSON and URL-encoded request bodies.
 *   - Capture request lifecycle metrics without logging payloads.
 *   - Generate and propagate request identifiers.
 *   - Expose liveness and readiness endpoints.
 *   - Provide application route registration points.
 *   - Normalize 404 and centralized error responses.
 *
 * NON-RESPONSIBILITIES
 *   - Listening on a network port.
 *   - Starting background workers.
 *   - Connecting to databases directly.
 *   - Performing business logic.
 *
 * =============================================================================
 */

import { randomUUID } from 'node:crypto';
import express from 'express';

import { env } from './config/env.js';
import logger from './config/logger.js';

import { corsMiddleware } from './config/cors.js';
import { securityHeadersMiddleware } from './config/security.js';

// =============================================================================
// APPLICATION CONSTANTS
// =============================================================================

const SERVICE_NAME = 'medorbits';

const DEFAULT_API_PREFIX = '/api';

const BODY_LIMIT = '1mb';

const REQUEST_ID_HEADER = 'x-request-id';

const RESPONSE_REQUEST_ID_HEADER = 'X-Request-ID';

const VALID_REQUEST_ID = /^[a-zA-Z0-9._:-]{1,128}$/;

const BODY_METHODS = new Set([
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);

const SUPPORTED_CONTENT_TYPES = [
  'application/json',
  'application/x-www-form-urlencoded',
  'multipart/form-data',
];

// =============================================================================
// APPLICATION INITIALIZATION
// =============================================================================

const app = express();

app.disable('x-powered-by');
app.disable('etag');

// =============================================================================
// API PREFIX VALIDATION
// =============================================================================

function normalizeApiPrefix(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return DEFAULT_API_PREFIX;
  }

  const trimmed = value.trim();

  if (
    !trimmed.startsWith('/') ||
    trimmed.includes('//') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001f\u007f%]/.test(trimmed)
  ) {
    throw new TypeError(
      'API_PREFIX must be a valid URL path prefix.'
    );
  }

  const segments = trimmed.split('/').filter(Boolean);

  if (
    segments.some(
      (segment) =>
        segment === '.' ||
        segment === '..'
    )
  ) {
    throw new TypeError(
      'API_PREFIX must not contain traversal segments.'
    );
  }

  return segments.length
    ? `/${segments.join('/')}`
    : DEFAULT_API_PREFIX;
}

const API_PREFIX = normalizeApiPrefix(
  env.API_PREFIX ?? DEFAULT_API_PREFIX
);

// =============================================================================
// TRUST PROXY CONFIGURATION
// =============================================================================

function configureTrustProxy() {
  const value = env.TRUST_PROXY;

  if (
    value === undefined ||
    value === null ||
    value === false ||
    value === 0 ||
    value === '0'
  ) {
    app.set('trust proxy', false);
    return;
  }

  if (value === true || value === 1) {
    app.set('trust proxy', 1);
    return;
  }

  if (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value > 1
  ) {
    app.set('trust proxy', value);
    return;
  }

  if (
    typeof value === 'string' &&
    value.trim()
  ) {
    const normalized = value.trim();

    if (
      normalized === 'true' ||
      normalized === 'false'
    ) {
      throw new TypeError(
        'TRUST_PROXY must use a boolean, hop count, or trusted proxy specification.'
      );
    }

    app.set('trust proxy', normalized);
    return;
  }

  throw new TypeError(
    'Invalid TRUST_PROXY configuration.'
  );
}

configureTrustProxy();

// =============================================================================
// LOGGING UTILITIES
// =============================================================================

function log(level, fields, message) {
  if (
    logger &&
    typeof logger[level] === 'function'
  ) {
    logger[level](fields, message);
  }
}

/**
 * Obtain the request pathname without query parameters.
 *
 * Express req.path excludes the query string.
 */
function getRequestPath(req) {
  return typeof req.path === 'string'
    ? req.path
    : '/';
}

/**
 * Validate a client-provided request ID.
 */
function normalizeRequestId(value) {
  if (
    typeof value !== 'string' ||
    !VALID_REQUEST_ID.test(value)
  ) {
    return null;
  }

  return value;
}

/**
 * Resolve or generate a request ID.
 */
function getRequestId(req) {
  const existingId = normalizeRequestId(req.id);

  if (existingId) {
    return existingId;
  }

  const suppliedId = normalizeRequestId(
    req.headers[REQUEST_ID_HEADER]
  );

  return suppliedId ?? randomUUID();
}

/**
 * Determine whether a request belongs to the configured API.
 */
function isApiPath(pathname) {
  if (API_PREFIX === '/') {
    return pathname.startsWith('/');
  }

  return (
    pathname === API_PREFIX ||
    pathname.startsWith(`${API_PREFIX}/`)
  );
}

// =============================================================================
// HTTP ERROR FACTORY
// =============================================================================

function createHttpError(status, code, message) {
  const error = new Error(message);

  error.status = status;
  error.code = code;

  return error;
}

// =============================================================================
// SECURITY AND CORS MIDDLEWARE
// =============================================================================

app.use(securityHeadersMiddleware);
app.use(corsMiddleware);

// =============================================================================
// REQUEST IDENTIFICATION AND LIFECYCLE LOGGING
// =============================================================================

app.use((req, res, next) => {
  const startedAt = process.hrtime.bigint();

  const requestId = getRequestId(req);

  req.id = requestId;

  res.setHeader(
    RESPONSE_REQUEST_ID_HEADER,
    requestId
  );

  let completed = false;

  function writeCompletionLog() {
    if (completed) {
      return;
    }

    completed = true;

    const durationMs =
      Number(
        process.hrtime.bigint() - startedAt
      ) / 1e6;

    log(
      'info',
      {
        event: 'http_request_completed',
        service: SERVICE_NAME,
        requestId,
        method: req.method,
        path: getRequestPath(req),
        statusCode: res.statusCode,
        durationMs:
          Math.round(durationMs * 100) / 100,
      },
      'HTTP request completed'
    );
  }

  res.once('finish', writeCompletionLog);

  res.once('close', () => {
    if (res.writableFinished) {
      return;
    }

    if (completed) {
      return;
    }

    completed = true;

    log(
      'warn',
      {
        event: 'http_request_aborted',
        service: SERVICE_NAME,
        requestId,
        method: req.method,
        path: getRequestPath(req),
        statusCode: res.statusCode,
      },
      'HTTP request connection closed before completion'
    );
  });

  next();
});

// =============================================================================
// REQUEST CONTENT-TYPE VALIDATION
// =============================================================================

app.use((req, res, next) => {
  if (!isApiPath(req.path)) {
    return next();
  }

  if (!BODY_METHODS.has(req.method)) {
    return next();
  }

  const contentLength =
    req.headers['content-length'];

  const transferEncoding =
    req.headers['transfer-encoding'];

  const declaredLength =
    contentLength === undefined
      ? 0
      : Number(contentLength);

  if (
    contentLength !== undefined &&
    (
      !Number.isSafeInteger(declaredLength) ||
      declaredLength < 0
    )
  ) {
    return next(
      createHttpError(
        400,
        'INVALID_CONTENT_LENGTH',
        'Invalid Content-Length header.'
      )
    );
  }

  const hasDeclaredBody =
    declaredLength > 0 ||
    transferEncoding !== undefined;

  if (!hasDeclaredBody) {
    return next();
  }

  if (!req.is(SUPPORTED_CONTENT_TYPES)) {
    return next(
      createHttpError(
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        'The request content type is not supported.'
      )
    );
  }

  next();
});

// =============================================================================
// REQUEST BODY PARSING
// =============================================================================

app.use(
  express.json({
    limit: BODY_LIMIT,
    strict: true,
    type: 'application/json',
  })
);

app.use(
  express.urlencoded({
    extended: false,
    limit: BODY_LIMIT,
    parameterLimit: 100,
  })
);

/**
 * Multipart uploads must use route-specific middleware.
 *
 * Do not install a global multipart parser.
 *
 * Upload routes must validate:
 *   - Authentication and authorization.
 *   - File extension and actual file signature.
 *   - MIME type.
 *   - File size.
 *   - Generated storage filename.
 *   - Malware scanning where required.
 *   - Private storage destination.
 */

// =============================================================================
// HEALTH ENDPOINTS
// =============================================================================

function sendHealthResponse(res) {
  return res.status(200).json({
    status: 'ok',
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
  });
}

/**
 * Liveness:
 * Indicates that the application process is running.
 *
 * Does not depend on database or external services.
 */
const livenessPaths = [
  '/health',
  '/health/live',
  `${API_PREFIX}/health`,
  `${API_PREFIX}/health/live`,
];

app.get(
  [...new Set(livenessPaths)],
  (req, res) => {
    return sendHealthResponse(res);
  }
);

// =============================================================================
// READINESS ENDPOINTS
// =============================================================================

/**
 * Register checks during application bootstrap.
 *
 * Example:
 *
 * app.locals.readinessChecks = [
 *   {
 *     name: 'database',
 *     check: async () => database.checkConnection(),
 *   },
 * ];
 *
 * A check should throw or return false when unhealthy.
 */
async function executeReadinessCheck(entry) {
  if (typeof entry === 'function') {
    const result = await entry();

    if (result === false) {
      throw new Error('Readiness check failed.');
    }

    return;
  }

  if (
    !entry ||
    typeof entry.check !== 'function'
  ) {
    throw new TypeError(
      'Invalid readiness check configuration.'
    );
  }

  const result = await entry.check();

  if (result === false) {
    throw new Error('Readiness check failed.');
  }
}

async function readinessHandler(req, res) {
  const checks = Array.isArray(
    app.locals.readinessChecks
  )
    ? app.locals.readinessChecks
    : [];

  const results = await Promise.allSettled(
    checks.map(executeReadinessCheck)
  );

  const ready = results.every(
    (result) => result.status === 'fulfilled'
  );

  const failedChecks = results.filter(
    (result) => result.status === 'rejected'
  ).length;

  if (!ready) {
    log(
      'error',
      {
        event: 'readiness_check_failed',
        service: SERVICE_NAME,
        failedChecks,
      },
      'Application readiness check failed'
    );
  }

  return res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
  });
}

const readinessPaths = [
  '/ready',
  '/health/ready',
  `${API_PREFIX}/ready`,
  `${API_PREFIX}/health/ready`,
];

app.get(
  [...new Set(readinessPaths)],
  readinessHandler
);

// =============================================================================
// APPLICATION ROUTE REGISTRATION
// =============================================================================
//
// Mount actual application routes here.
//
// Example:
// import authRoutes from './routes/auth.routes.js';
// app.use(`${API_PREFIX}/auth`, authRoutes);
//
// Do not register unimplemented route modules.
// Do not expose administrative routes without authorization middleware.
//
// Payment webhooks requiring raw request-body signature verification must
// receive their route-specific raw-body handling before the global JSON
// parser, or use a dedicated raw-body capture strategy.
//
// =============================================================================

// =============================================================================
// 404 HANDLER
// =============================================================================

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    error: 'NOT_FOUND',
    message: 'The requested resource was not found.',
    requestId: req.id,
  });
});

// =============================================================================
// CENTRALIZED ERROR HANDLER
// =============================================================================

function resolveErrorStatus(error) {
  if (error?.type === 'entity.too.large') {
    return 413;
  }

  if (error?.type === 'entity.parse.failed') {
    return 400;
  }

  if (
    Number.isInteger(error?.status) &&
    error.status >= 400 &&
    error.status < 600
  ) {
    return error.status;
  }

  if (
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode < 600
  ) {
    return error.statusCode;
  }

  return 500;
}

function resolveErrorCode(statusCode, error) {
  const codes = {
    400: 'INVALID_REQUEST',
    401: 'UNAUTHORIZED',
    403: 'FORBIDDEN',
    404: 'NOT_FOUND',
    413: 'PAYLOAD_TOO_LARGE',
    415: 'UNSUPPORTED_MEDIA_TYPE',
    422: 'VALIDATION_ERROR',
    429: 'RATE_LIMITED',
    503: 'SERVICE_UNAVAILABLE',
  };

  if (statusCode >= 500) {
    return statusCode === 503
      ? 'SERVICE_UNAVAILABLE'
      : 'INTERNAL_SERVER_ERROR';
  }

  return codes[statusCode] ??
    error?.code ??
    'REQUEST_ERROR';
}

function resolvePublicMessage(statusCode) {
  const messages = {
    400: 'The request is invalid.',
    401: 'Authentication is required.',
    403: 'The request is not permitted.',
    404: 'The requested resource was not found.',
    413: 'The request payload exceeds the allowed size.',
    415: 'The request content type is not supported.',
    422: 'The submitted data could not be validated.',
    429: 'Too many requests. Please try again later.',
    503: 'The service is temporarily unavailable.',
  };

  if (statusCode >= 500 && statusCode !== 503) {
    return 'An unexpected server error occurred.';
  }

  return messages[statusCode] ??
    'The request could not be processed.';
}

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = resolveErrorStatus(error);

  const errorCode = resolveErrorCode(
    statusCode,
    error
  );

  log(
    statusCode >= 500 ? 'error' : 'warn',
    {
      event: 'http_request_error',
      service: SERVICE_NAME,
      requestId: req.id,
      method: req.method,
      path: getRequestPath(req),
      statusCode,
      errorCode,
      errorName: error?.name ?? 'UnknownError',
      errorType: error?.type ?? null,
    },
    'HTTP request failed'
  );

  return res.status(statusCode).json({
    success: false,
    error: errorCode,
    message: resolvePublicMessage(statusCode),
    requestId: req.id,
  });
});

// =============================================================================
// EXPORTS
// =============================================================================

export {
  app,
  API_PREFIX,
  SERVICE_NAME,
  normalizeApiPrefix,
  createHttpError,
};

export default app;

// =============================================================================
// END OF FILE
// =============================================================================
