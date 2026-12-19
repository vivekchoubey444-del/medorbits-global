/**
 * MedOrbits -- Test Helpers and Utilities
 * File: tests/helpers.js
 *
 * Purpose:
 *   Provide reusable factories and utilities for unit,
 *   integration, API, repository, and service tests.
 *
 * Compatibility:
 *   Node.js 22.19+
 *   ES Modules
 */

import {
  cloneMock,
  mockUser,
  mockAdmin,
  mockCollege,
  mockApplication,
  mockCourse,
  mockPagination,
} from './mocks.js';

/**
 * Generate a deterministic test identifier.
 *
 * @param {string} prefix
 * @param {string} suffix
 * @returns {string}
 */
export function createTestId(prefix = 'test', suffix = '001') {
  if (
    typeof prefix !== 'string' ||
    !/^[a-z][a-z0-9-]*$/i.test(prefix)
  ) {
    throw new TypeError('A valid test ID prefix is required.');
  }

  if (
    typeof suffix !== 'string' ||
    !/^[a-z0-9-]+$/i.test(suffix)
  ) {
    throw new TypeError('A valid test ID suffix is required.');
  }

  return `${prefix}-${suffix}`;
}

/**
 * Create a synthetic test user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMockUser(overrides = {}) {
  return {
    ...cloneMock(mockUser),
    ...overrides,
  };
}

/**
 * Create a synthetic administrator.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMockAdmin(overrides = {}) {
  return {
    ...cloneMock(mockAdmin),
    ...overrides,
  };
}

/**
 * Create a synthetic college.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMockCollege(overrides = {}) {
  return {
    ...cloneMock(mockCollege),
    ...overrides,
  };
}

/**
 * Create a synthetic admission application.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMockApplication(overrides = {}) {
  return {
    ...cloneMock(mockApplication),
    userId: 'test-user-001',
    collegeId: 'test-college-001',
    ...overrides,
  };
}

/**
 * Create a synthetic course.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMockCourse(overrides = {}) {
  return {
    ...cloneMock(mockCourse),
    ...overrides,
  };
}

/**
 * Create a pagination object.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMockPagination(overrides = {}) {
  return {
    ...cloneMock(mockPagination),
    ...overrides,
  };
}

/**
 * Create a mock request object.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMockRequest(overrides = {}) {
  return {
    method: 'GET',
    originalUrl: '/api/v1/test',
    path: '/api/v1/test',
    headers: {
      'content-type': 'application/json',
    },
    params: {},
    query: {},
    body: {},
    user: null,
    ...overrides,
  };
}

/**
 * Create a mock authenticated request.
 *
 * @param {object} userOverrides
 * @param {object} requestOverrides
 * @returns {object}
 */
export function createMockAuthenticatedRequest(
  userOverrides = {},
  requestOverrides = {},
) {
  return createMockRequest({
    ...requestOverrides,
    user: createMockUser(userOverrides),
  });
}

/**
 * Create a mock response object compatible with
 * common Express controller tests.
 *
 * @returns {object}
 */
export function createMockExpressResponse() {
  const response = {
    statusCode: 200,
    body: undefined,
    headers: {},
    locals: {},

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(payload) {
      this.body = payload;
      return this;
    },

    send(payload) {
      this.body = payload;
      return this;
    },

    set(name, value) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },

    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },

    getHeader(name) {
      return this.headers[name.toLowerCase()];
    },

    end(payload) {
      if (payload !== undefined) {
        this.body = payload;
      }

      return this;
    },
  };

  return response;
}

/**
 * Create a mock Express next callback.
 *
 * @returns {object}
 */
export function createMockNext() {
  const next = (error) => {
    next.called = true;
    next.error = error ?? null;
  };

  next.called = false;
  next.error = null;

  return next;
}

/**
 * Create a mock repository.
 *
 * @param {object} initialData
 * @returns {object}
 */
export function createMockRepository(initialData = {}) {
  const records = new Map(
    Object.entries(initialData),
  );

  return {
    async findById(id) {
      return records.get(String(id)) ?? null;
    },

    async findAll() {
      return [...records.values()];
    },

    async create(record) {
      if (!record || typeof record !== 'object') {
        throw new TypeError('A valid record is required.');
      }

      const id = String(
        record.id ?? createTestId('record', String(records.size + 1)),
      );

      if (records.has(id)) {
        throw new Error(`Record already exists: ${id}`);
      }

      const saved = {
        ...record,
        id,
      };

      records.set(id, saved);

      return { ...saved };
    },

    async update(id, updates) {
      const key = String(id);
      const existing = records.get(key);

      if (!existing) {
        return null;
      }

      const updated = {
        ...existing,
        ...updates,
        id: existing.id,
      };

      records.set(key, updated);

      return { ...updated };
    },

    async delete(id) {
      return records.delete(String(id));
    },

    clear() {
      records.clear();
    },

    get size() {
      return records.size;
    },
  };
}

/**
 * Create a predictable asynchronous test delay.
 *
 * @param {number} milliseconds
 * @returns {Promise<void>}
 */
export function delay(milliseconds = 0) {
  if (
    !Number.isFinite(milliseconds) ||
    milliseconds < 0
  ) {
    return Promise.reject(
      new TypeError('Delay must be a non-negative number.'),
    );
  }

  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

/**
 * Assert that a function throws an error.
 *
 * @param {Function} callback
 * @param {string|RegExp} [expected]
 * @returns {Error}
 */
export function captureError(callback, expected) {
  if (typeof callback !== 'function') {
    throw new TypeError('A callback function is required.');
  }

  let captured;

  try {
    callback();
  } catch (error) {
    captured = error;
  }

  if (!captured) {
    throw new Error('Expected the function to throw an error.');
  }

  if (
    typeof expected === 'string' &&
    !captured.message.includes(expected)
  ) {
    throw new Error(
      `Expected error containing "${expected}", received "${captured.message}".`,
    );
  }

  if (
    expected instanceof RegExp &&
    !expected.test(captured.message)
  ) {
    throw new Error(
      `Error message did not match ${expected}.`,
    );
  }

  return captured;
}

/**
 * Assert that an asynchronous function rejects.
 *
 * @param {Function} callback
 * @param {string|RegExp} [expected]
 * @returns {Promise<Error>}
 */
export async function captureAsyncError(callback, expected) {
  if (typeof callback !== 'function') {
    throw new TypeError('An asynchronous callback is required.');
  }

  let captured;

  try {
    await callback();
  } catch (error) {
    captured = error;
  }

  if (!captured) {
    throw new Error('Expected the asynchronous function to reject.');
  }

  if (
    typeof expected === 'string' &&
    !captured.message.includes(expected)
  ) {
    throw new Error(
      `Expected rejection containing "${expected}", received "${captured.message}".`,
    );
  }

  if (
    expected instanceof RegExp &&
    !expected.test(captured.message)
  ) {
    throw new Error(
      `Rejection message did not match ${expected}.`,
    );
  }

  return captured;
}

/**
 * Create a fresh copy of a fixture.
 *
 * @param {unknown} fixture
 * @returns {unknown}
 */
export function createFixture(fixture) {
  return cloneMock(fixture);
}

/**
 * Create a consistent ISO timestamp.
 *
 * @param {Date|string|number} [value]
 * @returns {string}
 */
export function createTestTimestamp(value = '2026-01-01T00:00:00.000Z') {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new TypeError('A valid date value is required.');
  }

  return date.toISOString();
}
