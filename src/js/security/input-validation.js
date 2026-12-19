'use strict';

/**
 * MedOrbits Input Validation
 *
 * Shared validation and normalization utilities.
 * Browser and Node.js compatible.
 */

export const VALIDATION_ERRORS = Object.freeze({
  REQUIRED: 'This field is required.',
  INVALID_TYPE: 'Invalid input type.',
  INVALID_EMAIL: 'Enter a valid email address.',
  INVALID_PHONE: 'Enter a valid phone number.',
  INVALID_URL: 'Enter a valid URL.',
  INVALID_UUID: 'Enter a valid UUID.',
  INVALID_DATE: 'Enter a valid date.',
  INVALID_NUMBER: 'Enter a valid number.',
  OUT_OF_RANGE: 'Value is outside the permitted range.',
  TOO_SHORT: 'Input is shorter than the minimum length.',
  TOO_LONG: 'Input exceeds the maximum length.',
  INVALID_FORMAT: 'Input format is invalid.',
  INVALID_FILE: 'File type is not permitted.',
  FILE_TOO_LARGE: 'File exceeds the permitted size.',
});

const EMAIL_PATTERN =
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const PHONE_PATTERN =
  /^\+?[1-9]\d{6,14}$/;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CONTROL_CHARACTER_PATTERN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function createResult(valid, value, error = null) {
  return Object.freeze({
    valid,
    value,
    error,
  });
}

/**
 * Normalize a string without changing its semantic content.
 */
export function normalizeString(value, options = {}) {
  if (typeof value !== 'string') {
    return '';
  }

  const {
    trim = true,
    lowercase = false,
    uppercase = false,
    collapseWhitespace = false,
  } = options;

  let normalized = value;

  if (trim) normalized = normalized.trim();

  if (collapseWhitespace) {
    normalized = normalized.replace(/\s+/g, ' ');
  }

  if (lowercase) normalized = normalized.toLowerCase();
  if (uppercase) normalized = normalized.toUpperCase();

  return normalized;
}

/**
 * Validate required values.
 */
export function validateRequired(value) {
  const valid = !(
    value === null ||
    value === undefined ||
    (typeof value === 'string' && !value.trim()) ||
    (Array.isArray(value) && value.length === 0)
  );

  return createResult(
    valid,
    value,
    valid ? null : VALIDATION_ERRORS.REQUIRED,
  );
}

/**
 * Validate string length.
 */
export function validateLength(value, options = {}) {
  const { min = 0, max = Infinity, trim = true } = options;

  if (typeof value !== 'string') {
    return createResult(
      false,
      value,
      VALIDATION_ERRORS.INVALID_TYPE,
    );
  }

  const normalized = trim ? value.trim() : value;

  if (normalized.length < min) {
    return createResult(
      false,
      normalized,
      VALIDATION_ERRORS.TOO_SHORT,
    );
  }

  if (normalized.length > max) {
    return createResult(
      false,
      normalized,
      VALIDATION_ERRORS.TOO_LONG,
    );
  }

  return createResult(true, normalized);
}

/**
 * Validate email address.
 */
export function validateEmail(value) {
  const email = normalizeString(value, {
    lowercase: true,
  });

  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return createResult(
      false,
      email,
      VALIDATION_ERRORS.INVALID_EMAIL,
    );
  }

  return createResult(true, email);
}

/**
 * Validate international phone numbers.
 *
 * Input must contain a country calling code.
 * This checks basic E.164-compatible syntax, not number ownership.
 */
export function validatePhone(value) {
  const phone = typeof value === 'string'
    ? value.replace(/[\s()-]/g, '')
    : '';

  if (!PHONE_PATTERN.test(phone) || phone.length > 16) {
    return createResult(
      false,
      phone,
      VALIDATION_ERRORS.INVALID_PHONE,
    );
  }

  return createResult(true, phone);
}

/**
 * Validate numeric values.
 */
export function validateNumber(value, options = {}) {
  const {
    min = -Infinity,
    max = Infinity,
    integer = false,
  } = options;

  if (
    value === null ||
    value === undefined ||
    value === '' ||
    typeof value === 'boolean'
  ) {
    return createResult(
      false,
      value,
      VALIDATION_ERRORS.INVALID_NUMBER,
    );
  }

  const number = typeof value === 'number'
    ? value
    : Number(value);

  if (!Number.isFinite(number)) {
    return createResult(
      false,
      value,
      VALIDATION_ERRORS.INVALID_NUMBER,
    );
  }

  if (integer && !Number.isInteger(number)) {
    return createResult(
      false,
      number,
      VALIDATION_ERRORS.INVALID_FORMAT,
    );
  }

  if (number < min || number > max) {
    return createResult(
      false,
      number,
      VALIDATION_ERRORS.OUT_OF_RANGE,
    );
  }

  return createResult(true, number);
}

/**
 * Validate URLs.
 *
 * HTTPS is required by default.
 */
export function validateUrl(value, options = {}) {
  const {
    protocols = ['https:'],
    allowLocalhost = false,
  } = options;

  if (typeof value !== 'string' || !value.trim()) {
    return createResult(
      false,
      value,
      VALIDATION_ERRORS.INVALID_URL,
    );
  }

  try {
    const url = new URL(value.trim());

    const allowedProtocols = new Set(protocols);

    if (!allowedProtocols.has(url.protocol)) {
      throw new TypeError('Unsupported URL protocol.');
    }

    if (url.username || url.password) {
      throw new TypeError('URL credentials are not permitted.');
    }

    const hostname = url.hostname.toLowerCase();

    if (
      !allowLocalhost &&
      (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]')
    ) {
      throw new TypeError('Localhost URLs are not permitted.');
    }

    return createResult(true, url.href);
  } catch {
    return createResult(
      false,
      value,
      VALIDATION_ERRORS.INVALID_URL,
    );
  }
}

/**
 * Validate UUID values.
 */
export function validateUUID(value) {
  const uuid = typeof value === 'string' ? value.trim() : '';

  const valid = UUID_PATTERN.test(uuid);

  return createResult(
    valid,
    uuid,
    valid ? null : VALIDATION_ERRORS.INVALID_UUID,
  );
}

/**
 * Validate date values.
 */
export function validateDate(value) {
  let date;

  if (value instanceof Date) {
    date = new Date(value.getTime());
  } else if (typeof value === 'string' && value.trim()) {
    date = new Date(value);
  } else {
    return createResult(
      false,
      value,
      VALIDATION_ERRORS.INVALID_DATE,
    );
  }

  if (Number.isNaN(date.getTime())) {
    return createResult(
      false,
      value,
      VALIDATION_ERRORS.INVALID_DATE,
    );
  }

  return createResult(true, date.toISOString());
}

/**
 * Validate an allowed value.
 */
export function validateEnum(value, allowedValues = []) {
  if (!Array.isArray(allowedValues)) {
    throw new TypeError('allowedValues must be an array.');
  }

  const valid = allowedValues.includes(value);

  return createResult(
    valid,
    value,
    valid ? null : VALIDATION_ERRORS.INVALID_FORMAT,
  );
}

/**
 * Validate a file using an explicit allowlist.
 *
 * This is client-side validation only. The server must independently
 * inspect file content, signatures, size and storage permissions.
 */
export function validateFile(file, options = {}) {
  const {
    allowedMimeTypes = [],
    maxSizeBytes = 5 * 1024 * 1024,
  } = options;

  if (
    !file ||
    typeof file !== 'object' ||
    typeof file.size !== 'number' ||
    typeof file.type !== 'string'
  ) {
    return createResult(
      false,
      null,
      VALIDATION_ERRORS.INVALID_FILE,
    );
  }

  if (
    !Array.isArray(allowedMimeTypes) ||
    allowedMimeTypes.length === 0
  ) {
    throw new TypeError(
      'An explicit allowedMimeTypes list is required.',
    );
  }

  if (
    !Number.isFinite(maxSizeBytes) ||
    maxSizeBytes < 1
  ) {
    throw new TypeError('maxSizeBytes must be positive.');
  }

  if (!allowedMimeTypes.includes(file.type)) {
    return createResult(
      false,
      file,
      VALIDATION_ERRORS.INVALID_FILE,
    );
  }

  if (file.size < 1 || file.size > maxSizeBytes) {
    return createResult(
      false,
      file,
      VALIDATION_ERRORS.FILE_TOO_LARGE,
    );
  }

  return createResult(true, file);
}

/**
 * Detect control characters in text input.
 */
export function containsControlCharacters(value) {
  return typeof value === 'string' &&
    CONTROL_CHARACTER_PATTERN.test(value);
}

/**
 * Validate a plain object against field validators.
 *
 * Schema example:
 * {
 *   email: validateEmail,
 *   phone: validatePhone
 * }
 */
export function validateObject(value, schema = {}) {
  if (!isPlainObject(value) || !isPlainObject(schema)) {
    return createResult(
      false,
      value,
      VALIDATION_ERRORS.INVALID_TYPE,
    );
  }

  const errors = {};
  const normalized = {};

  for (const [field, validator] of Object.entries(schema)) {
    if (typeof validator !== 'function') {
      throw new TypeError(
        `Validator for "${field}" must be a function.`,
      );
    }

    const result = validator(value[field]);

    if (!result || typeof result.valid !== 'boolean') {
      throw new TypeError(
        `Validator for "${field}" returned an invalid result.`,
      );
    }

    if (result.valid) {
      normalized[field] = result.value;
    } else {
      errors[field] = result.error;
    }
  }

  const valid = Object.keys(errors).length === 0;

  return Object.freeze({
    valid,
    value: Object.freeze(normalized),
    errors: Object.freeze(errors),
    error: valid ? null : VALIDATION_ERRORS.INVALID_FORMAT,
  });
}

/**
 * Validate a string for unsafe control characters.
 *
 * This does not replace contextual output encoding or sanitization.
 */
export function validateSafeText(value, options = {}) {
  const { maxLength = 10_000 } = options;

  if (typeof value !== 'string') {
    return createResult(
      false,
      value,
      VALIDATION_ERRORS.INVALID_TYPE,
    );
  }

  const normalized = value.trim();

  if (normalized.length > maxLength) {
    return createResult(
      false,
      normalized,
      VALIDATION_ERRORS.TOO_LONG,
    );
  }

  if (containsControlCharacters(normalized)) {
    return createResult(
      false,
      normalized,
      VALIDATION_ERRORS.INVALID_FORMAT,
    );
  }

  return createResult(true, normalized);
}

export default Object.freeze({
  VALIDATION_ERRORS,
  normalizeString,
  validateRequired,
  validateLength,
  validateEmail,
  validatePhone,
  validateNumber,
  validateUrl,
  validateUUID,
  validateDate,
  validateEnum,
  validateFile,
  containsControlCharacters,
  validateObject,
  validateSafeText,
});
