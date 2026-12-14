/**
 * MedOrbits -- Configuration Validator
 * File: /config/config-validator.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Validate application configuration before startup.
 *
 * Responsibilities:
 *   - Validate runtime and application settings.
 *   - Enforce PostgreSQL-only database configuration.
 *   - Validate authentication and session secrets.
 *   - Validate URLs, ports, booleans, and numeric settings.
 *   - Validate CORS and production security settings.
 *   - Validate optional integration configuration.
 *   - Report actionable configuration errors.
 *
 * Notes:
 *   - This module does not load .env files.
 *   - This module does not connect to PostgreSQL.
 *   - Environment variables are read from process.env by default.
 */

'use strict';

const REQUIRED_SECRETS = [
  'JWT_SECRET',
  'SESSION_SECRET',
  'REFRESH_TOKEN_SECRET'
];

const BOOLEAN_KEYS = [
  'DB_ENABLED',
  'DB_SSL',
  'DB_SSL_REJECT_UNAUTHORIZED',
  'DB_AUTO_SYNC',
  'DB_AUTO_MIGRATE',
  'DB_RUN_MIGRATIONS_ON_START',
  'DB_SEED_AUTO',
  'DB_SEED_ON_START',
  'CORS_CREDENTIALS',
  'COOKIE_SECURE',
  'COOKIE_HTTP_ONLY',
  'RATE_LIMIT_ENABLED',
  'SMTP_ENABLED',
  'REDIS_ENABLED',
  'RAZORPAY_ENABLED',
  'STRIPE_ENABLED',
  'AI_ENABLED',
  'CAPTCHA_ENABLED',
  'JOBS_ENABLED',
  'WORKERS_ENABLED',
  'SCHEDULER_ENABLED',
  'HEALTH_CHECK_ENABLED',
  'ALLOW_INSECURE_COOKIES',
  'ALLOW_PRODUCTION_TEST_DATABASE',
  'TEST_DATABASE_ENABLED',
  'TEST_ALLOW_EXTERNAL_NETWORK',
  'TEST_ALLOW_PRODUCTION_ENDPOINTS',
  'TEST_ALLOW_REAL_PAYMENTS',
  'TEST_ALLOW_REAL_EMAIL',
  'TEST_ALLOW_REAL_AI'
];

const POSITIVE_NUMBER_KEYS = [
  'PORT',
  'DB_PORT',
  'DB_POOL_MAX',
  'DB_CONNECTION_TIMEOUT_MS',
  'DB_IDLE_TIMEOUT_MS',
  'DB_QUERY_TIMEOUT_MS',
  'DB_STATEMENT_TIMEOUT_MS',
  'DB_RETRY_ATTEMPTS',
  'DB_RETRY_DELAY_MS',
  'RATE_LIMIT_WINDOW_MS',
  'RATE_LIMIT_MAX',
  'JOB_CONCURRENCY',
  'SESSION_MAX_AGE',
  'JWT_EXPIRES_IN_SECONDS',
  'REFRESH_TOKEN_EXPIRES_IN_SECONDS'
];

const NON_NEGATIVE_NUMBER_KEYS = [
  'DB_POOL_MIN',
  'DB_POOL_IDLE_TIMEOUT_MS',
  'LOG_MAX_FILES',
  'LOG_MAX_SIZE_MB'
];

const URL_KEYS = [
  'APP_URL',
  'API_BASE_URL',
  'DATABASE_URL',
  'TEST_DATABASE_URL',
  'REDIS_URL',
  'SMTP_URL',
  'RAZORPAY_WEBHOOK_URL',
  'STRIPE_WEBHOOK_URL',
  'AI_API_URL'
];

const EMAIL_KEYS = [
  'SMTP_FROM_EMAIL',
  'SUPPORT_EMAIL',
  'ADMIN_EMAIL'
];

const PLACEHOLDER_SECRET_PATTERNS = [
  /^change[-_ ]?me$/i,
  /^your[-_ ]/i,
  /^replace[-_ ]/i,
  /^example$/i,
  /^placeholder$/i,
  /^secret$/i,
  /^password$/i,
  /^123456/,
  /^test$/i
];

class ConfigurationValidationError extends Error {
  constructor(errors = [], warnings = []) {
    super(
      `Configuration validation failed:\n${errors
        .map((error, index) => `${index + 1}. ${error}`)
        .join('\n')}`
    );

    this.name = 'ConfigurationValidationError';
    this.code = 'CONFIGURATION_VALIDATION_FAILED';
    this.errors = errors;
    this.warnings = warnings;
  }
}

function isPresent(value) {
  return value !== undefined &&
    value !== null &&
    String(value).trim() !== '';
}

function parseBoolean(value) {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim().toLowerCase();

  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }

  return null;
}

function parseNumber(value) {
  if (!isPresent(value)) {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

function isValidUrl(value, protocols = ['http:', 'https:']) {
  if (!isPresent(value)) {
    return false;
  }

  try {
    const parsed = new URL(value);

    return protocols.includes(parsed.protocol);
  } catch {
    return false;
  }
}

function isValidEmail(value) {
  if (!isPresent(value)) {
    return false;
  }

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());
}

function isPlaceholderSecret(value) {
  const secret = String(value || '').trim();

  if (!secret) {
    return true;
  }

  return PLACEHOLDER_SECRET_PATTERNS.some((pattern) =>
    pattern.test(secret)
  );
}

function addError(errors, message) {
  errors.push(message);
}

function addWarning(warnings, message) {
  warnings.push(message);
}

function validateRequired(env, errors) {
  const required = [
    'NODE_ENV',
    'APP_NAME',
    'APP_URL',
    'PORT',
    'DB_CLIENT',
    'DB_ENABLED'
  ];

  for (const key of required) {
    if (!isPresent(env[key])) {
      addError(errors, `Missing required environment variable: ${key}`);
    }
  }
}

function validateRuntime(env, errors) {
  const allowedEnvironments = [
    'development',
    'test',
    'production'
  ];

  if (
    isPresent(env.NODE_ENV) &&
    !allowedEnvironments.includes(env.NODE_ENV.trim().toLowerCase())
  ) {
    addError(
      errors,
      'NODE_ENV must be development, test, or production.'
    );
  }

  if (
    isPresent(env.PORT) &&
    (
      parseNumber(env.PORT) === null ||
      parseNumber(env.PORT) < 1 ||
      parseNumber(env.PORT) > 65535
    )
  ) {
    addError(errors, 'PORT must be an integer between 1 and 65535.');
  }

  if (
    isPresent(env.HOST) &&
    typeof env.HOST !== 'string'
  ) {
    addError(errors, 'HOST must be a valid hostname or IP address.');
  }
}

function validateBooleans(env, errors) {
  for (const key of BOOLEAN_KEYS) {
    if (!isPresent(env[key])) {
      continue;
    }

    if (parseBoolean(env[key]) === null) {
      addError(
        errors,
        `${key} must be a valid boolean: true or false.`
      );
    }
  }
}

function validateNumbers(env, errors) {
  for (const key of POSITIVE_NUMBER_KEYS) {
    if (!isPresent(env[key])) {
      continue;
    }

    const value = parseNumber(env[key]);

    if (value === null || value <= 0 || !Number.isInteger(value)) {
      addError(errors, `${key} must be a positive integer.`);
    }
  }

  for (const key of NON_NEGATIVE_NUMBER_KEYS) {
    if (!isPresent(env[key])) {
      continue;
    }

    const value = parseNumber(env[key]);

    if (value === null || value < 0 || !Number.isInteger(value)) {
      addError(errors, `${key} must be a non-negative integer.`);
    }
  }

  if (
    isPresent(env.DB_POOL_MIN) &&
    isPresent(env.DB_POOL_MAX)
  ) {
    const min = parseNumber(env.DB_POOL_MIN);
    const max = parseNumber(env.DB_POOL_MAX);

    if (min !== null && max !== null && min > max) {
      addError(
        errors,
        'DB_POOL_MIN cannot be greater than DB_POOL_MAX.'
      );
    }
  }
}

function validateDatabase(env, errors, warnings) {
  const enabled = parseBoolean(env.DB_ENABLED);

  if (enabled === false) {
    addWarning(
      warnings,
      'Database integration is disabled. Database-dependent features may not work.'
    );

    return;
  }

  if (
    isPresent(env.DB_CLIENT) &&
    env.DB_CLIENT.trim().toLowerCase() !== 'postgres'
  ) {
    addError(
      errors,
      'DB_CLIENT must be postgres. This application configuration is PostgreSQL-only.'
    );
  }

  if (isPresent(env.DB_PORT)) {
    const port = parseNumber(env.DB_PORT);

    if (port === null || port < 1 || port > 65535) {
      addError(
        errors,
        'DB_PORT must be an integer between 1 and 65535.'
      );
    }
  }

  const hasDatabaseUrl = isPresent(env.DATABASE_URL);
  const hasIndividualSettings = [
    'DB_HOST',
    'DB_NAME',
    'DB_USER'
  ].every((key) => isPresent(env[key]));

  if (!hasDatabaseUrl && !hasIndividualSettings) {
    addError(
      errors,
      'Configure DATABASE_URL or provide DB_HOST, DB_NAME, and DB_USER.'
    );
  }

  if (hasDatabaseUrl) {
    try {
      const databaseUrl = new URL(env.DATABASE_URL);

      if (
        !['postgres:', 'postgresql:'].includes(databaseUrl.protocol)
      ) {
        addError(
          errors,
          'DATABASE_URL must use the postgres:// or postgresql:// protocol.'
        );
      }
    } catch {
      addError(errors, 'DATABASE_URL is not a valid URL.');
    }
  }

  if (
    env.NODE_ENV === 'production' &&
    parseBoolean(env.DB_SSL) === false
  ) {
    addWarning(
      warnings,
      'DB_SSL is disabled in production. Confirm that the database connection is protected by an appropriate private network or transport security.'
    );
  }

  if (
    parseBoolean(env.DB_AUTO_SYNC) === true &&
    env.NODE_ENV === 'production'
  ) {
    addError(
      errors,
      'DB_AUTO_SYNC must be false in production. Use reviewed database migrations.'
    );
  }

  if (
    parseBoolean(env.DB_AUTO_MIGRATE) === true &&
    env.NODE_ENV === 'production'
  ) {
    addError(
      errors,
      'DB_AUTO_MIGRATE must be false in production. Run migrations through a controlled deployment process.'
    );
  }

  if (
    parseBoolean(env.DB_SEED_ON_START) === true &&
    env.NODE_ENV === 'production'
  ) {
    addError(
      errors,
      'DB_SEED_ON_START must be false in production.'
    );
  }
}

function validateSecrets(env, errors, warnings) {
  const environment = String(env.NODE_ENV || '').toLowerCase();

  if (environment === 'production') {
    for (const key of REQUIRED_SECRETS) {
      if (!isPresent(env[key])) {
        addError(
          errors,
          `${key} is required in production.`
        );

        continue;
      }

      if (isPlaceholderSecret(env[key])) {
        addError(
          errors,
          `${key} contains a placeholder or default value.`
        );
      }

      if (String(env[key]).length < 32) {
        addError(
          errors,
          `${key} must contain at least 32 characters in production.`
        );
      }
    }
  } else {
    for (const key of REQUIRED_SECRETS) {
      if (!isPresent(env[key])) {
        addWarning(
          warnings,
          `${key} is not configured. Authentication or session features may fail if enabled.`
        );
      }
    }
  }

  if (
    environment === 'production' &&
    isPresent(env.COOKIE_SECRET) &&
    (
      isPlaceholderSecret(env.COOKIE_SECRET) ||
      String(env.COOKIE_SECRET).length < 32
    )
  ) {
    addError(
      errors,
      'COOKIE_SECRET must be a non-placeholder secret of at least 32 characters.'
    );
  }
}

function validateUrls(env, errors) {
  for (const key of URL_KEYS) {
    if (!isPresent(env[key])) {
      continue;
    }

    if (key === 'DATABASE_URL') {
      continue;
    }

    if (key === 'TEST_DATABASE_URL') {
      try {
        const parsed = new URL(env[key]);

        if (
          !['postgres:', 'postgresql:'].includes(parsed.protocol)
        ) {
          addError(
            errors,
            'TEST_DATABASE_URL must use the PostgreSQL URL protocol.'
          );
        }
      } catch {
        addError(errors, 'TEST_DATABASE_URL is not a valid URL.');
      }

      continue;
    }

    const protocols = key === 'REDIS_URL'
      ? ['redis:', 'rediss:']
      : ['http:', 'https:'];

    if (!isValidUrl(env[key], protocols)) {
      addError(errors, `${key} is not a valid URL.`);
    }
  }
}

function validateCors(env, errors, warnings) {
  const corsValue =
    env.CORS_ALLOWED_ORIGINS ||
    env.CORS_ORIGIN ||
    env.ALLOWED_ORIGINS;

  if (!isPresent(corsValue)) {
    if (env.NODE_ENV === 'production') {
      addError(
        errors,
        'Configure CORS_ALLOWED_ORIGINS for production.'
      );
    }

    return;
  }

  const origins = String(corsValue)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  for (const origin of origins) {
    if (origin === '*') {
      if (parseBoolean(env.CORS_CREDENTIALS) === true) {
        addError(
          errors,
          'Wildcard CORS origins cannot be used with credentialed requests.'
        );
      }

      if (env.NODE_ENV === 'production') {
        addError(
          errors,
          'Wildcard CORS origins are not permitted in production.'
        );
      }

      continue;
    }

    if (!isValidUrl(origin, ['http:', 'https:'])) {
      addError(
        errors,
        `Invalid CORS origin: ${origin}`
      );
    }

    if (
      env.NODE_ENV === 'production' &&
      origin.startsWith('http://')
    ) {
      addWarning(
        warnings,
        `Production CORS origin uses HTTP: ${origin}`
      );
    }
  }
}

function validateCookies(env, errors, warnings) {
  const environment = String(env.NODE_ENV || '').toLowerCase();

  if (
    environment === 'production' &&
    parseBoolean(env.COOKIE_SECURE) === false
  ) {
    addError(
      errors,
      'COOKIE_SECURE must be true in production.'
    );
  }

  if (
    environment === 'production' &&
    parseBoolean(env.ALLOW_INSECURE_COOKIES) === true
  ) {
    addError(
      errors,
      'ALLOW_INSECURE_COOKIES must be false in production.'
    );
  }

  if (
    environment === 'production' &&
    parseBoolean(env.COOKIE_HTTP_ONLY) === false
  ) {
    addWarning(
      warnings,
      'COOKIE_HTTP_ONLY is disabled. Review the security implications.'
    );
  }
}

function validateIntegrations(env, errors, warnings) {
  const integrations = [
    {
      enabled: 'SMTP_ENABLED',
      required: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_FROM_EMAIL'],
      name: 'SMTP'
    },
    {
      enabled: 'RAZORPAY_ENABLED',
      required: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
      name: 'Razorpay'
    },
    {
      enabled: 'STRIPE_ENABLED',
      required: ['STRIPE_SECRET_KEY'],
      name: 'Stripe'
    },
    {
      enabled: 'AI_ENABLED',
      required: ['AI_API_URL', 'AI_API_KEY'],
      name: 'AI'
    },
    {
      enabled: 'REDIS_ENABLED',
      required: ['REDIS_URL'],
      name: 'Redis'
    },
    {
      enabled: 'CAPTCHA_ENABLED',
      required: ['CAPTCHA_SECRET_KEY'],
      name: 'CAPTCHA'
    }
  ];

  for (const integration of integrations) {
    const enabled = parseBoolean(env[integration.enabled]);

    if (enabled !== true) {
      continue;
    }

    const missing = integration.required.filter(
      (key) => !isPresent(env[key])
    );

    if (missing.length > 0) {
      addError(
        errors,
        `${integration.name} is enabled but missing: ${missing.join(', ')}.`
      );
    }
  }

  for (const key of EMAIL_KEYS) {
    if (isPresent(env[key]) && !isValidEmail(env[key])) {
      addError(errors, `${key} is not a valid email address.`);
    }
  }

  if (
    parseBoolean(env.RAZORPAY_ENABLED) === true &&
    isPresent(env.RAZORPAY_KEY_SECRET) &&
    isPlaceholderSecret(env.RAZORPAY_KEY_SECRET)
  ) {
    addError(errors, 'RAZORPAY_KEY_SECRET contains a placeholder value.');
  }

  if (
    parseBoolean(env.STRIPE_ENABLED) === true &&
    isPresent(env.STRIPE_SECRET_KEY) &&
    isPlaceholderSecret(env.STRIPE_SECRET_KEY)
  ) {
    addError(errors, 'STRIPE_SECRET_KEY contains a placeholder value.');
  }
}

function validateTestSafety(env, errors) {
  if (env.NODE_ENV !== 'test') {
    return;
  }

  const unsafeFlags = [
    'TEST_ALLOW_PRODUCTION_ENDPOINTS',
    'TEST_ALLOW_REAL_PAYMENTS',
    'TEST_ALLOW_REAL_EMAIL',
    'TEST_ALLOW_REAL_AI'
  ];

  for (const key of unsafeFlags) {
    if (parseBoolean(env[key]) === true) {
      addError(
        errors,
        `${key} must be false in the test environment.`
      );
    }
  }

  if (
    parseBoolean(env.TEST_DATABASE_ENABLED) === true &&
    isPresent(env.DATABASE_URL)
  ) {
    try {
      const databaseUrl = new URL(env.DATABASE_URL);
      const databaseName = databaseUrl.pathname.replace(/^\/+/, '');

      if (!databaseName.toLowerCase().includes('test')) {
        addError(
          errors,
          'Test DATABASE_URL must point to a clearly named test database.'
        );
      }
    } catch {
      // DATABASE_URL format is reported by validateDatabase().
    }
  }

  if (
    parseBoolean(env.ALLOW_PRODUCTION_TEST_DATABASE) === true
  ) {
    addError(
      errors,
      'ALLOW_PRODUCTION_TEST_DATABASE must never be enabled in test mode.'
    );
  }
}

function validateLegacyDatabaseSettings(env, errors) {
  const legacyKeys = [
    'MONGODB_URI',
    'MONGO_URI',
    'MONGO_URL',
    'MONGODB_URL'
  ];

  for (const key of legacyKeys) {
    if (isPresent(env[key])) {
      addError(
        errors,
        `${key} is not supported. MedOrbits uses PostgreSQL configuration.`
      );
    }
  }
}

function validateConfiguration(env = process.env, options = {}) {
  const errors = [];
  const warnings = [];

  if (!env || typeof env !== 'object') {
    throw new TypeError(
      'Configuration environment must be an object.'
    );
  }

  validateRequired(env, errors);
  validateRuntime(env, errors);
  validateBooleans(env, errors);
  validateNumbers(env, errors);
  validateDatabase(env, errors, warnings);
  validateSecrets(env, errors, warnings);
  validateUrls(env, errors);
  validateCors(env, errors, warnings);
  validateCookies(env, errors, warnings);
  validateIntegrations(env, errors, warnings);
  validateTestSafety(env, errors);
  validateLegacyDatabaseSettings(env, errors);

  const result = {
    valid: errors.length === 0,
    environment: env.NODE_ENV || 'unknown',
    application: env.APP_NAME || 'MedOrbits',
    database: 'postgres',
    errors,
    warnings
  };

  if (errors.length > 0 && options.throwOnError !== false) {
    throw new ConfigurationValidationError(errors, warnings);
  }

  return result;
}

function assertValidConfiguration(env = process.env) {
  return validateConfiguration(env, {
    throwOnError: true
  });
}

function getConfigurationReport(env = process.env) {
  return validateConfiguration(env, {
    throwOnError: false
  });
}

module.exports = {
  ConfigurationValidationError,
  validateConfiguration,
  assertValidConfiguration,
  getConfigurationReport,
  parseBoolean,
  parseNumber,
  isValidUrl,
  isValidEmail
};
