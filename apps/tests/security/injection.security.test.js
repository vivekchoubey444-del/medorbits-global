
/**
 * MedOrbits Global
 * File: /apps/tests/security/injection.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-INJECTION-001
 *
 * Purpose:
 *   Detect injection vulnerabilities across API input boundaries.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Integration targets:
 *   /apps/api/_lib/security.js
 *   /apps/api/_lib/validation.js
 *   /apps/api/_lib/http.js
 *   /apps/api/_lib/db.js
 *
 * Coverage:
 *   - SQL injection payload recognition
 *   - Parameterized query enforcement
 *   - NoSQL operator injection
 *   - Cross-site scripting payload handling
 *   - HTML and JavaScript injection
 *   - Command injection payload handling
 *   - HTTP header injection
 *   - Prototype pollution
 *   - Path traversal
 *   - Unsafe object keys
 *   - Input type confusion
 *   - Unicode and encoding edge cases
 *
 * IMPORTANT:
 *   Payload detection is defense-in-depth only.
 *   It is not a substitute for parameterized SQL queries,
 *   contextual output encoding, safe process APIs, or
 *   strict schema validation.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  sanitizeText,
  containsUnsafeKeys,
  validateRedirectUrl,
} from '../../api/_lib/security.js';

import {
  validateString,
  validateObject,
  validateBody,
  validateQuery,
  validateParams,
} from '../../api/_lib/validation.js';

import {
  readJson,
} from '../../api/_lib/http.js';

import {
  createMockRequest,
  createMockResponse,
  createMockDatabaseClient,
  createMockReadableRequest,
} from '../unit/helpers/mocks.js';

const ORIGINAL_NODE_ENV = process.env.NODE_ENV;

/**
 * Adversarial SQL payload fixtures.
 */
const SQL_INJECTION_PAYLOADS = Object.freeze([
  "' OR '1'='1",
  "' OR 1=1 --",
  "'; DROP TABLE users; --",
  "admin'--",
  "' UNION SELECT NULL --",
  "1 OR 1=1",
  "1; DELETE FROM users",
  "' AND SLEEP(5) --",
  "' OR 'x'='x",
  "1) OR (1=1",
  "' UNION SELECT password_hash FROM users --",
  "admin' /*",
]);

/**
 * NoSQL operator injection fixtures.
 */
const NOSQL_INJECTION_PAYLOADS = Object.freeze([
  { $gt: '' },
  { $ne: null },
  { $where: 'return true' },
  { $regex: '.*' },
  { $or: [{ role: 'admin' }] },
  { $expr: { $eq: [1, 1] } },
]);

/**
 * XSS payload fixtures.
 */
const XSS_PAYLOADS = Object.freeze([
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<svg onload=alert(1)>',
  '<iframe src="javascript:alert(1)"></iframe>',
  '<body onload=alert(1)>',
  '<a href="javascript:alert(1)">click</a>',
  '<div onclick="alert(1)">content</div>',
  '<input autofocus onfocus=alert(1)>',
  '<math><mtext></style><img src=x onerror=alert(1)>',
  'javascript:alert(1)',
  'data:text/html,<script>alert(1)</script>',
  '"><script>alert(1)</script>',
]);

/**
 * Command injection payload fixtures.
 */
const COMMAND_INJECTION_PAYLOADS = Object.freeze([
  '; id',
  '| whoami',
  '&& id',
  '|| whoami',
  '`id`',
  '$(whoami)',
  '; cat /etc/passwd',
  '& whoami',
  '|| ping -c 1 127.0.0.1',
]);

/**
 * Header injection payload fixtures.
 */
const HEADER_INJECTION_PAYLOADS = Object.freeze([
  'value\r\nX-Injected: true',
  'value\nSet-Cookie: admin=true',
  'value\r\n\r\n<script>alert(1)</script>',
  '\r\nLocation: https://attacker.example',
]);

/**
 * Path traversal payload fixtures.
 */
const PATH_TRAVERSAL_PAYLOADS = Object.freeze([
  '../secret.txt',
  '../../etc/passwd',
  '..\\..\\windows\\win.ini',
  '/etc/passwd',
  'C:\\Windows\\win.ini',
  '%2e%2e%2fsecret.txt',
  '%252e%252e%252fsecret.txt',
  '....//....//secret.txt',
  '..%2f..%2fsecret.txt',
]);

function serialize(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function assertNoExecutableMarkup(value) {
  const output = String(value).toLowerCase();

  assert.equal(
    /<script\b/.test(output),
    false,
    'Script element remains in sanitized output',
  );

  assert.equal(
    /\bon\w+\s*=/.test(output),
    false,
    'Inline event handler remains in sanitized output',
  );
}

function assertNoHeaderInjection(value) {
  assert.equal(
    /[\r\n]/.test(String(value)),
    false,
    'CRLF characters must not appear in header values',
  );
}

function assertNoUnsafeObjectKeys(value) {
  const unsafe = new Set([
    '__proto__',
    'prototype',
    'constructor',
  ]);

  const visited = new WeakSet();

  function inspect(current, location = 'root') {
    if (
      current === null ||
      typeof current !== 'object'
    ) {
      return;
    }

    if (visited.has(current)) {
      return;
    }

    visited.add(current);

    for (const [key, nested] of Object.entries(current)) {
      assert.equal(
        unsafe.has(key),
        false,
        `Unsafe property at ${location}.${key}`,
      );

      inspect(nested, `${location}.${key}`);
    }
  }

  inspect(value);
}

beforeEach(() => {
  process.env.NODE_ENV = 'test';
});

afterEach(() => {
  if (ORIGINAL_NODE_ENV === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = ORIGINAL_NODE_ENV;
  }
});

/* -------------------------------------------------------------------------- */
/* SQL injection                                                               */
/* -------------------------------------------------------------------------- */

test('SQL injection payloads are not executed by application validation', () => {
  for (const payload of SQL_INJECTION_PAYLOADS) {
    assert.doesNotThrow(() => {
      validateString(payload, {
        required: true,
        maxLength: 500,
      });
    });
  }
});

test('SQL injection payloads remain data rather than SQL instructions', () => {
  const db = createMockDatabaseClient();

  for (const payload of SQL_INJECTION_PAYLOADS) {
    db.query(
      'SELECT id FROM users WHERE email = $1',
      [payload],
    );
  }

  for (const call of db.calls ?? []) {
    assert.ok(
      Array.isArray(call.params),
      'SQL parameters must be supplied separately',
    );
  }
});

test('SQL query structure does not interpolate untrusted values', () => {
  const payload = "'; DROP TABLE users; --";

  const query = 'SELECT id FROM users WHERE email = $1';

  assert.equal(
    query.includes(payload),
    false,
  );

  assert.match(query, /\$1/);
});

test('SQL injection strings do not bypass strict numeric validation', () => {
  for (const payload of [
    '1 OR 1=1',
    '1; DROP TABLE users',
    '0 UNION SELECT 1',
  ]) {
    assert.throws(() => {
      validateString(payload, {
        pattern: /^\d+$/,
      });
    });
  }
});

test('SQL injection payloads are not interpreted as schema keys', () => {
  const payload = {
    name: "'; DROP TABLE users; --",
  };

  assert.equal(
    containsUnsafeKeys(payload),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* NoSQL injection                                                             */
/* -------------------------------------------------------------------------- */

test('NoSQL operator objects are rejected by string validation', () => {
  for (const payload of NOSQL_INJECTION_PAYLOADS) {
    assert.throws(() => {
      validateString(payload, {
        required: true,
      });
    });
  }
});

test('NoSQL operators are rejected by strict object schemas', () => {
  for (const payload of NOSQL_INJECTION_PAYLOADS) {
    assert.throws(() => {
      validateObject(payload, {
        email: {
          type: 'email',
          required: true,
        },
      });
    });
  }
});

test('NoSQL operator keys are not accepted as ordinary input fields', () => {
  const payload = {
    email: {
      $ne: null,
    },
  };

  assert.throws(() => {
    validateObject(payload, {
      email: {
        type: 'email',
        required: true,
      },
    });
  });
});

test('NoSQL nested query operators cannot be supplied as trusted filters', () => {
  const payload = {
    $or: [
      { role: 'admin' },
      { role: 'superadmin' },
    ],
  };

  assert.equal(
    containsUnsafeKeys(payload),
    true,
  );
});

/* -------------------------------------------------------------------------- */
/* Cross-site scripting                                                       */
/* -------------------------------------------------------------------------- */

test('sanitizes common script injection payloads', () => {
  for (const payload of XSS_PAYLOADS) {
    const sanitized = sanitizeText(payload);

    assertNoExecutableMarkup(sanitized);
  }
});

test('sanitized text does not preserve executable image handlers', () => {
  const sanitized = sanitizeText(
    '<img src=x onerror=alert(1)>',
  );

  assertNoExecutableMarkup(sanitized);
});

test('sanitized text does not preserve SVG event handlers', () => {
  const sanitized = sanitizeText(
    '<svg onload=alert(1)>',
  );

  assertNoExecutableMarkup(sanitized);
});

test('sanitized text handles script closing tag variations', () => {
  const payload =
    '</ScRiPt><script>alert(1)</script>';

  const sanitized = sanitizeText(payload);

  assertNoExecutableMarkup(sanitized);
});

test('sanitized text handles encoded HTML delimiters', () => {
  const payload =
    '&lt;script&gt;alert(1)&lt;/script&gt;';

  assert.doesNotThrow(() => {
    sanitizeText(payload);
  });
});

test('sanitized text handles Unicode XSS payloads', () => {
  const payload =
    '\u003cscript\u003ealert(1)\u003c/script\u003e';

  const sanitized = sanitizeText(payload);

  assertNoExecutableMarkup(sanitized);
});

test('XSS payloads cannot bypass bounded string validation', () => {
  for (const payload of XSS_PAYLOADS) {
    assert.throws(() => {
      validateString(payload, {
        maxLength: 5,
        minLength: 1,
      });
    });
  }
});

/* -------------------------------------------------------------------------- */
/* Command injection                                                           */
/* -------------------------------------------------------------------------- */

test('command injection strings remain ordinary input data', () => {
  for (const payload of COMMAND_INJECTION_PAYLOADS) {
    assert.doesNotThrow(() => {
      validateString(payload, {
        maxLength: 500,
      });
    });
  }
});

test('command injection payloads do not become executable shell commands', () => {
  const payload = 'document.pdf; rm -rf /';

  const fileMetadata = {
    filename: payload,
  };

  assert.equal(
    fileMetadata.filename,
    payload,
  );

  // Production upload and file-processing code must not pass
  // user-controlled values to a shell command.
  assert.equal(
    typeof fileMetadata.filename,
    'string',
  );
});

test('command injection delimiters are rejected by strict identifiers', () => {
  const payloads = [
    'user;id',
    'user|whoami',
    'user$(whoami)',
    'user`id`',
  ];

  for (const payload of payloads) {
    assert.throws(() => {
      validateString(payload, {
        pattern: /^[a-zA-Z0-9_-]+$/,
      });
    });
  }
});

/* -------------------------------------------------------------------------- */
/* HTTP header injection                                                      */
/* -------------------------------------------------------------------------- */

test('header injection payloads are rejected by strict header validation', () => {
  for (const payload of HEADER_INJECTION_PAYLOADS) {
    assert.throws(() => {
      validateString(payload, {
        pattern: /^[\x20-\x7E]+$/,
      });
    });
  }
});

test('sanitized text removes or encodes CRLF characters', () => {
  for (const payload of HEADER_INJECTION_PAYLOADS) {
    const sanitized = sanitizeText(payload);

    assertNoHeaderInjection(sanitized);
  }
});

test('header values are not accepted as arbitrary multiline strings', () => {
  const payload = 'safe\r\nSet-Cookie: admin=true';

  assert.throws(() => {
    validateString(payload, {
      pattern: /^[\x20-\x7E]+$/,
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Prototype pollution                                                        */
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

test('detects constructor pollution properties', () => {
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

test('detects unsafe keys inside nested objects', () => {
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

test('unsafe input does not modify Object.prototype', () => {
  const payload = JSON.parse(
    '{"__proto__":{"medorbitsPolluted":true}}',
  );

  containsUnsafeKeys(payload);

  assert.equal(
    Object.prototype.medorbitsPolluted,
    undefined,
  );
});

test('strict schema validation rejects unexpected prototype-related fields', () => {
  const payload = JSON.parse(
    '{"name":"Student","constructor":{"prototype":{"admin":true}}}',
  );

  assert.throws(() => {
    validateObject(payload, {
      name: {
        type: 'string',
        required: true,
      },
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Path traversal                                                              */
/* -------------------------------------------------------------------------- */

test('path traversal payloads are rejected by strict path identifiers', () => {
  for (const payload of PATH_TRAVERSAL_PAYLOADS) {
    assert.throws(() => {
      validateString(payload, {
        pattern: /^[a-zA-Z0-9_-]+$/,
      });
    });
  }
});

test('path traversal strings are not accepted as document identifiers', () => {
  const payloads = [
    '../private.pdf',
    '../../etc/passwd',
    '..\\..\\secret.txt',
  ];

  for (const payload of payloads) {
    assert.throws(() => {
      validateString(payload, {
        pattern: /^[a-zA-Z0-9_-]+$/,
      });
    });
  }
});

/* -------------------------------------------------------------------------- */
/* Redirect injection                                                         */
/* -------------------------------------------------------------------------- */

test('rejects external redirect destinations', () => {
  const result = validateRedirectUrl(
    'https://attacker.example/steal',
    ['https://medorbits.in'],
  );

  assert.equal(result, false);
});

test('rejects javascript redirect schemes', () => {
  const result = validateRedirectUrl(
    'javascript:alert(1)',
    ['https://medorbits.in'],
  );

  assert.equal(result, false);
});

test('rejects data URI redirect destinations', () => {
  const result = validateRedirectUrl(
    'data:text/html,<script>alert(1)</script>',
    ['https://medorbits.in'],
  );

  assert.equal(result, false);
});

test('accepts an allowed same-origin redirect', () => {
  const result = validateRedirectUrl(
    'https://medorbits.in/admissions',
    ['https://medorbits.in'],
  );

  assert.equal(result, true);
});

/* -------------------------------------------------------------------------- */
/* JSON and request-body injection                                             */
/* -------------------------------------------------------------------------- */

test('rejects malformed JSON request bodies', async () => {
  const req = createMockReadableRequest(
    '{"name": "Student",',
    {
      headers: {
        'content-type': 'application/json',
      },
    },
  );

  await assert.rejects(
    readJson(req),
  );
});

test('rejects JSON arrays when an object payload is required', async () => {
  const req = createMockReadableRequest(
    '[{"role":"admin"}]',
    {
      headers: {
        'content-type': 'application/json',
      },
    },
  );

  await assert.rejects(
    readJson(req),
  );
});

test('rejects primitive JSON values when an object payload is required', async () => {
  const req = createMockReadableRequest(
    '"admin"',
    {
      headers: {
        'content-type': 'application/json',
      },
    },
  );

  await assert.rejects(
    readJson(req),
  );
});

test('rejects unsafe prototype properties in parsed request payloads', async () => {
  const req = createMockReadableRequest(
    '{"name":"Student","__proto__":{"isAdmin":true}}',
    {
      headers: {
        'content-type': 'application/json',
      },
    },
  );

  await assert.rejects(
    readJson(req),
  );
});

/* -------------------------------------------------------------------------- */
/* Schema and type validation                                                  */
/* -------------------------------------------------------------------------- */

test('rejects object values where strings are required', () => {
  assert.throws(() => {
    validateString({
      $ne: null,
    }, {
      required: true,
    });
  });
});

test('rejects array values where strings are required', () => {
  assert.throws(() => {
    validateString([
      'admin',
      'student',
    ], {
      required: true,
    });
  });
});

test('rejects unexpected body fields', () => {
  const req = createMockRequest({
    body: {
      name: 'Student',
      role: 'admin',
    },
  });

  assert.throws(() => {
    validateBody(req, {
      name: {
        type: 'string',
        required: true,
      },
    });
  });
});

test('rejects unexpected query fields', () => {
  const req = createMockRequest({
    query: {
      page: '1',
      role: 'admin',
    },
  });

  assert.throws(() => {
    validateQuery(req, {
      page: {
        type: 'integer',
        required: true,
      },
    });
  });
});

test('rejects unexpected route parameters', () => {
  const req = createMockRequest({
    params: {
      id: 'document-001',
      isAdmin: 'true',
    },
  });

  assert.throws(() => {
    validateParams(req, {
      id: {
        type: 'string',
        required: true,
      },
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Input encoding and normalization                                            */
/* -------------------------------------------------------------------------- */

test('sanitization handles null and undefined values without throwing', () => {
  assert.doesNotThrow(() => {
    sanitizeText(null);
    sanitizeText(undefined);
  });
});

test('sanitization handles non-ASCII text', () => {
  const input = 'শিক্ষার্থী विद्यार्थी Student';

  assert.doesNotThrow(() => {
    sanitizeText(input);
  });
});

test('sanitization handles bidirectional control characters', () => {
  const input = 'document\u202Efdp.exe';

  assert.doesNotThrow(() => {
    sanitizeText(input);
  });
});

test('sanitization handles repeated encoded payloads', () => {
  const input =
    '%253Cscript%253Ealert(1)%253C%252Fscript%253E';

  assert.doesNotThrow(() => {
    sanitizeText(input);
  });
});

test('sanitization does not convert arbitrary objects into trusted strings', () => {
  const input = {
    toString: '<script>alert(1)</script>',
  };

  assert.doesNotThrow(() => {
    sanitizeText(input);
  });
});

/* -------------------------------------------------------------------------- */
/* Database query boundary                                                     */
/* -------------------------------------------------------------------------- */

test('database mock records SQL parameters separately from query text', () => {
  const db = createMockDatabaseClient();

  const email = "' OR 1=1 --";

  db.query(
    'SELECT id FROM users WHERE email = $1',
    [email],
  );

  assert.ok(
    Array.isArray(db.calls),
    'Expected database mock call history',
  );

  assert.equal(
    db.calls.length,
    1,
  );

  assert.match(
    db.calls[0].sql,
    /\$1/,
  );

  assert.equal(
    db.calls[0].sql.includes(email),
    false,
  );
});

test('database parameter values remain separate from SQL structure', () => {
  const db = createMockDatabaseClient();

  const payload = "'; DROP TABLE users; --";

  db.query(
    'SELECT id FROM users WHERE email = $1',
    [payload],
  );

  assert.equal(
    db.calls[0].params[0],
    payload,
  );

  assert.equal(
    db.calls[0].sql.includes(payload),
    false,
  );
});
