
/**
 * MedOrbits Global
 * File: /apps/tests/unit/helpers/assertions.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Shared assertion utilities for unit tests.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in modules only.
 */

import assert from 'node:assert/strict';

/**
 * Assert that a value is a plain object.
 *
 * @param {unknown} value
 * @param {string} [message]
 * @returns {void}
 */
export function assertPlainObject(value, message = 'Expected a plain object') {
  assert.ok(
    value !== null &&
      typeof value === 'object' &&
      (Object.getPrototypeOf(value) === Object.prototype ||
        Object.getPrototypeOf(value) === null),
    message,
  );
}

/**
 * Assert that an object contains the required properties.
 *
 * @param {object} value
 * @param {string[]} keys
 * @returns {void}
 */
export function assertHasProperties(value, keys) {
  assertPlainObject(value);

  for (const key of keys) {
    assert.ok(
      Object.prototype.hasOwnProperty.call(value, key),
      `Expected object to contain property "${key}"`,
    );
  }
}

/**
 * Assert that a value is a non-empty string.
 *
 * @param {unknown} value
 * @param {string} [message]
 * @returns {void}
 */
export function assertNonEmptyString(
  value,
  message = 'Expected a non-empty string',
) {
  assert.equal(typeof value, 'string', message);
  assert.ok(value.trim().length > 0, message);
}

/**
 * Assert that a value is a valid HTTP status code.
 *
 * @param {unknown} status
 * @returns {void}
 */
export function assertHttpStatus(status) {
  assert.equal(typeof status, 'number');
  assert.ok(Number.isInteger(status), 'HTTP status must be an integer');
  assert.ok(status >= 100 && status <= 599, 'HTTP status is out of range');
}

/**
 * Assert that an HTTP response has the expected status.
 *
 * Supports response objects using either:
 *   - statusCode
 *   - status
 *
 * @param {object} response
 * @param {number} expectedStatus
 * @returns {void}
 */
export function assertResponseStatus(response, expectedStatus) {
  assert.ok(response && typeof response === 'object');

  assertHttpStatus(expectedStatus);

  const actualStatus = response.statusCode ?? response.status;

  assert.equal(
    actualStatus,
    expectedStatus,
    `Expected HTTP ${expectedStatus}, received ${actualStatus}`,
  );
}

/**
 * Assert that an HTTP response contains a JSON object.
 *
 * @param {unknown} body
 * @returns {void}
 */
export function assertJsonObject(body) {
  assertPlainObject(body, 'Expected JSON response body to be an object');
}

/**
 * Assert that an HTTP response has a success indicator.
 *
 * Supports common response contracts:
 *   { success: true }
 *   { ok: true }
 *
 * @param {object} body
 * @returns {void}
 */
export function assertSuccessResponse(body) {
  assertJsonObject(body);

  assert.ok(
    body.success === true || body.ok === true,
    'Expected response to indicate success',
  );
}

/**
 * Assert that an HTTP response has an error indicator.
 *
 * Supports common response contracts:
 *   { success: false }
 *   { ok: false }
 *   { error: "..." }
 *
 * @param {object} body
 * @returns {void}
 */
export function assertErrorResponse(body) {
  assertJsonObject(body);

  assert.ok(
    body.success === false ||
      body.ok === false ||
      typeof body.error === 'string',
    'Expected response to indicate an error',
  );
}

/**
 * Assert that an object does not contain sensitive keys.
 *
 * Checks nested objects and arrays.
 *
 * @param {unknown} value
 * @param {string[]} [sensitiveKeys]
 * @returns {void}
 */
export function assertNoSensitiveKeys(
  value,
  sensitiveKeys = [
    'password',
    'password_hash',
    'access_token',
    'refresh_token',
    'authorization',
    'secret',
    'client_secret',
    'api_key',
    'private_key',
    'card_number',
    'cvv',
  ],
) {
  const sensitive = new Set(
    sensitiveKeys.map((key) => key.toLowerCase()),
  );

  const visited = new WeakSet();

  function inspect(current, path = 'root') {
    if (current === null || typeof current !== 'object') {
      return;
    }

    if (visited.has(current)) {
      return;
    }

    visited.add(current);

    if (Array.isArray(current)) {
      current.forEach((item, index) => {
        inspect(item, `${path}[${index}]`);
      });

      return;
    }

    for (const [key, nestedValue] of Object.entries(current)) {
      assert.ok(
        !sensitive.has(key.toLowerCase()),
        `Sensitive property found at ${path}.${key}`,
      );

      inspect(nestedValue, `${path}.${key}`);
    }
  }

  inspect(value);
}

/**
 * Assert that a string does not expose sensitive values.
 *
 * This checks explicitly supplied values rather than guessing
 * whether arbitrary text is sensitive.
 *
 * @param {string} output
 * @param {string[]} sensitiveValues
 * @returns {void}
 */
export function assertDoesNotExpose(
  output,
  sensitiveValues = [],
) {
  assert.equal(typeof output, 'string');

  for (const value of sensitiveValues) {
    if (typeof value !== 'string' || value.length === 0) {
      continue;
    }

    assert.ok(
      !output.includes(value),
      'Output exposes a sensitive value',
    );
  }
}

/**
 * Assert that a promise rejects.
 *
 * @param {() => Promise<unknown>} operation
 * @param {object} [options]
 * @param {Function} [options.errorType]
 * @param {RegExp|string} [options.message]
 * @param {string} [options.code]
 * @returns {Promise<Error>}
 */
export async function assertRejects(
  operation,
  {
    errorType,
    message,
    code,
  } = {},
) {
  assert.equal(typeof operation, 'function');

  let caughtError;

  try {
    await operation();
  } catch (error) {
    caughtError = error;
  }

  assert.ok(caughtError, 'Expected operation to reject');

  if (errorType) {
    assert.ok(
      caughtError instanceof errorType,
      `Expected rejection to be an instance of ${errorType.name}`,
    );
  }

  if (message instanceof RegExp) {
    assert.match(String(caughtError.message), message);
  } else if (typeof message === 'string') {
    assert.equal(caughtError.message, message);
  }

  if (code !== undefined) {
    assert.equal(caughtError.code, code);
  }

  return caughtError;
}

/**
 * Assert that a synchronous operation throws.
 *
 * @param {() => unknown} operation
 * @param {object} [options]
 * @param {Function} [options.errorType]
 * @param {RegExp|string} [options.message]
 * @param {string} [options.code]
 * @returns {Error}
 */
export function assertThrows(
  operation,
  {
    errorType,
    message,
    code,
  } = {},
) {
  assert.equal(typeof operation, 'function');

  let caughtError;

  try {
    operation();
  } catch (error) {
    caughtError = error;
  }

  assert.ok(caughtError, 'Expected operation to throw');

  if (errorType) {
    assert.ok(
      caughtError instanceof errorType,
      `Expected thrown error to be an instance of ${errorType.name}`,
    );
  }

  if (message instanceof RegExp) {
    assert.match(String(caughtError.message), message);
  } else if (typeof message === 'string') {
    assert.equal(caughtError.message, message);
  }

  if (code !== undefined) {
    assert.equal(caughtError.code, code);
  }

  return caughtError;
}

/**
 * Assert that a value is within an inclusive numeric range.
 *
 * @param {number} value
 * @param {number} minimum
 * @param {number} maximum
 * @returns {void}
 */
export function assertInRange(value, minimum, maximum) {
  assert.equal(typeof value, 'number');
  assert.ok(Number.isFinite(value), 'Expected a finite number');
  assert.ok(minimum <= maximum, 'Invalid range boundaries');

  assert.ok(
    value >= minimum && value <= maximum,
    `Expected ${value} to be between ${minimum} and ${maximum}`,
  );
}

/**
 * Assert that a value is a valid ISO date string.
 *
 * Requires a complete ISO timestamp with timezone information.
 *
 * @param {string} value
 * @returns {void}
 */
export function assertIsoDateTime(value) {
  assertNonEmptyString(value);

  assert.match(
    value,
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/,
    'Expected an ISO 8601 date-time with timezone',
  );

  assert.ok(
    Number.isFinite(Date.parse(value)),
    'Expected a parseable ISO date-time',
  );
}

/**
 * Assert that a value is a valid UUID.
 *
 * @param {string} value
 * @returns {void}
 */
export function assertUUID(value) {
  assertNonEmptyString(value);

  assert.match(
    value,
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    'Expected a valid UUID',
  );
}

/**
 * Assert that an array contains unique values.
 *
 * @param {unknown[]} values
 * @returns {void}
 */
export function assertUnique(values) {
  assert.ok(Array.isArray(values), 'Expected an array');

  assert.equal(
    new Set(values).size,
    values.length,
    'Expected all array values to be unique',
  );
}

/**
 * Assert that a value is deeply frozen.
 *
 * @param {unknown} value
 * @returns {void}
 */
export function assertDeepFrozen(value) {
  const visited = new WeakSet();

  function inspect(current, path = 'root') {
    if (current === null || typeof current !== 'object') {
      return;
    }

    if (visited.has(current)) {
      return;
    }

    visited.add(current);

    assert.ok(
      Object.isFrozen(current),
      `Expected ${path} to be frozen`,
    );

    for (const [key, nestedValue] of Object.entries(current)) {
      inspect(nestedValue, `${path}.${key}`);
    }
  }

  inspect(value);
}

/**
 * Assert that a value is not an instance of an unexpected type.
 *
 * @param {unknown} value
 * @param {Function} type
 * @returns {void}
 */
export function assertNotInstanceOf(value, type) {
  assert.equal(typeof type, 'function');

  assert.ok(
    !(value instanceof type),
    `Expected value not to be an instance of ${type.name}`,
  );
}

/**
 * Assert that an object has no undefined-valued properties.
 *
 * @param {object} value
 * @returns {void}
 */
export function assertNoUndefinedProperties(value) {
  assertPlainObject(value);

  for (const [key, nestedValue] of Object.entries(value)) {
    assert.notEqual(
      nestedValue,
      undefined,
      `Unexpected undefined property: ${key}`,
    );
  }
}
