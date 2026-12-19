'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * MONITORING MODULE -- CENTRAL ENTRY POINT
 * =============================================================================
 *
 * File: /monitoring/index.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Central export and initialization layer for application monitoring.
 *
 * Responsibilities:
 *   - Monitoring initialization.
 *   - Health monitoring.
 *   - Alert management.
 *   - Configuration access.
 *   - Express health route registration.
 *   - Dependency health-check registration.
 *   - Graceful monitoring shutdown.
 *
 * Architecture:
 *   monitoring/
 *   ├── config.js
 *   ├── alerts.js
 *   ├── health.js
 *   └── index.js
 *
 * Dependencies:
 *   - Node.js built-in modules.
 *   - Existing MedOrbits database and cache clients.
 *
 * Security:
 *   - No credentials are hardcoded.
 *   - Sensitive monitoring details are not exposed publicly.
 *   - Metrics and administrative endpoints require separate authorization.
 *
 * =============================================================================
 */

import {
  getMonitoringConfig,
  getMonitoringStatus,
  getSafeMonitoringConfig,
  validateMonitoringConfig,
  resetMonitoringConfig,
  MONITORING_CONFIG_VERSION,
} from './config.js';

import {
  AlertManager,
  ALERT_SEVERITY,
  ALERT_STATUS,
  ALERT_TYPES,
  getAlertManager,
  createAlert,
  evaluateAlertMetric,
  resetAlertManager,
  ALERTS_VERSION,
} from './alerts.js';

import {
  HealthMonitor,
  HEALTH_STATUS,
  HEALTH_CHECK_STATUS,
  HEALTH_CHECKS,
  getHealthMonitor,
  registerHealthCheck,
  checkHealth,
  checkLiveness,
  checkReadiness,
  healthHandler,
  livenessHandler,
  readinessHandler,
  startupHandler,
  resetHealthMonitor,
  HEALTH_VERSION,
} from './health.js';

export const MONITORING_VERSION = '3.2.2';

export const MONITORING_STATUS = Object.freeze({
  UNINITIALIZED: 'uninitialized',
  INITIALIZING: 'initializing',
  READY: 'ready',
  DEGRADED: 'degraded',
  DISABLED: 'disabled',
  FAILED: 'failed',
  STOPPED: 'stopped',
});

let initializationPromise = null;
let initializationStatus = MONITORING_STATUS.UNINITIALIZED;
let shutdownPromise = null;

/**
 * Registered application dependency checks.
 */
const dependencyRegistrations = new Map();

/**
 * Validate the monitoring configuration.
 */
export function validateMonitoring() {
  const config = getMonitoringConfig();

  return validateMonitoringConfig(config);
}

/**
 * Return monitoring module status.
 */
export function getMonitoringModuleStatus() {
  return {
    version: MONITORING_VERSION,
    status: initializationStatus,
    initialized: initializationStatus === MONITORING_STATUS.READY,
    configuration: getMonitoringStatus(),
    dependencies: Array.from(
      dependencyRegistrations.keys()
    ),
  };
}

/**
 * Register a database health check.
 *
 * The callback must use the application's initialized database client.
 */
export function registerDatabaseHealthCheck(callback) {
  getHealthMonitor().setDatabaseCheck(callback);

  dependencyRegistrations.set('database', {
    registeredAt: new Date().toISOString(),
  });
}

/**
 * Register a cache health check.
 */
export function registerCacheHealthCheck(callback) {
  getHealthMonitor().setCacheCheck(callback);

  dependencyRegistrations.set('cache', {
    registeredAt: new Date().toISOString(),
  });
}

/**
 * Register an external services health check.
 */
export function registerExternalServicesHealthCheck(callback) {
  getHealthMonitor().setExternalServicesCheck(callback);

  dependencyRegistrations.set('externalServices', {
    registeredAt: new Date().toISOString(),
  });
}

/**
 * Register a custom health check.
 */
export function registerMonitoringCheck(
  name,
  callback,
  options = {}
) {
  getHealthMonitor().registerCheck(
    name,
    callback,
    options
  );

  dependencyRegistrations.set(name, {
    registeredAt: new Date().toISOString(),
  });
}

/**
 * Initialize monitoring services.
 *
 * Initialization is idempotent: repeated calls share one promise.
 */
export function initializeMonitoring(options = {}) {
  if (initializationPromise) {
    return initializationPromise;
  }

  initializationStatus = MONITORING_STATUS.INITIALIZING;

  initializationPromise = (async () => {
    try {
      const config = getMonitoringConfig();

      const validation = validateMonitoringConfig(config);

      if (!validation.valid) {
        throw new Error(
          `Monitoring configuration invalid: ${validation.errors.join('; ')}`
        );
      }

      if (!config.enabled) {
        initializationStatus = MONITORING_STATUS.DISABLED;

        return {
          success: true,
          status: initializationStatus,
          version: MONITORING_VERSION,
        };
      }

      const health = getHealthMonitor(
        options.health || {}
      );

      const alerts = getAlertManager(
        options.alerts || {}
      );

      initializationStatus = MONITORING_STATUS.READY;

      return {
        success: true,
        status: initializationStatus,
        version: MONITORING_VERSION,
        healthEnabled: Boolean(health),
        alertsEnabled: alerts.enabled,
        configuration: getSafeMonitoringConfig(config),
      };
    } catch (error) {
      initializationStatus = MONITORING_STATUS.FAILED;
      initializationPromise = null;

      throw error;
    }
  })();

  return initializationPromise;
}

/**
 * Perform a complete monitoring health assessment.
 */
export async function getSystemHealth() {
  const config = getMonitoringConfig();

  if (!config.enabled) {
    return {
      status: HEALTH_STATUS.HEALTHY,
      monitoring: MONITORING_STATUS.DISABLED,
      timestamp: new Date().toISOString(),
    };
  }

  return checkHealth();
}

/**
 * Return liveness status.
 */
export async function getSystemLiveness() {
  return checkLiveness();
}

/**
 * Return readiness status.
 */
export async function getSystemReadiness() {
  return checkReadiness();
}

/**
 * Register Express health routes.
 *
 * The caller supplies an existing Express router.
 * This function does not create or mount a new router.
 */
export function registerHealthRoutes(router, options = {}) {
  if (
    !router ||
    typeof router.get !== 'function'
  ) {
    throw new TypeError(
      'A valid Express router is required.'
    );
  }

  const config = getMonitoringConfig();

  if (!config.enabled || !config.health.enabled) {
    return router;
  }

  const routes = [
    {
      path: options.healthPath || config.health.path,
      handler: healthHandler,
      enabled: config.endpoints.exposeHealth,
    },
    {
      path: options.livenessPath || config.health.livenessPath,
      handler: livenessHandler,
      enabled: config.endpoints.exposeLiveness,
    },
    {
      path: options.readinessPath || config.health.readinessPath,
      handler: readinessHandler,
      enabled: config.endpoints.exposeReadiness,
    },
    {
      path: options.startupPath || config.health.startupPath,
      handler: startupHandler,
      enabled: true,
    },
  ];

  const registered = new Set();

  for (const route of routes) {
    if (!route.enabled) {
      continue;
    }

    if (registered.has(route.path)) {
      throw new Error(
        `Duplicate monitoring route: ${route.path}`
      );
    }

    registered.add(route.path);

    router.get(route.path, route.handler);
  }

  return router;
}

/**
 * Create an application monitoring summary.
 */
export function getMonitoringSummary() {
  const config = getMonitoringConfig();

  return {
    version: MONITORING_VERSION,
    status: initializationStatus,
    timestamp: new Date().toISOString(),

    features: getMonitoringStatus(),

    health: getHealthMonitor().getStatus(),

    alerts: getAlertManager().getStats(),

    environment: config.environment,

    service: {
      name: config.service.name,
      version: config.service.version,
    },
  };
}

/**
 * Gracefully stop monitoring.
 *
 * Does not terminate the application process.
 */
export function shutdownMonitoring() {
  if (shutdownPromise) {
    return shutdownPromise;
  }

  shutdownPromise = (async () => {
    try {
      initializationStatus = MONITORING_STATUS.STOPPED;

      // Alert and health managers use in-memory state.
      // No external connections or background workers are
      // started by this module.

      return {
        success: true,
        status: initializationStatus,
        timestamp: new Date().toISOString(),
      };
    } finally {
      shutdownPromise = null;
    }
  })();

  return shutdownPromise;
}

/**
 * Reset monitoring singletons.
 *
 * Intended for automated tests and controlled reinitialization.
 */
export function resetMonitoring() {
  resetAlertManager();
  resetHealthMonitor();
  resetMonitoringConfig();

  dependencyRegistrations.clear();

  initializationPromise = null;
  shutdownPromise = null;

  initializationStatus = MONITORING_STATUS.UNINITIALIZED;
}

/**
 * Central monitoring module exports.
 */
export {
  // Configuration
  getMonitoringConfig,
  getMonitoringStatus,
  getSafeMonitoringConfig,
  validateMonitoringConfig,
  resetMonitoringConfig,
  MONITORING_CONFIG_VERSION,

  // Alert management
  AlertManager,
  ALERT_SEVERITY,
  ALERT_STATUS,
  ALERT_TYPES,
  getAlertManager,
  createAlert,
  evaluateAlertMetric,
  resetAlertManager,
  ALERTS_VERSION,

  // Health monitoring
  HealthMonitor,
  HEALTH_STATUS,
  HEALTH_CHECK_STATUS,
  HEALTH_CHECKS,
  getHealthMonitor,
  registerHealthCheck,
  checkHealth,
  checkLiveness,
  checkReadiness,
  healthHandler,
  livenessHandler,
  readinessHandler,
  startupHandler,
  resetHealthMonitor,
  HEALTH_VERSION,
};

/**
 * Default export.
 */
export default Object.freeze({
  version: MONITORING_VERSION,
  initialize: initializeMonitoring,
  shutdown: shutdownMonitoring,
  reset: resetMonitoring,
  status: getMonitoringModuleStatus,
  summary: getMonitoringSummary,
  health: getSystemHealth,
  liveness: getSystemLiveness,
  readiness: getSystemReadiness,
  registerHealthRoutes,
  registerDatabaseHealthCheck,
  registerCacheHealthCheck,
  registerExternalServicesHealthCheck,
  registerCheck: registerMonitoringCheck,
  createAlert,
  evaluateAlertMetric,
});
