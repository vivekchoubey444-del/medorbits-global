/**
 * MedOrbits Global
 * File: /apps/tests/unit/http.test.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Unit tests for the centralized HTTP utility module.
 *
 * Test runner:
 *   node --test apps/tests/unit/http.test.js
 *
 * Requirements:
 *   Node.js >=22
 *   No external services required.
 */

import {
  describe,
  it,
  beforeEach,
} from 'node:test';

import assert from 'node:assert/strict';

import { Readable } from 'node:stream';

import {
  applyCors,
  applySecurityHeaders,
  handlePreflight,
  requireMethod,
  readJson,
  getRequestId,
  json,
  success,
  failure,
  prepareRequest,
} from '../../api/_lib/http.js';

/* -------------------------------------------------------------------------- */
/* Test utilities                                                             */
/* -------------------------------------------------------------------------- */

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    ended: false,

    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },

    getHeader(name) {
      return this.headers[name.toLowerCase()];
    },

    status(code) {
      this.statusCode = code;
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

    writeHead(code, headers = {}) {
      this.statusCode = code;

      for (const [name, value] of Object.entries(headers)) {
        this.setHeader(name, value);
      }

      return this;
    },
  };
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

function createStreamRequest(body, overrides = {}) {
  const stream = Readable.from([
    typeof body === 'string'
      ? body
      : JSON.stringify(body),
  ]);

  stream.method = 'POST';
  stream.url = '/api/test';
  stream.headers = {
    'content-type': 'application/json',
    ...overrides.headers,
  };

  return Object.assign(stream, overrides);
}

const originalCorsOrigins = process.env.CORS_ALLOWED_ORIGINS;

beforeEach(() => {
  if (originalCorsOrigins === undefined) {
    delete process.env.CORS_ALLOWED_ORIGINS;
  } else {
    process.env.CORS_ALLOWED_ORIGINS = originalCorsOrigins;
  }
});

/* -------------------------------------------------------------------------- */
/* Module exports                                                             */
/* -------------------------------------------------------------------------- */

describe('HTTP module exports', () => {
  it('exports all required HTTP helpers', () => {
    assert.equal(typeof applyCors, 'function');
    assert.equal(typeof applySecurityHeaders, 'function');
    assert.equal(typeof handlePreflight, 'function');
    assert.equal(typeof requireMethod, 'function');
    assert.equal(typeof readJson, 'function');
    assert.equal(typeof getRequestId, 'function');
    assert.equal(typeof json, 'function');
    assert.equal(typeof success, 'function');
    assert.equal(typeof failure, 'function');
    assert.equal(typeof prepareRequest, 'function');
  });
});

/* -------------------------------------------------------------------------- */
/* Security headers                                                           */
/* -------------------------------------------------------------------------- */

describe('applySecurityHeaders', () => {
  it('applies security headers', () => {
    const response = createResponse();

    applySecurityHeaders(response);

    assert.equal(
      response.getHeader('x-content-type-options'),
      'nosniff',
    );

    assert.ok(
      response.getHeader('x-frame-options'),
    );
  });

  it('prevents MIME type sniffing', () => {
    const response = createResponse();

    applySecurityHeaders(response);

    assert.equal(
      response.getHeader('x-content-type-options'),
      'nosniff',
    );
  });

  it('sets a referrer policy', () => {
    const response = createResponse();

    applySecurityHeaders(response);

    assert.ok(
      response.getHeader('referrer-policy'),
    );
  });

  it('does not overwrite unrelated existing headers', () => {
    const response = createResponse();

    response.setHeader('x-custom-header', 'custom-value');

    applySecurityHeaders(response);

    assert.equal(
      response.getHeader('x-custom-header'),
      'custom-value',
    );
  });

  it('does not expose server technology headers unnecessarily', () => {
    const response = createResponse();

    applySecurityHeaders(response);

    assert.equal(
      response.getHeader('x-powered-by'),
      undefined,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* CORS                                                                       */
/* -------------------------------------------------------------------------- */

describe('applyCors', () => {
  it('allows requests without an Origin header', () => {
    process.env.CORS_ALLOWED_ORIGINS = 'https://medorbits.in';

    const request = createRequest();
    const response = createResponse();

    applyCors(request, response);

    assert.equal(
      response.getHeader('access-control-allow-origin'),
      undefined,
    );
  });

  it('allows an explicitly configured origin', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in,https://www.medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'https://medorbits.in',
      },
    });

    const response = createResponse();

    applyCors(request, response);

    assert.equal(
      response.getHeader('access-control-allow-origin'),
      'https://medorbits.in',
    );
  });

  it('allows a second configured origin', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in,https://www.medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'https://www.medorbits.in',
      },
    });

    const response = createResponse();

    applyCors(request, response);

    assert.equal(
      response.getHeader('access-control-allow-origin'),
      'https://www.medorbits.in',
    );
  });

  it('does not allow an unconfigured origin', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'https://malicious.example',
      },
    });

    const response = createResponse();

    applyCors(request, response);

    assert.equal(
      response.getHeader('access-control-allow-origin'),
      undefined,
    );
  });

  it('does not reflect arbitrary origins', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'https://attacker.example',
      },
    });

    const response = createResponse();

    applyCors(request, response);

    assert.notEqual(
      response.getHeader('access-control-allow-origin'),
      'https://attacker.example',
    );
  });

  it('does not allow wildcard origins', () => {
    process.env.CORS_ALLOWED_ORIGINS = '*';

    const request = createRequest({
      headers: {
        origin: 'https://attacker.example',
      },
    });

    const response = createResponse();

    applyCors(request, response);

    assert.notEqual(
      response.getHeader('access-control-allow-origin'),
      '*',
    );
  });

  it('does not allow a lookalike domain', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'https://medorbits.in.attacker.example',
      },
    });

    const response = createResponse();

    applyCors(request, response);

    assert.equal(
      response.getHeader('access-control-allow-origin'),
      undefined,
    );
  });

  it('does not allow a different protocol', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'http://medorbits.in',
      },
    });

    const response = createResponse();

    applyCors(request, response);

    assert.equal(
      response.getHeader('access-control-allow-origin'),
      undefined,
    );
  });

  it('sets Vary: Origin when reflecting an allowed origin', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'https://medorbits.in',
      },
    });

    const response = createResponse();

    applyCors(request, response);

    assert.match(
      response.getHeader('vary') ?? '',
      /origin/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Preflight requests                                                         */
/* -------------------------------------------------------------------------- */

describe('handlePreflight', () => {
  it('recognizes OPTIONS requests', () => {
    const request = createRequest({
      method: 'OPTIONS',
    });

    const response = createResponse();

    const result = handlePreflight(request, response);

    assert.equal(result, true);
  });

  it('does not handle ordinary requests', () => {
    const request = createRequest({
      method: 'GET',
    });

    const response = createResponse();

    const result = handlePreflight(request, response);

    assert.equal(result, false);
  });

  it('returns a successful preflight status', () => {
    const request = createRequest({
      method: 'OPTIONS',
    });

    const response = createResponse();

    handlePreflight(request, response);

    assert.ok(
      response.statusCode >= 200 &&
      response.statusCode < 300,
    );
  });

  it('ends the preflight response', () => {
    const request = createRequest({
      method: 'OPTIONS',
    });

    const response = createResponse();

    handlePreflight(request, response);

    assert.equal(response.ended, true);
  });

  it('does not return an arbitrary origin as allowed', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    const request = createRequest({
      method: 'OPTIONS',
      headers: {
        origin: 'https://attacker.example',
      },
    });

    const response = createResponse();

    handlePreflight(request, response);

    assert.notEqual(
      response.getHeader('access-control-allow-origin'),
      'https://attacker.example',
    );
  });
});

/* -------------------------------------------------------------------------- */
/* HTTP method validation                                                     */
/* -------------------------------------------------------------------------- */

describe('requireMethod', () => {
  it('allows a supported method', () => {
    const request = createRequest({
      method: 'POST',
    });

    const response = createResponse();

    const result = requireMethod(
      request,
      response,
      ['POST'],
    );

    assert.equal(result, true);
  });

  it('rejects an unsupported method', () => {
    const request = createRequest({
      method: 'GET',
    });

    const response = createResponse();

    const result = requireMethod(
      request,
      response,
      ['POST'],
    );

    assert.equal(result, false);
    assert.equal(response.statusCode, 405);
  });

  it('supports multiple allowed methods', () => {
    const request = createRequest({
      method: 'PUT',
    });

    const response = createResponse();

    const result = requireMethod(
      request,
      response,
      ['POST', 'PUT', 'PATCH'],
    );

    assert.equal(result, true);
  });

  it('returns an Allow header when rejecting a method', () => {
    const request = createRequest({
      method: 'DELETE',
    });

    const response = createResponse();

    requireMethod(
      request,
      response,
      ['GET', 'POST'],
    );

    assert.match(
      response.getHeader('allow') ?? '',
      /GET/,
    );

    assert.match(
      response.getHeader('allow') ?? '',
      /POST/,
    );
  });

  it('does not accept a method by partial matching', () => {
    const request = createRequest({
      method: 'POSTX',
    });

    const response = createResponse();

    const result = requireMethod(
      request,
      response,
      ['POST'],
    );

    assert.equal(result, false);
  });
});

/* -------------------------------------------------------------------------- */
/* JSON parsing                                                               */
/* -------------------------------------------------------------------------- */

describe('readJson', () => {
  it('parses a valid JSON string body', async () => {
    const request = createRequest({
      body: '{"name":"Test User","email":"test@example.com"}',
    });

    const result = await readJson(request);

    assert.deepEqual(result, {
      name: 'Test User',
      email: 'test@example.com',
    });
  });

  it('accepts an already parsed object body', async () => {
    const body = {
      name: 'Test User',
      active: true,
    };

    const request = createRequest({ body });

    const result = await readJson(request);

    assert.deepEqual(result, body);
  });

  it('parses a JSON Buffer body', async () => {
    const request = createRequest({
      body: Buffer.from('{"status":"active"}'),
    });

    const result = await readJson(request);

    assert.deepEqual(result, {
      status: 'active',
    });
  });

  it('parses JSON from a Node readable stream', async () => {
    const request = createStreamRequest({
      name: 'MedOrbits',
    });

    const result = await readJson(request);

    assert.deepEqual(result, {
      name: 'MedOrbits',
    });
  });

  it('rejects malformed JSON', async () => {
    const request = createRequest({
      body: '{"name":',
    });

    await assert.rejects(
      readJson(request),
    );
  });

  it('rejects an empty JSON string', async () => {
    const request = createRequest({
      body: '',
    });

    await assert.rejects(
      readJson(request),
    );
  });

  it('does not accept a primitive JSON value as an object payload', async () => {
    const request = createRequest({
      body: '"plain text"',
    });

    await assert.rejects(
      readJson(request),
    );
  });

  it('does not accept an array as an object payload', async () => {
    const request = createRequest({
      body: '[1,2,3]',
    });

    await assert.rejects(
      readJson(request),
    );
  });

  it('does not accept null as an object payload', async () => {
    const request = createRequest({
      body: 'null',
    });

    await assert.rejects(
      readJson(request),
    );
  });

  it('rejects oversized request bodies', async () => {
    const largeBody = JSON.stringify({
      data: 'x'.repeat(2 * 1024 * 1024),
    });

    const request = createStreamRequest(largeBody);

    await assert.rejects(
      readJson(request, {
        maxBytes: 1024,
      }),
    );
  });

  it('supports a custom body size limit', async () => {
    const request = createStreamRequest({
      name: 'Test',
    });

    const result = await readJson(request, {
      maxBytes: 1024,
    });

    assert.deepEqual(result, {
      name: 'Test',
    });
  });

  it('does not parse a stream more than once', async () => {
    const request = createStreamRequest({
      name: 'Test',
    });

    await readJson(request);

    await assert.rejects(
      readJson(request),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Request IDs                                                                */
/* -------------------------------------------------------------------------- */

describe('getRequestId', () => {
  it('returns an existing request ID', () => {
    const request = createRequest({
      id: 'request-123',
    });

    assert.equal(
      getRequestId(request),
      'request-123',
    );
  });

  it('supports requestId properties', () => {
    const request = createRequest({
      requestId: 'request-context-123',
    });

    assert.equal(
      getRequestId(request),
      'request-context-123',
    );
  });

  it('supports the x-request-id header', () => {
    const request = createRequest({
      headers: {
        'x-request-id': 'header-request-123',
      },
    });

    assert.equal(
      getRequestId(request),
      'header-request-123',
    );
  });

  it('generates an ID when no ID exists', () => {
    const request = createRequest();

    const id = getRequestId(request);

    assert.equal(typeof id, 'string');
    assert.ok(id.length > 0);
  });

  it('returns a consistent ID for the same request', () => {
    const request = createRequest();

    const first = getRequestId(request);
    const second = getRequestId(request);

    assert.equal(first, second);
  });

  it('does not accept an excessively long request ID', () => {
    const request = createRequest({
      id: 'x'.repeat(10000),
    });

    const id = getRequestId(request);

    assert.ok(id.length <= 256);
  });
});

/* -------------------------------------------------------------------------- */
/* JSON response helper                                                       */
/* -------------------------------------------------------------------------- */

describe('json', () => {
  it('sends a JSON response', () => {
    const response = createResponse();

    json(response, {
      success: true,
    });

    assert.equal(response.ended, true);
    assert.deepEqual(response.body, {
      success: true,
    });
  });

  it('supports a custom status code', () => {
    const response = createResponse();

    json(
      response,
      { success: true },
      202,
    );

    assert.equal(response.statusCode, 202);
  });

  it('sets the JSON content type', () => {
    const response = createResponse();

    json(response, {
      success: true,
    });

    assert.match(
      response.getHeader('content-type') ?? '',
      /application\/json/i,
    );
  });

  it('supports empty response objects', () => {
    const response = createResponse();

    json(response, {});

    assert.deepEqual(response.body, {});
  });
});

/* -------------------------------------------------------------------------- */
/* Success response helper                                                    */
/* -------------------------------------------------------------------------- */

describe('success', () => {
  it('sends a successful response', () => {
    const response = createResponse();

    success(
      response,
      { id: 'record-123' },
    );

    assert.equal(response.ended, true);
    assert.ok(response.body);
  });

  it('supports a custom success status', () => {
    const response = createResponse();

    success(
      response,
      { id: 'record-123' },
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

    success(response, data);

    assert.deepEqual(response.body.data, data);
  });
});

/* -------------------------------------------------------------------------- */
/* Failure response helper                                                    */
/* -------------------------------------------------------------------------- */

describe('failure', () => {
  it('sends a failure response', () => {
    const response = createResponse();

    failure(
      response,
      'Invalid request',
      400,
    );

    assert.equal(response.statusCode, 400);
    assert.equal(response.ended, true);
  });

  it('supports a custom HTTP error status', () => {
    const response = createResponse();

    failure(
      response,
      'Resource not found',
      404,
    );

    assert.equal(response.statusCode, 404);
  });

  it('does not send a successful status for a failure response', () => {
    const response = createResponse();

    failure(
      response,
      'Unauthorized',
      401,
    );

    assert.ok(response.statusCode >= 400);
  });
});

/* -------------------------------------------------------------------------- */
/* Request preparation                                                       */
/* -------------------------------------------------------------------------- */

describe('prepareRequest', () => {
  it('applies request preparation successfully', () => {
    const request = createRequest();
    const response = createResponse();

    const result = prepareRequest(request, response);

    assert.ok(result !== false);
  });

  it('applies security headers', () => {
    const request = createRequest();
    const response = createResponse();

    prepareRequest(request, response);

    assert.equal(
      response.getHeader('x-content-type-options'),
      'nosniff',
    );
  });

  it('handles an allowed CORS origin', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'https://medorbits.in',
      },
    });

    const response = createResponse();

    prepareRequest(request, response);

    assert.equal(
      response.getHeader('access-control-allow-origin'),
      'https://medorbits.in',
    );
  });

  it('does not allow an unconfigured CORS origin', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'https://attacker.example',
      },
    });

    const response = createResponse();

    prepareRequest(request, response);

    assert.notEqual(
      response.getHeader('access-control-allow-origin'),
      'https://attacker.example',
    );
  });
});

/* -------------------------------------------------------------------------- */
/* HTTP security regression tests                                             */
/* -------------------------------------------------------------------------- */

describe('HTTP security regression tests', () => {
  it('does not permit arbitrary origin reflection', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'https://evil.example',
      },
    });

    const response = createResponse();

    prepareRequest(request, response);

    assert.notEqual(
      response.getHeader('access-control-allow-origin'),
      'https://evil.example',
    );
  });

  it('does not expose credentials through wildcard CORS', () => {
    process.env.CORS_ALLOWED_ORIGINS = '*';

    const request = createRequest({
      headers: {
        origin: 'https://evil.example',
      },
    });

    const response = createResponse();

    applyCors(request, response);

    assert.notEqual(
      response.getHeader('access-control-allow-origin'),
      '*',
    );
  });

  it('does not treat an origin prefix as an exact origin match', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    const request = createRequest({
      headers: {
        origin: 'https://medorbits.in.evil.example',
      },
    });

    const response = createResponse();

    applyCors(request, response);

    assert.equal(
      response.getHeader('access-control-allow-origin'),
      undefined,
    );
  });

  it('preserves request method restrictions', () => {
    const request = createRequest({
      method: 'TRACE',
    });

    const response = createResponse();

    const allowed = requireMethod(
      request,
      response,
      ['GET', 'POST'],
    );

    assert.equal(allowed, false);
    assert.equal(response.statusCode, 405);
  });

  it('does not silently accept malformed JSON', async () => {
    const request = createRequest({
      body: '{"broken":',
    });

    await assert.rejects(
      readJson(request),
    );
  });
});
