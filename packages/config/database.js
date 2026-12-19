'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /packages/config/database.js
 * Module: Database Configuration
 * Version: 1.0.0
 * Runtime: Node.js >= 20
 *
 * PURPOSE
 *   - Configure PostgreSQL and MySQL connections.
 *   - Support environment-based database configuration.
 *   - Centralize connection pool settings.
 *   - Validate required connection parameters.
 *   - Provide safe connection lifecycle management.
 *
 * SECURITY
 *   - Never hardcode database credentials.
 *   - Never log connection passwords or URLs.
 *   - Use TLS for production database connections.
 * =============================================================================
 */

import {
  DATABASE_DRIVERS,
  DATABASE_DRIVER_ALIASES,
  DATABASE_DEFAULTS,
  ENVIRONMENTS
} from './constants.js';

// =============================================================================
// ENVIRONMENT
// =============================================================================

const NODE_ENV = String(
  process.env.NODE_ENV || ENVIRONMENTS.DEVELOPMENT
).toLowerCase();

const IS_PRODUCTION = NODE_ENV === ENVIRONMENTS.PRODUCTION;
const IS_TEST = NODE_ENV === ENVIRONMENTS.TEST;

// =============================================================================
// HELPERS
// =============================================================================

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  return ['true', '1', 'yes', 'on'].includes(
    String(value).trim().toLowerCase()
  );
}

function parseInteger(value, fallback, minimum = 0) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number.parseInt(String(value), 10);

  if (!Number.isInteger(parsed) || parsed < minimum) {
    throw new Error('Invalid database integer configuration.');
  }

  return parsed;
}

function normalizeDriver(value) {
  const normalized = String(
    value || DATABASE_DEFAULTS.DRIVER
  ).trim().toLowerCase();

  const driver = DATABASE_DRIVER_ALIASES[normalized];

  if (!driver) {
    throw new Error(
      `Unsupported database driver: ${normalized}`
    );
  }

  return driver;
}

function parseDatabaseUrl(value) {
  if (!value) {
    return null;
  }

  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    throw new Error('DATABASE_URL is not a valid URL.');
  }

  const supportedProtocols = [
    'postgres:',
    'postgresql:',
    'mysql:'
  ];

  if (!supportedProtocols.includes(parsed.protocol)) {
    throw new Error('Unsupported database URL protocol.');
  }

  return parsed;
}

function getDriverFromUrl(url) {
  if (!url) {
    return null;
  }

  return url.protocol === 'mysql:'
    ? DATABASE_DRIVERS.MYSQL
    : DATABASE_DRIVERS.POSTGRESQL;
}

function assertDatabaseName(database) {
  if (
    typeof database !== 'string' ||
    !database.trim()
  ) {
    throw new Error('Database name is required.');
  }

  if (database.length > 128) {
    throw new Error('Database name exceeds the allowed length.');
  }
}

// =============================================================================
// DATABASE CONFIGURATION
// =============================================================================

export function getDatabaseConfig(options = {}) {
  const env = options.env || process.env;
  const environment = String(
    options.environment || env.NODE_ENV || NODE_ENV
  ).toLowerCase();

  const isProduction = environment === ENVIRONMENTS.PRODUCTION;
  const isTest = environment === ENVIRONMENTS.TEST;

  const databaseUrl = isTest
    ? env.TEST_DATABASE_URL || env.DATABASE_URL
    : env.DATABASE_URL;

  const parsedUrl = parseDatabaseUrl(databaseUrl);

  const driver = normalizeDriver(
    options.driver ||
    env.DB_CLIENT ||
    env.DB_DRIVER ||
    getDriverFromUrl(parsedUrl) ||
    DATABASE_DEFAULTS.DRIVER
  );

  if (parsedUrl && getDriverFromUrl(parsedUrl) !== driver) {
    throw new Error(
      'Database driver does not match DATABASE_URL protocol.'
    );
  }

  const defaultPort = driver === DATABASE_DRIVERS.MYSQL
    ? DATABASE_DEFAULTS.MYSQL_PORT
    : DATABASE_DEFAULTS.POSTGRES_PORT;

  const database = parsedUrl
    ? decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ''))
    : env.DB_NAME || (isTest ? 'medorbits_test' : '');

  assertDatabaseName(database);

  const host = parsedUrl?.hostname || env.DB_HOST ||
    DATABASE_DEFAULTS.HOST;

  const username = parsedUrl
    ? decodeURIComponent(parsedUrl.username)
    : env.DB_USER || '';

  const password = parsedUrl
    ? decodeURIComponent(parsedUrl.password)
    : env.DB_PASSWORD || '';

  const port = parsedUrl
    ? Number(parsedUrl.port || defaultPort)
    : parseInteger(env.DB_PORT, defaultPort, 1);

  if (!host || !username) {
    throw new Error(
      'Database host and username are required.'
    );
  }

  if (isProduction && !password && !databaseUrl) {
    throw new Error(
      'Production database credentials are not configured.'
    );
  }

  const poolMin = parseInteger(
    env.DB_POOL_MIN,
    DATABASE_DEFAULTS.POOL_MIN
  );

  const poolMax = parseInteger(
    env.DB_POOL_MAX,
    DATABASE_DEFAULTS.POOL_MAX,
    1
  );

  if (poolMin > poolMax) {
    throw new Error(
      'Database pool minimum cannot exceed pool maximum.'
    );
  }

  const sslEnabled = parseBoolean(
    env.DB_SSL,
    isProduction
  );

  return Object.freeze({
    driver,
    environment,
    host,
    port,
    database,
    username,
    password,

    url: databaseUrl || undefined,

    ssl: sslEnabled
      ? {
          rejectUnauthorized: parseBoolean(
            env.DB_SSL_REJECT_UNAUTHORIZED,
            true
          )
        }
      : false,

    pool: {
      min: poolMin,
      max: poolMax,
      acquireTimeoutMillis: parseInteger(
        env.DB_CONNECTION_TIMEOUT_MS,
        DATABASE_DEFAULTS.CONNECTION_TIMEOUT_MS,
        1
      ),
      idleTimeoutMillis: parseInteger(
        env.DB_IDLE_TIMEOUT_MS,
        DATABASE_DEFAULTS.IDLE_TIMEOUT_MS,
        1
      )
    },

    connectionTimeoutMillis: parseInteger(
      env.DB_CONNECTION_TIMEOUT_MS,
      DATABASE_DEFAULTS.CONNECTION_TIMEOUT_MS,
      1
    ),

    statementTimeoutMillis: parseInteger(
      env.DB_STATEMENT_TIMEOUT_MS,
      DATABASE_DEFAULTS.STATEMENT_TIMEOUT_MS,
      1
    ),

    applicationName: 'medorbits-global',

    logging: parseBoolean(
      env.DB_LOGGING,
      !isProduction && !isTest
    )
  });
}

// =============================================================================
// POSTGRESQL POOL
// =============================================================================

async function createPostgresPool(config) {
  let pg;

  try {
    pg = await import('pg');
  } catch {
    throw new Error(
      'PostgreSQL driver missing. Install it using: npm install pg'
    );
  }

  const Pool = pg.Pool || pg.default?.Pool;

  if (!Pool) {
    throw new Error('Unable to load PostgreSQL Pool.');
  }

  const pool = new Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.username,
    password: config.password,
    ssl: config.ssl,
    min: config.pool.min,
    max: config.pool.max,
    connectionTimeoutMillis: config.connectionTimeoutMillis,
    idleTimeoutMillis: config.pool.idleTimeoutMillis,
    statement_timeout: config.statementTimeoutMillis,
    application_name: config.applicationName
  });

  pool.on('error', (error) => {
    // Do not log credentials or connection strings.
    console.error(
      '[MedOrbits Database] Unexpected PostgreSQL pool error:',
      error.message
    );
  });

  return pool;
}

// =============================================================================
// MYSQL POOL
// =============================================================================

async function createMySqlPool(config) {
  let mysql;

  try {
    mysql = await import('mysql2/promise');
  } catch {
    throw new Error(
      'MySQL driver missing. Install it using: npm install mysql2'
    );
  }

  const createPool = mysql.createPool ||
    mysql.default?.createPool;

  if (!createPool) {
    throw new Error('Unable to load MySQL connection pool.');
  }

  const pool = createPool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.username,
    password: config.password,
    ssl: config.ssl || undefined,

    waitForConnections: true,
    connectionLimit: config.pool.max,
    maxIdle: config.pool.max,
    idleTimeout: config.pool.idleTimeoutMillis,
    connectTimeout: config.connectionTimeoutMillis,

    enableKeepAlive: true,
    keepAliveInitialDelay: 0,

    charset: 'utf8mb4',
    timezone: 'Z'
  });

  return pool;
}

// =============================================================================
// CONNECTION MANAGER
// =============================================================================

let activePool = null;
let activeConfig = null;
let initializationPromise = null;

export async function createDatabasePool(options = {}) {
  if (activePool) {
    return activePool;
  }

  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    const config = getDatabaseConfig(options);

    const pool = config.driver === DATABASE_DRIVERS.MYSQL
      ? await createMySqlPool(config)
      : await createPostgresPool(config);

    activePool = pool;
    activeConfig = config;

    return pool;
  })();

  try {
    return await initializationPromise;
  } catch (error) {
    initializationPromise = null;
    throw error;
  }
}

// =============================================================================
// DATABASE CONNECTION TEST
// =============================================================================

export async function testDatabaseConnection(pool = activePool) {
  if (!pool) {
    throw new Error(
      'Database pool has not been initialized.'
    );
  }

  let connection;

  try {
    if (activeConfig.driver === DATABASE_DRIVERS.MYSQL) {
      connection = await pool.getConnection();

      await connection.query('SELECT 1 AS connection_test');

      return {
        connected: true,
        driver: activeConfig.driver,
        environment: activeConfig.environment
      };
    }

    const result = await pool.query(
      'SELECT 1 AS connection_test'
    );

    return {
      connected: result.rowCount === 1,
      driver: activeConfig.driver,
      environment: activeConfig.environment
    };
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

// =============================================================================
// DATABASE SHUTDOWN
// =============================================================================

export async function closeDatabaseConnection() {
  if (!activePool) {
    return;
  }

  const pool = activePool;

  activePool = null;
  activeConfig = null;
  initializationPromise = null;

  await pool.end();
}

// =============================================================================
// DATABASE STATUS
// =============================================================================

export function getDatabaseStatus() {
  if (!activePool || !activeConfig) {
    return Object.freeze({
      initialized: false,
      connected: false,
      driver: null,
      environment: NODE_ENV
    });
  }

  return Object.freeze({
    initialized: true,
    connected: true,
    driver: activeConfig.driver,
    environment: activeConfig.environment
  });
}

// =============================================================================
// DATABASE QUERY
// =============================================================================

export async function queryDatabase(sql, parameters = []) {
  const pool = await createDatabasePool();

  if (typeof sql !== 'string' || !sql.trim()) {
    throw new TypeError('A valid SQL query is required.');
  }

  if (!Array.isArray(parameters)) {
    throw new TypeError('Query parameters must be an array.');
  }

  if (activeConfig.driver === DATABASE_DRIVERS.MYSQL) {
    const [rows] = await pool.execute(sql, parameters);
    return rows;
  }

  const result = await pool.query(sql, parameters);
  return result;
}

// =============================================================================
// TRANSACTION SUPPORT
// =============================================================================

export async function withDatabaseTransaction(callback) {
  if (typeof callback !== 'function') {
    throw new TypeError(
      'Transaction callback must be a function.'
    );
  }

  const pool = await createDatabasePool();

  if (activeConfig.driver === DATABASE_DRIVERS.MYSQL) {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const result = await callback({
        query: (sql, parameters = []) =>
          connection.execute(sql, parameters)
      });

      await connection.commit();

      return result;
    } catch (error) {
      try {
        await connection.rollback();
      } catch {
        // Preserve the original transaction error.
      }

      throw error;
    } finally {
      connection.release();
    }
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const result = await callback({
      query: (sql, parameters = []) =>
        client.query(sql, parameters)
    });

    await client.query('COMMIT');

    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the original transaction error.
    }

    throw error;
  } finally {
    client.release();
  }
}

// =============================================================================
// EXPORTS
// =============================================================================

export {
  DATABASE_DRIVERS
};

export default Object.freeze({
  getDatabaseConfig,
  createDatabasePool,
  testDatabaseConnection,
  closeDatabaseConnection,
  getDatabaseStatus,
  queryDatabase,
  withDatabaseTransaction
});
