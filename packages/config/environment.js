/**
 * MedOrbits -- Runtime Environment Configuration
 * File: /config/environment.js
 * Version: 3.1.0
 *
 * Purpose:
 * - Load and validate environment variables.
 * - Validate against config/env.schema.json.
 * - Apply safe application defaults.
 * - Configure PostgreSQL connection settings.
 * - Configure authentication and security.
 * - Configure publishing automation.
 * - Expose immutable runtime configuration.
 *
 * Requirements:
 * - Node.js >= 22
 * - ES Modules
 *
 * Dependencies:
 * - ./env.schema.js
 * - ./constants.js
 * - ./env.schema.json
 *
 * IMPORTANT:
 * Load dotenv before importing this module.
 */

import {
  assertValidEnvironment,
  loadEnvironmentSchema,
} from "./env.schema.js";

import {
  APP,
  DEFAULTS,
  ENVIRONMENTS,
  LOG_LEVELS,
  PAYMENT_PROVIDERS,
  STORAGE_PROVIDERS,
} from "./constants.js";

import path from "node:path";
import { fileURLToPath } from "node:url";

// ============================================================
// MODULE CONFIGURATION
// ============================================================

const CONFIG_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url),
);

const DEFAULT_SCHEMA_PATH = path.join(
  CONFIG_DIRECTORY,
  "env.schema.json",
);

const ALLOWED_ENVIRONMENTS = Object.values(ENVIRONMENTS);
const ALLOWED_LOG_LEVELS = Object.values(LOG_LEVELS);

const ALLOWED_JWT_ALGORITHMS = Object.freeze([
  "HS256",
  "HS384",
  "HS512",
]);

// ============================================================
// CONFIGURATION ERROR
// ============================================================

export class EnvironmentConfigurationError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = "EnvironmentConfigurationError";
    this.code = "ENVIRONMENT_CONFIGURATION_ERROR";
  }
}

// ============================================================
// VALUE READERS
// ============================================================

function readString(
  environment,
  name,
  fallback = undefined,
) {
  const value = environment[name];

  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  return String(value).trim();
}

function readInteger(
  environment,
  name,
  fallback,
  options = {},
) {
  const {
    min = Number.MIN_SAFE_INTEGER,
    max = Number.MAX_SAFE_INTEGER,
  } = options;

  const raw = readString(environment, name);

  if (raw === undefined) {
    return fallback;
  }

  if (!/^-?\d+$/.test(raw)) {
    throw new EnvironmentConfigurationError(
      `${name} must be an integer.`,
    );
  }

  const value = Number(raw);

  if (
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new EnvironmentConfigurationError(
      `${name} must be between ${min} and ${max}.`,
    );
  }

  return value;
}

function readBoolean(
  environment,
  name,
  fallback,
) {
  const raw = readString(environment, name);

  if (raw === undefined) {
    return fallback;
  }

  const normalized = raw.toLowerCase();

  if (
    ["true", "1", "yes"].includes(normalized)
  ) {
    return true;
  }

  if (
    ["false", "0", "no"].includes(normalized)
  ) {
    return false;
  }

  throw new EnvironmentConfigurationError(
    `${name} must be true or false.`,
  );
}

function readList(
  environment,
  name,
  fallback = [],
) {
  const raw = readString(environment, name);

  if (raw === undefined) {
    return [...fallback];
  }

  return [
    ...new Set(
      raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

// ============================================================
// ENUM VALIDATION
// ============================================================

function validateEnvironmentName(environment) {
  const nodeEnvironment = readString(
    environment,
    "NODE_ENV",
    ENVIRONMENTS.DEVELOPMENT,
  );

  if (
    !ALLOWED_ENVIRONMENTS.includes(nodeEnvironment)
  ) {
    throw new EnvironmentConfigurationError(
      `NODE_ENV must be one of: ${ALLOWED_ENVIRONMENTS.join(", ")}.`,
    );
  }

  return nodeEnvironment;
}

function validateLogLevel(environment) {
  const level = readString(
    environment,
    "LOG_LEVEL",
    DEFAULTS.LOG_LEVEL,
  );

  if (!ALLOWED_LOG_LEVELS.includes(level)) {
    throw new EnvironmentConfigurationError(
      `LOG_LEVEL must be one of: ${ALLOWED_LOG_LEVELS.join(", ")}.`,
    );
  }

  return level;
}

function validateSameSite(value) {
  const normalized = value.toLowerCase();

  if (
    !["strict", "lax", "none"].includes(normalized)
  ) {
    throw new EnvironmentConfigurationError(
      "COOKIE_SAME_SITE must be strict, lax, or none.",
    );
  }

  return normalized;
}

function validatePaymentProvider(value) {
  const normalized = value.toLowerCase();

  if (
    !Object.values(PAYMENT_PROVIDERS).includes(normalized)
  ) {
    throw new EnvironmentConfigurationError(
      "PAYMENT_PROVIDER is invalid.",
    );
  }

  return normalized;
}

function validateStorageProvider(value) {
  const normalized = value.toLowerCase();

  if (
    !Object.values(STORAGE_PROVIDERS).includes(normalized)
  ) {
    throw new EnvironmentConfigurationError(
      "STORAGE_PROVIDER is invalid.",
    );
  }

  return normalized;
}

function validateJWTAlgorithm(value) {
  if (!ALLOWED_JWT_ALGORITHMS.includes(value)) {
    throw new EnvironmentConfigurationError(
      `JWT_ALGORITHM must be one of: ${ALLOWED_JWT_ALGORITHMS.join(", ")}.`,
    );
  }

  return value;
}

function validateURL(value, name) {
  if (!value) {
    return undefined;
  }

  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    throw new EnvironmentConfigurationError(
      `${name} must be a valid URL.`,
    );
  }

  if (
    !["http:", "https:"].includes(parsed.protocol)
  ) {
    throw new EnvironmentConfigurationError(
      `${name} must use HTTP or HTTPS.`,
    );
  }

  return value;
}

// ============================================================
// PRODUCTION VALIDATION
// ============================================================

function validateProductionConfiguration(config) {
  if (!config.IS_PRODUCTION) {
    return;
  }

  const errors = [];

  if (
    config.DB_ENABLED &&
    !config.DATABASE_URL
  ) {
    errors.push(
      "DATABASE_URL is required when the production database is enabled.",
    );
  }

  if (
    !config.SESSION_SECRET ||
    config.SESSION_SECRET.length < 32
  ) {
    errors.push(
      "SESSION_SECRET must contain at least 32 characters.",
    );
  }

  if (
    !config.JWT_SECRET ||
    config.JWT_SECRET.length < 32
  ) {
    errors.push(
      "JWT_SECRET must contain at least 32 characters.",
    );
  }

  if (!config.APP_URL) {
    errors.push(
      "APP_URL is required in production.",
    );
  }

  if (!config.COOKIE_SECURE) {
    errors.push(
      "COOKIE_SECURE must be true in production.",
    );
  }

  if (
    config.COOKIE_SAME_SITE === "none" &&
    !config.COOKIE_SECURE
  ) {
    errors.push(
      "COOKIE_SECURE must be true when COOKIE_SAME_SITE is none.",
    );
  }

  if (
    config.STORAGE_PROVIDER === STORAGE_PROVIDERS.S3 &&
    (
      !config.AWS_REGION ||
      !config.AWS_S3_BUCKET
    )
  ) {
    errors.push(
      "AWS_REGION and AWS_S3_BUCKET are required for S3 storage.",
    );
  }

  if (
    config.PUBLISHING_ENABLED &&
    config.PUBLISHING_REQUIRE_AUTH &&
    !config.JWT_SECRET
  ) {
    errors.push(
      "JWT_SECRET is required for authenticated publishing.",
    );
  }

  if (errors.length > 0) {
    throw new EnvironmentConfigurationError(
      `Production configuration is invalid:\n- ${errors.join("\n- ")}`,
    );
  }
}

// ============================================================
// CONFIGURATION BUILDER
// ============================================================

function buildConfiguration(source) {
  const nodeEnvironment = validateEnvironmentName(source);

  const isProduction =
    nodeEnvironment === ENVIRONMENTS.PRODUCTION;

  const cookieSameSite = validateSameSite(
    readString(
      source,
      "COOKIE_SAME_SITE",
      "lax",
    ),
  );

  const databaseSSL = readBoolean(
    source,
    "DATABASE_SSL",
    isProduction,
  );

  const databaseSSLRejectUnauthorized = readBoolean(
    source,
    "DATABASE_SSL_REJECT_UNAUTHORIZED",
    true,
  );

  const databaseClient = readString(
    source,
    "DB_CLIENT",
    "postgres",
  ).toLowerCase();

  if (databaseClient !== "postgres") {
    throw new EnvironmentConfigurationError(
      "DB_CLIENT must be postgres.",
    );
  }

  const databaseEnabled = readBoolean(
    source,
    "DB_ENABLED",
    true,
  );

  const jwtAlgorithm = validateJWTAlgorithm(
    readString(
      source,
      "JWT_ALGORITHM",
      "HS256",
    ),
  );

  const config = {
    // --------------------------------------------------------
    // APPLICATION
    // --------------------------------------------------------

    APP_NAME: APP.NAME,
    APP_VERSION: APP.VERSION,
    APP_DESCRIPTION: APP.DESCRIPTION,

    DEFAULT_LOCALE: APP.DEFAULT_LOCALE,
    DEFAULT_TIMEZONE: APP.DEFAULT_TIMEZONE,
    DEFAULT_CURRENCY: APP.DEFAULT_CURRENCY,
    DEFAULT_COUNTRY: APP.DEFAULT_COUNTRY,

    NODE_ENV: nodeEnvironment,

    IS_PRODUCTION: isProduction,

    IS_DEVELOPMENT:
      nodeEnvironment === ENVIRONMENTS.DEVELOPMENT,

    IS_TEST:
      nodeEnvironment === ENVIRONMENTS.TEST,

    HOST: readString(
      source,
      "HOST",
      DEFAULTS.HOST,
    ),

    PORT: readInteger(
      source,
      "PORT",
      DEFAULTS.PORT,
      {
        min: 1,
        max: 65535,
      },
    ),

    // --------------------------------------------------------
    // DATABASE
    // --------------------------------------------------------

    DB_CLIENT: databaseClient,
    DB_ENABLED: databaseEnabled,

    DATABASE_URL: readString(
      source,
      "DATABASE_URL",
    ),

    DATABASE_SSL: databaseSSL,

    DATABASE_SSL_REJECT_UNAUTHORIZED:
      databaseSSLRejectUnauthorized,

    DB_POOL_MIN: readInteger(
      source,
      "DB_POOL_MIN",
      0,
      {
        min: 0,
        max: 100,
      },
    ),

    DB_POOL_MAX: readInteger(
      source,
      "DB_POOL_MAX",
      isProduction ? 10 : 5,
      {
        min: 1,
        max: 100,
      },
    ),

    DB_CONNECTION_TIMEOUT: readInteger(
      source,
      "DB_CONNECTION_TIMEOUT",
      10_000,
      {
        min: 1000,
        max: 120_000,
      },
    ),

    DB_IDLE_TIMEOUT: readInteger(
      source,
      "DB_IDLE_TIMEOUT",
      30_000,
      {
        min: 1000,
        max: 300_000,
      },
    ),

    DB_QUERY_TIMEOUT: readInteger(
      source,
      "DB_QUERY_TIMEOUT",
      30_000,
      {
        min: 1000,
        max: 300_000,
      },
    ),

    DB_STATEMENT_TIMEOUT: readInteger(
      source,
      "DB_STATEMENT_TIMEOUT",
      30_000,
      {
        min: 1000,
        max: 300_000,
      },
    ),

    DB_RETRY_ATTEMPTS: readInteger(
      source,
      "DB_RETRY_ATTEMPTS",
      3,
      {
        min: 0,
        max: 20,
      },
    ),

    DB_RETRY_DELAY_MS: readInteger(
      source,
      "DB_RETRY_DELAY_MS",
      2000,
      {
        min: 100,
        max: 60_000,
      },
    ),

    DB_HEALTH_CHECK_ENABLED: readBoolean(
      source,
      "DB_HEALTH_CHECK_ENABLED",
      true,
    ),

    DB_AUTO_SYNC: readBoolean(
      source,
      "DB_AUTO_SYNC",
      false,
    ),

    DB_AUTO_MIGRATE: readBoolean(
      source,
      "DB_AUTO_MIGRATE",
      false,
    ),

    // --------------------------------------------------------
    // AUTHENTICATION
    // --------------------------------------------------------

    JWT_SECRET: readString(
      source,
      "JWT_SECRET",
    ),

    JWT_ALGORITHM: jwtAlgorithm,

    JWT_ISSUER: readString(
      source,
      "JWT_ISSUER",
      "medorbits",
    ),

    JWT_AUDIENCE: readString(
      source,
      "JWT_AUDIENCE",
      "medorbits-users",
    ),

    JWT_ACCESS_TTL: readString(
      source,
      "JWT_ACCESS_TTL",
      "15m",
    ),

    JWT_REFRESH_TTL: readString(
      source,
      "JWT_REFRESH_TTL",
      "7d",
    ),

    SESSION_SECRET: readString(
      source,
      "SESSION_SECRET",
    ),

    ADMIN_TOKEN: readString(
      source,
      "ADMIN_TOKEN",
    ),

    PUBLISHING_JWT_SECRET: readString(
      source,
      "PUBLISHING_JWT_SECRET",
    ),

    // --------------------------------------------------------
    // SESSION AND COOKIES
    // --------------------------------------------------------

    COOKIE_SECURE: readBoolean(
      source,
      "COOKIE_SECURE",
      isProduction,
    ),

    COOKIE_HTTP_ONLY: readBoolean(
      source,
      "COOKIE_HTTP_ONLY",
      true,
    ),

    COOKIE_SAME_SITE: cookieSameSite,

    COOKIE_MAX_AGE_MS: readInteger(
      source,
      "COOKIE_MAX_AGE_MS",
      24 * 60 * 60 * 1000,
      {
        min: 60_000,
        max: 365 * 24 * 60 * 60 * 1000,
      },
    ),

    CSRF_ENABLED: readBoolean(
      source,
      "CSRF_ENABLED",
      true,
    ),

    // --------------------------------------------------------
    // URLS
    // --------------------------------------------------------

    APP_URL: validateURL(
      readString(source, "APP_URL"),
      "APP_URL",
    ),

    APP_BASE_URL: validateURL(
      readString(source, "APP_BASE_URL"),
      "APP_BASE_URL",
    ),

    FRONTEND_URL: validateURL(
      readString(source, "FRONTEND_URL"),
      "FRONTEND_URL",
    ),

    PUBLIC_SITE_URL: validateURL(
      readString(source, "PUBLIC_SITE_URL"),
      "PUBLIC_SITE_URL",
    ),

    API_BASE_URL: validateURL(
      readString(source, "API_BASE_URL"),
      "API_BASE_URL",
    ),

    API_PREFIX: readString(
      source,
      "API_PREFIX",
      "/api",
    ),

    // --------------------------------------------------------
    // CORS AND PROXY
    // --------------------------------------------------------

    CORS_ORIGINS: readList(
      source,
      "CORS_ORIGINS",
    ),

    ALLOWED_ORIGINS: readList(
      source,
      "ALLOWED_ORIGINS",
    ),

    TRUST_PROXY: readBoolean(
      source,
      "TRUST_PROXY",
      false,
    ),

    // --------------------------------------------------------
    // LOGGING
    // --------------------------------------------------------

    LOG_LEVEL: validateLogLevel(source),

    LOG_FORMAT: readString(
      source,
      "LOG_FORMAT",
      "json",
    ),

    // --------------------------------------------------------
    // RATE LIMITING
    // --------------------------------------------------------

    RATE_LIMIT_WINDOW_MS: readInteger(
      source,
      "RATE_LIMIT_WINDOW_MS",
      15 * 60 * 1000,
      {
        min: 1000,
        max: 24 * 60 * 60 * 1000,
      },
    ),

    RATE_LIMIT_MAX: readInteger(
      source,
      "RATE_LIMIT_MAX",
      100,
      {
        min: 1,
        max: 100_000,
      },
    ),

    // --------------------------------------------------------
    // AI
    // --------------------------------------------------------

    AI_API_KEY: readString(
      source,
      "AI_API_KEY",
    ),

    AI_API_URL: validateURL(
      readString(source, "AI_API_URL"),
      "AI_API_URL",
    ),

    AI_MODEL: readString(
      source,
      "AI_MODEL",
    ),

    // --------------------------------------------------------
    // EMAIL
    // --------------------------------------------------------

    SMTP_HOST: readString(
      source,
      "SMTP_HOST",
    ),

    SMTP_PORT: readInteger(
      source,
      "SMTP_PORT",
      587,
      {
        min: 1,
        max: 65535,
      },
    ),

    SMTP_USER: readString(
      source,
      "SMTP_USER",
    ),

    SMTP_PASSWORD: readString(
      source,
      "SMTP_PASSWORD",
    ),

    SMTP_FROM: readString(
      source,
      "SMTP_FROM",
    ),

    // --------------------------------------------------------
    // PAYMENTS
    // --------------------------------------------------------

    PAYMENT_PROVIDER: validatePaymentProvider(
      readString(
        source,
        "PAYMENT_PROVIDER",
        "none",
      ),
    ),

    RAZORPAY_KEY_ID: readString(
      source,
      "RAZORPAY_KEY_ID",
    ),

    RAZORPAY_KEY_SECRET: readString(
      source,
      "RAZORPAY_KEY_SECRET",
    ),

    RAZORPAY_WEBHOOK_SECRET: readString(
      source,
      "RAZORPAY_WEBHOOK_SECRET",
    ),

    STRIPE_SECRET_KEY: readString(
      source,
      "STRIPE_SECRET_KEY",
    ),

    STRIPE_WEBHOOK_SECRET: readString(
      source,
      "STRIPE_WEBHOOK_SECRET",
    ),

    // --------------------------------------------------------
    // STORAGE
    // --------------------------------------------------------

    STORAGE_PROVIDER: validateStorageProvider(
      readString(
        source,
        "STORAGE_PROVIDER",
        "local",
      ),
    ),

    UPLOAD_MAX_SIZE_MB: readInteger(
      source,
      "UPLOAD_MAX_SIZE_MB",
      10,
      {
        min: 1,
        max: 100,
      },
    ),

    AWS_REGION: readString(
      source,
      "AWS_REGION",
    ),

    AWS_S3_BUCKET: readString(
      source,
      "AWS_S3_BUCKET",
    ),

    AWS_ACCESS_KEY_ID: readString(
      source,
      "AWS_ACCESS_KEY_ID",
    ),

    AWS_SECRET_ACCESS_KEY: readString(
      source,
      "AWS_SECRET_ACCESS_KEY",
    ),

    // --------------------------------------------------------
    // REDIS AND MONITORING
    // --------------------------------------------------------

    REDIS_URL: readString(
      source,
      "REDIS_URL",
    ),

    SENTRY_DSN: readString(
      source,
      "SENTRY_DSN",
    ),

    // --------------------------------------------------------
    // PUBLISHING
    // --------------------------------------------------------

    PUBLISHING_ENABLED: readBoolean(
      source,
      "PUBLISHING_ENABLED",
      true,
    ),

    PUBLISHING_REQUIRE_AUTH: readBoolean(
      source,
      "PUBLISHING_REQUIRE_AUTH",
      true,
    ),

    PUBLISHING_ALLOW_PUBLIC_READ: readBoolean(
      source,
      "PUBLISHING_ALLOW_PUBLIC_READ",
      true,
    ),

    PUBLISHING_MAX_BODY_SIZE: readInteger(
      source,
      "PUBLISHING_MAX_BODY_SIZE",
      500_000,
      {
        min: 1000,
        max: 10_000_000,
      },
    ),

    PUBLISHING_MAX_REVISIONS: readInteger(
      source,
      "PUBLISHING_MAX_REVISIONS",
      50,
      {
        min: 1,
        max: 1000,
      },
    ),

    PUBLISHING_SCHEDULER_ENABLED: readBoolean(
      source,
      "PUBLISHING_SCHEDULER_ENABLED",
      true,
    ),

    PUBLISHING_SCHEDULER_INTERVAL_MS: readInteger(
      source,
      "PUBLISHING_SCHEDULER_INTERVAL_MS",
      30_000,
      {
        min: 1000,
        max: 3_600_000,
      },
    ),

    PUBLISHING_SCHEDULER_BATCH_SIZE: readInteger(
      source,
      "PUBLISHING_SCHEDULER_BATCH_SIZE",
      20,
      {
        min: 1,
        max: 500,
      },
    ),

    // --------------------------------------------------------
    // SERVER SHUTDOWN
    // --------------------------------------------------------

    SHUTDOWN_TIMEOUT_MS: readInteger(
      source,
      "SHUTDOWN_TIMEOUT_MS",
      30_000,
      {
        min: 1000,
        max: 300_000,
      },
    ),
  };

  // ----------------------------------------------------------
  // CROSS-FIELD VALIDATION
  // ----------------------------------------------------------

  if (config.DB_POOL_MIN > config.DB_POOL_MAX) {
    throw new EnvironmentConfigurationError(
      "DB_POOL_MIN cannot exceed DB_POOL_MAX.",
    );
  }

  if (
    config.IS_PRODUCTION &&
    config.DB_ENABLED &&
    config.DB_AUTO_SYNC
  ) {
    throw new EnvironmentConfigurationError(
      "DB_AUTO_SYNC must be disabled in production.",
    );
  }

  if (
    config.IS_PRODUCTION &&
    config.DB_AUTO_MIGRATE
  ) {
    throw new EnvironmentConfigurationError(
      "DB_AUTO_MIGRATE must be disabled in production. Use controlled migrations.",
    );
  }

  if (
    config.COOKIE_SAME_SITE === "none" &&
    !config.COOKIE_SECURE
  ) {
    throw new EnvironmentConfigurationError(
      "COOKIE_SECURE must be true when COOKIE_SAME_SITE is none.",
    );
  }

  if (
    config.PUBLISHING_ENABLED &&
    !config.DB_ENABLED
  ) {
    throw new EnvironmentConfigurationError(
      "Publishing requires the database to be enabled.",
    );
  }

  if (
    config.PUBLISHING_REQUIRE_AUTH &&
    !config.JWT_SECRET &&
    !config.PUBLISHING_JWT_SECRET
  ) {
    if (config.IS_PRODUCTION && config.PUBLISHING_ENABLED) {
      throw new EnvironmentConfigurationError(
        "JWT_SECRET or PUBLISHING_JWT_SECRET is required for authenticated publishing.",
      );
    }
  }

  validateProductionConfiguration(config);

  return Object.freeze(config);
}

// ============================================================
// ENVIRONMENT LOADER
// ============================================================

/**
 * Load and validate environment configuration.
 *
 * @param {object} options
 * @param {object} [options.environment=process.env]
 * @param {string} [options.schemaPath]
 * @param {object} [options.schema]
 * @returns {Readonly<object>}
 */
export function loadEnvironment(options = {}) {
  const {
    environment: source = process.env,
    schemaPath = DEFAULT_SCHEMA_PATH,
    schema: suppliedSchema,
  } = options;

  if (
    source === null ||
    typeof source !== "object" ||
    Array.isArray(source)
  ) {
    throw new TypeError(
      "Environment must be an object.",
    );
  }

  try {
    const schema = suppliedSchema ??
      loadEnvironmentSchema(schemaPath);

    // IMPORTANT:
    // assertValidEnvironment expects { schema },
    // not the schema object directly.
    assertValidEnvironment(
      source,
      { schema },
    );

    return buildConfiguration(source);
  } catch (error) {
    if (
      error instanceof EnvironmentConfigurationError ||
      error instanceof TypeError
    ) {
      throw error;
    }

    throw new EnvironmentConfigurationError(
      `Unable to load environment configuration: ${error.message}`,
      {
        cause: error,
      },
    );
  }
}

// ============================================================
// RUNTIME CONFIGURATION
// ============================================================

/**
 * Runtime configuration is initialized once.
 *
 * dotenv must be loaded before this module is imported.
 */
export const environment = loadEnvironment();

/**
 * Get immutable runtime configuration.
 */
export function getEnvironmentConfig() {
  return environment;
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default environment;
