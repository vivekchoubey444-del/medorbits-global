'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /middleware.js
 * Module Version: 5.0.0
 * Project Version: 4.2.0
 * Policy: MO-MIDDLEWARE-002
 *
 * Runtime:      Node.js >=22.19.0
 * Framework:    Express 4.x
 * Module:       ES Modules
 *
 * REQUIRED DEPENDENCIES
 *   express
 *   helmet
 *   cors
 *   compression
 *
 * RESPONSIBILITIES
 *   - HTTP security headers and Content Security Policy
 *   - Explicit origin-based CORS
 *   - Cryptographically generated request identifiers
 *   - Response compression
 *   - Bounded JSON and URL-encoded request parsing
 *   - Privacy-conscious structured request logging
 *   - Sensitive-response cache prevention
 *   - Standardized 404 and error responses
 *   - Explicit middleware and error-handler registration
 *
 * SECURITY PRINCIPLES
 *   - No wildcard credentialed CORS.
 *   - No unrestricted origin reflection.
 *   - No request or response body logging.
 *   - No production stack-trace disclosure.
 *   - No production internal error-message disclosure.
 *   - No unbounded request-body configuration.
 *   - No embedded credentials or secrets.
 *   - No trust in client-supplied request IDs.
 *
 * ============================================================================
 */

import crypto from 'node:crypto';
import process from 'node:process';

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';

/* ============================================================================
 * 01. CONSTANTS
 * ============================================================================
 */

const APP_NAME = 'MedOrbits';

const MODULE_VERSION = '5.0.0';

const PROJECT_VERSION = '4.2.0';

const NODE_ENV = process.env.NODE_ENV || 'development';

const IS_PRODUCTION = NODE_ENV === 'production';

const DEFAULT_BODY_LIMIT = '1mb';

const MAX_BODY_LIMIT_BYTES = 25 * 1024 * 1024;

const DEFAULT_PARAMETER_LIMIT = 100;

const MAX_PARAMETER_LIMIT = 10000;

const DEFAULT_COMPRESSION_THRESHOLD = 1024;

const DEFAULT_COMPRESSION_LEVEL = 6;

const DEFAULT_ALLOWED_METHODS = Object.freeze([
  'GET',
  'HEAD',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'OPTIONS'
]);

const DEFAULT_ALLOWED_HEADERS = Object.freeze([
  'Accept',
  'Authorization',
  'Content-Type',
  'Origin',
  'X-Requested-With',
  'X-Request-ID',
  'X-CSRF-Token',
  'Idempotency-Key'
]);

const DEFAULT_EXPOSED_HEADERS = Object.freeze([
  'X-Request-ID'
]);

const DEVELOPMENT_ORIGINS = Object.freeze([
  'http://localhost:3000',
  'http://localhost:4173',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:4173',
  'http://127.0.0.1:5173'
]);

const PRODUCTION_ORIGINS = Object.freeze([
  'https://medorbits.in',
  'https://www.medorbits.in'
]);

const REQUEST_ID_HEADER = 'X-Request-ID';

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{1,100}$/;

const SAFE_ERROR_CODE_PATTERN = /^[A-Z0-9_.-]{1,100}$/;

const BODY_LIMIT_PATTERN = /^([1-9]\d*)(b|kb|mb|gb)?$/i;

const HTTP_ERROR_CODES = Object.freeze({
  'entity.parse.failed': 'INVALID_JSON',
  'entity.too.large': 'PAYLOAD_TOO_LARGE',
  'entity.verify.failed': 'INVALID_REQUEST_BODY',
  'encoding.unsupported': 'UNSUPPORTED_CONTENT_ENCODING',
  'charset.unsupported': 'UNSUPPORTED_CHARSET',
  'parameters.too.many': 'TOO_MANY_PARAMETERS',
  'CORS_ORIGIN_DENIED': 'CORS_ORIGIN_DENIED',
  'ROUTE_NOT_FOUND': 'ROUTE_NOT_FOUND'
});

const PUBLIC_ERROR_MESSAGES = Object.freeze({
  400: 'Invalid request.',
  401: 'Authentication is required.',
  403: 'Access to this resource is forbidden.',
  404: 'The requested resource was not found.',
  405: 'The requested method is not allowed.',
  408: 'The request timed out.',
  409: 'The request conflicts with the current resource state.',
  413: 'Request body exceeds the permitted size.',
  415: 'Unsupported request media type.',
  422: 'Request validation failed.',
  429: 'Too many requests. Please try again later.'
});

/* ============================================================================
 * 02. ENVIRONMENT CONFIGURATION
 * ============================================================================
 */

/**
 * Parse a comma-separated environment variable.
 *
 * @param {unknown} value
 * @param {string[]} fallback
 * @returns {string[]}
 */
function parseList(value, fallback = []) {
  if (typeof value !== 'string' || !value.trim()) {
    return [...fallback];
  }

  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Read a strict boolean environment variable.
 *
 * Accepted values:
 *   true
 *   false
 *
 * @param {string} name
 * @param {boolean} defaultValue
 * @returns {boolean}
 */
function readBoolean(name, defaultValue) {
  const value = process.env[name];

  if (value === undefined || value === '') {
    return defaultValue;
  }

  if (value === 'true') {
    return true;
  }

  if (value === 'false') {
    return false;
  }

  throw new Error(
    `[${APP_NAME}] ${name} must be exactly "true" or "false".`
  );
}

/**
 * Convert a supported body-limit string into bytes.
 *
 * @param {string} value
 * @returns {number}
 */
function parseBodyLimitBytes(value) {
  const match = BODY_LIMIT_PATTERN.exec(value);

  if (!match) {
    throw new Error(
      `[${APP_NAME}] Invalid request body limit configuration.`
    );
  }

  const amount = Number(match[1]);

  const unit = (match[2] || 'b').toLowerCase();

  const multipliers = {
    b: 1,
    kb: 1024,
    mb: 1024 * 1024,
    gb: 1024 * 1024 * 1024
  };

  const bytes = amount * multipliers[unit];

  if (
    !Number.isSafeInteger(bytes) ||
    bytes < 1 ||
    bytes > MAX_BODY_LIMIT_BYTES
  ) {
    throw new Error(
      `[${APP_NAME}] Request body limit must be between 1 byte and 25 MB.`
    );
  }

  return bytes;
}

/**
 * Resolve the configured request body limit.
 *
 * Environment:
 *   REQUEST_BODY_LIMIT
 *
 * @returns {string}
 */
function getBodyLimit() {
  const value = (
    process.env.REQUEST_BODY_LIMIT || DEFAULT_BODY_LIMIT
  ).trim();

  parseBodyLimitBytes(value);

  return value;
}

/**
 * Resolve URL-encoded parameter limit.
 *
 * Environment:
 *   REQUEST_PARAMETER_LIMIT
 *
 * @returns {number}
 */
function getParameterLimit() {
  const raw = process.env.REQUEST_PARAMETER_LIMIT;

  if (raw === undefined || raw === '') {
    return DEFAULT_PARAMETER_LIMIT;
  }

  const value = Number(raw);

  if (
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_PARAMETER_LIMIT
  ) {
    throw new Error(
      `[${APP_NAME}] REQUEST_PARAMETER_LIMIT must be between 1 and ${MAX_PARAMETER_LIMIT}.`
    );
  }

  return value;
}

/**
 * Validate a positive integer configuration value.
 *
 * @param {string} name
 * @param {number} fallback
 * @param {number} minimum
 * @param {number} maximum
 * @returns {number}
 */
function readInteger(name, fallback, minimum, maximum) {
  const raw = process.env[name];

  if (raw === undefined || raw === '') {
    return fallback;
  }

  const value = Number(raw);

  if (
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new Error(
      `[${APP_NAME}] ${name} must be between ${minimum} and ${maximum}.`
    );
  }

  return value;
}

/* ============================================================================
 * 03. CORS ORIGIN VALIDATION
 * ============================================================================
 */

/**
 * Normalize and validate an HTTP origin.
 *
 * Paths, credentials, queries, fragments and wildcard origins are rejected.
 *
 * @param {string} value
 * @returns {string}
 */
function normalizeOrigin(value) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim() === '*'
  ) {
    throw new TypeError(
      `[${APP_NAME}] Invalid CORS origin configuration.`
    );
  }

  let parsed;

  try {
    parsed = new URL(value.trim());
  } catch {
    throw new TypeError(
      `[${APP_NAME}] Invalid CORS origin configuration.`
    );
  }

  if (
    !['http:', 'https:'].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash ||
    parsed.origin === 'null'
  ) {
    throw new TypeError(
      `[${APP_NAME}] Invalid CORS origin configuration.`
    );
  }

  if (
    IS_PRODUCTION &&
    parsed.protocol !== 'https:'
  ) {
    throw new TypeError(
      `[${APP_NAME}] Production CORS origins must use HTTPS.`
    );
  }

  return parsed.origin;
}

/**
 * Resolve the allowed origin set.
 *
 * Environment:
 *   CORS_ORIGINS
 *   ALLOWED_ORIGINS
 *
 * @returns {Set<string>}
 */
function getAllowedOrigins() {
  const configuredValue =
    process.env.CORS_ORIGINS ??
    process.env.ALLOWED_ORIGINS;

  const origins =
    configuredValue !== undefined
      ? parseList(configuredValue)
      : IS_PRODUCTION
        ? [...PRODUCTION_ORIGINS]
        : [...DEVELOPMENT_ORIGINS];

  if (origins.length === 0) {
    throw new Error(
      `[${APP_NAME}] CORS origin configuration cannot be empty.`
    );
  }

  return new Set(origins.map(normalizeOrigin));
}

/**
 * Check whether a browser origin is permitted.
 *
 * Requests without Origin are allowed for non-browser clients.
 *
 * CORS is not authentication or authorization.
 *
 * @param {string | undefined} origin
 * @param {Set<string>} allowedOrigins
 * @returns {boolean}
 */
function isOriginAllowed(origin, allowedOrigins) {
  if (!origin) {
    return true;
  }

  try {
    return allowedOrigins.has(normalizeOrigin(origin));
  } catch {
    return false;
  }
}

/* ============================================================================
 * 04. REQUEST IDENTIFICATION
 * ============================================================================
 */

/**
 * Generate a cryptographically random request ID.
 *
 * Client-supplied request IDs are deliberately not trusted.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function requestId(req, res, next) {
  const id = crypto.randomUUID();

  req.id = id;

  res.locals.requestId = id;

  res.setHeader(REQUEST_ID_HEADER, id);

  next();
}

/* ============================================================================
 * 05. SECURITY HEADERS
 * ============================================================================
 */

/**
 * Resolve Content Security Policy connection sources.
 *
 * Environment:
 *   CSP_CONNECT_SOURCES
 *
 * Accepted examples:
 *   'self'
 *   https://api.example.com
 *   wss://socket.example.com
 *
 * Wildcard sources and arbitrary CSP expressions are rejected.
 *
 * @returns {string[]}
 */
function getCspConnectSources() {
  const configured = parseList(
    process.env.CSP_CONNECT_SOURCES,
    ["'self'"]
  );

  const normalized = configured.map((source) => {
    if (source === "'self'") {
      return source;
    }

    if (
      source.includes('*') ||
      source.includes("'") ||
      source.includes(';')
    ) {
      throw new Error(
        `[${APP_NAME}] Invalid CSP connection source.`
      );
    }

    let parsed;

    try {
      parsed = new URL(source);
    } catch {
      throw new Error(
        `[${APP_NAME}] Invalid CSP connection source.`
      );
    }

    if (
      !['https:', 'wss:'].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      throw new Error(
        `[${APP_NAME}] CSP connection sources must be HTTPS or WSS origins.`
      );
    }

    return parsed.origin;
  });

  return [...new Set(normalized)];
}

/**
 * Configure Helmet security headers.
 *
 * Environment:
 *   CSP_CONNECT_SOURCES
 *   HSTS_INCLUDE_SUBDOMAINS
 *   HSTS_PRELOAD
 *
 * @returns {import('express').RequestHandler}
 */
export function securityHeaders() {
  const connectSources = getCspConnectSources();

  const hstsIncludeSubDomains = readBoolean(
    'HSTS_INCLUDE_SUBDOMAINS',
    false
  );

  const hstsPreload = readBoolean(
    'HSTS_PRELOAD',
    false
  );

  if (hstsPreload && !hstsIncludeSubDomains) {
    throw new Error(
      `[${APP_NAME}] HSTS preload requires HSTS_INCLUDE_SUBDOMAINS=true.`
    );
  }

  return helmet({
    contentSecurityPolicy: IS_PRODUCTION
      ? {
          useDefaults: true,

          directives: {
            'default-src': ["'self'"],

            'base-uri': ["'self'"],

            'connect-src': connectSources,

            'font-src': [
              "'self'",
              'data:'
            ],

            'form-action': ["'self'"],

            'frame-ancestors': ["'self'"],

            'img-src': [
              "'self'",
              'data:',
              'https:'
            ],

            'object-src': ["'none'"],

            'script-src': ["'self'"],

            'style-src': [
              "'self'",
              "'unsafe-inline'"
            ],

            'upgrade-insecure-requests': []
          }
        }
      : false,

    crossOriginEmbedderPolicy: false,

    referrerPolicy: {
      policy: 'strict-origin-when-cross-origin'
    },

    hsts: IS_PRODUCTION
      ? {
          maxAge: 31536000,
          includeSubDomains: hstsIncludeSubDomains,
          preload: hstsPreload
        }
      : false
  });
}

/* ============================================================================
 * 06. CORS MIDDLEWARE
 * ============================================================================
 */

/**
 * Configure explicit CORS policy.
 *
 * Environment:
 *   CORS_ORIGINS
 *   ALLOWED_ORIGINS
 *   CORS_CREDENTIALS
 *
 * @returns {import('cors').RequestHandler}
 */
export function corsMiddleware() {
  const allowedOrigins = getAllowedOrigins();

  const credentialsEnabled = readBoolean(
    'CORS_CREDENTIALS',
    true
  );

  return cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin, allowedOrigins)) {
        return callback(null, true);
      }

      const error = new Error(
        'Origin is not permitted by CORS policy.'
      );

      error.status = 403;
      error.code = 'CORS_ORIGIN_DENIED';

      return callback(error);
    },

    methods: [...DEFAULT_ALLOWED_METHODS],

    allowedHeaders: [...DEFAULT_ALLOWED_HEADERS],

    exposedHeaders: [...DEFAULT_EXPOSED_HEADERS],

    credentials: credentialsEnabled,

    maxAge: 86400,

    optionsSuccessStatus: 204
  });
}

/* ============================================================================
 * 07. RESPONSE COMPRESSION
 * ============================================================================
 */

/**
 * Configure HTTP response compression.
 *
 * Environment:
 *   COMPRESSION_LEVEL
 *
 * @returns {import('express').RequestHandler}
 */
export function compressionMiddleware() {
  const level = readInteger(
    'COMPRESSION_LEVEL',
    DEFAULT_COMPRESSION_LEVEL,
    1,
    9
  );

  return compression({
    threshold: DEFAULT_COMPRESSION_THRESHOLD,

    level,

    filter(req, res) {
      if (req.headers['x-no-compression'] !== undefined) {
        return false;
      }

      return compression.filter(req, res);
    }
  });
}

/* ============================================================================
 * 08. REQUEST BODY PARSING
 * ============================================================================
 */

/**
 * Configure JSON and URL-encoded parsers.
 *
 * Environment:
 *   REQUEST_BODY_LIMIT
 *   REQUEST_PARAMETER_LIMIT
 *
 * @returns {import('express').RequestHandler[]}
 */
export function bodyParserMiddleware() {
  const bodyLimit = getBodyLimit();

  const parameterLimit = getParameterLimit();

  return [
    express.json({
      limit: bodyLimit,
      strict: true,

      type: [
        'application/json',
        'application/*+json'
      ]
    }),

    express.urlencoded({
      extended: false,
      limit: bodyLimit,
      parameterLimit
    })
  ];
}

/* ============================================================================
 * 09. PRIVACY-CONSCIOUS REQUEST LOGGING
 * ============================================================================
 */

/**
 * Return a safe Express route label.
 *
 * Actual URL paths and query strings are never logged.
 *
 * @param {import('express').Request} req
 * @returns {string}
 */
function getRouteLabel(req) {
  if (!req.route?.path) {
    return '[unmatched]';
  }

  const routePath = Array.isArray(req.route.path)
    ? req.route.path.map(String).join('|')
    : String(req.route.path);

  return routePath.slice(0, 300);
}

/**
 * Write a structured log entry.
 *
 * @param {'info'|'warn'|'error'} level
 * @param {Record<string, unknown>} entry
 */
function writeLog(level, entry) {
  const output = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    application: APP_NAME,
    ...entry
  });

  if (level === 'error') {
    console.error(output);
    return;
  }

  if (level === 'warn') {
    console.warn(output);
    return;
  }

  console.info(output);
}

/**
 * Structured request logger.
 *
 * Does not log:
 *   - Request or response bodies
 *   - Authorization headers
 *   - Cookies
 *   - Query strings
 *   - Actual unmatched URL paths
 *   - Passwords or payment information
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function requestLogger(req, res, next) {
  const startedAt = process.hrtime.bigint();

  res.once('finish', () => {
    const durationMs =
      Number(process.hrtime.bigint() - startedAt) / 1e6;

    const statusCode = res.statusCode;

    const level =
      statusCode >= 500
        ? 'error'
        : statusCode >= 400
          ? 'warn'
          : 'info';

    writeLog(level, {
      requestId: req.id || null,
      method: req.method,
      route: getRouteLabel(req),
      statusCode,
      durationMs: Number(durationMs.toFixed(2))
    });
  });

  next();
}

/* ============================================================================
 * 10. PRIVATE RESPONSE CACHE CONTROL
 * ============================================================================
 */

/**
 * Disable caching for sensitive responses.
 *
 * Apply selectively to authenticated and private routes.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function noStore(req, res, next) {
  res.setHeader(
    'Cache-Control',
    'no-store, no-cache, must-revalidate, private'
  );

  res.setHeader('Pragma', 'no-cache');

  res.setHeader('Expires', '0');

  next();
}

/* ============================================================================
 * 11. ERROR NORMALIZATION
 * ============================================================================
 */

/**
 * Resolve a safe public error code.
 *
 * @param {unknown} error
 * @returns {string}
 */
function getSafeErrorCode(error) {
  if (!error || typeof error !== 'object') {
    return 'INTERNAL_SERVER_ERROR';
  }

  const type =
    typeof error.type === 'string'
      ? error.type
      : '';

  if (HTTP_ERROR_CODES[type]) {
    return HTTP_ERROR_CODES[type];
  }

  const code =
    typeof error.code === 'string'
      ? error.code
      : '';

  if (HTTP_ERROR_CODES[code]) {
    return HTTP_ERROR_CODES[code];
  }

  if (
    /^(VALIDATION|AUTH|RESOURCE|APPLICATION|PAYMENT|DOCUMENT)_/.test(code) &&
    SAFE_ERROR_CODE_PATTERN.test(code)
  ) {
    return code;
  }

  return 'INTERNAL_SERVER_ERROR';
}

/**
 * Resolve a safe public error message.
 *
 * @param {number} statusCode
 * @param {string} errorCode
 * @returns {string}
 */
function getPublicErrorMessage(statusCode, errorCode) {
  const specificMessages = {
    CORS_ORIGIN_DENIED: 'Origin is not permitted.',
    INVALID_JSON: 'Request contains invalid JSON.',
    INVALID_REQUEST_BODY: 'Request body could not be processed.',
    UNSUPPORTED_CONTENT_ENCODING: 'Unsupported content encoding.',
    UNSUPPORTED_CHARSET: 'Unsupported character encoding.',
    TOO_MANY_PARAMETERS: 'Request contains too many parameters.',
    PAYLOAD_TOO_LARGE: PUBLIC_ERROR_MESSAGES[413],
    ROUTE_NOT_FOUND: PUBLIC_ERROR_MESSAGES[404]
  };

  return (
    specificMessages[errorCode] ||
    PUBLIC_ERROR_MESSAGES[statusCode] ||
    'Request could not be completed.'
  );
}

/**
 * Validate an HTTP error status.
 *
 * @param {unknown} value
 * @returns {number}
 */
function getSafeStatusCode(value) {
  const status = Number(value);

  if (
    Number.isInteger(status) &&
    status >= 400 &&
    status <= 599
  ) {
    return status;
  }

  return 500;
}

/* ============================================================================
 * 12. NOT FOUND HANDLER
 * ============================================================================
 */

/**
 * Handle unmatched application routes.
 *
 * Register after all application routes.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function notFoundHandler(req, res, next) {
  const error = new Error(
    'The requested resource was not found.'
  );

  error.status = 404;
  error.statusCode = 404;
  error.code = 'ROUTE_NOT_FOUND';

  next(error);
}

/* ============================================================================
 * 13. CENTRAL ERROR HANDLER
 * ============================================================================
 */

/**
 * Centralized Express error handler.
 *
 * Production responses never expose internal error messages or stack traces.
 *
 * @param {Error & {
 *   status?: number,
 *   statusCode?: number,
 *   code?: string,
 *   type?: string
 * }} error
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = getSafeStatusCode(
    error?.statusCode ?? error?.status
  );

  const errorCode = getSafeErrorCode(error);

  const isServerError = statusCode >= 500;

  const requestIdValue =
    res.locals.requestId ||
    req.id ||
    null;

  const publicMessage = IS_PRODUCTION
    ? getPublicErrorMessage(statusCode, errorCode)
    : (
        typeof error?.message === 'string'
          ? error.message
          : getPublicErrorMessage(statusCode, errorCode)
      );

  const response = {
    success: false,

    error: {
      code: errorCode,
      message: publicMessage
    },

    requestId: requestIdValue,

    timestamp: new Date().toISOString()
  };

  if (!IS_PRODUCTION && typeof error?.stack === 'string') {
    response.error.stack = error.stack;
  }

  const logEntry = {
    requestId: requestIdValue,
    method: req.method,
    route: getRouteLabel(req),
    statusCode,
    errorCode,
    errorName:
      typeof error?.name === 'string'
        ? error.name.slice(0, 100)
        : 'Error'
  };

  if (!IS_PRODUCTION) {
    if (typeof error?.message === 'string') {
      logEntry.message = error.message;
    }

    if (typeof error?.stack === 'string') {
      logEntry.stack = error.stack;
    }
  }

  writeLog(
    isServerError ? 'error' : 'warn',
    logEntry
  );

  return res.status(statusCode).json(response);
}

/* ============================================================================
 * 14. CONFIGURATION VALIDATION
 * ============================================================================
 */

/**
 * Validate middleware options.
 *
 * @param {object} options
 * @returns {object}
 */
function validateMiddlewareOptions(options) {
  if (
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options)
  ) {
    throw new TypeError(
      `[${APP_NAME}] Middleware options must be an object.`
    );
  }

  const defaults = {
    requestLogging: true,
    bodyParsing: true,
    compressionEnabled: true,
    securityEnabled: true,
    corsEnabled: true
  };

  const allowedKeys = new Set(Object.keys(defaults));

  for (const [key, value] of Object.entries(options)) {
    if (!allowedKeys.has(key)) {
      throw new TypeError(
        `[${APP_NAME}] Unknown middleware option: ${key}.`
      );
    }

    if (typeof value !== 'boolean') {
      throw new TypeError(
        `[${APP_NAME}] Middleware option "${key}" must be boolean.`
      );
    }
  }

  return {
    ...defaults,
    ...options
  };
}

/**
 * Validate an Express application instance.
 *
 * @param {unknown} app
 * @param {string} functionName
 */
function assertExpressApplication(app, functionName) {
  if (
    !app ||
    typeof app !== 'function' ||
    typeof app.use !== 'function' ||
    typeof app.disable !== 'function'
  ) {
    throw new TypeError(
      `${functionName} requires a valid Express application.`
    );
  }
}

/* ============================================================================
 * 15. GLOBAL MIDDLEWARE REGISTRATION
 * ============================================================================
 */

/**
 * Configure global application middleware.
 *
 * Register before mounting application routes.
 *
 * Recommended order:
 *   1. Request ID
 *   2. Security headers
 *   3. CORS
 *   4. Compression
 *   5. Request logging
 *   6. Body parsers
 *   7. Application routes
 *
 * Request logging is intentionally before body parsing so parser errors
 * are included in request completion logs.
 *
 * @param {import('express').Express} app
 * @param {object} [options]
 * @returns {import('express').Express}
 */
export function configureMiddleware(app, options = {}) {
  assertExpressApplication(app, 'configureMiddleware');

  const config = validateMiddlewareOptions(options);

  app.disable('x-powered-by');

  // Establish a server-generated request identifier.
  app.use(requestId);

  // Apply security headers.
  if (config.securityEnabled) {
    app.use(securityHeaders());
  }

  // Apply explicit cross-origin policy.
  if (config.corsEnabled) {
    app.use(corsMiddleware());
  }

  // Compress eligible HTTP responses.
  if (config.compressionEnabled) {
    app.use(compressionMiddleware());
  }

  // Log request completion, including parser failures.
  if (config.requestLogging) {
    app.use(requestLogger);
  }

  // Parse supported request bodies.
  if (config.bodyParsing) {
    for (const parser of bodyParserMiddleware()) {
      app.use(parser);
    }
  }

  return app;
}

/* ============================================================================
 * 16. ERROR HANDLING REGISTRATION
 * ============================================================================
 */

/**
 * Register terminal error-handling middleware.
 *
 * Register after every application route.
 *
 * @param {import('express').Express} app
 * @returns {import('express').Express}
 */
export function configureErrorHandling(app) {
  assertExpressApplication(app, 'configureErrorHandling');

  app.use(notFoundHandler);

  app.use(errorHandler);

  return app;
}

/* ============================================================================
 * 17. MODULE STATUS
 * ============================================================================
 */

/**
 * Return safe middleware module metadata.
 *
 * @returns {Readonly<object>}
 */
export function getMiddlewareStatus() {
  return Object.freeze({
    name: APP_NAME,
    moduleVersion: MODULE_VERSION,
    projectVersion: PROJECT_VERSION,
    environment: NODE_ENV,
    production: IS_PRODUCTION,
    moduleSystem: 'esm',
    framework: 'express-4',
    features: Object.freeze({
      requestIdentification: true,
      securityHeaders: true,
      contentSecurityPolicy: IS_PRODUCTION,
      cors: true,
      compression: true,
      bodyParsing: true,
      requestLogging: true,
      noStore: true,
      errorNormalization: true
    })
  });
}

/* ============================================================================
 * 18. DEFAULT EXPORT
 * ============================================================================
 */

const middleware = Object.freeze({
  requestId,
  securityHeaders,
  corsMiddleware,
  compressionMiddleware,
  bodyParserMiddleware,
  requestLogger,
  noStore,
  notFoundHandler,
  errorHandler,
  configureMiddleware,
  configureErrorHandling,
  getMiddlewareStatus
});

export default middleware;

/* ============================================================================
 * END OF MEDORBITS GLOBAL MIDDLEWARE
 * ============================================================================
 */
