/**
 * MedOrbits Global | API Validation Engine
 * File: apps/api/_lib/validation.js
 * Version: 3.0.0
 * Policy: MO-VALIDATION-001
 * Runtime: Node.js >=22.13.0 | ESM
 */

import {
  ValidationError,
} from "./errors.js";

const DEFAULT_MAX_LENGTH = 10_000;

const UNSAFE_KEYS = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);

/**
 * Basic type helpers.
 */
export const isString = (value) =>
  typeof value === "string";

export const isNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

export const isInteger = Number.isSafeInteger;

export const isBoolean = (value) =>
  typeof value === "boolean";

export const isArray = Array.isArray;

export function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

/**
 * Reject unsafe object keys recursively.
 */
export function containsUnsafeKeys(value, depth = 0) {
  if (depth > 20) return true;

  if (Array.isArray(value)) {
    return value.some((item) =>
      containsUnsafeKeys(item, depth + 1),
    );
  }

  if (!isPlainObject(value)) return false;

  return Object.entries(value).some(([key, child]) =>
    UNSAFE_KEYS.has(key) ||
    containsUnsafeKeys(child, depth + 1),
  );
}

/**
 * String validation.
 */
export function validateString(value, {
  required = true,
  minLength = 1,
  maxLength = DEFAULT_MAX_LENGTH,
  trim = true,
  pattern,
  label = "Value",
} = {}) {
  if (value === undefined || value === null) {
    if (!required) return null;
    throw new ValidationError(`${label} is required.`);
  }

  if (!isString(value)) {
    throw new ValidationError(`${label} must be a string.`);
  }

  const result = trim ? value.trim() : value;

  if (result.length < minLength || result.length > maxLength) {
    throw new ValidationError(
      `${label} must contain ${minLength} to ${maxLength} characters.`,
    );
  }

  if (pattern && !pattern.test(result)) {
    throw new ValidationError(`${label} has an invalid format.`);
  }

  return result;
}

/**
 * Email validation.
 */
export function validateEmail(value, options = {}) {
  const email = validateString(value, {
    ...options,
    maxLength: options.maxLength ?? 254,
    label: options.label ?? "Email",
  }).toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ValidationError("Enter a valid email address.");
  }

  return email;
}

/**
 * Indian mobile number validation.
 * Returns a normalized 10-digit number.
 */
export function validateIndianPhone(value, options = {}) {
  const phone = validateString(value, {
    ...options,
    maxLength: 20,
    label: options.label ?? "Phone number",
  });

  const normalized = phone.replace(/[\s()+-]/g, "");
  const digits = normalized.startsWith("91") &&
    normalized.length === 12
    ? normalized.slice(2)
    : normalized;

  if (!/^[6-9]\d{9}$/.test(digits)) {
    throw new ValidationError("Enter a valid Indian mobile number.");
  }

  return digits;
}

/**
 * Numeric validation.
 */
export function validateNumber(value, {
  required = true,
  min = -Number.MAX_SAFE_INTEGER,
  max = Number.MAX_SAFE_INTEGER,
  integer = false,
  label = "Value",
} = {}) {
  if (value === undefined || value === null) {
    if (!required) return null;
    throw new ValidationError(`${label} is required.`);
  }

  if (
    !isNumber(value) ||
    (integer && !Number.isSafeInteger(value)) ||
    value < min ||
    value > max
  ) {
    throw new ValidationError(`${label} is invalid.`);
  }

  return value;
}

/**
 * Boolean validation.
 */
export function validateBoolean(value, {
  required = true,
  label = "Value",
} = {}) {
  if (value === undefined || value === null) {
    if (!required) return null;
    throw new ValidationError(`${label} is required.`);
  }

  if (!isBoolean(value)) {
    throw new ValidationError(`${label} must be a boolean.`);
  }

  return value;
}

/**
 * Enum validation.
 */
export function validateEnum(value, allowedValues, {
  required = true,
  label = "Value",
} = {}) {
  if (value === undefined || value === null) {
    if (!required) return null;
    throw new ValidationError(`${label} is required.`);
  }

  if (
    !Array.isArray(allowedValues) ||
    !allowedValues.includes(value)
  ) {
    throw new ValidationError(`${label} has an invalid value.`);
  }

  return value;
}

/**
 * UUID validation.
 */
export function validateUUID(value, options = {}) {
  const uuid = validateString(value, {
    ...options,
    minLength: 36,
    maxLength: 36,
    label: options.label ?? "ID",
  });

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid)
  ) {
    throw new ValidationError("Invalid identifier.");
  }

  return uuid;
}

/**
 * ISO date validation.
 */
export function validateDate(value, options = {}) {
  const date = validateString(value, {
    ...options,
    maxLength: 40,
    label: options.label ?? "Date",
  });

  if (
    !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(date) ||
    Number.isNaN(Date.parse(date))
  ) {
    throw new ValidationError("Invalid date.");
  }

  return date;
}

/**
 * Pagination validation.
 */
export function validatePagination(query = {}) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new ValidationError("Invalid pagination parameters.");
  }

  return Object.freeze({
    page,
    limit,
    offset: (page - 1) * limit,
  });
}

/**
 * Validate an object against a field schema.
 *
 * Example:
 *
 * validateObject(body, {
 *   name: { type: "string", required: true, maxLength: 100 },
 *   email: { type: "email", required: true },
 *   phone: { type: "phone", required: true }
 * });
 */
export function validateObject(input, schema, {
  rejectUnknown = true,
} = {}) {
  if (!isPlainObject(input) || !isPlainObject(schema)) {
    throw new ValidationError("Invalid request data.");
  }

  if (containsUnsafeKeys(input)) {
    throw new ValidationError("Request contains unsafe fields.");
  }

  const output = {};

  if (rejectUnknown) {
    for (const key of Object.keys(input)) {
      if (!Object.hasOwn(schema, key)) {
        throw new ValidationError(`Unexpected field: ${key}.`);
      }
    }
  }

  for (const [key, rules] of Object.entries(schema)) {
    if (!isPlainObject(rules)) {
      throw new TypeError(`Invalid validation schema for ${key}.`);
    }

    const value = input[key];
    const options = {
      ...rules,
      label: rules.label ?? key,
    };

    switch (rules.type) {
      case "string":
        output[key] = validateString(value, options);
        break;

      case "email":
        output[key] = validateEmail(value, options);
        break;

      case "phone":
        output[key] = validateIndianPhone(value, options);
        break;

      case "number":
        output[key] = validateNumber(value, options);
        break;

      case "integer":
        output[key] = validateNumber(value, {
          ...options,
          integer: true,
        });
        break;

      case "boolean":
        output[key] = validateBoolean(value, options);
        break;

      case "enum":
        output[key] = validateEnum(
          value,
          rules.values,
          options,
        );
        break;

      case "uuid":
        output[key] = validateUUID(value, options);
        break;

      case "date":
        output[key] = validateDate(value, options);
        break;

      default:
        throw new TypeError(
          `Unsupported validation type: ${rules.type}`,
        );
    }
  }

  return Object.freeze(output);
}

/**
 * Validate request body and return trusted normalized data.
 */
export function validateBody(req, schema, options = {}) {
  return validateObject(req.body, schema, options);
}

/**
 * Validate query parameters.
 */
export function validateQuery(req, schema, options = {}) {
  return validateObject(req.query ?? {}, schema, options);
}

/**
 * Validate route parameters.
 */
export function validateParams(req, schema, options = {}) {
  return validateObject(req.params ?? {}, schema, options);
}

/**
 * Express-compatible validation middleware.
 */
export function validateRequest(schema, {
  source = "body",
  rejectUnknown = true,
} = {}) {
  const sources = {
    body: "body",
    query: "query",
    params: "params",
  };

  if (!Object.hasOwn(sources, source)) {
    throw new TypeError("Unsupported validation source.");
  }

  return function validationMiddleware(req, res, next) {
    try {
      const input = req[source] ?? {};

      req.validated = {
        ...(req.validated ?? {}),
        [source]: validateObject(input, schema, {
          rejectUnknown,
        }),
      };

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

/**
 * Public validation interface.
 */
export const VALIDATION = Object.freeze({
  isString,
  isNumber,
  isInteger,
  isBoolean,
  isArray,
  isPlainObject,
  containsUnsafeKeys,
  validateString,
  validateEmail,
  validateIndianPhone,
  validateNumber,
  validateBoolean,
  validateEnum,
  validateUUID,
  validateDate,
  validatePagination,
  validateObject,
  validateBody,
  validateQuery,
  validateParams,
  validateRequest,
});

export default VALIDATION;
