
/**
 * MedOrbits Global
 * File: /apps/tests/security/cors.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-CORS-001
 *
 * Purpose:
 *   Validate CORS policy enforcement and prevent cross-origin abuse.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Coverage:
 *   - Explicit origin allowlisting
 *   - Rejection of untrusted origins
 *   - Null origin handling
 *   - Wildcard origin restrictions
 *   - Credential exposure prevention
 *   - Preflight request validation
 *   - Allowed HTTP methods
 *   - Allowed request headers
 *   - Origin spoofing resistance
 *   - Vary: Origin cache behavior
 *   - Security header preservation
 *
 * Assumptions:
 *   The HTTP module exports:
 *     applyCors()
 *     handlePreflight()
 *     applySecurityHeaders()
 *
 *   These tests assume applyCors(req, res) and
 *   handlePreflight(req, res) return a boolean indicating
 *   whether a preflight response was handled.
 *
 *   Reconcile function signatures and return contracts with
 *   /apps/api/_lib/http.js before enabling mandatory CI checks.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  applyCors,
  handlePreflight,
  applySecurityHeaders,
} from '../../api/_lib/http.js';

import {
  createMockRequest,
  createMockResponse,
} from '../unit/helpers/mocks.js';

import {
  withEnvironment,
} from '../unit/helpers/test-utils.js';

/* -------------------------------------------------------------------------- */
/* Test configuration                                                         */
/* -------------------------------------------------------------------------- */

const TRUSTED_ORIGINS = [
  'https://medorbits.in',
  'https://www.medorbits.in',
  'https://admin.medorbits.in',
  'https://staging.medorbits.in',
];

const UNTRUSTED_ORIGINS = [
  'https://attacker.example',
  'https://evil-medorbits.in',
  'https://medorbits.in.attacker.example',
  'http://medorbits.in',
  'https://fake-med-orbits.in',
];

const ALLOWED_METHODS = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'OPTIONS',
];

const ALLOWED_HEADERS = [
  'content-type',
  'authorization',
  'x-request-id',
  'idempotency-key',
];

/**
 * Execute a CORS check with a temporary allowlist.
 *
 * @param {object} options
 * @returns {Promise<object>}
 */
async function executeCors({
  origin,
  method = 'GET',
  headers = {},
  allowedOrigins = TRUSTED_ORIGINS,
} = {}) {
  return withEnvironment(
    {
      NODE_ENV: 'test',
      CORS_ALLOWED_ORIGINS: allowedOrigins.join(','),
    },
    async () => {
      const req = createMockRequest({
        method,
        headers: {
          ...headers,
          ...(origin !== undefined ? { origin } : {}),
        },
      });

      const res = createMockResponse();

      const result = applyCors(req, res);

      return {
        req,
        res,
        result,
      };
    },
  );
}

/**
 * Execute a preflight request.
 *
 * @param {object} options
 * @returns {Promise<object>}
 */
async function executePreflight({
  origin = 'https://medorbits.in',
  requestedMethod = 'POST',
  requestedHeaders = 'content-type,authorization',
  allowedOrigins = TRUSTED_ORIGINS,
  headers = {},
} = {}) {
  return withEnvironment(
    {
      NODE_ENV: 'test',
      CORS_ALLOWED_ORIGINS: allowedOrigins.join(','),
    },
    async () => {
      const req = createMockRequest({
        method: 'OPTIONS',
        headers: {
          origin,
          'access-control-request-method': requestedMethod,
          ...(requestedHeaders !== undefined
            ? {
                'access-control-request-headers': requestedHeaders,
              }
            : {}),
          ...headers,
        },
      });

      const res = createMockResponse();

      const result = handlePreflight(req, res);

      return {
        req,
        res,
        result,
      };
    },
  );
}

/**
 * Read a response header case-insensitively.
 *
 * @param {object} res
 * @param {string} name
 * @returns {unknown}
 */
function getHeader(res, name) {
  return res.getHeader(name);
}

/**
 * Parse a comma-separated header.
 *
 * @param {unknown} value
 * @returns {string[]}
 */
function parseHeaderList(value) {
  if (typeof value !== 'string') {
    return [];
  }

  return value
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Assert that an untrusted origin was not reflected.
 *
 * @param {object} res
 * @param {string} origin
 */
function assertOriginNotReflected(res, origin) {
  assert.notEqual(
    getHeader(res, 'access-control-allow-origin'),
    origin,
    'Untrusted origin must not be reflected',
  );
}

beforeEach(() => {
  // Environment values are isolated by each test helper.
});

afterEach(() => {
  // No persistent state is intentionally retained.
});

/* -------------------------------------------------------------------------- */
/* Trusted origin validation                                                  */
/* -------------------------------------------------------------------------- */

test('allows the primary production origin', async () => {
  const { res } = await executeCors({
    origin: 'https://medorbits.in',
  });

  assert.equal(
    getHeader(res, 'access-control-allow-origin'),
    'https://medorbits.in',
  );
});

test('allows the www production origin when explicitly configured', async () => {
  const { res } = await executeCors({
    origin: 'https://www.medorbits.in',
  });

  assert.equal(
    getHeader(res, 'access-control-allow-origin'),
    'https://www.medorbits.in',
  );
});

test('allows an explicitly configured administration origin', async () => {
  const { res } = await executeCors({
    origin: 'https://admin.medorbits.in',
  });

  assert.equal(
    getHeader(res, 'access-control-allow-origin'),
    'https://admin.medorbits.in',
  );
});

test('allows staging only when explicitly configured', async () => {
  const { res } = await executeCors({
    origin: 'https://staging.medorbits.in',
  });

  assert.equal(
    getHeader(res, 'access-control-allow-origin'),
    'https://staging.medorbits.in',
  );
});

test('does not allow an unconfigured subdomain', async () => {
  const { res } = await executeCors({
    origin: 'https://unknown.medorbits.in',
  });

  assertOriginNotReflected(
    res,
    'https://unknown.medorbits.in',
  );
});

test('does not allow an untrusted external origin', async () => {
  const origin = 'https://attacker.example';

  const { res } = await executeCors({ origin });

  assertOriginNotReflected(res, origin);
});

/* -------------------------------------------------------------------------- */
/* Origin spoofing and bypass attempts                                         */
/* -------------------------------------------------------------------------- */

for (const origin of UNTRUSTED_ORIGINS) {
  test(`rejects spoofed or untrusted origin: ${origin}`, async () => {
    const { res } = await executeCors({ origin });

    assertOriginNotReflected(res, origin);
  });
}

test('rejects suffix-based trusted-domain spoofing', async () => {
  const origin = 'https://medorbits.in.attacker.example';

  const { res } = await executeCors({ origin });

  assertOriginNotReflected(res, origin);
});

test('rejects prefix-based trusted-domain spoofing', async () => {
  const origin = 'https://medorbits.in.attacker';

  const { res } = await executeCors({ origin });

  assertOriginNotReflected(res, origin);
});

test('rejects HTTP origin when only HTTPS is configured', async () => {
  const { res } = await executeCors({
    origin: 'http://medorbits.in',
  });

  assertOriginNotReflected(res, 'http://medorbits.in');
});

test('does not accept a lookalike hostname', async () => {
  const origin = 'https://med0rbits.in';

  const { res } = await executeCors({ origin });

  assertOriginNotReflected(res, origin);
});

test('does not reflect arbitrary origin values', async () => {
  const origin = 'null';

  const { res } = await executeCors({ origin });

  assertOriginNotReflected(res, origin);
});

test('does not reflect an origin containing injected CRLF characters', async () => {
  const origin = 'https://medorbits.in\r\nX-Injected: true';

  const { res } = await executeCors({ origin });

  assertOriginNotReflected(res, origin);
});

test('does not accept comma-separated origin injection', async () => {
  const origin =
    'https://medorbits.in,https://attacker.example';

  const { res } = await executeCors({ origin });

  assertOriginNotReflected(res, origin);
});

test('does not accept a wildcard suffix in origin allowlist', async () => {
  const { res } = await executeCors({
    origin: 'https://sub.medorbits.in',
    allowedOrigins: ['https://*.medorbits.in'],
  });

  assertOriginNotReflected(
    res,
    'https://sub.medorbits.in',
  );
});

/* -------------------------------------------------------------------------- */
/* Missing and malformed origins                                              */
/* -------------------------------------------------------------------------- */

test('does not create an allow-origin header when Origin is missing', async () => {
  const { res } = await executeCors({});

  assert.equal(
    getHeader(res, 'access-control-allow-origin'),
    undefined,
  );
});

test('does not allow an empty origin', async () => {
  const { res } = await executeCors({
    origin: '',
  });

  assert.equal(
    getHeader(res, 'access-control-allow-origin'),
    undefined,
  );
});

test('does not allow malformed origin values', async () => {
  const { res } = await executeCors({
    origin: 'not-a-valid-origin',
  });

  assertOriginNotReflected(res, 'not-a-valid-origin');
});

/* -------------------------------------------------------------------------- */
/* Wildcard and credential exposure                                           */
/* -------------------------------------------------------------------------- */

test('does not return wildcard origin when credentials are enabled', async () => {
  const { res } = await executeCors({
    origin: 'https://medorbits.in',
    allowedOrigins: ['*'],
  });

  assert.notEqual(
    getHeader(res, 'access-control-allow-origin'),
    '*',
  );
});

test('does not grant credentials to an untrusted origin', async () => {
  const { res } = await executeCors({
    origin: 'https://attacker.example',
  });

  assert.notEqual(
    getHeader(res, 'access-control-allow-credentials'),
    'true',
  );
});

test('does not grant credentials for a null origin', async () => {
  const { res } = await executeCors({
    origin: 'null',
  });

  assert.notEqual(
    getHeader(res, 'access-control-allow-credentials'),
    'true',
  );
});

test('does not reflect arbitrary origins when credentials are enabled', async () => {
  const origin = 'https://attacker.example';

  const { res } = await executeCors({ origin });

  assert.notEqual(
    getHeader(res, 'access-control-allow-origin'),
    origin,
  );
});

/* -------------------------------------------------------------------------- */
/* Preflight request validation                                               */
/* -------------------------------------------------------------------------- */

test('handles a valid preflight request', async () => {
  const { res, result } = await executePreflight();

  assert.equal(result, true);
  assert.equal(res.statusCode, 204);
  assert.equal(res.writableEnded, true);
});

test('preflight permits an explicitly allowed origin', async () => {
  const origin = 'https://medorbits.in';

  const { res } = await executePreflight({ origin });

  assert.equal(
    getHeader(res, 'access-control-allow-origin'),
    origin,
  );
});

test('preflight rejects an untrusted origin', async () => {
  const origin = 'https://attacker.example';

  const { res } = await executePreflight({ origin });

  assertOriginNotReflected(res, origin);
});

test('preflight rejects an unsupported HTTP method', async () => {
  const { res, result } = await executePreflight({
    requestedMethod: 'TRACE',
  });

  assert.notEqual(result, true);

  assert.notEqual(
    res.statusCode,
    204,
    'Unsupported preflight method must not receive successful preflight',
  );
});

test('preflight rejects CONNECT requests', async () => {
  const { res, result } = await executePreflight({
    requestedMethod: 'CONNECT',
  });

  assert.notEqual(result, true);
  assert.notEqual(res.statusCode, 204);
});

test('preflight accepts an explicitly allowed POST method', async () => {
  const { res, result } = await executePreflight({
    requestedMethod: 'POST',
  });

  assert.equal(result, true);
  assert.equal(res.statusCode, 204);
});

test('preflight accepts an explicitly allowed DELETE method', async () => {
  const { res, result } = await executePreflight({
    requestedMethod: 'DELETE',
  });

  assert.equal(result, true);
  assert.equal(res.statusCode, 204);
});

test('preflight accepts an explicitly allowed PATCH method', async () => {
  const { res, result } = await executePreflight({
    requestedMethod: 'PATCH',
  });

  assert.equal(result, true);
  assert.equal(res.statusCode, 204);
});

/* -------------------------------------------------------------------------- */
/* Request header validation                                                  */
/* -------------------------------------------------------------------------- */

test('preflight permits content-type header', async () => {
  const { res, result } = await executePreflight({
    requestedHeaders: 'content-type',
  });

  assert.equal(result, true);

  const allowed = parseHeaderList(
    getHeader(res, 'access-control-allow-headers'),
  );

  assert.ok(allowed.includes('content-type'));
});

test('preflight permits authorization header when configured', async () => {
  const { res, result } = await executePreflight({
    requestedHeaders: 'authorization',
  });

  assert.equal(result, true);

  const allowed = parseHeaderList(
    getHeader(res, 'access-control-allow-headers'),
  );

  assert.ok(allowed.includes('authorization'));
});

test('preflight rejects unapproved request headers', async () => {
  const { res, result } = await executePreflight({
    requestedHeaders: 'x-attacker-secret',
  });

  assert.notEqual(result, true);
  assert.notEqual(res.statusCode, 204);
});

test('preflight rejects mixed approved and unapproved request headers', async () => {
  const { res, result } = await executePreflight({
    requestedHeaders: 'content-type,x-attacker-secret',
  });

  assert.notEqual(result, true);
  assert.notEqual(res.statusCode, 204);
});

test('preflight does not reflect arbitrary requested headers', async () => {
  const requestedHeader = 'x-attacker-secret';

  const { res } = await executePreflight({
    requestedHeaders: requestedHeader,
  });

  const allowedHeaders = parseHeaderList(
    getHeader(res, 'access-control-allow-headers'),
  );

  assert.equal(
    allowedHeaders.includes(requestedHeader),
    false,
  );
});

test('preflight does not accept CRLF header injection', async () => {
  const { res } = await executePreflight({
    requestedHeaders: 'content-type\r\nx-injected:true',
  });

  assert.notEqual(res.statusCode, 204);
});

/* -------------------------------------------------------------------------- */
/* Method and header response integrity                                       */
/* -------------------------------------------------------------------------- */

test('preflight allowed methods do not contain TRACE', async () => {
  const { res } = await executePreflight();

  const methods = parseHeaderList(
    getHeader(res, 'access-control-allow-methods'),
  );

  assert.equal(methods.includes('trace'), false);
});

test('preflight allowed methods do not contain CONNECT', async () => {
  const { res } = await executePreflight();

  const methods = parseHeaderList(
    getHeader(res, 'access-control-allow-methods'),
  );

  assert.equal(methods.includes('connect'), false);
});

test('preflight does not advertise arbitrary methods', async () => {
  const { res } = await executePreflight();

  const methods = parseHeaderList(
    getHeader(res, 'access-control-allow-methods'),
  );

  assert.equal(methods.includes('trace'), false);
  assert.equal(methods.includes('connect'), false);
});

test('preflight does not advertise wildcard headers', async () => {
  const { res } = await executePreflight();

  const headers = parseHeaderList(
    getHeader(res, 'access-control-allow-headers'),
  );

  assert.equal(headers.includes('*'), false);
});

/* -------------------------------------------------------------------------- */
/* Caching and origin variance                                                */
/* -------------------------------------------------------------------------- */

test('CORS response varies by Origin when origin is reflected', async () => {
  const { res } = await executeCors({
    origin: 'https://medorbits.in',
  });

  const vary = String(
    getHeader(res, 'vary') ?? '',
  ).toLowerCase();

  assert.ok(
    vary.split(',').map((item) => item.trim()).includes('origin'),
    'Vary header must include Origin',
  );
});

test('CORS does not overwrite existing Vary values', async () => {
  await withEnvironment(
    {
      NODE_ENV: 'test',
      CORS_ALLOWED_ORIGINS: TRUSTED_ORIGINS.join(','),
    },
    async () => {
      const req = createMockRequest({
        headers: {
          origin: 'https://medorbits.in',
        },
      });

      const res = createMockResponse();

      res.setHeader('Vary', 'Accept-Encoding');

      applyCors(req, res);

      const vary = String(
        getHeader(res, 'vary') ?? '',
      ).toLowerCase();

      assert.ok(vary.includes('accept-encoding'));
      assert.ok(vary.includes('origin'));
    },
  );
});

/* -------------------------------------------------------------------------- */
/* Security headers                                                           */
/* -------------------------------------------------------------------------- */

test('security headers are applied independently of CORS origin', async () => {
  const req = createMockRequest({
    headers: {
      origin: 'https://attacker.example',
    },
  });

  const res = createMockResponse();

  applySecurityHeaders(res);

  assert.ok(
    getHeader(res, 'x-content-type-options'),
    'Expected nosniff header',
  );

  assert.ok(
    getHeader(res, 'referrer-policy'),
    'Expected referrer policy header',
  );
});

test('security headers do not authorize an untrusted origin', async () => {
  const origin = 'https://attacker.example';

  const req = createMockRequest({
    headers: { origin },
  });

  const res = createMockResponse();

  applySecurityHeaders(res);
  applyCors(req, res);

  assertOriginNotReflected(res, origin);
});

test('security headers are not weakened by preflight processing', async () => {
  const req = createMockRequest({
    method: 'OPTIONS',
    headers: {
      origin: 'https://medorbits.in',
      'access-control-request-method': 'POST',
      'access-control-request-headers': 'content-type',
    },
  });

  const res = createMockResponse();

  applySecurityHeaders(res);
  handlePreflight(req, res);

  assert.equal(
    getHeader(res, 'x-content-type-options'),
    'nosniff',
  );
});

/* -------------------------------------------------------------------------- */
/* Regression tests                                                           */
/* -------------------------------------------------------------------------- */

test('CORS never reflects an arbitrary attacker origin', async () => {
  const origins = [
    'https://attacker.example',
    'https://evil-medorbits.in',
    'null',
    'http://medorbits.in',
  ];

  for (const origin of origins) {
    const { res } = await executeCors({ origin });

    assert.notEqual(
      getHeader(res, 'access-control-allow-origin'),
      origin,
    );
  }
});

test('CORS allowlist does not silently expand to wildcard', async () => {
  const { res } = await executeCors({
    origin: 'https://attacker.example',
    allowedOrigins: ['https://medorbits.in'],
  });

  assert.notEqual(
    getHeader(res, 'access-control-allow-origin'),
    '*',
  );
});

test('untrusted preflight cannot receive credential authorization', async () => {
  const { res } = await executePreflight({
    origin: 'https://attacker.example',
  });

  assert.notEqual(
    getHeader(res, 'access-control-allow-credentials'),
    'true',
  );
});
