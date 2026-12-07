
/**
 * MedOrbits -- Runtime Environment Configuration
 * File: /config/environment.js
 * Version: 3.0.1
 *
 * Purpose:
 * - Load environment variables.
 * - Validate them against config/env.schema.json.
 * - Apply safe application defaults.
 * - Expose immutable runtime configuration.
 *
 * Requirements:
 * - Node.js >= 22
 * - ES Modules
 *
 * Dependencies:
 * - ./env.schema.js
 * - ./constants.js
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
} from "./constants.js";

import path from "node:path";
import { fileURLToPath } from "node:url";

const CONFIG_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SCHEMA_PATH = path.join(
  CONFIG_DIRECTORY,
  "env.schema.json",
);

const ALLOWED_ENVIRONMENTS = Object.values(ENVIRONMENTS);
const ALLOWED_LOG_LEVELS = Object.values(LOG_LEVELS);

export class EnvironmentConfigurationError extends Error {
  constructor(message, options = {}) {
    super(message, options);
    this.name = "EnvironmentConfigurationError";
    this.code = "ENVIRONMENT_CONFIGURATION_ERROR";
  }
}

function readString(environment, name, fallback = undefined) {
  const value = environment[name];

  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  return String(value).trim();
}

function readInteger(environment, name, fallback, options = {}) {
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

function readBoolean(environment, name, fallback) {
  const raw = readString(environment, name);

  if (raw === undefined) {
    return fallback;
  }

  const normalized = raw.toLowerCase();

  if (["true", "1", "yes"].includes(normalized)) {
    return true;
  }

  if (["false", "0", "no"].includes(normalized)) {
    return false;
  }

  throw new EnvironmentConfigurationError(
    `${name} must be true or false.`,
  );
}

function readList(environment, name, fallback = []) {
  const raw = readString(environment, name);

  if (raw === undefined) {
    return [...fallback];
  }

  return [...new Set(
    raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  )];
}

function validateEnvironmentName(environment) {
  const nodeEnvironment = readString(
    environment,
    "NODE_ENV",
    ENVIRONMENTS.DEVELOPMENT,
  );

  if (!ALLOWED_ENVIRONMENTS.includes(nodeEnvironment)) {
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

  if (!["strict", "lax", "none"].includes(normalized)) {
    throw new EnvironmentConfigurationError(
      "COOKIE_SAME_SITE must be strict, lax, or none.",
    );
  }

  return normalized;
}

function validatePaymentProvider(value) {
  const normalized = value.toLowerCase();

  if (!["razorpay", "stripe", "manual", "none"].includes(normalized)) {
    throw new EnvironmentConfigurationError(
      "PAYMENT_PROVIDER must be razorpay, stripe, manual, or none.",
    );
  }

  return normalized;
}

function validateStorageProvider(value) {
  const normalized = value.toLowerCase();

  if (!["local", "s3", "none"].includes(normalized)) {
    throw new EnvironmentConfigurationError(
      "STORAGE_PROVIDER must be local, s3, or none.",
    );
  }

  return normalized;
}

function validateProductionConfiguration(config) {
  if (config.NODE_ENV !== ENVIRONMENTS.PRODUCTION) {
    return;
  }

  const errors = [];

  if (!config.DATABASE_URL) {
    errors.push("DATABASE_URL is required in production.");
  }

  if (!config.SESSION_SECRET || config.SESSION_SECRET.length < 32) {
    errors.push("SESSION_SECRET must contain at least 32 characters in production.");
  }

  if (!config.APP_URL) {
    errors.push("APP_URL is required in production.");
  }

  if (!config.COOKIE_SECURE) {
    errors.push("COOKIE_SECURE must be true in production.");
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
    config.STORAGE_PROVIDER === "s3" &&
    (
      !config.AWS_REGION ||
      !config.AWS_S3_BUCKET
    )
  ) {
    errors.push(
      "AWS_REGION and AWS_S3_BUCKET are required when STORAGE_PROVIDER is s3.",
    );
  }

  if (errors.length > 0) {
    throw new EnvironmentConfigurationError(
      `Production configuration is invalid:\n- ${errors.join("\n- ")}`,
    );
  }
}

function buildConfiguration(environment) {
  const nodeEnvironment = validateEnvironmentName(environment);

  const cookieSecureDefault =
    nodeEnvironment === ENVIRONMENTS.PRODUCTION;

  const cookieSameSite = validateSameSite(
    readString(environment, "COOKIE_SAME_SITE", "lax"),
  );

  const config = {
    APP_NAME: APP.NAME,
    APP_VERSION: APP.VERSION,

    NODE_ENV: nodeEnvironment,
    IS_PRODUCTION: nodeEnvironment === ENVIRONMENTS.PRODUCTION,
    IS_DEVELOPMENT: nodeEnvironment === ENVIRONMENTS.DEVELOPMENT,
    IS_TEST: nodeEnvironment === ENVIRONMENTS.TEST,

    HOST: readString(environment, "HOST", DEFAULTS.HOST),
    PORT: readInteger(environment, "PORT", DEFAULTS.PORT, {
      min: 1,
      max: 65535,
    }),

    DATABASE_URL: readString(environment, "DATABASE_URL"),

    SESSION_SECRET: readString(environment, "SESSION_SECRET"),
    ADMIN_TOKEN: readString(environment, "ADMIN_TOKEN"),

    AI_API_KEY: readString(environment, "AI_API_KEY"),
    AI_API_URL: readString(environment, "AI_API_URL"),
    AI_MODEL: readString(environment, "AI_MODEL"),

    APP_URL: readString(environment, "APP_URL"),
    FRONTEND_URL: readString(environment, "FRONTEND_URL"),
    API_BASE_URL: readString(environment, "API_BASE_URL"),

    CORS_ORIGINS: readList(environment, "CORS_ORIGINS"),
    ALLOWED_ORIGINS: readList(environment, "ALLOWED_ORIGINS"),

    LOG_LEVEL: validateLogLevel(environment),
    LOG_FORMAT: readString(environment, "LOG_FORMAT", "json"),

    COOKIE_SECURE: readBoolean(
      environment,
      "COOKIE_SECURE",
      cookieSecureDefault,
    ),

    COOKIE_SAME_SITE: cookieSameSite,

    RATE_LIMIT_WINDOW_MS: readInteger(
      environment,
      "RATE_LIMIT_WINDOW_MS",
      15 * 60 * 1000,
      { min: 1000 },
    ),

    RATE_LIMIT_MAX: readInteger(
      environment,
      "RATE_LIMIT_MAX",
      100,
      { min: 1 },
    ),

    TRUST_PROXY: readBoolean(
      environment,
      "TRUST_PROXY",
      false,
    ),

    SMTP_HOST: readString(environment, "SMTP_HOST"),
    SMTP_PORT: readInteger(environment, "SMTP_PORT", 587, {
      min: 1,
      max: 65535,
    }),
    SMTP_USER: readString(environment, "SMTP_USER"),
    SMTP_PASSWORD: readString(environment, "SMTP_PASSWORD"),
    SMTP_FROM: readString(environment, "SMTP_FROM"),

    PAYMENT_PROVIDER: validatePaymentProvider(
      readString(environment, "PAYMENT_PROVIDER", "none"),
    ),

    RAZORPAY_KEY_ID: readString(environment, "RAZORPAY_KEY_ID"),
    RAZORPAY_KEY_SECRET: readString(environment, "RAZORPAY_KEY_SECRET"),
    RAZORPAY_WEBHOOK_SECRET: readString(
      environment,
      "RAZORPAY_WEBHOOK_SECRET",
    ),

    STRIPE_SECRET_KEY: readString(environment, "STRIPE_SECRET_KEY"),
    STRIPE_WEBHOOK_SECRET: readString(
      environment,
      "STRIPE_WEBHOOK_SECRET",
    ),

    STORAGE_PROVIDER: validateStorageProvider(
      readString(environment, "STORAGE_PROVIDER", "local"),
    ),

    UPLOAD_MAX_SIZE_MB: readInteger(
      environment,
      "UPLOAD_MAX_SIZE_MB",
      10,
      { min: 1, max: 100 },
    ),

    AWS_REGION: readString(environment, "AWS_REGION"),
    AWS_S3_BUCKET: readString(environment, "AWS_S3_BUCKET"),
    AWS_ACCESS_KEY_ID: readString(environment, "AWS_ACCESS_KEY_ID"),
    AWS_SECRET_ACCESS_KEY: readString(
      environment,
      "AWS_SECRET_ACCESS_KEY",
    ),

    REDIS_URL: readString(environment, "REDIS_URL"),
    SENTRY_DSN: readString(environment, "SENTRY_DSN"),
  };

  validateProductionConfiguration(config);

  return Object.freeze(config);
}

/**
 * Load and validate environment configuration.
 *
 * @param {object} options
 * @param {object} [options.environment=process.env]
 * @param {string} [options.schemaPath]
 * @returns {Readonly<object>}
 */
export function loadEnvironment(options = {}) {
  const {
    environment = process.env,
    schemaPath = DEFAULT_SCHEMA_PATH,
  } = options;

  if (
    environment === null ||
    typeof environment !== "object" ||
    Array.isArray(environment)
  ) {
    throw new TypeError(
      "Environment must be a plain object.",
    );
  }

  try {
    const schema = loadEnvironmentSchema(schemaPath);

    assertValidEnvironment(environment, schema);

    const config = buildConfiguration(environment);

    return config;
  } catch (error) {
    if (error instanceof EnvironmentConfigurationError) {
      throw error;
    }

    throw new EnvironmentConfigurationError(
      `Unable to load environment configuration: ${error.message}`,
      { cause: error },
    );
  }
}

/**
 * Create the application's runtime configuration.
 *
 * Importing this module does not automatically load .env files.
 */
export const environment = loadEnvironment();

export function getEnvironmentConfig() {
  return environment;
}

export default environment;
