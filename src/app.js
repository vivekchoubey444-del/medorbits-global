/**
 * =============================================================================
 * MEDORBITS GLOBAL -- EXPRESS APPLICATION
 * =============================================================================
 *
 * File: src/app.js
 * Version: 5.0.0
 * Policy: MO-EXPRESS-APP-005
 *
 * Runtime: Node.js >=22.19.0
 * Module system: ES Modules
 * Framework: Express 4 compatible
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
 *   - Normalize 404 responses.
 *   - Provide centralized error handling.
 *
 * NON-RESPONSIBILITIES
 *   - Listening on a network port.
 *   - Starting background workers.
 *   - Connecting to databases directly.
 *   - Performing business logic.
 *   - Automatically executing migrations.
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
// 1. APPLICATION CONSTANTS
// =============================================================================

const SERVICE_NAME = 'medorbits';

const DEFAULT_API_PREFIX = '/api';

const BODY_LIMIT = '1mb';

const URLENCODED_PARAMETER_LIMIT = 100;

const REQUEST_ID_HEADER = 'x-request-id';

const RESPONSE_REQUEST_ID_HEADER = 'X-Request-ID';

const VALID_REQUEST_ID =
  /^[a-zA-Z0-9._:-]{1,128}$/;

const BODY_METHODS = new Set([
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);

const SUPPORTED_CONTENT_TYPES = [
  'application/json',
  'application/*+json',
  'application/x-www-form-urlencoded',
  'multipart/form-data',
];

const HEALTH_PATHS = Object.freeze({
  liveness: [
    '/health',
    '/health/live',
  ],
  readiness: [
    '/health/ready',
  ],
});

// =============================================================================
// 2. EXPRESS APPLICATION INITIALIZATION
// =============================================================================

const app = express();

app.disable('x-powered-by');
app.disable('etag');

app.set('case sensitive routing', true);
app.set('strict routing', false);

// =============================================================================
// 3. API PREFIX VALIDATION
// =============================================================================

/**
 * Normalize the API URL prefix.
 *
 * @param {unknown} value
 * @returns {string}
 */
function normalizeApiPrefix(value) {
  if (
    value === undefined ||
    value === null ||
    value === ''
  ) {
    return DEFAULT_API_PREFIX;
  }

  if (typeof value !== 'string') {
    throw new TypeError(
      'API_PREFIX must be a string.'
    );
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return DEFAULT_API_PREFIX;
  }

  if (
    !trimmed.startsWith('/') ||
    trimmed.includes('//') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    trimmed.includes('\\') ||
    /[\u0000-\u0020\u007f%]/.test(trimmed)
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
// 4. TRUST PROXY CONFIGURATION
// =============================================================================

/**
 * Configure Express proxy trust.
 *
 * TRUST_PROXY should only describe infrastructure that is
 * actually trusted by the deployment.
 *
 * @returns {void}
 */
function configureTrustProxy() {
  const value = env.TRUST_PROXY;

  if (
    value === undefined ||
    value === null ||
    value === false ||
    value === 0 ||
    value === '0' ||
    value === 'false'
  ) {
    app.set('trust proxy', false);
    return;
  }

  if (
    value === true ||
    value === 1 ||
    value === 'true'
  ) {
    throw new TypeError(
      'TRUST_PROXY must specify a trusted proxy hop count or trusted proxy range, not an unrestricted boolean.'
    );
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
      /[\u0000-\u0020\u007f]/.test(normalized)
    ) {
      throw new TypeError(
        'TRUST_PROXY contains invalid whitespace or control characters.'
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
// 5. LOGGING UTILITIES
// =============================================================================

/**
 * Send structured log messages.
 *
 * @param {'info'|'warn'|'error'} level
 * @param {object} fields
 * @param {string} message
 * @returns {void}
 */
function log(level, fields, message) {
  if (
    logger &&
    typeof logger[level] === 'function'
  ) {
    logger[level](fields, message);
  }
}

// =============================================================================
// 6. REQUEST IDENTIFICATION UTILITIES
// =============================================================================

/**
 * Get request pathname without query parameters.
 *
 * @param {object} req
 * @returns {string}
 */
function getRequestPath(req) {
  return typeof req.path === 'string'
    ? req.path
    : '/';
}

/**
 * Validate a request ID.
 *
 * @param {unknown} value
 * @returns {string|null}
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
 *
 * Untrusted client-provided identifiers are validated
 * before they are propagated.
 *
 * @param {object} req
 * @returns {string}
 */
function getRequestId(req) {
  const suppliedId = normalizeRequestId(
    req.headers[REQUEST_ID_HEADER]
  );

  return suppliedId ?? randomUUID();
}

/**
 * Determine whether a request belongs to the API.
 *
 * @param {string} pathname
 * @returns {boolean}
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
// 7. HTTP ERROR FACTORY
// =============================================================================

/**
 * Create a standardized HTTP error.
 *
 * @param {number} status
 * @param {string} code
 * @param {string} message
 * @returns {Error}
 */
function createHttpError(status, code, message) {
  if (
    !Number.isInteger(status) ||
    status < 400 ||
    status > 599
  ) {
    throw new TypeError(
      'HTTP error status must be an integer between 400 and 599.'
    );
  }

  if (
    typeof code !== 'string' ||
    !/^[A-Z][A-Z0-9_]{1,63}$/.test(code)
  ) {
    throw new TypeError(
      'HTTP error code is invalid.'
    );
  }

  if (
    typeof message !== 'string' ||
    !message.trim()
  ) {
    throw new TypeError(
      'HTTP error message must be a non-empty string.'
    );
  }

  const error = new Error(message);

  error.name = 'HttpError';
  error.status = status;
  error.statusCode = status;
  error.code = code;

  return error;
}

// =============================================================================
// 8. REQUEST IDENTIFICATION AND LIFECYCLE METRICS
// =============================================================================

// Register request identification before security and CORS middleware.
// This ensures request identifiers are available to subsequent middleware.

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
        durationMs: Math.round(durationMs * 100) / 100,
      },
      'HTTP request completed'
    );
  }

  function writeAbortedLog() {
    if (
      completed ||
      res.writableFinished
    ) {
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
  }

  res.once('finish', writeCompletionLog);
  res.once('close', writeAbortedLog);

  next();
});

// =============================================================================
// 9. SECURITY AND CORS MIDDLEWARE
// =============================================================================

app.use(securityHeadersMiddleware);
app.use(corsMiddleware);

// =============================================================================
// 10. REQUEST CONTENT-TYPE VALIDATION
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

  let declaredLength = 0;

  if (contentLength !== undefined) {
    declaredLength = Number(contentLength);

    if (
      !Number.isSafeInteger(declaredLength) ||
      declaredLength < 0
    ) {
      return next(
        createHttpError(
          400,
          'INVALID_CONTENT_LENGTH',
          'Invalid Content-Length header.'
        )
      );
    }
  }

  const hasDeclaredBody =
    declaredLength > 0 ||
    transferEncoding !== undefined;

  if (!hasDeclaredBody) {
    return next();
  }

  const contentType = req.get('content-type');

  if (!contentType || !req.is(SUPPORTED_CONTENT_TYPES)) {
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
// 11. REQUEST BODY PARSING
// =============================================================================

app.use(
  express.json({
    limit: BODY_LIMIT,
    strict: true,
    type: [
      'application/json',
      'application/*+json',
    ],
  })
);

app.use(
  express.urlencoded({
    extended: false,
    limit: BODY_LIMIT,
    parameterLimit: URLENCODED_PARAMETER_LIMIT,
  })
);

/**
 * Multipart requests are intentionally not parsed globally.
 *
 * Upload routes must install dedicated multipart middleware.
 *
 * Required upload controls:
 *   - Authentication and authorization.
 *   - File size restrictions.
 *   - File extension validation.
 *   - Actual file-signature validation.
 *   - MIME-type validation.
 *   - Generated storage filenames.
 *   - Private storage destinations.
 *   - Malware scanning where required.
 */

// =============================================================================
// 12. HEALTH RESPONSE UTILITIES
// =============================================================================

/**
 * Send liveness response.
 *
 * Liveness does not depend on database availability.
 *
 * @param {object} res
 * @returns {object}
 */
function sendLivenessResponse(res) {
  return res.status(200).json({
    status: 'ok',
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
  });
}

// =============================================================================
// 13. LIVENESS ENDPOINTS
// =============================================================================

const livenessPaths = [
  ...HEALTH_PATHS.liveness,
  `${API_PREFIX}/health`,
  `${API_PREFIX}/health/live`,
];

app.get(
  [...new Set(livenessPaths)],
  (req, res) => {
    return sendLivenessResponse(res);
  }
);

// =============================================================================
// 14. READINESS CHECK MANAGEMENT
// =============================================================================

/**
 * Register application readiness checks.
 *
 * Registration must happen during application bootstrap.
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
 * A check should return false or throw when unhealthy.
 *
 * @param {Array<Function|object>} checks
 * @returns {void}
 */
function registerReadinessChecks(checks) {
  if (!Array.isArray(checks)) {
    throw new TypeError(
      'Readiness checks must be an array.'
    );
  }

  for (const entry of checks) {
    if (
      typeof entry === 'function'
    ) {
      continue;
    }

    if (
      !entry ||
      typeof entry !== 'object' ||
      typeof entry.check !== 'function'
    ) {
      throw new TypeError(
        'Each readiness check must be a function or an object containing a check function.'
      );
    }

    if (
      entry.name !== undefined &&
      (
        typeof entry.name !== 'string' ||
        !entry.name.trim()
      )
    ) {
      throw new TypeError(
        'Readiness check names must be non-empty strings.'
      );
    }
  }

  app.locals.readinessChecks = [...checks];
}

/**
 * Execute an individual readiness check.
 *
 * @param {Function|object} entry
 * @returns {Promise<void>}
 */
async function executeReadinessCheck(entry) {
  const check = typeof entry === 'function'
    ? entry
    : entry.check;

  const result = await check();

  if (result === false) {
    throw new Error(
      'Readiness check returned false.'
    );
  }
}

/**
 * Execute all registered readiness checks.
 *
 * @returns {Promise<object>}
 */
async function collectReadinessResults() {
  const checks = Array.isArray(
    app.locals.readinessChecks
  )
    ? app.locals.readinessChecks
    : [];

  const results = await Promise.allSettled(
    checks.map(executeReadinessCheck)
  );

  const failedChecks = results
    .map((result, index) => ({
      result,
      entry: checks[index],
    }))
    .filter(
      ({ result }) => result.status === 'rejected'
    )
    .map(({ result, entry }) => ({
      name:
        typeof entry === 'function'
          ? entry.name || 'unnamed'
          : entry.name || 'unnamed',
      error:
        result.status === 'rejected'
          ? result.reason
          : null,
    }));

  return {
    ready: failedChecks.length === 0,
    totalChecks: checks.length,
    failedChecks,
  };
}

// =============================================================================
// 15. READINESS ENDPOINTS
// =============================================================================

/**
 * Readiness indicates whether required application dependencies
 * are available.
 *
 * Failed dependency details are logged internally, not exposed.
 */
async function readinessHandler(req, res) {
  const readiness = await collectReadinessResults();

  if (!readiness.ready) {
    log(
      'error',
      {
        event: 'readiness_check_failed',
        service: SERVICE_NAME,
        totalChecks: readiness.totalChecks,
        failedChecks: readiness.failedChecks.map(
          (entry) => ({
            name: entry.name,
            errorName: entry.error?.name ?? 'UnknownError',
          })
        ),
      },
      'Application readiness check failed'
    );
  }

  return res.status(
    readiness.ready ? 200 : 503
  ).json({
    status: readiness.ready
      ? 'ready'
      : 'not_ready',
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
  });
}

const readinessPaths = [
  ...HEALTH_PATHS.readiness,
  '/ready',
  `${API_PREFIX}/ready`,
  `${API_PREFIX}/health/ready`,
];

app.get(
  [...new Set(readinessPaths)],
  readinessHandler
);

// =============================================================================
// 16. APPLICATION ROUTE REGISTRATION
// =============================================================================
//
// Mount implemented application routes here.
//
// Example:
//
// import authRoutes from './routes/auth.routes.js';
// app.use(`${API_PREFIX}/auth`, authRoutes);
//
// Rules:
//   - Do not register unimplemented route modules.
//   - Apply authentication to private resources.
//   - Apply authorization to administrative routes.
//   - Validate incoming external data.
//   - Keep business logic in services.
//   - Keep database operations in repositories.
//
// PAYMENT WEBHOOKS
//
// Webhook routes that require raw request-body signature verification
// must be configured before the global JSON parser, or use a dedicated
// raw-body capture strategy.
//
// MULTIPART UPLOADS
//
// Use route-specific multipart middleware rather than global parsing.
//
// =============================================================================

// =============================================================================
// 17. NOT FOUND HANDLER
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
// 18. ERROR NORMALIZATION
// =============================================================================

/**
 * Resolve an HTTP status code from an error.
 *
 * @param {Error} error
 * @returns {number}
 */
function resolveErrorStatus(error) {
  if (error?.type === 'entity.too.large') {
    return 413;
  }

  if (
    error?.type === 'entity.parse.failed' ||
    error?.type === 'entity.verify.failed'
  ) {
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

/**
 * Resolve a stable public error code.
 *
 * @param {number} statusCode
 * @param {Error} error
 * @returns {string}
 */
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
    (
      typeof error?.code === 'string' &&
      /^[A-Z][A-Z0-9_]{1,63}$/.test(error.code)
        ? error.code
        : 'REQUEST_ERROR'
    );
}

/**
 * Resolve a safe public error message.
 *
 * @param {number} statusCode
 * @returns {string}
 */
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

  if (
    statusCode >= 500 &&
    statusCode !== 503
  ) {
    return 'An unexpected server error occurred.';
  }

  return messages[statusCode] ??
    'The request could not be processed.';
}

// =============================================================================
// 19. CENTRALIZED ERROR HANDLER
// =============================================================================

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
// 20. PUBLIC APPLICATION EXPORTS
// =============================================================================

export {
  app,
  API_PREFIX,
  SERVICE_NAME,
  normalizeApiPrefix,
  createHttpError,
  registerReadinessChecks,
  collectReadinessResults,
};

export default app;

// =============================================================================
// END OF FILE
// =============================================================================
