'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /middleware.js
 * Version: 3.2.3
 * Module: ES Module
 * Runtime: Node.js >=22.19.0
 * Framework: Express 4
 *
 * PURPOSE
 *   Centralized HTTP middleware configuration.
 *
 * FEATURES
 *   - Helmet security headers and production CSP
 *   - Explicit environment-based CORS
 *   - HTTP response compression
 *   - Cryptographically generated request IDs
 *   - JSON and URL-encoded body parsing
 *   - Privacy-conscious structured request logging
 *   - Selective no-store response middleware
 *   - 404 handling
 *   - Centralized production-safe error handling
 *
 * REQUIRED PACKAGES
 *   express
 *   helmet
 *   cors
 *   compression
 * ============================================================================
 */

import crypto from 'node:crypto';
import process from 'node:process';

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';

const DEFAULT_BODY_LIMIT = '1mb';
const DEFAULT_PARAMETER_LIMIT = 100;

const DEFAULT_ALLOWED_METHODS = Object.freeze([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'OPTIONS'
]);

const DEFAULT_ALLOWED_HEADERS = Object.freeze([
  'Content-Type',
  'Authorization',
  'X-Requested-With',
  'X-Request-ID',
  'X-CSRF-Token',
  'Idempotency-Key',
  'Accept',
  'Origin'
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

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{1,100}$/;
const SAFE_ERROR_CODE_PATTERN = /^[A-Z0-9_.-]{1,100}$/;

const HTTP_ERROR_CODES = Object.freeze({
  'entity.parse.failed': 'INVALID_JSON',
  'entity.too.large': 'PAYLOAD_TOO_LARGE',
  'encoding.unsupported': 'UNSUPPORTED_CONTENT_ENCODING',
  'charset.unsupported': 'UNSUPPORTED_CHARSET',
  'parameters.too.many': 'TOO_MANY_PARAMETERS',
  'CORS_ORIGIN_DENIED': 'CORS_ORIGIN_DENIED'
});

/**
 * Parse comma-separated environment values.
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
 * Validate and normalize a CORS origin.
 *
 * Rejects:
 *   - Wildcard origins
 *   - Non-HTTP protocols
 *   - Credentials
 *   - Paths
 *   - Query strings
 *   - Fragments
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
    throw new TypeError('Invalid CORS origin configuration.');
  }

  let parsed;

  try {
    parsed = new URL(value.trim());
  } catch {
    throw new TypeError('Invalid CORS origin configuration.');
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
    throw new TypeError('Invalid CORS origin configuration.');
  }

  if (IS_PRODUCTION && parsed.protocol !== 'https:') {
    throw new TypeError(
      'Production CORS origins must use HTTPS.'
    );
  }

  return parsed.origin;
}

/**
 * Resolve configured CORS origins.
 *
 * Environment:
 *   CORS_ORIGINS
 *   ALLOWED_ORIGINS
 *
 * @returns {string[]}
 */
function getAllowedOrigins() {
  const configuredValue =
    process.env.CORS_ORIGINS ||
    process.env.ALLOWED_ORIGINS;

  const configuredOrigins = parseList(configuredValue);

  const origins = configuredOrigins.length > 0
    ? configuredOrigins
    : IS_PRODUCTION
      ? [...PRODUCTION_ORIGINS]
      : [...DEVELOPMENT_ORIGINS];

  return [...new Set(origins.map(normalizeOrigin))];
}

/**
 * Determine whether an origin is permitted.
 *
 * Requests without an Origin header are allowed for non-browser
 * clients, health checks, CLI tools and server-to-server traffic.
 *
 * @param {string | undefined} origin
 * @param {Set<string>} allowedOrigins
 * @returns {boolean}
 */
function isOriginAllowed(origin, allowedOrigins) {
  if (!origin) {
    return true;
  }

  let normalizedOrigin;

  try {
    normalizedOrigin = normalizeOrigin(origin);
  } catch {
    return false;
  }

  return allowedOrigins.has(normalizedOrigin);
}

/**
 * Generate a request ID.
 *
 * Incoming request IDs are accepted only when they match a
 * restricted character set. Otherwise a new UUID is generated.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function requestId(req, res, next) {
  const suppliedId = req.get('X-Request-ID');

  const id =
    typeof suppliedId === 'string' &&
    REQUEST_ID_PATTERN.test(suppliedId)
      ? suppliedId
      : crypto.randomUUID();

  req.id = id;
  res.locals.requestId = id;

  res.setHeader('X-Request-ID', id);

  next();
}

/**
 * Configure Helmet security headers.
 *
 * Production CSP uses same-origin connections by default.
 * Extend the directives deliberately when external resources
 * are required by the frontend.
 *
 * @returns {import('express').RequestHandler}
 */
export function securityHeaders() {
  return helmet({
    contentSecurityPolicy: IS_PRODUCTION
      ? {
          useDefaults: true,
          directives: {
            'default-src': ["'self'"],
            'base-uri': ["'self'"],
            'connect-src': ["'self'"],
            'font-src': ["'self'", 'data:'],
            'form-action': ["'self'"],
            'frame-ancestors': ["'self'"],
            'img-src': ["'self'", 'data:', 'https:'],
            'object-src': ["'none'"],
            'script-src': ["'self'"],
            'style-src': ["'self'", "'unsafe-inline'"],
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
          includeSubDomains: false,
          preload: false
        }
      : false
  });
}

/**
 * Configure CORS.
 *
 * CORS is not authentication or authorization.
 *
 * @returns {import('cors').RequestHandler}
 */
export function corsMiddleware() {
  // Resolve configuration at setup time, not module import time.
  const allowedOrigins = new Set(getAllowedOrigins());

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

    credentials: true,

    maxAge: 86400,

    optionsSuccessStatus: 204
  });
}

/**
 * Configure response compression.
 *
 * @returns {import('express').RequestHandler}
 */
export function compressionMiddleware() {
  return compression({
    threshold: 1024,
    level: 6,

    filter(req, res) {
      if (req.headers['x-no-compression']) {
        return false;
      }

      return compression.filter(req, res);
    }
  });
}

/**
 * Resolve the configured request body limit.
 *
 * @returns {string}
 */
function getBodyLimit() {
  const value = process.env.REQUEST_BODY_LIMIT?.trim();

  return value || DEFAULT_BODY_LIMIT;
}

/**
 * Configure request body parsers.
 *
 * @returns {import('express').RequestHandler[]}
 */
export function bodyParserMiddleware() {
  const bodyLimit = getBodyLimit();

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
      parameterLimit: DEFAULT_PARAMETER_LIMIT
    })
  ];
}

/**
 * Resolve a privacy-conscious route label.
 *
 * Uses Express route patterns only.
 * Does not log actual URL paths, query strings or path parameters.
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
 * Structured request logger.
 *
 * Never logs:
 *   - Request or response bodies
 *   - Authorization headers
 *   - Cookies
 *   - Passwords
 *   - Payment information
 *   - Query strings
 *   - Actual unmatched URL paths
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function requestLogger(req, res, next) {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs =
      Number(process.hrtime.bigint() - startedAt) / 1e6;

    const entry = {
      timestamp: new Date().toISOString(),
      level: 'info',
      requestId: req.id || null,
      method: req.method,
      route: getRouteLabel(req),
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2))
    };

    const output = JSON.stringify(entry);

    if (res.statusCode >= 500) {
      console.error(output);
    } else if (res.statusCode >= 400) {
      console.warn(output);
    } else {
      console.info(output);
    }
  });

  next();
}

/**
 * Prevent caching of sensitive responses.
 *
 * Apply selectively to authenticated APIs, account information,
 * applications, payment operations and other sensitive resources.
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

/**
 * Resolve a safe error code.
 *
 * Known parser and middleware errors receive explicit codes.
 * Unknown internal error codes are not exposed to clients.
 *
 * @param {unknown} error
 * @returns {string}
 */
function getSafeErrorCode(error) {
  const type =
    typeof error?.type === 'string'
      ? error.type
      : '';

  if (HTTP_ERROR_CODES[type]) {
    return HTTP_ERROR_CODES[type];
  }

  const code =
    typeof error?.code === 'string'
      ? error.code
      : '';

  if (HTTP_ERROR_CODES[code]) {
    return HTTP_ERROR_CODES[code];
  }

  if (
    code.startsWith('VALIDATION_') ||
    code.startsWith('AUTH_') ||
    code.startsWith('RESOURCE_') ||
    code.startsWith('APPLICATION_')
  ) {
    return SAFE_ERROR_CODE_PATTERN.test(code)
      ? code
      : 'REQUEST_ERROR';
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
  const messages = {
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
  };

  if (errorCode === 'CORS_ORIGIN_DENIED') {
    return 'Origin is not permitted.';
  }

  if (errorCode === 'INVALID_JSON') {
    return 'Request contains invalid JSON.';
  }

  if (errorCode === 'UNSUPPORTED_CONTENT_ENCODING') {
    return 'Unsupported content encoding.';
  }

  if (errorCode === 'UNSUPPORTED_CHARSET') {
    return 'Unsupported character encoding.';
  }

  if (errorCode === 'TOO_MANY_PARAMETERS') {
    return 'Request contains too many parameters.';
  }

  if (errorCode === 'PAYLOAD_TOO_LARGE') {
    return messages[413];
  }

  return messages[statusCode] ||
    'Request could not be completed.';
}

/**
 * Handle unmatched routes.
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
  error.code = 'ROUTE_NOT_FOUND';

  next(error);
}

/**
 * Centralized Express error handler.
 *
 * Register after application routes and notFoundHandler.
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

  const candidateStatus = Number(
    error.status || error.statusCode || 500
  );

  const statusCode =
    Number.isInteger(candidateStatus) &&
    candidateStatus >= 400 &&
    candidateStatus <= 599
      ? candidateStatus
      : 500;

  const errorCode = getSafeErrorCode(error);
  const isServerError = statusCode >= 500;

  const response = {
    success: false,

    error: {
      code: errorCode,

      message: IS_PRODUCTION
        ? getPublicErrorMessage(statusCode, errorCode)
        : (
            typeof error.message === 'string'
              ? error.message
              : 'Request could not be completed.'
          )
    },

    requestId: req.id || null,

    timestamp: new Date().toISOString()
  };

  if (!IS_PRODUCTION && error.stack) {
    response.error.stack = error.stack;
  }

  if (isServerError) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      level: 'error',
      requestId: req.id || null,
      method: req.method,
      route: getRouteLabel(req),
      statusCode,
      errorCode,
      errorName: error.name || 'Error'
    };

    if (!IS_PRODUCTION) {
      logEntry.message = error.message;
      logEntry.stack = error.stack;
    }

    console.error(JSON.stringify(logEntry));
  }

  return res.status(statusCode).json(response);
}

/**
 * Configure global application middleware.
 *
 * Register before mounting application routes.
 *
 * @param {import('express').Express} app
 * @param {object} [options]
 * @returns {import('express').Express}
 */
export function configureMiddleware(app, options = {}) {
  if (!app || typeof app.use !== 'function') {
    throw new TypeError(
      'configureMiddleware requires a valid Express application.'
    );
  }

  const {
    requestLogging = true,
    bodyParsing = true,
    compressionEnabled = true,
    securityEnabled = true,
    corsEnabled = true
  } = options;

  app.disable('x-powered-by');

  app.use(requestId);

  if (securityEnabled) {
    app.use(securityHeaders());
  }

  if (corsEnabled) {
    app.use(corsMiddleware());
  }

  if (compressionEnabled) {
    app.use(compressionMiddleware());
  }

  if (bodyParsing) {
    for (const parser of bodyParserMiddleware()) {
      app.use(parser);
    }
  }

  if (requestLogging) {
    app.use(requestLogger);
  }

  return app;
}

/**
 * Register terminal middleware.
 *
 * Register after all application routes.
 *
 * @param {import('express').Express} app
 * @returns {import('express').Express}
 */
export function configureErrorHandling(app) {
  if (!app || typeof app.use !== 'function') {
    throw new TypeError(
      'configureErrorHandling requires a valid Express application.'
    );
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

/**
 * Default middleware export.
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
  configureErrorHandling
});

export default middleware;
