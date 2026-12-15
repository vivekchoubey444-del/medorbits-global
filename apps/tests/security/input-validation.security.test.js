
/**
 * MedOrbits Global
 * File: /apps/tests/security/input-validation.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-VALIDATION-001
 *
 * Purpose:
 *   Validate API input boundaries and prevent malformed,
 *   malicious, unexpected or incorrectly typed user input.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Integration:
 *   /apps/api/_lib/validation.js
 *   /apps/api/_lib/security.js
 *
 * Expected exports:
 *   isPlainObject
 *   containsUnsafeKeys
 *   validateString
 *   validateEmail
 *   validateIndianPhone
 *   validateNumber
 *   validateBoolean
 *   validateEnum
 *   validateUUID
 *   validateDate
 *   validatePagination
 *   validateObject
 *   validateBody
 *   validateQuery
 *   validateParams
 *   validateRequest
 *
 * IMPORTANT:
 *   This suite verifies validation contracts. It does not replace
 *   authorization, database constraints, output encoding or
 *   endpoint-specific business-rule validation.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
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
} from '../../api/_lib/validation.js';

import {
  createMockRequest,
  createMockResponse,
  createMockNext,
} from '../unit/helpers/mocks.js';

const ORIGINAL_ENV = process.env.NODE_ENV;

const VALID_UUID =
  '550e8400-e29b-41d4-a716-446655440000';

const INVALID_UUIDS = Object.freeze([
  '',
  '123',
  'not-a-uuid',
  '550e8400-e29b-11d4-a716-446655440000',
  '550e8400-e29b-41d4-a716-44665544000g',
  '550e8400-e29b-41d4-a716-446655440000-extra',
]);

const INVALID_EMAILS = Object.freeze([
  '',
  'plain-text',
  '@example.com',
  'user@',
  'user@@example.com',
  'user example@example.com',
  'user@example',
  'user..name@example.com',
]);

const UNSAFE_KEYS = Object.freeze([
  '__proto__',
  'prototype',
  'constructor',
]);

const INVALID_BOOLEAN_VALUES = Object.freeze([
  'true',
  'false',
  '1',
  '0',
  1,
  0,
  'yes',
  'no',
  null,
  undefined,
  {},
  [],
]);

function assertRejected(callback, message) {
  assert.throws(
    callback,
    undefined,
    message,
  );
}

function assertRejectedAsync(callback, message) {
  return assert.rejects(
    callback,
    undefined,
    message,
  );
}

function createRequest(overrides = {}) {
  return createMockRequest({
    method: 'POST',
    url: '/api/validation-test',
    headers: {
      'content-type': 'application/json',
    },
    body: {},
    query: {},
    params: {},
    ...overrides,
  });
}

beforeEach(() => {
  process.env.NODE_ENV = 'test';
});

afterEach(() => {
  if (ORIGINAL_ENV === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = ORIGINAL_ENV;
  }
});

/* -------------------------------------------------------------------------- */
/* Plain object validation                                                     */
/* -------------------------------------------------------------------------- */

test('accepts ordinary plain objects', () => {
  assert.equal(
    isPlainObject({
      name: 'Student',
    }),
    true,
  );
});

test('accepts empty plain objects', () => {
  assert.equal(
    isPlainObject({}),
    true,
  );
});

test('rejects null as a plain object', () => {
  assert.equal(
    isPlainObject(null),
    false,
  );
});

test('rejects arrays as plain objects', () => {
  assert.equal(
    isPlainObject([]),
    false,
  );
});

test('rejects strings as plain objects', () => {
  assert.equal(
    isPlainObject('student'),
    false,
  );
});

test('rejects numbers as plain objects', () => {
  assert.equal(
    isPlainObject(123),
    false,
  );
});

test('rejects functions as plain objects', () => {
  assert.equal(
    isPlainObject(() => {}),
    false,
  );
});

test('rejects Date instances as plain objects', () => {
  assert.equal(
    isPlainObject(new Date()),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Unsafe property detection                                                   */
/* -------------------------------------------------------------------------- */

test('detects __proto__ properties', () => {
  const payload = JSON.parse(
    '{"__proto__":{"isAdmin":true}}',
  );

  assert.equal(
    containsUnsafeKeys(payload),
    true,
  );
});

test('detects constructor properties', () => {
  const payload = JSON.parse(
    '{"constructor":{"prototype":{"isAdmin":true}}}',
  );

  assert.equal(
    containsUnsafeKeys(payload),
    true,
  );
});

test('detects prototype properties', () => {
  const payload = JSON.parse(
    '{"prototype":{"isAdmin":true}}',
  );

  assert.equal(
    containsUnsafeKeys(payload),
    true,
  );
});

test('detects unsafe keys in nested objects', () => {
  const payload = JSON.parse(
    '{"profile":{"settings":{"__proto__":{"admin":true}}}}',
  );

  assert.equal(
    containsUnsafeKeys(payload),
    true,
  );
});

test('detects unsafe keys inside arrays', () => {
  const payload = JSON.parse(
    '[{"constructor":{"prototype":{"admin":true}}}]',
  );

  assert.equal(
    containsUnsafeKeys(payload),
    true,
  );
});

test('accepts safe object keys', () => {
  const payload = {
    name: 'Student',
    email: 'student@example.test',
    course: 'MBBS',
  };

  assert.equal(
    containsUnsafeKeys(payload),
    false,
  );
});

test('unsafe property detection does not mutate Object.prototype', () => {
  const payload = JSON.parse(
    '{"__proto__":{"medorbitsPolluted":true}}',
  );

  containsUnsafeKeys(payload);

  assert.equal(
    Object.prototype.medorbitsPolluted,
    undefined,
  );
});

/* -------------------------------------------------------------------------- */
/* String validation                                                           */
/* -------------------------------------------------------------------------- */

test('accepts valid required strings', () => {
  const result = validateString('MedOrbits', {
    required: true,
  });

  assert.equal(result, 'MedOrbits');
});

test('rejects missing required strings', () => {
  assertRejected(() => {
    validateString(undefined, {
      required: true,
    });
  });
});

test('rejects null required strings', () => {
  assertRejected(() => {
    validateString(null, {
      required: true,
    });
  });
});

test('rejects numeric values where strings are required', () => {
  assertRejected(() => {
    validateString(123, {
      required: true,
    });
  });
});

test('rejects arrays where strings are required', () => {
  assertRejected(() => {
    validateString(['student'], {
      required: true,
    });
  });
});

test('rejects objects where strings are required', () => {
  assertRejected(() => {
    validateString({
      name: 'Student',
    }, {
      required: true,
    });
  });
});

test('enforces minimum string length', () => {
  assertRejected(() => {
    validateString('A', {
      minLength: 3,
    });
  });
});

test('accepts strings at minimum length boundary', () => {
  assert.equal(
    validateString('ABC', {
      minLength: 3,
    }),
    'ABC',
  );
});

test('enforces maximum string length', () => {
  assertRejected(() => {
    validateString('A'.repeat(11), {
      maxLength: 10,
    });
  });
});

test('accepts strings at maximum length boundary', () => {
  assert.equal(
    validateString('A'.repeat(10), {
      maxLength: 10,
    }).length,
    10,
  );
});

test('enforces regular expression constraints', () => {
  assertRejected(() => {
    validateString('student@123', {
      pattern: /^[a-z]+$/,
    });
  });
});

test('accepts values matching a regular expression', () => {
  assert.equal(
    validateString('student', {
      pattern: /^[a-z]+$/,
    }),
    'student',
  );
});

test('rejects whitespace-only required strings', () => {
  assertRejected(() => {
    validateString('     ', {
      required: true,
    });
  });
});

test('handles optional null string values without throwing', () => {
  assert.doesNotThrow(() => {
    validateString(null, {
      required: false,
    });
  });
});

test('handles optional undefined string values without throwing', () => {
  assert.doesNotThrow(() => {
    validateString(undefined, {
      required: false,
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Email validation                                                            */
/* -------------------------------------------------------------------------- */

test('accepts valid email addresses', () => {
  for (const email of [
    'student@example.com',
    'admin@medorbits.in',
    'user.name@example.co.in',
    'first-last@example.org',
  ]) {
    assert.doesNotThrow(() => {
      validateEmail(email);
    });
  }
});

test('rejects malformed email addresses', () => {
  for (const email of INVALID_EMAILS) {
    assertRejected(() => {
      validateEmail(email);
    });
  }
});

test('rejects email objects', () => {
  assertRejected(() => {
    validateEmail({
      email: 'student@example.com',
    });
  });
});

test('rejects email arrays', () => {
  assertRejected(() => {
    validateEmail([
      'student@example.com',
    ]);
  });
});

test('handles optional null email values safely', () => {
  assert.doesNotThrow(() => {
    validateEmail(null, {
      required: false,
    });
  });
});

test('handles optional undefined email values safely', () => {
  assert.doesNotThrow(() => {
    validateEmail(undefined, {
      required: false,
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Indian phone validation                                                     */
/* -------------------------------------------------------------------------- */

test('accepts valid Indian mobile numbers', () => {
  for (const phone of [
    '9876543210',
    '+919876543210',
    '919876543210',
  ]) {
    assert.doesNotThrow(() => {
      validateIndianPhone(phone);
    });
  }
});

test('rejects invalid Indian mobile numbers', () => {
  for (const phone of [
    '1234567890',
    '987654321',
    '98765432100',
    'abcdefghij',
    '98765abcde',
  ]) {
    assertRejected(() => {
      validateIndianPhone(phone);
    });
  }
});

test('rejects phone number objects', () => {
  assertRejected(() => {
    validateIndianPhone({
      number: '9876543210',
    });
  });
});

test('handles optional null phone values safely', () => {
  assert.doesNotThrow(() => {
    validateIndianPhone(null, {
      required: false,
    });
  });
});

test('handles optional undefined phone values safely', () => {
  assert.doesNotThrow(() => {
    validateIndianPhone(undefined, {
      required: false,
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Number validation                                                           */
/* -------------------------------------------------------------------------- */

test('accepts valid numbers', () => {
  assert.equal(
    validateNumber(100),
    100,
  );
});

test('rejects NaN', () => {
  assertRejected(() => {
    validateNumber(Number.NaN);
  });
});

test('rejects Infinity', () => {
  assertRejected(() => {
    validateNumber(Infinity);
  });
});

test('rejects negative Infinity', () => {
  assertRejected(() => {
    validateNumber(-Infinity);
  });
});

test('enforces minimum numeric boundaries', () => {
  assertRejected(() => {
    validateNumber(9, {
      min: 10,
    });
  });
});

test('accepts numbers at minimum boundary', () => {
  assert.equal(
    validateNumber(10, {
      min: 10,
    }),
    10,
  );
});

test('enforces maximum numeric boundaries', () => {
  assertRejected(() => {
    validateNumber(101, {
      max: 100,
    });
  });
});

test('accepts numbers at maximum boundary', () => {
  assert.equal(
    validateNumber(100, {
      max: 100,
    }),
    100,
  );
});

test('rejects fractional values when integer validation is enabled', () => {
  assertRejected(() => {
    validateNumber(1.5, {
      integer: true,
    });
  });
});

test('accepts integer values when integer validation is enabled', () => {
  assert.equal(
    validateNumber(10, {
      integer: true,
    }),
    10,
  );
});

test('rejects numeric strings unless explicit coercion is supported', () => {
  assertRejected(() => {
    validateNumber('100');
  });
});

/* -------------------------------------------------------------------------- */
/* Boolean validation                                                         */
/* -------------------------------------------------------------------------- */

test('accepts true boolean values', () => {
  assert.equal(
    validateBoolean(true),
    true,
  );
});

test('accepts false boolean values', () => {
  assert.equal(
    validateBoolean(false),
    false,
  );
});

test('rejects ambiguous boolean representations', () => {
  for (const value of INVALID_BOOLEAN_VALUES) {
    assertRejected(() => {
      validateBoolean(value);
    });
  }
});

/* -------------------------------------------------------------------------- */
/* Enum validation                                                             */
/* -------------------------------------------------------------------------- */

test('accepts an allowed enum value', () => {
  assert.equal(
    validateEnum(
      'student',
      ['student', 'admin', 'counsellor'],
    ),
    'student',
  );
});

test('rejects an unrecognized enum value', () => {
  assertRejected(() => {
    validateEnum(
      'superadmin',
      ['student', 'admin', 'counsellor'],
    );
  });
});

test('rejects enum objects', () => {
  assertRejected(() => {
    validateEnum(
      { role: 'admin' },
      ['student', 'admin'],
    );
  });
});

test('rejects enum values with different casing when comparison is strict', () => {
  assertRejected(() => {
    validateEnum(
      'ADMIN',
      ['student', 'admin'],
    );
  });
});

/* -------------------------------------------------------------------------- */
/* UUID validation                                                             */
/* -------------------------------------------------------------------------- */

test('accepts valid version 4 UUIDs', () => {
  assert.equal(
    validateUUID(VALID_UUID),
    VALID_UUID,
  );
});

test('rejects malformed UUIDs', () => {
  for (const uuid of INVALID_UUIDS) {
    assertRejected(() => {
      validateUUID(uuid);
    });
  }
});

test('rejects UUID objects', () => {
  assertRejected(() => {
    validateUUID({
      id: VALID_UUID,
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Date validation                                                             */
/* -------------------------------------------------------------------------- */

test('accepts valid ISO date strings', () => {
  assert.doesNotThrow(() => {
    validateDate('2026-12-15');
  });
});

test('rejects invalid calendar dates', () => {
  for (const date of [
    '2026-02-30',
    '2026-13-01',
    '2026-00-10',
    '2026-04-31',
    'not-a-date',
  ]) {
    assertRejected(() => {
      validateDate(date);
    });
  }
});

test('rejects malformed date formats when strict ISO dates are required', () => {
  for (const date of [
    '15/12/2026',
    '12-15-2026',
    '2026/12/15',
  ]) {
    assertRejected(() => {
      validateDate(date);
    });
  }
});

test('rejects date objects when string input is required', () => {
  assertRejected(() => {
    validateDate(new Date('2026-12-15'));
  });
});

/* -------------------------------------------------------------------------- */
/* Pagination validation                                                       */
/* -------------------------------------------------------------------------- */

test('accepts valid pagination parameters', () => {
  const result = validatePagination({
    page: '1',
    limit: '20',
  });

  assert.ok(result);
  assert.equal(result.page, 1);
  assert.equal(result.limit, 20);
});

test('rejects negative page numbers', () => {
  assertRejected(() => {
    validatePagination({
      page: '-1',
      limit: '20',
    });
  });
});

test('rejects zero page numbers', () => {
  assertRejected(() => {
    validatePagination({
      page: '0',
      limit: '20',
    });
  });
});

test('rejects negative page limits', () => {
  assertRejected(() => {
    validatePagination({
      page: '1',
      limit: '-20',
    });
  });
});

test('rejects excessively large page limits', () => {
  assertRejected(() => {
    validatePagination({
      page: '1',
      limit: '1000000',
    });
  });
});

test('rejects non-numeric pagination values', () => {
  assertRejected(() => {
    validatePagination({
      page: 'admin',
      limit: 'twenty',
    });
  });
});

test('rejects fractional pagination values', () => {
  assertRejected(() => {
    validatePagination({
      page: '1.5',
      limit: '20.5',
    });
  });
});

test('rejects array pagination values', () => {
  assertRejected(() => {
    validatePagination({
      page: ['1'],
      limit: ['20'],
    });
  });
});

test('rejects object pagination values', () => {
  assertRejected(() => {
    validatePagination({
      page: {
        $gt: 0,
      },
      limit: '20',
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Object schema validation                                                    */
/* -------------------------------------------------------------------------- */

test('accepts valid objects matching a schema', () => {
  const result = validateObject(
    {
      name: 'Student',
      email: 'student@example.com',
    },
    {
      name: {
        type: 'string',
        required: true,
      },
      email: {
        type: 'email',
        required: true,
      },
    },
  );

  assert.equal(result.name, 'Student');
  assert.equal(result.email, 'student@example.com');
});

test('rejects missing required object properties', () => {
  assertRejected(() => {
    validateObject(
      {
        name: 'Student',
      },
      {
        name: {
          type: 'string',
          required: true,
        },
        email: {
          type: 'email',
          required: true,
        },
      },
    );
  });
});

test('rejects unexpected object properties by default', () => {
  assertRejected(() => {
    validateObject(
      {
        name: 'Student',
        role: 'admin',
      },
      {
        name: {
          type: 'string',
          required: true,
        },
      },
    );
  });
});

test('rejects arrays as object payloads', () => {
  assertRejected(() => {
    validateObject(
      [],
      {},
    );
  });
});

test('rejects null as an object payload', () => {
  assertRejected(() => {
    validateObject(
      null,
      {},
    );
  });
});

test('rejects nested unsafe keys', () => {
  const payload = JSON.parse(
    '{"profile":{"__proto__":{"isAdmin":true}}}',
  );

  assertRejected(() => {
    validateObject(
      payload,
      {
        profile: {
          type: 'object',
        },
      },
    );
  });
});

test('validated output does not expose unknown properties', () => {
  const result = validateObject(
    {
      name: 'Student',
      email: 'student@example.com',
    },
    {
      name: {
        type: 'string',
        required: true,
      },
    },
    {
      allowUnknown: false,
    },
  );

  assert.equal(
    Object.hasOwn(result, 'email'),
    false,
  );
});

test('validated output is immutable when the validator contract requires it', () => {
  const result = validateObject(
    {
      name: 'Student',
    },
    {
      name: {
        type: 'string',
        required: true,
      },
    },
  );

  assert.equal(
    Object.isFrozen(result),
    true,
  );
});

/* -------------------------------------------------------------------------- */
/* Request validation                                                          */
/* -------------------------------------------------------------------------- */

test('validates request body against its schema', () => {
  const req = createRequest({
    body: {
      name: 'Student',
    },
  });

  const result = validateBody(req, {
    name: {
      type: 'string',
      required: true,
    },
  });

  assert.equal(result.name, 'Student');
});

test('rejects invalid request body fields', () => {
  const req = createRequest({
    body: {
      name: 123,
    },
  });

  assertRejected(() => {
    validateBody(req, {
      name: {
        type: 'string',
        required: true,
      },
    });
  });
});

test('validates query parameters against their schema', () => {
  const req = createRequest({
    query: {
      page: '1',
    },
  });

  const result = validateQuery(req, {
    page: {
      type: 'integer',
      required: true,
    },
  });

  assert.ok(result);
});

test('rejects unexpected query parameters', () => {
  const req = createRequest({
    query: {
      page: '1',
      isAdmin: 'true',
    },
  });

  assertRejected(() => {
    validateQuery(req, {
      page: {
        type: 'integer',
        required: true,
      },
    });
  });
});

test('validates route parameters against their schema', () => {
  const req = createRequest({
    params: {
      id: VALID_UUID,
    },
  });

  const result = validateParams(req, {
    id: {
      type: 'uuid',
      required: true,
    },
  });

  assert.equal(result.id, VALID_UUID);
});

test('rejects invalid route parameters', () => {
  const req = createRequest({
    params: {
      id: '../admin',
    },
  });

  assertRejected(() => {
    validateParams(req, {
      id: {
        type: 'uuid',
        required: true,
      },
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Validation middleware                                                       */
/* -------------------------------------------------------------------------- */

test('validation middleware accepts a valid request', async () => {
  const req = createRequest({
    body: {
      name: 'Student',
    },
  });

  const res = createMockResponse();
  const next = createMockNext();

  const middleware = validateRequest({
    body: {
      name: {
        type: 'string',
        required: true,
      },
    },
  });

  await middleware(req, res, next);

  assert.equal(
    next.called,
    true,
  );

  assert.equal(
    next.error,
    undefined,
  );
});

test('validation middleware rejects an invalid request', async () => {
  const req = createRequest({
    body: {
      name: 123,
    },
  });

  const res = createMockResponse();
  const next = createMockNext();

  const middleware = validateRequest({
    body: {
      name: {
        type: 'string',
        required: true,
      },
    },
  });

  await middleware(req, res, next);

  assert.ok(
    next.error || res.statusCode >= 400,
    'Invalid input must not continue to the route handler',
  );
});

/* -------------------------------------------------------------------------- */
/* Type confusion and adversarial inputs                                       */
/* -------------------------------------------------------------------------- */

test('rejects deeply nested objects where strings are required', () => {
  assertRejected(() => {
    validateString({
      user: {
        role: {
          value: 'admin',
        },
      },
    });
  });
});

test('rejects unexpected function values', () => {
  assertRejected(() => {
    validateString(() => 'admin');
  });
});

test('rejects symbols where strings are required', () => {
  assertRejected(() => {
    validateString(Symbol('admin'));
  });
});

test('rejects BigInt where numbers are required', () => {
  assertRejected(() => {
    validateNumber(100n);
  });
});

test('rejects sparse arrays as object payloads', () => {
  const payload = new Array(5);

  assert.equal(
    isPlainObject(payload),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Unicode and boundary testing                                                */
/* -------------------------------------------------------------------------- */

test('accepts legitimate multilingual text', () => {
  const value = 'Student विद्यार्थी শিক্ষার্থী';

  assert.doesNotThrow(() => {
    validateString(value, {
      minLength: 1,
      maxLength: 100,
    });
  });
});

test('enforces string length limits on Unicode input', () => {
  assertRejected(() => {
    validateString('😀'.repeat(20), {
      maxLength: 10,
    });
  });
});

test('rejects null bytes in strict identifiers', () => {
  assertRejected(() => {
    validateString('student\0admin', {
      pattern: /^[a-zA-Z0-9_-]+$/,
    });
  });
});

test('rejects control characters in strict identifiers', () => {
  assertRejected(() => {
    validateString('student\nadmin', {
      pattern: /^[a-zA-Z0-9_-]+$/,
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Regression and non-mutation                                                 */
/* -------------------------------------------------------------------------- */

test('validation does not mutate the original object', () => {
  const payload = {
    name: 'Student',
    email: 'student@example.com',
  };

  const original = structuredClone(payload);

  assert.doesNotThrow(() => {
    validateObject(
      payload,
      {
        name: {
          type: 'string',
          required: true,
        },
        email: {
          type: 'email',
          required: true,
        },
      },
    );
  });

  assert.deepEqual(payload, original);
});

test('validation rejects unknown privilege escalation fields', () => {
  const payload = {
    name: 'Student',
    role: 'admin',
    isAdmin: true,
    permissions: ['*'],
  };

  assertRejected(() => {
    validateObject(
      payload,
      {
        name: {
          type: 'string',
          required: true,
        },
      },
    );
  });
});

test('validation does not trust client-supplied tenant identifiers', () => {
  const payload = {
    name: 'Student',
    tenantId: 'tenant-attacker',
  };

  assertRejected(() => {
    validateObject(
      payload,
      {
        name: {
          type: 'string',
          required: true,
        },
      },
    );
  });
});
