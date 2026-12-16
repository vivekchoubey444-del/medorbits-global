/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/database/index.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - Central database module entry point.
 *   - Unified PostgreSQL connection management.
 *   - Query and transaction exports.
 *   - Health, readiness and liveness monitoring.
 *   - Database lifecycle management.
 *
 * RUNTIME
 *   - Node.js >= 22
 *   - PostgreSQL
 *   - pg
 *
 * SECURITY
 *   - Backend only.
 *   - Never import into browser-side React components.
 *   - Database credentials remain in server environment variables.
 * =============================================================================
 */

import databaseConnection, {
  DATABASE_IDENTITY,
  DATABASE_CONNECTION_CONFIG,
  validateDatabaseConnectionConfig,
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

import databaseHealth, {
  DATABASE_HEALTH_IDENTITY,
  DATABASE_HEALTH_CONFIG,
  DATABASE_HEALTH_STATUS,
  DATABASE_READINESS_STATUS,
  checkDatabaseHealth,
  checkDatabaseConnectivity,
  checkDatabasePoolHealth,
  checkDatabaseReadiness,
  checkDatabaseLiveness,
  clearDatabaseHealthCache,
  getLastDatabaseHealthResult,
  validateDatabaseHealthConfig,
} from './health.check.js';

/* ---------------------------------------------------------------------------
 * Database module identity
 * ------------------------------------------------------------------------- */

export const DATABASE_MODULE_IDENTITY = Object.freeze({
  name: 'MedOrbits Global Database Module',
  version: '3.2.2',
  provider: 'PostgreSQL',
  driver: 'pg',
  runtime: 'Node.js',
  architecture: 'connection-pool',
});

/* ---------------------------------------------------------------------------
 * Database module configuration
 * ------------------------------------------------------------------------- */

export const DATABASE_MODULE_CONFIG = Object.freeze({
  identity: DATABASE_MODULE_IDENTITY,

  connection: Object.freeze({
    provider: DATABASE_IDENTITY.provider,
    driver: DATABASE_IDENTITY.driver,
    mode: DATABASE_IDENTITY.connectionMode,
  }),

  health: DATABASE_HEALTH_CONFIG,

  security: Object.freeze({
    backendOnly: true,
    parameterizedQueries: true,
    credentialsFromEnvironment: true,
    directFrontendAccess: false,
  }),
});

/* ---------------------------------------------------------------------------
 * Database initialization
 * ------------------------------------------------------------------------- */

let initializationPromise = null;
let initialized = false;
let shuttingDown = false;

export const initializeDatabase = async () => {
  if (shuttingDown) {
    throw new Error(
      'Database module is shutting down.'
    );
  }

  if (initialized) {
    return checkDatabaseHealth({
      force: true,
    });
  }

  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    const validation = validateDatabaseConnectionConfig();

    if (!validation.valid) {
      throw new Error(
        `Database configuration invalid: ${validation.errors.join('; ')}`
      );
    }

    await getDatabasePool();

    const health = await checkDatabaseHealth({
      force: true,
    });

    if (!health.connected) {
      throw new Error(
        'PostgreSQL database connection could not be established.'
      );
    }

    initialized = true;

    return health;
  })();

  try {
    return await initializationPromise;
  } catch (error) {
    initialized = false;
    throw error;
  } finally {
    initializationPromise = null;
  }
};

/* ---------------------------------------------------------------------------
 * Database initialization status
 * ------------------------------------------------------------------------- */

export const isDatabaseInitialized = () => initialized;

export const isDatabaseShuttingDown = () => shuttingDown;

/* ---------------------------------------------------------------------------
 * Unified database operations
 * ------------------------------------------------------------------------- */

export const databaseQuery = executeQuery;

export const databaseQueryRows = executeQueryRows;

export const databaseQueryOne = executeQueryOne;

export const databaseTransaction = executeTransaction;

/* ---------------------------------------------------------------------------
 * Database health operations
 * ------------------------------------------------------------------------- */

export const databaseHealthCheck = checkDatabaseHealth;

export const databaseConnectivityCheck =
  checkDatabaseConnectivity;

export const databasePoolHealthCheck =
  checkDatabasePoolHealth;

export const databaseReadinessCheck =
  checkDatabaseReadiness;

export const databaseLivenessCheck =
  checkDatabaseLiveness;

/* ---------------------------------------------------------------------------
 * Database shutdown
 * ------------------------------------------------------------------------- */

export const shutdownDatabase = async () => {
  if (shuttingDown) return;

  shuttingDown = true;
  initialized = false;

  clearDatabaseHealthCache();

  try {
    await closeDatabaseConnection();
  } finally {
    shuttingDown = false;
    initializationPromise = null;
  }
};

/* ---------------------------------------------------------------------------
 * Database diagnostics
 * ------------------------------------------------------------------------- */

export const getDatabaseStatus = async () => {
  const health = await checkDatabaseHealth();

  const pool = await getDatabasePoolStats();

  return Object.freeze({
    initialized,
    shuttingDown,

    status: health.status,

    connected: health.connected,

    readiness: health.readiness,

    latencyMilliseconds: health.latencyMilliseconds,

    pool: Object.freeze({
      initialized: pool.initialized,
      total: pool.total,
      idle: pool.idle,
      waiting: pool.waiting,
    }),

    checkedAt: health.checkedAt,
  });
};

/* ---------------------------------------------------------------------------
 * Database module validation
 * ------------------------------------------------------------------------- */

export const validateDatabaseModule = () => {
  const connectionValidation =
    validateDatabaseConnectionConfig();

  const healthValidation =
    validateDatabaseHealthConfig();

  const errors = [
    ...connectionValidation.errors,
    ...healthValidation.errors,
  ];

  const warnings = [
    ...connectionValidation.warnings,
    ...healthValidation.warnings,
  ];

  return Object.freeze({
    valid: errors.length === 0,

    errors: Object.freeze(errors),

    warnings: Object.freeze(warnings),
  });
};

/* ---------------------------------------------------------------------------
 * Database module exports
 * ------------------------------------------------------------------------- */

export {
  DATABASE_IDENTITY,
  DATABASE_CONNECTION_CONFIG,
  DATABASE_HEALTH_IDENTITY,
  DATABASE_HEALTH_CONFIG,
  DATABASE_HEALTH_STATUS,
  DATABASE_READINESS_STATUS,

  databaseConnection,
  databaseHealth,

  getDatabasePool,
  getDatabaseClient,
  getDatabasePoolStats,

  executeQuery,
  executeQueryRows,
  executeQueryOne,
  executeTransaction,

  checkDatabaseConnection,
  checkDatabaseHealth,
  checkDatabaseConnectivity,
  checkDatabasePoolHealth,
  checkDatabaseReadiness,
  checkDatabaseLiveness,

  clearDatabaseHealthCache,
  getLastDatabaseHealthResult,

  validateDatabaseConnectionConfig,
  validateDatabaseHealthConfig,
};

/* ---------------------------------------------------------------------------
 * Default database interface
 * ------------------------------------------------------------------------- */

export const DATABASE = Object.freeze({
  identity: DATABASE_MODULE_IDENTITY,

  config: DATABASE_MODULE_CONFIG,

  connection: databaseConnection,

  health: databaseHealth,

  initialize: initializeDatabase,

  shutdown: shutdownDatabase,

  isInitialized: isDatabaseInitialized,

  isShuttingDown: isDatabaseShuttingDown,

  query: databaseQuery,

  queryRows: databaseQueryRows,

  queryOne: databaseQueryOne,

  transaction: databaseTransaction,

  healthCheck: databaseHealthCheck,

  connectivityCheck: databaseConnectivityCheck,

  poolHealthCheck: databasePoolHealthCheck,

  readinessCheck: databaseReadinessCheck,

  livenessCheck: databaseLivenessCheck,

  getStatus: getDatabaseStatus,

  validate: validateDatabaseModule,
});

export default DATABASE;
