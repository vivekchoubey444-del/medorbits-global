'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/api/shared/validation.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Centralized input validation for serverless API functions.
 *
 * Features:
 *   - Required and optional field validation
 *   - String and numeric validation
 *   - Email and phone validation
 *   - UUID and identifier validation
 *   - Pagination validation
 *   - Enum and date validation
 *   - Object and array validation
 *   - Structured validation errors
 *
 * Security:
 *   - Reject unexpected input types.
 *   - Do not silently coerce untrusted values.
 *   - Return field-level errors without exposing internal details.
 * =============================================================================
 */

const DEFAULT_LIMIT = 100;
const DEFAULT_PAGE = 1;
const MAX_STRING_LENGTH = 10000;

const EMAIL_REGEX =
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const PHONE_REGEX =
  /^\+?[1-9]\d{6,14}$/;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SLUG_REGEX =
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const IDENTIFIER_REGEX =
  /^[a-zA-Z0-9_-]{1,128}$/;

const DATE_REGEX =
  /^\d{4}-\d{2}-\d{2}$/;

class ValidationError extends Error {
  constructor(errors = [], message = 'Validation failed.') {
    super(message);

    this.name = 'ValidationError';
    this.code = 'VALIDATION_ERROR';
    this.statusCode = 422;
    this.details = Array.isArray(errors) ? errors : [];
  }
}

/**
 * Create a standardized validation detail.
 */
function createIssue(field, code, message, value) {
  const issue = {
    field: String(field || 'unknown'),
    code: String(code || 'INVALID_VALUE'),
    message: String(message || 'Invalid value.'),
  };

  if (value !== undefined) {
    issue.receivedType = Array.isArray(value)
      ? 'array'
      : value === null
        ? 'null'
        : typeof value;
  }

  return issue;
}

/**
 * Check whether a value is a plain object.
 */
function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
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

/**
 * Check whether a value is an empty value.
 */
function isEmpty(value) {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '')
  );
}

/**
 * Validate required fields in an object.
 */
function requiredFields(data, fields = []) {
  const errors = [];

  if (!isPlainObject(data)) {
    return [
      createIssue(
        'body',
        'INVALID_OBJECT',
        'Request body must be an object.',
        data
      ),
    ];
  }

  for (const field of fields) {
    if (isEmpty(data[field])) {
      errors.push(
        createIssue(
          field,
          'REQUIRED',
          `${field} is required.`
        )
      );
    }
  }

  return errors;
}

/**
 * Validate that only allowed fields are supplied.
 */
function allowedFields(data, fields = []) {
  if (!isPlainObject(data)) {
    return [
      createIssue(
        'body',
        'INVALID_OBJECT',
        'Request body must be an object.',
        data
      ),
    ];
  }

  const allowed = new Set(fields);

  return Object.keys(data)
    .filter((field) => !allowed.has(field))
    .map((field) =>
      createIssue(
        field,
        'UNKNOWN_FIELD',
        `${field} is not an allowed field.`
      )
    );
}

/**
 * Validate a string.
 */
function validateString(value, options = {}) {
  const errors = [];

  if (typeof value !== 'string') {
    errors.push(
      createIssue(
        options.field,
        'INVALID_TYPE',
        'Value must be a string.',
        value
      )
    );

    return { valid: false, value: null, errors };
  }

  const normalized = options.trim === false
    ? value
    : value.trim();

  const minLength = options.minLength ?? 0;
  const maxLength = options.maxLength ?? MAX_STRING_LENGTH;

  if (normalized.length < minLength) {
    errors.push(
      createIssue(
        options.field,
        'TOO_SHORT',
        `Value must contain at least ${minLength} characters.`
      )
    );
  }

  if (normalized.length > maxLength) {
    errors.push(
      createIssue(
        options.field,
        'TOO_LONG',
        `Value must not exceed ${maxLength} characters.`
      )
    );
  }

  if (options.pattern && !options.pattern.test(normalized)) {
    errors.push(
      createIssue(
        options.field,
        'INVALID_FORMAT',
        options.patternMessage || 'Value has an invalid format.'
      )
    );
  }

  if (options.allowedValues) {
    if (
      !Array.isArray(options.allowedValues) ||
      !options.allowedValues.includes(normalized)
    ) {
      errors.push(
        createIssue(
          options.field,
          'INVALID_CHOICE',
          'Value is not an allowed choice.'
        )
      );
    }
  }

  return {
    valid: errors.length === 0,
    value: errors.length === 0 ? normalized : null,
    errors,
  };
}

/**
 * Validate an email address.
 */
function validateEmail(value, options = {}) {
  if (typeof value !== 'string') {
    return {
      valid: false,
      value: null,
      errors: [
        createIssue(
          options.field || 'email',
          'INVALID_TYPE',
          'Email must be a string.',
          value
        ),
      ],
    };
  }

  const normalized = value.trim().toLowerCase();

  const result = validateString(normalized, {
    field: options.field || 'email',
    minLength: 3,
    maxLength: 254,
  });

  if (result.valid && !EMAIL_REGEX.test(normalized)) {
    result.valid = false;
    result.value = null;
    result.errors.push(
      createIssue(
        options.field || 'email',
        'INVALID_EMAIL',
        'Enter a valid email address.'
      )
    );
  }

  return result;
}

/**
 * Validate an international phone number.
 *
 * Expected format: digits with an optional leading +.
 * Formatting characters must be normalized by the caller if needed.
 */
function validatePhone(value, options = {}) {
  const field = options.field || 'phone';

  if (typeof value !== 'string') {
    return {
      valid: false,
      value: null,
      errors: [
        createIssue(
          field,
          'INVALID_TYPE',
          'Phone number must be a string.',
          value
        ),
      ],
    };
  }

  const normalized = value.trim();

  const valid = PHONE_REGEX.test(normalized);

  return {
    valid,
    value: valid ? normalized : null,
    errors: valid
      ? []
      : [
          createIssue(
            field,
            'INVALID_PHONE',
            'Enter a valid international phone number.'
          ),
        ],
  };
}

/**
 * Validate a number without coercing strings.
 */
function validateNumber(value, options = {}) {
  const field = options.field || 'value';
  const errors = [];

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return {
      valid: false,
      value: null,
      errors: [
        createIssue(
          field,
          'INVALID_NUMBER',
          'Value must be a finite number.',
          value
        ),
      ],
    };
  }

  if (options.integer === true && !Number.isInteger(value)) {
    errors.push(
      createIssue(
        field,
        'INTEGER_REQUIRED',
        'Value must be an integer.'
      )
    );
  }

  if (options.min !== undefined && value < options.min) {
    errors.push(
      createIssue(
        field,
        'BELOW_MINIMUM',
        `Value must be at least ${options.min}.`
      )
    );
  }

  if (options.max !== undefined && value > options.max) {
    errors.push(
      createIssue(
        field,
        'ABOVE_MAXIMUM',
        `Value must not exceed ${options.max}.`
      )
    );
  }

  return {
    valid: errors.length === 0,
    value: errors.length === 0 ? value : null,
    errors,
  };
}

/**
 * Validate a boolean.
 */
function validateBoolean(value, options = {}) {
  const valid = typeof value === 'boolean';

  return {
    valid,
    value: valid ? value : null,
    errors: valid
      ? []
      : [
          createIssue(
            options.field || 'value',
            'INVALID_BOOLEAN',
            'Value must be true or false.',
            value
          ),
        ],
  };
}

/**
 * Validate an array.
 */
function validateArray(value, options = {}) {
  const field = options.field || 'value';

  if (!Array.isArray(value)) {
    return {
      valid: false,
      value: null,
      errors: [
        createIssue(
          field,
          'INVALID_ARRAY',
          'Value must be an array.',
          value
        ),
      ],
    };
  }

  const errors = [];

  if (
    options.minItems !== undefined &&
    value.length < options.minItems
  ) {
    errors.push(
      createIssue(
        field,
        'TOO_FEW_ITEMS',
        `Array must contain at least ${options.minItems} items.`
      )
    );
  }

  if (
    options.maxItems !== undefined &&
    value.length > options.maxItems
  ) {
    errors.push(
      createIssue(
        field,
        'TOO_MANY_ITEMS',
        `Array must not contain more than ${options.maxItems} items.`
      )
    );
  }

  return {
    valid: errors.length === 0,
    value: errors.length === 0 ? value : null,
    errors,
  };
}

/**
 * Validate a UUID.
 */
function validateUUID(value, options = {}) {
  const valid =
    typeof value === 'string' &&
    UUID_REGEX.test(value);

  return {
    valid,
    value: valid ? value.toLowerCase() : null,
    errors: valid
      ? []
      : [
          createIssue(
            options.field || 'id',
            'INVALID_UUID',
            'Value must be a valid UUID.',
            value
          ),
        ],
  };
}

/**
 * Validate a slug.
 */
function validateSlug(value, options = {}) {
  const valid =
    typeof value === 'string' &&
    SLUG_REGEX.test(value);

  return {
    valid,
    value: valid ? value : null,
    errors: valid
      ? []
      : [
          createIssue(
            options.field || 'slug',
            'INVALID_SLUG',
            'Value must be a lowercase URL-safe slug.',
            value
          ),
        ],
  };
}

/**
 * Validate a general identifier.
 */
function validateIdentifier(value, options = {}) {
  const valid =
    typeof value === 'string' &&
    IDENTIFIER_REGEX.test(value);

  return {
    valid,
    value: valid ? value : null,
    errors: valid
      ? []
      : [
          createIssue(
            options.field || 'id',
            'INVALID_IDENTIFIER',
            'Value contains invalid identifier characters.',
            value
          ),
        ],
  };
}

/**
 * Validate an ISO date in YYYY-MM-DD format.
 */
function validateDate(value, options = {}) {
  const field = options.field || 'date';

  if (
    typeof value !== 'string' ||
    !DATE_REGEX.test(value)
  ) {
    return {
      valid: false,
      value: null,
      errors: [
        createIssue(
          field,
          'INVALID_DATE',
          'Date must use YYYY-MM-DD format.',
          value
        ),
      ],
    };
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  const valid =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;

  return {
    valid,
    value: valid ? value : null,
    errors: valid
      ? []
      : [
          createIssue(
            field,
            'INVALID_CALENDAR_DATE',
            'Enter a valid calendar date.'
          ),
        ],
  };
}

/**
 * Validate an enum value.
 */
function validateEnum(value, allowedValues = [], options = {}) {
  const valid =
    Array.isArray(allowedValues) &&
    allowedValues.includes(value);

  return {
    valid,
    value: valid ? value : null,
    errors: valid
      ? []
      : [
          createIssue(
            options.field || 'value',
            'INVALID_ENUM',
            'Value is not an allowed option.',
            value
          ),
        ],
  };
}

/**
 * Validate pagination query parameters.
 *
 * Accepts numeric strings because URL query parameters are strings.
 */
function validatePagination(query = {}, options = {}) {
  const errors = [];

  const maxLimit = options.maxLimit ?? DEFAULT_LIMIT;

  const parseInteger = (value, fallback, field) => {
    if (value === undefined || value === null || value === '') {
      return fallback;
    }

    if (
      typeof value !== 'string' &&
      typeof value !== 'number'
    ) {
      errors.push(
        createIssue(
          field,
          'INVALID_INTEGER',
          `${field} must be an integer.`,
          value
        )
      );

      return fallback;
    }

    const parsed = Number(value);

    if (!Number.isSafeInteger(parsed)) {
      errors.push(
        createIssue(
          field,
          'INVALID_INTEGER',
          `${field} must be a valid integer.`,
          value
        )
      );

      return fallback;
    }

    return parsed;
  };

  const page = parseInteger(
    query.page,
    DEFAULT_PAGE,
    'page'
  );

  const limit = parseInteger(
    query.limit,
    Math.min(20, maxLimit),
    'limit'
  );

  if (page < 1) {
    errors.push(
      createIssue(
        'page',
        'INVALID_PAGE',
        'Page must be greater than zero.'
      )
    );
  }

  if (limit < 1 || limit > maxLimit) {
    errors.push(
      createIssue(
        'limit',
        'INVALID_LIMIT',
        `Limit must be between 1 and ${maxLimit}.`
      )
    );
  }

  return {
    valid: errors.length === 0,
    value: errors.length === 0
      ? {
          page,
          limit,
          offset: (page - 1) * limit,
        }
      : null,
    errors,
  };
}

/**
 * Validate a request body against a field schema.
 *
 * Supported rules:
 *   required, type, minLength, maxLength, min, max,
 *   integer, pattern, allowedValues, validator.
 */
function validateObject(data, schema = {}, options = {}) {
  const errors = [];

  if (!isPlainObject(data)) {
    return {
      valid: false,
      value: null,
      errors: [
        createIssue(
          'body',
          'INVALID_OBJECT',
          'Request body must be a JSON object.',
          data
        ),
      ],
    };
  }

  const fields = Object.keys(schema);

  if (options.rejectUnknown === true) {
    errors.push(...allowedFields(data, fields));
  }

  for (const [field, rules] of Object.entries(schema)) {
    const value = data[field];
    const config = rules || {};

    if (isEmpty(value)) {
      if (config.required === true) {
        errors.push(
          createIssue(
            field,
            'REQUIRED',
            `${field} is required.`
          )
        );
      }

      continue;
    }

    let result;

    switch (config.type) {
      case 'string':
        result = validateString(value, {
          ...config,
          field,
        });
        break;

      case 'email':
        result = validateEmail(value, { field });
        break;

      case 'phone':
        result = validatePhone(value, { field });
        break;

      case 'number':
        result = validateNumber(value, {
          ...config,
          field,
        });
        break;

      case 'boolean':
        result = validateBoolean(value, { field });
        break;

      case 'array':
        result = validateArray(value, {
          ...config,
          field,
        });
        break;

      case 'uuid':
        result = validateUUID(value, { field });
        break;

      case 'slug':
        result = validateSlug(value, { field });
        break;

      case 'identifier':
        result = validateIdentifier(value, { field });
        break;

      case 'date':
        result = validateDate(value, { field });
        break;

      case 'enum':
        result = validateEnum(
          value,
          config.allowedValues || [],
          { field }
        );
        break;

      case 'object':
        result = {
          valid: isPlainObject(value),
          value: isPlainObject(value) ? value : null,
          errors: isPlainObject(value)
            ? []
            : [
                createIssue(
                  field,
                  'INVALID_OBJECT',
                  `${field} must be an object.`,
                  value
                ),
              ],
        };
        break;

      default:
        errors.push(
          createIssue(
            field,
            'UNSUPPORTED_VALIDATOR',
            `No validator is configured for ${field}.`
          )
        );
        continue;
    }

    if (typeof config.validator === 'function') {
      const customResult = config.validator(value, data);

      if (customResult !== true) {
        result.errors.push(
          createIssue(
            field,
            'CUSTOM_VALIDATION_FAILED',
            typeof customResult === 'string'
              ? customResult
              : `${field} is invalid.`
          )
        );

        result.valid = false;
        result.value = null;
      }
    }

    errors.push(...result.errors);
  }

  return {
    valid: errors.length === 0,
    value: errors.length === 0 ? data : null,
    errors,
  };
}

/**
 * Throw a standardized ValidationError when validation fails.
 */
function assertValid(result, message = 'Validation failed.') {
  if (!result || result.valid !== true) {
    throw new ValidationError(
      result?.errors || [],
      message
    );
  }

  return result.value;
}

/**
 * Validate an object and return a sanitized allowlisted object.
 *
 * Only schema fields are copied into the result.
 */
function validateAndPick(data, schema = {}) {
  const result = validateObject(data, schema, {
    rejectUnknown: true,
  });

  if (!result.valid) {
    return result;
  }

  const value = {};

  for (const field of Object.keys(schema)) {
    if (data[field] !== undefined) {
      value[field] = data[field];
    }
  }

  return {
    valid: true,
    value,
    errors: [],
  };
}

module.exports = Object.freeze({
  DEFAULT_LIMIT,
  DEFAULT_PAGE,
  MAX_STRING_LENGTH,

  EMAIL_REGEX,
  PHONE_REGEX,
  UUID_REGEX,
  SLUG_REGEX,
  IDENTIFIER_REGEX,
  DATE_REGEX,

  ValidationError,
  createIssue,
  isPlainObject,
  isEmpty,

  requiredFields,
  allowedFields,

  validateString,
  validateEmail,
  validatePhone,
  validateNumber,
  validateBoolean,
  validateArray,
  validateUUID,
  validateSlug,
  validateIdentifier,
  validateDate,
  validateEnum,
  validatePagination,
  validateObject,
  validateAndPick,

  assertValid,
});
