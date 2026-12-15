
/**
 * MedOrbits Global
 * File: /apps/tests/security/data-exposure.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-DATA-001
 *
 * Purpose:
 *   Detect accidental exposure of confidential information.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Coverage:
 *   - Password and credential redaction
 *   - API key and secret protection
 *   - Access and refresh token protection
 *   - Database credential protection
 *   - Personal information exposure
 *   - Error response sanitization
 *   - Stack trace exposure
 *   - Nested object redaction
 *   - Circular reference handling
 *   - Authentication object serialization
 *   - Log output sanitization
 *
 * Integration targets:
 *   /apps/api/_lib/security.js
 *   /apps/api/_lib/errors.js
 *   /apps/api/_lib/auth.js
 *
 * IMPORTANT:
 *   These tests enforce security requirements. They may expose
 *   deficiencies in existing implementations and are not a claim
 *   that the current modules already satisfy every requirement.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  redactSensitiveData,
} from '../../api/_lib/security.js';

import {
  normalizeError,
  sendError,
  errorHandler,
  AppError,
} from '../../api/_lib/errors.js';

import {
  createMockRequest,
  createMockResponse,
  createMockNext,
  createMockLogger,
} from '../unit/helpers/mocks.js';

import {
  captureConsole,
} from '../unit/helpers/test-utils.js';

import {
  createStudentUser,
  createAdminUser,
  createUserWithSensitiveFields,
  createSafeUserSnapshot,
} from '../unit/fixtures/users.js';

const ORIGINAL_NODE_ENV = process.env.NODE_ENV;

const SECRET_VALUES = Object.freeze([
  'Test-Only-Password-123!',
  'test-password-hash',
  'test-access-token',
  'test-refresh-token',
  'test-api-key',
  'test-private-key',
  'test-database-password',
  'test-webhook-secret',
  'test-mfa-secret',
  'test-reset-token',
  'sk_test_sensitive_123456',
  'Bearer sensitive-token-value',
]);

const SENSITIVE_KEYS = Object.freeze([
  'password',
  'password_hash',
  'passwordHash',
  'access_token',
  'accessToken',
  'refresh_token',
  'refreshToken',
  'api_key',
  'apiKey',
  'secret',
  'client_secret',
  'private_key',
  'authorization',
  'mfa_secret',
  'mfaSecret',
  'reset_token',
  'resetToken',
  'database_url',
  'DATABASE_URL',
]);

/**
 * Convert arbitrary values into a searchable representation.
 *
 * @param {unknown} value
 * @returns {string}
 */
function serialize(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Assert that no specified secret appears in serialized output.
 *
 * @param {unknown} value
 * @param {string[]} secrets
 */
function assertNoSecrets(value, secrets = SECRET_VALUES) {
  const output = serialize(value);

  for (const secret of secrets) {
    assert.equal(
      output.includes(secret),
      false,
      `Sensitive value was exposed: ${secret}`,
    );
  }
}

/**
 * Assert that sensitive object properties are absent.
 *
 * @param {object} value
 * @param {string[]} keys
 */
function assertNoSensitiveProperties(
  value,
  keys = SENSITIVE_KEYS,
) {
  assert.ok(
    value !== null && typeof value === 'object',
    'Expected an object',
  );

  const sensitive = new Set(
    keys.map((key) => key.toLowerCase()),
  );

  const visited = new WeakSet();

  function inspect(current, path = 'root') {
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

    for (const [key, nestedValue] of Object.entries(current)) {
      assert.equal(
        sensitive.has(key.toLowerCase()),
        false,
        `Sensitive property exposed at ${path}.${key}`,
      );

      inspect(nestedValue, `${path}.${key}`);
    }
  }

  inspect(value);
}

/**
 * Create a representative confidential data object.
 *
 * @returns {object}
 */
function createSensitiveData() {
  return {
    id: 'user-test-001',
    name: 'Test User',
    email: 'user@example.test',
    password: SECRET_VALUES[0],
    passwordHash: SECRET_VALUES[1],
    access_token: SECRET_VALUES[2],
    refresh_token: SECRET_VALUES[3],
    api_key: SECRET_VALUES[4],
    private_key: SECRET_VALUES[5],
    database_password: SECRET_VALUES[6],
    webhook_secret: SECRET_VALUES[7],
    mfa_secret: SECRET_VALUES[8],
    reset_token: SECRET_VALUES[9],
    nested: {
      credentials: {
        client_secret: SECRET_VALUES[10],
        authorization: SECRET_VALUES[11],
      },
    },
  };
}

/**
 * Capture an error response using the common response mock.
 *
 * @param {Error} error
 * @param {object} options
 * @returns {Promise<object>}
 */
async function captureErrorResponse(error, options = {}) {
  const req = createMockRequest({
    method: 'GET',
    url: '/api/security-test',
    headers: {
      'x-request-id': 'security-test-request-001',
    },
  });

  const res = createMockResponse();

  if (options.production !== undefined) {
    process.env.NODE_ENV = options.production
      ? 'production'
      : 'test';
  }

  sendError(res, error, req);

  return {
    req,
    res,
    body: res.body,
  };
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
/* Sensitive property redaction                                               */
/* -------------------------------------------------------------------------- */

test('redacts password fields', () => {
  const result = redactSensitiveData({
    username: 'test-user',
    password: SECRET_VALUES[0],
  });

  assertNoSecrets(result);
});

test('redacts password hash fields', () => {
  const result = redactSensitiveData({
    password_hash: SECRET_VALUES[1],
  });

  assertNoSecrets(result);
});

test('redacts access tokens', () => {
  const result = redactSensitiveData({
    access_token: SECRET_VALUES[2],
  });

  assertNoSecrets(result);
});

test('redacts refresh tokens', () => {
  const result = redactSensitiveData({
    refresh_token: SECRET_VALUES[3],
  });

  assertNoSecrets(result);
});

test('redacts API keys', () => {
  const result = redactSensitiveData({
    api_key: SECRET_VALUES[4],
  });

  assertNoSecrets(result);
});

test('redacts private keys', () => {
  const result = redactSensitiveData({
    private_key: SECRET_VALUES[5],
  });

  assertNoSecrets(result);
});

test('redacts nested credentials', () => {
  const result = redactSensitiveData(
    createSensitiveData(),
  );

  assertNoSecrets(result);
});

test('redacts case-insensitive sensitive property names', () => {
  const result = redactSensitiveData({
    PASSWORD: SECRET_VALUES[0],
    Access_Token: SECRET_VALUES[2],
    API_KEY: SECRET_VALUES[4],
    CLIENT_SECRET: SECRET_VALUES[10],
  });

  assertNoSecrets(result);
});

test('preserves non-sensitive fields during redaction', () => {
  const result = redactSensitiveData({
    id: 'user-test-001',
    name: 'Test User',
    email: 'user@example.test',
    password: SECRET_VALUES[0],
  });

  assert.equal(result.id, 'user-test-001');
  assert.equal(result.name, 'Test User');
  assert.equal(result.email, 'user@example.test');
});

test('redacts sensitive values inside arrays', () => {
  const result = redactSensitiveData([
    {
      username: 'student',
      password: SECRET_VALUES[0],
    },
    {
      username: 'admin',
      access_token: SECRET_VALUES[2],
    },
  ]);

  assertNoSecrets(result);
});

/* -------------------------------------------------------------------------- */
/* Sensitive string redaction                                                 */
/* -------------------------------------------------------------------------- */

test('does not expose bearer credentials in sanitized output', () => {
  const result = redactSensitiveData({
    headers: {
      authorization: SECRET_VALUES[11],
    },
  });

  assertNoSecrets(result);
});

test('does not expose webhook secrets', () => {
  const result = redactSensitiveData({
    webhook_secret: SECRET_VALUES[7],
  });

  assertNoSecrets(result);
});

test('does not expose database connection credentials', () => {
  const result = redactSensitiveData({
    DATABASE_URL:
      'postgresql://admin:test-database-password@localhost:5432/medorbits',
  });

  const output = serialize(result);

  assert.equal(
    output.includes('test-database-password'),
    false,
  );
});

test('does not expose private credentials nested in configuration', () => {
  const result = redactSensitiveData({
    config: {
      database: {
        password: SECRET_VALUES[6],
      },
      payments: {
        stripe: {
          secret_key: 'sk_test_sensitive_123456',
        },
      },
    },
  });

  assertNoSecrets(result);
});

/* -------------------------------------------------------------------------- */
/* Circular reference handling                                                */
/* -------------------------------------------------------------------------- */

test('redaction handles circular object references without throwing', () => {
  const value = {
    username: 'test-user',
    password: SECRET_VALUES[0],
  };

  value.self = value;

  assert.doesNotThrow(() => {
    redactSensitiveData(value);
  });
});

test('redaction handles circular arrays without throwing', () => {
  const value = [];

  value.push(value);
  value.push({
    password: SECRET_VALUES[0],
  });

  assert.doesNotThrow(() => {
    redactSensitiveData(value);
  });
});

/* -------------------------------------------------------------------------- */
/* Error normalization                                                        */
/* -------------------------------------------------------------------------- */

test('normalizes ordinary application errors', () => {
  const error = new Error('Internal application failure');

  const normalized = normalizeError(error);

  assert.ok(
    normalized && typeof normalized === 'object',
  );

  assertNoSecrets(normalized);
});

test('normalizes database errors without exposing credentials', () => {
  const error = new Error(
    'Connection failed: password=test-database-password',
  );

  error.code = 'ECONNREFUSED';

  const normalized = normalizeError(error);

  assertNoSecrets(normalized);
});

test('does not expose stack traces through normalized production errors', async () => {
  const error = new Error(
    'Sensitive internal failure',
  );

  error.stack =
    'Error: Sensitive internal failure\n' +
    'at /srv/medorbits/private/database.js:100:20';

  const originalEnvironment = process.env.NODE_ENV;

  try {
    process.env.NODE_ENV = 'production';

    const normalized = normalizeError(error);

    assert.equal(
      serialize(normalized).includes('/srv/medorbits/private/'),
      false,
    );
  } finally {
    if (originalEnvironment === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalEnvironment;
    }
  }
});

test('does not expose raw secrets through normalized errors', () => {
  const error = new Error(
    `Authentication failed: ${SECRET_VALUES[2]}`,
  );

  const normalized = normalizeError(error);

  assertNoSecrets(normalized);
});

/* -------------------------------------------------------------------------- */
/* API error responses                                                        */
/* -------------------------------------------------------------------------- */

test('error response does not expose password values', async () => {
  const error = new Error(
    `Invalid credentials: ${SECRET_VALUES[0]}`,
  );

  const { body } = await captureErrorResponse(error, {
    production: true,
  });

  assertNoSecrets(body);
});

test('error response does not expose access tokens', async () => {
  const error = new Error(
    `Invalid token: ${SECRET_VALUES[2]}`,
  );

  const { body } = await captureErrorResponse(error, {
    production: true,
  });

  assertNoSecrets(body);
});

test('error response does not expose database connection strings', async () => {
  const error = new Error(
    'Database error: postgresql://admin:test-database-password@db.example.test/app',
  );

  const { body } = await captureErrorResponse(error, {
    production: true,
  });

  assertNoSecrets(body);
});

test('error response does not expose filesystem paths', async () => {
  const error = new Error('Internal server error');

  error.stack =
    'Error: Internal server error\n' +
    'at /srv/medorbits/private/auth.js:100:10';

  const { body } = await captureErrorResponse(error, {
    production: true,
  });

  assert.equal(
    serialize(body).includes('/srv/medorbits/private/'),
    false,
  );
});

test('error response does not expose internal SQL statements', async () => {
  const error = new Error(
    'SELECT password_hash FROM users WHERE email = user@example.test',
  );

  const { body } = await captureErrorResponse(error, {
    production: true,
  });

  assert.equal(
    serialize(body).includes('password_hash'),
    false,
  );
});

test('operational application errors preserve safe public messages', async () => {
  const error = new AppError(
    'The requested resource was not found',
    {
      statusCode: 404,
      code: 'RESOURCE_NOT_FOUND',
      isOperational: true,
    },
  );

  const { body } = await captureErrorResponse(error, {
    production: true,
  });

  assert.ok(body);

  assert.equal(
    serialize(body).includes('RESOURCE_NOT_FOUND'),
    true,
  );

  assertNoSecrets(body);
});

/* -------------------------------------------------------------------------- */
/* Authentication object exposure                                             */
/* -------------------------------------------------------------------------- */

test('safe user snapshot does not expose passwords or tokens', () => {
  const user = createUserWithSensitiveFields({
    id: 'user-security-001',
  });

  const snapshot = createSafeUserSnapshot(user);

  assertNoSecrets(snapshot);
  assertNoSensitiveProperties(snapshot);
});

test('safe user snapshot preserves non-sensitive identity fields', () => {
  const user = createStudentUser({
    id: 'user-safe-001',
    email: 'student@example.test',
  });

  const snapshot = createSafeUserSnapshot(user);

  assert.equal(snapshot.id, 'user-safe-001');
  assert.equal(snapshot.email, 'student@example.test');
});

test('administrator snapshot does not expose authentication secrets', () => {
  const admin = createUserWithSensitiveFields({
    ...createAdminUser(),
  });

  const snapshot = createSafeUserSnapshot(admin);

  assertNoSecrets(snapshot);
  assertNoSensitiveProperties(snapshot);
});

/* -------------------------------------------------------------------------- */
/* Logging exposure                                                           */
/* -------------------------------------------------------------------------- */

test('redacted log data does not expose credentials', () => {
  const logger = createMockLogger();

  const sensitive = createSensitiveData();
  const safe = redactSensitiveData(sensitive);

  logger.info('User event', safe);

  assertNoSecrets(logger.entries);
});

test('error logs do not expose secrets when sanitized first', () => {
  const logger = createMockLogger();

  const error = {
    message: `Authentication failure: ${SECRET_VALUES[2]}`,
    password: SECRET_VALUES[0],
    requestId: 'request-security-001',
  };

  logger.error(
    'Authentication failure',
    redactSensitiveData(error),
  );

  assertNoSecrets(logger.entries);
});

test('captured console output can be checked for leaked credentials', async () => {
  const { logs } = await captureConsole(async () => {
    console.error(
      'Database failure',
      redactSensitiveData({
        password: SECRET_VALUES[0],
        database: 'medorbits_test',
      }),
    );
  });

  assertNoSecrets(logs);
});

test('error handler does not expose raw stack traces in production logs sent to clients', async () => {
  const error = new Error('Internal failure');

  error.stack =
    'Error: Internal failure\n' +
    'at /srv/medorbits/private/payment.js:90:15';

  const req = createMockRequest({
    method: 'POST',
    url: '/api/payment',
  });

  const res = createMockResponse();
  const next = createMockNext();

  const originalEnvironment = process.env.NODE_ENV;

  try {
    process.env.NODE_ENV = 'production';

    errorHandler(error, req, res, next);

    assert.equal(
      serialize(res.body).includes('/srv/medorbits/private/'),
      false,
    );
  } finally {
    if (originalEnvironment === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalEnvironment;
    }
  }
});

/* -------------------------------------------------------------------------- */
/* Request and response data exposure                                          */
/* -------------------------------------------------------------------------- */

test('sensitive request headers are removed by redaction', () => {
  const req = createMockRequest({
    headers: {
      authorization: `Bearer ${SECRET_VALUES[2]}`,
      cookie: 'session=test-private-session',
      'content-type': 'application/json',
    },
  });

  const sanitized = redactSensitiveData(req.headers);

  assertNoSecrets(sanitized);

  assert.equal(
    serialize(sanitized).includes('test-private-session'),
    false,
  );
});

test('request body credentials are redacted before logging', () => {
  const req = createMockRequest({
    body: {
      email: 'student@example.test',
      password: SECRET_VALUES[0],
      refresh_token: SECRET_VALUES[3],
    },
  });

  const sanitized = redactSensitiveData(req.body);

  assertNoSecrets(sanitized);
});

test('response payload does not include internal credential fields', () => {
  const response = {
    success: true,
    data: {
      id: 'user-security-001',
      email: 'student@example.test',
      password: SECRET_VALUES[0],
      access_token: SECRET_VALUES[2],
    },
  };

  const sanitized = redactSensitiveData(response);

  assertNoSecrets(sanitized);
});

/* -------------------------------------------------------------------------- */
/* Malformed and adversarial data                                             */
/* -------------------------------------------------------------------------- */

test('redaction handles null values', () => {
  assert.doesNotThrow(() => {
    redactSensitiveData(null);
  });
});

test('redaction handles undefined values', () => {
  assert.doesNotThrow(() => {
    redactSensitiveData(undefined);
  });
});

test('redaction handles primitive strings', () => {
  assert.doesNotThrow(() => {
    redactSensitiveData('ordinary test string');
  });
});

test('redaction handles deeply nested objects', () => {
  const value = {
    level1: {
      level2: {
        level3: {
          level4: {
            password: SECRET_VALUES[0],
          },
        },
      },
    },
  };

  const result = redactSensitiveData(value);

  assertNoSecrets(result);
});

test('redaction does not mutate the original input', () => {
  const original = {
    id: 'user-001',
    password: SECRET_VALUES[0],
  };

  const originalPassword = original.password;

  redactSensitiveData(original);

  assert.equal(original.password, originalPassword);
});

test('redaction handles arrays containing null and undefined values', () => {
  const result = redactSensitiveData([
    null,
    undefined,
    {
      password: SECRET_VALUES[0],
    },
  ]);

  assertNoSecrets(result);
});

/* -------------------------------------------------------------------------- */
/* Data exposure regression                                                   */
/* -------------------------------------------------------------------------- */

test('sensitive property names are consistently recognized', () => {
  const value = Object.fromEntries(
    SENSITIVE_KEYS.map((key, index) => [
      key,
      `sensitive-value-${index}`,
    ]),
  );

  const result = redactSensitiveData(value);

  for (const secret of Object.values(value)) {
    assert.equal(
      serialize(result).includes(secret),
      false,
      'Sensitive value must not remain in sanitized output',
    );
  }
});

test('sanitized output retains useful operational metadata', () => {
  const result = redactSensitiveData({
    requestId: 'request-001',
    statusCode: 500,
    method: 'POST',
    path: '/api/payment',
    password: SECRET_VALUES[0],
  });

  assert.equal(result.requestId, 'request-001');
  assert.equal(result.statusCode, 500);
  assert.equal(result.method, 'POST');
  assert.equal(result.path, '/api/payment');

  assertNoSecrets(result);
});
