'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /packages/config/env.schema.js
 * Version: 1.0.0
 * Runtime: Node.js >= 20
 *
 * PURPOSE
 *   - Validate environment variables.
 *   - Validate development, production and test configuration.
 *   - Reject invalid ports, secrets and database settings.
 *   - Support PostgreSQL and MySQL.
 *   - Prevent unsafe production configuration.
 *
 * DEPENDENCY
 *   npm install zod
 * =============================================================================
 */

import { z } from 'zod';

// =============================================================================
// CONSTANTS
// =============================================================================

export const ENVIRONMENTS = Object.freeze([
  'development',
  'production',
  'test'
]);

export const DATABASE_DRIVERS = Object.freeze([
  'postgres',
  'postgresql',
  'mysql',
  'mariadb'
]);

const SECRET_MIN_LENGTH = 32;

const DEFAULT_PORT = 5000;

// =============================================================================
// COMMON SCHEMAS
// =============================================================================

const booleanSchema = z.preprocess((value) => {
  if (typeof value === 'boolean') return value;

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();

    if (['true', '1', 'yes', 'on'].includes(normalized)) {
      return true;
    }

    if (['false', '0', 'no', 'off'].includes(normalized)) {
      return false;
    }
  }

  return value;
}, z.boolean());

const integerSchema = z.coerce
  .number()
  .int()
  .finite();

const positiveIntegerSchema = integerSchema
  .positive();

const portSchema = integerSchema
  .min(0)
  .max(65535);

const urlSchema = z.string()
  .trim()
  .url();

const nonEmptyString = z.string()
  .trim()
  .min(1);

const secretSchema = z.string()
  .min(SECRET_MIN_LENGTH);

const optionalSecretSchema = z.string()
  .min(SECRET_MIN_LENGTH)
  .optional();

const optionalString = z.string()
  .trim()
  .optional();

// =============================================================================
// DATABASE SCHEMA
// =============================================================================

export const databaseEnvSchema = z.object({
  DB_CLIENT: z.enum(DATABASE_DRIVERS)
    .default('postgres'),

  DB_DRIVER: z.enum(DATABASE_DRIVERS)
    .optional(),

  DB_HOST: nonEmptyString
    .default('127.0.0.1'),

  DB_PORT: portSchema
    .default(5432),

  DB_NAME: nonEmptyString,

  DB_USER: nonEmptyString,

  DB_PASSWORD: optionalString,

  DATABASE_URL: urlSchema.optional(),

  TEST_DATABASE_URL: urlSchema.optional(),

  DB_SSL: booleanSchema
    .default(false),

  DB_SSL_REJECT_UNAUTHORIZED: booleanSchema
    .default(true),

  DB_POOL_MIN: integerSchema
    .min(0)
    .default(1),

  DB_POOL_MAX: positiveIntegerSchema
    .default(10),

  DB_CONNECTION_TIMEOUT_MS: positiveIntegerSchema
    .default(30000),

  DB_IDLE_TIMEOUT_MS: positiveIntegerSchema
    .default(10000),

  DB_STATEMENT_TIMEOUT_MS: positiveIntegerSchema
    .default(30000),

  DB_LOGGING: booleanSchema
    .default(false)
}).passthrough().superRefine((data, ctx) => {
  if (data.DB_POOL_MIN > data.DB_POOL_MAX) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['DB_POOL_MIN'],
      message: 'DB_POOL_MIN cannot exceed DB_POOL_MAX.'
    });
  }

  const isTest = process.env.NODE_ENV === 'test';

  if (isTest && !data.TEST_DATABASE_URL && !data.DB_NAME) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['TEST_DATABASE_URL'],
      message: 'A test database must be configured.'
    });
  }

  if (
    !data.DATABASE_URL &&
    !data.TEST_DATABASE_URL &&
    (!data.DB_HOST || !data.DB_NAME || !data.DB_USER)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Database host, name and user are required.'
    });
  }
});

// =============================================================================
// SERVER SCHEMA
// =============================================================================

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(ENVIRONMENTS)
    .default('development'),

  HOST: nonEmptyString
    .default('0.0.0.0'),

  PORT: portSchema
    .default(DEFAULT_PORT),

  TRUST_PROXY: optionalString,

  REQUEST_TIMEOUT_MS: positiveIntegerSchema
    .default(30000),

  HEADERS_TIMEOUT_MS: positiveIntegerSchema
    .default(35000),

  KEEP_ALIVE_TIMEOUT_MS: positiveIntegerSchema
    .default(5000),

  SHUTDOWN_TIMEOUT_MS: positiveIntegerSchema
    .default(10000),

  BODY_LIMIT: nonEmptyString
    .default('10mb'),

  LOG_LEVEL: z.enum([
    'fatal',
    'error',
    'warn',
    'info',
    'debug',
    'trace'
  ]).default('debug')
}).passthrough();

// =============================================================================
// SECURITY SCHEMA
// =============================================================================

export const securityEnvSchema = z.object({
  SESSION_SECRET: optionalSecretSchema,

  JWT_ACCESS_SECRET: optionalSecretSchema,

  JWT_REFRESH_SECRET: optionalSecretSchema,

  COOKIE_SECURE: booleanSchema
    .optional(),

  COOKIE_HTTP_ONLY: booleanSchema
    .default(true),

  COOKIE_SAME_SITE: z.enum([
    'strict',
    'lax',
    'none'
  ]).default('lax'),

  HTTPS_ENABLED: booleanSchema
    .default(false),

  HELMET_ENABLED: booleanSchema
    .default(true),

  RATE_LIMIT_ENABLED: booleanSchema
    .default(true),

  RATE_LIMIT_WINDOW_MS: positiveIntegerSchema
    .default(900000),

  RATE_LIMIT_MAX: positiveIntegerSchema
    .default(100),

  CORS_ALLOWED_ORIGINS: optionalString
}).passthrough();

// =============================================================================
// REDIS SCHEMA
// =============================================================================

export const redisEnvSchema = z.object({
  REDIS_ENABLED: booleanSchema
    .default(false),

  REDIS_URL: urlSchema.optional(),

  REDIS_HOST: nonEmptyString
    .default('127.0.0.1'),

  REDIS_PORT: portSchema
    .default(6379),

  REDIS_PASSWORD: optionalString,

  REDIS_DB: integerSchema
    .min(0)
    .default(0)
}).passthrough();

// =============================================================================
// EMAIL SCHEMA
// =============================================================================

export const emailEnvSchema = z.object({
  EMAIL_ENABLED: booleanSchema
    .default(false),

  EMAIL_PROVIDER: z.enum([
    'mock',
    'smtp',
    'ses',
    'sendgrid',
    'resend'
  ]).default('mock'),

  EMAIL_FROM: z.string()
    .email()
    .optional(),

  SMTP_HOST: optionalString,

  SMTP_PORT: portSchema
    .optional(),

  SMTP_USER: optionalString,

  SMTP_PASSWORD: optionalString,

  SMTP_SECURE: booleanSchema
    .default(false)
}).passthrough();

// =============================================================================
// PAYMENT SCHEMA
// =============================================================================

export const paymentEnvSchema = z.object({
  PAYMENTS_ENABLED: booleanSchema
    .default(false),

  PAYMENT_MODE: z.enum([
    'test',
    'live'
  ]).default('test'),

  PAYMENT_PROVIDER: z.enum([
    'razorpay',
    'stripe',
    'disabled'
  ]).default('disabled'),

  RAZORPAY_KEY_ID: optionalString,

  RAZORPAY_KEY_SECRET: optionalString,

  RAZORPAY_WEBHOOK_SECRET: optionalString,

  STRIPE_SECRET_KEY: optionalString,

  STRIPE_WEBHOOK_SECRET: optionalString
}).passthrough();

// =============================================================================
// AI AND EXTERNAL INTEGRATIONS
// =============================================================================

export const integrationEnvSchema = z.object({
  AI_ENABLED: booleanSchema
    .default(false),

  AI_PROVIDER: z.enum([
    'openai',
    'disabled'
  ]).default('disabled'),

  OPENAI_API_KEY: optionalString,

  AI_MODEL: optionalString,

  AI_API_URL: urlSchema.optional(),

  SMS_ENABLED: booleanSchema
    .default(false),

  ANALYTICS_ENABLED: booleanSchema
    .default(false),

  ERROR_REPORTING_ENABLED: booleanSchema
    .default(false)
}).passthrough();

// =============================================================================
// STORAGE SCHEMA
// =============================================================================

export const storageEnvSchema = z.object({
  UPLOAD_DIR: nonEmptyString
    .default('storage/uploads'),

  UPLOAD_MAX_FILE_SIZE: positiveIntegerSchema
    .default(10485760),

  STORAGE_PROVIDER: z.enum([
    'local',
    's3',
    'object',
    'memory'
  ]).default('local'),

  STORAGE_BUCKET: optionalString,

  STORAGE_REGION: optionalString,

  STORAGE_ACCESS_KEY: optionalString,

  STORAGE_SECRET_KEY: optionalString
}).passthrough();

// =============================================================================
// OBSERVABILITY SCHEMA
// =============================================================================

export const observabilityEnvSchema = z.object({
  METRICS_ENABLED: booleanSchema
    .default(true),

  TRACING_ENABLED: booleanSchema
    .default(false),

  HEALTH_CHECKS_ENABLED: booleanSchema
    .default(true),

  SENTRY_DSN: urlSchema.optional()
}).passthrough();

// =============================================================================
// COMPLETE ENVIRONMENT SCHEMA
// =============================================================================

export const envSchema = z.object({
  ...serverEnvSchema.shape,
  ...databaseEnvSchema.shape,
  ...securityEnvSchema.shape,
  ...redisEnvSchema.shape,
  ...emailEnvSchema.shape,
  ...paymentEnvSchema.shape,
  ...integrationEnvSchema.shape,
  ...storageEnvSchema.shape,
  ...observabilityEnvSchema.shape,

  APP_NAME: nonEmptyString
    .default('MedOrbits Global'),

  APP_VERSION: nonEmptyString
    .default('3.2.2'),

  APP_URL: urlSchema
    .optional(),

  FRONTEND_URL: urlSchema
    .optional(),

  API_BASE_URL: urlSchema
    .optional(),

  TIMEZONE: nonEmptyString
    .default('Asia/Kolkata'),

  DEFAULT_LOCALE: nonEmptyString
    .default('en-IN'),

  ALLOWED_ORIGINS: optionalString,

  NODE_OPTIONS: optionalString,

  npm_config_loglevel: optionalString
}).passthrough().superRefine((data, ctx) => {
  const production = data.NODE_ENV === 'production';
  const test = data.NODE_ENV === 'test';

  if (data.DB_POOL_MIN > data.DB_POOL_MAX) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['DB_POOL_MIN'],
      message: 'Database pool minimum exceeds maximum.'
    });
  }

  if (production) {
    if (!data.SESSION_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SESSION_SECRET'],
        message: 'SESSION_SECRET is required in production.'
      });
    }

    if (!data.JWT_ACCESS_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_SECRET'],
        message: 'JWT_ACCESS_SECRET is required in production.'
      });
    }

    if (!data.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET is required in production.'
      });
    }

    if (!data.HTTPS_ENABLED) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['HTTPS_ENABLED'],
        message: 'HTTPS must be enabled in production.'
      });
    }

    if (data.COOKIE_SECURE === false) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'Secure cookies are required in production.'
      });
    }

    if (
      data.PAYMENTS_ENABLED &&
      data.PAYMENT_MODE !== 'live'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PAYMENT_MODE'],
        message: 'Enabled production payments must use live mode.'
      });
    }

    if (
      data.DB_SSL === false &&
      !data.DATABASE_URL
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DB_SSL'],
        message: 'Production database SSL must be enabled.'
      });
    }
  }

  if (test) {
    if (
      data.PAYMENTS_ENABLED &&
      data.PAYMENT_MODE === 'live'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PAYMENT_MODE'],
        message: 'Live payments are forbidden in test mode.'
      });
    }

    if (data.EMAIL_ENABLED && data.EMAIL_PROVIDER !== 'mock') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['EMAIL_PROVIDER'],
        message: 'Test mode must use mock email delivery.'
      });
    }
  }

  if (
    data.COOKIE_SAME_SITE === 'none' &&
    data.COOKIE_SECURE === false
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['COOKIE_SAME_SITE'],
      message: 'SameSite=None requires secure cookies.'
    });
  }

  if (
    data.DB_CLIENT === 'mysql' ||
    data.DB_CLIENT === 'mariadb'
  ) {
    if (!data.DB_PORT && !data.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DB_PORT'],
        message: 'MySQL requires a valid database port.'
      });
    }
  }
});

// =============================================================================
// VALIDATION FUNCTIONS
// =============================================================================

/**
 * Validate environment variables.
 *
 * @param {NodeJS.ProcessEnv|Record<string, unknown>} source
 * @returns {z.infer<typeof envSchema>}
 */
export function validateEnvironment(source = process.env) {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
      code: issue.code
    }));

    const error = new Error(
      `Environment validation failed:\n${details
        .map((item) => `${item.path}: ${item.message}`)
        .join('\n')}`
    );

    error.name = 'EnvironmentValidationError';
    error.code = 'ENV_VALIDATION_FAILED';
    error.details = details;

    throw error;
  }

  return Object.freeze(result.data);
}

/**
 * Validate without throwing.
 */
export function safeValidateEnvironment(source = process.env) {
  return envSchema.safeParse(source);
}

/**
 * Check whether the application is running in production.
 */
export function isProductionEnvironment(source = process.env) {
  return String(source.NODE_ENV || '').toLowerCase() === 'production';
}

/**
 * Check whether the application is running in development.
 */
export function isDevelopmentEnvironment(source = process.env) {
  return String(source.NODE_ENV || 'development').toLowerCase() ===
    'development';
}

/**
 * Check whether the application is running in test mode.
 */
export function isTestEnvironment(source = process.env) {
  return String(source.NODE_ENV || '').toLowerCase() === 'test';
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export default Object.freeze({
  envSchema,
  databaseEnvSchema,
  serverEnvSchema,
  securityEnvSchema,
  redisEnvSchema,
  emailEnvSchema,
  paymentEnvSchema,
  integrationEnvSchema,
  storageEnvSchema,
  observabilityEnvSchema,
  validateEnvironment,
  safeValidateEnvironment,
  isProductionEnvironment,
  isDevelopmentEnvironment,
  isTestEnvironment
});
