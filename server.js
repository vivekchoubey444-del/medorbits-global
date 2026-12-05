"use strict";

/**
 * =============================================================================
 * MEDORBITS -- APPLICATION SERVER
 * File: /server.js
 * Project version: 3.0.0
 * Runtime: Node.js >= 22
 * Framework: Express 5
 * Module system: ES Modules
 *
 * Features:
 * - Environment configuration and validation
 * - Security headers and CORS
 * - Compression and request parsing
 * - Request and correlation identification
 * - API rate limiting
 * - Optional API route registration
 * - Static website and PWA delivery
 * - Health, liveness and readiness endpoints
 * - Centralized error handling
 * - Graceful shutdown
 *
 * Safety:
 * - No automatic database migrations
 * - No automatic database seeding
 * - No automatic dependency upgrades
 * - No secret exposure in logs
 * =============================================================================
 */

import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import http from "node:http";
import { fileURLToPath } from "node:url";

import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import { createProxyMiddleware } from "http-proxy-middleware";

// =============================================================================
// 01. PROJECT ROOT
// =============================================================================

const __filename = fileURLToPath(import.meta.url);
const ROOT_DIR = path.dirname(__filename);

const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const ASSETS_DIR = path.join(ROOT_DIR, "assets");

// =============================================================================
// 02. ENVIRONMENT INITIALIZATION
// =============================================================================

const INITIAL_NODE_ENV = process.env.NODE_ENV || "development";

if (INITIAL_NODE_ENV !== "production") {
  dotenv.config({
    path: path.join(ROOT_DIR, ".env"),
    override: false
  });
}

const NODE_ENV = process.env.NODE_ENV || INITIAL_NODE_ENV;

const IS_PRODUCTION = NODE_ENV === "production";
const IS_DEVELOPMENT = NODE_ENV === "development";
const IS_TEST = NODE_ENV === "test";

const PORT = Number.parseInt(process.env.PORT || "3000", 10);
const HOST = process.env.HOST || "0.0.0.0";

const APP_NAME = process.env.APP_NAME || "MedOrbits";
const APP_VERSION = process.env.APP_VERSION || "3.0.0";

const API_PREFIX = process.env.API_PREFIX || "/api";
const API_ORIGIN = (process.env.API_ORIGIN || "").trim();
if (IS_PRODUCTION && !API_ORIGIN) {
  throw new Error("API_ORIGIN must point to the MedOrbits API service in production.");
}

const REQUEST_TIMEOUT_MS = Number.parseInt(
  process.env.REQUEST_TIMEOUT_MS || "30000",
  10
);

const HEADERS_TIMEOUT_MS = Number.parseInt(
  process.env.HEADERS_TIMEOUT_MS || "35000",
  10
);

const KEEP_ALIVE_TIMEOUT_MS = Number.parseInt(
  process.env.KEEP_ALIVE_TIMEOUT_MS || "5000",
  10
);

const SHUTDOWN_TIMEOUT_MS = Number.parseInt(
  process.env.SHUTDOWN_TIMEOUT_MS || "10000",
  10
);

const RATE_LIMIT_WINDOW_MS = Number.parseInt(
  process.env.RATE_LIMIT_WINDOW_MS || "900000",
  10
);

const RATE_LIMIT_MAX = Number.parseInt(
  process.env.RATE_LIMIT_MAX || "200",
  10
);

const RATE_LIMIT_ENABLED =
  process.env.RATE_LIMIT_ENABLED !== "false";

const TRUST_PROXY_HOPS = Number.parseInt(
  process.env.TRUST_PROXY_HOPS || "0",
  10
);

const JSON_BODY_LIMIT = process.env.JSON_BODY_LIMIT || "10mb";
const FORM_BODY_LIMIT = process.env.FORM_BODY_LIMIT || "10mb";

const CORS_ORIGINS = (
  process.env.CORS_ORIGINS ||
  "http://localhost:3000,http://127.0.0.1:3000"
)
  .split(",")
  .map(value => value.trim())
  .filter(Boolean);

const CORS_METHODS = (
  process.env.CORS_METHODS ||
  "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS"
)
  .split(",")
  .map(value => value.trim())
  .filter(Boolean);

const CORS_HEADERS = (
  process.env.CORS_HEADERS ||
  "Content-Type,Authorization,X-Request-ID,X-Correlation-ID"
)
  .split(",")
  .map(value => value.trim())
  .filter(Boolean);

const CORS_CREDENTIALS =
  process.env.CORS_CREDENTIALS === "true";

// =============================================================================
// 03. CONFIGURATION VALIDATION
// =============================================================================

function validateNumber(name, value, minimum, maximum) {
  if (
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new Error(`Invalid configuration: ${name}`);
  }
}

function validateNonEmpty(name, value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Invalid configuration: ${name}`);
  }
}

validateNumber("PORT", PORT, 1, 65535);
validateNumber("REQUEST_TIMEOUT_MS", REQUEST_TIMEOUT_MS, 1000, 300000);
validateNumber("HEADERS_TIMEOUT_MS", HEADERS_TIMEOUT_MS, 1000, 300000);
validateNumber("KEEP_ALIVE_TIMEOUT_MS", KEEP_ALIVE_TIMEOUT_MS, 1000, 300000);
validateNumber("SHUTDOWN_TIMEOUT_MS", SHUTDOWN_TIMEOUT_MS, 1000, 120000);
validateNumber("RATE_LIMIT_WINDOW_MS", RATE_LIMIT_WINDOW_MS, 1000, 86400000);
validateNumber("RATE_LIMIT_MAX", RATE_LIMIT_MAX, 1, 1000000);
validateNumber("TRUST_PROXY_HOPS", TRUST_PROXY_HOPS, 0, 20);

validateNonEmpty("APP_NAME", APP_NAME);
validateNonEmpty("APP_VERSION", APP_VERSION);
validateNonEmpty("JSON_BODY_LIMIT", JSON_BODY_LIMIT);
validateNonEmpty("FORM_BODY_LIMIT", FORM_BODY_LIMIT);

if (!["development", "production", "test"].includes(NODE_ENV)) {
  throw new Error("NODE_ENV must be development, production or test.");
}

if (
  !API_PREFIX.startsWith("/") ||
  API_PREFIX.endsWith("/") ||
  API_PREFIX.includes("?") ||
  API_PREFIX.includes("#") ||
  API_PREFIX.includes(" ")
) {
  throw new Error(
    "API_PREFIX must be a valid absolute path without a trailing slash."
  );
}

if (!CORS_METHODS.length || !CORS_HEADERS.length) {
  throw new Error("CORS methods and headers cannot be empty.");
}

if (CORS_CREDENTIALS && CORS_ORIGINS.includes("*")) {
  throw new Error(
    "Wildcard CORS origins cannot be combined with credentials."
  );
}

if (HEADERS_TIMEOUT_MS <= KEEP_ALIVE_TIMEOUT_MS) {
  throw new Error(
    "HEADERS_TIMEOUT_MS must be greater than KEEP_ALIVE_TIMEOUT_MS."
  );
}

const allowedOrigins = new Set();

for (const configuredOrigin of CORS_ORIGINS) {
  if (configuredOrigin === "*") {
    continue;
  }

  let parsedOrigin;

  try {
    parsedOrigin = new URL(configuredOrigin);
  } catch {
    throw new Error("Invalid CORS origin configuration.");
  }

  if (
    !["http:", "https:"].includes(parsedOrigin.protocol) ||
    parsedOrigin.origin !== configuredOrigin.replace(/\/$/, "")
  ) {
    throw new Error("CORS entries must be valid origins without paths.");
  }

  allowedOrigins.add(parsedOrigin.origin);
}

// =============================================================================
// 04. LOGGING
// =============================================================================

function log(message) {
  console.log(`[MedOrbits] ${message}`);
}

function warn(message) {
  console.warn(`[MedOrbits WARNING] ${message}`);
}

function logError(message, error) {
  console.error(`[MedOrbits ERROR] ${message}`, {
    message: error instanceof Error
      ? error.message
      : "Unknown error"
  });
}

log("Initializing application server.");
log(`Environment: ${NODE_ENV}`);
log(`Node.js: ${process.version}`);

// =============================================================================
// 05. EXPRESS APPLICATION
// =============================================================================

const app = express();

app.disable("x-powered-by");
app.set("env", NODE_ENV);
app.set("trust proxy", TRUST_PROXY_HOPS);

// =============================================================================
// 06. SECURITY HEADERS
// =============================================================================

app.use(
  helmet({
    // Transitional CSP for the current static site: several existing pages
    // still contain inline scripts/styles. Keep object embedding and framing
    // disabled, allow only the Razorpay checkout origins required by payments,
    // and migrate inline code to external files/nonces before removing unsafe-inline.
    contentSecurityPolicy: IS_PRODUCTION ? {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "https://checkout.razorpay.com"],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https:"],
        imgSrc: ["'self'", "data:", "https:"],
        fontSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https://api.razorpay.com", "https://lumberjack.razorpay.com"],
        frameSrc: ["'self'", "https://api.razorpay.com", "https://checkout.razorpay.com"],
        upgradeInsecureRequests: []
      }
    } : false,

    crossOriginResourcePolicy: {
      policy: "same-site"
    },

    referrerPolicy: {
      policy: "strict-origin-when-cross-origin"
    },

    hsts: IS_PRODUCTION
      ? {
          maxAge: 31536000,
          includeSubDomains: true,
          preload: false
        }
      : false
  })
);

// =============================================================================
// 07. CORS
// =============================================================================

const corsOptions = {
  credentials: CORS_CREDENTIALS,
  methods: CORS_METHODS,
  allowedHeaders: CORS_HEADERS,
  maxAge: 86400,

  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }

    if (CORS_ORIGINS.includes("*")) {
      return callback(null, true);
    }

    let requestOrigin;

    try {
      requestOrigin = new URL(origin).origin;
    } catch {
      return callback(
        Object.assign(new Error("Invalid request origin."), {
          status: 403
        })
      );
    }

    if (allowedOrigins.has(requestOrigin)) {
      return callback(null, true);
    }

    return callback(
      Object.assign(
        new Error("Origin not allowed by MedOrbits CORS policy."),
        { status: 403 }
      )
    );
  }
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

// =============================================================================
// 08. COMPRESSION
// =============================================================================

app.use(
  compression({
    threshold: 1024,
    level: 6
  })
);

// =============================================================================
// 09. REQUEST IDENTIFICATION
// =============================================================================

function isValidRequestId(value) {
  return (
    typeof value === "string" &&
    value.length <= 128 &&
    /^[a-zA-Z0-9._:-]+$/.test(value)
  );
}

app.use((req, res, next) => {
  const incomingId = req.get("X-Request-ID");
  const incomingCorrelationId = req.get("X-Correlation-ID");

  const requestId = isValidRequestId(incomingId)
    ? incomingId
    : crypto.randomUUID();

  const correlationId = isValidRequestId(incomingCorrelationId)
    ? incomingCorrelationId
    : requestId;

  req.id = requestId;
  req.correlationId = correlationId;

  res.setHeader("X-Request-ID", requestId);
  res.setHeader("X-Correlation-ID", correlationId);

  next();
});

// =============================================================================
// 10. REQUEST LOGGING
// =============================================================================

app.use((req, res, next) => {
  const healthPaths = new Set([
    "/health",
    "/health/live",
    "/health/ready",
    "/live",
    "/ready"
  ]);

  if (healthPaths.has(req.path)) {
    return next();
  }

  const startedAt = Date.now();

  res.on("finish", () => {
    log(
      `${req.method} ${req.path} ${res.statusCode} ` +
      `${Date.now() - startedAt}ms ${req.id}`
    );
  });

  next();
});

// =============================================================================
// 11. REQUEST BODY PARSING
// =============================================================================

app.use((req, res, next) => {
  if (req.path === API_PREFIX || req.path.startsWith(`${API_PREFIX}/`)) return next();
  return express.json({ limit: JSON_BODY_LIMIT, strict: true })(req, res, next);
});

app.use((req, res, next) => {
  if (req.path === API_PREFIX || req.path.startsWith(`${API_PREFIX}/`)) return next();
  return express.urlencoded({ extended: true, limit: FORM_BODY_LIMIT, parameterLimit: 1000 })(req, res, next);
});

// =============================================================================
// 12. RATE LIMITING
// =============================================================================

const apiLimiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  limit: RATE_LIMIT_MAX,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  message: {
    success: false,
    error: "Too many requests. Please try again later."
  },

  handler(req, res) {
    res.status(429).json({
      success: false,
      error: "Too many requests.",
      requestId: req.id
    });
  }
});

if (RATE_LIMIT_ENABLED) {
  app.use(API_PREFIX, apiLimiter);
}

// Preserve the original /api path and request stream. This keeps browser
// authentication cookies same-origin and allows raw payment webhook bodies.
if (API_ORIGIN) {
  const parsedApiOrigin = new URL(API_ORIGIN);
  if (!['http:', 'https:'].includes(parsedApiOrigin.protocol) || parsedApiOrigin.username || parsedApiOrigin.password || parsedApiOrigin.pathname !== '/' || parsedApiOrigin.search || parsedApiOrigin.hash) {
    throw new Error('API_ORIGIN must be an HTTP(S) origin without credentials, path, query or fragment.');
  }
  const apiProxy = createProxyMiddleware({
    target: parsedApiOrigin.origin,
    changeOrigin: true,
    xfwd: true,
    proxyTimeout: 30000,
    timeout: 35000,
    pathFilter: (pathname) => pathname === API_PREFIX || pathname.startsWith(`${API_PREFIX}/`),
    on: {
      error(error, req, res) {
        if (!res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ success: false, error: { code: 'API_UNAVAILABLE', message: 'The account service is temporarily unavailable.' }, requestId: req.id }));
        }
      }
    }
  });
  app.use(apiProxy);
}

// =============================================================================
// 13. APPLICATION INFORMATION
// =============================================================================

app.locals.application = Object.freeze({
  name: APP_NAME,
  version: APP_VERSION,
  environment: NODE_ENV,
  apiPrefix: API_PREFIX
});

// =============================================================================
// 14. STATIC FILE DELIVERY
// =============================================================================

const staticDirectories = [
  { url: "/assets", directory: ASSETS_DIR },
  { url: "/public", directory: PUBLIC_DIR },
  { url: "/images", directory: path.join(ROOT_DIR, "images") },
  { url: "/brochures", directory: path.join(ROOT_DIR, "brochures") },
  { url: "/data", directory: path.join(ROOT_DIR, "data") },
  { url: "/pages", directory: path.join(ROOT_DIR, "pages") },
  // Explicit public page roots. Never mount the whole repository as static.
  { url: "/account", directory: path.join(ROOT_DIR, "account"), noStore: true },
  { url: "/admin", directory: path.join(ROOT_DIR, "admin"), noStore: true },
  { url: "/career", directory: path.join(ROOT_DIR, "career") },
  { url: "/education", directory: path.join(ROOT_DIR, "education") },
  { url: "/legal", directory: path.join(ROOT_DIR, "legal") },
  { url: "/official-documents", directory: path.join(ROOT_DIR, "official-documents") },
  { url: "/support", directory: path.join(ROOT_DIR, "support") },
  { url: "/locales", directory: path.join(ROOT_DIR, "locales") }
];

for (const item of staticDirectories) {
  if (!fs.existsSync(item.directory)) {
    continue;
  }

  app.use(
    item.url,
    express.static(item.directory, {
      dotfiles: "deny",
      index: false,
      fallthrough: true,
      etag: true,
      lastModified: true,
      maxAge: item.noStore ? 0 : (IS_PRODUCTION ? "1d" : 0),
      setHeaders(response) {
        if (item.noStore) response.setHeader("Cache-Control", "no-store, private");
      }
    })
  );

  log(`Static directory mounted: ${item.url}`);
}

// =============================================================================
// 15. ROOT-LEVEL PUBLIC FILES
// =============================================================================

const publicRootFiles = [
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "manifest.json",
  "manifest.webmanifest",
  "offline.html",
  "service-worker.js"
];

for (const filename of publicRootFiles) {
  const filePath = path.join(ROOT_DIR, filename);

  if (!fs.existsSync(filePath)) {
    continue;
  }

  app.get(`/${filename}`, (req, res, next) => {
    if (filename === "service-worker.js") {
      res.setHeader("Service-Worker-Allowed", "/");
      res.setHeader("Cache-Control", "no-cache");
    }

    res.sendFile(filePath, error => {
      if (error && !res.headersSent) {
        next(error);
      }
    });
  });
}

// =============================================================================
// 16. ROOT WEBSITE
// =============================================================================

app.get("/", (req, res, next) => {
  const indexFile = path.join(ROOT_DIR, "index.html");

  if (!fs.existsSync(indexFile)) {
    return res.status(200).json({
      success: true,
      application: APP_NAME,
      version: APP_VERSION,
      message: "MedOrbits application server is running."
    });
  }

  res.sendFile(indexFile, error => {
    if (error && !res.headersSent) {
      next(error);
    }
  });
});

// =============================================================================
// 17. PUBLIC PAGE ROUTES
// =============================================================================

const allowedPages = new Set([
  "about.html",
  "courses.html",
  "colleges.html",
  "universities.html",
  "contact.html",
  "search.html",
  "brochures.html",
  "help-centre.html",
  "sitemap.html",
  "offline.html",
  "request-guidance.html"
]);

app.get("/:page", (req, res, next) => {
  const page = req.params.page;

  if (!allowedPages.has(page)) {
    return next();
  }

  const pageFile = path.join(ROOT_DIR, page);

  if (!fs.existsSync(pageFile)) {
    return next();
  }

  res.sendFile(pageFile, error => {
    if (error && !res.headersSent) {
      next(error);
    }
  });
});

// =============================================================================
// 18. API ROOT
// =============================================================================

app.get(API_PREFIX, (req, res) => {
  res.status(200).json({
    success: true,
    application: APP_NAME,
    version: APP_VERSION,
    message: "MedOrbits API is operational."
  });
});

// =============================================================================
// 19. MEDORBITS API ROUTE DEFINITIONS
// =============================================================================

// The public website is a gateway only. API routes are implemented in api/app.js
// and reached through the same-origin API_ORIGIN reverse proxy above.

// =============================================================================
// 22. HEALTH AND LIVENESS
// =============================================================================

function healthResponse(req, res) {
  res.status(200).json({
    success: true,
    status: "ok",
    application: APP_NAME,
    version: APP_VERSION,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    requestId: req.id
  });
}

app.get("/health", healthResponse);
app.get("/health/live", healthResponse);
app.get("/live", healthResponse);

// =============================================================================
// 23. READINESS
// =============================================================================

async function readinessResponse(req, res) {
  if (!API_ORIGIN) {
    return res.status(503).json({
      success: false,
      status: "not_ready",
      checks: { application: "ok", api: "not_configured" },
      requestId: req.id,
      timestamp: new Date().toISOString()
    });
  }

  try {
    const target = new URL(`${API_PREFIX}/health/ready`, API_ORIGIN);
    const response = await fetch(target, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(2500),
      cache: "no-store"
    });
    const ready = response.ok;
    return res.status(ready ? 200 : 503).json({
      success: ready,
      status: ready ? "ok" : "not_ready",
      checks: { application: "ok", api: ready ? "ok" : "unavailable" },
      requestId: req.id,
      timestamp: new Date().toISOString()
    });
  } catch {
    return res.status(503).json({
      success: false,
      status: "not_ready",
      checks: { application: "ok", api: "unavailable" },
      requestId: req.id,
      timestamp: new Date().toISOString()
    });
  }
}

app.get("/health/ready", (req, res, next) => readinessResponse(req, res).catch(next));
app.get("/ready", (req, res, next) => readinessResponse(req, res).catch(next));

// =============================================================================
// 24. API STATUS
// =============================================================================

app.get(`${API_PREFIX}/status`, (req, res) => {
  res.status(200).json({
    success: true,
    application: APP_NAME,
    version: APP_VERSION,
    environment: NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    apiMode: API_ORIGIN ? "reverse-proxy" : "not-configured",
    timestamp: new Date().toISOString()
  });
});

// =============================================================================
// 25. NOT FOUND HANDLER
// =============================================================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "Resource not found.",
    path: req.path,
    requestId: req.id
  });
});

// =============================================================================
// 26. GLOBAL ERROR HANDLER
// =============================================================================

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const requestedStatus = Number(
    error.status || error.statusCode
  );

  const statusCode =
    Number.isInteger(requestedStatus) &&
    requestedStatus >= 400 &&
    requestedStatus < 600
      ? requestedStatus
      : 500;

  const safeMessage = statusCode >= 500
    ? "Internal server error."
    : error.message || "Request failed.";

  console.error("[MedOrbits ERROR]", {
    requestId: req.id,
    method: req.method,
    path: req.path,
    status: statusCode,
    message: statusCode >= 500
      ? "Internal application error."
      : safeMessage
  });

  const response = {
    success: false,
    error: safeMessage,
    requestId: req.id
  };

  if (
    IS_DEVELOPMENT &&
    process.env.EXPOSE_ERROR_STACK === "true"
  ) {
    response.stack = error.stack;
  }

  res.status(statusCode).json(response);
});

// =============================================================================
// 27. HTTP SERVER
// =============================================================================

const server = http.createServer(app);

server.requestTimeout = REQUEST_TIMEOUT_MS;
server.headersTimeout = HEADERS_TIMEOUT_MS;
server.keepAliveTimeout = KEEP_ALIVE_TIMEOUT_MS;

// =============================================================================
// 28. GRACEFUL SHUTDOWN
// =============================================================================

let shuttingDown = false;

function shutdown(signal = "SHUTDOWN", exitCode = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  if (exitCode !== 0) {
    process.exitCode = exitCode;
  }

  warn(`Received ${signal}. Starting graceful shutdown.`);

  const forceExitTimer = setTimeout(() => {
    warn("Graceful shutdown timeout exceeded.");

    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }

    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  forceExitTimer.unref();

  if (!server.listening) {
    clearTimeout(forceExitTimer);
    return;
  }

  server.close(error => {
    clearTimeout(forceExitTimer);

    if (error) {
      logError("HTTP server shutdown failed.", error);
      process.exitCode = 1;
      return;
    }

    log("HTTP server closed successfully.");
  });

  if (typeof server.closeIdleConnections === "function") {
    server.closeIdleConnections();
  }
}

// =============================================================================
// 29. PROCESS ERROR HANDLING
// =============================================================================

process.on("SIGINT", () => shutdown("SIGINT", 0));
process.on("SIGTERM", () => shutdown("SIGTERM", 0));

process.on("unhandledRejection", reason => {
  logError(
    "Unhandled promise rejection.",
    reason instanceof Error
      ? reason
      : new Error("Unknown rejection")
  );

  shutdown("UNHANDLED_REJECTION", 1);
});

process.on("uncaughtException", error => {
  logError("Uncaught exception.", error);
  shutdown("UNCAUGHT_EXCEPTION", 1);
});

// =============================================================================
// 30. SERVER STARTUP
// =============================================================================

async function startServer() {
  if (server.listening) {
    return server;
  }

  return new Promise((resolve, reject) => {
    const onError = error => {
      server.removeListener("listening", onListening);
      reject(error);
    };

    const onListening = () => {
      server.removeListener("error", onError);

      log("==============================================");
      log("MEDORBITS SERVER STARTED");
      log(`Host: ${HOST}`);
      log(`Port: ${PORT}`);
      log(`Environment: ${NODE_ENV}`);
      log(`Version: ${APP_VERSION}`);
      log(`API prefix: ${API_PREFIX}`);
      log(`API mode: ${API_ORIGIN ? "reverse-proxy" : "not-configured"}`);
      log("Database migrations: disabled");
      log("Database seeding: disabled");
      log("==============================================");

      resolve(server);
    };

    server.once("error", onError);
    server.once("listening", onListening);

    server.listen(PORT, HOST);
  });
}

// =============================================================================
// 31. BOOTSTRAP
// =============================================================================

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === __filename;

if (isMainModule && !IS_TEST) {
  startServer().catch(error => {
    logError("Server startup failed.", error);
    process.exitCode = 1;
  });
}

// =============================================================================
// 32. EXPORTS
// =============================================================================

export {
  app,
  server,
  startServer,
  shutdown,
};

export default app;

// =============================================================================
// END OF MEDORBITS SERVER
// =============================================================================