/**
 * MedOrbits -- Environment Schema Validator
 * File: /config/env.schema.js
 * Version: 3.1.0
 *
 * Requirements:
 * - Node.js >= 22
 * - ES Modules
 *
 * Features:
 * - Loads config/env.schema.json
 * - Validates environment variables
 * - Supports environment string coercion
 * - Supports JSON Schema primitive types
 * - Supports enum, pattern and format
 * - Supports min/max and minLength/maxLength
 * - Supports required properties
 * - Supports additionalProperties
 * - Supports URI and email validation
 * - Validates schema structure
 * - Prevents symlink schema-file access
 * - Provides structured validation errors
 * - No third-party dependencies
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ============================================================
// MODULE CONFIGURATION
// ============================================================

const MODULE_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url),
);

const DEFAULT_SCHEMA_PATH = path.join(
  MODULE_DIRECTORY,
  "env.schema.json",
);

const MAX_ERRORS = 100;

const BOOLEAN_TRUE_VALUES = new Set([
  "true",
  "1",
  "yes",
]);

const BOOLEAN_FALSE_VALUES = new Set([
  "false",
  "0",
  "no",
]);

// ============================================================
// ERROR HANDLING
// ============================================================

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
    this.errors = Object.freeze(
      errors.map((error) =>
        Object.freeze({ ...error }),
      ),
    );
  }
}

// ============================================================
// INTERNAL HELPERS
// ============================================================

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
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function deepFreeze(value) {
  if (
    value === null ||
    typeof value !== "object" ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  Object.freeze(value);

  for (const nestedValue of Object.values(value)) {
    deepFreeze(nestedValue);
  }

  return value;
}

function isValidTypeName(type) {
  return [
    "object",
    "array",
    "string",
    "number",
    "integer",
    "boolean",
    "null",
  ].includes(type);
}

// ============================================================
// ENVIRONMENT VALUE COERCION
// ============================================================

/**
 * Environment variables are normally strings.
 *
 * This function converts supported primitive values
 * only for validation. It never modifies process.env.
 */
function coerceValue(value, expectedTypes) {
  for (const type of expectedTypes) {
    switch (type) {
      case "string":
        if (typeof value === "string") {
          return {
            valid: true,
            value,
          };
        }
        break;

      case "boolean":
        if (typeof value === "boolean") {
          return {
            valid: true,
            value,
          };
        }

        if (typeof value === "string") {
          const normalized = value.trim().toLowerCase();

          if (BOOLEAN_TRUE_VALUES.has(normalized)) {
            return {
              valid: true,
              value: true,
            };
          }

          if (BOOLEAN_FALSE_VALUES.has(normalized)) {
            return {
              valid: true,
              value: false,
            };
          }
        }
        break;

      case "integer":
        if (
          typeof value === "number" &&
          Number.isSafeInteger(value)
        ) {
          return {
            valid: true,
            value,
          };
        }

        if (
          typeof value === "string" &&
          /^-?\d+$/.test(value.trim())
        ) {
          const parsed = Number(value.trim());

          if (Number.isSafeInteger(parsed)) {
            return {
              valid: true,
              value: parsed,
            };
          }
        }
        break;

      case "number":
        if (
          typeof value === "number" &&
          Number.isFinite(value)
        ) {
          return {
            valid: true,
            value,
          };
        }

        if (
          typeof value === "string" &&
          value.trim() !== ""
        ) {
          const parsed = Number(value);

          if (Number.isFinite(parsed)) {
            return {
              valid: true,
              value: parsed,
            };
          }
        }
        break;

      case "array":
        if (Array.isArray(value)) {
          return {
            valid: true,
            value,
          };
        }

        if (typeof value === "string") {
          try {
            const parsed = JSON.parse(value);

            if (Array.isArray(parsed)) {
              return {
                valid: true,
                value: parsed,
              };
            }
          } catch {
            // Invalid JSON array; continue checking.
          }
        }
        break;

      case "object":
        if (isPlainObject(value)) {
          return {
            valid: true,
            value,
          };
        }

        if (typeof value === "string") {
          try {
            const parsed = JSON.parse(value);

            if (isPlainObject(parsed)) {
              return {
                valid: true,
                value: parsed,
              };
            }
          } catch {
            // Invalid JSON object.
          }
        }
        break;

      case "null":
        if (value === null) {
          return {
            valid: true,
            value: null,
          };
        }
        break;

      default:
        break;
    }
  }

  return {
    valid: false,
    value,
  };
}

// ============================================================
// TYPE VALIDATION
// ============================================================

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
        Number.isSafeInteger(value)
      );

    case "boolean":
      return typeof value === "boolean";

    case "null":
      return value === null;

    default:
      return false;
  }
}

// ============================================================
// FORMAT VALIDATION
// ============================================================

function validateFormat(value, format) {
  if (typeof value !== "string") {
    return false;
  }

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
      value.length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    );
  }

  return true;
}

// ============================================================
// SCHEMA DEFINITION VALIDATION
// ============================================================

function validateSchemaDefinition(schema) {
  if (
    !isPlainObject(schema) ||
    schema.type !== "object" ||
    !isPlainObject(schema.properties)
  ) {
    throw new Error(
      "Environment schema must define an object with properties.",
    );
  }

  if (
    schema.required !== undefined &&
    (
      !Array.isArray(schema.required) ||
      !schema.required.every(
        (item) => typeof item === "string",
      )
    )
  ) {
    throw new Error(
      "Schema required must be an array of property names.",
    );
  }

  if (
    schema.additionalProperties !== undefined &&
    typeof schema.additionalProperties !== "boolean"
  ) {
    throw new Error(
      "Schema additionalProperties must be a boolean.",
    );
  }

  for (const [name, rules] of Object.entries(schema.properties)) {
    if (!isPlainObject(rules)) {
      throw new Error(
        `Invalid schema definition for property ${name}.`,
      );
    }

    if (rules.type !== undefined) {
      const types = Array.isArray(rules.type)
        ? rules.type
        : [rules.type];

      if (
        types.length === 0 ||
        !types.every(isValidTypeName)
      ) {
        throw new Error(
          `Invalid type definition for property ${name}.`,
        );
      }
    }

    if (
      rules.enum !== undefined &&
      !Array.isArray(rules.enum)
    ) {
      throw new Error(
        `Invalid enum definition for property ${name}.`,
      );
    }

    if (
      rules.pattern !== undefined &&
      typeof rules.pattern !== "string"
    ) {
      throw new Error(
        `Invalid pattern definition for property ${name}.`,
      );
    }

    if (
      rules.format !== undefined &&
      typeof rules.format !== "string"
    ) {
      throw new Error(
        `Invalid format definition for property ${name}.`,
      );
    }
  }

  return schema;
}

// ============================================================
// PROPERTY VALIDATION
// ============================================================

function validateProperty(
  name,
  rawValue,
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

  const expectedTypes = rules.type
    ? Array.isArray(rules.type)
      ? rules.type
      : [rules.type]
    : [];

  const converted = expectedTypes.length > 0
    ? coerceValue(rawValue, expectedTypes)
    : {
        valid: true,
        value: rawValue,
      };

  if (!converted.valid) {
    addError(
      errors,
      propertyPath,
      `Expected type ${expectedTypes.join(" or ")}.`,
    );

    return;
  }

  const value = converted.value;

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
    Number.isInteger(rules.maxLength) &&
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
    typeof rules.format === "string" &&
    !validateFormat(value, rules.format)
  ) {
    addError(
      errors,
      propertyPath,
      `Value is not a valid ${rules.format}.`,
    );
  }

  if (
    typeof value === "number" &&
    typeof rules.minimum === "number" &&
    value < rules.minimum
  ) {
    addError(
      errors,
      propertyPath,
      `Must be greater than or equal to ${rules.minimum}.`,
    );
  }

  if (
    typeof value === "number" &&
    typeof rules.maximum === "number" &&
    value > rules.maximum
  ) {
    addError(
      errors,
      propertyPath,
      `Must be less than or equal to ${rules.maximum}.`,
    );
  }

  if (
    Array.isArray(value) &&
    Number.isInteger(rules.minItems) &&
    value.length < rules.minItems
  ) {
    addError(
      errors,
      propertyPath,
      `Must contain at least ${rules.minItems} items.`,
    );
  }

  if (
    Array.isArray(value) &&
    Number.isInteger(rules.maxItems) &&
    value.length > rules.maxItems
  ) {
    addError(
      errors,
      propertyPath,
      `Must not contain more than ${rules.maxItems} items.`,
    );
  }
}

// ============================================================
// SCHEMA FILE LOADING
// ============================================================

export function loadEnvironmentSchema(
  schemaPath = DEFAULT_SCHEMA_PATH,
) {
  if (
    typeof schemaPath !== "string" ||
    !schemaPath.trim()
  ) {
    throw new TypeError(
      "A valid environment schema path is required.",
    );
  }

  const absolutePath = path.resolve(schemaPath);

  let fileDescriptor;

  try {
    const noFollowFlag =
      fs.constants.O_NOFOLLOW ?? 0;

    fileDescriptor = fs.openSync(
      absolutePath,
      fs.constants.O_RDONLY | noFollowFlag,
    );

    const stats = fs.fstatSync(fileDescriptor);

    if (!stats.isFile()) {
      throw new Error(
        "Environment schema must be a regular file.",
      );
    }

    const contents = fs.readFileSync(
      fileDescriptor,
      "utf8",
    );

    let schema;

    try {
      schema = JSON.parse(contents);
    } catch (error) {
      throw new Error(
        `Environment schema contains invalid JSON: ${error.message}`,
        {
          cause: error,
        },
      );
    }

    validateSchemaDefinition(schema);

    return deepFreeze(schema);
  } catch (error) {
    throw new Error(
      `Unable to load environment schema: ${error.message}`,
      {
        cause: error,
      },
    );
  } finally {
    if (fileDescriptor !== undefined) {
      try {
        fs.closeSync(fileDescriptor);
      } catch {
        // Do not replace the original loading error.
      }
    }
  }
}

// ============================================================
// ENVIRONMENT VALIDATION
// ============================================================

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
          message: "Environment configuration must be a plain object.",
        },
      ],
      checkedVariables: 0,
    };
  }

  let schema;

  try {
    schema = options.schema ??
      loadEnvironmentSchema(
        options.schemaPath ?? DEFAULT_SCHEMA_PATH,
      );

    validateSchemaDefinition(schema);
  } catch (error) {
    return {
      valid: false,
      errors: [
        {
          path: "$schema",
          message: error.message,
        },
      ],
      checkedVariables: 0,
    };
  }

  // ----------------------------------------------------------
  // REQUIRED VARIABLES
  // ----------------------------------------------------------

  const requiredProperties = new Set(
    schema.required ?? [],
  );

  for (const name of requiredProperties) {
    if (!Object.hasOwn(environment, name)) {
      addError(
        errors,
        `$.${name}`,
        "Required environment variable is missing.",
      );
    }
  }

  // ----------------------------------------------------------
  // DEFINED VARIABLES
  // ----------------------------------------------------------

  for (const [name, rules] of Object.entries(schema.properties)) {
    if (!Object.hasOwn(environment, name)) {
      continue;
    }

    validateProperty(
      name,
      environment[name],
      rules,
      errors,
    );
  }

  // ----------------------------------------------------------
  // ADDITIONAL PROPERTIES
  // ----------------------------------------------------------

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

  return Object.freeze({
    valid: errors.length === 0,

    errors: Object.freeze(
      errors.map((error) =>
        Object.freeze({ ...error }),
      ),
    ),

    checkedVariables: Object.keys(
      schema.properties,
    ).filter((name) =>
      Object.hasOwn(environment, name),
    ).length,

    schema: schema.$id ??
      "MedOrbits environment schema",
  });
}

// ============================================================
// ASSERT VALID ENVIRONMENT
// ============================================================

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

// ============================================================
// CURRENT PROCESS ENVIRONMENT
// ============================================================

export function validateCurrentEnvironment(
  options = {},
) {
  return validateEnvironment(
    process.env,
    options,
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default Object.freeze({
  loadEnvironmentSchema,
  validateEnvironment,
  validateCurrentEnvironment,
  assertValidEnvironment,
  EnvironmentValidationError,
});
