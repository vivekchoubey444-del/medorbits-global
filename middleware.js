/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /middleware.js
 * Version: 3.2.2
 * Module: ES Module
 * Runtime: Node.js >=22
 * Framework: Express 4
 *
 * PURPOSE
 *   Centralized HTTP middleware configuration for MedOrbits.
 *
 * FEATURES
 *   - Helmet security headers
 *   - Environment-based CORS
 *   - Compression
 *   - Request ID assignment
 *   - JSON and URL-encoded body parsing
 *   - Request logging
 *   - 404 response handling
 *   - Centralized error handling
 *
 * SECURITY
 *   - No hardcoded credentials
 *   - No wildcard CORS by default
 *   - No sensitive request-body logging
 *   - Production-safe error responses
 * ============================================================================
 */

import crypto from "node:crypto";
import process from "node:process";

import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";

const NODE_ENV = process.env.NODE_ENV || "development";
const IS_PRODUCTION = NODE_ENV === "production";

const DEFAULT_BODY_LIMIT = "1mb";
const DEFAULT_PARAMETER_LIMIT = 100;

const DEFAULT_ALLOWED_METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS"
];

const DEFAULT_ALLOWED_HEADERS = [
  "Content-Type",
  "Authorization",
  "X-Requested-With",
  "X-Request-ID",
  "Accept",
  "Origin"
];

/**
 * Safely parse comma-separated environment values.
 */
function parseList(value, fallback = []) {
  if (!value || typeof value !== "string") {
    return fallback;
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Normalize configured CORS origins.
 */
function getAllowedOrigins() {
  const configuredOrigins = parseList(
    process.env.CORS_ORIGINS || process.env.ALLOWED_ORIGINS,
    []
  );

  if (configuredOrigins.length > 0) {
    return configuredOrigins;
  }

  if (!IS_PRODUCTION) {
    return [
      "http://localhost:3000",
      "http://localhost:4173",
      "http://localhost:5173",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:5173"
    ];
  }

  return [
    "https://medorbits.in",
    "https://www.medorbits.in"
  ];
}

const ALLOWED_ORIGINS = getAllowedOrigins();

/**
 * Check whether an origin is permitted.
 *
 * Requests without an Origin header are allowed because server-to-server,
 * CLI and same-origin requests may not send one.
 */
function isOriginAllowed(origin) {
  if (!origin) {
    return true;
  }

  return ALLOWED_ORIGINS.includes(origin);
}

/**
 * Generate a cryptographically random request identifier.
 */
export function requestId(req, res, next) {
  const suppliedId = req.get("X-Request-ID");

  const validSuppliedId =
    typeof suppliedId === "string" &&
    /^[a-zA-Z0-9._-]{1,100}$/.test(suppliedId);

  req.id = validSuppliedId
    ? suppliedId
    : crypto.randomUUID();

  res.setHeader("X-Request-ID", req.id);

  next();
}

/**
 * Configure Helmet security headers.
 */
export function securityHeaders() {
  return helmet({
    contentSecurityPolicy: IS_PRODUCTION
      ? {
          useDefaults: true,
          directives: {
            "default-src": ["'self'"],
            "base-uri": ["'self'"],
            "font-src": ["'self'", "https:", "data:"],
            "form-action": ["'self'"],
            "frame-ancestors": ["'self'"],
            "img-src": ["'self'", "data:", "https:"],
            "object-src": ["'none'"],
            "script-src": ["'self'"],
            "style-src": ["'self'", "'unsafe-inline'", "https:"],
            "connect-src": ["'self'", "https:"],
            "upgrade-insecure-requests": []
          }
        }
      : false,

    crossOriginEmbedderPolicy: false,

    crossOriginResourcePolicy: {
      policy: "cross-origin"
    },

    referrerPolicy: {
      policy: "strict-origin-when-cross-origin"
    },

    hsts: IS_PRODUCTION
      ? {
          maxAge: 31536000,
          includeSubDomains: true
        }
      : false
  });
}

/**
 * Configure CORS.
 *
 * An unapproved browser origin receives a CORS error.
 * This does not replace authentication or authorization.
 */
export function corsMiddleware() {
  return cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }

      const error = new Error("Origin is not permitted by CORS policy.");
      error.status = 403;
      error.code = "CORS_ORIGIN_DENIED";

      return callback(error);
    },

    methods: DEFAULT_ALLOWED_METHODS,

    allowedHeaders: DEFAULT_ALLOWED_HEADERS,

    exposedHeaders: [
      "X-Request-ID"
    ],

    credentials: true,

    maxAge: 86400,

    optionsSuccessStatus: 204
  });
}

/**
 * Configure HTTP response compression.
 */
export function compressionMiddleware() {
  return compression({
    threshold: 1024,
    level: 6,

    filter(req, res) {
      if (req.headers["x-no-compression"]) {
        return false;
      }

      return compression.filter(req, res);
    }
  });
}

/**
 * Configure request body parsers.
 */
export function bodyParserMiddleware() {
  const bodyLimit = process.env.REQUEST_BODY_LIMIT || DEFAULT_BODY_LIMIT;

  return [
    express.json({
      limit: bodyLimit,
      strict: true,
      type: [
        "application/json",
        "application/*+json"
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
 * Basic request logger.
 *
 * Does not log request bodies, authorization headers, cookies,
 * passwords, payment data or personal application information.
 */
export function requestLogger(req, res, next) {
  const startedAt = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs =
      Number(process.hrtime.bigint() - startedAt) / 1e6;

    const entry = {
      timestamp: new Date().toISOString(),
      level: "info",
      requestId: req.id || null,
      method: req.method,
      path: req.path,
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
 * Prevent caching of sensitive API responses.
 *
 * Apply selectively to authenticated or sensitive API routes.
 */
export function noStore(req, res, next) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  next();
}

/**
 * Handle unmatched routes.
 */
export function notFoundHandler(req, res, next) {
  const error = new Error("The requested resource was not found.");

  error.status = 404;
  error.code = "ROUTE_NOT_FOUND";

  next(error);
}

/**
 * Centralized Express error handler.
 *
 * Must be registered after all routes and not-found middleware.
 */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let statusCode = Number(error.status || error.statusCode || 500);

  if (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599) {
    statusCode = 500;
  }

  const isServerError = statusCode >= 500;

  const response = {
    success: false,
    error: {
      code: error.code || "INTERNAL_SERVER_ERROR",
      message: isServerError && IS_PRODUCTION
        ? "An unexpected server error occurred."
        : error.message || "Request could not be completed."
    },
    requestId: req.id || null,
    timestamp: new Date().toISOString()
  };

  if (!IS_PRODUCTION && error.stack) {
    response.error.stack = error.stack;
  }

  if (isServerError) {
    console.error(
      JSON.stringify({
        level: "error",
        requestId: req.id || null,
        method: req.method,
        path: req.path,
        statusCode,
        message: error.message,
        stack: error.stack
      })
    );
  }

  return res.status(statusCode).json(response);
}

/**
 * Configure all global application middleware.
 *
 * IMPORTANT:
 * Call this before mounting API routes.
 *
 * @param {import("express").Express} app
 * @param {object} options
 * @returns {import("express").Express}
 */
export function configureMiddleware(app, options = {}) {
  if (!app || typeof app.use !== "function") {
    throw new TypeError(
      "configureMiddleware requires a valid Express application."
    );
  }

  const {
    requestLogging = true,
    bodyParsing = true,
    compressionEnabled = true,
    securityEnabled = true,
    corsEnabled = true
  } = options;

  app.disable("x-powered-by");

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
 */
export function configureErrorHandling(app) {
  if (!app || typeof app.use !== "function") {
    throw new TypeError(
      "configureErrorHandling requires a valid Express application."
    );
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

/**
 * Default middleware configuration.
 */
export default {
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
};
