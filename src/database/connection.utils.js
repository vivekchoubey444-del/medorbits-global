/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/database/connection.utils.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - Centralized PostgreSQL connection management.
 *   - Singleton connection pool.
 *   - Parameterized query execution.
 *   - Database transactions.
 *   - Connection health monitoring.
 *   - Graceful pool shutdown.
 *
 * RUNTIME
 *   - Node.js >= 22
 *   - PostgreSQL
 *   - pg
 *
 * SECURITY
 *   - Backend only.
 *   - Credentials loaded from process.env.
 *   - Parameterized SQL queries.
 *   - No database credentials exposed to frontend.
 * =============================================================================
 */

import { Pool } from 'pg';

/* ---------------------------------------------------------------------------
 * Environment utilities
 * ------------------------------------------------------------------------- */

const readString = (value, fallback = '') => {
  if (typeof value !== 'string') return fallback;

  const normalized = value.trim();

  return normalized || fallback;
};

const readBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') return value;

  if (typeof value !== 'string') return fallback;

  const normalized = value.trim().toLowerCase();

  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }

  return fallback;
};

const readNumber = (
  value,
  fallback,
  minimum,
  maximum
) => {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) return fallback;

  return Math.min(
    maximum,
    Math.max(minimum, Math.floor(parsed))
  );
};

/* ---------------------------------------------------------------------------
 * Database identity
 * ------------------------------------------------------------------------- */

export const DATABASE_IDENTITY = Object.freeze({
  name: 'MedOrbits Global PostgreSQL',
  version: '3.2.2',
  provider: 'postgresql',
  driver: 'pg',
  connectionMode: 'connection-pool',
});

/* ---------------------------------------------------------------------------
 * Database environment configuration
 * ------------------------------------------------------------------------- */

const NODE_ENV = readString(
  process.env.NODE_ENV,
  'development'
);

const IS_PRODUCTION = NODE_ENV === 'production';

const DATABASE_URL = readString(
  process.env.DATABASE_URL
);

const DATABASE_SSL_ENABLED = readBoolean(
  process.env.DATABASE_SSL,
  IS_PRODUCTION
);

const DATABASE_SSL_REJECT_UNAUTHORIZED = readBoolean(
  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED,
  true
);

export const DATABASE_CONNECTION_CONFIG = Object.freeze({
  connectionString: DATABASE_URL || undefined,

  host: readString(
    process.env.DB_HOST,
    'localhost'
  ),

  port: readNumber(
    process.env.DB_PORT,
    5432,
    1,
    65535
  ),

  database: readString(
    process.env.DB_NAME,
    'medorbits'
  ),

  user: readString(
    process.env.DB_USER
  ),

  password: process.env.DB_PASSWORD || undefined,

  ssl: DATABASE_SSL_ENABLED
    ? Object.freeze({
        rejectUnauthorized:
          DATABASE_SSL_REJECT_UNAUTHORIZED,
      })
    : false,

  max: readNumber(
    process.env.DB_POOL_MAX,
    10,
    1,
    100
  ),

  min: readNumber(
    process.env.DB_POOL_MIN,
    0,
    0,
    100
  ),

  idleTimeoutMillis: readNumber(
    process.env.DB_IDLE_TIMEOUT,
    30000,
    1000,
    300000
  ),

  connectionTimeoutMillis: readNumber(
    process.env.DB_CONNECTION_TIMEOUT,
    10000,
    1000,
    120000
  ),

  statement_timeout: readNumber(
    process.env.DB_STATEMENT_TIMEOUT,
    30000,
    1000,
    300000
  ),

  query_timeout: readNumber(
    process.env.DB_QUERY_TIMEOUT,
    35000,
    1000,
    300000
  ),

  application_name: readString(
    process.env.DB_APPLICATION_NAME,
    'medorbits-api'
  ),

  allowExitOnIdle: false,
});

/* ---------------------------------------------------------------------------
 * Internal pool state
 * ------------------------------------------------------------------------- */

let pool = null;
let poolInitializationPromise = null;
let poolClosing = false;

/* ---------------------------------------------------------------------------
 * Configuration validation
 * ------------------------------------------------------------------------- */

export const validateDatabaseConnectionConfig = () => {
  const errors = [];
  const warnings = [];

  const hasConnectionString = Boolean(DATABASE_URL);

  const hasIndividualCredentials = Boolean(
    DATABASE_CONNECTION_CONFIG.host &&
    DATABASE_CONNECTION_CONFIG.database &&
    DATABASE_CONNECTION_CONFIG.user &&
    DATABASE_CONNECTION_CONFIG.password
  );

  if (!hasConnectionString && !hasIndividualCredentials) {
    errors.push(
      'Configure DATABASE_URL or DB_HOST, DB_NAME, DB_USER and DB_PASSWORD.'
    );
  }

  if (
    DATABASE_CONNECTION_CONFIG.max <
    DATABASE_CONNECTION_CONFIG.min
  ) {
    errors.push(
      'Database pool maximum must be greater than or equal to minimum.'
    );
  }

  if (
    IS_PRODUCTION &&
    !DATABASE_CONNECTION_CONFIG.ssl
  ) {
    warnings.push(
      'Database SSL is disabled in production.'
    );
  }

  if (
    DATABASE_CONNECTION_CONFIG.ssl &&
    !DATABASE_SSL_REJECT_UNAUTHORIZED
  ) {
    warnings.push(
      'Database TLS certificate verification is disabled.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,
    environment: NODE_ENV,
    errors: Object.freeze(errors),
    warnings: Object.freeze(warnings),
  });
};

/* ---------------------------------------------------------------------------
 * Pool configuration
 * ------------------------------------------------------------------------- */

const getPoolOptions = () => {
  const {
    connectionString,
    ...individualOptions
  } = DATABASE_CONNECTION_CONFIG;

  return {
    ...(connectionString
      ? { connectionString }
      : individualOptions),

    max: DATABASE_CONNECTION_CONFIG.max,
    min: DATABASE_CONNECTION_CONFIG.min,

    idleTimeoutMillis:
      DATABASE_CONNECTION_CONFIG.idleTimeoutMillis,

    connectionTimeoutMillis:
      DATABASE_CONNECTION_CONFIG.connectionTimeoutMillis,

    statement_timeout:
      DATABASE_CONNECTION_CONFIG.statement_timeout,

    query_timeout:
      DATABASE_CONNECTION_CONFIG.query_timeout,

    application_name:
      DATABASE_CONNECTION_CONFIG.application_name,

    allowExitOnIdle:
      DATABASE_CONNECTION_CONFIG.allowExitOnIdle,

    ssl: DATABASE_CONNECTION_CONFIG.ssl,
  };
};

/* ---------------------------------------------------------------------------
 * Pool initialization
 * ------------------------------------------------------------------------- */

export const getDatabasePool = async () => {
  if (poolClosing) {
    throw new Error(
      'Database pool is shutting down.'
    );
  }

  if (pool) return pool;

  if (poolInitializationPromise) {
    return poolInitializationPromise;
  }

  poolInitializationPromise = Promise.resolve().then(() => {
    const validation = validateDatabaseConnectionConfig();

    if (!validation.valid) {
      throw new Error(
        `Database configuration invalid: ${validation.errors.join('; ')}`
      );
    }

    const newPool = new Pool(getPoolOptions());

    newPool.on('error', (error) => {
      // Do not log connection strings, passwords or credentials.
      console.error(
        '[MedOrbits Database] Unexpected idle client error:',
        error.message
      );
    });

    newPool.on('connect', () => {
      if (!IS_PRODUCTION) {
        console.info(
          '[MedOrbits Database] PostgreSQL client connected.'
        );
      }
    });

    newPool.on('remove', () => {
      if (!IS_PRODUCTION) {
        console.info(
          '[MedOrbits Database] PostgreSQL client removed.'
        );
      }
    });

    pool = newPool;

    return pool;
  });

  try {
    return await poolInitializationPromise;
  } catch (error) {
    pool = null;
    throw error;
  } finally {
    poolInitializationPromise = null;
  }
};

/* ---------------------------------------------------------------------------
 * Connection acquisition
 * ------------------------------------------------------------------------- */

export const getDatabaseClient = async () => {
  const activePool = await getDatabasePool();

  return activePool.connect();
};

/* ---------------------------------------------------------------------------
 * Parameterized query execution
 * ------------------------------------------------------------------------- */

export const executeQuery = async (
  text,
  values = []
) => {
  if (
    typeof text !== 'string' ||
    !text.trim()
  ) {
    throw new TypeError(
      'A valid SQL query string is required.'
    );
  }

  if (!Array.isArray(values)) {
    throw new TypeError(
      'SQL query values must be an array.'
    );
  }

  const activePool = await getDatabasePool();

  return activePool.query(text, values);
};

/* ---------------------------------------------------------------------------
 * Query result helper
 * ------------------------------------------------------------------------- */

export const executeQueryRows = async (
  text,
  values = []
) => {
  const result = await executeQuery(text, values);

  return result.rows;
};

export const executeQueryOne = async (
  text,
  values = []
) => {
  const result = await executeQuery(text, values);

  return result.rows[0] ?? null;
};

/* ---------------------------------------------------------------------------
 * Transaction manager
 *
 * Every transaction uses one dedicated client.
 * Rollback is attempted on failure.
 * The client is always released.
 * ------------------------------------------------------------------------- */

export const executeTransaction = async (
  callback,
  options = {}
) => {
  if (typeof callback !== 'function') {
    throw new TypeError(
      'Transaction callback must be a function.'
    );
  }

  const client = await getDatabaseClient();

  let transactionStarted = false;

  const isolationLevels = Object.freeze([
    'READ COMMITTED',
    'REPEATABLE READ',
    'SERIALIZABLE',
  ]);

  const isolationLevel = String(
    options.isolationLevel || 'READ COMMITTED'
  ).toUpperCase();

  if (!isolationLevels.includes(isolationLevel)) {
    client.release();

    throw new TypeError(
      'Unsupported transaction isolation level.'
    );
  }

  try {
    await client.query(
      `BEGIN ISOLATION LEVEL ${isolationLevel}`
    );

    transactionStarted = true;

    if (options.readOnly === true) {
      await client.query('SET TRANSACTION READ ONLY');
    }

    const result = await callback(client);

    await client.query('COMMIT');

    transactionStarted = false;

    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error(
          '[MedOrbits Database] Transaction rollback failed:',
          rollbackError.message
        );

        // Destroy a potentially unusable client rather than
        // returning it to the pool.
        client.release(true);

        throw error;
      }
    }

    throw error;
  } finally {
    if (!client.released) {
      client.release();
    }
  }
};

/* ---------------------------------------------------------------------------
 * Connection health check
 * ------------------------------------------------------------------------- */

export const checkDatabaseConnection = async () => {
  const startedAt = Date.now();

  try {
    const result = await executeQuery(
      'SELECT 1 AS database_connection'
    );

    return Object.freeze({
      connected: result.rows[0]?.database_connection === 1,
      status: 'ready',
      latencyMilliseconds: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
    });
  } catch {
    return Object.freeze({
      connected: false,
      status: 'unavailable',
      latencyMilliseconds: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
    });
  }
};

/* ---------------------------------------------------------------------------
 * Pool statistics
 *
 * Intended for internal monitoring.
 * Never expose these details without authorization.
 * ------------------------------------------------------------------------- */

export const getDatabasePoolStats = async () => {
  if (!pool) {
    return Object.freeze({
      initialized: false,
      total: 0,
      idle: 0,
      waiting: 0,
    });
  }

  return Object.freeze({
    initialized: true,
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount,
  });
};

/* ---------------------------------------------------------------------------
 * Graceful pool shutdown
 * ------------------------------------------------------------------------- */

export const closeDatabaseConnection = async () => {
  if (poolClosing) return;

  poolClosing = true;

  try {
    if (poolInitializationPromise) {
      try {
        await poolInitializationPromise;
      } catch {
        // Initialization failure requires no pool shutdown.
      }
    }

    if (pool) {
      const activePool = pool;

      pool = null;

      await activePool.end();
    }
  } finally {
    pool = null;
    poolInitializationPromise = null;
    poolClosing = false;
  }
};

/* ---------------------------------------------------------------------------
 * Connection manager
 * ------------------------------------------------------------------------- */

export const databaseConnection = Object.freeze({
  getPool: getDatabasePool,

  getClient: getDatabaseClient,

  query: executeQuery,

  queryRows: executeQueryRows,

  queryOne: executeQueryOne,

  transaction: executeTransaction,

  healthCheck: checkDatabaseConnection,

  getPoolStats: getDatabasePoolStats,

  close: closeDatabaseConnection,

  validate: validateDatabaseConnectionConfig,
});

export default databaseConnection;
