/**
 * =============================================================================
 * MedOrbits Global -- API Database Adapter
 * =============================================================================
 *
 * File:        /app/api/__lib/db.js
 * Package:     @medorbits/api
 * Version:     3.1.0
 * Classification: Internal Infrastructure
 *
 * PURPOSE
 * -----------------------------------------------------------------------------
 * Provides a centralized API-facing PostgreSQL database adapter.
 *
 * RESPONSIBILITIES
 * -----------------------------------------------------------------------------
 * - Reuse the central PostgreSQL connection pool.
 * - Execute parameterized SQL queries.
 * - Provide transaction execution utilities.
 * - Normalize API database errors.
 * - Expose safe database health information.
 * - Provide connection pool statistics.
 * - Support graceful database initialization and shutdown.
 * - Maintain compatibility with existing API modules.
 *
 * REQUIREMENTS
 * -----------------------------------------------------------------------------
 * - Node.js >= 22
 * - PostgreSQL
 * - pg
 * - /config/database.js
 *
 * SECURITY
 * -----------------------------------------------------------------------------
 * - Never expose database credentials.
 * - Never expose raw SQL errors to API consumers.
 * - Require parameterized query execution.
 * - Preserve original errors through Error.cause.
 * - Validate adapter inputs.
 *
 * =============================================================================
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

// =============================================================================
// CONSTANTS
// =============================================================================

const ERROR_CODES = Object.freeze({
  QUERY: "API_DATABASE_QUERY_FAILED",
  TRANSACTION: "API_DATABASE_TRANSACTION_FAILED",
  CONNECTION: "API_DATABASE_CONNECTION_FAILED",
  SHUTDOWN: "API_DATABASE_SHUTDOWN_FAILED",
  HEALTH: "API_DATABASE_HEALTH_FAILED",
  VALIDATION: "API_DATABASE_VALIDATION_FAILED",
});

const DEFAULT_ERROR_STATUS = 503;

const SERVICE_NAME = "medorbits-api-database";

// =============================================================================
// ERROR CLASS
// =============================================================================

/**
 * API-facing database error.
 *
 * Preserves the underlying error through Error.cause without exposing
 * internal database details in the public message.
 */
export class ApiDatabaseError extends Error {
  /**
   * @param {string} message
   * @param {{
   *   code?: string,
   *   statusCode?: number,
   *   cause?: unknown
   * }} options
   */
  constructor(message, options = {}) {
    super(message, {
      cause: options.cause,
    });

    this.name = "ApiDatabaseError";

    this.code =
      options.code ?? "API_DATABASE_ERROR";

    this.statusCode =
      options.statusCode ?? DEFAULT_ERROR_STATUS;

    Error.captureStackTrace?.(
      this,
      ApiDatabaseError,
    );
  }

  /**
   * Convert the error into a safe API response.
   *
   * @returns {{
   *   error: string,
   *   code: string
   * }}
   */
  toJSON() {
    return {
      error: "Database service temporarily unavailable.",
      code: this.code,
    };
  }
}

// =============================================================================
// INTERNAL VALIDATION
// =============================================================================

/**
 * Validate SQL statement input.
 *
 * This validates the adapter contract. It is not a SQL parser or
 * a substitute for parameterized queries and database permissions.
 *
 * @param {string} sql
 * @param {unknown[]} params
 */
function validateQueryInput(sql, params) {
  if (
    typeof sql !== "string" ||
    sql.trim().length === 0
  ) {
    throw new TypeError(
      "A non-empty SQL statement is required.",
    );
  }

  if (!Array.isArray(params)) {
    throw new TypeError(
      "SQL query parameters must be an array.",
    );
  }
}

/**
 * Normalize unknown errors into API database errors.
 *
 * @param {unknown} error
 * @param {string} message
 * @param {string} code
 * @returns {ApiDatabaseError}
 */
function normalizeError(error, message, code) {
  if (
    error instanceof ApiDatabaseError
  ) {
    return error;
  }

  return new ApiDatabaseError(message, {
    code,
    statusCode: DEFAULT_ERROR_STATUS,
    cause: error,
  });
}

// =============================================================================
// QUERY OPERATIONS
// =============================================================================

/**
 * Execute a parameterized SQL query.
 *
 * @param {string} sql
 * @param {unknown[]} [params=[]]
 * @returns {Promise<import("pg").QueryResult>}
 */
export async function query(sql, params = []) {
  validateQueryInput(sql, params);

  try {
    return await executeQuery(sql, params);
  } catch (error) {
    throw normalizeError(
      error,
      "API database query failed.",
      ERROR_CODES.QUERY,
    );
  }
}

/**
 * Execute a query and return all rows.
 *
 * @param {string} sql
 * @param {unknown[]} [params=[]]
 * @returns {Promise<unknown[]>}
 */
export async function queryRows(sql, params = []) {
  const result = await query(sql, params);

  return result.rows;
}

/**
 * Execute a query and return its first row.
 *
 * Returns null when no matching record exists.
 *
 * @param {string} sql
 * @param {unknown[]} [params=[]]
 * @returns {Promise<unknown|null>}
 */
export async function queryOne(sql, params = []) {
  const result = await query(sql, params);

  return result.rows[0] ?? null;
}

/**
 * Execute a query and return the first column of the first row.
 *
 * Returns null when no matching record exists.
 *
 * @param {string} sql
 * @param {unknown[]} [params=[]]
 * @returns {Promise<unknown|null>}
 */
export async function queryValue(sql, params = []) {
  const row = await queryOne(sql, params);

  if (!row) {
    return null;
  }

  const firstKey = Object.keys(row)[0];

  return firstKey === undefined
    ? null
    : row[firstKey];
}

// =============================================================================
// TRANSACTION OPERATIONS
// =============================================================================

/**
 * Execute a database transaction.
 *
 * The central database adapter remains responsible for:
 * - Acquiring the connection.
 * - BEGIN.
 * - COMMIT.
 * - ROLLBACK.
 * - Releasing the connection.
 *
 * @template T
 * @param {(client: import("pg").PoolClient) => Promise<T>} callback
 * @returns {Promise<T>}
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
    throw normalizeError(
      error,
      "API database transaction failed.",
      ERROR_CODES.TRANSACTION,
    );
  }
}

// =============================================================================
// DATABASE HEALTH
// =============================================================================

/**
 * Check database connectivity.
 *
 * @returns {Promise<{
 *   status: string,
 *   latencyMs: number
 * }>}
 */
export async function health() {
  try {
    return await checkDatabaseHealth();
  } catch (error) {
    throw normalizeError(
      error,
      "API database health check failed.",
      ERROR_CODES.HEALTH,
    );
  }
}

/**
 * Get non-sensitive connection pool statistics.
 *
 * @returns {unknown}
 */
export function stats() {
  try {
    return getDatabaseStats();
  } catch (error) {
    throw normalizeError(
      error,
      "Unable to retrieve database statistics.",
      ERROR_CODES.HEALTH,
    );
  }
}

/**
 * Get a safe API-facing database status.
 *
 * @returns {Promise<{
 *   service: string,
 *   status: string,
 *   latencyMs: number,
 *   pool: unknown
 * }>}
 */
export async function getStatus() {
  const result = await health();

  return Object.freeze({
    service: SERVICE_NAME,
    status: result.status,
    latencyMs: result.latencyMs,
    pool: stats(),
  });
}

// =============================================================================
// CONNECTION LIFECYCLE
// =============================================================================

/**
 * Initialize and verify the shared database connection.
 *
 * @returns {Promise<unknown>}
 */
export async function connect() {
  try {
    return await initializeDatabase();
  } catch (error) {
    throw normalizeError(
      error,
      "API database connection failed.",
      ERROR_CODES.CONNECTION,
    );
  }
}

/**
 * Gracefully close the shared database connection pool.
 *
 * @returns {Promise<void>}
 */
export async function disconnect() {
  try {
    await closeDatabase();
  } catch (error) {
    throw normalizeError(
      error,
      "API database shutdown failed.",
      ERROR_CODES.SHUTDOWN,
    );
  }
}

// =============================================================================
// ERROR UTILITIES
// =============================================================================

/**
 * Determine whether an error originated from this adapter.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export function isApiDatabaseError(error) {
  return error instanceof ApiDatabaseError;
}

/**
 * Extract a safe error representation.
 *
 * @param {unknown} error
 * @returns {{
 *   code: string,
 *   message: string,
 *   statusCode: number
 * }}
 */
export function getSafeDatabaseError(error) {
  if (error instanceof ApiDatabaseError) {
    return {
      code: error.code,
      message: error.message,
      statusCode: error.statusCode,
    };
  }

  return {
    code: "API_DATABASE_ERROR",
    message: "Database service temporarily unavailable.",
    statusCode: DEFAULT_ERROR_STATUS,
  };
}

// =============================================================================
// CENTRAL DATABASE RE-EXPORTS
// =============================================================================

/**
 * Preserve access to the central database adapter.
 *
 * Existing modules can continue importing these exports.
 */
export {
  database,
  DatabaseError,
};

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

/**
 * Unified API database interface.
 *
 * Named exports remain available for existing modules.
 */
const apiDatabase = Object.freeze({
  query,
  queryRows,
  queryOne,
  queryValue,

  withTransaction,

  health,
  stats,
  getStatus,

  connect,
  disconnect,

  isApiDatabaseError,
  getSafeDatabaseError,
});

export default apiDatabase;

// =============================================================================
// END OF FILE
// =============================================================================
