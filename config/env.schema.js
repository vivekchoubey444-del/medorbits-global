/**
 * MedOrbits -- Environment Schema Validator
 * File: /config/env.schema.js
 * Version: 3.1.0
 *
 * Requirements:
 * - Node.js >= 22
 * - ES Modules
 * - No third-party dependencies
 *
 * Features:
 * - Loads config/env.schema.json
 * - Validates environment variables
 * - Supports primitive environment-value coercion
 * - Supports JSON Schema primitive types
 * - Supports enum, pattern and format
 * - Supports minimum, maximum, minLength and maxLength
 * - Supports minItems and maxItems
 * - Supports required properties
 * - Supports additionalProperties
 * - Supports URI and email validation
 * - Validates schema structure and constraints
 * - Rejects symbolic links to the schema file
 * - Provides structured validation errors
 * - Never modifies process.env
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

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

const VALID_TYPES = new Set([
  "object",
  "array",
  "string",
  "number",
  "integer",
  "boolean",
  "null",
]);

const VALID_FORMATS = new Set([
  "uri",
  "email",
]);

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
    const normalizedErrors = errors.map((error) => ({
      path: String(error.path ?? "$"),
      message: String(error.message ?? "Validation failed."),
    }));

    const message = [
      "MedOrbits environment configuration validation failed.",
      ...normalizedErrors.map(
        (error) => `- ${error.path}: ${error.message}`,
      ),
    ].join("\n");

    super(message);

    this.name = "EnvironmentValidationError";
    this.code = "ENV_VALIDATION_FAILED";

    this.errors = Object.freeze(
      normalizedErrors.map((error) =>
        Object.freeze(error),
      ),
    );

    Error.captureStackTrace?.(
      this,
      EnvironmentValidationError,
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

function deepFreeze(value, visited = new WeakSet()) {
  if (
    value === null ||
    typeof value !== "object" ||
    visited.has(value)
  ) {
    return value;
  }

  visited.add(value);

  for (const nestedValue of Object.values(value)) {
    deepFreeze(nestedValue, visited);
  }

  return Object.freeze(value);
}

function isValidTypeName(type) {
  return VALID_TYPES.has(type);
}

function isNonNegativeInteger(value) {
  return (
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function hasOwn(object, property) {
  return Object.hasOwn(object, property);
}

// ============================================================
// ENVIRONMENT VALUE COERCION
// ============================================================

/**
 * Converts supported environment values for validation.
 *
 * This function does not modify process.env or the original
 * environment object.
 */
function coerceValue(value, expectedTypes) {
  for (const type of expectedTypes) {
    switch (type) {
      case "string": {
        if (typeof value === "string") {
          return { valid: true, value };
        }

        break;
      }

      case "boolean": {
        if (typeof value === "boolean") {
          return { valid: true, value };
        }

        if (typeof value === "string") {
          const normalized = value.trim().toLowerCase();

          if (BOOLEAN_TRUE_VALUES.has(normalized)) {
            return { valid: true, value: true };
          }

          if (BOOLEAN_FALSE_VALUES.has(normalized)) {
            return { valid: true, value: false };
          }
        }

        break;
      }

      case "integer": {
        if (
          typeof value === "number" &&
          Number.isSafeInteger(value)
        ) {
          return { valid: true, value };
        }

        if (
          typeof value === "string" &&
          /^-?\d+$/.test(value.trim())
        ) {
          const parsed = Number(value.trim());

          if (Number.isSafeInteger(parsed)) {
            return { valid: true, value: parsed };
          }
        }

        break;
      }

      case "number": {
        if (
          typeof value === "number" &&
          Number.isFinite(value)
        ) {
          return { valid: true, value };
        }

        if (
          typeof value === "string" &&
          value.trim() !== ""
        ) {
          const parsed = Number(value.trim());

          if (Number.isFinite(parsed)) {
            return { valid: true, value: parsed };
          }
        }

        break;
      }

      case "array": {
        if (Array.isArray(value)) {
          return { valid: true, value };
        }

        if (typeof value === "string") {
          try {
            const parsed = JSON.parse(value);

            if (Array.isArray(parsed)) {
              return { valid: true, value: parsed };
            }
          } catch {
            // Continue checking supported types.
          }
        }

        break;
      }

      case "object": {
        if (isPlainObject(value)) {
          return { valid: true, value };
        }

        if (typeof value === "string") {
          try {
            const parsed = JSON.parse(value);

            if (isPlainObject(parsed)) {
              return { valid: true, value: parsed };
            }
          } catch {
            // Continue checking supported types.
          }
        }

        break;
      }

      case "null": {
        if (value === null) {
          return { valid: true, value: null };
        }

        break;
      }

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

  return false;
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
      "Environment schema must define an object with a properties object.",
    );
  }

  if (
    schema.$id !== undefined &&
    typeof schema.$id !== "string"
  ) {
    throw new Error(
      "Schema $id must be a string.",
    );
  }

  if (
    schema.required !== undefined &&
    (
      !Array.isArray(schema.required) ||
      !schema.required.every(
        (item) => typeof item === "string" && item.length > 0,
      )
    )
  ) {
    throw new Error(
      "Schema required must be an array of non-empty property names.",
    );
  }

  if (
    schema.required !== undefined &&
    new Set(schema.required).size !== schema.required.length
  ) {
    throw new Error(
      "Schema required must not contain duplicate property names.",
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

  const propertyNames = new Set(
    Object.keys(schema.properties),
  );

  for (const requiredName of schema.required ?? []) {
    if (!propertyNames.has(requiredName)) {
      throw new Error(
        `Required property "${requiredName}" is not defined in properties.`,
      );
    }
  }

  for (const [name, rules] of Object.entries(schema.properties)) {
    if (!name || !isPlainObject(rules)) {
      throw new Error(
        `Invalid schema definition for property "${name}".`,
      );
    }

    // --------------------------------------------------------
    // TYPE
    // --------------------------------------------------------

    if (rules.type !== undefined) {
      const types = Array.isArray(rules.type)
        ? rules.type
        : [rules.type];

      if (
        types.length === 0 ||
        !types.every(isValidTypeName) ||
        new Set(types).size !== types.length
      ) {
        throw new Error(
          `Invalid type definition for property "${name}".`,
        );
      }
    }

    // --------------------------------------------------------
    // ENUM
    // --------------------------------------------------------

    if (
      rules.enum !== undefined &&
      (
        !Array.isArray(rules.enum) ||
        rules.enum.length === 0
      )
    ) {
      throw new Error(
        `Enum for property "${name}" must be a non-empty array.`,
      );
    }

    // --------------------------------------------------------
    // PATTERN
    // --------------------------------------------------------

    if (rules.pattern !== undefined) {
      if (typeof rules.pattern !== "string") {
        throw new Error(
          `Pattern for property "${name}" must be a string.`,
        );
      }

      try {
        new RegExp(rules.pattern);
      } catch {
        throw new Error(
          `Invalid regular expression for property "${name}".`,
        );
      }
    }

    // --------------------------------------------------------
    // FORMAT
    // --------------------------------------------------------

    if (
      rules.format !== undefined &&
      !VALID_FORMATS.has(rules.format)
    ) {
      throw new Error(
        `Unsupported format "${rules.format}" for property "${name}". Supported formats: ${[...VALID_FORMATS].join(", ")}.`,
      );
    }

    // --------------------------------------------------------
    // NUMERIC CONSTRAINTS
    // --------------------------------------------------------

    for (const constraint of ["minimum", "maximum"]) {
      if (
        rules[constraint] !== undefined &&
        (
          typeof rules[constraint] !== "number" ||
          !Number.isFinite(rules[constraint])
        )
      ) {
        throw new Error(
          `${constraint} for property "${name}" must be a finite number.`,
        );
      }
    }

    if (
      typeof rules.minimum === "number" &&
      typeof rules.maximum === "number" &&
      rules.minimum > rules.maximum
    ) {
      throw new Error(
        `Minimum cannot exceed maximum for property "${name}".`,
      );
    }

    // --------------------------------------------------------
    // STRING CONSTRAINTS
    // --------------------------------------------------------

    for (const constraint of ["minLength", "maxLength"]) {
      if (
        rules[constraint] !== undefined &&
        !isNonNegativeInteger(rules[constraint])
      ) {
        throw new Error(
          `${constraint} for property "${name}" must be a non-negative safe integer.`,
        );
      }
    }

    if (
      Number.isInteger(rules.minLength) &&
      Number.isInteger(rules.maxLength) &&
      rules.minLength > rules.maxLength
    ) {
      throw new Error(
        `minLength cannot exceed maxLength for property "${name}".`,
      );
    }

    // --------------------------------------------------------
    // ARRAY CONSTRAINTS
    // --------------------------------------------------------

    for (const constraint of ["minItems", "maxItems"]) {
      if (
        rules[constraint] !== undefined &&
        !isNonNegativeInteger(rules[constraint])
      ) {
        throw new Error(
          `${constraint} for property "${name}" must be a non-negative safe integer.`,
        );
      }
    }

    if (
      Number.isInteger(rules.minItems) &&
      Number.isInteger(rules.maxItems) &&
      rules.minItems > rules.maxItems
    ) {
      throw new Error(
        `minItems cannot exceed maxItems for property "${name}".`,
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

  // ----------------------------------------------------------
  // TYPE CHECK
  // ----------------------------------------------------------

  if (
    expectedTypes.length > 0 &&
    !expectedTypes.some(
      (type) => matchesType(value, type),
    )
  ) {
    addError(
      errors,
      propertyPath,
      `Value does not match expected type ${expectedTypes.join(" or ")}.`,
    );

    return;
  }

  // ----------------------------------------------------------
  // ENUM
  // ----------------------------------------------------------

  if (
    Array.isArray(rules.enum) &&
    !rules.enum.some(
      (allowedValue) =>
        isDeepStrictEqual(allowedValue, value),
    )
  ) {
    addError(
      errors,
      propertyPath,
      "Value is not one of the permitted options.",
    );
  }

  // ----------------------------------------------------------
  // STRING LENGTH
  // ----------------------------------------------------------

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

  // ----------------------------------------------------------
  // REGULAR EXPRESSION
  // ----------------------------------------------------------

  if (
    typeof value === "string" &&
    typeof rules.pattern === "string"
  ) {
    const pattern = new RegExp(rules.pattern);

    if (!pattern.test(value)) {
      addError(
        errors,
        propertyPath,
        "Value does not match the required pattern.",
      );
    }
  }

  // ----------------------------------------------------------
  // FORMAT
  // ----------------------------------------------------------

  if (
    rules.format !== undefined &&
    !validateFormat(value, rules.format)
  ) {
    addError(
      errors,
      propertyPath,
      `Value is not a valid ${rules.format}.`,
    );
  }

  // ----------------------------------------------------------
  // NUMERIC LIMITS
  // ----------------------------------------------------------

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

  // ----------------------------------------------------------
  // ARRAY LIMITS
  // ----------------------------------------------------------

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
    // --------------------------------------------------------
    // REJECT SYMBOLIC LINKS
    // --------------------------------------------------------

    const linkStats = fs.lstatSync(absolutePath);

    if (linkStats.isSymbolicLink()) {
      throw new Error(
        "Symbolic links are not permitted for the environment schema file.",
      );
    }

    if (!linkStats.isFile()) {
      throw new Error(
        "Environment schema must be a regular file.",
      );
    }

    // --------------------------------------------------------
    // OPEN FILE WITHOUT FOLLOWING FINAL-COMPONENT SYMLINKS
    // --------------------------------------------------------

    const noFollowFlag = fs.constants.O_NOFOLLOW ?? 0;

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

    // Detect replacement between lstat and open.
    if (
      stats.dev !== linkStats.dev ||
      stats.ino !== linkStats.ino
    ) {
      throw new Error(
        "Environment schema file changed during secure file access.",
      );
    }

    // --------------------------------------------------------
    // READ FILE
    // --------------------------------------------------------

    const contents = fs.readFileSync(
      fileDescriptor,
      "utf8",
    );

    if (!contents.trim()) {
      throw new Error(
        "Environment schema file is empty.",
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

    // --------------------------------------------------------
    // VALIDATE AND FREEZE
    // --------------------------------------------------------

    validateSchemaDefinition(schema);

    return deepFreeze(schema);
  } catch (error) {
    throw new Error(
      `Unable to load environment schema: ${error.message}`,
      { cause: error },
    );
  } finally {
    if (fileDescriptor !== undefined) {
      try {
        fs.closeSync(fileDescriptor);
      } catch {
        // Preserve the original error.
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

  if (!isPlainObject(options)) {
    return {
      valid: false,
      errors: [
        {
          path: "$options",
          message: "Validation options must be a plain object.",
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
    if (!hasOwn(environment, name)) {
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
    if (!hasOwn(environment, name)) {
      continue;
    }

    validateProperty(
      name,
      environment[name],
      rules,
      errors,
    );

    if (errors.length >= MAX_ERRORS) {
      break;
    }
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

        if (errors.length >= MAX_ERRORS) {
          break;
        }
      }
    }
  }

  // ----------------------------------------------------------
  // RESULT
  // ----------------------------------------------------------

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
      hasOwn(environment, name),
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
