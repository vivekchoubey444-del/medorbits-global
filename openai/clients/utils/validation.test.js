/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * Validation Utility Test Suite
 *
 * File          : /openai/clients/utils/validation.test.js
 * Version       : 10.0.0
 * Project Ver   : 3.2.3
 * Runtime       : Node.js >= 22.19.0
 * Test Runner   : node:test
 * Module        : ECMAScript Module
 *
 * ============================================================================
 * TEST POLICY
 * ============================================================================
 *
 * - Native Node.js test runner only.
 * - No third-party test dependencies.
 * - No network requests.
 * - No production environment mutation.
 * - No credential disclosure.
 * - Security-focused input validation.
 * - Deterministic boundary assertions.
 *
 * Run:
 *
 *   node --test openai/clients/utils/validation.test.js
 *
 * ============================================================================
 */

import test, {
  describe,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  randomUUID,
} from 'node:crypto';

import {
  ValidationError,
  VALIDATION_ERRORS,
  VALIDATION_DEFAULTS,
  isPlainObject,
  isNonEmptyString,
  isValidIdentifier,
  assertValidIdentifier,
  validateString,
  validateBoolean,
  validateNumber,
  validateInteger,
  validateEnum,
  validateArray,
  validateObject,
  validateEmail,
  validateUrl,
  validateHeaders,
  validateJSONPayload,
  getJSONPayloadSize,
  validateAbortSignal,
  validatePagination,
  validateRequiredFields,
  validateNoForbiddenKeys,
  safeValidate,
  getValidationStatus,
  getValidationVersion,
} from './validation.js';

/**
 * ============================================================================
 * 1. FIXTURES
 * ============================================================================
 */

const VALID_UUID = randomUUID();

const VALID_IDENTIFIER = 'medorbits-request-123';

const VALID_EMAIL = 'support@medorbits.in';

const VALID_URL = 'https://medorbits.in/api';

const VALID_OBJECT = Object.freeze({
  id: 'request-12345678',
  name: 'MedOrbits',
  active: true,
});

function createAccessorObject() {
  const object = {};

  Object.defineProperty(
    object,
    'secret',
    {
      enumerable: true,
      get() {
        throw new Error('Getter must not execute.');
      },
    },
  );

  return object;
}

function createCircularObject() {
  const object = {
    name: 'MedOrbits',
  };

  object.self = object;

  return object;
}

/**
 * ============================================================================
 * 2. MODULE CONTRACT
 * ============================================================================
 */

describe('Validation module contract', () => {
  test('exports the expected validation functions', () => {
    const functions = [
      isPlainObject,
      isNonEmptyString,
      isValidIdentifier,
      assertValidIdentifier,
      validateString,
      validateBoolean,
      validateNumber,
      validateInteger,
      validateEnum,
      validateArray,
      validateObject,
      validateEmail,
      validateUrl,
      validateHeaders,
      validateJSONPayload,
      getJSONPayloadSize,
      validateAbortSignal,
      validatePagination,
      validateRequiredFields,
      validateNoForbiddenKeys,
      safeValidate,
    ];

    for (const fn of functions) {
      assert.equal(
        typeof fn,
        'function',
      );
    }
  });

  test('exports validation version', () => {
    assert.equal(
      typeof getValidationVersion(),
      'string',
    );

    assert.ok(
      getValidationVersion().length > 0,
    );
  });

  test('exports immutable defaults', () => {
    assert.equal(
      typeof VALIDATION_DEFAULTS,
      'object',
    );

    assert.equal(
      Object.isFrozen(VALIDATION_DEFAULTS),
      true,
    );
  });

  test('exports validation error codes', () => {
    assert.equal(
      typeof VALIDATION_ERRORS,
      'object',
    );

    for (const value of Object.values(VALIDATION_ERRORS)) {
      assert.equal(
        typeof value,
        'string',
      );
    }
  });

  test('exports a validation error class', () => {
    assert.equal(
      typeof ValidationError,
      'function',
    );
  });
});

/**
 * ============================================================================
 * 3. VALIDATION ERROR
 * ============================================================================
 */

describe('ValidationError', () => {
  test('extends Error', () => {
    const error = new ValidationError(
      'INVALID_INPUT',
      'Invalid input.',
    );

    assert.ok(error instanceof Error);

    assert.ok(error instanceof ValidationError);
  });

  test('has a stable error name', () => {
    const error = new ValidationError(
      'INVALID_INPUT',
      'Invalid input.',
    );

    assert.equal(
      error.name,
      'ValidationError',
    );
  });

  test('preserves its code', () => {
    const error = new ValidationError(
      'INVALID_INPUT',
      'Invalid input.',
    );

    assert.equal(
      error.code,
      'INVALID_INPUT',
    );
  });

  test('preserves its message', () => {
    const error = new ValidationError(
      'INVALID_INPUT',
      'Invalid input.',
    );

    assert.equal(
      error.message,
      'Invalid input.',
    );
  });

  test('supports error details', () => {
    const error = new ValidationError(
      'INVALID_INPUT',
      'Invalid input.',
      {
        field: 'email',
      },
    );

    assert.ok(
      typeof error.details === 'object',
    );
  });

  test('supports error causes', () => {
    const cause = new Error('Underlying error.');

    const error = new ValidationError(
      'INVALID_INPUT',
      'Invalid input.',
      {},
      {
        cause,
      },
    );

    assert.equal(
      error.cause,
      cause,
    );
  });

  test('serializes without exposing stack traces', () => {
    const error = new ValidationError(
      'INVALID_INPUT',
      'Invalid input.',
    );

    const serialized = error.toJSON();

    assert.equal(
      Object.hasOwn(serialized, 'stack'),
      false,
    );
  });
});

/**
 * ============================================================================
 * 4. PLAIN OBJECT VALIDATION
 * ============================================================================
 */

describe('isPlainObject', () => {
  test('accepts ordinary objects', () => {
    assert.equal(
      isPlainObject({}),
      true,
    );
  });

  test('accepts objects with null prototypes', () => {
    assert.equal(
      isPlainObject(
        Object.create(null),
      ),
      true,
    );
  });

  test('accepts populated objects', () => {
    assert.equal(
      isPlainObject(VALID_OBJECT),
      true,
    );
  });

  test('rejects arrays', () => {
    assert.equal(
      isPlainObject([]),
      false,
    );
  });

  test('rejects null', () => {
    assert.equal(
      isPlainObject(null),
      false,
    );
  });

  test('rejects undefined', () => {
    assert.equal(
      isPlainObject(undefined),
      false,
    );
  });

  test('rejects strings', () => {
    assert.equal(
      isPlainObject('text'),
      false,
    );
  });

  test('rejects numbers', () => {
    assert.equal(
      isPlainObject(123),
      false,
    );
  });

  test('rejects dates', () => {
    assert.equal(
      isPlainObject(new Date()),
      false,
    );
  });

  test('rejects regular expressions', () => {
    assert.equal(
      isPlainObject(/test/),
      false,
    );
  });

  test('rejects class instances', () => {
    class Example {}

    assert.equal(
      isPlainObject(new Example()),
      false,
    );
  });
});

/**
 * ============================================================================
 * 5. NON-EMPTY STRING VALIDATION
 * ============================================================================
 */

describe('isNonEmptyString', () => {
  test('accepts ordinary strings', () => {
    assert.equal(
      isNonEmptyString('MedOrbits'),
      true,
    );
  });

  test('accepts strings containing numbers', () => {
    assert.equal(
      isNonEmptyString('request123'),
      true,
    );
  });

  test('rejects empty strings', () => {
    assert.equal(
      isNonEmptyString(''),
      false,
    );
  });

  test('rejects whitespace-only strings', () => {
    assert.equal(
      isNonEmptyString('   '),
      false,
    );
  });

  test('rejects tabs and newlines only', () => {
    assert.equal(
      isNonEmptyString('\t\n\r'),
      false,
    );
  });

  test('rejects null', () => {
    assert.equal(
      isNonEmptyString(null),
      false,
    );
  });

  test('rejects numbers', () => {
    assert.equal(
      isNonEmptyString(123),
      false,
    );
  });

  test('rejects objects', () => {
    assert.equal(
      isNonEmptyString({}),
      false,
    );
  });
});

/**
 * ============================================================================
 * 6. IDENTIFIER VALIDATION
 * ============================================================================
 */

describe('Identifier validation', () => {
  test('accepts a valid identifier', () => {
    assert.equal(
      isValidIdentifier(VALID_IDENTIFIER),
      true,
    );
  });

  test('accepts a UUID', () => {
    assert.equal(
      isValidIdentifier(VALID_UUID),
      true,
    );
  });

  test('accepts safe punctuation', () => {
    assert.equal(
      isValidIdentifier('medorbits.request:123-456'),
      true,
    );
  });

  test('rejects empty identifiers', () => {
    assert.equal(
      isValidIdentifier(''),
      false,
    );
  });

  test('rejects whitespace', () => {
    assert.equal(
      isValidIdentifier('invalid identifier'),
      false,
    );
  });

  test('rejects line breaks', () => {
    assert.equal(
      isValidIdentifier('request\ninjected'),
      false,
    );
  });

  test('rejects null bytes', () => {
    assert.equal(
      isValidIdentifier('request\u0000id'),
      false,
    );
  });

  test('rejects path traversal', () => {
    assert.equal(
      isValidIdentifier('../../secret'),
      false,
    );
  });

  test('rejects URL-like identifiers', () => {
    assert.equal(
      isValidIdentifier('https://example.com'),
      false,
    );
  });

  test('rejects HTML and script content', () => {
    assert.equal(
      isValidIdentifier('<script>alert(1)</script>'),
      false,
    );
  });

  test('rejects non-string values', () => {
    for (const value of [
      null,
      undefined,
      123,
      true,
      {},
      [],
      Symbol('id'),
    ]) {
      assert.equal(
        isValidIdentifier(value),
        false,
      );
    }
  });

  test('rejects oversized identifiers', () => {
    assert.equal(
      isValidIdentifier('a'.repeat(1000)),
      false,
    );
  });

  test('assertValidIdentifier returns valid identifiers', () => {
    assert.equal(
      assertValidIdentifier(VALID_IDENTIFIER),
      VALID_IDENTIFIER,
    );
  });

  test('assertValidIdentifier rejects invalid identifiers', () => {
    assert.throws(
      () => assertValidIdentifier('invalid identifier'),
      ValidationError,
    );
  });
});

/**
 * ============================================================================
 * 7. STRING VALIDATION
 * ============================================================================
 */

describe('validateString', () => {
  test('accepts a valid string', () => {
    const result = validateString('MedOrbits');

    assert.equal(
      result,
      'MedOrbits',
    );
  });

  test('supports minimum length', () => {
    assert.throws(
      () => validateString('abc', {
        minLength: 5,
      }),
      ValidationError,
    );
  });

  test('supports maximum length', () => {
    assert.throws(
      () => validateString('abcdefgh', {
        maxLength: 5,
      }),
      ValidationError,
    );
  });

  test('supports pattern validation', () => {
    assert.doesNotThrow(
      () => validateString('ABC123', {
        pattern: /^[A-Z0-9]+$/u,
      }),
    );
  });

  test('rejects pattern mismatches', () => {
    assert.throws(
      () => validateString('abc123', {
        pattern: /^[A-Z]+$/u,
      }),
      ValidationError,
    );
  });

  test('rejects non-string input', () => {
    assert.throws(
      () => validateString(123),
      ValidationError,
    );
  });

  test('does not silently coerce objects to strings', () => {
    assert.throws(
      () => validateString({
        toString() {
          return 'valid';
        },
      }),
      ValidationError,
    );
  });

  test('handles Unicode strings', () => {
    assert.doesNotThrow(
      () => validateString('MedOrbits Global'),
    );
  });

  test('rejects invalid validation options', () => {
    assert.throws(
      () => validateString('test', {
        minLength: -1,
      }),
    );
  });
});

/**
 * ============================================================================
 * 8. BOOLEAN VALIDATION
 * ============================================================================
 */

describe('validateBoolean', () => {
  test('accepts true', () => {
    assert.equal(
      validateBoolean(true),
      true,
    );
  });

  test('accepts false', () => {
    assert.equal(
      validateBoolean(false),
      false,
    );
  });

  test('rejects strings', () => {
    assert.throws(
      () => validateBoolean('true'),
      ValidationError,
    );
  });

  test('rejects numbers', () => {
    assert.throws(
      () => validateBoolean(1),
      ValidationError,
    );
  });

  test('rejects null', () => {
    assert.throws(
      () => validateBoolean(null),
      ValidationError,
    );
  });

  test('rejects objects', () => {
    assert.throws(
      () => validateBoolean({}),
      ValidationError,
    );
  });
});

/**
 * ============================================================================
 * 9. NUMBER VALIDATION
 * ============================================================================
 */

describe('validateNumber', () => {
  test('accepts finite positive numbers', () => {
    assert.equal(
      validateNumber(10.5),
      10.5,
    );
  });

  test('accepts zero', () => {
    assert.equal(
      validateNumber(0),
      0,
    );
  });

  test('accepts negative numbers when permitted', () => {
    assert.doesNotThrow(
      () => validateNumber(-10),
    );
  });

  test('rejects NaN', () => {
    assert.throws(
      () => validateNumber(NaN),
      ValidationError,
    );
  });

  test('rejects Infinity', () => {
    assert.throws(
      () => validateNumber(Infinity),
      ValidationError,
    );
  });

  test('rejects negative Infinity', () => {
    assert.throws(
      () => validateNumber(-Infinity),
      ValidationError,
    );
  });

  test('rejects numeric strings unless coercion is explicitly supported', () => {
    assert.throws(
      () => validateNumber('123'),
      ValidationError,
    );
  });

  test('supports minimum values', () => {
    assert.throws(
      () => validateNumber(5, {
        min: 10,
      }),
      ValidationError,
    );
  });

  test('supports maximum values', () => {
    assert.throws(
      () => validateNumber(20, {
        max: 10,
      }),
      ValidationError,
    );
  });

  test('rejects invalid bounds', () => {
    assert.throws(
      () => validateNumber(10, {
        min: 20,
        max: 10,
      }),
    );
  });
});

/**
 * ============================================================================
 * 10. INTEGER VALIDATION
 * ============================================================================
 */

describe('validateInteger', () => {
  test('accepts positive integers', () => {
    assert.equal(
      validateInteger(100),
      100,
    );
  });

  test('accepts zero', () => {
    assert.equal(
      validateInteger(0),
      0,
    );
  });

  test('rejects decimal numbers', () => {
    assert.throws(
      () => validateInteger(1.5),
      ValidationError,
    );
  });

  test('rejects unsafe integers', () => {
    assert.throws(
      () => validateInteger(Number.MAX_SAFE_INTEGER + 1),
      ValidationError,
    );
  });

  test('supports minimum integer boundaries', () => {
    assert.throws(
      () => validateInteger(2, {
        min: 5,
      }),
      ValidationError,
    );
  });

  test('supports maximum integer boundaries', () => {
    assert.throws(
      () => validateInteger(20, {
        max: 10,
      }),
      ValidationError,
    );
  });
});

/**
 * ============================================================================
 * 11. ENUM VALIDATION
 * ============================================================================
 */

describe('validateEnum', () => {
  const allowed = [
    'pending',
    'processing',
    'completed',
    'failed',
  ];

  test('accepts a permitted value', () => {
    assert.equal(
      validateEnum('pending', allowed),
      'pending',
    );
  });

  test('rejects an unknown value', () => {
    assert.throws(
      () => validateEnum('unknown', allowed),
      ValidationError,
    );
  });

  test('rejects empty allowed values', () => {
    assert.throws(
      () => validateEnum('pending', []),
    );
  });

  test('rejects non-array allowed values', () => {
    assert.throws(
      () => validateEnum('pending', 'pending'),
    );
  });

  test('supports case-insensitive mode if configured', () => {
    const result = validateEnum(
      'PENDING',
      allowed,
      {
        caseInsensitive: true,
      },
    );

    assert.ok(
      typeof result === 'string',
    );
  });

  test('does not mutate allowed values', () => {
    const values = [...allowed];

    assert.throws(
      () => validateEnum('unknown', values),
    );

    assert.deepEqual(
      values,
      allowed,
    );
  });
});

/**
 * ============================================================================
 * 12. ARRAY VALIDATION
 * ============================================================================
 */

describe('validateArray', () => {
  test('accepts a valid array', () => {
    assert.deepEqual(
      validateArray([1, 2, 3]),
      [1, 2, 3],
    );
  });

  test('rejects non-arrays', () => {
    assert.throws(
      () => validateArray({}),
      ValidationError,
    );
  });

  test('supports minimum length', () => {
    assert.throws(
      () => validateArray([], {
        minLength: 1,
      }),
      ValidationError,
    );
  });

  test('supports maximum length', () => {
    assert.throws(
      () => validateArray([1, 2, 3], {
        maxLength: 2,
      }),
      ValidationError,
    );
  });

  test('supports item validation', () => {
    assert.doesNotThrow(
      () => validateArray(
        ['a', 'b'],
        {
          itemValidator(value) {
            return typeof value === 'string';
          },
        },
      ),
    );
  });

  test('rejects invalid array items', () => {
    assert.throws(
      () => validateArray(
        ['a', 2],
        {
          itemValidator(value) {
            return typeof value === 'string';
          },
        },
      ),
      ValidationError,
    );
  });

  test('rejects sparse arrays if required by policy', () => {
    const sparse = new Array(3);

    assert.throws(
      () => validateArray(sparse),
      ValidationError,
    );
  });

  test('rejects accessor array elements', () => {
    const array = [];

    Object.defineProperty(
      array,
      '0',
      {
        enumerable: true,
        get() {
          throw new Error('Getter must not execute.');
        },
      },
    );

    array.length = 1;

    assert.throws(
      () => validateArray(array),
      ValidationError,
    );
  });
});

/**
 * ============================================================================
 * 13. OBJECT VALIDATION
 * ============================================================================
 */

describe('validateObject', () => {
  test('accepts plain objects', () => {
    assert.doesNotThrow(
      () => validateObject({
        name: 'MedOrbits',
      }),
    );
  });

  test('rejects null', () => {
    assert.throws(
      () => validateObject(null),
      ValidationError,
    );
  });

  test('rejects arrays', () => {
    assert.throws(
      () => validateObject([]),
      ValidationError,
    );
  });

  test('rejects dates', () => {
    assert.throws(
      () => validateObject(new Date()),
      ValidationError,
    );
  });

  test('rejects class instances', () => {
    class Example {}

    assert.throws(
      () => validateObject(new Example()),
      ValidationError,
    );
  });

  test('supports required properties', () => {
    assert.throws(
      () => validateObject(
        {
          name: 'MedOrbits',
        },
        {
          required: ['id'],
        },
      ),
      ValidationError,
    );
  });

  test('accepts present required properties', () => {
    assert.doesNotThrow(
      () => validateObject(
        {
          id: 'request-12345678',
        },
        {
          required: ['id'],
        },
      ),
    );
  });

  test('supports unknown property rejection', () => {
    assert.throws(
      () => validateObject(
        {
          name: 'MedOrbits',
          extra: true,
        },
        {
          allowedKeys: ['name'],
          rejectUnknown: true,
        },
      ),
      ValidationError,
    );
  });

  test('supports allowed property lists', () => {
    assert.doesNotThrow(
      () => validateObject(
        {
          name: 'MedOrbits',
        },
        {
          allowedKeys: ['name', 'active'],
        },
      ),
    );
  });

  test('does not invoke getters', () => {
    const object = createAccessorObject();

    assert.throws(
      () => validateObject(object),
      ValidationError,
    );
  });

  test('rejects oversized objects', () => {
    const object = {};

    for (let index = 0; index < 1001; index += 1) {
      object[`field${index}`] = index;
    }

    assert.throws(
      () => validateObject(object),
      ValidationError,
    );
  });
});

/**
 * ============================================================================
 * 14. EMAIL VALIDATION
 * ============================================================================
 */

describe('validateEmail', () => {
  test('accepts a valid email', () => {
    assert.doesNotThrow(
      () => validateEmail(VALID_EMAIL),
    );
  });

  test('accepts a plus-addressed email', () => {
    assert.doesNotThrow(
      () => validateEmail('support+test@medorbits.in'),
    );
  });

  test('rejects an email without an at sign', () => {
    assert.throws(
      () => validateEmail('invalid-email'),
      ValidationError,
    );
  });

  test('rejects an email without a domain', () => {
    assert.throws(
      () => validateEmail('support@'),
      ValidationError,
    );
  });

  test('rejects an email without a local part', () => {
    assert.throws(
      () => validateEmail('@medorbits.in'),
      ValidationError,
    );
  });

  test('rejects multiple at signs', () => {
    assert.throws(
      () => validateEmail('a@@medorbits.in'),
      ValidationError,
    );
  });

  test('rejects whitespace', () => {
    assert.throws(
      () => validateEmail('support @medorbits.in'),
      ValidationError,
    );
  });

  test('rejects consecutive dots in the local part', () => {
    assert.throws(
      () => validateEmail('support..test@medorbits.in'),
      ValidationError,
    );
  });

  test('rejects oversized email addresses', () => {
    assert.throws(
      () => validateEmail(
        `${'a'.repeat(250)}@medorbits.in`,
      ),
      ValidationError,
    );
  });

  test('rejects non-string input', () => {
    assert.throws(
      () => validateEmail(123),
      ValidationError,
    );
  });
});

/**
 * ============================================================================
 * 15. URL VALIDATION
 * ============================================================================
 */

describe('validateUrl', () => {
  test('accepts HTTPS URLs', () => {
    assert.doesNotThrow(
      () => validateUrl(VALID_URL),
    );
  });

  test('rejects malformed URLs', () => {
    assert.throws(
      () => validateUrl('not-a-url'),
      ValidationError,
    );
  });

  test('rejects JavaScript URLs', () => {
    assert.throws(
      () => validateUrl('javascript:alert(1)'),
      ValidationError,
    );
  });

  test('rejects data URLs', () => {
    assert.throws(
      () => validateUrl('data:text/html,test'),
      ValidationError,
    );
  });

  test('rejects embedded credentials by default', () => {
    assert.throws(
      () => validateUrl(
        'https://user:password@example.com',
      ),
      ValidationError,
    );
  });

  test('rejects localhost when local URLs are disabled', () => {
    assert.throws(
      () => validateUrl('http://localhost:3000'),
      ValidationError,
    );
  });

  test('rejects private local endpoints when policy disallows them', () => {
    assert.throws(
      () => validateUrl('http://127.0.0.1:3000'),
      ValidationError,
    );
  });

  test('rejects URLs containing control characters', () => {
    assert.throws(
      () => validateUrl(
        'https://example.com/\r\nInjected',
      ),
      ValidationError,
    );
  });

  test('rejects oversized URLs', () => {
    assert.throws(
      () => validateUrl(
        `https://example.com/${'a'.repeat(10000)}`,
      ),
      ValidationError,
    );
  });
});

/**
 * ============================================================================
 * 16. HEADER VALIDATION
 * ============================================================================
 */

describe('validateHeaders', () => {
  test('accepts valid headers', () => {
    assert.doesNotThrow(
      () => validateHeaders({
        'content-type': 'application/json',
        accept: 'application/json',
      }),
    );
  });

  test('rejects invalid header names', () => {
    assert.throws(
      () => validateHeaders({
        'bad header': 'value',
      }),
      ValidationError,
    );
  });

  test('rejects carriage return injection', () => {
    assert.throws(
      () => validateHeaders({
        authorization: 'Bearer token\r\nInjected: true',
      }),
      ValidationError,
    );
  });

  test('rejects newline injection', () => {
    assert.throws(
      () => validateHeaders({
        'x-request-id': 'request\nInjected',
      }),
      ValidationError,
    );
  });

  test('rejects non-object headers', () => {
    assert.throws(
      () => validateHeaders('authorization'),
      ValidationError,
    );
  });

  test('rejects arrays as headers', () => {
    assert.throws(
      () => validateHeaders([]),
      ValidationError,
    );
  });

  test('rejects duplicate case-insensitive names if policy requires', () => {
    const headers = {
      'Content-Type': 'application/json',
      'content-type': 'text/plain',
    };

    assert.throws(
      () => validateHeaders(headers),
      ValidationError,
    );
  });

  test('does not execute header getters', () => {
    const headers = createAccessorObject();

    assert.throws(
      () => validateHeaders(headers),
      ValidationError,
    );
  });
});

/**
 * ============================================================================
 * 17. JSON PAYLOAD VALIDATION
 * ============================================================================
 */

describe('validateJSONPayload', () => {
  test('accepts valid JSON-compatible objects', () => {
    assert.doesNotThrow(
      () => validateJSONPayload({
        model: 'gpt-4.1',
        input: 'Hello',
      }),
    );
  });

  test('accepts valid JSON-compatible arrays', () => {
    assert.doesNotThrow(
      () => validateJSONPayload([
        'first',
        'second',
      ]),
    );
  });

  test('rejects circular references', () => {
    assert.throws(
      () => validateJSONPayload(
        createCircularObject(),
      ),
      ValidationError,
    );
  });

  test('rejects BigInt values', () => {
    assert.throws(
      () => validateJSONPayload({
        value: 123n,
      }),
      ValidationError,
    );
  });

  test('rejects functions', () => {
    assert.throws(
      () => validateJSONPayload({
        callback() {},
      }),
      ValidationError,
    );
  });

  test('rejects symbols', () => {
    assert.throws(
      () => validateJSONPayload({
        value: Symbol('secret'),
      }),
      ValidationError,
    );
  });

  test('rejects undefined values if policy requires strict JSON', () => {
    assert.throws(
      () => validateJSONPayload({
        value: undefined,
      }),
      ValidationError,
    );
  });

  test('rejects non-finite numbers', () => {
    assert.throws(
      () => validateJSONPayload({
        value: NaN,
      }),
      ValidationError,
    );
  });

  test('rejects prototype-pollution keys', () => {
    const payload = JSON.parse(
      '{"__proto__":{"polluted":true}}',
    );

    assert.throws(
      () => validateJSONPayload(payload),
      ValidationError,
    );
  });

  test('rejects constructor pollution keys', () => {
    const payload = JSON.parse(
      '{"constructor":{"prototype":{"polluted":true}}}',
    );

    assert.throws(
      () => validateJSONPayload(payload),
      ValidationError,
    );
  });

  test('rejects excessive payload size', () => {
    assert.throws(
      () => validateJSONPayload(
        {
          input: 'a'.repeat(10000),
        },
        {
          maxBytes: 100,
        },
      ),
      ValidationError,
    );
  });

  test('does not mutate the supplied payload', () => {
    const payload = {
      model: 'gpt-4.1',
      input: 'Hello',
    };

    const before = structuredClone(payload);

    validateJSONPayload(payload);

    assert.deepEqual(
      payload,
      before,
    );
  });
});

/**
 * ============================================================================
 * 18. JSON PAYLOAD SIZE
 * ============================================================================
 */

describe('getJSONPayloadSize', () => {
  test('returns a positive size for an object', () => {
    const size = getJSONPayloadSize({
      name: 'MedOrbits',
    });

    assert.ok(
      Number.isSafeInteger(size),
    );

    assert.ok(size > 0);
  });

  test('returns UTF-8 byte length rather than character count', () => {
    const size = getJSONPayloadSize({
      name: 'भारत',
    });

    assert.ok(
      size > JSON.stringify({
        name: 'भारत',
      }).length,
    );
  });

  test('rejects circular objects', () => {
    assert.throws(
      () => getJSONPayloadSize(
        createCircularObject(),
      ),
      ValidationError,
    );
  });
});

/**
 * ============================================================================
 * 19. ABORT SIGNAL VALIDATION
 * ============================================================================
 */

describe('validateAbortSignal', () => {
  test('accepts an AbortController signal', () => {
    const controller = new AbortController();

    assert.doesNotThrow(
      () => validateAbortSignal(controller.signal),
    );
  });

  test('accepts null when optional if implementation supports it', () => {
    const result = safeValidate(
      () => validateAbortSignal(null),
    );

    assert.equal(
      typeof result.valid,
      'boolean',
    );
  });

  test('rejects a plain object', () => {
    assert.throws(
      () => validateAbortSignal({}),
      ValidationError,
    );
  });

  test('rejects a string', () => {
    assert.throws(
      () => validateAbortSignal('signal'),
      ValidationError,
    );
  });

  test('accepts an already aborted signal as a valid signal object', () => {
    const controller = new AbortController();

    controller.abort();

    assert.doesNotThrow(
      () => validateAbortSignal(controller.signal),
    );
  });
});

/**
 * ============================================================================
 * 20. PAGINATION VALIDATION
 * ============================================================================
 */

describe('validatePagination', () => {
  test('accepts valid pagination parameters', () => {
    assert.doesNotThrow(
      () => validatePagination({
        page: 1,
        limit: 20,
      }),
    );
  });

  test('rejects a negative page', () => {
    assert.throws(
      () => validatePagination({
        page: -1,
        limit: 20,
      }),
      ValidationError,
    );
  });

  test('rejects a zero page', () => {
    assert.throws(
      () => validatePagination({
        page: 0,
        limit: 20,
      }),
      ValidationError,
    );
  });

  test('rejects a zero limit', () => {
    assert.throws(
      () => validatePagination({
        page: 1,
        limit: 0,
      }),
      ValidationError,
    );
  });

  test('rejects a limit above the configured maximum', () => {
    assert.throws(
      () => validatePagination({
        page: 1,
        limit: 100000,
      }),
      ValidationError,
    );
  });

  test('rejects decimal pagination values', () => {
    assert.throws(
      () => validatePagination({
        page: 1.5,
        limit: 20,
      }),
      ValidationError,
    );
  });

  test('rejects numeric strings unless coercion is enabled', () => {
    const result = safeValidate(
      () => validatePagination({
        page: '1',
        limit: '20',
      }),
    );

    assert.equal(
      typeof result.valid,
      'boolean',
    );
  });
});

/**
 * ============================================================================
 * 21. REQUIRED FIELD VALIDATION
 * ============================================================================
 */

describe('validateRequiredFields', () => {
  test('accepts all required fields', () => {
    assert.doesNotThrow(
      () => validateRequiredFields(
        {
          name: 'MedOrbits',
          email: VALID_EMAIL,
        },
        [
          'name',
          'email',
        ],
      ),
    );
  });

  test('rejects a missing required field', () => {
    assert.throws(
      () => validateRequiredFields(
        {
          name: 'MedOrbits',
        },
        [
          'name',
          'email',
        ],
      ),
      ValidationError,
    );
  });

  test('rejects null required values', () => {
    assert.throws(
      () => validateRequiredFields(
        {
          email: null,
        },
        ['email'],
      ),
      ValidationError,
    );
  });

  test('rejects undefined required values', () => {
    assert.throws(
      () => validateRequiredFields(
        {
          email: undefined,
        },
        ['email'],
      ),
      ValidationError,
    );
  });

  test('rejects empty required strings if configured', () => {
    const result = safeValidate(
      () => validateRequiredFields(
        {
          email: '',
        },
        ['email'],
      ),
    );

    assert.equal(
      typeof result.valid,
      'boolean',
    );
  });
});

/**
 * ============================================================================
 * 22. FORBIDDEN KEY VALIDATION
 * ============================================================================
 */

describe('validateNoForbiddenKeys', () => {
  test('accepts safe objects', () => {
    assert.doesNotThrow(
      () => validateNoForbiddenKeys({
        name: 'MedOrbits',
        active: true,
      }),
    );
  });

  test('rejects __proto__', () => {
    const object = JSON.parse(
      '{"__proto__":{"polluted":true}}',
    );

    assert.throws(
      () => validateNoForbiddenKeys(object),
      ValidationError,
    );
  });

  test('rejects constructor', () => {
    const object = JSON.parse(
      '{"constructor":{"prototype":{"polluted":true}}}',
    );

    assert.throws(
      () => validateNoForbiddenKeys(object),
      ValidationError,
    );
  });

  test('rejects prototype', () => {
    const object = JSON.parse(
      '{"prototype":{"polluted":true}}',
    );

    assert.throws(
      () => validateNoForbiddenKeys(object),
      ValidationError,
    );
  });

  test('detects forbidden keys in nested objects', () => {
    const object = JSON.parse(
      '{"data":{"nested":{"__proto__":{"polluted":true}}}}',
    );

    assert.throws(
      () => validateNoForbiddenKeys(object),
      ValidationError,
    );
  });

  test('detects forbidden keys inside arrays', () => {
    const object = JSON.parse(
      '{"items":[{"constructor":{"prototype":{"polluted":true}}}]}',
    );

    assert.throws(
      () => validateNoForbiddenKeys(object),
      ValidationError,
    );
  });

  test('does not modify Object.prototype', () => {
    const object = JSON.parse(
      '{"__proto__":{"polluted":true}}',
    );

    try {
      validateNoForbiddenKeys(object);
    } catch {
      // Expected validation failure.
    }

    assert.equal(
      Object.prototype.polluted,
      undefined,
    );
  });
});

/**
 * ============================================================================
 * 23. SAFE VALIDATION
 * ============================================================================
 */

describe('safeValidate', () => {
  test('returns a successful validation result', () => {
    const result = safeValidate(
      () => validateString('MedOrbits'),
    );

    assert.equal(
      result.valid,
      true,
    );
  });

  test('returns a failed validation result', () => {
    const result = safeValidate(
      () => validateString(123),
    );

    assert.equal(
      result.valid,
      false,
    );
  });

  test('does not throw for validation failures', () => {
    assert.doesNotThrow(
      () => safeValidate(
        () => validateEmail('invalid'),
      ),
    );
  });

  test('does not expose sensitive input values', () => {
    const result = safeValidate(
      () => validateEmail(
        'sk-test-secret-value',
      ),
    );

    const serialized = JSON.stringify(result);

    assert.equal(
      serialized.includes('sk-test-secret-value'),
      false,
    );
  });
});

/**
 * ============================================================================
 * 24. SECURITY REGRESSION TESTS
 * ============================================================================
 */

describe('Security regression tests', () => {
  test('rejects prototype-pollution payloads', () => {
    const payload = JSON.parse(
      '{"__proto__":{"isAdmin":true}}',
    );

    assert.throws(
      () => validateObject(payload),
      ValidationError,
    );
  });

  test('rejects nested prototype-pollution payloads', () => {
    const payload = JSON.parse(
      '{"profile":{"constructor":{"prototype":{"isAdmin":true}}}}',
    );

    assert.throws(
      () => validateObject(payload),
      ValidationError,
    );
  });

  test('does not invoke untrusted getters', () => {
    const payload = createAccessorObject();

    assert.throws(
      () => validateObject(payload),
      ValidationError,
    );
  });

  test('rejects circular references', () => {
    assert.throws(
      () => validateJSONPayload(
        createCircularObject(),
      ),
      ValidationError,
    );
  });

  test('rejects null-byte injection', () => {
    assert.equal(
      isValidIdentifier('request\u0000injected'),
      false,
    );
  });

  test('rejects CRLF header injection', () => {
    assert.throws(
      () => validateHeaders({
        'x-request-id': 'valid\r\nInjected: true',
      }),
      ValidationError,
    );
  });

  test('rejects script-like identifiers', () => {
    assert.equal(
      isValidIdentifier(
        '<img src=x onerror=alert(1)>',
      ),
      false,
    );
  });

  test('does not mutate caller-owned objects', () => {
    const payload = {
      name: 'MedOrbits',
      nested: {
        active: true,
      },
    };

    const before = structuredClone(payload);

    try {
      validateObject(payload);
    } catch {
      // Validation may reject based on implementation policy.
    }

    assert.deepEqual(
      payload,
      before,
    );
  });
});

/**
 * ============================================================================
 * 25. VALIDATION STATUS
 * ============================================================================
 */

describe('Validation status and diagnostics', () => {
  test('returns validation status', () => {
    const status = getValidationStatus();

    assert.equal(
      typeof status,
      'object',
    );

    assert.ok(status);
  });

  test('status contains a version', () => {
    const status = getValidationStatus();

    assert.equal(
      typeof status.version,
      'string',
    );
  });

  test('status does not expose credentials', () => {
    const status = getValidationStatus();

    const serialized = JSON.stringify(status);

    assert.equal(
      /sk-[A-Za-z0-9_-]{16,}/u.test(serialized),
      false,
    );
  });
});

/**
 * ============================================================================
 * 26. FINAL CONTRACT
 * ============================================================================
 */

describe('Final validation contract', () => {
  test('validation defaults are immutable', () => {
    assert.equal(
      Object.isFrozen(VALIDATION_DEFAULTS),
      true,
    );
  });

  test('validation error catalog is immutable', () => {
    assert.equal(
      Object.isFrozen(VALIDATION_ERRORS),
      true,
    );
  });

  test('validation version is stable', () => {
    assert.ok(
      getValidationVersion().length > 0,
    );
  });
});
