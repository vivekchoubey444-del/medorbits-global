'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: tests/database/health.test.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Test database health, liveness, and readiness endpoints.
 *
 * Architecture:
 *   React Frontend -> Express API -> PostgreSQL
 *
 * Expected endpoints:
 *   GET /health/live
 *   GET /health/ready
 *   GET /health
 *
 * Requirements:
 *   - Node.js >= 22.19.0
 *   - Running backend API for integration tests
 *
 * Execution:
 *   node --test tests/database/health.test.js
 *
 * Environment:
 *   HEALTH_BASE_URL=http://127.0.0.1:3000
 *   HEALTH_TIMEOUT_MS=5000
 *
 * Security:
 *   - Never logs database credentials.
 *   - Never prints connection strings.
 *   - Never executes database mutations.
 * =============================================================================
 */

const test = require('node:test');
const assert = require('node:assert/strict');

// =============================================================================
// ENVIRONMENT
// =============================================================================

const BASE_URL = (
  process.env.HEALTH_BASE_URL ||
  'http://127.0.0.1:3000'
).replace(/\/+$/, '');

const TIMEOUT_MS = Number(
  process.env.HEALTH_TIMEOUT_MS || 5000
);

const ENDPOINTS = Object.freeze({
  live: '/health/live',
  ready: '/health/ready',
  health: '/health'
});

// =============================================================================
// ENVIRONMENT VALIDATION
// =============================================================================

function validateEnvironment() {
  assert.ok(
    Number.isFinite(TIMEOUT_MS) && TIMEOUT_MS >= 1000,
    'HEALTH_TIMEOUT_MS must be at least 1000 milliseconds'
  );

  let parsed;

  try {
    parsed = new URL(BASE_URL);
  } catch {
    assert.fail('HEALTH_BASE_URL must be a valid URL');
  }

  assert.ok(
    ['http:', 'https:'].includes(parsed.protocol),
    'Health endpoint must use HTTP or HTTPS'
  );

  if (process.env.NODE_ENV === 'production') {
    assert.equal(
      parsed.protocol,
      'https:',
      'Production health tests must use HTTPS'
    );
  }
}

// =============================================================================
// HTTP HELPERS
// =============================================================================

async function requestHealth(endpoint, options = {}) {
  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    TIMEOUT_MS
  );

  try {
    return await fetch(
      `${BASE_URL}${endpoint}`,
      {
        method: 'GET',
        redirect: 'error',
        cache: 'no-store',
        headers: {
          Accept: 'application/json'
        },
        signal: controller.signal,
        ...options
      }
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function readJson(response) {
  const contentType = response.headers.get('content-type') || '';

  assert.ok(
    contentType.toLowerCase().includes('application/json'),
    'Health endpoint must return JSON'
  );

  const body = await response.json();

  assert.ok(
    body &&
    typeof body === 'object' &&
    !Array.isArray(body),
    'Health response must be a JSON object'
  );

  return body;
}

function assertNoSensitiveFields(value, currentPath = '') {
  const forbiddenKeys = new Set([
    'password',
    'passwd',
    'secret',
    'privatekey',
    'connectionstring',
    'databaseurl',
    'host',
    'port',
    'username',
    'credentials',
    'stack',
    'stacktrace'
  ]);

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      assertNoSensitiveFields(
        item,
        `${currentPath}[${index}]`
      );
    });

    return;
  }

  if (!value || typeof value !== 'object') {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    const normalizedKey = key
      .replace(/[_-]/g, '')
      .toLowerCase();

    assert.ok(
      !forbiddenKeys.has(normalizedKey),
      `Sensitive response field exposed: ${currentPath}.${key}`
    );

    assertNoSensitiveFields(
      child,
      currentPath
        ? `${currentPath}.${key}`
        : key
    );
  }
}

// =============================================================================
// TEST RUNNER CONFIGURATION
// =============================================================================

const SKIP_LIVE_TESTS =
  process.env.SKIP_DATABASE_HEALTH_TESTS === 'true';

test(
  'Environment: health-test configuration is valid',
  () => {
    validateEnvironment();
  }
);

// =============================================================================
// API LIVENESS
// =============================================================================

test(
  'Liveness: backend responds successfully',
  {
    skip: SKIP_LIVE_TESTS
  },
  async () => {
    const response = await requestHealth(
      ENDPOINTS.live
    );

    assert.equal(
      response.status,
      200,
      'Liveness endpoint must return HTTP 200'
    );

    const body = await readJson(response);

    assert.ok(
      ['ok', 'healthy', 'alive'].includes(
        String(body.status).toLowerCase()
      ),
      'Liveness status must indicate a healthy process'
    );
  }
);

// =============================================================================
// DATABASE READINESS
// =============================================================================

test(
  'Readiness: database status is explicitly reported',
  {
    skip: SKIP_LIVE_TESTS
  },
  async () => {
    const response = await requestHealth(
      ENDPOINTS.ready
    );

    assert.ok(
      [200, 503].includes(response.status),
      'Readiness must return HTTP 200 or 503'
    );

    const body = await readJson(response);

    assert.ok(
      body.database &&
      typeof body.database === 'object',
      'Readiness response must contain database status'
    );

    assert.ok(
      ['ready', 'connected', 'unavailable', 'disconnected', 'degraded'].includes(
        body.database.status
      ),
      'Database readiness status is invalid'
    );

    if (response.status === 200) {
      assert.ok(
        ['ready', 'connected'].includes(body.database.status),
        'HTTP 200 must indicate database readiness'
      );
    }

    if (response.status === 503) {
      assert.ok(
        ['unavailable', 'disconnected', 'degraded'].includes(
          body.database.status
        ),
        'HTTP 503 must indicate database unavailability'
      );
    }
  }
);

// =============================================================================
// GENERAL HEALTH ENDPOINT
// =============================================================================

test(
  'Health: general endpoint returns a structured response',
  {
    skip: SKIP_LIVE_TESTS
  },
  async () => {
    const response = await requestHealth(
      ENDPOINTS.health
    );

    assert.ok(
      [200, 503].includes(response.status),
      'Health endpoint must return HTTP 200 or 503'
    );

    const body = await readJson(response);

    assertNonEmptyStatus(body.status);
  }
);

function assertNonEmptyStatus(status) {
  assert.ok(
    typeof status === 'string' &&
    status.trim().length > 0,
    'Health response must contain a status'
  );
}

// =============================================================================
// RESPONSE SECURITY
// =============================================================================

test(
  'Security: readiness endpoint does not expose sensitive fields',
  {
    skip: SKIP_LIVE_TESTS
  },
  async () => {
    const response = await requestHealth(
      ENDPOINTS.ready
    );

    assert.ok(
      [200, 503].includes(response.status),
      'Unexpected readiness HTTP status'
    );

    const body = await readJson(response);

    assertNoSensitiveFields(body);
  }
);

test(
  'Security: health endpoint does not expose sensitive fields',
  {
    skip: SKIP_LIVE_TESTS
  },
  async () => {
    const response = await requestHealth(
      ENDPOINTS.health
    );

    assert.ok(
      [200, 503].includes(response.status),
      'Unexpected health HTTP status'
    );

    const body = await readJson(response);

    assertNoSensitiveFields(body);
  }
);

// =============================================================================
// RESPONSE CACHE POLICY
// =============================================================================

test(
  'Security: health responses are not cached',
  {
    skip: SKIP_LIVE_TESTS
  },
  async () => {
    const response = await requestHealth(
      ENDPOINTS.ready
    );

    const cacheControl = (
      response.headers.get('cache-control') || ''
    ).toLowerCase();

    assert.ok(
      cacheControl.includes('no-store') ||
      cacheControl.includes('no-cache'),
      'Health response should include a no-store or no-cache policy'
    );
  }
);

// =============================================================================
// CONTENT SECURITY
// =============================================================================

test(
  'Security: health endpoints do not redirect',
  {
    skip: SKIP_LIVE_TESTS
  },
  async () => {
    const response = await requestHealth(
      ENDPOINTS.ready
    );

    assert.ok(
      response.status < 300 || response.status >= 400,
      'Health endpoint must not redirect'
    );
  }
);

// =============================================================================
// RESPONSE TIME
// =============================================================================

test(
  'Performance: readiness endpoint responds within configured timeout',
  {
    skip: SKIP_LIVE_TESTS
  },
  async () => {
    const startedAt = Date.now();

    const response = await requestHealth(
      ENDPOINTS.ready
    );

    const elapsed = Date.now() - startedAt;

    assert.ok(
      [200, 503].includes(response.status),
      'Readiness endpoint returned an unexpected status'
    );

    assert.ok(
      elapsed <= TIMEOUT_MS,
      `Readiness request exceeded ${TIMEOUT_MS}ms`
    );
  }
);

// =============================================================================
// FAILURE REPORTING
// =============================================================================

test(
  'Readiness: unavailable database is not reported as ready',
  {
    skip: SKIP_LIVE_TESTS
  },
  async () => {
    const response = await requestHealth(
      ENDPOINTS.ready
    );

    const body = await readJson(response);

    if (
      body.database?.status === 'unavailable' ||
      body.database?.status === 'disconnected' ||
      body.database?.status === 'degraded'
    ) {
      assert.equal(
        response.status,
        503,
        'An unavailable database must not return HTTP 200'
      );
    }
  }
);

// =============================================================================
// TEST COMPLETION
// =============================================================================

test(
  'Health suite: required endpoint definitions are valid',
  () => {
    for (const [name, endpoint] of Object.entries(ENDPOINTS)) {
      assert.ok(
        typeof endpoint === 'string' &&
        endpoint.startsWith('/health'),
        `Invalid ${name} endpoint`
      );
    }
  }
);
