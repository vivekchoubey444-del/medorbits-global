/**
 * =============================================================================
 * MEDORBITS GLOBAL | POSTGRESQL CONNECTION POOL
 * File: src/database/postgres.pool.js
 * Version: 1.0.0
 *
 * Purpose:
 *   - Centralized PostgreSQL pool access.
 *   - Reuse the application's existing database pool.
 *   - Provide safe query, client and transaction helpers.
 *   - Expose pool statistics and lifecycle controls.
 *
 * Architecture:
 *   postgres.pool.js
 *       └── connection.utils.js
 *               └── pg.Pool
 *
 * Security:
 *   - No credentials are exposed.
 *   - No independent connection pool is created.
 *   - Database access remains backend-only.
 * =============================================================================
 */

import {
  getDatabasePool,
  getDatabaseClient,
  executeQuery,
  executeQueryRows,
  executeQueryOne,
  executeTransaction,
  checkDatabaseConnection,
  getDatabasePoolStats,
  closeDatabaseConnection,
} from './connection.utils.js';

export const POSTGRES_POOL_IDENTITY = Object.freeze({
  name: 'MedOrbits PostgreSQL Pool',
  version: '1.0.0',
  module: 'postgres.pool',
  provider: 'pg',
});

export const POSTGRES_POOL_CONFIG = Object.freeze({
  provider: 'pg',
  centralized: true,
  createIndependentPool: false,
  useExistingPool: true,
  supportsTransactions: true,
  supportsHealthChecks: true,
  supportsStatistics: true,
});

export const POSTGRES_POOL_STATUS = Object.freeze({
  INITIALIZED: 'initialized',
  NOT_INITIALIZED: 'not_initialized',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
  DEGRADED: 'degraded',
});

export class PostgresPoolError extends Error {
  constructor(message, options = {}) {
    super(message, {
      cause: options.cause,
    });

    this.name = 'PostgresPoolError';
    this.code = options.code ?? 'POSTGRES_POOL_ERROR';
    this.operation = options.operation ?? null;
    this.statusCode = options.statusCode ?? 500;
  }
}

/**
 * Return the centralized PostgreSQL pool.
 */
export function getPostgresPool() {
  try {
    return getDatabasePool();
  } catch (error) {
    throw new PostgresPoolError(
      'Unable to access the PostgreSQL connection pool.',
      {
        cause: error,
        operation: 'get_pool',
      },
    );
  }
}

/**
 * Acquire a PostgreSQL client from the shared pool.
 */
export async function acquirePostgresConnection() {
  try {
    return await getDatabaseClient();
  } catch (error) {
    throw new PostgresPoolError(
      'Unable to acquire a PostgreSQL connection.',
      {
        cause: error,
        operation: 'acquire_connection',
      },
    );
  }
}

/**
 * Release an acquired PostgreSQL client.
 *
 * destroy=true removes an unhealthy client from the pool.
 */
export function releasePostgresConnection(client, destroy = false) {
  if (!client || typeof client.release !== 'function') {
    throw new PostgresPoolError(
      'A valid PostgreSQL client is required.',
      {
        code: 'INVALID_POSTGRES_CLIENT',
        operation: 'release_connection',
      },
    );
  }

  try {
    client.release(destroy);
    return true;
  } catch (error) {
    throw new PostgresPoolError(
      'Unable to release the PostgreSQL connection.',
      {
        cause: error,
        operation: 'release_connection',
      },
    );
  }
}

/**
 * Execute a parameterized SQL query.
 */
export async function queryPostgres(
  sql,
  parameters = [],
  options = {},
) {
  try {
    return await executeQuery(sql, parameters, options);
  } catch (error) {
    throw new PostgresPoolError(
      'PostgreSQL query execution failed.',
      {
        cause: error,
        operation: 'query',
      },
    );
  }
}

/**
 * Return query rows.
 */
export async function queryPostgresRows(
  sql,
  parameters = [],
  options = {},
) {
  try {
    return await executeQueryRows(sql, parameters, options);
  } catch (error) {
    throw new PostgresPoolError(
      'Unable to retrieve PostgreSQL query rows.',
      {
        cause: error,
        operation: 'query_rows',
      },
    );
  }
}

/**
 * Return the first query row or null.
 */
export async function queryPostgresOne(
  sql,
  parameters = [],
  options = {},
) {
  try {
    return await executeQueryOne(sql, parameters, options);
  } catch (error) {
    throw new PostgresPoolError(
      'Unable to retrieve the PostgreSQL query result.',
      {
        cause: error,
        operation: 'query_one',
      },
    );
  }
}

/**
 * Execute a transaction using the centralized database utility.
 */
export async function executePostgresTransaction(
  callback,
  options = {},
) {
  if (typeof callback !== 'function') {
    throw new PostgresPoolError(
      'Transaction callback must be a function.',
      {
        code: 'INVALID_TRANSACTION_CALLBACK',
        operation: 'transaction',
      },
    );
  }

  try {
    return await executeTransaction(callback, options);
  } catch (error) {
    throw new PostgresPoolError(
      'PostgreSQL transaction failed.',
      {
        cause: error,
        operation: 'transaction',
      },
    );
  }
}

/**
 * Check database connectivity.
 */
export async function checkPostgresPoolConnection() {
  try {
    return await checkDatabaseConnection();
  } catch (error) {
    throw new PostgresPoolError(
      'PostgreSQL connectivity check failed.',
      {
        cause: error,
        operation: 'health_check',
      },
    );
  }
}

/**
 * Get shared pool statistics.
 */
export function getPostgresPoolStatistics() {
  try {
    const stats = getDatabasePoolStats();

    return Object.freeze({
      initialized: Boolean(stats?.initialized),
      total: Number(stats?.total ?? 0),
      idle: Number(stats?.idle ?? 0),
      waiting: Number(stats?.waiting ?? 0),
      max: Number.isFinite(stats?.max) ? stats.max : null,
      utilization:
        Number.isFinite(stats?.max) && stats.max > 0
          ? Number(
              (
                (Number(stats?.total ?? 0) / stats.max) *
                100
              ).toFixed(2),
            )
          : null,
      capturedAt: new Date().toISOString(),
    });
  } catch (error) {
    throw new PostgresPoolError(
      'Unable to retrieve PostgreSQL pool statistics.',
      {
        cause: error,
        operation: 'pool_statistics',
      },
    );
  }
}

/**
 * Close the centralized PostgreSQL pool.
 *
 * Call during application shutdown only, after the HTTP
 * server has stopped accepting new requests.
 */
export async function closePostgresPool() {
  try {
    await closeDatabaseConnection();
    return true;
  } catch (error) {
    throw new PostgresPoolError(
      'Unable to close the PostgreSQL connection pool.',
      {
        cause: error,
        operation: 'close_pool',
      },
    );
  }
}

/**
 * Validate the PostgreSQL pool integration.
 */
export function validatePostgresPool() {
  const requiredFunctions = [
    getDatabasePool,
    getDatabaseClient,
    executeQuery,
    executeQueryRows,
    executeQueryOne,
    executeTransaction,
    checkDatabaseConnection,
    getDatabasePoolStats,
    closeDatabaseConnection,
  ];

  const valid = requiredFunctions.every(
    (item) => typeof item === 'function',
  );

  return Object.freeze({
    valid,
    module: POSTGRES_POOL_IDENTITY.module,
    provider: POSTGRES_POOL_CONFIG.provider,
    centralized: POSTGRES_POOL_CONFIG.centralized,
    independentPoolCreated: false,
    checkedAt: new Date().toISOString(),
  });
}

export const postgresPool = Object.freeze({
  identity: POSTGRES_POOL_IDENTITY,
  config: POSTGRES_POOL_CONFIG,
  getPool: getPostgresPool,
  acquire: acquirePostgresConnection,
  release: releasePostgresConnection,
  query: queryPostgres,
  queryRows: queryPostgresRows,
  queryOne: queryPostgresOne,
  transaction: executePostgresTransaction,
  checkConnection: checkPostgresPoolConnection,
  getStatistics: getPostgresPoolStatistics,
  close: closePostgresPool,
  validate: validatePostgresPool,
});

export default postgresPool;
