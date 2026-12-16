/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/database/postgres.client.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - PostgreSQL client abstraction.
 *   - Centralized connection-pool access.
 *   - Parameterized query execution.
 *   - Transaction management.
 *   - Client lifecycle management.
 *   - Connection health monitoring.
 *
 * RUNTIME
 *   - Node.js >= 22
 *   - PostgreSQL
 *   - pg
 *
 * DEPENDENCY
 *   ./connection.utils.js
 *
 * SECURITY
 *   - Backend only.
 *   - Never expose database credentials.
 *   - Always parameterize user-controlled SQL values.
 *   - Always release acquired clients.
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
} from './connection.utils.js';

/* ---------------------------------------------------------------------------
 * Client identity
 * ------------------------------------------------------------------------- */

export const POSTGRES_CLIENT_IDENTITY = Object.freeze({
  name: 'MedOrbits PostgreSQL Client',
  version: '3.2.2',
  provider: 'PostgreSQL',
  driver: 'pg',
  architecture: 'shared-connection-pool',
});

/* ---------------------------------------------------------------------------
 * Client configuration
 * ------------------------------------------------------------------------- */

export const POSTGRES_CLIENT_CONFIG = Object.freeze({
  provider: 'postgresql',

  connectionMode: 'pooled',

  parameterizedQueries: true,

  automaticClientRelease: true,

  transactionSupport: true,

  healthMonitoring: true,

  directFrontendAccess: false,

  exposeCredentials: false,
});

/* ---------------------------------------------------------------------------
 * Client error definitions
 * ------------------------------------------------------------------------- */

export class PostgresClientError extends Error {
  constructor(message, options = {}) {
    super(message, {
      cause: options.cause,
    });

    this.name = 'PostgresClientError';

    this.code = options.code || 'POSTGRES_CLIENT_ERROR';

    this.operation = options.operation || null;
  }
}

/* ---------------------------------------------------------------------------
 * Client acquisition
 * ------------------------------------------------------------------------- */

export const acquirePostgresClient = async () => {
  try {
    return await getDatabaseClient();
  } catch (error) {
    throw new PostgresClientError(
      'Unable to acquire PostgreSQL client.',
      {
        code: 'POSTGRES_CLIENT_ACQUISITION_FAILED',
        operation: 'acquire',
        cause: error,
      }
    );
  }
};

/* ---------------------------------------------------------------------------
 * Client release
 * ------------------------------------------------------------------------- */

export const releasePostgresClient = (
  client,
  destroy = false
) => {
  if (!client || typeof client.release !== 'function') {
    return false;
  }

  if (client.released) {
    return false;
  }

  client.release(destroy);

  return true;
};

/* ---------------------------------------------------------------------------
 * Direct client query
 *
 * The caller must acquire and release the client.
 * ------------------------------------------------------------------------- */

export const queryWithClient = async (
  client,
  sql,
  values = []
) => {
  if (
    !client ||
    typeof client.query !== 'function' ||
    client.released
  ) {
    throw new PostgresClientError(
      'A valid acquired PostgreSQL client is required.',
      {
        code: 'INVALID_POSTGRES_CLIENT',
        operation: 'query',
      }
    );
  }

  if (
    typeof sql !== 'string' ||
    !sql.trim()
  ) {
    throw new TypeError(
      'A valid SQL query is required.'
    );
  }

  if (!Array.isArray(values)) {
    throw new TypeError(
      'SQL query values must be an array.'
    );
  }

  try {
    return await client.query(sql, values);
  } catch (error) {
    throw new PostgresClientError(
      'PostgreSQL client query failed.',
      {
        code: 'POSTGRES_QUERY_FAILED',
        operation: 'query',
        cause: error,
      }
    );
  }
};

/* ---------------------------------------------------------------------------
 * Managed client execution
 *
 * Automatically acquires and releases a client.
 * ------------------------------------------------------------------------- */

export const withPostgresClient = async (
  callback,
  options = {}
) => {
  if (typeof callback !== 'function') {
    throw new TypeError(
      'PostgreSQL client callback must be a function.'
    );
  }

  const client = await acquirePostgresClient();

  let destroyClient = false;

  try {
    return await callback(client);
  } catch (error) {
    if (
      options.destroyOnError === true &&
      error.code !== 'POSTGRES_QUERY_FAILED'
    ) {
      destroyClient = true;
    }

    throw error;
  } finally {
    releasePostgresClient(
      client,
      destroyClient
    );
  }
};

/* ---------------------------------------------------------------------------
 * Parameterized query helpers
 * ------------------------------------------------------------------------- */

export const postgresQuery = executeQuery;

export const postgresQueryRows = executeQueryRows;

export const postgresQueryOne = executeQueryOne;

/* ---------------------------------------------------------------------------
 * Transaction execution
 * ------------------------------------------------------------------------- */

export const postgresTransaction = executeTransaction;

/* ---------------------------------------------------------------------------
 * Read-only transaction
 * ------------------------------------------------------------------------- */

export const postgresReadOnlyTransaction = async (
  callback
) => {
  if (typeof callback !== 'function') {
    throw new TypeError(
      'Read-only transaction callback must be a function.'
    );
  }

  return executeTransaction(callback, {
    isolationLevel: 'REPEATABLE READ',
    readOnly: true,
  });
};

/* ---------------------------------------------------------------------------
 * Transaction isolation levels
 * ------------------------------------------------------------------------- */

export const POSTGRES_ISOLATION_LEVELS = Object.freeze({
  READ_COMMITTED: 'READ COMMITTED',

  REPEATABLE_READ: 'REPEATABLE READ',

  SERIALIZABLE: 'SERIALIZABLE',
});

/* ---------------------------------------------------------------------------
 * Database client health
 * ------------------------------------------------------------------------- */

export const checkPostgresClientHealth = async () => {
  try {
    const health = await checkDatabaseConnection();

    return Object.freeze({
      available: health.connected === true,

      status: health.connected
        ? 'healthy'
        : 'unhealthy',

      latencyMilliseconds:
        health.latencyMilliseconds,

      checkedAt: health.checkedAt,
    });
  } catch {
    return Object.freeze({
      available: false,

      status: 'unhealthy',

      latencyMilliseconds: null,

      checkedAt: new Date().toISOString(),
    });
  }
};

/* ---------------------------------------------------------------------------
 * Connection pool statistics
 * ------------------------------------------------------------------------- */

export const getPostgresPoolStatistics = async () => {
  try {
    const stats = await getDatabasePoolStats();

    return Object.freeze({
      initialized: stats.initialized,

      total: stats.total,

      idle: stats.idle,

      waiting: stats.waiting,

      maximum: stats.max ?? null,
    });
  } catch {
    return Object.freeze({
      initialized: false,

      total: 0,

      idle: 0,

      waiting: 0,

      maximum: null,
    });
  }
};

/* ---------------------------------------------------------------------------
 * Pool availability
 * ------------------------------------------------------------------------- */

export const getPostgresPool = async () => {
  try {
    return await getDatabasePool();
  } catch (error) {
    throw new PostgresClientError(
      'Unable to access PostgreSQL connection pool.',
      {
        code: 'POSTGRES_POOL_UNAVAILABLE',
        operation: 'pool',
        cause: error,
      }
    );
  }
};

/* ---------------------------------------------------------------------------
 * Client configuration validation
 * ------------------------------------------------------------------------- */

export const validatePostgresClientConfig = () => {
  const errors = [];
  const warnings = [];

  if (
    POSTGRES_CLIENT_CONFIG.connectionMode !== 'pooled'
  ) {
    errors.push(
      'PostgreSQL client must use the centralized connection pool.'
    );
  }

  if (
    POSTGRES_CLIENT_CONFIG.directFrontendAccess
  ) {
    errors.push(
      'Direct frontend database access is prohibited.'
    );
  }

  if (
    !POSTGRES_CLIENT_CONFIG.parameterizedQueries
  ) {
    errors.push(
      'Parameterized queries must be enabled.'
    );
  }

  if (
    !POSTGRES_CLIENT_CONFIG.automaticClientRelease
  ) {
    warnings.push(
      'Callers must explicitly manage client release.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,

    errors: Object.freeze(errors),

    warnings: Object.freeze(warnings),
  });
};

/* ---------------------------------------------------------------------------
 * PostgreSQL client service
 * ------------------------------------------------------------------------- */

export const postgresClient = Object.freeze({
  identity: POSTGRES_CLIENT_IDENTITY,

  config: POSTGRES_CLIENT_CONFIG,

  acquire: acquirePostgresClient,

  release: releasePostgresClient,

  query: postgresQuery,

  queryRows: postgresQueryRows,

  queryOne: postgresQueryOne,

  queryWithClient,

  withClient: withPostgresClient,

  transaction: postgresTransaction,

  readOnlyTransaction: postgresReadOnlyTransaction,

  isolationLevels: POSTGRES_ISOLATION_LEVELS,

  health: checkPostgresClientHealth,

  pool: getPostgresPool,

  poolStatistics: getPostgresPoolStatistics,

  validate: validatePostgresClientConfig,
});

/* ---------------------------------------------------------------------------
 * Default export
 * ------------------------------------------------------------------------- */

export default postgresClient;
