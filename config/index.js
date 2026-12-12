/**
 * MedOrbits -- Central Configuration Entry Point
 * File: /config/index.js
 * Version: 3.1.0
 *
 * Purpose:
 * - Centralize configuration exports.
 * - Expose validated runtime environment.
 * - Expose immutable application constants.
 * - Provide configuration helper functions.
 * - Maintain consistent imports across modules.
 *
 * Requirements:
 * - Node.js >= 22
 * - ES Modules
 *
 * Dependencies:
 * - ./environment.js
 * - ./constants.js
 *
 * Security:
 * - Never expose secrets through public API responses.
 * - Environment values are validated before export.
 * - No credentials are defined in this file.
 */

// ============================================================
// RUNTIME ENVIRONMENT
// ============================================================

import environment from "./environment.js";

// ============================================================
// APPLICATION CONSTANTS
// ============================================================

import constants from "./constants.js";

// ============================================================
// NAMED CONFIGURATION EXPORTS
// ============================================================

export {
  environment,
  constants,
};

// ============================================================
// ENVIRONMENT CONFIGURATION EXPORTS
// ============================================================

export {
  loadEnvironment,
  getEnvironmentConfig,
  EnvironmentConfigurationError,
} from "./environment.js";

// ============================================================
// APPLICATION CONSTANT EXPORTS
// ============================================================

export * from "./constants.js";

// ============================================================
// NAMESPACE EXPORTS
// ============================================================

export * as Environment from "./environment.js";

export * as Constants from "./constants.js";

// ============================================================
// CONFIGURATION HELPERS
// ============================================================

/**
 * Get the complete validated runtime configuration.
 *
 * @returns {Readonly<object>}
 */
export function getConfig() {
  return environment;
}

/**
 * Get application constants.
 *
 * @returns {Readonly<object>}
 */
export function getConstants() {
  return constants;
}

/**
 * Check whether the application is running in production.
 *
 * @returns {boolean}
 */
export function isProductionEnvironment() {
  return environment.IS_PRODUCTION;
}

/**
 * Check whether the application is running in development.
 *
 * @returns {boolean}
 */
export function isDevelopmentEnvironment() {
  return environment.IS_DEVELOPMENT;
}

/**
 * Check whether the application is running in test mode.
 *
 * @returns {boolean}
 */
export function isTestEnvironment() {
  return environment.IS_TEST;
}

/**
 * Check whether PostgreSQL is enabled.
 *
 * @returns {boolean}
 */
export function isDatabaseEnabled() {
  return environment.DB_ENABLED;
}

/**
 * Check whether publishing is enabled.
 *
 * @returns {boolean}
 */
export function isPublishingEnabled() {
  return environment.PUBLISHING_ENABLED;
}

/**
 * Get a validated environment value.
 *
 * @param {string} key
 * @returns {unknown}
 */
export function getConfigValue(key) {
  if (
    typeof key !== "string" ||
    !key.trim()
  ) {
    throw new TypeError(
      "A valid configuration key is required.",
    );
  }

  const normalizedKey = key.trim();

  if (!Object.hasOwn(environment, normalizedKey)) {
    throw new Error(
      `Unknown configuration key: ${normalizedKey}`,
    );
  }

  return environment[normalizedKey];
}

/**
 * Get a configuration value with a fallback.
 *
 * @param {string} key
 * @param {unknown} fallback
 * @returns {unknown}
 */
export function getConfigValueOrDefault(
  key,
  fallback = undefined,
) {
  try {
    return getConfigValue(key);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("Unknown configuration key:")
    ) {
      return fallback;
    }

    throw error;
  }
}

/**
 * Get safe application metadata.
 *
 * This deliberately excludes credentials and secrets.
 *
 * @returns {Readonly<object>}
 */
export function getApplicationMetadata() {
  return Object.freeze({
    name: environment.APP_NAME,
    version: environment.APP_VERSION,
    description: environment.APP_DESCRIPTION,
    environment: environment.NODE_ENV,
    locale: environment.DEFAULT_LOCALE,
    timezone: environment.DEFAULT_TIMEZONE,
    currency: environment.DEFAULT_CURRENCY,
    country: environment.DEFAULT_COUNTRY,
    apiPrefix: environment.API_PREFIX,
  });
}

/**
 * Get safe database configuration metadata.
 *
 * Does not expose DATABASE_URL or credentials.
 *
 * @returns {Readonly<object>}
 */
export function getDatabaseConfiguration() {
  return Object.freeze({
    enabled: environment.DB_ENABLED,
    client: environment.DB_CLIENT,
    ssl: environment.DATABASE_SSL,
    sslRejectUnauthorized:
      environment.DATABASE_SSL_REJECT_UNAUTHORIZED,
    poolMin: environment.DB_POOL_MIN,
    poolMax: environment.DB_POOL_MAX,
    connectionTimeout:
      environment.DB_CONNECTION_TIMEOUT,
    idleTimeout:
      environment.DB_IDLE_TIMEOUT,
    queryTimeout:
      environment.DB_QUERY_TIMEOUT,
    statementTimeout:
      environment.DB_STATEMENT_TIMEOUT,
    healthCheckEnabled:
      environment.DB_HEALTH_CHECK_ENABLED,
    autoSync: environment.DB_AUTO_SYNC,
    autoMigrate: environment.DB_AUTO_MIGRATE,
  });
}

/**
 * Get safe publishing configuration metadata.
 *
 * Does not expose authentication secrets.
 *
 * @returns {Readonly<object>}
 */
export function getPublishingConfiguration() {
  return Object.freeze({
    enabled: environment.PUBLISHING_ENABLED,
    authenticationRequired:
      environment.PUBLISHING_REQUIRE_AUTH,
    publicReadEnabled:
      environment.PUBLISHING_ALLOW_PUBLIC_READ,
    maxBodySize:
      environment.PUBLISHING_MAX_BODY_SIZE,
    maxRevisions:
      environment.PUBLISHING_MAX_REVISIONS,
    schedulerEnabled:
      environment.PUBLISHING_SCHEDULER_ENABLED,
    schedulerInterval:
      environment.PUBLISHING_SCHEDULER_INTERVAL_MS,
    schedulerBatchSize:
      environment.PUBLISHING_SCHEDULER_BATCH_SIZE,
  });
}

// ============================================================
// DEFAULT CONFIGURATION EXPORT
// ============================================================

const config = Object.freeze({
  environment,
  constants,

  getConfig,
  getConstants,
  getConfigValue,
  getConfigValueOrDefault,

  getApplicationMetadata,
  getDatabaseConfiguration,
  getPublishingConfiguration,

  isProductionEnvironment,
  isDevelopmentEnvironment,
  isTestEnvironment,

  isDatabaseEnabled,
  isPublishingEnabled,
});

export default config;
