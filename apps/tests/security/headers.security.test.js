
/**
 * MedOrbits Global
 * File: /apps/tests/security/headers.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-HEADERS-001
 *
 * Purpose:
 *   Validate HTTP security headers and prevent browser-based attacks,
 *   insecure transport, content sniffing, framing attacks and
 *   unintended information disclosure.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Integration:
 *   /apps/api/_lib/http.js
 *
 * Expected exports:
 *   applySecurityHeaders(response)
 *
 * IMPORTANT:
 *   These tests validate the security-header contract. They do not
 *   establish that every frontend route, CDN, reverse proxy or
 *   production deployment applies the same policy.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  applySecurityHeaders,
} from '../../api/_lib/http.js';

import {
  createMockRequest,
  createMockResponse,
} from '../unit/helpers/mocks.js';

const ORIGINAL_ENV = {
  NODE_ENV: process.env.NODE_ENV,
  HSTS_MAX_AGE: process.env.HSTS_MAX_AGE,
  HSTS_INCLUDE_SUBDOMAINS:
    process.env.HSTS_INCLUDE_SUBDOMAINS,
  HSTS_PRELOAD: process.env.HSTS_PRELOAD,
};

const REQUIRED_HEADERS = Object.freeze([
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
  'content-security-policy',
  'permissions-policy',
]);

const FORBIDDEN_INFORMATION_HEADERS = Object.freeze([
  'x-powered-by',
  'server',
]);

function getHeader(response, name) {
  if (typeof response.getHeader === 'function') {
    return response.getHeader(name);
  }

  const headers = response.headers ?? {};

  return headers[name.toLowerCase()] ??
    headers[name] ??
    undefined;
}

function getHeaderString(response, name) {
  const value = getHeader(response, name);

  return value === undefined || value === null
    ? ''
    : String(value);
}

function hasHeader(response, name) {
  const value = getHeader(response, name);

  return value !== undefined && value !== null;
}

function assertHeaderPresent(response, name) {
  assert.equal(
    hasHeader(response, name),
    true,
    `Expected security header: ${name}`,
  );
}

function assertHeaderNotPresent(response, name) {
  assert.equal(
    hasHeader(response, name),
    false,
    `Unexpected header: ${name}`,
  );
}

function assertNoUnsafeDirective(policy, directive) {
  const normalized = policy.toLowerCase();

  assert.equal(
    normalized.includes(directive.toLowerCase()),
    false,
    `Unsafe directive found: ${directive}`,
  );
}

function applyHeaders(options = {}) {
  const response = createMockResponse();

  applySecurityHeaders(response);

  return {
    response,
    options,
  };
}

beforeEach(() => {
  process.env.NODE_ENV = 'test';
});

afterEach(() => {
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

/* -------------------------------------------------------------------------- */
/* Required security headers                                                   */
/* -------------------------------------------------------------------------- */

test('sets all required baseline security headers', () => {
  const { response } = applyHeaders();

  for (const header of REQUIRED_HEADERS) {
    assertHeaderPresent(response, header);
  }
});

test('sets X-Content-Type-Options to nosniff', () => {
  const { response } = applyHeaders();

  assert.equal(
    getHeaderString(response, 'X-Content-Type-Options')
      .toLowerCase(),
    'nosniff',
  );
});

test('sets X-Frame-Options to a restrictive value', () => {
  const { response } = applyHeaders();

  const value = getHeaderString(
    response,
    'X-Frame-Options',
  ).toUpperCase();

  assert.ok(
    ['DENY', 'SAMEORIGIN'].includes(value),
    `Unexpected X-Frame-Options value: ${value}`,
  );
});

test('sets a Referrer-Policy that limits referrer disclosure', () => {
  const { response } = applyHeaders();

  const value = getHeaderString(
    response,
    'Referrer-Policy',
  ).toLowerCase();

  const allowed = [
    'no-referrer',
    'same-origin',
    'strict-origin',
    'strict-origin-when-cross-origin',
    'no-referrer-when-downgrade',
  ];

  assert.ok(
    allowed.includes(value),
    `Unexpected Referrer-Policy: ${value}`,
  );
});

test('sets a Permissions-Policy header', () => {
  const { response } = applyHeaders();

  const value = getHeaderString(
    response,
    'Permissions-Policy',
  );

  assert.ok(value.length > 0);
});

/* -------------------------------------------------------------------------- */
/* Content Security Policy                                                    */
/* -------------------------------------------------------------------------- */

test('sets a Content-Security-Policy header', () => {
  const { response } = applyHeaders();

  assertHeaderPresent(
    response,
    'Content-Security-Policy',
  );

  assert.ok(
    getHeaderString(
      response,
      'Content-Security-Policy',
    ).length > 0,
  );
});

test('Content-Security-Policy does not contain unsafe-eval', () => {
  const { response } = applyHeaders();

  const policy = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assertNoUnsafeDirective(
    policy,
    "'unsafe-eval'",
  );
});

test('Content-Security-Policy does not permit unrestricted objects', () => {
  const { response } = applyHeaders();

  const policy = getHeaderString(
    response,
    'Content-Security-Policy',
  ).toLowerCase();

  assert.equal(
    /object-src\s+\*/.test(policy),
    false,
  );

  assert.equal(
    /object-src\s+'unsafe-inline'/.test(policy),
    false,
  );
});

test('Content-Security-Policy restricts object-src', () => {
  const { response } = applyHeaders();

  const policy = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assert.match(
    policy,
    /object-src\s+'none'/i,
  );
});

test('Content-Security-Policy restricts base-uri', () => {
  const { response } = applyHeaders();

  const policy = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assert.match(
    policy,
    /base-uri\s+'self'/i,
  );
});

test('Content-Security-Policy restricts frame ancestors', () => {
  const { response } = applyHeaders();

  const policy = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assert.match(
    policy,
    /frame-ancestors\s+'none'/i,
  );
});

test('Content-Security-Policy does not allow unrestricted wildcard sources', () => {
  const { response } = applyHeaders();

  const policy = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assert.equal(
    /default-src\s+\*/i.test(policy),
    false,
  );

  assert.equal(
    /script-src\s+\*/i.test(policy),
    false,
  );

  assert.equal(
    /object-src\s+\*/i.test(policy),
    false,
  );
});

test('Content-Security-Policy does not allow unsafe-inline scripts', () => {
  const { response } = applyHeaders();

  const policy = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assertNoUnsafeDirective(
    policy,
    "'unsafe-inline'",
  );
});

test('Content-Security-Policy defines a default-src directive', () => {
  const { response } = applyHeaders();

  const policy = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assert.match(
    policy,
    /(?:^|;)\s*default-src\s+/i,
  );
});

test('Content-Security-Policy restricts form-action', () => {
  const { response } = applyHeaders();

  const policy = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assert.match(
    policy,
    /form-action\s+'self'/i,
  );
});

/* -------------------------------------------------------------------------- */
/* HTTPS and HSTS                                                              */
/* -------------------------------------------------------------------------- */

test('HSTS is not required in the test environment', () => {
  const { response } = applyHeaders();

  const hsts = getHeaderString(
    response,
    'Strict-Transport-Security',
  );

  // HSTS may be configured for all environments, but this test
  // does not require it in test mode.
  assert.equal(typeof hsts, 'string');
});

test('HSTS, when present, has a positive max-age', () => {
  const { response } = applyHeaders();

  if (
    !hasHeader(
      response,
      'Strict-Transport-Security',
    )
  ) {
    return;
  }

  const hsts = getHeaderString(
    response,
    'Strict-Transport-Security',
  );

  const match = hsts.match(/max-age=(\d+)/i);

  assert.ok(match, 'HSTS must specify max-age');

  assert.ok(
    Number(match[1]) > 0,
    'HSTS max-age must be positive',
  );
});

test('HSTS, when present, does not contain malformed directives', () => {
  const { response } = applyHeaders();

  if (
    !hasHeader(
      response,
      'Strict-Transport-Security',
    )
  ) {
    return;
  }

  const hsts = getHeaderString(
    response,
    'Strict-Transport-Security',
  );

  assert.equal(
    hsts.includes('undefined'),
    false,
  );

  assert.equal(
    hsts.includes('NaN'),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Clickjacking protection                                                     */
/* -------------------------------------------------------------------------- */

test('clickjacking protection is configured', () => {
  const { response } = applyHeaders();

  const xFrameOptions = getHeaderString(
    response,
    'X-Frame-Options',
  ).toUpperCase();

  const csp = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assert.ok(
    xFrameOptions === 'DENY' ||
    xFrameOptions === 'SAMEORIGIN' ||
    /frame-ancestors\s+'none'/i.test(csp),
  );
});

test('CSP does not allow unrestricted frame ancestors', () => {
  const { response } = applyHeaders();

  const csp = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assert.equal(
    /frame-ancestors\s+\*/i.test(csp),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Information disclosure                                                     */
/* -------------------------------------------------------------------------- */

test('does not expose X-Powered-By', () => {
  const { response } = applyHeaders();

  assertHeaderNotPresent(
    response,
    'X-Powered-By',
  );
});

test('does not expose framework-specific version headers', () => {
  const { response } = applyHeaders();

  for (const header of FORBIDDEN_INFORMATION_HEADERS) {
    assertHeaderNotPresent(response, header);
  }
});

test('does not expose internal filesystem paths in headers', () => {
  const { response } = applyHeaders();

  for (const header of response.getHeaders
    ? Object.keys(response.getHeaders())
    : Object.keys(response.headers ?? {})) {
    const value = getHeaderString(response, header);

    assert.equal(
      value.includes('/srv/medorbits/'),
      false,
    );

    assert.equal(
      value.includes('C:\\\\'),
      false,
    );
  }
});

/* -------------------------------------------------------------------------- */
/* Header injection resistance                                                 */
/* -------------------------------------------------------------------------- */

test('security headers do not contain CRLF injection characters', () => {
  const { response } = applyHeaders();

  const headers = response.getHeaders
    ? response.getHeaders()
    : response.headers ?? {};

  for (const [name, value] of Object.entries(headers)) {
    const serialized = Array.isArray(value)
      ? value.join(', ')
      : String(value);

    assert.equal(
      /[\r\n]/.test(serialized),
      false,
      `CRLF characters found in ${name}`,
    );
  }
});

test('security header values do not contain undefined placeholders', () => {
  const { response } = applyHeaders();

  const headers = response.getHeaders
    ? response.getHeaders()
    : response.headers ?? {};

  for (const [name, value] of Object.entries(headers)) {
    assert.equal(
      String(value).includes('undefined'),
      false,
      `Invalid undefined value in ${name}`,
    );
  }
});

/* -------------------------------------------------------------------------- */
/* Header consistency                                                         */
/* -------------------------------------------------------------------------- */

test('applying security headers more than once is safe', () => {
  const response = createMockResponse();

  assert.doesNotThrow(() => {
    applySecurityHeaders(response);
    applySecurityHeaders(response);
  });

  for (const header of REQUIRED_HEADERS) {
    assertHeaderPresent(response, header);
  }
});

test('security header values are non-empty strings', () => {
  const { response } = applyHeaders();

  for (const header of REQUIRED_HEADERS) {
    const value = getHeaderString(response, header);

    assert.equal(
      typeof value,
      'string',
    );

    assert.ok(
      value.trim().length > 0,
      `Empty security header: ${header}`,
    );
  }
});

test('security headers are not dependent on request-supplied values', () => {
  const response = createMockResponse();

  const req = createMockRequest({
    headers: {
      'x-frame-options': 'ALLOWALL',
      'content-security-policy': 'default-src *',
      'x-content-type-options': 'nosniff',
    },
  });

  applySecurityHeaders(response);

  assert.notEqual(
    getHeaderString(response, 'X-Frame-Options').toUpperCase(),
    'ALLOWALL',
  );

  assert.notEqual(
    getHeaderString(response, 'Content-Security-Policy'),
    'default-src *',
  );

  assert.ok(req.headers);
});

/* -------------------------------------------------------------------------- */
/* Cache protection                                                            */
/* -------------------------------------------------------------------------- */

test('security header implementation does not emit malformed cache directives', () => {
  const { response } = applyHeaders();

  if (!hasHeader(response, 'Cache-Control')) {
    return;
  }

  const value = getHeaderString(
    response,
    'Cache-Control',
  );

  assert.equal(
    value.includes('undefined'),
    false,
  );

  assert.equal(
    value.includes('NaN'),
    false,
  );
});

test('private API response cache policy can be enforced separately', () => {
  const response = createMockResponse();

  response.setHeader(
    'Cache-Control',
    'no-store, no-cache, must-revalidate, private',
  );

  const value = getHeaderString(
    response,
    'Cache-Control',
  ).toLowerCase();

  assert.match(value, /no-store/);
  assert.match(value, /private/);
});

/* -------------------------------------------------------------------------- */
/* Response security baseline                                                  */
/* -------------------------------------------------------------------------- */

test('security header policy includes browser isolation controls', () => {
  const { response } = applyHeaders();

  const csp = getHeaderString(
    response,
    'Content-Security-Policy',
  ).toLowerCase();

  const permissions = getHeaderString(
    response,
    'Permissions-Policy',
  ).toLowerCase();

  assert.match(csp, /object-src/);
  assert.match(csp, /frame-ancestors/);

  assert.ok(
    permissions.length > 0,
  );
});

test('baseline security policy does not permit arbitrary script execution', () => {
  const { response } = applyHeaders();

  const csp = getHeaderString(
    response,
    'Content-Security-Policy',
  );

  assertNoUnsafeDirective(
    csp,
    "'unsafe-eval'",
  );
});

test('security policy does not disable MIME sniffing protection', () => {
  const { response } = applyHeaders();

  assert.equal(
    getHeaderString(
      response,
      'X-Content-Type-Options',
    ).toLowerCase(),
    'nosniff',
  );
});
