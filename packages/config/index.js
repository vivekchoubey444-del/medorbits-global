'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /packages/config/index.js
 * Version: 1.0.0
 * Runtime: Node.js >= 20
 *
 * PURPOSE
 *   - Provide a centralized configuration package entry point.
 *   - Expose configuration loading and resolution.
 *   - Expose environment validation and detection.
 *   - Expose database connection management.
 *   - Export shared configuration constants.
 *
 * USAGE
 *   import { loadConfig, getEnvironment } from './packages/config/index.js';
 * =============================================================================
 */

// =============================================================================
// MODULE IMPORTS
// =============================================================================

import * as constants from './constants.js';
import * as loader from './config-loader.js';
import * as resolver from './config-resolver.js';
import * as validator from './config-validator.js';
import * as environment from './environment.js';
import * as environmentSchema from './env.schema.js';
import * as database from './database.js';

// =============================================================================
// CONFIGURATION CONSTANTS
// =============================================================================

export {
  APPLICATION,
  CONFIG_FILES,
  CONFIG_DIRECTORIES,
  ENVIRONMENTS,
  SUPPORTED_ENVIRONMENTS,
  ENVIRONMENT_ALIASES,
  DATABASE_DRIVERS,
  DATABASE_DRIVER_ALIASES,
  DATABASE_DEFAULTS,
  DATABASE_ENV_KEYS,
  SERVER_DEFAULTS,
  SERVER_LIMITS,
  SECURITY_DEFAULTS,
  SECURITY_LIMITS,
  SESSION_DEFAULTS,
  JWT_DEFAULTS,
  SECURITY_ENV_KEYS,
  RATE_LIMIT_DEFAULTS,
  LOG_LEVELS,
  SUPPORTED_LOG_LEVELS,
  LOG_FORMATS,
  LOGGING_DEFAULTS,
  SENSITIVE_LOG_FIELDS,
  REDIS_DEFAULTS,
  CACHE_DEFAULTS,
  UPLOAD_DEFAULTS,
  ALLOWED_UPLOAD_MIME_TYPES,
  STORAGE_PROVIDERS,
  EMAIL_PROVIDERS,
  EMAIL_DEFAULTS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_DEFAULTS,
  PAYMENT_MODES,
  PAYMENT_PROVIDERS,
  PAYMENT_DEFAULTS,
  INTEGRATION_DEFAULTS,
  INTEGRATION_ENV_KEYS,
  FEATURE_FLAGS,
  DEFAULT_FEATURE_FLAGS,
  API_DEFAULTS,
  OBSERVABILITY_DEFAULTS,
  TEST_DEFAULTS,
  ENVIRONMENT_VARIABLES,
  CONFIG_SECURITY,
  CONFIG_CONSTANTS
} from './constants.js';

// =============================================================================
// CONFIGURATION LOADER
// =============================================================================

export {
  loadConfig,
  getEnvironmentName,
  isProduction as isConfigProduction,
  isDevelopment as isConfigDevelopment,
  isTest as isConfigTest,
  getConfigSummary
} from './config-loader.js';

// =============================================================================
// CONFIGURATION RESOLVER
// =============================================================================

export {
  ConfigResolverError,
  isPlainObject,
  cloneConfig,
  deepMergeConfig,
  normalizeEnvironmentName,
  resolveEnvironmentReferences,
  applyEnvironmentOverrides,
  normalizeDatabaseDriver,
  resolveConfig,
  deepFreezeConfig,
  configResolver
} from './config-resolver.js';

// =============================================================================
// CONFIGURATION VALIDATOR
// =============================================================================

export {
  ConfigValidationError,
  compileConfigSchema,
  validateAgainstSchema,
  validateConfig,
  assertValidConfig,
  getValidationSummary,
  configValidator
} from './config-validator.js';

// =============================================================================
// ENVIRONMENT MANAGEMENT
// =============================================================================

export {
  normalizeEnvironment,
  getEnvironment,
  isDevelopment,
  isProduction,
  isTest,
  isNonProduction,
  getEnvironmentDefaults,
  validateCurrentEnvironment,
  getEnvironmentSummary,
  assertNonProduction,
  assertProduction,
  assertTest,
  DEFAULT_ENVIRONMENT,
  ENVIRONMENT_DEFAULTS
} from './environment.js';

// =============================================================================
// ENVIRONMENT VARIABLE SCHEMAS
// =============================================================================

export {
  databaseEnvSchema,
  serverEnvSchema,
  securityEnvSchema,
  redisEnvSchema,
  emailEnvSchema,
  paymentEnvSchema,
  integrationEnvSchema,
  storageEnvSchema,
  observabilityEnvSchema,
  envSchema,
  validateEnvironment,
  safeValidateEnvironment,
  isProductionEnvironment,
  isDevelopmentEnvironment,
  isTestEnvironment
} from './env.schema.js';

// =============================================================================
// DATABASE MANAGEMENT
// =============================================================================

export {
  getDatabaseConfig,
  createDatabasePool,
  testDatabaseConnection,
  closeDatabaseConnection,
  getDatabaseStatus,
  queryDatabase,
  withDatabaseTransaction
} from './database.js';

// =============================================================================
// NAMESPACE EXPORTS
// =============================================================================

export {
  constants,
  loader,
  resolver,
  validator,
  environment,
  environmentSchema,
  database
};

// =============================================================================
// DEFAULT CONFIGURATION API
// =============================================================================

const config = Object.freeze({
  constants,
  loader,
  resolver,
  validator,
  environment,
  environmentSchema,
  database,

  // Configuration loading
  load: loader.loadConfig,
  getSummary: loader.getConfigSummary,

  // Configuration resolution
  resolve: resolver.resolveConfig,
  merge: resolver.deepMergeConfig,

  // Configuration validation
  validate: validator.validateConfig,
  assertValid: validator.assertValidConfig,

  // Environment management
  getEnvironment: environment.getEnvironment,
  getEnvironmentDefaults: environment.getEnvironmentDefaults,
  validateEnvironment: environment.validateCurrentEnvironment,

  // Database management
  getDatabaseConfig: database.getDatabaseConfig,
  createDatabasePool: database.createDatabasePool,
  testDatabaseConnection: database.testDatabaseConnection,
  closeDatabaseConnection: database.closeDatabaseConnection,
  getDatabaseStatus: database.getDatabaseStatus,
  queryDatabase: database.queryDatabase,
  withDatabaseTransaction: database.withDatabaseTransaction
});

export default config;
