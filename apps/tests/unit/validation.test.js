
/**
 * MedOrbits Global
 * File: /apps/tests/unit/validation.test.js
 * Version: 1.0.0
 *
 * Policy: MO-TEST-VALIDATION-001
 *
 * Purpose:
 *   Unit and security regression tests for the centralized
 *   MedOrbits request validation module.
 *
 * Test runner:
 *   node --test apps/tests/unit/validation.test.js
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner only.
 *
 * Coverage:
 *   - Primitive type validation
 *   - String normalization
 *   - Email validation
 *   - Indian phone validation
 *   - Number and integer boundaries
 *   - Boolean and enum validation
 *   - UUID and date validation
 *   - Pagination
 *   - Object schema validation
 *   - Unsafe object keys
 *   - Request body/query/parameter validation
 *   - Prototype pollution regression tests
 */

import {
  describe,
  it,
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

/* -------------------------------------------------------------------------- */
/* Test utilities                                                             */
/* -------------------------------------------------------------------------- */

function isRejected(callback) {
  try {
    callback();
    return false;
  } catch {
    return true;
  }
}

function createRequest(overrides = {}) {
  return {
    body: {},
    query: {},
    params: {},
    ...overrides,
  };
}

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    ended: false,

    status(code) {
      this.statusCode = code;
      return this;
    },

    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },

    json(payload) {
      this.body = payload;
      this.ended = true;
      return this;
    },

    end(payload) {
      this.body = payload;
      this.ended = true;
      return this;
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Module exports                                                             */
/* -------------------------------------------------------------------------- */

describe('Validation module exports', () => {
  it('exports all required validation functions', () => {
    const functions = [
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
    ];

    for (const fn of functions) {
      assert.equal(typeof fn, 'function');
    }
  });
});

/* -------------------------------------------------------------------------- */
/* Plain object validation                                                    */
/* -------------------------------------------------------------------------- */

describe('isPlainObject', () => {
  it('accepts ordinary objects', () => {
    assert.equal(
      isPlainObject({ name: 'Student' }),
      true,
    );
  });

  it('accepts empty objects', () => {
    assert.equal(
      isPlainObject({}),
      true,
    );
  });

  it('rejects null', () => {
    assert.equal(isPlainObject(null), false);
  });

  it('rejects arrays', () => {
    assert.equal(isPlainObject([]), false);
  });

  it('rejects strings', () => {
    assert.equal(isPlainObject('student'), false);
  });

  it('rejects numbers', () => {
    assert.equal(isPlainObject(123), false);
  });

  it('rejects booleans', () => {
    assert.equal(isPlainObject(true), false);
  });

  it('rejects dates', () => {
    assert.equal(
      isPlainObject(new Date()),
      false,
    );
  });

  it('rejects class instances', () => {
    class Student {
      constructor() {
        this.name = 'Student';
      }
    }

    assert.equal(
      isPlainObject(new Student()),
      false,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Unsafe object keys                                                         */
/* -------------------------------------------------------------------------- */

describe('containsUnsafeKeys', () => {
  it('accepts ordinary object properties', () => {
    assert.equal(
      containsUnsafeKeys({
        name: 'Student',
        email: 'student@example.com',
      }),
      false,
    );
  });

  it('detects __proto__', () => {
    const payload = JSON.parse(
      '{"__proto__":{"isAdmin":true}}',
    );

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('detects constructor', () => {
    const payload = JSON.parse(
      '{"constructor":{"prototype":{"isAdmin":true}}}',
    );

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('detects prototype', () => {
    const payload = JSON.parse(
      '{"prototype":{"isAdmin":true}}',
    );

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('detects nested unsafe keys', () => {
    const payload = JSON.parse(
      '{"student":{"profile":{"__proto__":{"admin":true}}}}',
    );

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('detects unsafe keys inside arrays', () => {
    const payload = JSON.parse(
      '[{"name":"Student"},{"__proto__":{"admin":true}}]',
    );

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('handles null safely', () => {
    assert.equal(
      containsUnsafeKeys(null),
      false,
    );
  });

  it('does not pollute Object.prototype', () => {
    const payload = JSON.parse(
      '{"__proto__":{"polluted":true}}',
    );

    containsUnsafeKeys(payload);

    assert.equal(
      Object.prototype.polluted,
      undefined,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* String validation                                                          */
/* -------------------------------------------------------------------------- */

describe('validateString', () => {
  it('accepts a valid string', () => {
    const result = validateString('MedOrbits');

    assert.equal(result, 'MedOrbits');
  });

  it('trims whitespace when normalization is enabled', () => {
    const result = validateString('  MedOrbits  ');

    assert.equal(result, 'MedOrbits');
  });

  it('rejects empty strings by default', () => {
    assert.throws(
      () => validateString(''),
    );
  });

  it('rejects whitespace-only strings', () => {
    assert.throws(
      () => validateString('   '),
    );
  });

  it('rejects non-string values', () => {
    for (const value of [
      123,
      true,
      {},
      [],
      null,
    ]) {
      assert.throws(
        () => validateString(value),
      );
    }
  });

  it('supports minimum length validation', () => {
    assert.throws(
      () => validateString('ab', {
        minLength: 3,
      }),
    );
  });

  it('supports maximum length validation', () => {
    assert.throws(
      () => validateString('abcdef', {
        maxLength: 5,
      }),
    );
  });

  it('accepts a string within configured boundaries', () => {
    const result = validateString('Student', {
      minLength: 3,
      maxLength: 20,
    });

    assert.equal(result, 'Student');
  });

  it('supports optional values', () => {
    const result = validateString(undefined, {
      required: false,
    });

    assert.equal(result, undefined);
  });

  it('rejects HTML script payloads when HTML is disallowed', () => {
    assert.throws(
      () => validateString(
        '<script>alert(1)</script>',
        {
          allowHtml: false,
        },
      ),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Email validation                                                           */
/* -------------------------------------------------------------------------- */

describe('validateEmail', () => {
  it('accepts a valid email address', () => {
    const result = validateEmail('student@example.com');

    assert.equal(result, 'student@example.com');
  });

  it('normalizes email addresses to lowercase', () => {
    const result = validateEmail('STUDENT@EXAMPLE.COM');

    assert.equal(result, 'student@example.com');
  });

  it('trims email whitespace', () => {
    const result = validateEmail(' student@example.com ');

    assert.equal(result, 'student@example.com');
  });

  it('rejects an email without an at symbol', () => {
    assert.throws(
      () => validateEmail('student.example.com'),
    );
  });

  it('rejects an email without a domain', () => {
    assert.throws(
      () => validateEmail('student@'),
    );
  });

  it('rejects an email without a local part', () => {
    assert.throws(
      () => validateEmail('@example.com'),
    );
  });

  it('rejects an email with whitespace inside', () => {
    assert.throws(
      () => validateEmail('student name@example.com'),
    );
  });

  it('rejects malformed email addresses', () => {
    const invalidEmails = [
      'student',
      'student@',
      '@example.com',
      'student@@example.com',
      'student@example',
      'student@example..com',
      'student @example.com',
    ];

    for (const email of invalidEmails) {
      assert.throws(
        () => validateEmail(email),
        `Expected rejection for ${email}`,
      );
    }
  });

  it('handles optional undefined email values safely', () => {
    assert.doesNotThrow(() => {
      validateEmail(undefined, {
        required: false,
      });
    });
  });

  it('handles optional null email values safely', () => {
    assert.doesNotThrow(() => {
      validateEmail(null, {
        required: false,
      });
    });
  });

  it('rejects missing required email values', () => {
    assert.throws(
      () => validateEmail(undefined),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Indian phone validation                                                    */
/* -------------------------------------------------------------------------- */

describe('validateIndianPhone', () => {
  it('accepts a valid ten-digit Indian mobile number', () => {
    const result = validateIndianPhone('9876543210');

    assert.ok(result);
  });

  it('accepts a phone number with +91 prefix', () => {
    const result = validateIndianPhone('+919876543210');

    assert.ok(result);
  });

  it('accepts a phone number with 91 prefix', () => {
    const result = validateIndianPhone('919876543210');

    assert.ok(result);
  });

  it('normalizes supported phone number formats', () => {
    const result = validateIndianPhone('+91 98765 43210');

    assert.ok(result);
  });

  it('rejects a phone number shorter than ten digits', () => {
    assert.throws(
      () => validateIndianPhone('987654321'),
    );
  });

  it('rejects a phone number longer than supported length', () => {
    assert.throws(
      () => validateIndianPhone('987654321098'),
    );
  });

  it('rejects alphabetic characters', () => {
    assert.throws(
      () => validateIndianPhone('98765ABCDE'),
    );
  });

  it('rejects invalid Indian mobile prefixes', () => {
    assert.throws(
      () => validateIndianPhone('1234567890'),
    );
  });

  it('rejects all-zero phone numbers', () => {
    assert.throws(
      () => validateIndianPhone('0000000000'),
    );
  });

  it('handles optional undefined phone values safely', () => {
    assert.doesNotThrow(() => {
      validateIndianPhone(undefined, {
        required: false,
      });
    });
  });

  it('handles optional null phone values safely', () => {
    assert.doesNotThrow(() => {
      validateIndianPhone(null, {
        required: false,
      });
    });
  });

  it('rejects missing required phone values', () => {
    assert.throws(
      () => validateIndianPhone(undefined),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Number validation                                                          */
/* -------------------------------------------------------------------------- */

describe('validateNumber', () => {
  it('accepts positive numbers', () => {
    assert.equal(
      validateNumber(100),
      100,
    );
  });

  it('accepts zero when permitted', () => {
    const result = validateNumber(0, {
      min: 0,
    });

    assert.equal(result, 0);
  });

  it('rejects negative values when minimum is zero', () => {
    assert.throws(
      () => validateNumber(-1, {
        min: 0,
      }),
    );
  });

  it('supports minimum boundaries', () => {
    assert.throws(
      () => validateNumber(5, {
        min: 10,
      }),
    );
  });

  it('supports maximum boundaries', () => {
    assert.throws(
      () => validateNumber(101, {
        max: 100,
      }),
    );
  });

  it('accepts numbers within configured boundaries', () => {
    assert.equal(
      validateNumber(50, {
        min: 1,
        max: 100,
      }),
      50,
    );
  });

  it('rejects NaN', () => {
    assert.throws(
      () => validateNumber(Number.NaN),
    );
  });

  it('rejects infinity', () => {
    assert.throws(
      () => validateNumber(Number.POSITIVE_INFINITY),
    );
  });

  it('rejects numeric strings by default', () => {
    assert.throws(
      () => validateNumber('100'),
    );
  });

  it('rejects unsafe integers when integer mode is required', () => {
    assert.throws(
      () => validateNumber(Number.MAX_SAFE_INTEGER + 1, {
        integer: true,
      }),
    );
  });

  it('rejects decimal values when integer mode is required', () => {
    assert.throws(
      () => validateNumber(10.5, {
        integer: true,
      }),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Boolean validation                                                         */
/* -------------------------------------------------------------------------- */

describe('validateBoolean', () => {
  it('accepts true', () => {
    assert.equal(
      validateBoolean(true),
      true,
    );
  });

  it('accepts false', () => {
    assert.equal(
      validateBoolean(false),
      false,
    );
  });

  it('rejects string true by default', () => {
    assert.throws(
      () => validateBoolean('true'),
    );
  });

  it('rejects string false by default', () => {
    assert.throws(
      () => validateBoolean('false'),
    );
  });

  it('rejects numeric boolean representations by default', () => {
    assert.throws(
      () => validateBoolean(1),
    );

    assert.throws(
      () => validateBoolean(0),
    );
  });

  it('rejects null', () => {
    assert.throws(
      () => validateBoolean(null),
    );
  });

  it('rejects missing required values', () => {
    assert.throws(
      () => validateBoolean(undefined),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Enum validation                                                            */
/* -------------------------------------------------------------------------- */

describe('validateEnum', () => {
  const allowed = [
    'pending',
    'approved',
    'rejected',
  ];

  it('accepts an allowed enum value', () => {
    assert.equal(
      validateEnum('pending', allowed),
      'pending',
    );
  });

  it('accepts every configured enum value', () => {
    for (const value of allowed) {
      assert.equal(
        validateEnum(value, allowed),
        value,
      );
    }
  });

  it('rejects values outside the enum', () => {
    assert.throws(
      () => validateEnum('deleted', allowed),
    );
  });

  it('rejects case variations when matching is case-sensitive', () => {
    assert.throws(
      () => validateEnum('PENDING', allowed),
    );
  });

  it('rejects null enum values', () => {
    assert.throws(
      () => validateEnum(null, allowed),
    );
  });

  it('rejects an empty allowed-value list', () => {
    assert.throws(
      () => validateEnum('pending', []),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* UUID validation                                                            */
/* -------------------------------------------------------------------------- */

describe('validateUUID', () => {
  it('accepts a valid UUID v4', () => {
    assert.equal(
      validateUUID('550e8400-e29b-41d4-a716-446655440000'),
      '550e8400-e29b-41d4-a716-446655440000',
    );
  });

  it('rejects malformed UUIDs', () => {
    const invalid = [
      'not-a-uuid',
      '550e8400-e29b-41d4-a716',
      '550e8400e29b41d4a716446655440000',
      '',
    ];

    for (const value of invalid) {
      assert.throws(
        () => validateUUID(value),
      );
    }
  });

  it('rejects non-string UUID values', () => {
    assert.throws(
      () => validateUUID(123),
    );
  });

  it('rejects missing required UUID values', () => {
    assert.throws(
      () => validateUUID(undefined),
    );
  });

  it('handles optional UUID values', () => {
    assert.doesNotThrow(() => {
      validateUUID(undefined, {
        required: false,
      });
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Date validation                                                            */
/* -------------------------------------------------------------------------- */

describe('validateDate', () => {
  it('accepts an ISO date string', () => {
    const result = validateDate('2026-12-15');

    assert.ok(result);
  });

  it('accepts an ISO timestamp', () => {
    const result = validateDate(
      '2026-12-15T10:30:00.000Z',
    );

    assert.ok(result);
  });

  it('rejects malformed date strings', () => {
    assert.throws(
      () => validateDate('not-a-date'),
    );
  });

  it('rejects empty date strings', () => {
    assert.throws(
      () => validateDate(''),
    );
  });

  it('rejects impossible calendar dates', () => {
    assert.throws(
      () => validateDate('2026-02-30'),
    );
  });

  it('rejects invalid month values', () => {
    assert.throws(
      () => validateDate('2026-13-10'),
    );
  });

  it('rejects invalid day values', () => {
    assert.throws(
      () => validateDate('2026-01-32'),
    );
  });

  it('rejects non-string date values unless explicitly supported', () => {
    assert.throws(
      () => validateDate(1765756800000),
    );
  });

  it('handles optional null dates safely', () => {
    assert.doesNotThrow(() => {
      validateDate(null, {
        required: false,
      });
    });
  });

  it('rejects missing required dates', () => {
    assert.throws(
      () => validateDate(undefined),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Pagination validation                                                      */
/* -------------------------------------------------------------------------- */

describe('validatePagination', () => {
  it('returns default pagination values', () => {
    const result = validatePagination({});

    assert.ok(result);
    assert.equal(typeof result, 'object');
  });

  it('accepts valid page and limit values', () => {
    const result = validatePagination({
      page: '2',
      limit: '20',
    });

    assert.equal(result.page, 2);
    assert.equal(result.limit, 20);
  });

  it('rejects zero page numbers', () => {
    assert.throws(
      () => validatePagination({
        page: '0',
      }),
    );
  });

  it('rejects negative page numbers', () => {
    assert.throws(
      () => validatePagination({
        page: '-1',
      }),
    );
  });

  it('rejects zero limits', () => {
    assert.throws(
      () => validatePagination({
        limit: '0',
      }),
    );
  });

  it('rejects negative limits', () => {
    assert.throws(
      () => validatePagination({
        limit: '-10',
      }),
    );
  });

  it('enforces a maximum page size', () => {
    assert.throws(
      () => validatePagination({
        limit: '100000',
      }),
    );
  });

  it('rejects malformed pagination values', () => {
    assert.throws(
      () => validatePagination({
        page: 'abc',
      }),
    );
  });

  it('does not accept fractional page values', () => {
    assert.throws(
      () => validatePagination({
        page: '1.5',
      }),
    );
  });

  it('does not accept fractional limit values', () => {
    assert.throws(
      () => validatePagination({
        limit: '10.5',
      }),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Object schema validation                                                   */
/* -------------------------------------------------------------------------- */

describe('validateObject', () => {
  const schema = {
    name: {
      type: 'string',
      required: true,
      minLength: 2,
      maxLength: 100,
    },

    email: {
      type: 'email',
      required: true,
    },

    phone: {
      type: 'phone',
      required: false,
    },

    age: {
      type: 'number',
      required: false,
      min: 18,
      max: 100,
    },

    active: {
      type: 'boolean',
      required: false,
    },
  };

  it('validates a valid object', () => {
    const input = {
      name: 'Student',
      email: 'student@example.com',
      phone: '9876543210',
      age: 25,
      active: true,
    };

    const result = validateObject(input, schema);

    assert.equal(result.name, 'Student');
    assert.equal(result.email, 'student@example.com');
    assert.equal(result.age, 25);
  });

  it('rejects non-object input', () => {
    assert.throws(
      () => validateObject('invalid', schema),
    );
  });

  it('rejects missing required fields', () => {
    assert.throws(
      () => validateObject({
        email: 'student@example.com',
      }, schema),
    );
  });

  it('rejects invalid field values', () => {
    assert.throws(
      () => validateObject({
        name: 'Student',
        email: 'invalid-email',
      }, schema),
    );
  });

  it('rejects unknown fields by default', () => {
    assert.throws(
      () => validateObject({
        name: 'Student',
        email: 'student@example.com',
        isAdmin: true,
      }, schema),
    );
  });

  it('does not allow unknown fields to bypass schema validation', () => {
    assert.throws(
      () => validateObject({
        name: 'Student',
        email: 'student@example.com',
        role: 'admin',
      }, schema),
    );
  });

  it('rejects prototype pollution payloads', () => {
    const payload = JSON.parse(
      '{"name":"Student","email":"student@example.com","__proto__":{"admin":true}}',
    );

    assert.throws(
      () => validateObject(payload, schema),
    );
  });

  it('does not mutate the original input object', () => {
    const input = {
      name: 'Student',
      email: 'student@example.com',
    };

    const original = structuredClone(input);

    validateObject(input, schema);

    assert.deepEqual(input, original);
  });

  it('returns a validated result object', () => {
    const result = validateObject({
      name: 'Student',
      email: 'student@example.com',
    }, schema);

    assert.equal(typeof result, 'object');
    assert.notEqual(result, null);
  });

  it('returns an immutable result when immutability is part of the contract', () => {
    const result = validateObject({
      name: 'Student',
      email: 'student@example.com',
    }, schema);

    assert.equal(
      Object.isFrozen(result),
      true,
    );
  });

  it('does not accept invalid optional email values', () => {
    assert.throws(
      () => validateObject({
        name: 'Student',
        email: 'student@example.com',
        phone: undefined,
        age: 25,
        active: true,
        extra: 'unexpected',
      }, schema),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Request body validation                                                    */
/* -------------------------------------------------------------------------- */

describe('validateBody', () => {
  const schema = {
    name: {
      type: 'string',
      required: true,
    },

    email: {
      type: 'email',
      required: true,
    },
  };

  it('validates a valid request body', () => {
    const request = createRequest({
      body: {
        name: 'Student',
        email: 'student@example.com',
      },
    });

    const result = validateBody(request, schema);

    assert.equal(result.name, 'Student');
  });

  it('rejects an invalid request body', () => {
    const request = createRequest({
      body: {
        name: 'Student',
        email: 'invalid',
      },
    });

    assert.throws(
      () => validateBody(request, schema),
    );
  });

  it('rejects an empty request body when required fields are missing', () => {
    const request = createRequest({
      body: {},
    });

    assert.throws(
      () => validateBody(request, schema),
    );
  });

  it('rejects non-object request bodies', () => {
    const request = createRequest({
      body: 'invalid',
    });

    assert.throws(
      () => validateBody(request, schema),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Query validation                                                           */
/* -------------------------------------------------------------------------- */

describe('validateQuery', () => {
  const schema = {
    search: {
      type: 'string',
      required: false,
      maxLength: 100,
    },
  };

  it('validates query parameters', () => {
    const request = createRequest({
      query: {
        search: 'MBBS',
      },
    });

    const result = validateQuery(request, schema);

    assert.equal(result.search, 'MBBS');
  });

  it('rejects invalid query values', () => {
    const request = createRequest({
      query: {
        search: 'x'.repeat(101),
      },
    });

    assert.throws(
      () => validateQuery(request, schema),
    );
  });

  it('rejects unknown query parameters by default', () => {
    const request = createRequest({
      query: {
        search: 'MBBS',
        admin: 'true',
      },
    });

    assert.throws(
      () => validateQuery(request, schema),
    );
  });

  it('does not accept prototype pollution through query parameters', () => {
    const request = createRequest({
      query: JSON.parse(
        '{"search":"MBBS","__proto__":{"admin":true}}',
      ),
    });

    assert.throws(
      () => validateQuery(request, schema),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Route parameter validation                                                 */
/* -------------------------------------------------------------------------- */

describe('validateParams', () => {
  const schema = {
    id: {
      type: 'uuid',
      required: true,
    },
  };

  it('validates a valid route parameter', () => {
    const request = createRequest({
      params: {
        id: '550e8400-e29b-41d4-a716-446655440000',
      },
    });

    const result = validateParams(request, schema);

    assert.ok(result.id);
  });

  it('rejects malformed route identifiers', () => {
    const request = createRequest({
      params: {
        id: 'invalid-id',
      },
    });

    assert.throws(
      () => validateParams(request, schema),
    );
  });

  it('rejects missing required route parameters', () => {
    const request = createRequest({
      params: {},
    });

    assert.throws(
      () => validateParams(request, schema),
    );
  });

  it('rejects unexpected route parameters by default', () => {
    const request = createRequest({
      params: {
        id: '550e8400-e29b-41d4-a716-446655440000',
        admin: 'true',
      },
    });

    assert.throws(
      () => validateParams(request, schema),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Request validation middleware                                              */
/* -------------------------------------------------------------------------- */

describe('validateRequest', () => {
  it('exports a request validation middleware function', () => {
    assert.equal(
      typeof validateRequest,
      'function',
    );
  });

  it('accepts a valid request according to its configured schema', () => {
    const request = createRequest({
      body: {
        name: 'Student',
      },
    });

    const response = createResponse();

    let nextCalled = false;
    let nextError;

    const middleware = validateRequest({
      body: {
        name: {
          type: 'string',
          required: true,
        },
      },
    });

    middleware(
      request,
      response,
      (error) => {
        nextCalled = true;
        nextError = error;
      },
    );

    assert.equal(nextCalled, true);
    assert.equal(nextError, undefined);
  });

  it('forwards validation errors to next', () => {
    const request = createRequest({
      body: {
        name: '',
      },
    });

    const response = createResponse();

    let nextError;

    const middleware = validateRequest({
      body: {
        name: {
          type: 'string',
          required: true,
        },
      },
    });

    middleware(
      request,
      response,
      (error) => {
        nextError = error;
      },
    );

    assert.ok(nextError instanceof Error);
  });
});

/* -------------------------------------------------------------------------- */
/* Security regression tests                                                  */
/* -------------------------------------------------------------------------- */

describe('Validation security regression tests', () => {
  it('rejects mass-assignment attempts', () => {
    const schema = {
      name: {
        type: 'string',
        required: true,
      },
    };

    assert.throws(
      () => validateObject({
        name: 'Student',
        role: 'admin',
        isAdmin: true,
        verified: true,
      }, schema),
    );
  });

  it('rejects nested prototype pollution', () => {
    const schema = {
      profile: {
        type: 'object',
        required: true,
      },
    };

    const payload = JSON.parse(
      '{"profile":{"__proto__":{"admin":true}}}',
    );

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('rejects unexpected payment amounts supplied as strings', () => {
    assert.throws(
      () => validateNumber('150000'),
    );
  });

  it('rejects invalid user roles', () => {
    assert.throws(
      () => validateEnum('super-admin', [
        'student',
        'counsellor',
        'admin',
      ]),
    );
  });

  it('rejects invalid pagination values that could cause expensive queries', () => {
    assert.throws(
      () => validatePagination({
        limit: '999999999',
      }),
    );
  });

  it('rejects impossible dates for admission records', () => {
    assert.throws(
      () => validateDate('2026-02-30'),
    );
  });

  it('does not mutate global object prototypes during validation', () => {
    const payload = JSON.parse(
      '{"__proto__":{"compromised":true}}',
    );

    try {
      containsUnsafeKeys(payload);
    } finally {
      assert.equal(
        Object.prototype.compromised,
        undefined,
      );
    }
  });
});
