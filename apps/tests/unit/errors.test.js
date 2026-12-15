/**
 * MedOrbits Global
 * File: /apps/tests/unit/errors.test.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Unit tests for the centralized API error-handling module.
 *
 * Test runner:
 *   node --test apps/tests/unit/errors.test.js
 *
 * Requirements:
 *   Node.js >=22
 *   No external services required.
 */

import {
  describe,
  it,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
  InternalServerError,
  normalizeError,
  getRequestId,
  sendError,
  errorHandler,
  asyncHandler,
  sendSuccess,
} from '../../api/_lib/errors.js';

/* -------------------------------------------------------------------------- */
/* Test utilities                                                             */
/* -------------------------------------------------------------------------- */

function createResponse() {
  const response = {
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

    getHeader(name) {
      return this.headers[name.toLowerCase()];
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

    writeHead(code, headers = {}) {
      this.statusCode = code;

      for (const [name, value] of Object.entries(headers)) {
        this.setHeader(name, value);
      }

      return this;
    },
  };

  return response;
}

function createRequest(overrides = {}) {
  return {
    method: 'GET',
    url: '/api/test',
    originalUrl: '/api/test',
    headers: {},
    ...overrides,
  };
}

function captureConsoleError(callback) {
  const original = console.error;
  const calls = [];

  console.error = (...args) => {
    calls.push(args);
  };

  return Promise.resolve()
    .then(callback)
    .finally(() => {
      console.error = original;
    })
    .then((result) => ({
      result,
      calls,
    }));
}

/* -------------------------------------------------------------------------- */
/* AppError                                                                   */
/* -------------------------------------------------------------------------- */

describe('AppError', () => {
  it('creates an application error', () => {
    const error = new AppError('Something went wrong', 400);

    assert.ok(error instanceof Error);
    assert.ok(error instanceof AppError);
    assert.equal(error.message, 'Something went wrong');
    assert.equal(error.statusCode, 400);
  });

  it('preserves the error name', () => {
    const error = new AppError('Failure', 500);

    assert.equal(error.name, 'AppError');
  });

  it('supports an error code', () => {
    const error = new AppError('Invalid request', 400, {
      code: 'INVALID_REQUEST',
    });

    assert.equal(error.code, 'INVALID_REQUEST');
  });

  it('supports structured details', () => {
    const details = {
      field: 'email',
      reason: 'Invalid format',
    };

    const error = new AppError('Validation failed', 422, {
      details,
    });

    assert.deepEqual(error.details, details);
  });

  it('supports an error cause', () => {
    const cause = new Error('Database connection failed');

    const error = new AppError('Request failed', 500, {
      cause,
    });

    assert.equal(error.cause, cause);
  });

  it('supports explicit operational error metadata', () => {
    const error = new AppError('Not found', 404, {
      isOperational: true,
    });

    assert.equal(error.isOperational, true);
  });

  it('supports custom status codes', () => {
    const error = new AppError('Unavailable', 503);

    assert.equal(error.statusCode, 503);
  });

  it('captures a stack trace', () => {
    const error = new AppError('Stack test', 500);

    assert.equal(typeof error.stack, 'string');
    assert.ok(error.stack.length > 0);
  });
});

/* -------------------------------------------------------------------------- */
/* Specialized HTTP errors                                                   */
/* -------------------------------------------------------------------------- */

describe('Specialized HTTP errors', () => {
  it('creates a bad request error', () => {
    const error = new BadRequestError('Invalid input');

    assert.equal(error.statusCode, 400);
  });

  it('creates an unauthorized error', () => {
    const error = new UnauthorizedError('Authentication required');

    assert.equal(error.statusCode, 401);
  });

  it('creates a forbidden error', () => {
    const error = new ForbiddenError('Access denied');

    assert.equal(error.statusCode, 403);
  });

  it('creates a not found error', () => {
    const error = new NotFoundError('Resource not found');

    assert.equal(error.statusCode, 404);
  });

  it('creates a conflict error', () => {
    const error = new ConflictError('Duplicate resource');

    assert.equal(error.statusCode, 409);
  });

  it('creates a validation error', () => {
    const error = new ValidationError('Invalid fields');

    assert.equal(error.statusCode, 422);
  });

  it('creates an internal server error', () => {
    const error = new InternalServerError('Internal failure');

    assert.equal(error.statusCode, 500);
  });

  it('preserves specialized error names', () => {
    assert.equal(new BadRequestError().name, 'BadRequestError');
    assert.equal(new UnauthorizedError().name, 'UnauthorizedError');
    assert.equal(new ForbiddenError().name, 'ForbiddenError');
    assert.equal(new NotFoundError().name, 'NotFoundError');
    assert.equal(new ConflictError().name, 'ConflictError');
    assert.equal(new ValidationError().name, 'ValidationError');
    assert.equal(new InternalServerError().name, 'InternalServerError');
  });

  it('preserves custom error messages', () => {
    const error = new NotFoundError('Student record not found');

    assert.equal(error.message, 'Student record not found');
  });
});

/* -------------------------------------------------------------------------- */
/* Error normalization                                                        */
/* -------------------------------------------------------------------------- */

describe('normalizeError', () => {
  it('preserves an AppError instance', () => {
    const original = new NotFoundError('Missing resource');

    const normalized = normalizeError(original);

    assert.equal(normalized, original);
  });

  it('normalizes an ordinary Error', () => {
    const normalized = normalizeError(
      new Error('Unexpected failure'),
    );

    assert.ok(normalized instanceof Error);
    assert.equal(normalized.statusCode, 500);
  });

  it('normalizes a string error', () => {
    const normalized = normalizeError('Something failed');

    assert.ok(normalized instanceof Error);
    assert.equal(normalized.statusCode, 500);
  });

  it('handles an undefined error', () => {
    const normalized = normalizeError(undefined);

    assert.ok(normalized instanceof Error);
    assert.equal(normalized.statusCode, 500);
  });

  it('handles a null error', () => {
    const normalized = normalizeError(null);

    assert.ok(normalized instanceof Error);
    assert.equal(normalized.statusCode, 500);
  });

  it('does not expose arbitrary object properties as trusted HTTP status codes', () => {
    const normalized = normalizeError({
      message: 'Forged error',
      statusCode: 200,
    });

    assert.equal(normalized.statusCode, 500);
  });

  it('does not turn an unknown error into a successful response', () => {
    const normalized = normalizeError({
      message: 'Invalid status',
      statusCode: 200,
    });

    assert.ok(normalized.statusCode >= 400);
  });
});

/* -------------------------------------------------------------------------- */
/* Request ID                                                                 */
/* -------------------------------------------------------------------------- */

describe('getRequestId', () => {
  it('returns an existing request ID', () => {
    const request = createRequest({
      id: 'request-123',
    });

    assert.equal(getRequestId(request), 'request-123');
  });

  it('supports a request ID in request context', () => {
    const request = createRequest({
      requestId: 'request-context-123',
    });

    assert.equal(getRequestId(request), 'request-context-123');
  });

  it('supports a request ID header', () => {
    const request = createRequest({
      headers: {
        'x-request-id': 'header-request-123',
      },
    });

    assert.equal(getRequestId(request), 'header-request-123');
  });

  it('does not return an empty request ID', () => {
    const request = createRequest({
      id: '',
      requestId: '',
      headers: {},
    });

    const requestId = getRequestId(request);

    assert.equal(typeof requestId, 'string');
    assert.ok(requestId.length > 0);
  });

  it('generates a request ID when none exists', () => {
    const request = createRequest();

    const requestId = getRequestId(request);

    assert.equal(typeof requestId, 'string');
    assert.ok(requestId.length > 0);
  });

  it('does not use an excessively long request ID', () => {
    const request = createRequest({
      id: 'x'.repeat(10000),
    });

    const requestId = getRequestId(request);

    assert.ok(requestId.length <= 256);
  });
});

/* -------------------------------------------------------------------------- */
/* sendError                                                                  */
/* -------------------------------------------------------------------------- */

describe('sendError', () => {
  it('sends a client error response', () => {
    const response = createResponse();

    sendError(
      response,
      new BadRequestError('Invalid request'),
    );

    assert.equal(response.statusCode, 400);
    assert.equal(response.ended, true);
    assert.ok(response.body);
  });

  it('sends a not found response', () => {
    const response = createResponse();

    sendError(
      response,
      new NotFoundError('Student not found'),
    );

    assert.equal(response.statusCode, 404);
  });

  it('sends an internal server error response', () => {
    const response = createResponse();

    sendError(
      response,
      new InternalServerError('Internal failure'),
    );

    assert.equal(response.statusCode, 500);
  });

  it('includes a request ID when available', () => {
    const response = createResponse();
    const request = createRequest({
      id: 'request-456',
    });

    sendError(
      response,
      new BadRequestError('Invalid request'),
      request,
    );

    assert.equal(
      response.body.requestId,
      'request-456',
    );
  });

  it('does not expose stack traces in production', () => {
    const previousEnvironment = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = 'production';

      const response = createResponse();
      const error = new Error('Sensitive internal failure');

      error.stack = 'SECRET_STACK_TRACE';

      sendError(response, error);

      assert.ok(
        !JSON.stringify(response.body).includes('SECRET_STACK_TRACE'),
      );
    } finally {
      if (previousEnvironment === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousEnvironment;
      }
    }
  });

  it('does not expose internal database error details in production', () => {
    const previousEnvironment = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = 'production';

      const response = createResponse();

      sendError(
        response,
        new Error('password=super-secret database connection failed'),
      );

      const serialized = JSON.stringify(response.body);

      assert.ok(!serialized.includes('super-secret'));
      assert.ok(!serialized.includes('password='));
    } finally {
      if (previousEnvironment === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousEnvironment;
      }
    }
  });

  it('does not expose an error cause in production', () => {
    const previousEnvironment = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = 'production';

      const response = createResponse();
      const cause = new Error('SECRET_CAUSE');

      const error = new AppError('Request failed', 500, {
        cause,
      });

      sendError(response, error);

      assert.ok(
        !JSON.stringify(response.body).includes('SECRET_CAUSE'),
      );
    } finally {
      if (previousEnvironment === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousEnvironment;
      }
    }
  });

  it('supports Express-style responses', () => {
    const response = createResponse();

    sendError(
      response,
      new BadRequestError('Invalid data'),
    );

    assert.equal(typeof response.json, 'function');
    assert.equal(response.ended, true);
  });

  it('supports Node-style responses', () => {
    const response = {
      statusCode: 200,
      headers: {},
      body: undefined,

      writeHead(code, headers = {}) {
        this.statusCode = code;
        this.headers = headers;
      },

      end(body) {
        this.body = body;
      },
    };

    sendError(
      response,
      new NotFoundError('Not found'),
    );

    assert.equal(response.statusCode, 404);
    assert.ok(response.body);
  });
});

/* -------------------------------------------------------------------------- */
/* errorHandler                                                               */
/* -------------------------------------------------------------------------- */

describe('errorHandler', () => {
  it('handles an application error', async () => {
    const request = createRequest();
    const response = createResponse();

    const handler = errorHandler();

    await handler(
      new NotFoundError('Resource not found'),
      request,
      response,
      () => {},
    );

    assert.equal(response.statusCode, 404);
    assert.equal(response.ended, true);
  });

  it('handles an unexpected error', async () => {
    const request = createRequest();
    const response = createResponse();

    const handler = errorHandler();

    await handler(
      new Error('Unexpected failure'),
      request,
      response,
      () => {},
    );

    assert.equal(response.statusCode, 500);
  });

  it('does not expose query-string secrets in logs', async () => {
    const request = createRequest({
      originalUrl: '/api/test?token=secret-token',
      url: '/api/test?token=secret-token',
    });

    const response = createResponse();

    const { calls } = await captureConsoleError(async () => {
      await errorHandler()(
        new Error('Request failed'),
        request,
        response,
        () => {},
      );
    });

    const logged = JSON.stringify(calls);

    assert.ok(!logged.includes('secret-token'));
  });

  it('does not expose stack traces in production responses', async () => {
    const previousEnvironment = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = 'production';

      const request = createRequest();
      const response = createResponse();

      const error = new Error('Internal error');

      error.stack = 'PRIVATE_STACK_TRACE';

      await errorHandler()(
        error,
        request,
        response,
        () => {},
      );

      assert.ok(
        !JSON.stringify(response.body).includes('PRIVATE_STACK_TRACE'),
      );
    } finally {
      if (previousEnvironment === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousEnvironment;
      }
    }
  });
});

/* -------------------------------------------------------------------------- */
/* asyncHandler                                                               */
/* -------------------------------------------------------------------------- */

describe('asyncHandler', () => {
  it('executes an asynchronous route handler', async () => {
    let executed = false;

    const handler = asyncHandler(async () => {
      executed = true;
    });

    await handler(
      createRequest(),
      createResponse(),
      () => {},
    );

    assert.equal(executed, true);
  });

  it('forwards rejected promises to next()', async () => {
    const expectedError = new Error('Async route failure');

    let forwardedError;

    const handler = asyncHandler(async () => {
      throw expectedError;
    });

    await handler(
      createRequest(),
      createResponse(),
      (error) => {
        forwardedError = error;
      },
    );

    assert.equal(forwardedError, expectedError);
  });

  it('does not swallow asynchronous failures', async () => {
    const expectedError = new Error('Database operation failed');

    let forwardedError;

    const handler = asyncHandler(async () => {
      throw expectedError;
    });

    await handler(
      createRequest(),
      createResponse(),
      (error) => {
        forwardedError = error;
      },
    );

    assert.ok(forwardedError instanceof Error);
    assert.equal(forwardedError.message, expectedError.message);
  });
});

/* -------------------------------------------------------------------------- */
/* sendSuccess                                                                */
/* -------------------------------------------------------------------------- */

describe('sendSuccess', () => {
  it('sends a successful API response', () => {
    const response = createResponse();

    sendSuccess(response, {
      message: 'Operation completed',
      data: {
        id: 'record-123',
      },
    });

    assert.ok(response.ended);
    assert.ok(response.body);
  });

  it('supports a custom HTTP status code', () => {
    const response = createResponse();

    sendSuccess(
      response,
      {
        message: 'Created',
        data: {
          id: 'record-123',
        },
      },
      201,
    );

    assert.equal(response.statusCode, 201);
  });

  it('preserves response data', () => {
    const response = createResponse();

    const data = {
      id: 'record-123',
      status: 'active',
    };

    sendSuccess(response, {
      message: 'Success',
      data,
    });

    assert.deepEqual(response.body.data, data);
  });

  it('supports an empty data payload', () => {
    const response = createResponse();

    sendSuccess(response, {
      message: 'Completed',
    });

    assert.ok(response.ended);
  });

  it('does not convert an invalid success status into an error status', () => {
    const response = createResponse();

    sendSuccess(
      response,
      { message: 'Created' },
      201,
    );

    assert.ok(response.statusCode >= 200);
    assert.ok(response.statusCode < 300);
  });
});

/* -------------------------------------------------------------------------- */
/* Error-handling security                                                   */
/* -------------------------------------------------------------------------- */

describe('Error handling security', () => {
  it('does not expose authorization tokens in production responses', () => {
    const previousEnvironment = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = 'production';

      const response = createResponse();

      sendError(
        response,
        new Error('Authorization: Bearer secret-token-value'),
      );

      const serialized = JSON.stringify(response.body);

      assert.ok(!serialized.includes('secret-token-value'));
    } finally {
      if (previousEnvironment === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousEnvironment;
      }
    }
  });

  it('does not expose database connection strings in production responses', () => {
    const previousEnvironment = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = 'production';

      const response = createResponse();

      sendError(
        response,
        new Error('postgres://admin:secret@localhost:5432/medorbits'),
      );

      const serialized = JSON.stringify(response.body);

      assert.ok(!serialized.includes('admin:secret'));
    } finally {
      if (previousEnvironment === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousEnvironment;
      }
    }
  });

  it('does not return arbitrary internal error objects to clients', () => {
    const previousEnvironment = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = 'production';

      const response = createResponse();

      const error = new Error('Internal error');

      error.internalMetadata = {
        databasePassword: 'hidden-password',
        accessToken: 'hidden-token',
      };

      sendError(response, error);

      const serialized = JSON.stringify(response.body);

      assert.ok(!serialized.includes('hidden-password'));
      assert.ok(!serialized.includes('hidden-token'));
    } finally {
      if (previousEnvironment === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousEnvironment;
      }
    }
  });
});
