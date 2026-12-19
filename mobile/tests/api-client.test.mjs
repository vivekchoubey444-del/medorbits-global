'use strict';

import test, { describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  createApiClient,
  ApiError,
} from '../src/api-client.mjs';

const BASE_URL = 'https://api.medorbits.in/api';

function createJsonResponse(data, options = {}) {
  const {
    status = 200,
    headers = {},
  } = options;

  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
  });
}

function createMockFetch(handler) {
  const calls = [];

  const fetchImpl = async (url, options = {}) => {
    calls.push({
      url: String(url),
      options,
    });

    return handler(url, options, calls);
  };

  return {
    fetchImpl,
    calls,
  };
}

function createClient(options = {}) {
  return createApiClient({
    baseUrl: BASE_URL,
    timeoutMs: 5000,
    ...options,
  });
}

describe('MedOrbits API Client', () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('Initialization', () => {
    test('creates an API client', () => {
      const { fetchImpl } = createMockFetch(() =>
        createJsonResponse({ success: true })
      );

      const client = createClient({ fetchImpl });

      assert.ok(client);
      assert.equal(typeof client.get, 'function');
      assert.equal(typeof client.post, 'function');
      assert.equal(typeof client.put, 'function');
      assert.equal(typeof client.patch, 'function');
      assert.equal(typeof client.delete, 'function');
    });

    test('requires a valid base URL', () => {
      assert.throws(
        () => createApiClient({
          baseUrl: '',
          fetchImpl: async () => createJsonResponse({}),
        }),
        /base.?url|required/i
      );
    });

    test('requires a fetch implementation', () => {
      assert.throws(
        () => createApiClient({
          baseUrl: BASE_URL,
          fetchImpl: null,
        }),
        /fetch/i
      );
    });
  });

  describe('GET requests', () => {
    test('sends a GET request', async () => {
      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({
          success: true,
          data: [],
        })
      );

      const client = createClient({ fetchImpl });

      const result = await client.get('/courses');

      assert.deepEqual(result, {
        success: true,
        data: [],
      });

      assert.equal(calls.length, 1);
      assert.equal(calls[0].options.method, 'GET');
      assert.ok(calls[0].url.includes('/courses'));
    });

    test('supports query parameters', async () => {
      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({ data: [] })
      );

      const client = createClient({ fetchImpl });

      await client.get('/colleges', {
        params: {
          state: 'Assam',
          course: 'MBBS',
          page: 2,
          limit: 20,
        },
      });

      const url = new URL(calls[0].url);

      assert.equal(url.searchParams.get('state'), 'Assam');
      assert.equal(url.searchParams.get('course'), 'MBBS');
      assert.equal(url.searchParams.get('page'), '2');
      assert.equal(url.searchParams.get('limit'), '20');
    });

    test('does not append undefined query parameters', async () => {
      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({})
      );

      const client = createClient({ fetchImpl });

      await client.get('/courses', {
        params: {
          state: 'Assam',
          page: undefined,
        },
      });

      const url = new URL(calls[0].url);

      assert.equal(url.searchParams.get('state'), 'Assam');
      assert.equal(url.searchParams.has('page'), false);
    });
  });

  describe('HTTP methods', () => {
    test('sends POST requests with JSON bodies', async () => {
      const payload = {
        name: 'Test Student',
        email: 'student@example.com',
      };

      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({
          success: true,
          id: 'APP-001',
        })
      );

      const client = createClient({ fetchImpl });

      const result = await client.post('/applications', payload);

      assert.equal(result.success, true);
      assert.equal(calls[0].options.method, 'POST');

      assert.deepEqual(
        JSON.parse(calls[0].options.body),
        payload
      );
    });

    test('sends PUT requests', async () => {
      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({ success: true })
      );

      const client = createClient({ fetchImpl });

      await client.put('/profile', {
        name: 'Updated Student',
      });

      assert.equal(calls[0].options.method, 'PUT');
    });

    test('sends PATCH requests', async () => {
      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({ success: true })
      );

      const client = createClient({ fetchImpl });

      await client.patch('/profile', {
        phone: '9999999999',
      });

      assert.equal(calls[0].options.method, 'PATCH');
    });

    test('sends DELETE requests', async () => {
      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({ success: true })
      );

      const client = createClient({ fetchImpl });

      await client.delete('/applications/APP-001');

      assert.equal(calls[0].options.method, 'DELETE');
    });
  });

  describe('Headers and authentication', () => {
    test('sends JSON content type for JSON requests', async () => {
      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({ success: true })
      );

      const client = createClient({ fetchImpl });

      await client.post('/applications', {
        course: 'MBBS',
      });

      const headers = new Headers(calls[0].options.headers);

      assert.match(
        headers.get('content-type'),
        /application\/json/i
      );
    });

    test('supports custom request headers', async () => {
      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({ success: true })
      );

      const client = createClient({
        fetchImpl,
        headers: {
          'X-Application-Platform': 'android',
        },
      });

      await client.get('/courses');

      const headers = new Headers(calls[0].options.headers);

      assert.equal(
        headers.get('x-application-platform'),
        'android'
      );
    });

    test('supports authorization headers', async () => {
      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({ success: true })
      );

      const client = createClient({
        fetchImpl,
        headers: {
          Authorization: 'Bearer test-access-token',
        },
      });

      await client.get('/profile');

      const headers = new Headers(calls[0].options.headers);

      assert.equal(
        headers.get('authorization'),
        'Bearer test-access-token'
      );
    });

    test('supports credential configuration', async () => {
      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({ success: true })
      );

      const client = createClient({
        fetchImpl,
        credentials: 'include',
      });

      await client.get('/profile');

      assert.equal(
        calls[0].options.credentials,
        'include'
      );
    });
  });

  describe('Response handling', () => {
    test('parses JSON responses', async () => {
      const expected = {
        success: true,
        data: {
          course: 'MBBS',
        },
      };

      const { fetchImpl } = createMockFetch(() =>
        createJsonResponse(expected)
      );

      const client = createClient({ fetchImpl });

      const result = await client.get('/courses/mbbs');

      assert.deepEqual(result, expected);
    });

    test('handles empty responses', async () => {
      const { fetchImpl } = createMockFetch(() =>
        new Response(null, {
          status: 204,
        })
      );

      const client = createClient({ fetchImpl });

      const result = await client.delete('/notifications/1');

      assert.equal(result, null);
    });

    test('handles non-JSON responses safely', async () => {
      const { fetchImpl } = createMockFetch(() =>
        new Response('Service temporarily unavailable', {
          status: 503,
          headers: {
            'content-type': 'text/plain',
          },
        })
      );

      const client = createClient({ fetchImpl });

      await assert.rejects(
        () => client.get('/health'),
        (error) => {
          assert.ok(error instanceof ApiError);
          assert.equal(error.status, 503);
          return true;
        }
      );
    });
  });

  describe('HTTP error handling', () => {
    test('throws ApiError for 400 responses', async () => {
      const { fetchImpl } = createMockFetch(() =>
        createJsonResponse(
          {
            success: false,
            message: 'Invalid application data',
            code: 'VALIDATION_ERROR',
          },
          { status: 400 }
        )
      );

      const client = createClient({ fetchImpl });

      await assert.rejects(
        () => client.post('/applications', {}),
        (error) => {
          assert.ok(error instanceof ApiError);
          assert.equal(error.status, 400);
          assert.match(error.message, /invalid application data/i);
          return true;
        }
      );
    });

    test('handles 401 unauthorized responses', async () => {
      const { fetchImpl } = createMockFetch(() =>
        createJsonResponse(
          {
            message: 'Authentication required',
          },
          { status: 401 }
        )
      );

      const client = createClient({ fetchImpl });

      await assert.rejects(
        () => client.get('/profile'),
        (error) => {
          assert.equal(error.status, 401);
          return true;
        }
      );
    });

    test('handles 403 forbidden responses', async () => {
      const { fetchImpl } = createMockFetch(() =>
        createJsonResponse(
          {
            message: 'Access denied',
          },
          { status: 403 }
        )
      );

      const client = createClient({ fetchImpl });

      await assert.rejects(
        () => client.get('/admin'),
        (error) => {
          assert.equal(error.status, 403);
          return true;
        }
      );
    });

    test('handles 404 responses', async () => {
      const { fetchImpl } = createMockFetch(() =>
        createJsonResponse(
          {
            message: 'Resource not found',
          },
          { status: 404 }
        )
      );

      const client = createClient({ fetchImpl });

      await assert.rejects(
        () => client.get('/unknown-resource'),
        (error) => {
          assert.equal(error.status, 404);
          return true;
        }
      );
    });

    test('handles server errors', async () => {
      const { fetchImpl } = createMockFetch(() =>
        createJsonResponse(
          {
            message: 'Internal server error',
          },
          { status: 500 }
        )
      );

      const client = createClient({ fetchImpl });

      await assert.rejects(
        () => client.get('/health'),
        (error) => {
          assert.equal(error.status, 500);
          return true;
        }
      );
    });

    test('preserves structured error details', async () => {
      const errorPayload = {
        success: false,
        message: 'Application validation failed',
        code: 'APPLICATION_INVALID',
        errors: [
          {
            field: 'email',
            message: 'Invalid email address',
          },
        ],
      };

      const { fetchImpl } = createMockFetch(() =>
        createJsonResponse(errorPayload, {
          status: 422,
        })
      );

      const client = createClient({ fetchImpl });

      await assert.rejects(
        () => client.post('/applications', {}),
        (error) => {
          assert.ok(error instanceof ApiError);
          assert.equal(error.status, 422);
          assert.equal(error.code, 'APPLICATION_INVALID');
          assert.deepEqual(error.details, errorPayload.errors);
          return true;
        }
      );
    });
  });

  describe('Network errors', () => {
    test('propagates network failures', async () => {
      const { fetchImpl } = createMockFetch(() => {
        throw new TypeError('Network connection failed');
      });

      const client = createClient({ fetchImpl });

      await assert.rejects(
        () => client.get('/courses'),
        /network connection failed/i
      );
    });

    test('supports caller-provided abort signals', async () => {
      const controller = new AbortController();

      const { fetchImpl, calls } = createMockFetch(() =>
        createJsonResponse({ success: true })
      );

      const client = createClient({ fetchImpl });

      await client.get('/courses', {
        signal: controller.signal,
      });

      assert.equal(
        calls[0].options.signal,
        controller.signal
      );
    });
  });

  describe('Request security', () => {
    test('does not expose authorization values in error messages', async () => {
      const secret = 'Bearer confidential-test-token';

      const { fetchImpl } = createMockFetch(() =>
        createJsonResponse(
          {
            message: 'Access denied',
          },
          { status: 403 }
        )
      );

      const client = createClient({
        fetchImpl,
        headers: {
          Authorization: secret,
        },
      });

      await assert.rejects(
        () => client.get('/profile'),
        (error) => {
          assert.equal(
            error.message.includes(secret),
            false
          );

          return true;
        }
      );
    });

    test('does not mutate shared default headers', async () => {
      const defaultHeaders = {
        'X-Application-Platform': 'android',
      };

      const { fetchImpl } = createMockFetch(() =>
        createJsonResponse({ success: true })
      );

      const client = createClient({
        fetchImpl,
        headers: defaultHeaders,
      });

      await client.get('/courses');

      assert.deepEqual(defaultHeaders, {
        'X-Application-Platform': 'android',
      });
    });
  });
});
