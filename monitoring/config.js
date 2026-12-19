'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * MONITORING CONFIGURATION
 * =============================================================================
 *
 * File: /monitoring/config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Central configuration for application monitoring and observability.
 *
 * Responsibilities:
 *   - Monitoring feature flags.
 *   - Health-check configuration.
 *   - Metrics collection.
 *   - Application logging.
 *   - Distributed tracing.
 *   - Performance thresholds.
 *   - Alert configuration.
 *   - Monitoring data retention.
 *
 * Security:
 *   - No credentials are hardcoded.
 *   - Sensitive values are excluded from safe configuration.
 *   - Monitoring integrations must be explicitly enabled.
 *
 * Module: ES Modules
 * =============================================================================
 */

const CONFIG_VERSION = '3.2.2';

const TRUE_VALUES = new Set(['true', '1', 'yes', 'on']);
const FALSE_VALUES = new Set(['false', '0', 'no', 'off']);

const DEFAULTS = Object.freeze({
  enabled: true,

  environment: 'development',

  service: {
    name: 'medorbits-global',
    version: CONFIG_VERSION,
    namespace: 'medorbits',
  },

  health: {
    enabled: true,
    path: '/health',
    readinessPath: '/health/ready',
    livenessPath: '/health/live',
    startupPath: '/health/startup',
    timeoutMs: 5000,
    includeDetails: false,
    checkDatabase: true,
    checkCache: true,
    checkExternalServices: false,
  },

  metrics: {
    enabled: true,
    path: '/metrics',
    collectDefaultMetrics: true,
    requestDuration: true,
    requestCount: true,
    responseStatus: true,
    activeRequests: true,
    eventLoopLag: true,
    memoryUsage: true,
    cpuUsage: true,
    databaseMetrics: true,
    cacheMetrics: true,
    prefix: 'medorbits_',
    intervalMs: 15000,
  },

  logging: {
    enabled: true,
    level: 'info',
    format: 'json',
    timestamp: true,
    includeRequestId: true,
    includeCorrelationId: true,
    includeUserId: false,
    includeIpAddress: false,
    includeStackTrace: false,
    redactSensitiveData: true,
    logRequests: true,
    logResponses: false,
    logErrors: true,
    logPerformance: true,
  },

  tracing: {
    enabled: false,
    samplingRate: 0.1,
    captureHttpRequests: true,
    captureDatabaseQueries: false,
    captureExternalRequests: true,
    propagateTraceContext: true,
  },

  performance: {
    requestWarningMs: 1000,
    requestCriticalMs: 5000,
    databaseWarningMs: 500,
    databaseCriticalMs: 2000,
    eventLoopWarningMs: 100,
    eventLoopCriticalMs: 500,
    memoryWarningPercent: 80,
    memoryCriticalPercent: 95,
    cpuWarningPercent: 80,
    cpuCriticalPercent: 95,
  },

  alerts: {
    enabled: false,
    errorRateWarningPercent: 5,
    errorRateCriticalPercent: 10,
    responseTimeWarningMs: 1000,
    responseTimeCriticalMs: 5000,
    availabilityWarningPercent: 99,
    availabilityCriticalPercent: 95,
    cooldownMs: 300000,
  },

  retention: {
    enabled: true,
    logsDays: 30,
    metricsDays: 90,
    tracesDays: 7,
    auditLogsDays: 365,
    cleanupIntervalMs: 86400000,
  },

  privacy: {
    collectPersonalData: false,
    collectSensitiveData: false,
    collectRequestBodies: false,
    collectResponseBodies: false,
    redactAuthorization: true,
    redactCookies: true,
    redactPasswords: true,
    redactTokens: true,
    redactApiKeys: true,
    redactPersonalIdentifiers: true,
  },

  endpoints: {
    exposeHealth: true,
    exposeReadiness: true,
    exposeLiveness: true,
    exposeMetrics: false,
    requireMetricsAuthentication: true,
  },

  integrations: {
    prometheus: {
      enabled: false,
      endpoint: null,
    },

    opentelemetry: {
      enabled: false,
      endpoint: null,
      serviceName: 'medorbits-global',
    },

    sentry: {
      enabled: false,
      dsn: null,
      environment: null,
      tracesSampleRate: 0.1,
    },

    externalMonitoring: {
      enabled: false,
      endpoint: null,
    },
  },
});

/**
 * Convert environment values to booleans.
 */
function parseBoolean(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();

  if (TRUE_VALUES.has(normalized)) {
    return true;
  }

  if (FALSE_VALUES.has(normalized)) {
    return false;
  }

  throw new TypeError(
    `Invalid boolean environment value: ${value}`
  );
}

/**
 * Parse a positive finite number.
 */
function parseNumber(value, fallback, name) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new TypeError(
      `Invalid numeric configuration: ${name}`
    );
  }

  return parsed;
}

/**
 * Parse a bounded number.
 */
function parseBoundedNumber(
  value,
  fallback,
  name,
  minimum,
  maximum
) {
  const parsed = parseNumber(value, fallback, name);

  if (parsed < minimum || parsed > maximum) {
    throw new RangeError(
      `${name} must be between ${minimum} and ${maximum}.`
    );
  }

  return parsed;
}

/**
 * Safely read a string environment variable.
 */
function parseString(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return String(value).trim();
}

/**
 * Deep clone configuration values.
 */
function clone(value) {
  if (Array.isArray(value)) {
    return value.map(clone);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        clone(item),
      ])
    );
  }

  return value;
}

/**
 * Deep merge plain configuration objects.
 */
function deepMerge(target, source) {
  const result = clone(target);

  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return result;
  }

  for (const [key, value] of Object.entries(source)) {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      result[key] = deepMerge(
        result[key] &&
          typeof result[key] === 'object' &&
          !Array.isArray(result[key])
          ? result[key]
          : {},
        value
      );
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Deep-freeze configuration objects.
 */
function deepFreeze(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  Object.freeze(value);

  for (const child of Object.values(value)) {
    deepFreeze(child);
  }

  return value;
}

/**
 * Read monitoring configuration from environment variables.
 *
 * Environment values override defaults.
 */
export function getMonitoringEnvironmentConfig(env = process.env) {
  return {
    enabled: parseBoolean(
      env.MONITORING_ENABLED,
      DEFAULTS.enabled
    ),

    environment: parseString(
      env.NODE_ENV,
      DEFAULTS.environment
    ),

    service: {
      name: parseString(
        env.MONITORING_SERVICE_NAME,
        DEFAULTS.service.name
      ),

      version: parseString(
        env.APP_VERSION,
        DEFAULTS.service.version
      ),

      namespace: parseString(
        env.MONITORING_NAMESPACE,
        DEFAULTS.service.namespace
      ),
    },

    health: {
      enabled: parseBoolean(
        env.HEALTH_CHECK_ENABLED,
        DEFAULTS.health.enabled
      ),

      timeoutMs: parseNumber(
        env.HEALTH_CHECK_TIMEOUT_MS,
        DEFAULTS.health.timeoutMs,
        'HEALTH_CHECK_TIMEOUT_MS'
      ),
    },

    metrics: {
      enabled: parseBoolean(
        env.METRICS_ENABLED,
        DEFAULTS.metrics.enabled
      ),

      intervalMs: parseNumber(
        env.METRICS_INTERVAL_MS,
        DEFAULTS.metrics.intervalMs,
        'METRICS_INTERVAL_MS'
      ),

      prefix: parseString(
        env.METRICS_PREFIX,
        DEFAULTS.metrics.prefix
      ),
    },

    logging: {
      enabled: parseBoolean(
        env.MONITORING_LOGGING_ENABLED,
        DEFAULTS.logging.enabled
      ),

      level: parseString(
        env.LOG_LEVEL,
        DEFAULTS.logging.level
      ),
    },

    tracing: {
      enabled: parseBoolean(
        env.TRACING_ENABLED,
        DEFAULTS.tracing.enabled
      ),

      samplingRate: parseBoundedNumber(
        env.TRACING_SAMPLING_RATE,
        DEFAULTS.tracing.samplingRate,
        'TRACING_SAMPLING_RATE',
        0,
        1
      ),
    },

    alerts: {
      enabled: parseBoolean(
        env.MONITORING_ALERTS_ENABLED,
        DEFAULTS.alerts.enabled
      ),
    },

    endpoints: {
      exposeMetrics: parseBoolean(
        env.EXPOSE_METRICS_ENDPOINT,
        DEFAULTS.endpoints.exposeMetrics
      ),
    },
  };
}

/**
 * Validate monitoring configuration.
 */
export function validateMonitoringConfig(config) {
  const errors = [];

  if (!config || typeof config !== 'object') {
    return {
      valid: false,
      errors: ['Monitoring configuration must be an object.'],
    };
  }

  const requiredSections = [
    'service',
    'health',
    'metrics',
    'logging',
    'tracing',
    'performance',
    'alerts',
    'retention',
    'privacy',
    'endpoints',
    'integrations',
  ];

  for (const section of requiredSections) {
    if (
      !config[section] ||
      typeof config[section] !== 'object'
    ) {
      errors.push(`Missing or invalid section: ${section}`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  if (
    typeof config.service.name !== 'string' ||
    !config.service.name.trim()
  ) {
    errors.push('Service name is required.');
  }

  if (
    typeof config.metrics.prefix !== 'string' ||
    !/^[a-zA-Z_:][a-zA-Z0-9_:]*$/.test(config.metrics.prefix)
  ) {
    errors.push('Metrics prefix contains invalid characters.');
  }

  if (
    !Number.isFinite(config.metrics.intervalMs) ||
    config.metrics.intervalMs <= 0
  ) {
    errors.push('Metrics interval must be positive.');
  }

  if (
    !Number.isFinite(config.health.timeoutMs) ||
    config.health.timeoutMs <= 0
  ) {
    errors.push('Health-check timeout must be positive.');
  }

  if (
    !Number.isFinite(config.tracing.samplingRate) ||
    config.tracing.samplingRate < 0 ||
    config.tracing.samplingRate > 1
  ) {
    errors.push('Tracing sampling rate must be between 0 and 1.');
  }

  if (
    config.performance.requestWarningMs >
    config.performance.requestCriticalMs
  ) {
    errors.push('Request warning threshold must not exceed critical threshold.');
  }

  if (
    config.performance.memoryWarningPercent >
    config.performance.memoryCriticalPercent
  ) {
    errors.push('Memory warning threshold must not exceed critical threshold.');
  }

  if (
    config.performance.cpuWarningPercent >
    config.performance.cpuCriticalPercent
  ) {
    errors.push('CPU warning threshold must not exceed critical threshold.');
  }

  for (const [name, integration] of Object.entries(
    config.integrations
  )) {
    if (integration.enabled && integration.endpoint) {
      try {
        const url = new URL(integration.endpoint);

        if (!['http:', 'https:'].includes(url.protocol)) {
          errors.push(`${name} endpoint must use HTTP or HTTPS.`);
        }
      } catch {
        errors.push(`${name} endpoint is not a valid URL.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Create a monitoring configuration.
 */
export function createMonitoringConfig(overrides = {}) {
  const environmentConfig = getMonitoringEnvironmentConfig();

  const config = deepMerge(
    deepMerge(DEFAULTS, environmentConfig),
    overrides
  );

  const validation = validateMonitoringConfig(config);

  if (!validation.valid) {
    throw new Error(
      `Invalid monitoring configuration: ${validation.errors.join('; ')}`
    );
  }

  return deepFreeze(config);
}

/**
 * Return safe configuration for diagnostics.
 *
 * Never expose integration DSNs or private endpoints.
 */
export function getSafeMonitoringConfig(config = getMonitoringConfig()) {
  return {
    version: CONFIG_VERSION,
    enabled: config.enabled,
    environment: config.environment,
    service: clone(config.service),

    health: {
      enabled: config.health.enabled,
      path: config.health.path,
      readinessPath: config.health.readinessPath,
      livenessPath: config.health.livenessPath,
      timeoutMs: config.health.timeoutMs,
    },

    metrics: {
      enabled: config.metrics.enabled,
      path: config.metrics.path,
      intervalMs: config.metrics.intervalMs,
      prefix: config.metrics.prefix,
    },

    logging: {
      enabled: config.logging.enabled,
      level: config.logging.level,
      format: config.logging.format,
      redactSensitiveData: config.logging.redactSensitiveData,
    },

    tracing: {
      enabled: config.tracing.enabled,
      samplingRate: config.tracing.samplingRate,
    },

    alerts: {
      enabled: config.alerts.enabled,
    },

    endpoints: {
      exposeHealth: config.endpoints.exposeHealth,
      exposeReadiness: config.endpoints.exposeReadiness,
      exposeLiveness: config.endpoints.exposeLiveness,
      exposeMetrics: config.endpoints.exposeMetrics,
      requireMetricsAuthentication:
        config.endpoints.requireMetricsAuthentication,
    },

    integrations: Object.fromEntries(
      Object.entries(config.integrations).map(([name, integration]) => [
        name,
        { enabled: integration.enabled },
      ])
    ),
  };
}

/**
 * Monitoring configuration singleton.
 */
let monitoringConfig;

/**
 * Get the active monitoring configuration.
 */
export function getMonitoringConfig() {
  if (!monitoringConfig) {
    monitoringConfig = createMonitoringConfig();
  }

  return monitoringConfig;
}

/**
 * Return monitoring feature status.
 */
export function getMonitoringStatus() {
  const config = getMonitoringConfig();

  return {
    enabled: config.enabled,
    healthEnabled: config.enabled && config.health.enabled,
    metricsEnabled: config.enabled && config.metrics.enabled,
    loggingEnabled: config.enabled && config.logging.enabled,
    tracingEnabled: config.enabled && config.tracing.enabled,
    alertsEnabled: config.enabled && config.alerts.enabled,
  };
}

/**
 * Check whether a monitoring feature is enabled.
 */
export function isMonitoringFeatureEnabled(feature) {
  const config = getMonitoringConfig();

  if (!config.enabled || typeof feature !== 'string') {
    return false;
  }

  const features = {
    health: config.health.enabled,
    metrics: config.metrics.enabled,
    logging: config.logging.enabled,
    tracing: config.tracing.enabled,
    alerts: config.alerts.enabled,
  };

  return features[feature] === true;
}

/**
 * Reset singleton.
 *
 * Intended for automated tests and controlled reconfiguration.
 */
export function resetMonitoringConfig() {
  monitoringConfig = undefined;
}

/**
 * Default monitoring configuration.
 */
export const MONITORING_CONFIG_DEFAULTS = deepFreeze(
  clone(DEFAULTS)
);

export const MONITORING_CONFIG_VERSION = CONFIG_VERSION;

/**
 * Default export.
 */
export default getMonitoringConfig;
