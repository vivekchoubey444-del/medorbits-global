/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/database/health.check.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - PostgreSQL health monitoring.
 *   - Database connectivity verification.
 *   - Connection-pool monitoring.
 *   - Query latency measurement.
 *   - Health status classification.
 *   - Readiness and liveness checks.
 *   - Structured health-check responses.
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
 *   - Never expose SQL errors to public health endpoints.
 *   - Restrict detailed diagnostics to authorized monitoring.
 * =============================================================================
 */

import {
  checkDatabaseConnection,
  getDatabasePoolStats,
} from './connection.utils.js';

/* ---------------------------------------------------------------------------
 * Health-check identity
 * ------------------------------------------------------------------------- */

export const DATABASE_HEALTH_IDENTITY = Object.freeze({
  service: 'MedOrbits Global Database Health',
  version: '3.2.2',
  provider: 'PostgreSQL',
  component: 'database',
});

/* ---------------------------------------------------------------------------
 * Health-check configuration
 * ------------------------------------------------------------------------- */

export const DATABASE_HEALTH_CONFIG = Object.freeze({
  enabled: true,

  timeoutMilliseconds: 10000,

  warningLatencyMilliseconds: 500,

  criticalLatencyMilliseconds: 2000,

  maximumPoolWaitingConnections: 5,

  maximumPoolUtilizationPercent: 90,

  includePoolStatistics: true,

  includeLatency: true,

  includeTimestamp: true,

  exposeDetailedDiagnostics: false,

  cacheResults: false,

  cacheDurationMilliseconds: 5000,
});

/* ---------------------------------------------------------------------------
 * Health status definitions
 * ------------------------------------------------------------------------- */

export const DATABASE_HEALTH_STATUS = Object.freeze({
  HEALTHY: 'healthy',

  DEGRADED: 'degraded',

  UNHEALTHY: 'unhealthy',

  UNKNOWN: 'unknown',
});

export const DATABASE_READINESS_STATUS = Object.freeze({
  READY: 'ready',

  NOT_READY: 'not_ready',
});

/* ---------------------------------------------------------------------------
 * Internal health-check state
 * ------------------------------------------------------------------------- */

let lastHealthResult = null;
let lastHealthCheckTime = 0;
let activeHealthCheck = null;

/* ---------------------------------------------------------------------------
 * Utility functions
 * ------------------------------------------------------------------------- */

const getTimestamp = () => new Date().toISOString();

const getLatencyStatus = (latencyMilliseconds) => {
  if (
    latencyMilliseconds >=
    DATABASE_HEALTH_CONFIG.criticalLatencyMilliseconds
  ) {
    return DATABASE_HEALTH_STATUS.UNHEALTHY;
  }

  if (
    latencyMilliseconds >=
    DATABASE_HEALTH_CONFIG.warningLatencyMilliseconds
  ) {
    return DATABASE_HEALTH_STATUS.DEGRADED;
  }

  return DATABASE_HEALTH_STATUS.HEALTHY;
};

const calculatePoolUtilization = (pool) => {
  if (!pool || pool.total === 0) {
    return 0;
  }

  return Math.round(
    (pool.total / pool.max) * 100
  );
};

const createHealthResult = ({
  status,
  connected,
  latencyMilliseconds = null,
  pool = null,
  error = null,
}) => {
  const result = {
    service: DATABASE_HEALTH_IDENTITY.service,

    component: DATABASE_HEALTH_IDENTITY.component,

    status,

    connected,

    checkedAt: getTimestamp(),

    latencyMilliseconds,

    readiness:
      connected &&
      status !== DATABASE_HEALTH_STATUS.UNHEALTHY
        ? DATABASE_READINESS_STATUS.READY
        : DATABASE_READINESS_STATUS.NOT_READY,
  };

  if (pool) {
    result.pool = pool;
  }

  if (
    error &&
    DATABASE_HEALTH_CONFIG.exposeDetailedDiagnostics
  ) {
    result.diagnostic = error;
  }

  return Object.freeze(result);
};

/* ---------------------------------------------------------------------------
 * Timeout utility
 * ------------------------------------------------------------------------- */

const executeWithTimeout = async (
  operation,
  timeoutMilliseconds
) => {
  let timeoutId;

  try {
    return await Promise.race([
      operation(),

      new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new Error('Database health check timed out.')
          );
        }, timeoutMilliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timeoutId);
  }
};

/* ---------------------------------------------------------------------------
 * Connection pool health
 * ------------------------------------------------------------------------- */

export const checkDatabasePoolHealth = async () => {
  try {
    const pool = await getDatabasePoolStats();

    if (!pool.initialized) {
      return Object.freeze({
        status: DATABASE_HEALTH_STATUS.UNKNOWN,
        initialized: false,
        utilizationPercent: 0,
      });
    }

    const utilizationPercent =
      calculatePoolUtilization({
        total: pool.total,
        max: 10,
      });

    const overloaded =
      pool.waiting >
      DATABASE_HEALTH_CONFIG.maximumPoolWaitingConnections;

    const highUtilization =
      utilizationPercent >=
      DATABASE_HEALTH_CONFIG.maximumPoolUtilizationPercent;

    return Object.freeze({
      status: overloaded || highUtilization
        ? DATABASE_HEALTH_STATUS.DEGRADED
        : DATABASE_HEALTH_STATUS.HEALTHY,

      initialized: true,

      total: pool.total,

      idle: pool.idle,

      waiting: pool.waiting,

      utilizationPercent,
    });
  } catch {
    return Object.freeze({
      status: DATABASE_HEALTH_STATUS.UNKNOWN,
      initialized: false,
      utilizationPercent: 0,
    });
  }
};

/* ---------------------------------------------------------------------------
 * Database connectivity health
 * ------------------------------------------------------------------------- */

export const checkDatabaseConnectivity = async () => {
  const startedAt = Date.now();

  try {
    const result = await checkDatabaseConnection();

    return Object.freeze({
      connected: result.connected === true,

      status: result.connected
        ? DATABASE_HEALTH_STATUS.HEALTHY
        : DATABASE_HEALTH_STATUS.UNHEALTHY,

      latencyMilliseconds:
        Date.now() - startedAt,

      checkedAt: result.checkedAt || getTimestamp(),
    });
  } catch {
    return Object.freeze({
      connected: false,

      status: DATABASE_HEALTH_STATUS.UNHEALTHY,

      latencyMilliseconds:
        Date.now() - startedAt,

      checkedAt: getTimestamp(),
    });
  }
};

/* ---------------------------------------------------------------------------
 * Complete database health check
 * ------------------------------------------------------------------------- */

export const checkDatabaseHealth = async (
  options = {}
) => {
  if (!DATABASE_HEALTH_CONFIG.enabled) {
    return createHealthResult({
      status: DATABASE_HEALTH_STATUS.UNKNOWN,
      connected: false,
    });
  }

  const force = options.force === true;

  const useCache = options.useCache === true;

  const now = Date.now();

  if (
    useCache &&
    !force &&
    lastHealthResult &&
    now - lastHealthCheckTime <
      DATABASE_HEALTH_CONFIG.cacheDurationMilliseconds
  ) {
    return lastHealthResult;
  }

  if (activeHealthCheck && !force) {
    return activeHealthCheck;
  }

  activeHealthCheck = (async () => {
    try {
      const connectivity = await executeWithTimeout(
        checkDatabaseConnectivity,
        DATABASE_HEALTH_CONFIG.timeoutMilliseconds
      );

      if (!connectivity.connected) {
        return createHealthResult({
          status: DATABASE_HEALTH_STATUS.UNHEALTHY,
          connected: false,
          latencyMilliseconds:
            connectivity.latencyMilliseconds,
        });
      }

      const poolHealth =
        DATABASE_HEALTH_CONFIG.includePoolStatistics
          ? await checkDatabasePoolHealth()
          : null;

      let status = getLatencyStatus(
        connectivity.latencyMilliseconds
      );

      if (
        poolHealth?.status ===
        DATABASE_HEALTH_STATUS.DEGRADED
      ) {
        status = DATABASE_HEALTH_STATUS.DEGRADED;
      }

      if (
        poolHealth?.status ===
        DATABASE_HEALTH_STATUS.UNHEALTHY
      ) {
        status = DATABASE_HEALTH_STATUS.UNHEALTHY;
      }

      return createHealthResult({
        status,
        connected: true,

        latencyMilliseconds:
          DATABASE_HEALTH_CONFIG.includeLatency
            ? connectivity.latencyMilliseconds
            : null,

        pool: poolHealth,
      });
    } catch (error) {
      return createHealthResult({
        status: DATABASE_HEALTH_STATUS.UNHEALTHY,
        connected: false,
        error: error.message,
      });
    }
  })();

  try {
    const result = await activeHealthCheck;

    lastHealthResult = result;
    lastHealthCheckTime = Date.now();

    return result;
  } finally {
    activeHealthCheck = null;
  }
};

/* ---------------------------------------------------------------------------
 * Database readiness check
 * ------------------------------------------------------------------------- */

export const checkDatabaseReadiness = async () => {
  const health = await checkDatabaseHealth({
    force: true,
  });

  const ready =
    health.connected === true &&
    health.status !== DATABASE_HEALTH_STATUS.UNHEALTHY &&
    health.status !== DATABASE_HEALTH_STATUS.UNKNOWN;

  return Object.freeze({
    ready,

    status: ready
      ? DATABASE_READINESS_STATUS.READY
      : DATABASE_READINESS_STATUS.NOT_READY,

    checkedAt: getTimestamp(),

    database: health,
  });
};

/* ---------------------------------------------------------------------------
 * Database liveness check
 *
 * Liveness reports whether the database service can currently respond.
 * It is not a complete application health check.
 * ------------------------------------------------------------------------- */

export const checkDatabaseLiveness = async () => {
  const connectivity =
    await checkDatabaseConnectivity();

  return Object.freeze({
    alive: connectivity.connected,

    status: connectivity.connected
      ? DATABASE_HEALTH_STATUS.HEALTHY
      : DATABASE_HEALTH_STATUS.UNHEALTHY,

    checkedAt: getTimestamp(),
  });
};

/* ---------------------------------------------------------------------------
 * Health-cache management
 * ------------------------------------------------------------------------- */

export const clearDatabaseHealthCache = () => {
  lastHealthResult = null;
  lastHealthCheckTime = 0;
};

export const getLastDatabaseHealthResult = () =>
  lastHealthResult;

/* ---------------------------------------------------------------------------
 * Health configuration validation
 * ------------------------------------------------------------------------- */

export const validateDatabaseHealthConfig = () => {
  const errors = [];
  const warnings = [];

  if (
    DATABASE_HEALTH_CONFIG.timeoutMilliseconds <= 0
  ) {
    errors.push(
      'Health-check timeout must be positive.'
    );
  }

  if (
    DATABASE_HEALTH_CONFIG.warningLatencyMilliseconds >=
    DATABASE_HEALTH_CONFIG.criticalLatencyMilliseconds
  ) {
    errors.push(
      'Warning latency must be lower than critical latency.'
    );
  }

  if (
    DATABASE_HEALTH_CONFIG.maximumPoolWaitingConnections < 0
  ) {
    errors.push(
      'Maximum waiting connections cannot be negative.'
    );
  }

  if (
    DATABASE_HEALTH_CONFIG.exposeDetailedDiagnostics
  ) {
    warnings.push(
      'Detailed diagnostics must not be exposed through public endpoints.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,

    errors: Object.freeze(errors),

    warnings: Object.freeze(warnings),
  });
};

/* ---------------------------------------------------------------------------
 * Database health service
 * ------------------------------------------------------------------------- */

export const databaseHealth = Object.freeze({
  check: checkDatabaseHealth,

  connectivity: checkDatabaseConnectivity,

  pool: checkDatabasePoolHealth,

  readiness: checkDatabaseReadiness,

  liveness: checkDatabaseLiveness,

  clearCache: clearDatabaseHealthCache,

  getLastResult: getLastDatabaseHealthResult,

  validate: validateDatabaseHealthConfig,
});

export default databaseHealth;
