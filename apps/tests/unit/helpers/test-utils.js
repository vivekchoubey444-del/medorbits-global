
/**
 * MedOrbits Global
 * File: /apps/tests/unit/helpers/test-utils.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Shared test lifecycle, environment, fixture, cleanup,
 *   and asynchronous execution utilities.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in modules only.
 */

import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';

/**
 * Test environment defaults.
 */
export const TEST_ENV_DEFAULTS = Object.freeze({
  NODE_ENV: 'test',
  APP_ENV: 'test',
  LOG_LEVEL: 'silent',
  CORS_ALLOWED_ORIGINS: 'https://medorbits.in',
});

/**
 * Generate a unique test identifier.
 *
 * @param {string} [prefix]
 * @returns {string}
 */
export function createTestId(prefix = 'test') {
  return `${prefix}_${randomUUID()}`;
}

/**
 * Generate a unique test email address.
 *
 * @param {string} [prefix]
 * @returns {string}
 */
export function createTestEmail(prefix = 'user') {
  const normalizedPrefix = String(prefix)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .slice(0, 40) || 'user';

  return `${normalizedPrefix}.${randomUUID()}@example.test`;
}

/**
 * Generate a unique test reference.
 *
 * @param {string} [prefix]
 * @returns {string}
 */
export function createTestReference(prefix = 'MO-TEST') {
  return `${prefix}-${randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`;
}

/**
 * Create a test user fixture.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createTestUser(overrides = {}) {
  const id = overrides.id ?? createTestId('user');

  return {
    id,
    userId: id,
    name: 'Test Student',
    email: createTestEmail('student'),
    role: 'student',
    status: 'active',
    emailVerified: true,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Create a test tenant fixture.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createTestTenant(overrides = {}) {
  return {
    id: createTestId('tenant'),
    name: 'MedOrbits Test Tenant',
    status: 'active',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Create a test contact fixture.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createTestContact(overrides = {}) {
  return {
    name: 'Test Contact',
    email: createTestEmail('contact'),
    phone: '+919876543210',
    subject: 'Unit test enquiry',
    message: 'This is a test contact message.',
    ...overrides,
  };
}

/**
 * Create a test lead fixture.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createTestLead(overrides = {}) {
  return {
    name: 'Test Applicant',
    email: createTestEmail('lead'),
    phone: '+919876543210',
    course: 'MBBS',
    qualification: '12th',
    city: 'Noida',
    state: 'Uttar Pradesh',
    source: 'unit-test',
    message: 'Test admission enquiry.',
    consent: true,
    ...overrides,
  };
}

/**
 * Create a test payment fixture.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createTestPayment(overrides = {}) {
  return {
    id: createTestId('payment'),
    reference: createTestReference(),
    userId: createTestId('user'),
    provider: 'stripe',
    amount: 150000,
    currency: 'INR',
    status: 'pending',
    idempotencyKey: createTestId('idem'),
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Create a test document fixture.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createTestDocument(overrides = {}) {
  return {
    id: createTestId('document'),
    ownerId: createTestId('user'),
    tenantId: null,
    filename: 'test-document.pdf',
    mimeType: 'application/pdf',
    size: 1024,
    storageKey: `test/${randomUUID()}/document.pdf`,
    status: 'active',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Create a test environment by merging defaults and overrides.
 *
 * This function does not modify process.env.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createTestEnvironment(overrides = {}) {
  return {
    ...TEST_ENV_DEFAULTS,
    ...overrides,
  };
}

/**
 * Temporarily set environment variables.
 *
 * Original values are restored even when the callback rejects.
 *
 * @template T
 * @param {Record<string, string|undefined|null>} variables
 * @param {() => T|Promise<T>} callback
 * @returns {Promise<T>}
 */
export async function withEnvironment(variables, callback) {
  if (!variables || typeof variables !== 'object') {
    throw new TypeError('Environment variables must be an object');
  }

  if (typeof callback !== 'function') {
    throw new TypeError('Environment callback must be a function');
  }

  const originalValues = new Map();

  for (const [key, value] of Object.entries(variables)) {
    originalValues.set(key, process.env[key]);

    if (value === undefined || value === null) {
      delete process.env[key];
    } else {
      process.env[key] = String(value);
    }
  }

  try {
    return await callback();
  } finally {
    for (const [key, originalValue] of originalValues) {
      if (originalValue === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalValue;
      }
    }
  }
}

/**
 * Register cleanup callbacks for a test.
 *
 * Callbacks execute in reverse registration order.
 *
 * @param {object} context
 * @returns {{
 *   add: Function,
 *   run: Function,
 *   size: Function
 * }}
 */
export function createCleanupRegistry(context = {}) {
  const callbacks = [];
  let executed = false;

  function add(callback) {
    if (typeof callback !== 'function') {
      throw new TypeError('Cleanup callback must be a function');
    }

    if (executed) {
      throw new Error('Cleanup registry has already executed');
    }

    callbacks.push(callback);
  }

  async function run() {
    if (executed) {
      return [];
    }

    executed = true;

    const errors = [];

    while (callbacks.length > 0) {
      const callback = callbacks.pop();

      try {
        await callback(context);
      } catch (error) {
        errors.push(error);
      }
    }

    return errors;
  }

  return {
    add,
    run,
    size: () => callbacks.length,
  };
}

/**
 * Register cleanup with Node.js test context.
 *
 * @param {object} context
 * @returns {Function}
 */
export function registerCleanup(context) {
  if (!context || typeof context.after !== 'function') {
    throw new TypeError('A Node.js test context is required');
  }

  const registry = createCleanupRegistry(context);

  context.after(async () => {
    const errors = await registry.run();

    if (errors.length > 0) {
      throw new AggregateError(
        errors,
        'One or more test cleanup operations failed',
      );
    }
  });

  return registry.add;
}

/**
 * Execute an operation with a timeout.
 *
 * The timeout rejects the returned promise. It does not forcibly
 * terminate the underlying operation.
 *
 * @template T
 * @param {Promise<T>|(() => Promise<T>)} operation
 * @param {number} [timeoutMs]
 * @param {string} [message]
 * @returns {Promise<T>}
 */
export async function withTimeout(
  operation,
  timeoutMs = 5000,
  message = 'Test operation timed out',
) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError('timeoutMs must be a positive finite number');
  }

  const promise =
    typeof operation === 'function'
      ? Promise.resolve().then(operation)
      : Promise.resolve(operation);

  let timeoutHandle;

  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new Error(message));
        }, timeoutMs);

        timeoutHandle.unref?.();
      }),
    ]);
  } finally {
    clearTimeout(timeoutHandle);
  }
}

/**
 * Create a temporary directory for a test.
 *
 * The returned cleanup function removes the directory recursively.
 *
 * @param {string} [prefix]
 * @returns {Promise<{path:string,cleanup:Function}>}
 */
export async function createTemporaryDirectory(prefix = 'medorbits-test-') {
  const path = await mkdtemp(join(tmpdir(), prefix));

  let cleaned = false;

  async function cleanup() {
    if (cleaned) {
      return;
    }

    cleaned = true;

    await rm(path, {
      recursive: true,
      force: true,
    });
  }

  return {
    path,
    cleanup,
  };
}

/**
 * Run an operation and always execute cleanup.
 *
 * Cleanup errors are preserved. If both the operation and cleanup fail,
 * an AggregateError reports both failures.
 *
 * @template T
 * @param {() => Promise<T>|T} operation
 * @param {() => Promise<void>|void} cleanup
 * @returns {Promise<T>}
 */
export async function withCleanup(operation, cleanup) {
  if (typeof operation !== 'function') {
    throw new TypeError('Operation must be a function');
  }

  if (typeof cleanup !== 'function') {
    throw new TypeError('Cleanup must be a function');
  }

  let result;
  let operationError;

  try {
    result = await operation();
  } catch (error) {
    operationError = error;
  }

  try {
    await cleanup();
  } catch (cleanupError) {
    if (operationError) {
      throw new AggregateError(
        [operationError, cleanupError],
        'Operation and cleanup both failed',
      );
    }

    throw cleanupError;
  }

  if (operationError) {
    throw operationError;
  }

  return result;
}

/**
 * Run an operation repeatedly.
 *
 * @param {number} count
 * @param {(index:number) => Promise<unknown>|unknown} operation
 * @returns {Promise<unknown[]>}
 */
export async function repeatAsync(count, operation) {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError('count must be a non-negative integer');
  }

  if (typeof operation !== 'function') {
    throw new TypeError('operation must be a function');
  }

  const results = [];

  for (let index = 0; index < count; index += 1) {
    results.push(await operation(index));
  }

  return results;
}

/**
 * Run an operation concurrently a specified number of times.
 *
 * @param {number} count
 * @param {(index:number) => Promise<unknown>|unknown} operation
 * @returns {Promise<unknown[]>}
 */
export async function repeatConcurrent(count, operation) {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError('count must be a non-negative integer');
  }

  if (typeof operation !== 'function') {
    throw new TypeError('operation must be a function');
  }

  return Promise.all(
    Array.from({ length: count }, (_, index) => operation(index)),
  );
}

/**
 * Create a promise that resolves on the next event-loop turn.
 *
 * @returns {Promise<void>}
 */
export function nextTick() {
  return new Promise((resolve) => setImmediate(resolve));
}

/**
 * Create a deterministic date fixture.
 *
 * @param {string|number|Date} [value]
 * @returns {Date}
 */
export function createTestDate(value = '2026-01-01T00:00:00.000Z') {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    throw new RangeError('Invalid test date');
  }

  return date;
}

/**
 * Freeze the current system time for a callback.
 *
 * This changes global Date and should only be used in isolated tests.
 *
 * @template T
 * @param {string|number|Date} value
 * @param {() => T|Promise<T>} callback
 * @returns {Promise<T>}
 */
export async function withFixedTime(value, callback) {
  if (typeof callback !== 'function') {
    throw new TypeError('Callback must be a function');
  }

  const fixedTime = createTestDate(value).getTime();
  const OriginalDate = globalThis.Date;

  class MockDate extends OriginalDate {
    constructor(...args) {
      if (args.length === 0) {
        super(fixedTime);
      } else {
        super(...args);
      }
    }

    static now() {
      return fixedTime;
    }
  }

  globalThis.Date = MockDate;

  try {
    return await callback();
  } finally {
    globalThis.Date = OriginalDate;
  }
}

/**
 * Capture console output during an operation.
 *
 * All original console methods are restored in finally.
 *
 * @template T
 * @param {() => T|Promise<T>} callback
 * @returns {Promise<{result:T,logs:object[]}>}
 */
export async function captureConsole(callback) {
  if (typeof callback !== 'function') {
    throw new TypeError('Callback must be a function');
  }

  const methods = ['debug', 'info', 'log', 'warn', 'error'];
  const originalMethods = new Map();
  const logs = [];

  for (const method of methods) {
    originalMethods.set(method, console[method]);

    console[method] = (...args) => {
      logs.push({
        level: method,
        args,
      });
    };
  }

  try {
    const result = await callback();

    return {
      result,
      logs,
    };
  } finally {
    for (const [method, original] of originalMethods) {
      console[method] = original;
    }
  }
}

/**
 * Build a test fixture with a unique identifier.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createTestFixture(overrides = {}) {
  return {
    id: createTestId(),
    reference: createTestReference(),
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}
