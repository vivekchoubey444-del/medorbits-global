/**
 * MedOrbits -- PostgreSQL Database Manager
 * File: /config/database.js
 * Version: 3.1.0
 *
 * Requirements:
 * - Node.js >= 22
 * - PostgreSQL
 * - pg
 * - /config/environment.js
 *
 * Features:
 * - Lazy PostgreSQL connection pooling
 * - Configurable SSL
 * - Concurrent-safe initialization
 * - Parameterized query interface
 * - Transaction management
 * - Safe rollback and client release
 * - Health checks and pool statistics
 * - Graceful shutdown
 */

import pg from "pg";
import environment from "./environment.js";

const { Pool } = pg;

export class DatabaseError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = "DatabaseError";
    this.code = options.code || "DATABASE_ERROR";
  }
}

const isProduction = environment.IS_PRODUCTION === true;

const DATABASE_URL = environment.DATABASE_URL;

const DEFAULT_POOL = Object.freeze({
  min: 0,
  max: isProduction ? 10 : 5,
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 30_000,
  query_timeout: 30_000,
  statement_timeout: 30_000,
  application_name: "medorbits",
});

let pool;
let initializationPromise;
let shutdownPromise;

let poolClosing = false;
let poolErrorCount = 0;
let lastConnectedAt = null;
let lastErrorAt = null;

/**
 * Resolve database SSL configuration.
 *
 * Configure these values in environment.js:
 * DATABASE_SSL=true|false
 * DATABASE_SSL_REJECT_UNAUTHORIZED=true|false
 */
function getSSLConfiguration() {
  const enabled =
    environment.DATABASE_SSL ??
    isProduction;

  if (!enabled) {
    return false;
  }

  const rejectUnauthorized =
    environment.DATABASE_SSL_REJECT_UNAUTHORIZED !== false;

  return {
    rejectUnauthorized,
  };
}

/**
 * Build PostgreSQL pool configuration.
 */
function buildPoolConfiguration() {
  if (
    typeof DATABASE_URL !== "string" ||
    !DATABASE_URL.trim()
  ) {
    throw new DatabaseError(
      "DATABASE_URL is not configured.",
      { code: "DATABASE_CONFIGURATION_ERROR" },
    );
  }

  const ssl = getSSLConfiguration();

  return {
    connectionString: DATABASE_URL,

    min: DEFAULT_POOL.min,
    max: DEFAULT_POOL.max,

    connectionTimeoutMillis:
      DEFAULT_POOL.connectionTimeoutMillis,

    idleTimeoutMillis:
      DEFAULT_POOL.idleTimeoutMillis,

    query_timeout:
      DEFAULT_POOL.query_timeout,

    statement_timeout:
      DEFAULT_POOL.statement_timeout,

    application_name:
      DEFAULT_POOL.application_name,

    ssl,
  };
}

/**
 * Create PostgreSQL connection pool.
 */
function createPool() {
  try {
    const databasePool = new Pool(
      buildPoolConfiguration(),
    );

    databasePool.on("error", (error) => {
      poolErrorCount += 1;
      lastErrorAt = new Date().toISOString();

      console.error(
        "[MedOrbits Database] Unexpected idle client error:",
        error.message,
      );
    });

    databasePool.on("connect", () => {
      lastConnectedAt = new Date().toISOString();

      if (!isProduction) {
        console.info(
          "[MedOrbits Database] PostgreSQL connection established.",
        );
      }
    });

    databasePool.on("remove", () => {
      if (!isProduction) {
        console.debug(
          "[MedOrbits Database] PostgreSQL client removed.",
        );
      }
    });

    return databasePool;
  } catch (error) {
    throw new DatabaseError(
      "Failed to initialize PostgreSQL connection pool.",
      {
        cause: error,
        code: "DATABASE_POOL_INITIALIZATION_FAILED",
      },
    );
  }
}

/**
 * Get or create the PostgreSQL pool.
 */
export function getPool() {
  if (poolClosing) {
    throw new DatabaseError(
      "Database pool is shutting down.",
      { code: "DATABASE_POOL_CLOSING" },
    );
  }

  if (!pool) {
    pool = createPool();
  }

  return pool;
}

/**
 * Execute a parameterized SQL query.
 *
 * @param {string} text
 * @param {unknown[]} values
 */
export async function query(text, values = []) {
  if (
    typeof text !== "string" ||
    !text.trim()
  ) {
    throw new TypeError(
      "A non-empty SQL query is required.",
    );
  }

  if (!Array.isArray(values)) {
    throw new TypeError(
      "Query parameters must be an array.",
    );
  }

  try {
    return await getPool().query(text, values);
  } catch (error) {
    lastErrorAt = new Date().toISOString();

    throw new DatabaseError(
      "Database query failed.",
      {
        cause: error,
        code: error?.code || "DATABASE_QUERY_FAILED",
      },
    );
  }
}

/**
 * Execute a transaction safely.
 *
 * Always use the supplied client for every query
 * inside the transaction.
 *
 * @param {(client: import("pg").PoolClient) => Promise<unknown>} callback
 */
export async function transaction(callback) {
  if (typeof callback !== "function") {
    throw new TypeError(
      "Transaction callback must be a function.",
    );
  }

  const client = await getPool().connect();

  let transactionStarted = false;
  let destroyClient = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    const result = await callback(client);

    await client.query("COMMIT");
    transactionStarted = false;

    return result;
  } catch (error) {
    lastErrorAt = new Date().toISOString();

    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        destroyClient = true;

        throw new DatabaseError(
          "Transaction and rollback both failed.",
          {
            cause: new AggregateError(
              [error, rollbackError],
              "Transaction and rollback errors.",
            ),
            code: "DATABASE_TRANSACTION_ROLLBACK_FAILED",
          },
        );
      }
    }

    throw new DatabaseError(
      "Database transaction failed.",
      {
        cause: error,
        code: error?.code || "DATABASE_TRANSACTION_FAILED",
      },
    );
  } finally {
    client.release(
      destroyClient
        ? new Error("Unusable transaction connection.")
        : undefined,
    );
  }
}

/**
 * Check PostgreSQL connectivity.
 */
export async function checkDatabaseHealth() {
  const startedAt = Date.now();

  try {
    const result = await query(
      "SELECT 1 AS database_connected",
    );

    const healthy =
      Number(result.rows[0]?.database_connected) === 1;

    return Object.freeze({
      status: healthy ? "healthy" : "unhealthy",
      latencyMs: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
    });
  } catch {
    return Object.freeze({
      status: "unhealthy",
      latencyMs: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
    });
  }
}

/**
 * Return non-sensitive connection pool statistics.
 */
export function getDatabaseStats() {
  if (!pool) {
    return Object.freeze({
      initialized: false,
      closing: poolClosing,
      totalCount: 0,
      idleCount: 0,
      waitingCount: 0,
      errorCount: poolErrorCount,
      lastConnectedAt,
      lastErrorAt,
    });
  }

  return Object.freeze({
    initialized: true,
    closing: poolClosing,
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount,
    errorCount: poolErrorCount,
    lastConnectedAt,
    lastErrorAt,
  });
}

/**
 * Initialize and verify database connectivity.
 *
 * Concurrent callers share the same initialization.
 */
export async function initializeDatabase() {
  if (poolClosing) {
    throw new DatabaseError(
      "Cannot initialize a database pool during shutdown.",
      { code: "DATABASE_POOL_CLOSING" },
    );
  }

  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    try {
      const result = await query(
        `SELECT
          current_database() AS database_name,
          current_timestamp AS server_time`,
      );

      lastConnectedAt = new Date().toISOString();

      return Object.freeze({
        connected: true,
        database: result.rows[0].database_name,
        serverTime: result.rows[0].server_time,
      });
    } catch (error) {
      initializationPromise = undefined;

      throw new DatabaseError(
        "PostgreSQL initialization failed.",
        {
          cause: error,
          code: "DATABASE_INITIALIZATION_FAILED",
        },
      );
    }
  })();

  return initializationPromise;
}

/**
 * Gracefully close all pooled connections.
 *
 * Multiple callers share the same shutdown operation.
 */
export async function closeDatabase() {
  if (shutdownPromise) {
    return shutdownPromise;
  }

  if (!pool) {
    poolClosing = true;
    return;
  }

  poolClosing = true;

  const activePool = pool;

  shutdownPromise = (async () => {
    try {
      await activePool.end();

      pool = undefined;
      initializationPromise = undefined;

      return true;
    } catch (error) {
      throw new DatabaseError(
        "Failed to close PostgreSQL connection pool.",
        {
          cause: error,
          code: "DATABASE_SHUTDOWN_FAILED",
        },
      );
    }
  })();

  return shutdownPromise;
}

/**
 * Default database interface.
 */
const database = Object.freeze({
  getPool,
  query,
  transaction,
  checkDatabaseHealth,
  getDatabaseStats,
  initializeDatabase,
  closeDatabase,
});

export default database;
