'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * APPLICATION HEALTH MONITOR
 * =============================================================================
 *
 * File: /monitoring/health.js
 * Version: 3.2.2
 *
 * Responsibilities:
 *   - Application health monitoring.
 *   - Liveness checks.
 *   - Readiness checks.
 *   - Startup checks.
 *   - Database connectivity checks.
 *   - Cache connectivity checks.
 *   - External dependency checks.
 *   - Timeout management.
 *   - Health status aggregation.
 *   - Express-compatible health handlers.
 *
 * Dependencies:
 *   - Node.js built-in modules.
 *   - ../monitoring/config.js
 *
 * Security:
 *   - No credentials are exposed.
 *   - Detailed dependency errors are not returned publicly.
 *   - Health checks use configurable timeouts.
 *   - Readiness and liveness have separate responsibilities.
 *
 * =============================================================================
 */

import os from 'node:os';
import process from 'node:process';

import {
  getMonitoringConfig,
} from './config.js';

export const HEALTH_VERSION = '3.2.2';

export const HEALTH_STATUS = Object.freeze({
  HEALTHY: 'healthy',
  DEGRADED: 'degraded',
  UNHEALTHY: 'unhealthy',
});

export const HEALTH_CHECK_STATUS = Object.freeze({
  UP: 'up',
  DOWN: 'down',
  DEGRADED: 'degraded',
  SKIPPED: 'skipped',
});

export const HEALTH_CHECKS = Object.freeze({
  APPLICATION: 'application',
  DATABASE: 'database',
  CACHE: 'cache',
  EXTERNAL_SERVICES: 'external_services',
  MEMORY: 'memory',
  EVENT_LOOP: 'event_loop',
});

const DEFAULT_OPTIONS = Object.freeze({
  timeoutMs: 5000,
  memoryWarningPercent: 80,
  memoryCriticalPercent: 95,
  checkDatabase: true,
  checkCache: true,
  checkExternalServices: false,
  includeDetails: false,
  historyLimit: 100,
});

/**
 * Safely create a timeout-controlled operation.
 */
async function withTimeout(operation, timeoutMs, name) {
  let timer;

  try {
    return await Promise.race([
      Promise.resolve().then(operation),

      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(`${name} health check timed out.`)
          );
        }, timeoutMs);

        timer.unref?.();
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Normalize a check result.
 */
function normalizeCheckResult(result) {
  if (result === false) {
    return {
      status: HEALTH_CHECK_STATUS.DOWN,
    };
  }

  if (result === true || result === undefined) {
    return {
      status: HEALTH_CHECK_STATUS.UP,
    };
  }

  if (!result || typeof result !== 'object') {
    throw new TypeError(
      'Health check must return a boolean or result object.'
    );
  }

  const status = result.status || HEALTH_CHECK_STATUS.UP;

  if (
    ![
      HEALTH_CHECK_STATUS.UP,
      HEALTH_CHECK_STATUS.DOWN,
      HEALTH_CHECK_STATUS.DEGRADED,
      HEALTH_CHECK_STATUS.SKIPPED,
    ].includes(status)
  ) {
    throw new TypeError(
      `Invalid health check status: ${status}`
    );
  }

  return {
    status,
    message: typeof result.message === 'string'
      ? result.message.slice(0, 300)
      : undefined,
    details: result.details &&
      typeof result.details === 'object' &&
      !Array.isArray(result.details)
      ? result.details
      : undefined,
  };
}

/**
 * Return the process memory utilization.
 */
function getMemoryUsage() {
  const memory = process.memoryUsage();

  const totalMemory = os.totalmem();

  const rssPercent = totalMemory > 0
    ? (memory.rss / totalMemory) * 100
    : 0;

  return {
    rssBytes: memory.rss,
    heapTotalBytes: memory.heapTotal,
    heapUsedBytes: memory.heapUsed,
    externalBytes: memory.external,
    arrayBuffersBytes: memory.arrayBuffers,
    rssPercent: Number(rssPercent.toFixed(2)),
  };
}

/**
 * Return the current process uptime.
 */
function getProcessUptime() {
  return Number(process.uptime().toFixed(2));
}

/**
 * Return the current system uptime.
 */
function getSystemUptime() {
  return Number(os.uptime().toFixed(2));
}

/**
 * Health monitor.
 */
export class HealthMonitor {
  constructor(options = {}) {
    const config = getMonitoringConfig();

    this.options = Object.freeze({
      ...DEFAULT_OPTIONS,

      timeoutMs:
        config.health.timeoutMs ??
        DEFAULT_OPTIONS.timeoutMs,

      checkDatabase:
        config.health.checkDatabase ??
        DEFAULT_OPTIONS.checkDatabase,

      checkCache:
        config.health.checkCache ??
        DEFAULT_OPTIONS.checkCache,

      checkExternalServices:
        config.health.checkExternalServices ??
        DEFAULT_OPTIONS.checkExternalServices,

      includeDetails:
        config.health.includeDetails ??
        DEFAULT_OPTIONS.includeDetails,

      memoryWarningPercent:
        config.performance.memoryWarningPercent,

      memoryCriticalPercent:
        config.performance.memoryCriticalPercent,

      ...options,
    });

    if (
      !Number.isFinite(this.options.timeoutMs) ||
      this.options.timeoutMs <= 0
    ) {
      throw new RangeError(
        'Health-check timeout must be positive.'
      );
    }

    this.checks = new Map();
    this.history = [];

    this.startedAt = new Date().toISOString();

    this.dependencies = {
      database: null,
      cache: null,
      externalServices: null,
    };
  }

  /**
   * Register a custom health check.
   */
  registerCheck(name, callback, options = {}) {
    if (
      typeof name !== 'string' ||
      !/^[a-zA-Z][a-zA-Z0-9_.-]{0,99}$/.test(name)
    ) {
      throw new TypeError('Invalid health check name.');
    }

    if (typeof callback !== 'function') {
      throw new TypeError(
        'Health check callback must be a function.'
      );
    }

    this.checks.set(name, {
      callback,
      critical: options.critical !== false,
      timeoutMs: options.timeoutMs || this.options.timeoutMs,
      enabled: options.enabled !== false,
    });

    return this;
  }

  /**
   * Remove a registered health check.
   */
  unregisterCheck(name) {
    return this.checks.delete(name);
  }

  /**
   * Configure database connectivity.
   *
   * The callback must perform a lightweight connectivity check.
   */
  setDatabaseCheck(callback) {
    this.validateDependencyCallback(callback);
    this.dependencies.database = callback;
    return this;
  }

  /**
   * Configure cache connectivity.
   */
  setCacheCheck(callback) {
    this.validateDependencyCallback(callback);
    this.dependencies.cache = callback;
    return this;
  }

  /**
   * Configure external service checks.
   */
  setExternalServicesCheck(callback) {
    this.validateDependencyCallback(callback);
    this.dependencies.externalServices = callback;
    return this;
  }

  /**
   * Validate a dependency callback.
   */
  validateDependencyCallback(callback) {
    if (typeof callback !== 'function') {
      throw new TypeError(
        'Dependency health check must be a function.'
      );
    }
  }

  /**
   * Execute an individual check.
   */
  async runCheck(name, callback, options = {}) {
    const startedAt = Date.now();

    try {
      const result = await withTimeout(
        callback,
        options.timeoutMs || this.options.timeoutMs,
        name
      );

      const normalized = normalizeCheckResult(result);

      return {
        name,
        ...normalized,
        critical: options.critical !== false,
        durationMs: Date.now() - startedAt,
      };
    } catch (error) {
      return {
        name,
        status: HEALTH_CHECK_STATUS.DOWN,
        critical: options.critical !== false,
        durationMs: Date.now() - startedAt,
        ...(this.options.includeDetails
          ? {
              error: error instanceof Error
                ? error.message.slice(0, 300)
                : 'Unknown health-check error',
            }
          : {}),
      };
    }
  }

  /**
   * Built-in application check.
   */
  async checkApplication() {
    return {
      status: HEALTH_CHECK_STATUS.UP,
      details: {
        nodeVersion: process.version,
        processUptimeSeconds: getProcessUptime(),
        systemUptimeSeconds: getSystemUptime(),
        environment: process.env.NODE_ENV || 'development',
      },
    };
  }

  /**
   * Built-in memory check.
   */
  async checkMemory() {
    const memory = getMemoryUsage();

    let status = HEALTH_CHECK_STATUS.UP;

    if (
      memory.rssPercent >=
      this.options.memoryCriticalPercent
    ) {
      status = HEALTH_CHECK_STATUS.DOWN;
    } else if (
      memory.rssPercent >=
      this.options.memoryWarningPercent
    ) {
      status = HEALTH_CHECK_STATUS.DEGRADED;
    }

    return {
      status,
      details: memory,
    };
  }

  /**
   * Run configured dependency checks.
   */
  async checkDependencies() {
    const config = getMonitoringConfig();

    const tasks = [];

    if (this.options.checkDatabase) {
      if (this.dependencies.database) {
        tasks.push(
          this.runCheck(
            HEALTH_CHECKS.DATABASE,
            this.dependencies.database
          )
        );
      } else {
        tasks.push(
          Promise.resolve({
            name: HEALTH_CHECKS.DATABASE,
            status: HEALTH_CHECK_STATUS.SKIPPED,
            critical: true,
            reason: 'database_check_not_configured',
          })
        );
      }
    }

    if (this.options.checkCache) {
      if (this.dependencies.cache) {
        tasks.push(
          this.runCheck(
            HEALTH_CHECKS.CACHE,
            this.dependencies.cache,
            { critical: false }
          )
        );
      } else {
        tasks.push(
          Promise.resolve({
            name: HEALTH_CHECKS.CACHE,
            status: HEALTH_CHECK_STATUS.SKIPPED,
            critical: false,
            reason: 'cache_check_not_configured',
          })
        );
      }
    }

    if (this.options.checkExternalServices) {
      if (this.dependencies.externalServices) {
        tasks.push(
          this.runCheck(
            HEALTH_CHECKS.EXTERNAL_SERVICES,
            this.dependencies.externalServices,
            { critical: false }
          )
        );
      } else {
        tasks.push(
          Promise.resolve({
            name: HEALTH_CHECKS.EXTERNAL_SERVICES,
            status: HEALTH_CHECK_STATUS.SKIPPED,
            critical: false,
            reason: 'external_check_not_configured',
          })
        );
      }
    }

    return Promise.all(tasks);
  }

  /**
   * Execute all registered custom checks.
   */
  async checkCustom() {
    const tasks = [];

    for (const [name, config] of this.checks) {
      if (!config.enabled) {
        continue;
      }

      tasks.push(
        this.runCheck(
          name,
          config.callback,
          {
            critical: config.critical,
            timeoutMs: config.timeoutMs,
          }
        )
      );
    }

    return Promise.all(tasks);
  }

  /**
   * Determine overall status.
   */
  aggregateStatus(results) {
    const failedCritical = results.some(
      (result) =>
        result.status === HEALTH_CHECK_STATUS.DOWN &&
        result.critical
    );

    if (failedCritical) {
      return HEALTH_STATUS.UNHEALTHY;
    }

    const degraded = results.some(
      (result) =>
        result.status === HEALTH_CHECK_STATUS.DEGRADED ||
        (
          result.status === HEALTH_CHECK_STATUS.DOWN &&
          !result.critical
        )
    );

    if (degraded) {
      return HEALTH_STATUS.DEGRADED;
    }

    return HEALTH_STATUS.HEALTHY;
  }

  /**
   * Run a complete health assessment.
   */
  async check() {
    const startedAt = Date.now();

    const builtInChecks = await Promise.all([
      this.runCheck(
        HEALTH_CHECKS.APPLICATION,
        () => this.checkApplication()
      ),

      this.runCheck(
        HEALTH_CHECKS.MEMORY,
        () => this.checkMemory(),
        { critical: false }
      ),
    ]);

    const [dependencies, custom] = await Promise.all([
      this.checkDependencies(),
      this.checkCustom(),
    ]);

    const results = [
      ...builtInChecks,
      ...dependencies,
      ...custom,
    ];

    const status = this.aggregateStatus(results);

    const report = {
      status,
      service: 'medorbits-global',
      version: HEALTH_VERSION,
      timestamp: new Date().toISOString(),
      uptimeSeconds: getProcessUptime(),
      durationMs: Date.now() - startedAt,
      checks: results,
    };

    this.record(report);

    return report;
  }

  /**
   * Liveness check.
   *
   * Determines whether the process is alive.
   * Does not depend on database or external services.
   */
  async liveness() {
    return {
      status: HEALTH_STATUS.HEALTHY,
      service: 'medorbits-global',
      timestamp: new Date().toISOString(),
      uptimeSeconds: getProcessUptime(),
    };
  }

  /**
   * Readiness check.
   *
   * Determines whether the application can accept traffic.
   */
  async readiness() {
    const report = await this.check();

    return {
      ...report,
      status: report.status === HEALTH_STATUS.HEALTHY
        ? HEALTH_STATUS.HEALTHY
        : HEALTH_STATUS.UNHEALTHY,
    };
  }

  /**
   * Startup check.
   */
  async startup() {
    return this.readiness();
  }

  /**
   * Record health history.
   */
  record(report) {
    this.history.push({
      status: report.status,
      timestamp: report.timestamp,
      durationMs: report.durationMs,
    });

    if (
      this.history.length >
      this.options.historyLimit
    ) {
      this.history.splice(
        0,
        this.history.length - this.options.historyLimit
      );
    }
  }

  /**
   * Return recent health history.
   */
  getHistory(limit = 50) {
    const safeLimit = Math.max(
      1,
      Math.min(
        Number(limit) || 50,
        this.options.historyLimit
      )
    );

    return this.history.slice(-safeLimit).map(
      (entry) => ({ ...entry })
    );
  }

  /**
   * Return health monitor metadata.
   */
  getStatus() {
    return {
      version: HEALTH_VERSION,
      startedAt: this.startedAt,
      uptimeSeconds: getProcessUptime(),
      registeredChecks: this.checks.size,
      databaseConfigured: Boolean(this.dependencies.database),
      cacheConfigured: Boolean(this.dependencies.cache),
      externalServicesConfigured: Boolean(
        this.dependencies.externalServices
      ),
      historyEntries: this.history.length,
    };
  }

  /**
   * Clear health history.
   */
  clearHistory() {
    this.history.length = 0;
  }
}

/**
 * Singleton health monitor.
 */
let healthMonitor;

/**
 * Get the shared health monitor.
 */
export function getHealthMonitor(options) {
  if (!healthMonitor) {
    healthMonitor = new HealthMonitor(options);
  }

  return healthMonitor;
}

/**
 * Register a custom health check.
 */
export function registerHealthCheck(name, callback, options) {
  return getHealthMonitor().registerCheck(
    name,
    callback,
    options
  );
}

/**
 * Perform full health assessment.
 */
export async function checkHealth() {
  return getHealthMonitor().check();
}

/**
 * Perform liveness assessment.
 */
export async function checkLiveness() {
  return getHealthMonitor().liveness();
}

/**
 * Perform readiness assessment.
 */
export async function checkReadiness() {
  return getHealthMonitor().readiness();
}

/**
 * Express response helper.
 */
function sendHealthResponse(res, report, options = {}) {
  const healthy = report.status === HEALTH_STATUS.HEALTHY;

  const statusCode = healthy
    ? 200
    : 503;

  const safeReport = options.includeDetails
    ? report
    : {
        status: report.status,
        service: report.service,
        version: report.version,
        timestamp: report.timestamp,
        uptimeSeconds: report.uptimeSeconds,
      };

  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');

  return res.status(statusCode).json(safeReport);
}

/**
 * Express-compatible full health handler.
 */
export function healthHandler(req, res, next) {
  Promise.resolve()
    .then(() => getHealthMonitor().check())
    .then((report) => {
      const config = getMonitoringConfig();

      return sendHealthResponse(res, report, {
        includeDetails:
          config.health.includeDetails &&
          process.env.NODE_ENV !== 'production',
      });
    })
    .catch((error) => {
      if (typeof next === 'function') {
        return next(error);
      }

      return res.status(503).json({
        status: HEALTH_STATUS.UNHEALTHY,
        error: 'Health assessment failed.',
      });
    });
}

/**
 * Express-compatible liveness handler.
 */
export function livenessHandler(req, res) {
  return getHealthMonitor()
    .liveness()
    .then((report) => {
      res.set('Cache-Control', 'no-store');

      return res.status(200).json(report);
    });
}

/**
 * Express-compatible readiness handler.
 */
export function readinessHandler(req, res, next) {
  Promise.resolve()
    .then(() => getHealthMonitor().readiness())
    .then((report) => {
      const healthy = report.status === HEALTH_STATUS.HEALTHY;

      res.set('Cache-Control', 'no-store');

      return res.status(healthy ? 200 : 503).json({
        status: report.status,
        service: report.service,
        timestamp: report.timestamp,
      });
    })
    .catch((error) => {
      if (typeof next === 'function') {
        return next(error);
      }

      return res.status(503).json({
        status: HEALTH_STATUS.UNHEALTHY,
      });
    });
}

/**
 * Express-compatible startup handler.
 */
export function startupHandler(req, res, next) {
  return readinessHandler(req, res, next);
}

/**
 * Reset the singleton.
 *
 * Intended for automated tests.
 */
export function resetHealthMonitor() {
  healthMonitor?.clearHistory();
  healthMonitor = undefined;
}

/**
 * Default export.
 */
export default getHealthMonitor;
