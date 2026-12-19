'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /packages/config/config-resolver.js
 * Module: Configuration Resolver
 * Version: 1.0.0
 * Runtime: Node.js >= 20
 *
 * RESPONSIBILITIES
 *   - Deep-merge default and environment configurations.
 *   - Replace arrays instead of merging them by index.
 *   - Resolve *Env properties from process environment variables.
 *   - Apply explicit environment-variable overrides.
 *   - Protect against prototype-pollution keys.
 *   - Return a normalized configuration object.
 *
 * CONFIGURATION ORDER
 *   1. config-defaults.json
 *   2. environments/{environment}.json
 *   3. Environment-variable overrides
 *
 * SECURITY
 *   - Never log resolved configuration values.
 *   - Never place secrets in JSON configuration files.
 *   - Do not allow arbitrary environment variables to overwrite
 *     arbitrary configuration paths.
 * =============================================================================
 */

// =============================================================================
// CONSTANTS
// =============================================================================

const BLOCKED_KEYS = new Set([
  '__proto__',
  'prototype',
  'constructor'
]);

const DATABASE_DRIVERS = Object.freeze([
  'postgresql',
  'mysql'
]);

const ENVIRONMENT_NAMES = Object.freeze([
  'development',
  'production',
  'test'
]);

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

export class ConfigResolverError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'ConfigResolverError';
    this.code = options.code || 'CONFIG_RESOLVER_ERROR';
  }
}

// =============================================================================
// TYPE HELPERS
// =============================================================================

export function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function assertSafeKey(key) {
  if (BLOCKED_KEYS.has(key)) {
    throw new ConfigResolverError(
      `Unsafe configuration key: ${key}.`,
      {
        code: 'UNSAFE_CONFIGURATION_KEY'
      }
    );
  }
}

function assertSafeObject(value, location = 'root') {
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      assertSafeObject(value[index], `${location}[${index}]`);
    }

    return;
  }

  if (!isPlainObject(value)) {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    assertSafeKey(key);
    assertSafeObject(child, `${location}.${key}`);
  }
}

// =============================================================================
// CLONE
// =============================================================================

export function cloneConfig(value) {
  if (Array.isArray(value)) {
    return value.map(cloneConfig);
  }

  if (isPlainObject(value)) {
    const result = {};

    for (const [key, child] of Object.entries(value)) {
      assertSafeKey(key);
      result[key] = cloneConfig(child);
    }

    return result;
  }

  return value;
}

// =============================================================================
// DEEP MERGE
// =============================================================================

/**
 * Merge two configuration values.
 *
 * Rules:
 *   - Objects are merged recursively.
 *   - Arrays are replaced, not merged.
 *   - Primitive values from the override take precedence.
 *   - Null explicitly replaces an existing value.
 *
 * @param {*} base
 * @param {*} override
 * @returns {*}
 */
export function deepMergeConfig(base, override) {
  assertSafeObject(base);
  assertSafeObject(override);

  if (override === undefined) {
    return cloneConfig(base);
  }

  if (Array.isArray(override)) {
    return override.map(cloneConfig);
  }

  if (!isPlainObject(override)) {
    return override;
  }

  const result = isPlainObject(base)
    ? cloneConfig(base)
    : {};

  for (const [key, overrideValue] of Object.entries(override)) {
    assertSafeKey(key);

    if (overrideValue === undefined) {
      continue;
    }

    const baseValue = result[key];

    if (
      isPlainObject(baseValue) &&
      isPlainObject(overrideValue)
    ) {
      result[key] = deepMergeConfig(
        baseValue,
        overrideValue
      );

      continue;
    }

    result[key] = cloneConfig(overrideValue);
  }

  return result;
}

// =============================================================================
// ENVIRONMENT NAME NORMALIZATION
// =============================================================================

export function normalizeEnvironmentName(value) {
  const normalized = String(value || 'development')
    .trim()
    .toLowerCase();

  const aliases = {
    dev: 'development',
    development: 'development',
    prod: 'production',
    production: 'production',
    test: 'test',
    testing: 'test'
  };

  const environment = aliases[normalized];

  if (!environment || !ENVIRONMENT_NAMES.includes(environment)) {
    throw new ConfigResolverError(
      `Unsupported environment: ${normalized}.`,
      {
        code: 'UNSUPPORTED_ENVIRONMENT'
      }
    );
  }

  return environment;
}

// =============================================================================
// ENVIRONMENT VARIABLE RESOLUTION
// =============================================================================

/**
 * Resolve configuration references such as:
 *
 * {
 *   "passwordEnv": "DATABASE_PASSWORD",
 *   "apiKeyEnv": "AI_API_KEY"
 * }
 *
 * Into:
 *
 * {
 *   "password": "...",
 *   "apiKey": "..."
 * }
 *
 * Missing optional variables are omitted.
 */
export function resolveEnvironmentReferences(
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

  for (const [key, child] of Object.entries(value)) {
    assertSafeKey(key);

    if (key.endsWith('Env')) {
      if (typeof child !== 'string' || !child.trim()) {
        throw new ConfigResolverError(
          `Invalid environment-variable reference at "${key}".`,
          {
            code: 'INVALID_ENV_REFERENCE'
          }
        );
      }

      const variableName = child.trim();

      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(variableName)) {
        throw new ConfigResolverError(
          `Invalid environment-variable name: ${variableName}.`,
          {
            code: 'INVALID_ENV_VARIABLE_NAME'
          }
        );
      }

      const resolvedValue = environment[variableName];

      if (
        resolvedValue === undefined ||
        resolvedValue === ''
      ) {
        continue;
      }

      const targetKey = key.slice(0, -3);

      assertSafeKey(targetKey);

      result[targetKey] = resolvedValue;

      continue;
    }

    result[key] = resolveEnvironmentReferences(
      child,
      environment
    );
  }

  return result;
}

// =============================================================================
// VALUE PARSERS
// =============================================================================

export function parseBoolean(value, fallback = false) {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value !== 'string' && typeof value !== 'number') {
    return fallback;
  }

  const normalized = String(value)
    .trim()
    .toLowerCase();

  return Object.prototype.hasOwnProperty.call(
    BOOLEAN_VALUES,
    normalized
  )
    ? BOOLEAN_VALUES[normalized]
    : fallback;
}

export function parseInteger(value, fallback, fieldName = 'value') {
  if (
    value === undefined ||
    value === null ||
    value === ''
  ) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed)) {
    throw new ConfigResolverError(
      `${fieldName} must be a safe integer.`,
      {
        code: 'INVALID_INTEGER_CONFIGURATION'
      }
    );
  }

  return parsed;
}

export function parseStringList(value) {
  if (Array.isArray(value)) {
    return value
      .map(item => String(item).trim())
      .filter(Boolean);
  }

  if (typeof value !== 'string') {
    return [];
  }

  return value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

// =============================================================================
// EXPLICIT ENVIRONMENT OVERRIDES
// =============================================================================

/**
 * Only approved environment variables are mapped.
 *
 * This prevents arbitrary process environment values from
 * modifying unrelated configuration properties.
 */
const ENVIRONMENT_OVERRIDE_MAP = Object.freeze({
  NODE_ENV: 'environment.nodeEnv',
  APP_NAME: 'application.name',
  APP_TIMEZONE: 'application.timezone',
  APP_LOCALE: 'application.locale',
  APP_CURRENCY: 'application.currency',

  HOST: 'server.host',
  PORT: 'server.port',
  TRUST_PROXY: 'server.trustProxy',

  FRONTEND_URL: 'frontend.url',
  API_BASE_URL: 'frontend.apiBaseUrl',

  DB_CLIENT: 'database.driver',
  DB_DRIVER: 'database.driver',
  DB_HOST: 'database.host',
  DB_PORT: 'database.port',
  DB_NAME: 'database.database',
  DB_USER: 'database.username',
  DB_PASSWORD: 'database.password',
  DATABASE_URL: 'database.url',
  TEST_DATABASE_URL: 'database.url',
  DB_SSL: 'database.ssl',

  REDIS_URL: 'redis.url',
  REDIS_HOST: 'redis.host',
  REDIS_PORT: 'redis.port',

  LOG_LEVEL: 'logging.level',
  LOG_FORMAT: 'logging.format',

  SESSION_SECRET: 'security.session.secret',
  JWT_ACCESS_SECRET: 'security.jwt.accessSecret',
  JWT_REFRESH_SECRET: 'security.jwt.refreshSecret',
  JWT_SECRET: 'security.jwt.accessSecret',

  PAYMENT_PROVIDER: 'payments.provider',
  PAYMENT_PUBLIC_KEY: 'payments.publicKey',
  PAYMENT_SECRET_KEY: 'payments.secretKey',
  PAYMENT_WEBHOOK_SECRET: 'payments.webhookSecret',

  AI_API_KEY: 'integrations.ai.apiKey',
  AI_API_URL: 'integrations.ai.apiUrl',
  AI_MODEL: 'integrations.ai.model'
});

const INTEGER_OVERRIDE_PATHS = new Set([
  'server.port',
  'database.port',
  'redis.port'
]);

const BOOLEAN_OVERRIDE_PATHS = new Set([
  'database.ssl',
  'security.httpsOnly',
  'security.csrfEnabled',
  'security.rateLimitEnabled'
]);

const LIST_OVERRIDE_PATHS = new Set([
  'frontend.allowedOrigins'
]);

function setConfigPath(target, dottedPath, value) {
  const segments = dottedPath.split('.');

  if (!segments.length || segments.some(segment => !segment)) {
    throw new ConfigResolverError(
      `Invalid configuration path: ${dottedPath}.`
    );
  }

  let current = target;

  for (const segment of segments.slice(0, -1)) {
    assertSafeKey(segment);

    if (!isPlainObject(current[segment])) {
      current[segment] = {};
    }

    current = current[segment];
  }

  const finalKey = segments[segments.length - 1];

  assertSafeKey(finalKey);

  current[finalKey] = value;
}

function parseOverrideValue(environmentKey, path, value) {
  if (INTEGER_OVERRIDE_PATHS.has(path)) {
    return parseInteger(value, undefined, environmentKey);
  }

  if (BOOLEAN_OVERRIDE_PATHS.has(path)) {
    const parsed = parseBoolean(value, null);

    if (parsed === null) {
      throw new ConfigResolverError(
        `${environmentKey} must be a valid boolean.`,
        {
          code: 'INVALID_BOOLEAN_OVERRIDE'
        }
      );
    }

    return parsed;
  }

  if (LIST_OVERRIDE_PATHS.has(path)) {
    return parseStringList(value);
  }

  return value;
}

export function applyEnvironmentOverrides(
  config,
  environment = process.env,
  options = {}
) {
  const {
    allowProductionOverride = true
  } = options;

  const result = cloneConfig(config);

  for (const [environmentKey, configPath] of Object.entries(
    ENVIRONMENT_OVERRIDE_MAP
  )) {
    const value = environment[environmentKey];

    if (value === undefined || value === '') {
      continue;
    }

    if (
      result.name === 'production' &&
      !allowProductionOverride &&
      environmentKey === 'NODE_ENV'
    ) {
      continue;
    }

    const parsed = parseOverrideValue(
      environmentKey,
      configPath,
      value
    );

    setConfigPath(result, configPath, parsed);
  }

  if (environment.CORS_ALLOWED_ORIGINS) {
    setConfigPath(
      result,
      'frontend.allowedOrigins',
      parseStringList(environment.CORS_ALLOWED_ORIGINS)
    );
  }

  return result;
}

// =============================================================================
// DATABASE NORMALIZATION
// =============================================================================

export function normalizeDatabaseDriver(driver) {
  const normalized = String(driver || 'postgresql')
    .trim()
    .toLowerCase();

  const aliases = {
    pg: 'postgresql',
    postgres: 'postgresql',
    postgresql: 'postgresql',
    mysql: 'mysql',
    mariadb: 'mysql'
  };

  const result = aliases[normalized];

  if (!result || !DATABASE_DRIVERS.includes(result)) {
    throw new ConfigResolverError(
      `Unsupported database driver: ${normalized}.`,
      {
        code: 'UNSUPPORTED_DATABASE_DRIVER'
      }
    );
  }

  return result;
}

// =============================================================================
// CONFIGURATION RESOLUTION
// =============================================================================

/**
 * Compose the complete application configuration.
 *
 * @param {object} options
 * @param {object} options.defaults
 * @param {object} options.environmentConfig
 * @param {string} options.environment
 * @param {object} options.env
 * @param {boolean} options.freeze
 * @returns {object}
 */
export function resolveConfig({
  defaults,
  environmentConfig,
  environment,
  env = process.env,
  freeze = false
} = {}) {
  if (!isPlainObject(defaults)) {
    throw new ConfigResolverError(
      'Default configuration must be a JSON object.',
      {
        code: 'DEFAULT_CONFIGURATION_MISSING'
      }
    );
  }

  if (!isPlainObject(environmentConfig)) {
    throw new ConfigResolverError(
      'Environment configuration must be a JSON object.',
      {
        code: 'ENVIRONMENT_CONFIGURATION_MISSING'
      }
    );
  }

  const selectedEnvironment = normalizeEnvironmentName(
    environment ||
    env.NODE_ENV ||
    env.APP_ENV ||
    'development'
  );

  if (
    environmentConfig.name &&
    environmentConfig.name !== selectedEnvironment
  ) {
    throw new ConfigResolverError(
      'Environment configuration does not match the selected environment.',
      {
        code: 'ENVIRONMENT_CONFIGURATION_MISMATCH'
      }
    );
  }

  // Layer 1: defaults.
  // Layer 2: selected environment profile.
  let resolved = deepMergeConfig(
    defaults,
    environmentConfig
  );

  resolved.name = selectedEnvironment;

  // Layer 3: resolve secret and integration references.
  resolved = resolveEnvironmentReferences(
    resolved,
    env
  );

  // Layer 4: apply explicit environment-variable overrides.
  resolved = applyEnvironmentOverrides(
    resolved,
    env
  );

  resolved.name = selectedEnvironment;

  resolved.environment = {
    ...(resolved.environment || {}),
    name: selectedEnvironment,
    nodeEnv: selectedEnvironment,
    production: selectedEnvironment === 'production',
    debug: selectedEnvironment === 'development'
  };

  if (resolved.database) {
    resolved.database.driver = normalizeDatabaseDriver(
      resolved.database.driver
    );
  }

  assertSafeObject(resolved);

  return freeze
    ? deepFreezeConfig(resolved)
    : resolved;
}

// =============================================================================
// FREEZE
// =============================================================================

export function deepFreezeConfig(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  Object.freeze(value);

  for (const child of Object.values(value)) {
    deepFreezeConfig(child);
  }

  return value;
}

// =============================================================================
// EXPORTS
// =============================================================================

export const configResolver = Object.freeze({
  isPlainObject,
  cloneConfig,
  deepMergeConfig,
  normalizeEnvironmentName,
  resolveEnvironmentReferences,
  parseBoolean,
  parseInteger,
  parseStringList,
  applyEnvironmentOverrides,
  normalizeDatabaseDriver,
  resolveConfig,
  deepFreezeConfig
});

export default configResolver;
