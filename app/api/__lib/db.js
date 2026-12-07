
/**
 * MedOrbits -- API Database Adapter
 * File: /app/api/__lib/db.js
 * Version: 3.0.1
 *
 * Purpose:
 * - Provide a shared PostgreSQL adapter for API routes.
 * - Reuse the central database connection pool.
 * - Support parameterized queries and transactions.
 * - Expose health and shutdown utilities.
 *
 * Requirements:
 * - Node.js >= 22
 * - PostgreSQL
 * - pg
 * - /config/database.js
 */

import database, {
  DatabaseError,
  query as executeQuery,
  transaction as executeTransaction,
  checkDatabaseHealth,
  getDatabaseStats,
  initializeDatabase,
  closeDatabase,
} from "../../../config/database.js";

export class ApiDatabaseError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = "ApiDatabaseError";
    this.code = "API_DATABASE_ERROR";
    this.statusCode = 503;
  }
}

/**
 * Execute a parameterized SQL query.
 *
 * @param {string} sql
 * @param {unknown[]} params
 * @returns {Promise<import("pg").QueryResult>}
 */
export async function query(sql, params = []) {
  try {
    return await executeQuery(sql, params);
  } catch (error) {
    throw new ApiDatabaseError(
      "API database query failed.",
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
export async function withTransaction(callback) {
  if (typeof callback !== "function") {
    throw new TypeError(
      "A transaction callback function is required.",
    );
  }

  try {
    return await executeTransaction(callback);
  } catch (error) {
    throw new ApiDatabaseError(
      "API database transaction failed.",
      { cause: error },
    );
  }
}

/**
 * Execute a query and return its rows.
 *
 * @param {string} sql
 * @param {unknown[]} params
 * @returns {Promise<unknown[]>}
 */
export async function queryRows(sql, params = []) {
  const result = await query(sql, params);
  return result.rows;
}

/**
 * Execute a query and return the first row.
 *
 * @param {string} sql
 * @param {unknown[]} params
 * @returns {Promise<unknown|null>}
 */
export async function queryOne(sql, params = []) {
  const result = await query(sql, params);
  return result.rows[0] ?? null;
}

/**
 * Check database connectivity.
 *
 * @returns {Promise<{
 *   status: string,
 *   latencyMs: number
 * }>}
 */
export async function health() {
  return checkDatabaseHealth();
}

/**
 * Get non-sensitive connection pool statistics.
 */
export function stats() {
  return getDatabaseStats();
}

/**
 * Initialize and verify the database connection.
 */
export async function connect() {
  try {
    return await initializeDatabase();
  } catch (error) {
    throw new ApiDatabaseError(
      "API database connection failed.",
      { cause: error },
    );
  }
}

/**
 * Close the shared database connection pool.
 */
export async function disconnect() {
  try {
    await closeDatabase();
  } catch (error) {
    throw new ApiDatabaseError(
      "API database shutdown failed.",
      { cause: error },
    );
  }
}

/**
 * Return a safe API-facing database status.
 * Does not expose connection strings or credentials.
 */
export async function getStatus() {
  const result = await health();

  return Object.freeze({
    service: "database",
    status: result.status,
    latencyMs: result.latencyMs,
    pool: stats(),
  });
}

/**
 * Re-export the central database adapter for
 * existing modules that need direct pool access.
 */
export {
  database,
  DatabaseError,
};

export default Object.freeze({
  query,
  queryRows,
  queryOne,
  withTransaction,
  health,
  stats,
  connect,
  disconnect,
  getStatus,
});
