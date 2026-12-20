'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/database/database.js
 * Version: 1.0.0
 * Policy: MO-DATABASE-CORE-001
 *
 * PURPOSE
 *   Central PostgreSQL connection and lifecycle manager.
 *
 * FEATURES
 *   - PostgreSQL connection pooling
 *   - Environment-based configuration
 *   - Connection validation
 *   - Query execution
 *   - Parameterized queries
 *   - Transaction management
 *   - Transaction rollback
 *   - Database health checks
 *   - Graceful pool shutdown
 *   - Safe error handling
 *
 * REQUIREMENTS
 *   - Node.js >= 22.19.0
 *   - npm >= 10.9.0
 *   - pg package
 *
 * SECURITY
 *   - Never log database credentials.
 *   - Never construct SQL from untrusted input.
 *   - Always parameterize query values.
 *   - Keep database access on the backend.
 * =============================================================================
 */

const { Pool } = require('pg');

const crypto = require('node:crypto');

// =============================================================================
// CONSTANTS
// =============================================================================

const DATABASE_MODULE = 'MEDORBITS_POSTGRESQL';

const DATABASE_VERSION = '1.0.0';

const DATABASE_STATES = Object.freeze({
  UNINITIALIZED: 'uninitialized',
  INITIALIZING: 'initializing',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
  DEGRADED: 'degraded',
  CLOSING: 'closing',
  CLOSED: 'closed',
  ERROR: 'error',
});

const DEFAULT_POOL_CONFIG = Object.freeze({
  min: 2,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  maxLifetimeSeconds: 1800,
  statementTimeoutMillis: 30000,
  queryTimeoutMillis: 35000,
  keepAlive: true,
  allowExitOnIdle: false,
});

const SQL_IDENTIFIER_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

// =============================================================================
// ENVIRONMENT HELPERS
// =============================================================================

function getEnvironmentNumber(name, fallback, minimum, maximum) {
  const raw = process.env[name];

  if (raw === undefined || raw === '') {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isInteger(value)) {
    throw new TypeError(`${name} must be an integer.`);
  }

  if (value < minimum || value > maximum) {
    throw new RangeError(`${name} is outside its permitted range.`);
  }

  return value;
}

function getEnvironmentBoolean(name, fallback = false) {
  const raw = process.env[name];

  if (raw === undefined || raw === '') {
    return fallback;
  }

  const normalized = raw.trim().toLowerCase();

  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }

  throw new TypeError(`${name} must be a boolean value.`);
}

// =============================================================================
// DATABASE CONFIGURATION
// =============================================================================

function buildDatabaseConfig() {
  const environment = process.env.NODE_ENV || 'development';

  const sslEnabled = getEnvironmentBoolean(
    'DB_SSL',
    environment === 'production'
  );

  const poolConfig = {
    min: getEnvironmentNumber(
      'DB_POOL_MIN',
      DEFAULT_POOL_CONFIG.min,
      0,
      100
    ),

    max: getEnvironmentNumber(
      'DB_POOL_MAX',
      environment === 'production' ? 20 : DEFAULT_POOL_CONFIG.max,
      1,
      200
    ),

    idleTimeoutMillis: getEnvironmentNumber(
      'DB_IDLE_TIMEOUT_MS',
      DEFAULT_POOL_CONFIG.idleTimeoutMillis,
      1000,
      300000
    ),

    connectionTimeoutMillis: getEnvironmentNumber(
      'DB_CONNECTION_TIMEOUT_MS',
      DEFAULT_POOL_CONFIG.connectionTimeoutMillis,
      1000,
      120000
    ),

    maxLifetimeSeconds: getEnvironmentNumber(
      'DB_MAX_LIFETIME_SECONDS',
      DEFAULT_POOL_CONFIG.maxLifetimeSeconds,
      60,
      86400
    ),

    statementTimeoutMillis: getEnvironmentNumber(
      'DB_STATEMENT_TIMEOUT_MS',
      DEFAULT_POOL_CONFIG.statementTimeoutMillis,
      1000,
      600000
    ),

    queryTimeoutMillis: getEnvironmentNumber(
      'DB_QUERY_TIMEOUT_MS',
      DEFAULT_POOL_CONFIG.queryTimeoutMillis,
      1000,
      600000
    ),
  };

  if (poolConfig.min > poolConfig.max) {
    throw new RangeError('DB_POOL_MIN cannot exceed DB_POOL_MAX.');
  }

  const connectionString = process.env.DATABASE_URL;

  if (!connectionString && environment === 'production') {
    throw new Error('DATABASE_URL is required in production.');
  }

  const config = {
    application_name: process.env.DB_APPLICATION_NAME || 'medorbits-global',

    max: poolConfig.max,
    min: poolConfig.min,

    idleTimeoutMillis: poolConfig.idleTimeoutMillis,
    connectionTimeoutMillis: poolConfig.connectionTimeoutMillis,
    maxLifetimeSeconds: poolConfig.maxLifetimeSeconds,

    statement_timeout: poolConfig.statementTimeoutMillis,
    query_timeout: poolConfig.queryTimeoutMillis,

    keepAlive: DEFAULT_POOL_CONFIG.keepAlive,
    allowExitOnIdle: false,

    allowExitOnIdle: false,

    ...(connectionString
      ? { connectionString }
      : {
          host: process.env.PGHOST || '127.0.0.1',
          port: getEnvironmentNumber('PGPORT', 5432, 1, 65535),
          database: process.env.PGDATABASE || 'medorbits',
          user: process.env.PGUSER || 'postgres',
          password: process.env.PGPASSWORD,
        }),

    ...(sslEnabled
      ? {
          ssl: {
            rejectUnauthorized: true,
          },
        }
      : {}),
  };

  return Object.freeze(config);
}

// =============================================================================
// DATABASE ERROR NORMALIZATION
// =============================================================================

function createDatabaseError(error, operation = 'database operation') {
  const normalized = new Error(`Database ${operation} failed.`);

  normalized.name = 'DatabaseError';
  normalized.code = error?.code || 'DATABASE_ERROR';
  normalized.operation = operation;
  normalized.correlationId = crypto.randomUUID();

  return normalized;
}

// =============================================================================
// DATABASE MANAGER
// =============================================================================

class DatabaseManager {
  constructor() {
    this.pool = null;
    this.state = DATABASE_STATES.UNINITIALIZED;
    this.initializationPromise = null;
    this.shutdownPromise = null;
    this.lastError = null;
    this.createdAt = null;
  }

  // ---------------------------------------------------------------------------
  // INITIALIZATION
  // ---------------------------------------------------------------------------

  async initialize() {
    if (this.state === DATABASE_STATES.CONNECTED) {
      return this;
    }

    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    if (
      this.state === DATABASE_STATES.CLOSING ||
      this.state === DATABASE_STATES.CLOSED
    ) {
      throw new Error('Database manager has been closed.');
    }

    this.state = DATABASE_STATES.INITIALIZING;

    this.initializationPromise = this._initialize();

    try {
      return await this.initializationPromise;
    } finally {
      this.initializationPromise = null;
    }
  }

  async _initialize() {
    let pool;

    try {
      const config = buildDatabaseConfig();

      pool = new Pool(config);

      pool.on('error', (error) => {
        this.lastError = createDatabaseError(
          error,
          'idle connection'
        );

        if (this.state === DATABASE_STATES.CONNECTED) {
          this.state = DATABASE_STATES.DEGRADED;
        }

        console.error('[DATABASE] Unexpected idle client error.');
      });

      const client = await pool.connect();

      try {
        await client.query('SELECT 1');
      } finally {
        client.release();
      }

      this.pool = pool;
      this.state = DATABASE_STATES.CONNECTED;
      this.lastError = null;
      this.createdAt = new Date();

      console.info('[DATABASE] PostgreSQL connection initialized.');

      return this;
    } catch (error) {
      if (pool) {
        await pool.end().catch(() => {});
      }

      this.pool = null;
      this.state = DATABASE_STATES.ERROR;
      this.lastError = createDatabaseError(error, 'initialization');

      throw this.lastError;
    }
  }

  // ---------------------------------------------------------------------------
  // STATE
  // ---------------------------------------------------------------------------

  isInitialized() {
    return Boolean(
      this.pool &&
      this.state === DATABASE_STATES.CONNECTED
    );
  }

  getState() {
    return this.state;
  }

  // ---------------------------------------------------------------------------
  // QUERY
  // ---------------------------------------------------------------------------

  async query(text, values = []) {
    if (!this.pool || !this.isInitialized()) {
      throw new Error('Database is not available.');
    }

    if (typeof text !== 'string' || !text.trim()) {
      throw new TypeError('SQL query must be a non-empty string.');
    }

    if (!Array.isArray(values)) {
      throw new TypeError('Query parameters must be an array.');
    }

    try {
      return await this.pool.query(text, values);
    } catch (error) {
      this.lastError = createDatabaseError(error, 'query');

      throw this.lastError;
    }
  }

  // ---------------------------------------------------------------------------
  // CLIENT
  // ---------------------------------------------------------------------------

  async getClient() {
    if (!this.pool || !this.isInitialized()) {
      throw new Error('Database is not available.');
    }

    try {
      return await this.pool.connect();
    } catch (error) {
      throw createDatabaseError(error, 'client acquisition');
    }
  }

  // ---------------------------------------------------------------------------
  // TRANSACTIONS
  // ---------------------------------------------------------------------------

  async transaction(callback, options = {}) {
    if (typeof callback !== 'function') {
      throw new TypeError('Transaction callback must be a function.');
    }

    const isolationLevels = new Set([
      'READ COMMITTED',
      'REPEATABLE READ',
      'SERIALIZABLE',
    ]);

    const isolationLevel = options.isolationLevel || 'READ COMMITTED';

    if (!isolationLevels.has(isolationLevel)) {
      throw new TypeError('Unsupported transaction isolation level.');
    }

    const client = await this.getClient();

    let transactionStarted = false;

    try {
      await client.query('BEGIN');
      transactionStarted = true;

      await client.query(
        `SET TRANSACTION ISOLATION LEVEL ${isolationLevel}`
      );

      const result = await callback(client);

      await client.query('COMMIT');
      transactionStarted = false;

      return result;
    } catch (error) {
      if (transactionStarted) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Preserve the original transaction failure.
          client.release(true);
          throw createDatabaseError(error, 'transaction');
        }
      }

      throw createDatabaseError(error, 'transaction');
    } finally {
      if (!client.released) {
        client.release();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // HEALTH CHECK
  // ---------------------------------------------------------------------------

  async healthCheck() {
    if (!this.pool || this.state === DATABASE_STATES.CLOSED) {
      return {
        status: 'unavailable',
        connected: false,
        timestamp: new Date().toISOString(),
      };
    }

    try {
      await this.pool.query('SELECT 1');

      if (this.state === DATABASE_STATES.DEGRADED) {
        this.state = DATABASE_STATES.CONNECTED;
      }

      return {
        status: 'ready',
        connected: true,
        timestamp: new Date().toISOString(),
      };
    } catch {
      this.state = DATABASE_STATES.DEGRADED;

      return {
        status: 'degraded',
        connected: false,
        timestamp: new Date().toISOString(),
      };
    }
  }

  // ---------------------------------------------------------------------------
  // POOL STATISTICS
  // ---------------------------------------------------------------------------

  getPoolStatistics() {
    if (!this.pool) {
      return {
        available: false,
        state: this.state,
      };
    }

    return {
      available: true,
      state: this.state,
      totalCount: this.pool.totalCount,
      idleCount: this.pool.idleCount,
      waitingCount: this.pool.waitingCount,
    };
  }

  // ---------------------------------------------------------------------------
  // SAFE IDENTIFIER VALIDATION
  // ---------------------------------------------------------------------------

  validateIdentifier(identifier) {
    if (
      typeof identifier !== 'string' ||
      !SQL_IDENTIFIER_PATTERN.test(identifier)
    ) {
      throw new TypeError('Invalid SQL identifier.');
    }

    return `"${identifier}"`;
  }

  // ---------------------------------------------------------------------------
  // SHUTDOWN
  // ---------------------------------------------------------------------------

  async close() {
    if (this.shutdownPromise) {
      return this.shutdownPromise;
    }

    if (!this.pool) {
      this.state = DATABASE_STATES.CLOSED;
      return;
    }

    this.state = DATABASE_STATES.CLOSING;

    this.shutdownPromise = (async () => {
      const pool = this.pool;

      try {
        await pool.end();

        this.pool = null;
        this.state = DATABASE_STATES.CLOSED;

        console.info('[DATABASE] Connection pool closed.');
      } catch (error) {
        this.state = DATABASE_STATES.ERROR;

        throw createDatabaseError(error, 'shutdown');
      } finally {
        this.shutdownPromise = null;
      }
    })();

    return this.shutdownPromise;
  }
}

// =============================================================================
// SINGLETON INSTANCE
// =============================================================================

const database = new DatabaseManager();

// =============================================================================
// PROCESS LIFECYCLE
// =============================================================================

let shutdownRegistered = false;

function registerDatabaseShutdown() {
  if (shutdownRegistered) {
    return;
  }

  shutdownRegistered = true;

  const shutdown = async (signal) => {
    console.info(`[DATABASE] Received ${signal}.`);

    try {
      await database.close();
    } catch {
      console.error('[DATABASE] Graceful shutdown failed.');
      process.exitCode = 1;
    }
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

// =============================================================================
// PUBLIC API
// =============================================================================

const initializeDatabase = () => database.initialize();

const closeDatabase = () => database.close();

const query = (text, values) => database.query(text, values);

const transaction = (callback, options) =>
  database.transaction(callback, options);

const healthCheck = () => database.healthCheck();

const getDatabaseState = () => database.getState();

const getPoolStatistics = () => database.getPoolStatistics();

// =============================================================================
// EXPORTS
// =============================================================================

module.exports = {
  DATABASE_MODULE,
  DATABASE_VERSION,
  DATABASE_STATES,
  DEFAULT_POOL_CONFIG,

  DatabaseManager,
  database,

  buildDatabaseConfig,

  initializeDatabase,
  closeDatabase,

  query,
  transaction,
  healthCheck,

  getDatabaseState,
  getPoolStatistics,

  registerDatabaseShutdown,
};

