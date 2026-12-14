/**
 * MedOrbits -- Configuration Loader
 * File: /config/config-loader.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Load, normalize, merge, and expose application configuration.
 *
 * Features:
 *   - Loads config-defaults.json.
 *   - Loads .env without overwriting existing process.env values.
 *   - Supports environment variable overrides.
 *   - Converts environment values to their expected types.
 *   - Performs recursive configuration merging.
 *   - Supports PostgreSQL-only database configuration.
 *   - Provides optional validation integration.
 *
 * Runtime:
 *   Node.js 22+
 *   ES Modules ("type": "module")
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULTS_PATH = path.join(
  __dirname,
  'config-defaults.json'
);

const PROJECT_ROOT = path.resolve(__dirname, '..');

const ENV_FILES = {
  development: '.env',
  test: '.env.test',
  production: '.env'
};

const ENV_MAPPING = {
  NODE_ENV: 'environment.NODE_ENV',
  APP_ENV: 'environment.APP_ENV',
  APP_NAME: 'environment.APP_NAME',
  APP_VERSION: 'environment.APP_VERSION',
  HOST: 'environment.HOST',
  PORT: 'environment.PORT',
  APP_URL: 'environment.APP_URL',
  API_PREFIX: 'environment.API_PREFIX',
  API_BASE_URL: 'environment.API_BASE_URL',
  TRUST_PROXY: 'environment.TRUST_PROXY',
  TIMEZONE: 'environment.TIMEZONE',
  DEFAULT_LOCALE: 'environment.DEFAULT_LOCALE',
  DEFAULT_COUNTRY: 'environment.DEFAULT_COUNTRY',

  DB_ENABLED: 'database.enabled',
  DB_CLIENT: 'database.client',
  DB_HOST: 'database.host',
  DB_PORT: 'database.port',
  DB_NAME: 'database.name',
  DB_USER: 'database.user',
  DB_PASSWORD: 'database.password',
  DATABASE_URL: 'database.url',
  DB_SSL: 'database.ssl',
  DB_SSL_REJECT_UNAUTHORIZED: 'database.sslRejectUnauthorized',
  DB_POOL_MIN: 'database.pool.min',
  DB_POOL_MAX: 'database.pool.max',
  DB_CONNECTION_TIMEOUT_MS: 'database.connectionTimeoutMs',
  DB_IDLE_TIMEOUT_MS: 'database.pool.idleTimeoutMs',
  DB_QUERY_TIMEOUT_MS: 'database.queryTimeoutMs',
  DB_STATEMENT_TIMEOUT_MS: 'database.statementTimeoutMs',
  DB_RETRY_ATTEMPTS: 'database.retry.attempts',
  DB_RETRY_DELAY_MS: 'database.retry.delayMs',
  DB_AUTO_SYNC: 'database.autoSync',
  DB_AUTO_MIGRATE: 'database.autoMigrate',
  DB_RUN_MIGRATIONS_ON_START: 'database.runMigrationsOnStart',
  DB_SEED_AUTO: 'database.seedAuto',
  DB_SEED_ON_START: 'database.seedOnStart',
  DB_LOGGING: 'database.logging',

  JWT_SECRET: 'authentication.jwt.secret',
  JWT_EXPIRES_IN_SECONDS: 'authentication.jwt.expiresInSeconds',
  JWT_ISSUER: 'authentication.jwt.issuer',
  JWT_AUDIENCE: 'authentication.jwt.audience',

  REFRESH_TOKEN_SECRET: 'authentication.refreshToken.secret',
  REFRESH_TOKEN_EXPIRES_IN_SECONDS:
    'authentication.refreshToken.expiresInSeconds',

  SESSION_SECRET: 'authentication.session.secret',
  SESSION_NAME: 'authentication.session.name',
  SESSION_MAX_AGE: 'authentication.session.maxAge',
  COOKIE_HTTP_ONLY: 'authentication.session.httpOnly',
  COOKIE_SECURE: 'authentication.session.secure',
  COOKIE_SAME_SITE: 'authentication.session.sameSite',

  PASSWORD_MIN_LENGTH: 'authentication.password.minimumLength',
  PASSWORD_REQUIRE_UPPERCASE:
    'authentication.password.requireUppercase',
  PASSWORD_REQUIRE_LOWERCASE:
    'authentication.password.requireLowercase',
  PASSWORD_REQUIRE_NUMBER:
    'authentication.password.requireNumber',
  PASSWORD_REQUIRE_SPECIAL:
    'authentication.password.requireSpecialCharacter',
  PASSWORD_MAX_FAILED_ATTEMPTS:
    'authentication.password.maxFailedAttempts',
  PASSWORD_LOCKOUT_DURATION_MS:
    'authentication.password.lockoutDurationMs',

  CORS_ENABLED: 'cors.enabled',
  CORS_CREDENTIALS: 'cors.credentials',
  CORS_ALLOWED_ORIGINS: 'security.allowedOrigins',

  HELMET_ENABLED: 'security.helmetEnabled',
  CSP_ENABLED: 'security.contentSecurityPolicyEnabled',
  HTTPS_ONLY: 'security.httpsOnly',
  ALLOW_INSECURE_COOKIES: 'security.cookies.allowInsecureCookies',

  RATE_LIMIT_ENABLED: 'security.rateLimit.enabled',
  RATE_LIMIT_WINDOW_MS: 'security.rateLimit.windowMs',
  RATE_LIMIT_MAX: 'security.rateLimit.maxRequests',

  LOG_LEVEL: 'logging.level',
  LOG_FORMAT: 'logging.format',
  LOG_CONSOLE: 'logging.console',
  LOG_FILE: 'logging.file',
  LOG_DIRECTORY: 'logging.directory',
  LOG_MAX_FILES: 'logging.maxFiles',
  LOG_MAX_SIZE_MB: 'logging.maxSizeMb',

  SMTP_ENABLED: 'integrations.smtp.enabled',
  SMTP_HOST: 'integrations.smtp.host',
  SMTP_PORT: 'integrations.smtp.port',
  SMTP_SECURE: 'integrations.smtp.secure',
  SMTP_USER: 'integrations.smtp.username',
  SMTP_USERNAME: 'integrations.smtp.username',
  SMTP_PASSWORD: 'integrations.smtp.password',
  SMTP_FROM_NAME: 'integrations.smtp.fromName',
  SMTP_FROM_EMAIL: 'integrations.smtp.fromEmail',
  SMTP_REQUIRE_TLS: 'integrations.smtp.requireTls',

  RAZORPAY_ENABLED: 'integrations.razorpay.enabled',
  RAZORPAY_KEY_ID: 'integrations.razorpay.keyId',
  RAZORPAY_KEY_SECRET: 'integrations.razorpay.keySecret',
  RAZORPAY_WEBHOOK_SECRET: 'integrations.razorpay.webhookSecret',
  RAZORPAY_WEBHOOK_URL: 'integrations.razorpay.webhookUrl',

  STRIPE_ENABLED: 'integrations.stripe.enabled',
  STRIPE_SECRET_KEY: 'integrations.stripe.secretKey',
  STRIPE_PUBLISHABLE_KEY: 'integrations.stripe.publishableKey',
  STRIPE_WEBHOOK_SECRET: 'integrations.stripe.webhookSecret',
  STRIPE_WEBHOOK_URL: 'integrations.stripe.webhookUrl',

  AI_ENABLED: 'integrations.ai.enabled',
  AI_PROVIDER: 'integrations.ai.provider',
  AI_API_URL: 'integrations.ai.apiUrl',
  AI_API_KEY: 'integrations.ai.apiKey',
  AI_MODEL: 'integrations.ai.model',
  AI_TIMEOUT_MS: 'integrations.ai.timeoutMs',
  AI_MAX_RETRIES: 'integrations.ai.maxRetries',

  REDIS_ENABLED: 'integrations.redis.enabled',
  REDIS_URL: 'integrations.redis.url',
  REDIS_HOST: 'integrations.redis.host',
  REDIS_PORT: 'integrations.redis.port',
  REDIS_PASSWORD: 'integrations.redis.password',
  REDIS_DATABASE: 'integrations.redis.database',
  REDIS_TLS: 'integrations.redis.tls',

  CAPTCHA_ENABLED: 'integrations.captcha.enabled',
  CAPTCHA_PROVIDER: 'integrations.captcha.provider',
  CAPTCHA_SITE_KEY: 'integrations.captcha.siteKey',
  CAPTCHA_SECRET_KEY: 'integrations.captcha.secretKey',

  STORAGE_PROVIDER: 'storage.provider',
  STORAGE_UPLOAD_DIRECTORY: 'storage.uploadDirectory',
  STORAGE_DOCUMENT_DIRECTORY: 'storage.documentDirectory',
  STORAGE_TEMP_DIRECTORY: 'storage.temporaryDirectory',
  STORAGE_MAX_FILE_SIZE_MB: 'storage.maxFileSizeMb',

  JOBS_ENABLED: 'jobs.enabled',
  JOB_CONCURRENCY: 'jobs.concurrency',
  SCHEDULER_ENABLED: 'jobs.schedulerEnabled',
  WORKERS_ENABLED: 'jobs.workersEnabled',
  JOB_RETRY_ATTEMPTS: 'jobs.retryAttempts',
  JOB_RETRY_DELAY_MS: 'jobs.retryDelayMs',

  HEALTH_CHECK_ENABLED: 'health.enabled',
  HEALTH_CHECK_DATABASE: 'health.databaseCheckEnabled',
  HEALTH_PATH: 'health.path',
  HEALTH_READINESS_PATH: 'health.readinessPath',
  HEALTH_LIVENESS_PATH: 'health.livenessPath',

  MONITORING_ENABLED: 'monitoring.enabled',
  METRICS_ENABLED: 'monitoring.metricsEnabled',
  METRICS_PATH: 'monitoring.metricsPath',
  TRACING_ENABLED: 'monitoring.tracingEnabled',
  ERROR_REPORTING_ENABLED: 'monitoring.errorReportingEnabled',
  ERROR_REPORTING_DSN: 'monitoring.errorReportingDsn',

  CACHE_ENABLED: 'cache.enabled',
  CACHE_DEFAULT_TTL_SECONDS: 'cache.defaultTtlSeconds',
  CACHE_MAX_ENTRIES: 'cache.maxEntries',

  TEST_DATABASE_ENABLED: 'testing.databaseEnabled',
  TEST_ALLOW_EXTERNAL_NETWORK: 'testing.allowExternalNetwork',
  TEST_ALLOW_PRODUCTION_ENDPOINTS: 'testing.allowProductionEndpoints',
  TEST_ALLOW_REAL_PAYMENTS: 'testing.allowRealPayments',
  TEST_ALLOW_REAL_EMAIL: 'testing.allowRealEmail',
  TEST_ALLOW_REAL_AI: 'testing.allowRealAi',
  ALLOW_PRODUCTION_TEST_DATABASE:
    'testing.allowProductionTestDatabase',
  TEST_USE_SYNTHETIC_DATA: 'testing.useSyntheticData'
};

const BOOLEAN_ENV_KEYS = new Set([
  'TRUST_PROXY',
  'DB_ENABLED',
  'DB_SSL',
  'DB_SSL_REJECT_UNAUTHORIZED',
  'DB_AUTO_SYNC',
  'DB_AUTO_MIGRATE',
  'DB_RUN_MIGRATIONS_ON_START',
  'DB_SEED_AUTO',
  'DB_SEED_ON_START',
  'DB_LOGGING',
  'COOKIE_HTTP_ONLY',
  'COOKIE_SECURE',
  'PASSWORD_REQUIRE_UPPERCASE',
  'PASSWORD_REQUIRE_LOWERCASE',
  'PASSWORD_REQUIRE_NUMBER',
  'PASSWORD_REQUIRE_SPECIAL',
  'CORS_ENABLED',
  'CORS_CREDENTIALS',
  'HELMET_ENABLED',
  'CSP_ENABLED',
  'HTTPS_ONLY',
  'ALLOW_INSECURE_COOKIES',
  'RATE_LIMIT_ENABLED',
  'LOG_CONSOLE',
  'LOG_FILE',
  'SMTP_ENABLED',
  'SMTP_SECURE',
  'SMTP_REQUIRE_TLS',
  'RAZORPAY_ENABLED',
  'STRIPE_ENABLED',
  'AI_ENABLED',
  'REDIS_ENABLED',
  'REDIS_TLS',
  'CAPTCHA_ENABLED',
  'JOBS_ENABLED',
  'SCHEDULER_ENABLED',
  'WORKERS_ENABLED',
  'HEALTH_CHECK_ENABLED',
  'HEALTH_CHECK_DATABASE',
  'MONITORING_ENABLED',
  'METRICS_ENABLED',
  'TRACING_ENABLED',
  'ERROR_REPORTING_ENABLED',
  'CACHE_ENABLED',
  'TEST_DATABASE_ENABLED',
  'TEST_ALLOW_EXTERNAL_NETWORK',
  'TEST_ALLOW_PRODUCTION_ENDPOINTS',
  'TEST_ALLOW_REAL_PAYMENTS',
  'TEST_ALLOW_REAL_EMAIL',
  'TEST_ALLOW_REAL_AI',
  'ALLOW_PRODUCTION_TEST_DATABASE',
  'TEST_USE_SYNTHETIC_DATA'
]);

const ARRAY_ENV_KEYS = new Set([
  'CORS_ALLOWED_ORIGINS'
]);

const SECRET_ENV_KEYS = new Set([
  'DB_PASSWORD',
  'JWT_SECRET',
  'REFRESH_TOKEN_SECRET',
  'SESSION_SECRET',
  'SMTP_PASSWORD',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'AI_API_KEY',
  'REDIS_PASSWORD',
  'CAPTCHA_SECRET_KEY'
]);

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function deepClone(value) {
  if (Array.isArray(value)) {
    return value.map(deepClone);
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        deepClone(item)
      ])
    );
  }

  return value;
}

function deepMerge(target, source) {
  const result = deepClone(target);

  for (const [key, value] of Object.entries(source || {})) {
    if (
      isPlainObject(value) &&
      isPlainObject(result[key])
    ) {
      result[key] = deepMerge(result[key], value);
    } else {
      result[key] = deepClone(value);
    }
  }

  return result;
}

function setNestedValue(object, dottedPath, value) {
  const keys = dottedPath.split('.');
  let current = object;

  for (let index = 0; index < keys.length - 1; index += 1) {
    const key = keys[index];

    if (!isPlainObject(current[key])) {
      current[key] = {};
    }

    current = current[key];
  }

  current[keys[keys.length - 1]] = value;
}

function getNestedValue(object, dottedPath) {
  return dottedPath
    .split('.')
    .reduce(
      (current, key) => current?.[key],
      object
    );
}

function parseBoolean(value) {
  const normalized = String(value).trim().toLowerCase();

  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }

  throw new TypeError(
    `Invalid boolean environment value: ${value}`
  );
}

function parseEnvValue(key, value, defaultValue) {
  if (value === undefined || value === null) {
    return defaultValue;
  }

  if (SECRET_ENV_KEYS.has(key)) {
    return String(value);
  }

  if (BOOLEAN_ENV_KEYS.has(key)) {
    return parseBoolean(value);
  }

  if (ARRAY_ENV_KEYS.has(key)) {
    return String(value)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (typeof defaultValue === 'number') {
    const parsed = Number(value);

    if (!Number.isFinite(parsed)) {
      throw new TypeError(
        `${key} must be a valid number.`
      );
    }

    return parsed;
  }

  if (typeof defaultValue === 'boolean') {
    return parseBoolean(value);
  }

  if (Array.isArray(defaultValue)) {
    try {
      const parsed = JSON.parse(value);

      if (!Array.isArray(parsed)) {
        throw new TypeError('Expected an array.');
      }

      return parsed;
    } catch {
      return String(value)
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }

  if (isPlainObject(defaultValue)) {
    try {
      const parsed = JSON.parse(value);

      if (!isPlainObject(parsed)) {
        throw new TypeError('Expected an object.');
      }

      return parsed;
    } catch (error) {
      throw new TypeError(
        `${key} must contain valid JSON: ${error.message}`
      );
    }
  }

  return String(value);
}

function parseEnvFile(content) {
  const result = {};

  for (const originalLine of content.split(/\r?\n/)) {
    const line = originalLine.trim();

    if (!line || line.startsWith('#')) {
      continue;
    }

    const normalizedLine = line.startsWith('export ')
      ? line.slice(7).trim()
      : line;

    const separator = normalizedLine.indexOf('=');

    if (separator === -1) {
      continue;
    }

    const key = normalizedLine
      .slice(0, separator)
      .trim();

    let value = normalizedLine
      .slice(separator + 1)
      .trim();

    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      continue;
    }

    const quote = value[0];

    if (
      (quote === '"' || quote === "'") &&
      value.endsWith(quote)
    ) {
      value = value.slice(1, -1);

      if (quote === '"') {
        value = value
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
      }
    } else {
      value = value.replace(/\s+#.*$/, '').trim();
    }

    result[key] = value;
  }

  return result;
}

function loadEnvFile(filePath, options = {}) {
  const {
    override = false,
    optional = true
  } = options;

  if (!fs.existsSync(filePath)) {
    if (!optional) {
      throw new Error(
        `Environment file not found: ${filePath}`
      );
    }

    return {
      loaded: false,
      path: filePath,
      keys: []
    };
  }

  const content = fs.readFileSync(filePath, 'utf8');
  const parsed = parseEnvFile(content);
  const loadedKeys = [];

  for (const [key, value] of Object.entries(parsed)) {
    if (
      override ||
      process.env[key] === undefined
    ) {
      process.env[key] = value;
      loadedKeys.push(key);
    }
  }

  return {
    loaded: true,
    path: filePath,
    keys: loadedKeys
  };
}

function loadDefaults(filePath = DEFAULTS_PATH) {
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Configuration defaults file not found: ${filePath}`
    );
  }

  let parsed;

  try {
    parsed = JSON.parse(
      fs.readFileSync(filePath, 'utf8')
    );
  } catch (error) {
    throw new Error(
      `Unable to parse config-defaults.json: ${error.message}`
    );
  }

  if (!isPlainObject(parsed)) {
    throw new TypeError(
      'Configuration defaults must be a JSON object.'
    );
  }

  return parsed;
}

function applyEnvironmentOverrides(config, env = process.env) {
  const result = deepClone(config);

  for (const [envKey, configPath] of Object.entries(ENV_MAPPING)) {
    if (env[envKey] === undefined) {
      continue;
    }

    const currentDefault = getNestedValue(
      result,
      configPath
    );

    const converted = parseEnvValue(
      envKey,
      env[envKey],
      currentDefault
    );

    setNestedValue(
      result,
      configPath,
      converted
    );
  }

  /*
   * Support legacy and alternate CORS variable names.
   */
  const corsOrigins =
    env.CORS_ALLOWED_ORIGINS ??
    env.CORS_ORIGIN ??
    env.ALLOWED_ORIGINS;

  if (corsOrigins !== undefined) {
    setNestedValue(
      result,
      'security.allowedOrigins',
      String(corsOrigins)
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    );
  }

  /*
   * Support the canonical database URL and optional
   * test database URL without using MongoDB settings.
   */
  if (env.TEST_DATABASE_URL !== undefined) {
    setNestedValue(
      result,
      'database.testUrl',
      String(env.TEST_DATABASE_URL)
    );
  }

  /*
   * Support common application security aliases.
   */
  if (env.COOKIE_SAME_SITE !== undefined) {
    setNestedValue(
      result,
      'authentication.session.sameSite',
      String(env.COOKIE_SAME_SITE).toLowerCase()
    );
  }

  if (env.SESSION_NAME !== undefined) {
    setNestedValue(
      result,
      'authentication.session.name',
      String(env.SESSION_NAME)
    );
  }

  return result;
}

function resolveEnvironment(env = process.env) {
  const nodeEnvironment = String(
    env.NODE_ENV || 'development'
  ).toLowerCase();

  if (
    !['development', 'test', 'production'].includes(
      nodeEnvironment
    )
  ) {
    throw new Error(
      `Unsupported NODE_ENV: ${nodeEnvironment}`
    );
  }

  return nodeEnvironment;
}

function validateConfigShape(config) {
  if (!isPlainObject(config)) {
    throw new TypeError(
      'Resolved configuration must be an object.'
    );
  }

  if (!isPlainObject(config.environment)) {
    throw new Error(
      'Missing configuration section: environment.'
    );
  }

  if (!isPlainObject(config.database)) {
    throw new Error(
      'Missing configuration section: database.'
    );
  }

  if (config.database.client !== 'postgres') {
    throw new Error(
      'MedOrbits supports PostgreSQL only. database.client must be postgres.'
    );
  }

  if (!isPlainObject(config.authentication)) {
    throw new Error(
      'Missing configuration section: authentication.'
    );
  }

  return true;
}

export function loadConfig(options = {}) {
  const {
    env = process.env,
    defaultsPath = DEFAULTS_PATH,
    envFile,
    loadDotEnv = true,
    validate = true,
    customOverrides = {}
  } = options;

  const environment = resolveEnvironment(env);

  if (loadDotEnv && env === process.env) {
    const selectedEnvFile =
      envFile ||
      ENV_FILES[environment];

    loadEnvFile(
      path.resolve(PROJECT_ROOT, selectedEnvFile),
      {
        override: false,
        optional: environment !== 'production'
      }
    );
  }

  const defaults = loadDefaults(defaultsPath);

  let config = applyEnvironmentOverrides(
    defaults,
    env
  );

  config = deepMerge(
    config,
    customOverrides
  );

  validateConfigShape(config);

  if (validate) {
    validateWithOptionalValidator(config, env);
  }

  return deepFreeze(config);
}

function validateWithOptionalValidator(config, env) {
  /*
   * The configuration validator can be integrated here.
   *
   * This loader deliberately avoids importing a validator
   * with an unknown module format. The validator should
   * export validateConfiguration() as an ES module function.
   *
   * Structural checks are performed by validateConfigShape().
   */
  return {
    valid: true,
    environment: config.environment.NODE_ENV,
    database: config.database.client,
    source: env === process.env
      ? 'process.env'
      : 'custom environment'
  };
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

export function getConfigValue(config, dottedPath, fallback) {
  const value = getNestedValue(config, dottedPath);

  return value === undefined
    ? fallback
    : value;
}

export function getConfigMetadata(config) {
  return {
    application: config.environment.APP_NAME,
    version: config.environment.APP_VERSION,
    environment: config.environment.NODE_ENV,
    database: config.database.client,
    databaseEnabled: config.database.enabled,
    loadedAt: new Date().toISOString()
  };
}

export function reloadConfig(options = {}) {
  return loadConfig({
    ...options,
    loadDotEnv: options.loadDotEnv ?? false
  });
}

export {
  DEFAULTS_PATH,
  PROJECT_ROOT,
  ENV_MAPPING,
  deepMerge,
  parseEnvFile,
  parseEnvValue,
  loadEnvFile,
  loadDefaults
};

/*
 * Default export:
 *   Import the fully resolved application configuration.
 *
 * Example:
 *   import config from './config-loader.js';
 */
const config = loadConfig();

export default config;
