'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /middleware.js
 * Version: 3.2.2
 * Module: ES Module
 * Runtime: Node.js >=22.19.0
 * Framework: Express 4
 *
 * PURPOSE
 *   Centralized HTTP middleware configuration for MedOrbits.
 *
 * FEATURES
 *   - Helmet security headers and production CSP
 *   - Environment-based CORS with origin validation
 *   - HTTP response compression
 *   - Cryptographically generated request IDs
 *   - JSON and URL-encoded body parsing
 *   - Privacy-conscious request logging
 *   - No-store response middleware
 *   - 404 response handling
 *   - Centralized production-safe error handling
 *
 * SECURITY
 *   - No hardcoded credentials
 *   - No wildcard CORS
 *   - No sensitive request-body logging
 *   - No query-string logging
 *   - No production stack-trace exposure
 *   - Configurable request body limits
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

const SAFE_ERROR_CODES = /^[A-Z0-9_.-]{1,100}$/;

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
 * Validate and normalize a configured CORS origin.
 *
 * Only explicit HTTP/HTTPS origins are accepted.
 * Wildcards, credentials, paths, query strings and fragments are rejected.
 *
 * @param {string} value
 * @returns {string}
 */
function normalizeOrigin(value) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value === '*'
  ) {
    throw new TypeError('Invalid CORS origin configuration.');
  }

  let parsed;

  try {
    parsed = new URL(value);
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
 * Resolve allowed CORS origins.
 *
 * Environment variables:
 *   CORS_ORIGINS
 *   ALLOWED_ORIGINS
 *
 * Example:
 *   CORS_ORIGINS=https://medorbits.in,https://www.medorbits.in
 *
 * @returns {string[]}
 */
function getAllowedOrigins() {
  const configuredValue =
    process.env.CORS_ORIGINS ||
    process.env.ALLOWED_ORIGINS;

  const configuredOrigins = parseList(configuredValue);

  if (configuredOrigins.length > 0) {
    return [
      ...new Set(configuredOrigins.map(normalizeOrigin))
    ];
  }

  return IS_PRODUCTION
    ? [...PRODUCTION_ORIGINS]
    : [...DEVELOPMENT_ORIGINS];
}

const ALLOWED_ORIGINS = Object.freeze(getAllowedOrigins());

/**
 * Determine whether a browser origin is permitted.
 *
 * Requests without an Origin header are allowed because server-to-server,
 * CLI, health-check and same-origin requests may not send one.
 *
 * @param {string | undefined} origin
 * @returns {boolean}
 */
function isOriginAllowed(origin) {
  if (!origin) {
    return true;
  }

  let normalizedOrigin;

  try {
    normalizedOrigin = normalizeOrigin(origin);
  } catch {
    return false;
  }

  return ALLOWED_ORIGINS.includes(normalizedOrigin);
}

/**
 * Generate a cryptographically random request identifier.
 *
 * Incoming IDs are accepted only if they match a restricted character set.
 * This supports request correlation across trusted infrastructure.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function requestId(req, res, next) {
  const suppliedId = req.get('X-Request-ID');

  const validSuppliedId =
    typeof suppliedId === 'string' &&
    /^[a-zA-Z0-9._-]{1,100}$/.test(suppliedId);

  const id = validSuppliedId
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
 * Production CSP is restrictive by default.
 * Review it if the frontend uses inline scripts, external APIs,
 * third-party authentication, analytics or external asset providers.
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
            'connect-src': ["'self'", 'https:'],
            'font-src': ["'self'", 'https:', 'data:'],
            'form-action': ["'self'"],
            'frame-ancestors': ["'self'"],
            'img-src': ["'self'", 'data:', 'https:'],
            'object-src': ["'none'"],
            'script-src': ["'self'"],
            'style-src': [
              "'self'",
              "'unsafe-inline'",
              'https:'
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
          includeSubDomains: false,
          preload: false
        }
      : false
  });
}

/**
 * Configure CORS.
 *
 * CORS is a browser access policy, not authentication or authorization.
 *
 * @returns {import('cors').CorsOptions}
 */
export function corsMiddleware() {
  return cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin)) {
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
 * Configure HTTP response compression.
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
 * Resolve and validate the request body limit.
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
 * Does not log query strings or arbitrary URL path parameters.
 *
 * @param {import('express').Request} req
 * @returns {string}
 */
function getRouteLabel(req) {
  if (req.route?.path) {
    const routePath = Array.isArray(req.route.path)
      ? req.route.path.join('|')
      : req.route.path;

    return `${req.baseUrl || ''}${routePath}`;
  }

  return '[unmatched]';
}

/**
 * Basic structured request logger.
 *
 * Does not log:
 *   - Request or response bodies
 *   - Authorization headers
 *   - Cookies
 *   - Passwords
 *   - Payment information
 *   - Query strings
 *   - Arbitrary unmatched URL paths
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
 * Apply selectively to authenticated, account, application,
 * payment and other sensitive API routes.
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
 * Create a safe error code.
 *
 * @param {unknown} value
 * @returns {string}
 */
function getSafeErrorCode(value) {
  if (
    typeof value === 'string' &&
    SAFE_ERROR_CODES.test(value)
  ) {
    return value;
  }

  return 'INTERNAL_SERVER_ERROR';
}

/**
 * Map common request errors to safe client-facing messages.
 *
 * @param {number} statusCode
 * @param {string} errorCode
 * @returns {string}
 */
function getPublicErrorMessage(statusCode, errorCode) {
  if (statusCode === 404) {
    return 'The requested resource was not found.';
  }

  if (statusCode === 403 && errorCode === 'CORS_ORIGIN_DENIED') {
    return 'Origin is not permitted.';
  }

  if (statusCode === 413) {
    return 'Request body exceeds the permitted size.';
  }

  if (statusCode === 415) {
    return 'Unsupported media type.';
  }

  if (statusCode === 400) {
    return 'Invalid request.';
  }

  if (statusCode === 422) {
    return 'Request validation failed.';
  }

  return 'Request could not be completed.';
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
 * Register after all application routes and notFoundHandler.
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

  let statusCode = Number(
    error.status || error.statusCode || 500
  );

  if (
    !Number.isInteger(statusCode) ||
    statusCode < 400 ||
    statusCode > 599
  ) {
    statusCode = 500;
  }

  const errorCode = getSafeErrorCode(
    error.code || error.type
  );

  const isServerError = statusCode >= 500;

  const response = {
    success: false,

    error: {
      code: errorCode,

      message: IS_PRODUCTION
        ? getPublicErrorMessage(statusCode, errorCode)
        : error.message || 'Request could not be completed.'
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
 * Configure all global application middleware.
 *
 * IMPORTANT:
 * Call this before mounting API routes.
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
 * IMPORTANT:
 * Call this after mounting all application routes.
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
 * Default middleware configuration.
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
