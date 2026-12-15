/**
 * MedOrbits Global | PostgreSQL Database Adapter
 * File: apps/api/_lib/db.js
 * Version: 3.0.0
 * Policy: MO-DB-001
 * Runtime: Node.js >=22.13.0 | ESM
 */

import pg from "pg";

const { Pool } = pg;

const CONFIG = Object.freeze({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.DB_POOL_MAX || 5),
  idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT || 30_000),
  connectionTimeoutMillis: Number(process.env.DB_CONNECTION_TIMEOUT || 10_000),
  statementTimeoutMillis: Number(process.env.DB_STATEMENT_TIMEOUT || 30_000),
  ssl: process.env.DB_SSL === "false"
    ? false
    : process.env.DB_SSL === "true"
      ? { rejectUnauthorized: true }
      : undefined,
});

let pool;
let shuttingDown = false;

/**
 * Validate database configuration.
 */
function validateConfig() {
  if (!CONFIG.connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (
    !Number.isInteger(CONFIG.max) ||
    CONFIG.max < 1 ||
    CONFIG.max > 50
  ) {
    throw new Error("DB_POOL_MAX must be between 1 and 50.");
  }

  for (const value of [
    CONFIG.idleTimeoutMillis,
    CONFIG.connectionTimeoutMillis,
    CONFIG.statementTimeoutMillis,
  ]) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error("Invalid database timeout configuration.");
    }
  }
}

/**
 * Create or return the shared connection pool.
 */
export function getPool() {
  if (shuttingDown) {
    throw new Error("Database pool is shutting down.");
  }

  if (pool) return pool;

  validateConfig();

  pool = new Pool({
    connectionString: CONFIG.connectionString,
    max: CONFIG.max,
    idleTimeoutMillis: CONFIG.idleTimeoutMillis,
    connectionTimeoutMillis: CONFIG.connectionTimeoutMillis,
    statement_timeout: CONFIG.statementTimeoutMillis,
    ssl: CONFIG.ssl,
    application_name: "medorbits-api",
    allowExitOnIdle: process.env.NODE_ENV !== "production",
  });

  pool.on("error", () => {
    // Never log connection strings or database credentials.
    console.error("[MedOrbits DB] Unexpected idle client error.");
  });

  return pool;
}

/**
 * Execute a parameterized SQL query.
 *
 * Example:
 * await query("SELECT id FROM users WHERE email = $1", [email]);
 */
export async function query(text, values = []) {
  if (typeof text !== "string" || !text.trim()) {
    throw new TypeError("A valid SQL query is required.");
  }

  if (!Array.isArray(values)) {
    throw new TypeError("Query values must be an array.");
  }

  try {
    return await getPool().query(text, values);
  } catch (error) {
    console.error("[MedOrbits DB] Query execution failed.", {
      code: error.code,
    });
    throw error;
  }
}

/**
 * Execute a transaction with automatic commit and rollback.
 *
 * Example:
 * await transaction(async (client) => {
 *   await client.query("INSERT INTO ...", values);
 * });
 */
export async function transaction(callback) {
  if (typeof callback !== "function") {
    throw new TypeError("Transaction callback is required.");
  }

  const client = await getPool().connect();

  try {
    await client.query("BEGIN");

    const result = await callback(client);

    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      console.error("[MedOrbits DB] Transaction rollback failed.");
    }

    throw error;
  } finally {
    client.release();
  }
}

/**
 * Check database connectivity.
 */
export async function healthCheck() {
  try {
    const result = await query(
      "SELECT 1 AS database_connected",
    );

    return {
      status: "healthy",
      connected: result.rows[0]?.database_connected === 1,
    };
  } catch {
    return {
      status: "unhealthy",
      connected: false,
    };
  }
}

/**
 * Return safe pool statistics.
 */
export function getPoolStats() {
  if (!pool) {
    return {
      initialized: false,
      total: 0,
      idle: 0,
      waiting: 0,
    };
  }

  return {
    initialized: true,
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount,
  };
}

/**
 * Gracefully close the connection pool.
 */
export async function closePool() {
  if (!pool) return;

  shuttingDown = true;
  const activePool = pool;
  pool = undefined;

  try {
    await activePool.end();
  } finally {
    shuttingDown = false;
  }
}

/**
 * Default database interface.
 */
const db = Object.freeze({
  query,
  transaction,
  healthCheck,
  getPool,
  getPoolStats,
  closePool,
});

export default db;
