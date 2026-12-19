'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /packages/config/constants.js
 * Module: Configuration Constants
 * Version: 1.0.0
 * Runtime: Node.js >= 20
 *
 * PURPOSE
 *   - Centralize configuration-related constants.
 *   - Prevent duplicated environment and service identifiers.
 *   - Standardize configuration paths.
 *   - Define supported integrations and security policies.
 *
 * RULES
 *   - No secrets or credentials in this file.
 *   - Constants must remain environment-independent.
 *   - Environment-specific values belong in environments/*.json.
 * =============================================================================
 */

// =============================================================================
// APPLICATION
// =============================================================================

export const APPLICATION = Object.freeze({
  NAME: 'MedOrbits Global',
  SHORT_NAME: 'MedOrbits',
  DEFAULT_LOCALE: 'en-IN',
  DEFAULT_TIMEZONE: 'Asia/Kolkata',
  DEFAULT_CURRENCY: 'INR',
  API_PREFIX: '/api/v1',
  API_VERSION: 'v1'
});

// =============================================================================
// CONFIGURATION FILES
// =============================================================================

export const CONFIG_FILES = Object.freeze({
  DEFAULTS: 'config-defaults.json',
  SCHEMA: 'config-schema.json',
  DEVELOPMENT: 'development.json',
  PRODUCTION: 'production.json',
  TEST: 'test.json'
});

export const CONFIG_DIRECTORIES = Object.freeze({
  ENVIRONMENTS: 'environments',
  SCHEMAS: 'schemas'
});

// =============================================================================
// ENVIRONMENTS
// =============================================================================

export const ENVIRONMENTS = Object.freeze({
  DEFAULT: 'default',
  DEVELOPMENT: 'development',
  PRODUCTION: 'production',
  TEST: 'test'
});

export const SUPPORTED_ENVIRONMENTS = Object.freeze([
  ENVIRONMENTS.DEVELOPMENT,
  ENVIRONMENTS.PRODUCTION,
  ENVIRONMENTS.TEST
]);

export const ENVIRONMENT_ALIASES = Object.freeze({
  dev: ENVIRONMENTS.DEVELOPMENT,
  development: ENVIRONMENTS.DEVELOPMENT,
  prod: ENVIRONMENTS.PRODUCTION,
  production: ENVIRONMENTS.PRODUCTION,
  test: ENVIRONMENTS.TEST,
  testing: ENVIRONMENTS.TEST
});

// =============================================================================
// DATABASE
// =============================================================================

export const DATABASE_DRIVERS = Object.freeze({
  POSTGRESQL: 'postgresql',
  MYSQL: 'mysql'
});

export const DATABASE_DRIVER_ALIASES = Object.freeze({
  pg: DATABASE_DRIVERS.POSTGRESQL,
  postgres: DATABASE_DRIVERS.POSTGRESQL,
  postgresql: DATABASE_DRIVERS.POSTGRESQL,
  mysql: DATABASE_DRIVERS.MYSQL,
  mariadb: DATABASE_DRIVERS.MYSQL
});

export const DATABASE_DEFAULTS = Object.freeze({
  DRIVER: DATABASE_DRIVERS.POSTGRESQL,
  HOST: '127.0.0.1',
  POSTGRES_PORT: 5432,
  MYSQL_PORT: 3306,
  POOL_MIN: 1,
  POOL_MAX: 10,
  CONNECTION_TIMEOUT_MS: 10000,
  IDLE_TIMEOUT_MS: 30000,
  STATEMENT_TIMEOUT_MS: 30000
});

export const DATABASE_ENV_KEYS = Object.freeze([
  'DB_CLIENT',
  'DB_DRIVER',
  'DB_HOST',
  'DB_PORT',
  'DB_NAME',
  'DB_USER',
  'DB_PASSWORD',
  'DATABASE_URL',
  'TEST_DATABASE_URL',
  'DB_SSL'
]);

// =============================================================================
// SERVER
// =============================================================================

export const SERVER_DEFAULTS = Object.freeze({
  HOST: '127.0.0.1',
  PORT: 5000,
  REQUEST_TIMEOUT_MS: 30000,
  HEADERS_TIMEOUT_MS: 35000,
  KEEP_ALIVE_TIMEOUT_MS: 5000,
  SHUTDOWN_TIMEOUT_MS: 10000,
  BODY_LIMIT: '2mb'
});

export const SERVER_LIMITS = Object.freeze({
  MIN_PORT: 0,
  MAX_PORT: 65535,
  MIN_TIMEOUT_MS: 1000,
  MAX_TIMEOUT_MS: 300000
});

// =============================================================================
// SECURITY
// =============================================================================

export const SECURITY_DEFAULTS = Object.freeze({
  HTTPS_ONLY: false,
  HELMET_ENABLED: true,
  CORS_ENABLED: true,
  CSRF_ENABLED: true,
  RATE_LIMIT_ENABLED: true,
  REQUEST_ID_ENABLED: true,
  SECURITY_HEADERS: true,
  PRIVATE_UPLOADS_BY_DEFAULT: true
});

export const SECURITY_LIMITS = Object.freeze({
  MIN_PASSWORD_LENGTH: 10,
  MAX_PASSWORD_LENGTH: 128,
  PRODUCTION_SECRET_MIN_LENGTH: 32,
  MAX_LOGIN_ATTEMPTS: 10,
  MAX_REQUEST_BODY_BYTES: 2097152
});

export const SESSION_DEFAULTS = Object.freeze({
  COOKIE_NAME: 'medorbits.sid',
  HTTP_ONLY: true,
  SECURE: false,
  SAME_SITE: 'lax',
  MAX_AGE_MS: 86400000
});

export const JWT_DEFAULTS = Object.freeze({
  ACCESS_EXPIRES_IN: '15m',
  REFRESH_EXPIRES_IN: '7d',
  ISSUER: 'medorbits',
  AUDIENCE: 'medorbits-api'
});

export const SECURITY_ENV_KEYS = Object.freeze([
  'SESSION_SECRET',
  'JWT_SECRET',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'COOKIE_SECRET'
]);

// =============================================================================
// RATE LIMITING
// =============================================================================

export const RATE_LIMIT_DEFAULTS = Object.freeze({
  WINDOW_MS: 900000,
  MAX_REQUESTS: 100,
  AUTH_WINDOW_MS: 900000,
  AUTH_MAX_REQUESTS: 10
});

// =============================================================================
// LOGGING
// =============================================================================

export const LOG_LEVELS = Object.freeze({
  SILENT: 'silent',
  FATAL: 'fatal',
  ERROR: 'error',
  WARN: 'warn',
  INFO: 'info',
  DEBUG: 'debug',
  TRACE: 'trace'
});

export const SUPPORTED_LOG_LEVELS = Object.freeze(
  Object.values(LOG_LEVELS)
);

export const LOG_FORMATS = Object.freeze({
  JSON: 'json',
  PRETTY: 'pretty',
  TEXT: 'text'
});

export const LOGGING_DEFAULTS = Object.freeze({
  LEVEL: LOG_LEVELS.INFO,
  FORMAT: LOG_FORMATS.JSON,
  CONSOLE: true,
  FILE_ENABLED: false,
  DIRECTORY: 'logs',
  MAX_FILES: 5,
  MAX_SIZE: '10m'
});

export const SENSITIVE_LOG_FIELDS = Object.freeze([
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'authorization',
  'cookie',
  'secret',
  'apiKey',
  'DATABASE_URL',
  'SESSION_SECRET',
  'JWT_SECRET',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'PAYMENT_WEBHOOK_SECRET'
]);

// =============================================================================
// REDIS AND CACHE
// =============================================================================

export const REDIS_DEFAULTS = Object.freeze({
  ENABLED: false,
  HOST: '127.0.0.1',
  PORT: 6379,
  DATABASE: 0,
  CONNECT_TIMEOUT_MS: 5000,
  KEY_PREFIX: 'medorbits:'
});

export const CACHE_DEFAULTS = Object.freeze({
  ENABLED: false,
  PROVIDER: 'memory',
  DEFAULT_TTL_SECONDS: 300,
  MAX_ENTRIES: 1000
});

// =============================================================================
// UPLOADS AND FILE STORAGE
// =============================================================================

export const UPLOAD_DEFAULTS = Object.freeze({
  ENABLED: true,
  STORAGE: 'local',
  DIRECTORY: 'storage/uploads',
  MAX_FILE_SIZE_BYTES: 10485760,
  MAX_FILES_PER_REQUEST: 10,
  PRIVATE_BY_DEFAULT: true,
  SIGNED_URL_EXPIRY_SECONDS: 300
});

export const ALLOWED_UPLOAD_MIME_TYPES = Object.freeze([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp'
]);

export const STORAGE_PROVIDERS = Object.freeze({
  LOCAL: 'local',
  MEMORY: 'memory',
  OBJECT: 'object',
  S3: 's3',
  MOCK: 'mock'
});

// =============================================================================
// EMAIL
// =============================================================================

export const EMAIL_PROVIDERS = Object.freeze({
  SMTP: 'smtp',
  MOCK: 'mock',
  NONE: 'none'
});

export const EMAIL_DEFAULTS = Object.freeze({
  ENABLED: false,
  PROVIDER: EMAIL_PROVIDERS.MOCK,
  SECURE: false,
  CAPTURE_MESSAGES: false
});

// =============================================================================
// NOTIFICATIONS
// =============================================================================

export const NOTIFICATION_CHANNELS = Object.freeze({
  IN_APP: 'in_app',
  EMAIL: 'email',
  SMS: 'sms',
  PUSH: 'push'
});

export const NOTIFICATION_DEFAULTS = Object.freeze({
  ENABLED: true,
  IN_APP: true,
  EMAIL: false,
  SMS: false,
  PUSH: false,
  WORKER_ENABLED: false,
  POLL_INTERVAL_MS: 5000,
  BATCH_SIZE: 25,
  MAX_ATTEMPTS: 3
});

// =============================================================================
// PAYMENTS
// =============================================================================

export const PAYMENT_MODES = Object.freeze({
  TEST: 'test',
  LIVE: 'live'
});

export const PAYMENT_PROVIDERS = Object.freeze({
  NONE: 'none',
  RAZORPAY: 'razorpay',
  STRIPE: 'stripe',
  PAYU: 'payu',
  CASHFREE: 'cashfree'
});

export const PAYMENT_DEFAULTS = Object.freeze({
  ENABLED: false,
  MODE: PAYMENT_MODES.TEST,
  CURRENCY: 'INR',
  PROVIDER: PAYMENT_PROVIDERS.NONE,
  WEBHOOK_SIGNATURE_REQUIRED: true,
  IDEMPOTENCY_REQUIRED: true
});

// =============================================================================
// INTEGRATIONS
// =============================================================================

export const INTEGRATION_DEFAULTS = Object.freeze({
  AI_ENABLED: false,
  AI_TIMEOUT_MS: 30000,
  AI_MAX_RETRIES: 2,
  STORAGE_ENABLED: false,
  ANALYTICS_ENABLED: false
});

export const INTEGRATION_ENV_KEYS = Object.freeze([
  'AI_API_KEY',
  'AI_API_URL',
  'AI_MODEL',
  'FILE_STORAGE_PROVIDER',
  'FILE_STORAGE_BUCKET',
  'FILE_STORAGE_REGION',
  'FILE_STORAGE_ACCESS_KEY',
  'FILE_STORAGE_SECRET_KEY',
  'ANALYTICS_PROVIDER',
  'ERROR_REPORTING_DSN'
]);

// =============================================================================
// FEATURE FLAGS
// =============================================================================

export const FEATURE_FLAGS = Object.freeze({
  PUBLISHING: 'publishing',
  ADMISSIONS: 'admissions',
  COLLEGE_DIRECTORY: 'collegeDirectory',
  UNIVERSITY_DIRECTORY: 'universityDirectory',
  CAREER_SERVICES: 'careerServices',
  JOB_PORTAL: 'jobPortal',
  RECRUITMENT: 'recruitment',
  COUNSELLING: 'counselling',
  SUBSCRIPTIONS: 'subscriptions',
  PAYMENTS: 'payments',
  AI_ASSISTANT: 'aiAssistant'
});

export const DEFAULT_FEATURE_FLAGS = Object.freeze({
  publishing: true,
  admissions: true,
  collegeDirectory: true,
  universityDirectory: true,
  careerServices: true,
  jobPortal: true,
  recruitment: true,
  counselling: true,
  subscriptions: false,
  payments: false,
  aiAssistant: false
});

// =============================================================================
// API
// =============================================================================

export const API_DEFAULTS = Object.freeze({
  PREFIX: '/api/v1',
  VERSION: 'v1',
  BODY_LIMIT: '2mb',
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
  INCLUDE_REQUEST_ID: true,
  INCLUDE_DEBUG_DETAILS: false
});

// =============================================================================
// OBSERVABILITY
// =============================================================================

export const OBSERVABILITY_DEFAULTS = Object.freeze({
  HEALTH_CHECKS: true,
  METRICS: false,
  TRACING: false,
  PERFORMANCE_MONITORING: true,
  ERROR_REPORTING: false
});

// =============================================================================
// TESTING
// =============================================================================

export const TEST_DEFAULTS = Object.freeze({
  FRAMEWORK: 'node:test',
  TIMEOUT_MS: 10000,
  COVERAGE_ENABLED: true,
  COVERAGE_LINES: 80,
  COVERAGE_FUNCTIONS: 80,
  COVERAGE_BRANCHES: 75,
  COVERAGE_STATEMENTS: 80,
  CLEANUP_BETWEEN_TESTS: true,
  TRANSACTION_ROLLBACK: true,
  PARALLEL_EXECUTION: false
});

// =============================================================================
// ENVIRONMENT VARIABLE MAPPING
// =============================================================================

export const ENVIRONMENT_VARIABLES = Object.freeze({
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
  ALLOWED_ORIGINS: 'frontend.allowedOrigins',
  CORS_ALLOWED_ORIGINS: 'frontend.allowedOrigins',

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
  JWT_SECRET: 'security.jwt.accessSecret',
  JWT_ACCESS_SECRET: 'security.jwt.accessSecret',
  JWT_REFRESH_SECRET: 'security.jwt.refreshSecret',

  PAYMENT_PROVIDER: 'payments.provider',
  PAYMENT_PUBLIC_KEY: 'payments.publicKey',
  PAYMENT_SECRET_KEY: 'payments.secretKey',
  PAYMENT_WEBHOOK_SECRET: 'payments.webhookSecret',

  AI_API_KEY: 'integrations.ai.apiKey',
  AI_API_URL: 'integrations.ai.apiUrl',
  AI_MODEL: 'integrations.ai.model'
});

// =============================================================================
// CONFIGURATION SECURITY
// =============================================================================

export const CONFIG_SECURITY = Object.freeze({
  BLOCKED_KEYS: Object.freeze([
    '__proto__',
    'prototype',
    'constructor'
  ]),
  SECRET_MINIMUM_LENGTH: SECRET_MINIMUM_LENGTH,
  ALLOW_UNKNOWN_ENVIRONMENTS: false,
  ALLOW_PRODUCTION_DEBUG: false,
  ALLOW_LIVE_PAYMENTS_IN_TEST: false,
  ALLOW_AUTOMATIC_PRODUCTION_MIGRATIONS: false
});

// =============================================================================
// EXPORT ALL CONSTANTS
// =============================================================================

export const CONFIG_CONSTANTS = Object.freeze({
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
  CONFIG_SECURITY
});

export default CONFIG_CONSTANTS;
