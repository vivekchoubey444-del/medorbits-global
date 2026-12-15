
/**
 * MedOrbits Global
 * File: /apps/tests/unit/helpers/mocks.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Reusable mocks and test doubles for unit tests.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in modules only.
 */

import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';

/**
 * Create a mock HTTP request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMockRequest(overrides = {}) {
  const headers = {
    'content-type': 'application/json',
    'user-agent': 'MedOrbits-Unit-Test',
    ...overrides.headers,
  };

  const request = {
    method: 'GET',
    url: '/',
    originalUrl: '/',
    path: '/',
    headers,
    body: {},
    query: {},
    params: {},
    cookies: {},
    socket: {
      remoteAddress: '127.0.0.1',
    },
    ip: '127.0.0.1',
    get(name) {
      return this.headers[String(name).toLowerCase()];
    },
    header(name) {
      return this.get(name);
    },
    ...overrides,
  };

  request.headers = {
    ...headers,
    ...(overrides.headers ?? {}),
  };

  return request;
}

/**
 * Create a mock HTTP response.
 *
 * Supports common Express-style and Node-style response methods.
 *
 * @returns {object}
 */
export function createMockResponse() {
  const response = {
    statusCode: 200,
    headers: {},
    body: undefined,
    finished: false,
    writableEnded: false,
    headersSent: false,

    status(code) {
      this.statusCode = code;
      return this;
    },

    setHeader(name, value) {
      this.headers[String(name).toLowerCase()] = value;
      return this;
    },

    getHeader(name) {
      return this.headers[String(name).toLowerCase()];
    },

    removeHeader(name) {
      delete this.headers[String(name).toLowerCase()];
      return this;
    },

    getHeaders() {
      return { ...this.headers };
    },

    json(payload) {
      this.body = payload;
      this.headers['content-type'] ??= 'application/json; charset=utf-8';
      this.finished = true;
      this.writableEnded = true;
      this.headersSent = true;
      return this;
    },

    send(payload) {
      this.body = payload;
      this.finished = true;
      this.writableEnded = true;
      this.headersSent = true;
      return this;
    },

    end(payload) {
      if (payload !== undefined) {
        this.body = payload;
      }

      this.finished = true;
      this.writableEnded = true;
      this.headersSent = true;
      return this;
    },

    writeHead(code, headers = {}) {
      this.statusCode = code;

      for (const [name, value] of Object.entries(headers)) {
        this.setHeader(name, value);
      }

      this.headersSent = true;
      return this;
    },

    write(payload) {
      this.body = (this.body ?? '') + String(payload);
      return true;
    },

    sendStatus(code) {
      this.statusCode = code;
      this.body = String(code);
      this.finished = true;
      this.writableEnded = true;
      this.headersSent = true;
      return this;
    },

    clear() {
      this.statusCode = 200;
      this.headers = {};
      this.body = undefined;
      this.finished = false;
      this.writableEnded = false;
      this.headersSent = false;
      return this;
    },
  };

  return response;
}

/**
 * Create a mock middleware next callback.
 *
 * @returns {Function & {called:boolean,error:unknown,calls:number}}
 */
export function createMockNext() {
  const next = (error) => {
    next.called = true;
    next.calls += 1;
    next.error = error;
  };

  next.called = false;
  next.calls = 0;
  next.error = undefined;

  return next;
}

/**
 * Create a mock PostgreSQL client.
 *
 * @param {object} options
 * @returns {object}
 */
export function createMockDatabaseClient({
  queryResult = { rows: [], rowCount: 0 },
  queryHandler,
  releaseHandler,
} = {}) {
  const calls = [];
  let released = false;

  return {
    calls,

    get released() {
      return released;
    },

    async query(text, values = []) {
      calls.push({ text, values });

      if (queryHandler) {
        return queryHandler(text, values, calls.length);
      }

      return structuredClone(queryResult);
    },

    release() {
      released = true;
      releaseHandler?.();
    },
  };
}

/**
 * Create a mock PostgreSQL pool.
 *
 * @param {object} options
 * @returns {object}
 */
export function createMockDatabasePool({
  queryResult = { rows: [], rowCount: 0 },
  queryHandler,
  client,
  connectError,
  queryError,
  endError,
} = {}) {
  const calls = [];
  let ended = false;

  const databaseClient =
    client ??
    createMockDatabaseClient({
      queryResult,
      queryHandler,
    });

  const pool = {
    calls,
    options: {},

    totalCount: 1,
    idleCount: 1,
    waitingCount: 0,

    get ended() {
      return ended;
    },

    async query(text, values = []) {
      calls.push({ method: 'query', text, values });

      if (queryError) {
        throw queryError;
      }

      if (queryHandler) {
        return queryHandler(text, values, calls.length);
      }

      return structuredClone(queryResult);
    },

    async connect() {
      calls.push({ method: 'connect' });

      if (connectError) {
        throw connectError;
      }

      return databaseClient;
    },

    async end() {
      calls.push({ method: 'end' });

      if (endError) {
        throw endError;
      }

      ended = true;
    },

    async healthCheck() {
      try {
        await this.query('SELECT 1');
        return true;
      } catch {
        return false;
      }
    },
  };

  return pool;
}

/**
 * Create a mock authentication adapter.
 *
 * @param {object} options
 * @returns {object}
 */
export function createMockAuthAdapter({
  principal = {
    id: 'test-user-001',
    userId: 'test-user-001',
    email: 'student@example.com',
    role: 'student',
    status: 'active',
  },
  claims = {
    sub: 'test-user-001',
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
  },
  verifyError,
  loadError,
} = {}) {
  const calls = {
    verifyAccessToken: [],
    loadPrincipal: [],
  };

  return {
    calls,

    async verifyAccessToken(token) {
      calls.verifyAccessToken.push(token);

      if (verifyError) {
        throw verifyError;
      }

      return structuredClone(claims);
    },

    async loadPrincipal(subject) {
      calls.loadPrincipal.push(subject);

      if (loadError) {
        throw loadError;
      }

      if (!principal) {
        return null;
      }

      return structuredClone({
        ...principal,
        id: principal.id ?? subject,
        userId: principal.userId ?? subject,
      });
    },
  };
}

/**
 * Create a mock payment provider.
 *
 * @param {object} options
 * @returns {object}
 */
export function createMockPaymentProvider({
  providerPaymentId = `pay_${randomUUID()}`,
  checkoutUrl = 'https://payments.example.test/checkout/session',
  expiresAt,
  createError,
  verifyResult = true,
  verifyError,
} = {}) {
  const calls = {
    createCheckout: [],
    verifyWebhook: [],
  };

  return {
    calls,

    async createCheckout(payload) {
      calls.createCheckout.push(structuredClone(payload));

      if (createError) {
        throw createError;
      }

      return {
        providerPaymentId,
        checkoutUrl,
        ...(expiresAt ? { expiresAt } : {}),
      };
    },

    async verifyWebhook(payload) {
      calls.verifyWebhook.push(payload);

      if (verifyError) {
        throw verifyError;
      }

      return verifyResult;
    },
  };
}

/**
 * Create a mock document storage adapter.
 *
 * @param {object} options
 * @returns {object}
 */
export function createMockStorageAdapter({
  downloadUrl = 'https://storage.example.test/download/document',
  uploadResult,
  createUrlError,
  uploadError,
  deleteError,
} = {}) {
  const calls = {
    createSignedDownloadUrl: [],
    upload: [],
    delete: [],
  };

  return {
    calls,

    async createSignedDownloadUrl(document, options = {}) {
      calls.createSignedDownloadUrl.push({
        document: structuredClone(document),
        options: structuredClone(options),
      });

      if (createUrlError) {
        throw createUrlError;
      }

      return downloadUrl;
    },

    async upload(file, options = {}) {
      calls.upload.push({ file, options });

      if (uploadError) {
        throw uploadError;
      }

      return (
        uploadResult ?? {
          key: `test/${randomUUID()}`,
          size: file?.size ?? 0,
        }
      );
    },

    async delete(key) {
      calls.delete.push(key);

      if (deleteError) {
        throw deleteError;
      }

      return { deleted: true };
    },
  };
}

/**
 * Create a mock logger.
 *
 * @returns {object}
 */
export function createMockLogger() {
  const entries = [];

  function record(level, args) {
    entries.push({
      level,
      args: [...args],
      timestamp: new Date().toISOString(),
    });
  }

  return {
    entries,

    debug(...args) {
      record('debug', args);
    },

    info(...args) {
      record('info', args);
    },

    warn(...args) {
      record('warn', args);
    },

    error(...args) {
      record('error', args);
    },

    clear() {
      entries.length = 0;
    },

    getEntries(level) {
      return level
        ? entries.filter((entry) => entry.level === level)
        : [...entries];
    },
  };
}

/**
 * Create a mock event emitter.
 *
 * @returns {EventEmitter}
 */
export function createMockEventEmitter() {
  return new EventEmitter();
}

/**
 * Create a mock readable request stream.
 *
 * @param {string|Buffer|object} payload
 * @returns {Readable}
 */
export function createMockReadableRequest(payload = '') {
  let body = payload;

  if (
    body !== null &&
    typeof body === 'object' &&
    !Buffer.isBuffer(body)
  ) {
    body = JSON.stringify(body);
  }

  const stream = Readable.from([
    Buffer.isBuffer(body) ? body : Buffer.from(String(body)),
  ]);

  stream.method = 'POST';
  stream.url = '/';
  stream.headers = {
    'content-type': 'application/json',
  };

  return stream;
}

/**
 * Create a mock environment object.
 *
 * Does not mutate process.env.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMockEnvironment(overrides = {}) {
  return {
    NODE_ENV: 'test',
    APP_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: 'postgresql://test:test@localhost:5432/medorbits_test',
    CORS_ALLOWED_ORIGINS: 'https://medorbits.in',
    ...overrides,
  };
}

/**
 * Create a mock HTTP server request/response pair.
 *
 * @param {object} requestOverrides
 * @returns {{req: object, res: object}}
 */
export function createMockHttpContext(requestOverrides = {}) {
  return {
    req: createMockRequest(requestOverrides),
    res: createMockResponse(),
  };
}

/**
 * Create a controllable deferred promise.
 *
 * @returns {{
 *   promise: Promise<unknown>,
 *   resolve: Function,
 *   reject: Function
 * }}
 */
export function createDeferredPromise() {
  let resolve;
  let reject;

  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return {
    promise,
    resolve,
    reject,
  };
}

/**
 * Create a reusable error for failure-path tests.
 *
 * @param {string} message
 * @param {object} options
 * @returns {Error}
 */
export function createMockError(
  message = 'Mock operation failed',
  {
    name = 'Error',
    code,
    statusCode,
    cause,
  } = {},
) {
  const error = new Error(message, { cause });

  error.name = name;

  if (code !== undefined) {
    error.code = code;
  }

  if (statusCode !== undefined) {
    error.statusCode = statusCode;
  }

  return error;
}

/**
 * Create a mock database query result.
 *
 * @param {object} options
 * @returns {object}
 */
export function createMockQueryResult({
  rows = [],
  rowCount = rows.length,
  command = 'SELECT',
  fields = [],
} = {}) {
  return {
    rows: structuredClone(rows),
    rowCount,
    command,
    fields,
  };
}

/**
 * Create a mock authenticated request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMockAuthenticatedRequest(overrides = {}) {
  const user = {
    id: 'test-user-001',
    userId: 'test-user-001',
    email: 'student@example.com',
    role: 'student',
    status: 'active',
    ...overrides.user,
  };

  return createMockRequest({
    ...overrides,
    auth: {
      userId: user.userId ?? user.id,
      tenantId: overrides.tenantId ?? null,
      roles: [user.role],
      permissions: [],
      ...overrides.auth,
    },
    user,
  });
}

/**
 * Reset a mock object containing call arrays.
 *
 * Only clears arrays directly owned by the object.
 *
 * @param {object} mock
 * @returns {void}
 */
export function resetMockCalls(mock) {
  if (!mock || typeof mock !== 'object') {
    throw new TypeError('Expected a mock object');
  }

  for (const value of Object.values(mock)) {
    if (Array.isArray(value)) {
      value.length = 0;
    }
  }
}
