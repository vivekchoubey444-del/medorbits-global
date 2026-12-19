import test, { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  createApiClient,
  ApiError,
} from '../src/api-client.js';

const BASE_URL = 'https://api.example.test';

let fetchMock;
let client;

function createResponse(
  body = {},
  {
    status = 200,
    headers = { 'content-type': 'application/json' },
  } = {},
) {
  const responseBody =
    body === null || body === undefined
      ? null
      : typeof body === 'string'
        ? body
        : JSON.stringify(body);

  return new Response(responseBody, {
    status,
    headers,
  });
}

function createFetchMock(handler) {
  return async (url, options = {}) => {
    return handler(new URL(url), options);
  };
}

function lastRequest() {
  assert.ok(fetchMock.calls.length > 0, 'Expected fetch to be called');

  return fetchMock.calls.at(-1);
}

function setupClient({
  token = null,
  timeoutMs = 30_000,
  handler,
} = {}) {
  fetchMock = async (url, options = {}) => {
    fetchMock.calls.push({
      url: String(url),
      options,
    });

    if (handler) {
      return handler(new URL(url), options);
    }

    return createResponse({ success: true });
  };

  fetchMock.calls = [];

  client = createApiClient({
    baseURL: BASE_URL,
    fetchImpl: fetchMock,
    getAccessToken: async () => token,
    timeoutMs,
  });

  return client;
}

describe('MedOrbits API Client', () => {
  beforeEach(() => {
    setupClient();
  });

  describe('Client initialization', () => {
    it('creates an API client', () => {
      assert.ok(client);
      assert.equal(typeof client.get, 'function');
      assert.equal(typeof client.post, 'function');
      assert.equal(typeof client.put, 'function');
      assert.equal(typeof client.patch, 'function');
      assert.equal(typeof client.delete, 'function');
    });

    it('exports ApiError', () => {
      assert.equal(typeof ApiError, 'function');
    });
  });

  describe('HTTP methods', () => {
    it('sends GET requests', async () => {
      setupClient({
        handler: async () => createResponse({ id: 1 }),
      });

      const result = await client.get('/users');

      assert.deepEqual(result, { id: 1 });

      const request = lastRequest();

      assert.equal(request.options.method, 'GET');
      assert.equal(new URL(request.url).pathname, '/users');
    });

    it('sends POST requests with JSON', async () => {
      setupClient();

      const payload = {
        name: 'Test User',
        email: 'test@example.com',
      };

      await client.post('/users', payload);

      const request = lastRequest();

      assert.equal(request.options.method, 'POST');
      assert.deepEqual(
        JSON.parse(request.options.body),
        payload,
      );

      assert.match(
        request.options.headers.get('content-type'),
        /application\/json/i,
      );
    });

    it('sends PUT requests', async () => {
      setupClient();

      await client.put('/users/1', { name: 'Updated User' });

      const request = lastRequest();

      assert.equal(request.options.method, 'PUT');
      assert.equal(
        JSON.parse(request.options.body).name,
        'Updated User',
      );
    });

    it('sends PATCH requests', async () => {
      setupClient();

      await client.patch('/users/1', { active: false });

      const request = lastRequest();

      assert.equal(request.options.method, 'PATCH');
      assert.deepEqual(
        JSON.parse(request.options.body),
        { active: false },
      );
    });

    it('sends DELETE requests', async () => {
      setupClient();

      await client.delete('/users/1');

      const request = lastRequest();

      assert.equal(request.options.method, 'DELETE');
    });
  });

  describe('Query parameters', () => {
    it('serializes query parameters', async () => {
      setupClient();

      await client.get('/courses', {
        params: {
          category: 'medical',
          page: 2,
          limit: 10,
        },
      });

      const url = new URL(lastRequest().url);

      assert.equal(url.searchParams.get('category'), 'medical');
      assert.equal(url.searchParams.get('page'), '2');
      assert.equal(url.searchParams.get('limit'), '10');
    });

    it('encodes special characters in query parameters', async () => {
      setupClient();

      await client.get('/search', {
        params: {
          q: 'medical education & admissions',
        },
      });

      const url = new URL(lastRequest().url);

      assert.equal(
        url.searchParams.get('q'),
        'medical education & admissions',
      );
    });

    it('supports requests without query parameters', async () => {
      setupClient();

      await client.get('/health');

      assert.equal(
        new URL(lastRequest().url).search,
        '',
      );
    });
  });

  describe('Authentication', () => {
    it('adds a bearer token when available', async () => {
      setupClient({
        token: 'test-access-token',
      });

      await client.get('/profile');

      const headers = lastRequest().options.headers;

      assert.equal(
        headers.get('authorization'),
        'Bearer test-access-token',
      );
    });

    it('does not add authorization when no token exists', async () => {
      setupClient();

      await client.get('/public');

      const headers = lastRequest().options.headers;

      assert.equal(headers.get('authorization'), null);
    });

    it('retrieves the token for each request', async () => {
      let token = 'first-token';

      setupClient();

      client = createApiClient({
        baseURL: BASE_URL,
        fetchImpl: fetchMock,
        getAccessToken: async () => token,
      });

      await client.get('/first');

      token = 'second-token';

      await client.get('/second');

      assert.equal(
        fetchMock.calls[0].options.headers.get('authorization'),
        'Bearer first-token',
      );

      assert.equal(
        fetchMock.calls[1].options.headers.get('authorization'),
        'Bearer second-token',
      );
    });
  });

  describe('Request headers and payloads', () => {
    it('sends JSON accept headers', async () => {
      setupClient();

      await client.get('/users');

      assert.match(
        lastRequest().options.headers.get('accept'),
        /application\/json/i,
      );
    });

    it('supports FormData uploads', async () => {
      setupClient();

      const formData = new FormData();

      formData.append('documentType', 'identity');
      formData.append(
        'document',
        new Blob(['sample document'], {
          type: 'text/plain',
        }),
        'sample.txt',
      );

      await client.post('/documents', formData);

      const request = lastRequest();

      assert.ok(request.options.body instanceof FormData);

      assert.equal(
        request.options.headers.get('content-type'),
        null,
      );
    });

    it('supports empty request bodies', async () => {
      setupClient();

      await client.post('/logout');

      const request = lastRequest();

      assert.equal(request.options.method, 'POST');
    });
  });

  describe('Successful responses', () => {
    it('parses JSON responses', async () => {
      setupClient({
        handler: async () =>
          createResponse({
            success: true,
            data: { id: 10 },
          }),
      });

      const result = await client.get('/users/10');

      assert.deepEqual(result, {
        success: true,
        data: { id: 10 },
      });
    });

    it('handles empty 204 responses', async () => {
      setupClient({
        handler: async () =>
          createResponse(null, { status: 204 }),
      });

      const result = await client.delete('/users/10');

      assert.equal(result, null);
    });

    it('handles empty 200 responses', async () => {
      setupClient({
        handler: async () =>
          new Response(null, { status: 200 }),
      });

      const result = await client.get('/empty');

      assert.equal(result, null);
    });
  });

  describe('HTTP error handling', () => {
    const errorStatuses = [
      400,
      401,
      403,
      404,
      422,
      500,
      503,
    ];

    for (const status of errorStatuses) {
      it(`handles HTTP ${status}`, async () => {
        setupClient({
          handler: async () =>
            createResponse(
              {
                message: `HTTP ${status} error`,
                code: `HTTP_${status}`,
              },
              { status },
            ),
        });

        await assert.rejects(
          client.get('/failure'),
          (error) => {
            assert.ok(error instanceof ApiError);
            assert.equal(error.status, status);

            return true;
          },
        );
      });
    }

    it('preserves the server error message', async () => {
      setupClient({
        handler: async () =>
          createResponse(
            {
              message: 'Invalid admission application',
            },
            { status: 422 },
          ),
      });

      await assert.rejects(
        client.post('/applications', {}),
        (error) => {
          assert.ok(error instanceof ApiError);
          assert.match(
            error.message,
            /Invalid admission application/i,
          );

          return true;
        },
      );
    });

    it('handles non-JSON error responses', async () => {
      setupClient({
        handler: async () =>
          createResponse(
            'Internal Server Error',
            {
              status: 500,
              headers: {
                'content-type': 'text/plain',
              },
            },
          ),
      });

      await assert.rejects(
        client.get('/failure'),
        (error) => {
          assert.ok(error instanceof ApiError);
          assert.equal(error.status, 500);

          return true;
        },
      );
    });
  });

  describe('Response parsing', () => {
    it('handles malformed JSON responses', async () => {
      setupClient({
        handler: async () =>
          createResponse(
            '{invalid-json',
            {
              headers: {
                'content-type': 'application/json',
              },
            },
          ),
      });

      await assert.rejects(
        client.get('/malformed'),
        (error) => error instanceof ApiError,
      );
    });

    it('handles unexpected response content types', async () => {
      setupClient({
        handler: async () =>
          createResponse(
            '<html>Unexpected response</html>',
            {
              headers: {
                'content-type': 'text/html',
              },
            },
          ),
      });

      await assert.rejects(
        client.get('/unexpected'),
        (error) => error instanceof ApiError,
      );
    });
  });

  describe('Network errors', () => {
    it('normalizes fetch failures', async () => {
      setupClient({
        handler: async () => {
          throw new TypeError('Network connection failed');
        },
      });

      await assert.rejects(
        client.get('/unavailable'),
        (error) => {
          assert.ok(error instanceof ApiError);
          return true;
        },
      );
    });

    it('does not treat a network failure as an HTTP response', async () => {
      setupClient({
        handler: async () => {
          throw new Error('Connection refused');
        },
      });

      await assert.rejects(
        client.get('/unavailable'),
        (error) => {
          assert.ok(error instanceof ApiError);
          assert.equal(error.status, undefined);

          return true;
        },
      );
    });
  });

  describe('Request cancellation', () => {
    it('supports AbortController cancellation', async () => {
      const controller = new AbortController();

      setupClient({
        handler: async (_url, options) => {
          return new Promise((resolve, reject) => {
            if (options.signal.aborted) {
              reject(new DOMException('Aborted', 'AbortError'));
              return;
            }

            options.signal.addEventListener(
              'abort',
              () => {
                reject(new DOMException('Aborted', 'AbortError'));
              },
              { once: true },
            );
          });
        },
      });

      const request = client.get('/slow', {
        signal: controller.signal,
      });

      controller.abort();

      await assert.rejects(request);
    });

    it('passes an AbortSignal to fetch', async () => {
      setupClient();

      await client.get('/users');

      const request = lastRequest();

      assert.ok(request.options.signal instanceof AbortSignal);
    });
  });

  describe('Base URL handling', () => {
    it('combines the base URL and endpoint', async () => {
      setupClient();

      await client.get('/courses');

      const url = new URL(lastRequest().url);

      assert.equal(url.origin, BASE_URL);
      assert.equal(url.pathname, '/courses');
    });

    it('does not duplicate slashes in the endpoint URL', async () => {
      setupClient();

      await client.get('/courses');

      const url = lastRequest().url;

      assert.equal(
        url,
        `${BASE_URL}/courses`,
      );
    });
  });
});
