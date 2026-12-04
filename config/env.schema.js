
"use strict";

/**
 * MedOrbits Environment Configuration Schema
 * Version: 1.0.0
 *
 * Purpose:
 * - Define supported environment variables.
 * - Validate types and allowed values.
 * - Detect missing production secrets.
 * - Reject insecure production configuration.
 * - Never print secret values.
 *
 * Usage:
 * const { validateEnvironment } = require("./config/env.schema");
 * validateEnvironment(process.env);
 */

const NODE_ENVIRONMENTS = ["development", "test", "production"];

const VARIABLE_SCHEMA = Object.freeze({
  NODE_ENV: {
    type: "enum",
    values: NODE_ENVIRONMENTS,
    default: "development",
  },

  PORT: {
    type: "integer",
    min: 1,
    max: 65535,
    default: 3000,
  },

  HOST: {
    type: "string",
    default: "127.0.0.1",
  },

  DATABASE_URL: {
    type: "url",
    requiredInProduction: true,
    schemes: ["postgres:", "postgresql:", "mysql:"],
    sensitive: true,
  },

  SESSION_SECRET: {
    type: "secret",
    requiredInProduction: true,
    minLength: 32,
    sensitive: true,
  },

  JWT_SECRET: {
    type: "secret",
    requiredInProduction: true,
    minLength: 32,
    sensitive: true,
  },

  JWT_REFRESH_SECRET: {
    type: "secret",
    requiredInProduction: true,
    minLength: 32,
    sensitive: true,
  },

  AI_API_KEY: {
    type: "secret",
    sensitive: true,
  },

  AI_API_URL: {
    type: "url",
    schemes: ["https:", "http:"],
  },

  AI_MODEL: {
    type: "string",
  },

  SMTP_HOST: {
    type: "string",
  },

  SMTP_PORT: {
    type: "integer",
    min: 1,
    max: 65535,
  },

  SMTP_USER: {
    type: "string",
  },

  SMTP_PASSWORD: {
    type: "secret",
    sensitive: true,
  },

  SMTP_FROM: {
    type: "string",
  },

  S3_BUCKET: {
    type: "string",
  },

  S3_REGION: {
    type: "string",
  },

  S3_ACCESS_KEY_ID: {
    type: "secret",
    sensitive: true,
  },

  S3_SECRET_ACCESS_KEY: {
    type: "secret",
    sensitive: true,
  },

  PAYMENT_PUBLIC_KEY: {
    type: "string",
  },

  PAYMENT_SECRET_KEY: {
    type: "secret",
    sensitive: true,
  },

  PAYMENT_WEBHOOK_SECRET: {
    type: "secret",
    sensitive: true,
  },

  SESSION_COOKIE_SECURE: {
    type: "boolean",
    default: false,
  },

  CORS_ORIGINS: {
    type: "string",
  },

  LOG_LEVEL: {
    type: "enum",
    values: ["error", "warn", "info", "http", "verbose", "debug"],
    default: "info",
  },

  RATE_LIMIT_WINDOW_MS: {
    type: "integer",
    min: 1000,
    default: 900000,
  },

  RATE_LIMIT_MAX: {
    type: "integer",
    min: 1,
    default: 100,
  },
});

const PLACEHOLDER_VALUES = new Set([
  "changeme",
  "change_me",
  "your_secret_here",
  "your_api_key_here",
  "your_password_here",
  "replace_me",
  "placeholder",
  "example",
  "dummy",
  "secret",
]);

function isPlaceholder(value) {
  if (typeof value !== "string") {
    return true;
  }

  const normalized = value.trim().toLowerCase();

  return (
    normalized.length === 0 ||
    PLACEHOLDER_VALUES.has(normalized) ||
    normalized.startsWith("your_") ||
    normalized.startsWith("replace_") ||
    normalized.startsWith("<") && normalized.endsWith(">")
  );
}

function parseBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toLowerCase();

  if (["true", "1", "yes", "on"].includes(normalized)) {
    return true;
  }

  if (["false", "0", "no", "off"].includes(normalized)) {
    return false;
  }

  return null;
}

function validateValue(name, value, rule) {
  if (value === undefined || value === null || value === "") {
    return rule.required ? "is required" : null;
  }

  switch (rule.type) {
    case "string":
      if (typeof value !== "string" || !value.trim()) {
        return "must be a non-empty string";
      }
      break;

    case "secret":
      if (typeof value !== "string") {
        return "must be a string";
      }

      if (value.length < (rule.minLength || 1)) {
        return `must contain at least ${rule.minLength || 1} characters`;
      }

      if (isPlaceholder(value)) {
        return "must not contain a placeholder value";
      }
      break;

    case "integer": {
      const parsed = Number(value);

      if (!Number.isInteger(parsed)) {
        return "must be an integer";
      }

      if (rule.min !== undefined && parsed < rule.min) {
        return `must be at least ${rule.min}`;
      }

      if (rule.max !== undefined && parsed > rule.max) {
        return `must not exceed ${rule.max}`;
      }
      break;
    }

    case "boolean":
      if (parseBoolean(value) === null) {
        return "must be a valid boolean";
      }
      break;

    case "enum":
      if (!rule.values.includes(value)) {
        return `must be one of: ${rule.values.join(", ")}`;
      }
      break;

    case "url":
      try {
        const parsed = new URL(value);

        if (rule.schemes && !rule.schemes.includes(parsed.protocol)) {
          return `must use an allowed protocol: ${rule.schemes.join(", ")}`;
        }
      } catch {
        return "must be a valid URL";
      }
      break;

    default:
      return "has an unsupported schema type";
  }

  return null;
}

function validateEnvironment(
  environment = process.env,
  options = {}
) {
  const production =
    environment.NODE_ENV === "production";

  const errors = [];
  const warnings = [];
  const values = {};

  for (const [name, rule] of Object.entries(VARIABLE_SCHEMA)) {
    const value = environment[name];

    const required =
      Boolean(rule.required) ||
      (production && Boolean(rule.requiredInProduction));

    const effectiveRule = {
      ...rule,
      required,
    };

    const error = validateValue(
      name,
      value,
      effectiveRule
    );

    if (error) {
      if (required || value !== undefined && value !== "") {
        errors.push({
          variable: name,
          message: error,
        });
      }

      continue;
    }

    if (value !== undefined && value !== "") {
      if (rule.type === "integer") {
        values[name] = Number(value);
      } else if (rule.type === "boolean") {
        values[name] = parseBoolean(value);
      } else {
        values[name] = value;
      }
    } else if (rule.default !== undefined) {
      values[name] = rule.default;
    }
  }

  if (production) {
    if (environment.SESSION_COOKIE_SECURE !== "true") {
      warnings.push(
        "SESSION_COOKIE_SECURE should be true in production."
      );
    }

    if (environment.CORS_ORIGINS === "*") {
      errors.push({
        variable: "CORS_ORIGINS",
        message: "Wildcard origins are not allowed in production.",
      });
    }
  }

  const result = {
    valid: errors.length === 0,
    environment: environment.NODE_ENV || "development",
    errors,
    warnings,
    values,
  };

  if (options.throwOnError && errors.length > 0) {
    const error = new Error(
      `Environment validation failed with ${errors.length} error(s).`
    );

    error.validation = result;
    throw error;
  }

  return result;
}

function assertEnvironment(environment = process.env) {
  const result = validateEnvironment(environment);

  if (!result.valid) {
    const details = result.errors
      .map((item) => `${item.variable}: ${item.message}`)
      .join("\n");

    throw new Error(
      `MedOrbits environment validation failed:\n${details}`
    );
  }

  return result.values;
}

module.exports = {
  VERSION: "1.0.0",
  VARIABLE_SCHEMA,
  validateEnvironment,
  assertEnvironment,
};
