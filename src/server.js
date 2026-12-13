/**
 * MedOrbits -- HTTP Server Bootstrap
 * File: /src/server.js
 *
 * Runtime: Node.js >= 22
 * Framework: Express 5
 * Module system: ES Modules
 *
 * Responsibilities:
 * - Load environment variables.
 * - Validate server and database configuration.
 * - Initialize the PostgreSQL connection pool.
 * - Register database readiness checks with app.js.
 * - Start the HTTP server.
 * - Handle process signals and fatal errors.
 * - Perform graceful shutdown.
 *
 * Application middleware and routes are managed by ./app.js.
 * This module does not create a second Express application.
 */

import "dotenv/config";

import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

import app from "./app.js";

const { Pool } = pg;

// ============================================================
// CONFIGURATION UTILITIES
// ============================================================

function readString(name, fallback = "") {
  const value = process.env[name];

  return typeof value === "string" && value.trim()
    ? value.trim()
    : fallback;
}

function readInteger(
  name,
  fallback,
  { min = 1, max = Number.MAX_SAFE_INTEGER } = {}
) {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }

  if (!/^-?\d+$/.test(raw.trim())) {
    throw new Error(`${name} must be an integer.`);
  }

  const value = Number(raw.trim());

  if (
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new Error(
      `${name} must be between ${min} and ${max}.`
    );
  }

  return value;
}

function readBoolean(name, fallback = false) {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }

  const value = raw.trim().toLowerCase();

  if (value === "true") return true;
  if (value === "false") return false;

  throw new Error(
    `${name} must be either true or false.`
  );
}

function readEnum(name, fallback, allowedValues) {
  const value = readString(name, fallback);

  if (!allowedValues.includes(value)) {
    throw new Error(
      `${name} must be one of: ${allowedValues.join(", ")}.`
    );
  }

  return value;
}

// ============================================================
// ENVIRONMENT VALIDATION
// ============================================================

const environment = readEnum(
  "NODE_ENV",
  "development",
  ["development", "test", "production"]
);

const databaseUrl = readString("DATABASE_URL");

if (environment === "production" && !databaseUrl) {
  throw new Error(
    "DATABASE_URL is required in production."
  );
}

const CONFIG = Object.freeze({
  serviceName: "MedOrbits",
  version: readString(
    "APP_VERSION",
    process.env.npm_package_version || "3.0.6"
  ),

  environment,
  production: environment === "production",

  host: readString("HOST", "0.0.0.0"),

  port: readInteger("PORT", 3000, {
    min: 1,
    max: 65535
  }),

  databaseUrl,

  databaseSsl: readBoolean("DATABASE_SSL", false),

  databaseSslRejectUnauthorized: readBoolean(
    "DATABASE_SSL_REJECT_UNAUTHORIZED",
    true
  ),

  databasePoolMax: readInteger("DB_POOL_MAX", 10, {
    min: 1,
    max: 100
  }),

  databaseConnectionTimeoutMs: readInteger(
    "DB_CONNECTION_TIMEOUT_MS",
    5000,
    { min: 100, max: 120000 }
  ),

  databaseIdleTimeoutMs: readInteger(
    "DB_IDLE_TIMEOUT_MS",
    30000,
    { min: 1000, max: 600000 }
  ),

  databaseStatementTimeoutMs: readInteger(
    "DB_STATEMENT_TIMEOUT_MS",
    15000,
    { min: 100, max: 300000 }
  ),

  shutdownTimeoutMs: readInteger(
    "SHUTDOWN_TIMEOUT_MS",
    15000,
    { min: 1000, max: 300000 }
  ),

  readinessTimeoutMs: readInteger(
    "READINESS_TIMEOUT_MS",
    3000,
    { min: 100, max: 60000 }
  )
});

// ============================================================
// SERVER STATE
// ============================================================

const server = http.createServer(app);

let pool = null;
let serverStarted = false;
let shuttingDown = false;
let fatalErrorSeen = false;
let shutdownPromise = null;
let shutdownTimer = null;

// ============================================================
// STRUCTURED LOGGING
// ============================================================

function log(level, message, metadata = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: CONFIG.serviceName,
    version: CONFIG.version,
    environment: CONFIG.environment,
    message,
    ...metadata
  };

  const output = JSON.stringify(entry);

  if (level === "fatal" || level === "error") {
    console.error(output);
  } else if (level === "warn") {
    console.warn(output);
  } else {
    console.log(output);
  }
}

// ============================================================
// POSTGRESQL INITIALIZATION
// ============================================================

function createDatabasePool() {
  if (!CONFIG.databaseUrl) {
    log(
      "warn",
      "DATABASE_URL is not configured. Database functionality is disabled."
    );

    return null;
  }

  return new Pool({
    connectionString: CONFIG.databaseUrl,

    max: CONFIG.databasePoolMax,

    connectionTimeoutMillis:
      CONFIG.databaseConnectionTimeoutMs,

    idleTimeoutMillis:
      CONFIG.databaseIdleTimeoutMs,

    statement_timeout:
      CONFIG.databaseStatementTimeoutMs,

    application_name: "medorbits-api",

    ...(CONFIG.databaseSsl
      ? {
          ssl: {
            rejectUnauthorized:
              CONFIG.databaseSslRejectUnauthorized
          }
        }
      : {})
  });
}

function registerDatabaseErrorHandler(databasePool) {
  databasePool.on("error", (error) => {
    log(
      "error",
      "Unexpected PostgreSQL connection pool error.",
      {
        errorName: error.name || "Error",
        errorCode: error.code || null
      }
    );
  });
}

async function connectDatabase() {
  pool = createDatabasePool();

  app.locals.pool = pool;

  if (!pool) {
    app.locals.readinessChecks = [];
    return;
  }

  registerDatabaseErrorHandler(pool);

  try {
    await pool.query("SELECT 1");

    log(
      "info",
      "PostgreSQL connection established.",
      {
        poolMax: CONFIG.databasePoolMax
      }
    );
  } catch (error) {
    log(
      "fatal",
      "Unable to establish PostgreSQL connection.",
      {
        errorName: error.name || "Error",
        errorCode: error.code || null
      }
    );

    throw error;
  }

  // app.js executes these checks through its /ready endpoint.
  app.locals.readinessChecks = [
    async () => {
      if (shuttingDown || !pool) {
        return false;
      }

      await queryWithTimeout(
        pool,
        "SELECT 1",
        CONFIG.readinessTimeoutMs
      );

      return true;
    }
  ];
}

// ============================================================
// DATABASE QUERY TIMEOUT
// ============================================================

async function queryWithTimeout(
  queryable,
  sql,
  timeoutMs
) {
  let timeout;

  try {
    return await Promise.race([
      queryable.query(sql),

      new Promise((_, reject) => {
        timeout = setTimeout(() => {
          const error = new Error(
            "Database readiness check timed out."
          );

          error.code = "READINESS_TIMEOUT";

          reject(error);
        }, timeoutMs);

        timeout.unref?.();
      })
    ]);
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
}

// ============================================================
// HTTP SERVER LISTENING
// ============================================================

function listen() {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off("listening", onListening);
      reject(error);
    };

    const onListening = () => {
      server.off("error", onError);
      resolve();
    };

    server.once("error", onError);
    server.once("listening", onListening);

    server.listen(CONFIG.port, CONFIG.host);
  });
}

// ============================================================
// SERVER STARTUP
// ============================================================

export async function startServer() {
  if (serverStarted) {
    return server;
  }

  if (shuttingDown) {
    throw new Error(
      "Cannot start the server after shutdown has started."
    );
  }

  log("info", "Starting MedOrbits API server.");

  try {
    await connectDatabase();

    if (shuttingDown) {
      throw new Error(
        "Server startup cancelled during initialization."
      );
    }

    await listen();

    serverStarted = true;

    const address = server.address();

    log(
      "info",
      "MedOrbits API server started successfully.",
      {
        host: CONFIG.host,
        port: typeof address === "object"
          ? address.port
          : CONFIG.port,
        version: CONFIG.version,
        environment: CONFIG.environment,
        databaseEnabled: Boolean(pool),
        healthEndpoint: "/health",
        readinessEndpoint: "/ready"
      }
    );

    return server;
  } catch (error) {
    log(
      "fatal",
      "MedOrbits API startup failed.",
      {
        errorName: error.name || "Error",
        errorCode: error.code || null,
        errorMessage: error.message
      }
    );

    await closeDatabase();

    throw error;
  }
}

// ============================================================
// HTTP SERVER CLOSURE
// ============================================================

function closeHttpServer() {
  if (!server.listening) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });

    server.closeIdleConnections?.();
  });
}

// ============================================================
// DATABASE CLOSURE
// ============================================================

async function closeDatabase() {
  if (!pool) {
    app.locals.pool = null;
    return;
  }

  const activePool = pool;

  pool = null;
  app.locals.pool = null;
  app.locals.readinessChecks = [];

  try {
    await activePool.end();

    log(
      "info",
      "PostgreSQL connection pool closed."
    );
  } catch (error) {
    log(
      "error",
      "PostgreSQL connection pool shutdown failed.",
      {
        errorName: error.name || "Error",
        errorCode: error.code || null
      }
    );

    throw error;
  }
}

// ============================================================
// GRACEFUL SHUTDOWN
// ============================================================

export function shutdown(
  signal = "manual",
  { fatal = false } = {}
) {
  if (shutdownPromise) {
    return shutdownPromise;
  }

  shuttingDown = true;

  shutdownPromise = (async () => {
    log(
      "warn",
      "Graceful shutdown initiated.",
      {
        signal,
        fatal
      }
    );

    let shutdownFailed = false;

    shutdownTimer = setTimeout(() => {
      log(
        "fatal",
        "Graceful shutdown timed out. Closing remaining connections."
      );

      server.closeAllConnections?.();

      process.exit(1);
    }, CONFIG.shutdownTimeoutMs);

    shutdownTimer.unref?.();

    try {
      await closeHttpServer();
    } catch (error) {
      shutdownFailed = true;

      log(
        "error",
        "HTTP server shutdown failed.",
        {
          errorName: error.name || "Error",
          errorCode: error.code || null
        }
      );
    }

    try {
      await closeDatabase();
    } catch {
      shutdownFailed = true;
    }

    if (shutdownTimer) {
      clearTimeout(shutdownTimer);
      shutdownTimer = null;
    }

    const exitCode =
      fatal || fatalErrorSeen || shutdownFailed
        ? 1
        : 0;

    log(
      exitCode === 0 ? "info" : "error",
      "MedOrbits shutdown completed.",
      {
        exitCode
      }
    );

    process.exitCode = exitCode;
  })();

  return shutdownPromise;
}

// ============================================================
// PROCESS SIGNAL HANDLERS
// ============================================================

function registerProcessHandlers() {
  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });

  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });

  process.once("unhandledRejection", (reason) => {
    fatalErrorSeen = true;

    log(
      "fatal",
      "Unhandled promise rejection.",
      {
        reason: reason instanceof Error
          ? reason.message
          : String(reason)
      }
    );

    void shutdown(
      "unhandledRejection",
      { fatal: true }
    );
  });

  process.once("uncaughtException", (error) => {
    fatalErrorSeen = true;

    log(
      "fatal",
      "Uncaught exception.",
      {
        errorName: error.name || "Error",
        errorCode: error.code || null,
        errorMessage: error.message
      }
    );

    void shutdown(
      "uncaughtException",
      { fatal: true }
    );
  });
}

// ============================================================
// DIRECT EXECUTION DETECTION
// ============================================================

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(
    path.resolve(process.argv[1])
  ).href === import.meta.url;

// ============================================================
// APPLICATION ENTRY POINT
// ============================================================

if (isDirectExecution) {
  registerProcessHandlers();

  startServer().catch(async () => {
    fatalErrorSeen = true;
    shuttingDown = true;

    try {
      await closeHttpServer();
    } catch {
      // Preserve the original startup failure.
    }

    try {
      await closeDatabase();
    } catch {
      // Preserve the original startup failure.
    }

    process.exitCode = 1;
  });
}

// ============================================================
// PUBLIC EXPORTS
// ============================================================

export {
  app,
  server,
  CONFIG,
  pool
};

export default server;
