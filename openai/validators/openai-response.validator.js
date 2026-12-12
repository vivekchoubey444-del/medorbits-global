/**
 * MedOrbits -- OpenAI Response Validator
 * File: /openai/validators/openai-response.validator.js
 *
 * Purpose:
 * - Validate normalized OpenAI text responses.
 * - Reject malformed or empty responses.
 * - Enforce a maximum response length.
 * - Normalize response text and response IDs.
 * - Return a predictable response structure.
 *
 * Runtime:
 * - Node.js >= 22
 * - ES Modules
 *
 * Expected input:
 * {
 *   text: string,
 *   responseId?: string | null
 * }
 */

const DEFAULT_MAX_RESPONSE_LENGTH = 100_000;

const ERROR_MESSAGES = Object.freeze({
  INVALID_RESPONSE:
    "OpenAI response must be an object.",

  INVALID_OPTIONS:
    "OpenAI response validator options must be an object.",

  INVALID_MAX_LENGTH:
    "Maximum response length must be a positive safe integer.",

  MISSING_TEXT:
    "OpenAI response text is missing or empty.",

  RESPONSE_TOO_LONG:
    "OpenAI response exceeds the permitted length."
});

/**
 * Checks whether a value is a plain object.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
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

/**
 * Resolves and validates validator options.
 *
 * @param {unknown} options
 * @returns {{ maxLength: number }}
 */
function resolveOptions(options = {}) {
  if (!isPlainObject(options)) {
    throw new TypeError(ERROR_MESSAGES.INVALID_OPTIONS);
  }

  const maxLength =
    options.maxLength ?? DEFAULT_MAX_RESPONSE_LENGTH;

  if (
    !Number.isSafeInteger(maxLength) ||
    maxLength <= 0
  ) {
    throw new RangeError(ERROR_MESSAGES.INVALID_MAX_LENGTH);
  }

  return { maxLength };
}

/**
 * Normalizes a response identifier.
 *
 * @param {unknown} responseId
 * @returns {string | null}
 */
function normalizeResponseId(responseId) {
  if (
    typeof responseId !== "string" ||
    !responseId.trim()
  ) {
    return null;
  }

  return responseId.trim();
}

/**
 * Validates and normalizes a text response.
 *
 * @param {unknown} response
 * @param {{ maxLength?: number }} options
 *
 * @returns {{
 *   text: string,
 *   responseId: string | null
 * }}
 *
 * @throws {TypeError}
 * @throws {RangeError}
 */
export function validateTextResponse(
  response,
  options = {}
) {
  if (!isPlainObject(response)) {
    throw new TypeError(ERROR_MESSAGES.INVALID_RESPONSE);
  }

  const { maxLength } = resolveOptions(options);

  if (
    typeof response.text !== "string" ||
    !response.text.trim()
  ) {
    throw new TypeError(ERROR_MESSAGES.MISSING_TEXT);
  }

  const text = response.text.trim();

  if (text.length > maxLength) {
    throw new RangeError(ERROR_MESSAGES.RESPONSE_TOO_LONG);
  }

  return Object.freeze({
    text,
    responseId: normalizeResponseId(response.responseId)
  });
}

/**
 * Returns the default response length limit.
 *
 * @returns {number}
 */
export function getDefaultMaxResponseLength() {
  return DEFAULT_MAX_RESPONSE_LENGTH;
}

/**
 * Exposes the validator's error messages.
 */
export { ERROR_MESSAGES };

/**
 * Default module export.
 */
export default Object.freeze({
  validateTextResponse,
  getDefaultMaxResponseLength,
  DEFAULT_MAX_RESPONSE_LENGTH,
  ERROR_MESSAGES
});
