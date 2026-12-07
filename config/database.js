
/**
 * MedOrbits -- PostgreSQL Database Manager
 * File: /config/database.js
 * Version: 3.0.1
 *
 * Requirements:
 * - Node.js >= 22
 * - PostgreSQL
 * - pg package
 * - /config/environment.js
 *
 * Features:
 * - PostgreSQL connection pooling
 * - Configurable SSL
 * - Connection health checks
 * - Transaction management
 * - Graceful pool shutdown
 * - Parameterized query interface
 * - Safe error handling
 */

import pg from "pg";

import environment from "./environment.js";

const { Pool } = pg;

export class DatabaseError extends Error {
  constructor(message, options = {}) {
    super(message, options);
    this.name = "DatabaseError";
    this.code = "DATABASE_ERROR";
  }
}

const DATABASE_URL = environment.DATABASE_URL;

const isProduction = environment.IS_PRODUCTION;

const DEFAULT_POOL = Object.freeze({
  min: 0,
  max: isProduction ? 10 : 5,
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 30_000,
  query_timeout: 30_000,
  statement_timeout: 30_000,
  application_name: "medorbits",
});

function buildPoolConfiguration() {
  if (!DATABASE_URL) {
    throw new DatabaseError(
      "DATABASE_URL is not configured.",
    );
  }

  const sslEnabled = isProduction;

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

    ...(sslEnabled
      ? {
          ssl: {
            rejectUnauthorized: true,
          },
        }
      : {}),
  };
}

let pool;

let poolClosing = false;

let poolErrorCount = 0;

function createPool() {
  try {
    const databasePool = new Pool(
      buildPoolConfiguration(),
    );

    databasePool.on("error", (error) => {
      poolErrorCount += 1;

      console.error(
        "[MedOrbits Database] Unexpected idle client error:",
        error.message,
      );
    });

    databasePool.on("connect", () => {
      if (!isProduction) {
        console.info(
          "[MedOrbits Database] New PostgreSQL connection established.",
        );
      }
    });

    databasePool.on("remove", () => {
      if (!isProduction) {
        console.debug(
          "[MedOrbits Database] PostgreSQL client removed from pool.",
        );
      }
    });

    return databasePool;
  } catch (error) {
    throw new DatabaseError(
      "Failed to initialize PostgreSQL connection pool.",
      { cause: error },
    );
  }
}

export function getPool() {
  if (poolClosing) {
    throw new DatabaseError(
      "Database pool is shutting down.",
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
 * @param {string} text SQL statement.
 * @param {unknown[]} values Query parameters.
 * @returns {Promise<import("pg").QueryResult>}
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
    throw new DatabaseError(
      "Database query failed.",
      { cause: error },
    );
  }
}

/**
 * Execute a transaction.
 *
 * @param {(client: import("pg").PoolClient) => Promise<unknown>} callback
 * @returns {Promise<unknown>}
 */
export async function transaction(callback) {
  if (typeof callback !== "function") {
    throw new TypeError(
      "Transaction callback must be a function.",
    );
  }

  const client = await getPool().connect();

  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    const result = await callback(client);

    await client.query("COMMIT");
    transactionStarted = false;

    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        throw new DatabaseError(
          "Transaction failed and rollback also failed.",
          {
            cause: new AggregateError(
              [error, rollbackError],
              "Transaction and rollback errors.",
            ),
          },
        );
      }
    }

    throw new DatabaseError(
      "Database transaction failed.",
      { cause: error },
    );
  } finally {
    client.release();
  }
}

/**
 * Check whether PostgreSQL is accepting queries.
 */
export async function checkDatabaseHealth() {
  const startedAt = Date.now();

  try {
    const result = await query(
      "SELECT 1 AS database_connected",
    );

    return {
      status: result.rows[0]?.database_connected === 1
        ? "healthy"
        : "unhealthy",
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return {
      status: "unhealthy",
      latencyMs: Date.now() - startedAt,
    };
  }
}

/**
 * Get non-sensitive pool statistics.
 */
export function getDatabaseStats() {
  if (!pool) {
    return Object.freeze({
      initialized: false,
      totalCount: 0,
      idleCount: 0,
      waitingCount: 0,
      errorCount: poolErrorCount,
    });
  }

  return Object.freeze({
    initialized: true,
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount,
    errorCount: poolErrorCount,
  });
}

/**
 * Close all pooled PostgreSQL connections.
 */
export async function closeDatabase() {
  if (!pool || poolClosing) {
    return;
  }

  poolClosing = true;

  const activePool = pool;
  pool = undefined;

  try {
    await activePool.end();
  } catch (error) {
    throw new DatabaseError(
      "Failed to close PostgreSQL connection pool.",
      { cause: error },
    );
  }
}

/**
 * Initialize and verify database connectivity.
 */
export async function initializeDatabase() {
  try {
    const result = await query(
      "SELECT current_database() AS database_name, current_timestamp AS server_time",
    );

    return Object.freeze({
      connected: true,
      database: result.rows[0].database_name,
      serverTime: result.rows[0].server_time,
    });
  } catch (error) {
    throw new DatabaseError(
      "PostgreSQL initialization failed.",
      { cause: error },
    );
  }
}

export default Object.freeze({
  getPool,
  query,
  transaction,
  checkDatabaseHealth,
  getDatabaseStats,
  initializeDatabase,
  closeDatabase,
});
