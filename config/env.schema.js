
/**
 * MedOrbits -- Environment Schema Validator
 * File: /config/env.schema.js
 * Version: 3.0.1
 *
 * Requirements:
 *   Node.js >= 22
 *   ESM enabled
 *
 * Features:
 *   - Loads config/env.schema.json
 *   - Validates environment variables
 *   - Supports JSON Schema type checks
 *   - Supports enum, pattern and minLength
 *   - Supports URI and email format checks
 *   - Supports additionalProperties
 *   - Provides structured validation errors
 *   - No third-party dependencies
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url),
);

const DEFAULT_SCHEMA_PATH = path.join(
  MODULE_DIRECTORY,
  "env.schema.json",
);

const MAX_ERRORS = 100;

export class EnvironmentValidationError extends Error {
  constructor(errors = []) {
    const message = [
      "MedOrbits environment configuration validation failed.",
      ...errors.map(
        (error) => `- ${error.path}: ${error.message}`,
      ),
    ].join("\n");

    super(message);

    this.name = "EnvironmentValidationError";
    this.code = "ENV_VALIDATION_FAILED";
    this.errors = errors;
  }
}

function addError(errors, property, message) {
  if (errors.length >= MAX_ERRORS) {
    return;
  }

  errors.push({
    path: property || "$",
    message,
  });
}

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function matchesType(value, expectedType) {
  switch (expectedType) {
    case "object":
      return isPlainObject(value);

    case "array":
      return Array.isArray(value);

    case "string":
      return typeof value === "string";

    case "number":
      return (
        typeof value === "number" &&
        Number.isFinite(value)
      );

    case "integer":
      return (
        typeof value === "number" &&
        Number.isInteger(value)
      );

    case "boolean":
      return typeof value === "boolean";

    case "null":
      return value === null;

    default:
      return false;
  }
}

function validateFormat(value, format) {
  if (format === "uri") {
    try {
      const parsed = new URL(value);

      return Boolean(
        parsed.protocol &&
        parsed.hostname,
      );
    } catch {
      return false;
    }
  }

  if (format === "email") {
    return (
      typeof value === "string" &&
      value.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    );
  }

  return true;
}

function validateProperty(
  name,
  value,
  rules,
  errors,
) {
  const propertyPath = `$.${name}`;

  if (!isPlainObject(rules)) {
    addError(
      errors,
      propertyPath,
      "Invalid property schema definition.",
    );
    return;
  }

  if (rules.type) {
    const validTypes = Array.isArray(rules.type)
      ? rules.type
      : [rules.type];

    const valid = validTypes.some(
      (type) => matchesType(value, type),
    );

    if (!valid) {
      addError(
        errors,
        propertyPath,
        `Expected type ${validTypes.join(" or ")}.`,
      );
      return;
    }
  }

  if (
    Array.isArray(rules.enum) &&
    !rules.enum.includes(value)
  ) {
    addError(
      errors,
      propertyPath,
      "Value is not one of the permitted options.",
    );
  }

  if (
    typeof value === "string" &&
    Number.isInteger(rules.minLength) &&
    value.length < rules.minLength
  ) {
    addError(
      errors,
      propertyPath,
      `Must contain at least ${rules.minLength} characters.`,
    );
  }

  if (
    typeof value === "string" &&
    typeof rules.maxLength === "number" &&
    value.length > rules.maxLength
  ) {
    addError(
      errors,
      propertyPath,
      `Must not exceed ${rules.maxLength} characters.`,
    );
  }

  if (
    typeof value === "string" &&
    typeof rules.pattern === "string"
  ) {
    let pattern;

    try {
      pattern = new RegExp(rules.pattern);
    } catch {
      addError(
        errors,
        propertyPath,
        "Invalid regular expression in schema.",
      );
      return;
    }

    if (!pattern.test(value)) {
      addError(
        errors,
        propertyPath,
        "Value does not match the required pattern.",
      );
    }
  }

  if (
    typeof value === "string" &&
    typeof rules.format === "string" &&
    !validateFormat(value, rules.format)
  ) {
    addError(
      errors,
      propertyPath,
      `Value is not a valid ${rules.format}.`,
    );
  }
}

export function loadEnvironmentSchema(
  schemaPath = DEFAULT_SCHEMA_PATH,
) {
  const absolutePath = path.resolve(schemaPath);

  let contents;

  try {
    const stats = fs.lstatSync(absolutePath);

    if (!stats.isFile() || stats.isSymbolicLink()) {
      throw new Error(
        "Environment schema must be a regular, non-symlink file.",
      );
    }

    contents = fs.readFileSync(
      absolutePath,
      "utf8",
    );
  } catch (error) {
    throw new Error(
      `Unable to read environment schema: ${error.message}`,
      { cause: error },
    );
  }

  let schema;

  try {
    schema = JSON.parse(contents);
  } catch (error) {
    throw new Error(
      `Environment schema contains invalid JSON: ${error.message}`,
      { cause: error },
    );
  }

  if (
    !isPlainObject(schema) ||
    schema.type !== "object" ||
    !isPlainObject(schema.properties)
  ) {
    throw new Error(
      "Environment schema must define an object with properties.",
    );
  }

  return Object.freeze(schema);
}

export function validateEnvironment(
  environment = process.env,
  options = {},
) {
  const errors = [];

  if (!isPlainObject(environment)) {
    return {
      valid: false,
      errors: [
        {
          path: "$",
          message: "Environment configuration must be an object.",
        },
      ],
    };
  }

  let schema;

  try {
    schema = options.schema ?? loadEnvironmentSchema(
      options.schemaPath ?? DEFAULT_SCHEMA_PATH,
    );
  } catch (error) {
    return {
      valid: false,
      errors: [
        {
          path: "$schema",
          message: error.message,
        },
      ],
    };
  }

  for (const [name, rules] of Object.entries(schema.properties)) {
    if (!Object.hasOwn(environment, name)) {
      if (
        Array.isArray(schema.required) &&
        schema.required.includes(name)
      ) {
        addError(
          errors,
          `$.${name}`,
          "Required environment variable is missing.",
        );
      }

      continue;
    }

    validateProperty(
      name,
      environment[name],
      rules,
      errors,
    );
  }

  if (schema.additionalProperties === false) {
    const allowed = new Set(
      Object.keys(schema.properties),
    );

    for (const name of Object.keys(environment)) {
      if (!allowed.has(name)) {
        addError(
          errors,
          `$.${name}`,
          "Unknown environment variable.",
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    checkedVariables: Object.keys(environment).length,
    schema: schema.$id ?? "MedOrbits environment schema",
  };
}

export function assertValidEnvironment(
  environment = process.env,
  options = {},
) {
  const result = validateEnvironment(
    environment,
    options,
  );

  if (!result.valid) {
    throw new EnvironmentValidationError(
      result.errors,
    );
  }

  return result;
}

export function validateCurrentEnvironment(
  options = {},
) {
  return validateEnvironment(
    process.env,
    options,
  );
}

export default Object.freeze({
  loadEnvironmentSchema,
  validateEnvironment,
  validateCurrentEnvironment,
  assertValidEnvironment,
  EnvironmentValidationError,
});
