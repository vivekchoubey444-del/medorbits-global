'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /packages/config/config-loader.js
 * Module: Central Environment Configuration Loader
 * Version: 1.0.0
 * Runtime: Node.js >= 20
 *
 * RESPONSIBILITIES
 *   - Load development, production, or test configuration.
 *   - Resolve environment-variable references.
 *   - Apply environment-variable overrides.
 *   - Validate required configuration.
 *   - Prevent unsafe test/production configuration.
 *   - Expose a centralized immutable configuration object.
 *
 * ENVIRONMENT FILES
 *   packages/config/environments/development.json
 *   packages/config/environments/production.json
 *   packages/config/environments/test.json
 *
 * SECURITY
 *   - Never log secret values.
 *   - Never silently fall back from production to development.
 *   - Never load .env files inside this module.
 *   - Load .env at the application bootstrap layer if required.
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// =============================================================================
// PATHS AND CONSTANTS
// =============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ENVIRONMENTS_DIRECTORY = path.join(
  __dirname,
  'environments'
);

const SUPPORTED_ENVIRONMENTS = Object.freeze([
  'development',
  'production',
  'test'
]);

const DEFAULT_ENVIRONMENT = 'development';

const BOOLEAN_VALUES = Object.freeze({
  true: true,
  false: false,
  '1': true,
  '0': false,
  yes: true,
  no: false,
  on: true,
  off: false
});

// =============================================================================
// ERROR CLASS
// =============================================================================

export class ConfigurationError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'ConfigurationError';
    this.code = options.code || 'CONFIGURATION_ERROR';
    this.statusCode = 500;
  }
}

// =============================================================================
// BASIC HELPERS
// =============================================================================

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function parseBoolean(value, fallback) {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value !== 'string') {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();

  if (hasOwn(BOOLEAN_VALUES, normalized)) {
    return BOOLEAN_VALUES[normalized];
  }

  return fallback;
}

function parseInteger(value, fallback, name) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed)) {
    throw new ConfigurationError(
      `${name} must be a valid integer.`,
      { code: 'INVALID_CONFIGURATION_INTEGER' }
    );
  }

  return parsed;
}

function parseList(value) {
  if (Array.isArray(value)) {
    return value.map(String).map(item => item.trim()).filter(Boolean);
  }

  if (typeof value !== 'string') {
    return [];
  }

  return value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

function clone(value) {
  if (Array.isArray(value)) {
    return value.map(clone);
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        clone(item)
      ])
    );
  }

  return value;
}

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

// =============================================================================
// ENVIRONMENT DETECTION
// =============================================================================

function normalizeEnvironment(value) {
  const environment = String(
    value || DEFAULT_ENVIRONMENT
  ).trim().toLowerCase();

  const aliases = {
    dev: 'development',
    development: 'development',
    prod: 'production',
    production: 'production',
    test: 'test',
    testing: 'test'
  };

  const normalized = aliases[environment];

  if (!normalized || !SUPPORTED_ENVIRONMENTS.includes(normalized)) {
    throw new ConfigurationError(
      `Unsupported application environment: ${environment}.`,
      {
        code: 'UNSUPPORTED_ENVIRONMENT'
      }
    );
  }

  return normalized;
}

export function getEnvironmentName(
  environment = process.env.NODE_ENV ||
    process.env.APP_ENV ||
    DEFAULT_ENVIRONMENT
) {
  return normalizeEnvironment(environment);
}

// =============================================================================
// FILE LOADING
// =============================================================================

function getEnvironmentFile(environment) {
  const filename = `${environment}.json`;

  return path.join(
    ENVIRONMENTS_DIRECTORY,
    filename
  );
}

function readJsonFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new ConfigurationError(
      `Environment configuration file does not exist: ${filePath}.`,
      {
        code: 'ENVIRONMENT_FILE_NOT_FOUND'
      }
    );
  }

  let contents;

  try {
    contents = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    throw new ConfigurationError(
      'Unable to read environment configuration file.',
      {
        code: 'ENVIRONMENT_FILE_READ_FAILED',
        cause: error
      }
    );
  }

  try {
    return JSON.parse(contents);
  } catch (error) {
    throw new ConfigurationError(
      'Environment configuration contains invalid JSON.',
      {
        code: 'ENVIRONMENT_JSON_INVALID',
        cause: error
      }
    );
  }
}

// =============================================================================
// ENVIRONMENT VARIABLE REFERENCE RESOLUTION
// =============================================================================

/**
 * Converts:
 *
 *   { "passwordEnv": "DATABASE_PASSWORD" }
 *
 * Into:
 *
 *   { "password": process.env.DATABASE_PASSWORD }
 *
 * Missing optional variables are omitted.
 */
function resolveEnvironmentReferences(
  value,
  environment = process.env
) {
  if (Array.isArray(value)) {
    return value.map(item =>
      resolveEnvironmentReferences(item, environment)
    );
  }

  if (!isPlainObject(value)) {
    return value;
  }

  const result = {};

  for (const [key, item] of Object.entries(value)) {
    if (key.endsWith('Env') && typeof item === 'string') {
      const outputKey = key.slice(0, -3);
      const envValue = environment[item];

      if (envValue === undefined || envValue === '') {
        continue;
      }

      result[outputKey] = envValue;
      continue;
    }

    result[key] = resolveEnvironmentReferences(
      item,
      environment
    );
  }

  return result;
}

// =============================================================================
// ENVIRONMENT OVERRIDES
// =============================================================================

function applyDatabaseOverrides(config, environment) {
  const database = config.database;

  database.driver = String(
    environment.DB_CLIENT ||
    environment.DB_DRIVER ||
    database.driver ||
    'postgresql'
  ).toLowerCase();

  const aliases = {
    postgres: 'postgresql',
    postgresql: 'postgresql',
    pg: 'postgresql',
    mysql: 'mysql',
    mariadb: 'mysql'
  };

  database.driver = aliases[database.driver] || database.driver;

  const overrides = {
    host: environment.DB_HOST,
    port: environment.DB_PORT,
    database: environment.DB_NAME,
    username: environment.DB_USER,
    password: environment.DB_PASSWORD,
    url: environment.DATABASE_URL || environment.TEST_DATABASE_URL
  };

  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined && value !== '') {
      database[key] =
        key === 'port' ? parseInteger(value, undefined, 'DB_PORT') : value;
    }
  }

  if (environment.DB_SSL !== undefined) {
    database.ssl = parseBoolean(
      environment.DB_SSL,
      database.ssl
    );
  }

  if (environment.DB_SSL_REJECT_UNAUTHORIZED !== undefined) {
    database.rejectUnauthorized = parseBoolean(
      environment.DB_SSL_REJECT_UNAUTHORIZED,
      database.rejectUnauthorized
    );
  }

  return database;
}

function applyServerOverrides(config, environment) {
  const server = config.server;

  if (environment.HOST) {
    server.host = environment.HOST;
  }

  if (environment.PORT !== undefined) {
    server.port = parseInteger(
      environment.PORT,
      server.port,
      'PORT'
    );
  }

  if (environment.TRUST_PROXY !== undefined) {
    const proxyValue = environment.TRUST_PROXY.trim();

    server.trustProxy =
      proxyValue === '0'
        ? false
        : proxyValue === '1'
          ? 1
          : proxyValue;
  }

  return server;
}

function applyGeneralOverrides(config, environment) {
  config.environment = config.environment || {};

  config.environment.name = config.name;
  config.environment.nodeEnv = config.name;
  config.environment.production = config.name === 'production';
  config.environment.debug = config.name === 'development';

  if (environment.APP_NAME) {
    config.application = config.application || {};
    config.application.name = environment.APP_NAME;
  }

  if (environment.APP_URL) {
    config.frontend = config.frontend || {};
    config.frontend.url = environment.APP_URL;
  }

  if (environment.FRONTEND_URL) {
    config.frontend = config.frontend || {};
    config.frontend.url = environment.FRONTEND_URL;
  }

  if (environment.API_BASE_URL) {
    config.frontend = config.frontend || {};
    config.frontend.apiBaseUrl = environment.API_BASE_URL;
  }

  if (environment.ALLOWED_ORIGINS) {
    config.frontend = config.frontend || {};
    config.frontend.allowedOrigins = parseList(
      environment.ALLOWED_ORIGINS
    );
  }

  if (environment.CORS_ALLOWED_ORIGINS) {
    config.frontend = config.frontend || {};
    config.frontend.allowedOrigins = parseList(
      environment.CORS_ALLOWED_ORIGINS
    );
  }

  return config;
}

// =============================================================================
// CONFIGURATION VALIDATION
// =============================================================================

function validateDatabase(config) {
  const database = config.database;

  if (!database || !isPlainObject(database)) {
    throw new ConfigurationError(
      'Database configuration is missing.',
      { code: 'DATABASE_CONFIGURATION_MISSING' }
    );
  }

  if (!['postgresql', 'mysql'].includes(database.driver)) {
    throw new ConfigurationError(
      `Unsupported database driver: ${database.driver}.`,
      { code: 'UNSUPPORTED_DATABASE_DRIVER' }
    );
  }

  if (database.url) {
    return;
  }

  if (!database.host || !database.database || !database.username) {
    throw new ConfigurationError(
      'Database host, database name, and username are required.',
      { code: 'DATABASE_CONNECTION_CONFIGURATION_MISSING' }
    );
  }

  if (
    config.name === 'production' &&
    !database.password
  ) {
    throw new ConfigurationError(
      'Production database password or DATABASE_URL is required.',
      { code: 'DATABASE_PASSWORD_MISSING' }
    );
  }
}

function validateServer(config) {
  const server = config.server;

  if (!server || !isPlainObject(server)) {
    throw new ConfigurationError(
      'Server configuration is missing.',
      { code: 'SERVER_CONFIGURATION_MISSING' }
    );
  }

  const port = server.port;

  if (
    !Number.isInteger(port) ||
    port < 0 ||
    port > 65535 ||
    (config.name !== 'test' && port === 0)
  ) {
    throw new ConfigurationError(
      'Server port is invalid for the selected environment.',
      { code: 'INVALID_SERVER_PORT' }
    );
  }

  for (const field of [
    'requestTimeoutMs',
    'headersTimeoutMs',
    'shutdownTimeoutMs'
  ]) {
    if (
      server[field] !== undefined &&
      (!Number.isSafeInteger(server[field]) || server[field] < 1)
    ) {
      throw new ConfigurationError(
        `server.${field} must be a positive integer.`,
        { code: 'INVALID_SERVER_TIMEOUT' }
      );
    }
  }
}

function validateProduction(config) {
  if (config.name !== 'production') {
    return;
  }

  const sessionSecret = config.security?.session?.secret;
  const jwtAccessSecret = config.security?.jwt?.accessSecret;
  const jwtRefreshSecret = config.security?.jwt?.refreshSecret;

  if (!sessionSecret || sessionSecret.length < 32) {
    throw new ConfigurationError(
      'Production SESSION_SECRET must contain at least 32 characters.',
      { code: 'PRODUCTION_SESSION_SECRET_INVALID' }
    );
  }

  if (
    config.security?.jwt &&
    (!jwtAccessSecret || !jwtRefreshSecret)
  ) {
    throw new ConfigurationError(
      'Production JWT access and refresh secrets must be configured.',
      { code: 'PRODUCTION_JWT_SECRETS_MISSING' }
    );
  }

  if (config.security?.httpsOnly !== true) {
    throw new ConfigurationError(
      'HTTPS-only mode must be enabled in production.',
      { code: 'PRODUCTION_HTTPS_REQUIRED' }
    );
  }

  if (config.security?.session?.secure !== true) {
    throw new ConfigurationError(
      'Production session cookies must use secure mode.',
      { code: 'PRODUCTION_SECURE_COOKIE_REQUIRED' }
    );
  }

  if (
    config.api?.response?.includeDebugDetails === true ||
    config.environment?.debug === true
  ) {
    throw new ConfigurationError(
      'Debug details must be disabled in production.',
      { code: 'PRODUCTION_DEBUG_ENABLED' }
    );
  }
}

function validateTest(config) {
  if (config.name !== 'test') {
    return;
  }

  const database = config.database;

  if (database.url) {
    let databaseName = '';

    try {
      databaseName = decodeURIComponent(
        new URL(database.url).pathname.replace(/^\/+/, '')
      );
    } catch {
      throw new ConfigurationError(
        'TEST_DATABASE_URL is not a valid connection URL.',
        { code: 'INVALID_TEST_DATABASE_URL' }
      );
    }

    if (!/(^|[_-])test($|[_-])/i.test(databaseName)) {
      throw new ConfigurationError(
        'Test database URL must identify a dedicated test database.',
        { code: 'UNSAFE_TEST_DATABASE_URL' }
      );
    }
  } else if (
    !/(^|[_-])test($|[_-])/i.test(database.database || '')
  ) {
    throw new ConfigurationError(
      'Test database name must clearly identify a test database.',
      { code: 'UNSAFE_TEST_DATABASE_NAME' }
    );
  }

  if (config.payments?.mode === 'live') {
    throw new ConfigurationError(
      'Live payment mode is forbidden in the test environment.',
      { code: 'LIVE_PAYMENTS_FORBIDDEN_IN_TEST' }
    );
  }

  if (config.email?.provider === 'smtp' && config.email?.enabled) {
    throw new ConfigurationError(
      'Real SMTP delivery is not allowed in the test environment.',
      { code: 'REAL_EMAIL_FORBIDDEN_IN_TEST' }
    );
  }
}

function validateConfiguration(config) {
  if (!isPlainObject(config)) {
    throw new ConfigurationError(
      'Environment configuration must be a JSON object.',
      { code: 'INVALID_CONFIGURATION_ROOT' }
    );
  }

  if (!SUPPORTED_ENVIRONMENTS.includes(config.name)) {
    throw new ConfigurationError(
      'Configuration name does not match a supported environment.',
      { code: 'INVALID_CONFIGURATION_NAME' }
    );
  }

  validateDatabase(config);
  validateServer(config);
  validateProduction(config);
  validateTest(config);

  return config;
}

// =============================================================================
// MAIN LOADER
// =============================================================================

/**
 * Load an environment configuration.
 *
 * @param {object} options
 * @param {string} [options.environment]
 * @param {object} [options.env]
 * @param {boolean} [options.freeze=true]
 * @returns {object}
 */
export function loadConfig({
  environment,
  env = process.env,
  freeze = true
} = {}) {
  const selectedEnvironment = normalizeEnvironment(
    environment ||
    env.NODE_ENV ||
    env.APP_ENV ||
    DEFAULT_ENVIRONMENT
  );

  const filePath = getEnvironmentFile(selectedEnvironment);

  const rawConfig = readJsonFile(filePath);

  if (rawConfig.name !== selectedEnvironment) {
    throw new ConfigurationError(
      `Environment file name must be "${selectedEnvironment}".`,
      { code: 'ENVIRONMENT_NAME_MISMATCH' }
    );
  }

  let config = clone(rawConfig);

  config = resolveEnvironmentReferences(config, env);

  config.name = selectedEnvironment;

  applyGeneralOverrides(config, env);
  applyDatabaseOverrides(config, env);
  applyServerOverrides(config, env);

  config.environment = {
    ...config.environment,
    name: selectedEnvironment,
    nodeEnv: selectedEnvironment,
    production: selectedEnvironment === 'production',
    debug: selectedEnvironment === 'development'
  };

  validateConfiguration(config);

  return freeze ? deepFreeze(config) : config;
}

// =============================================================================
// ENVIRONMENT UTILITIES
// =============================================================================

export function isProduction(config) {
  return config?.name === 'production';
}

export function isDevelopment(config) {
  return config?.name === 'development';
}

export function isTest(config) {
  return config?.name === 'test';
}

/**
 * Return a safe configuration summary.
 * Secret values are never included.
 */
export function getConfigSummary(config) {
  return Object.freeze({
    environment: config.name,
    nodeEnv: config.environment?.nodeEnv,
    production: isProduction(config),
    debug: config.environment?.debug === true,
    server: {
      host: config.server?.host,
      port: config.server?.port
    },
    database: {
      driver: config.database?.driver,
      configured: Boolean(
        config.database?.url ||
        (
          config.database?.host &&
          config.database?.database &&
          config.database?.username
        )
      )
    },
    redisEnabled: config.redis?.enabled === true,
    paymentsEnabled: config.payments?.enabled === true,
    uploadsEnabled: config.uploads?.enabled === true
  });
}

// =============================================================================
// DEFAULT CONFIGURATION
// =============================================================================

const config = loadConfig();

export default config;
