'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /packages/config/config-validator.js
 * Module: Configuration Validator
 * Version: 1.0.0
 * Runtime: Node.js >= 20
 *
 * RESPONSIBILITIES
 *   - Validate configuration against JSON Schema Draft 2020-12.
 *   - Validate default and environment-specific configurations.
 *   - Validate resolved configuration after merging.
 *   - Enforce environment-specific security requirements.
 *   - Validate database, server, authentication and integration settings.
 *   - Return structured validation results.
 *
 * DEPENDENCIES
 *   npm install ajv ajv-formats
 *
 * SECURITY
 *   - Never print secret values.
 *   - Never silently accept invalid production configuration.
 *   - Never modify the supplied configuration.
 * =============================================================================
 */

import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

// =============================================================================
// CONSTANTS
// =============================================================================

const SUPPORTED_ENVIRONMENTS = Object.freeze([
  'default',
  'development',
  'production',
  'test'
]);

const SUPPORTED_DATABASE_DRIVERS = Object.freeze([
  'postgresql',
  'postgres',
  'pg',
  'mysql',
  'mariadb'
]);

const SECRET_MINIMUM_LENGTH = 32;

const REQUIRED_PRODUCTION_SECRETS = Object.freeze([
  {
    path: 'security.session.secret',
    label: 'SESSION_SECRET'
  },
  {
    path: 'security.jwt.accessSecret',
    label: 'JWT_ACCESS_SECRET'
  },
  {
    path: 'security.jwt.refreshSecret',
    label: 'JWT_REFRESH_SECRET'
  }
]);

const SECRET_ENVIRONMENT_REFERENCES = Object.freeze({
  'security.session.secretEnv': 'SESSION_SECRET',
  'security.jwt.accessSecretEnv': 'JWT_ACCESS_SECRET',
  'security.jwt.refreshSecretEnv': 'JWT_REFRESH_SECRET',
  'database.passwordEnv': 'DATABASE_PASSWORD',
  'database.urlEnv': 'DATABASE_URL',
  'payments.secretKeyEnv': 'PAYMENT_SECRET_KEY',
  'payments.webhookSecretEnv': 'PAYMENT_WEBHOOK_SECRET',
  'integrations.ai.apiKeyEnv': 'AI_API_KEY'
});

const BLOCKED_KEYS = new Set([
  '__proto__',
  'prototype',
  'constructor'
]);

// =============================================================================
// ERROR CLASS
// =============================================================================

export class ConfigValidationError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'ConfigValidationError';
    this.code = options.code || 'CONFIG_VALIDATION_ERROR';
    this.errors = options.errors || [];
  }
}

// =============================================================================
// BASIC HELPERS
// =============================================================================

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function getPath(object, dottedPath) {
  return dottedPath.split('.').reduce(
    (current, segment) => {
      if (
        current === null ||
        current === undefined ||
        !hasOwn(current, segment)
      ) {
        return undefined;
      }

      return current[segment];
    },
    object
  );
}

function addError(errors, path, code, message) {
  errors.push({
    path,
    code,
    message
  });
}

function validateSafeKeys(value, errors, currentPath = '') {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      validateSafeKeys(
        item,
        errors,
        `${currentPath}[${index}]`
      );
    });

    return;
  }

  if (!isPlainObject(value)) {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    const path = currentPath
      ? `${currentPath}.${key}`
      : key;

    if (BLOCKED_KEYS.has(key)) {
      addError(
        errors,
        path,
        'UNSAFE_CONFIGURATION_KEY',
        'Configuration contains a prohibited object key.'
      );

      continue;
    }

    validateSafeKeys(child, errors, path);
  }
}

// =============================================================================
// AJV INITIALIZATION
// =============================================================================

function createAjv() {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    strictSchema: true,
    validateFormats: true,
    allowUnionTypes: true,
    messages: true
  });

  addFormats(ajv);

  return ajv;
}

function normalizeAjvErrors(ajvErrors = []) {
  return ajvErrors.map(error => {
    const path = error.instancePath || '/';

    return {
      path,
      code: error.keyword
        ? `SCHEMA_${error.keyword.toUpperCase()}`
        : 'SCHEMA_VALIDATION_ERROR',
      message: error.message || 'Configuration schema validation failed.',
      keyword: error.keyword || null,
      params: error.params || {}
    };
  });
}

// =============================================================================
// SCHEMA COMPILATION
// =============================================================================

export function compileConfigSchema(
  schema,
  options = {}
) {
  if (!isPlainObject(schema)) {
    throw new ConfigValidationError(
      'Configuration schema must be a JSON object.',
      {
        code: 'INVALID_CONFIGURATION_SCHEMA'
      }
    );
  }

  const ajv = options.ajv || createAjv();

  try {
    return {
      ajv,
      validate: ajv.compile(schema)
    };
  } catch (error) {
    throw new ConfigValidationError(
      'Unable to compile the configuration JSON Schema.',
      {
        code: 'SCHEMA_COMPILATION_FAILED',
        cause: error
      }
    );
  }
}

// =============================================================================
// SCHEMA VALIDATION
// =============================================================================

export function validateAgainstSchema(
  config,
  compiledValidator
) {
  if (typeof compiledValidator !== 'function') {
    throw new ConfigValidationError(
      'A compiled JSON Schema validator is required.',
      {
        code: 'SCHEMA_VALIDATOR_MISSING'
      }
    );
  }

  const errors = [];

  if (!isPlainObject(config)) {
    addError(
      errors,
      '/',
      'INVALID_CONFIGURATION_ROOT',
      'Configuration must be a JSON object.'
    );

    return {
      valid: false,
      errors
    };
  }

  validateSafeKeys(config, errors);

  if (errors.length > 0) {
    return {
      valid: false,
      errors
    };
  }

  const valid = compiledValidator(config);

  if (!valid) {
    errors.push(
      ...normalizeAjvErrors(
        compiledValidator.errors
      )
    );
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

// =============================================================================
// ENVIRONMENT VALIDATION
// =============================================================================

function validateEnvironmentName(config, expectedEnvironment, errors) {
  const name = config.name;

  if (!SUPPORTED_ENVIRONMENTS.includes(name)) {
    addError(
      errors,
      'name',
      'UNSUPPORTED_ENVIRONMENT',
      'Configuration has an unsupported environment name.'
    );

    return;
  }

  if (
    expectedEnvironment &&
    name !== 'default' &&
    name !== expectedEnvironment
  ) {
    addError(
      errors,
      'name',
      'ENVIRONMENT_NAME_MISMATCH',
      'Configuration name does not match the selected environment.'
    );
  }

  const nodeEnv = config.environment?.nodeEnv;

  if (
    nodeEnv &&
    expectedEnvironment &&
    name !== 'default' &&
    nodeEnv !== expectedEnvironment
  ) {
    addError(
      errors,
      'environment.nodeEnv',
      'NODE_ENV_MISMATCH',
      'environment.nodeEnv does not match the selected environment.'
    );
  }
}

// =============================================================================
// DATABASE VALIDATION
// =============================================================================

function validateDatabase(config, errors) {
  const database = config.database;

  if (!isPlainObject(database)) {
    addError(
      errors,
      'database',
      'DATABASE_CONFIGURATION_MISSING',
      'Database configuration is required.'
    );

    return;
  }

  const driver = String(
    database.driver || ''
  ).toLowerCase();

  if (!SUPPORTED_DATABASE_DRIVERS.includes(driver)) {
    addError(
      errors,
      'database.driver',
      'UNSUPPORTED_DATABASE_DRIVER',
      'Database driver must be PostgreSQL or MySQL.'
    );
  }

  const hasConnectionUrl =
    typeof database.url === 'string' &&
    database.url.trim().length > 0;

  if (!hasConnectionUrl) {
    for (const field of [
      'host',
      'database',
      'username'
    ]) {
      if (
        typeof database[field] !== 'string' ||
        !database[field].trim()
      ) {
        addError(
          errors,
          `database.${field}`,
          'DATABASE_FIELD_REQUIRED',
          `Database ${field} is required when no connection URL is provided.`
        );
      }
    }
  }

  if (
    database.pool &&
    isPlainObject(database.pool)
  ) {
    const { min, max } = database.pool;

    if (
      Number.isInteger(min) &&
      Number.isInteger(max) &&
      min > max
    ) {
      addError(
        errors,
        'database.pool',
        'INVALID_DATABASE_POOL_RANGE',
        'Database pool minimum cannot exceed its maximum.'
      );
    }
  }
}

// =============================================================================
// SERVER VALIDATION
// =============================================================================

function validateServer(config, errors) {
  const server = config.server;

  if (!isPlainObject(server)) {
    addError(
      errors,
      'server',
      'SERVER_CONFIGURATION_MISSING',
      'Server configuration is required.'
    );

    return;
  }

  if (
    !Number.isInteger(server.port) ||
    server.port < 0 ||
    server.port > 65535
  ) {
    addError(
      errors,
      'server.port',
      'INVALID_SERVER_PORT',
      'Server port must be between 0 and 65535.'
    );
  }

  if (
    config.name !== 'test' &&
    server.port === 0
  ) {
    addError(
      errors,
      'server.port',
      'EPHEMERAL_PORT_NOT_ALLOWED',
      'An ephemeral server port is only permitted in the test environment.'
    );
  }
}

// =============================================================================
// PRODUCTION SECURITY VALIDATION
// =============================================================================

function validateProduction(config, errors) {
  if (config.name !== 'production') {
    return;
  }

  if (config.security?.httpsOnly !== true) {
    addError(
      errors,
      'security.httpsOnly',
      'PRODUCTION_HTTPS_REQUIRED',
      'HTTPS-only mode must be enabled in production.'
    );
  }

  if (config.security?.session?.secure !== true) {
    addError(
      errors,
      'security.session.secure',
      'PRODUCTION_SECURE_COOKIE_REQUIRED',
      'Production session cookies must use secure mode.'
    );
  }

  if (config.security?.helmetEnabled !== true) {
    addError(
      errors,
      'security.helmetEnabled',
      'PRODUCTION_HELMET_REQUIRED',
      'Helmet security middleware must be enabled in production.'
    );
  }

  if (config.security?.rateLimitEnabled !== true) {
    addError(
      errors,
      'security.rateLimitEnabled',
      'PRODUCTION_RATE_LIMIT_REQUIRED',
      'Rate limiting must be enabled in production.'
    );
  }

  if (config.api?.response?.includeDebugDetails === true) {
    addError(
      errors,
      'api.response.includeDebugDetails',
      'PRODUCTION_DEBUG_DETAILS_ENABLED',
      'Detailed debug responses must be disabled in production.'
    );
  }

  for (const secret of REQUIRED_PRODUCTION_SECRETS) {
    const value = getPath(config, secret.path);

    if (
      typeof value !== 'string' ||
      value.length < SECRET_MINIMUM_LENGTH
    ) {
      addError(
        errors,
        secret.path,
        'PRODUCTION_SECRET_INVALID',
        `${secret.label} must be configured with at least ${SECRET_MINIMUM_LENGTH} characters.`
      );
    }
  }

  if (
    config.payments?.enabled === true &&
    config.payments?.mode !== 'live'
  ) {
    addError(
      errors,
      'payments.mode',
      'PRODUCTION_PAYMENT_MODE_MISMATCH',
      'Enabled production payments must use the live mode.'
    );
  }

  if (
    config.payments?.enabled === true &&
    config.payments?.webhookSignatureRequired !== true
  ) {
    addError(
      errors,
      'payments.webhookSignatureRequired',
      'PAYMENT_SIGNATURE_REQUIRED',
      'Production payment webhooks must require signature verification.'
    );
  }

  if (
    config.uploads?.enabled === true &&
    config.uploads?.privateByDefault !== true
  ) {
    addError(
      errors,
      'uploads.privateByDefault',
      'PRODUCTION_PRIVATE_UPLOADS_REQUIRED',
      'Production uploads must be private by default.'
    );
  }

  if (
    config.uploads?.enabled === true &&
    !['object', 's3'].includes(config.uploads?.storage)
  ) {
    addError(
      errors,
      'uploads.storage',
      'PRODUCTION_OBJECT_STORAGE_REQUIRED',
      'Production uploads must use configured private object storage.'
    );
  }

  if (
    config.logging?.level === 'debug' ||
    config.logging?.level === 'trace'
  ) {
    addError(
      errors,
      'logging.level',
      'PRODUCTION_VERBOSE_LOGGING',
      'Debug and trace logging are not permitted by this production policy.'
    );
  }
}

// =============================================================================
// TEST ENVIRONMENT VALIDATION
// =============================================================================

function validateTestEnvironment(config, errors) {
  if (config.name !== 'test') {
    return;
  }

  const databaseName = config.database?.database;
  const connectionUrl = config.database?.url;

  let resolvedDatabaseName = databaseName;

  if (connectionUrl) {
    try {
      resolvedDatabaseName = decodeURIComponent(
        new URL(connectionUrl).pathname.replace(/^\/+/, '')
      );
    } catch {
      addError(
        errors,
        'database.url',
        'INVALID_TEST_DATABASE_URL',
        'Test database URL is invalid.'
      );
    }
  }

  if (
    typeof resolvedDatabaseName !== 'string' ||
    !/(^|[_-])test($|[_-])/i.test(resolvedDatabaseName)
  ) {
    addError(
      errors,
      'database.database',
      'UNSAFE_TEST_DATABASE',
      'Test configuration must use a dedicated database with a test identifier.'
    );
  }

  if (config.payments?.mode === 'live') {
    addError(
      errors,
      'payments.mode',
      'LIVE_PAYMENTS_FORBIDDEN',
      'Live payment mode is forbidden in tests.'
    );
  }

  if (
    config.payments?.simulateSuccess === true &&
    config.payments?.enabled !== false
  ) {
    addError(
      errors,
      'payments.simulateSuccess',
      'UNSAFE_PAYMENT_SIMULATION',
      'Payment success simulation must not be enabled for real payment integrations.'
    );
  }

  if (
    config.email?.enabled === true &&
    config.email?.provider !== 'mock'
  ) {
    addError(
      errors,
      'email.provider',
      'REAL_EMAIL_FORBIDDEN',
      'Tests must use a mock email provider.'
    );
  }

  if (
    config.testing?.externalServices?.realPayments === true ||
    config.testing?.externalServices?.realEmail === true ||
    config.testing?.externalServices?.realSms === true ||
    config.testing?.externalServices?.realAiRequests === true
  ) {
    addError(
      errors,
      'testing.externalServices',
      'REAL_EXTERNAL_SERVICE_FORBIDDEN',
      'Real external integrations are not permitted by the test policy.'
    );
  }
}

// =============================================================================
// FEATURE CONSISTENCY VALIDATION
// =============================================================================

function validateFeatureConsistency(config, errors) {
  if (
    config.features?.payments === true &&
    config.payments?.enabled !== true
  ) {
    addError(
      errors,
      'features.payments',
      'PAYMENT_FEATURE_CONFIGURATION_MISMATCH',
      'The payments feature is enabled but the payment integration is disabled.'
    );
  }

  if (
    config.features?.aiAssistant === true &&
    config.integrations?.ai?.enabled !== true
  ) {
    addError(
      errors,
      'features.aiAssistant',
      'AI_FEATURE_CONFIGURATION_MISMATCH',
      'The AI assistant feature is enabled but the AI integration is disabled.'
    );
  }

  if (
    config.cache?.enabled === true &&
    config.cache?.provider === 'redis' &&
    config.redis?.enabled !== true
  ) {
    addError(
      errors,
      'cache.provider',
      'REDIS_CACHE_CONFIGURATION_MISMATCH',
      'Redis caching is enabled but the Redis service is disabled.'
    );
  }

  if (
    config.notifications?.worker?.enabled === true &&
    config.notifications?.enabled !== true
  ) {
    addError(
      errors,
      'notifications.worker.enabled',
      'NOTIFICATION_WORKER_CONFIGURATION_MISMATCH',
      'The notification worker cannot run while notifications are disabled.'
    );
  }

  if (
    config.database?.migrations?.autoRun === true &&
    config.name === 'production'
  ) {
    addError(
      errors,
      'database.migrations.autoRun',
      'AUTOMATIC_PRODUCTION_MIGRATIONS_FORBIDDEN',
      'Production migrations must be executed through a controlled deployment step.'
    );
  }
}

// =============================================================================
// FULL CONFIGURATION VALIDATION
// =============================================================================

/**
 * Validate a configuration object.
 *
 * @param {object} config
 * @param {object} options
 * @param {Function} options.schemaValidator Compiled Ajv validator.
 * @param {string} options.environment Expected environment.
 * @returns {{valid: boolean, errors: Array, environment: string|null}}
 */
export function validateConfig(
  config,
  {
    schemaValidator,
    environment
  } = {}
) {
  const errors = [];

  if (!isPlainObject(config)) {
    addError(
      errors,
      '/',
      'INVALID_CONFIGURATION_ROOT',
      'Configuration must be a plain JSON object.'
    );

    return {
      valid: false,
      errors,
      environment: null
    };
  }

  validateSafeKeys(config, errors);

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      environment: config.name || null
    };
  }

  if (typeof schemaValidator === 'function') {
    const schemaResult = validateAgainstSchema(
      config,
      schemaValidator
    );

    errors.push(...schemaResult.errors);
  }

  validateEnvironmentName(
    config,
    environment,
    errors
  );

  validateDatabase(config, errors);
  validateServer(config, errors);
  validateProduction(config, errors);
  validateTestEnvironment(config, errors);
  validateFeatureConsistency(config, errors);

  return {
    valid: errors.length === 0,
    errors,
    environment: config.name || null
  };
}

// =============================================================================
// VALIDATION ASSERTION
// =============================================================================

export function assertValidConfig(config, options = {}) {
  const result = validateConfig(config, options);

  if (!result.valid) {
    const summary = result.errors
      .map(error => `${error.path}: ${error.message}`)
      .join('; ');

    throw new ConfigValidationError(
      `Configuration validation failed: ${summary}`,
      {
        code: 'CONFIGURATION_VALIDATION_FAILED',
        errors: result.errors
      }
    );
  }

  return config;
}

// =============================================================================
// VALIDATION SUMMARY
// =============================================================================

export function getValidationSummary(result) {
  if (!result || typeof result.valid !== 'boolean') {
    throw new ConfigValidationError(
      'A valid validation result is required.'
    );
  }

  return Object.freeze({
    valid: result.valid,
    environment: result.environment || null,
    errorCount: result.errors?.length || 0,
    errors: (result.errors || []).map(error => ({
      path: error.path,
      code: error.code,
      message: error.message
    }))
  });
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export const configValidator = Object.freeze({
  compileConfigSchema,
  validateAgainstSchema,
  validateConfig,
  assertValidConfig,
  getValidationSummary,
  normalizeAjvErrors
});

export default configValidator;
