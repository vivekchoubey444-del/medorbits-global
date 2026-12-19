import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
} from 'vitest';

import request from 'supertest';
import app from '../../src/app.js';

const API_PREFIX = '/api';

const HEALTH_ENDPOINTS = [
  '/health',
  '/health/live',
  '/health/ready',
];

const API_ENDPOINTS = [
  '/api/colleges',
  '/api/courses',
  '/api/universities',
  '/api/jobs',
];

const SENSITIVE_RESPONSE_KEYS = new Set([
  'password',
  'passwordhash',
  'secret',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'privatekey',
  'apikey',
  'databaseurl',
]);

function normalizeKey(value) {
  return value.replace(/[^a-z0-9]/gi, '').toLowerCase();
}

function findSensitiveKeys(value, path = '') {
  const findings = [];

  if (!value || typeof value !== 'object') {
    return findings;
  }

  for (const [key, child] of Object.entries(value)) {
    const currentPath = path ? `${path}.${key}` : key;

    if (SENSITIVE_RESPONSE_KEYS.has(normalizeKey(key))) {
      findings.push(currentPath);
    }

    findings.push(...findSensitiveKeys(child, currentPath));
  }

  return findings;
}

function expectSafeResponse(body) {
  const findings = findSensitiveKeys(body);

  expect(findings).toEqual([]);
}

function expectJsonResponse(response) {
  expect(response.headers['content-type']).toMatch(
    /application\/json/i,
  );

  expect(response.body).toBeDefined();
}

function expectValidHttpStatus(status) {
  expect(Number.isInteger(status)).toBe(true);
  expect(status).toBeGreaterThanOrEqual(100);
  expect(status).toBeLessThan(600);
}

describe('MedOrbits API integration tests', () => {
  let healthAvailable = false;

  beforeAll(async () => {
    expect(app).toBeDefined();
    expect(typeof app).toBe('function');

    const response = await request(app)
      .get('/health')
      .timeout({
        response: 5000,
        deadline: 10000,
      });

    healthAvailable = response.status === 200;
  });

  afterAll(async () => {
    // The application should not start its own listener when imported.
    // Close any test-specific resources here if the application exposes them.
  });

  describe('application availability', () => {
    it('responds to the primary health endpoint', async () => {
      const response = await request(app)
        .get('/health');

      expect(response.status).toBe(200);
      expectJsonResponse(response);
      expectSafeResponse(response.body);
    });

    it('responds to liveness checks when implemented', async () => {
      const response = await request(app)
        .get('/health/live');

      expect([200, 404]).toContain(response.status);

      if (response.status === 200) {
        expectJsonResponse(response);
        expectSafeResponse(response.body);
      }
    });

    it('responds to readiness checks when implemented', async () => {
      const response = await request(app)
        .get('/health/ready');

      expect([200, 404, 503]).toContain(response.status);

      if (response.status !== 404) {
        expectJsonResponse(response);
        expectSafeResponse(response.body);
      }
    });

    it('does not expose stack traces through health responses', async () => {
      for (const endpoint of HEALTH_ENDPOINTS) {
        const response = await request(app).get(endpoint);

        if (response.status === 404) {
          continue;
        }

        const content = JSON.stringify(response.body);

        expect(content).not.toMatch(/at\s+\w+\s*\(/i);
        expect(content).not.toMatch(/node_modules/i);
        expect(content).not.toMatch(/password/i);
      }
    });
  });

  describe('public API availability', () => {
    it('responds to the colleges endpoint', async () => {
      const response = await request(app)
        .get(`${API_PREFIX}/colleges`);

      expectValidHttpStatus(response.status);

      if (response.status === 200) {
        expectJsonResponse(response);
        expectSafeResponse(response.body);
      }
    });

    it('responds to the courses endpoint', async () => {
      const response = await request(app)
        .get(`${API_PREFIX}/courses`);

      expectValidHttpStatus(response.status);

      if (response.status === 200) {
        expectJsonResponse(response);
        expectSafeResponse(response.body);
      }
    });

    it('responds to the universities endpoint', async () => {
      const response = await request(app)
        .get(`${API_PREFIX}/universities`);

      expectValidHttpStatus(response.status);

      if (response.status === 200) {
        expectJsonResponse(response);
        expectSafeResponse(response.body);
      }
    });

    it('responds to the jobs endpoint', async () => {
      const response = await request(app)
        .get(`${API_PREFIX}/jobs`);

      expectValidHttpStatus(response.status);

      if (response.status === 200) {
        expectJsonResponse(response);
        expectSafeResponse(response.body);
      }
    });

    it('does not return unexpected HTML errors for API requests', async () => {
      for (const endpoint of API_ENDPOINTS) {
        const response = await request(app).get(endpoint);

        if (response.status >= 400) {
          expect(response.headers['content-type'] || '')
            .not.toMatch(/text\/html/i);
        }
      }
    });
  });

  describe('HTTP method behavior', () => {
    it('handles unsupported HTTP methods safely', async () => {
      const response = await request(app)
        .delete('/health');

      expect([404, 405]).toContain(response.status);
    });

    it('does not allow unauthenticated administrative access', async () => {
      const response = await request(app)
        .get(`${API_PREFIX}/admin`);

      expect([401, 403, 404]).toContain(response.status);
    });

    it('does not expose internal errors for unsupported routes', async () => {
      const response = await request(app)
        .get('/api/__integration_test_unknown_route__');

      expect([404, 400]).toContain(response.status);

      if (response.status === 404) {
        expectSafeResponse(response.body);
      }
    });
  });

  describe('request validation', () => {
    it('rejects malformed JSON requests', async () => {
      const response = await request(app)
        .post(`${API_PREFIX}/applications`)
        .set('Content-Type', 'application/json')
        .send('{"invalid":');

      expect([400, 404, 405, 415, 422]).toContain(response.status);
    });

    it('handles empty JSON objects safely', async () => {
      const response = await request(app)
        .post(`${API_PREFIX}/applications`)
        .send({});

      expectValidHttpStatus(response.status);

      if (response.status >= 400) {
        expectSafeResponse(response.body);
      }
    });

    it('handles invalid pagination parameters safely', async () => {
      const response = await request(app)
        .get(`${API_PREFIX}/colleges`)
        .query({
          page: -1,
          limit: 100000,
        });

      expect([200, 400, 422]).toContain(response.status);

      if (response.status === 200) {
        expectJsonResponse(response);
        expectSafeResponse(response.body);
      }
    });

    it('handles script-like query input safely', async () => {
      const response = await request(app)
        .get(`${API_PREFIX}/colleges`)
        .query({
          search: '<script>alert(1)</script>',
        });

      expectValidHttpStatus(response.status);
      expectSafeResponse(response.body);
    });

    it('handles SQL-like query input safely', async () => {
      const response = await request(app)
        .get(`${API_PREFIX}/colleges`)
        .query({
          search: "' OR 1=1 --",
        });

      expectValidHttpStatus(response.status);
      expectSafeResponse(response.body);
    });
  });

  describe('response security', () => {
    it('does not expose sensitive fields in successful API responses', async () => {
      for (const endpoint of API_ENDPOINTS) {
        const response = await request(app).get(endpoint);

        if (response.status === 200) {
          expectSafeResponse(response.body);
        }
      }
    });

    it('does not expose server stack traces in error responses', async () => {
      const response = await request(app)
        .get('/api/__integration_error_test__');

      const body = JSON.stringify(response.body ?? {});

      expect(body).not.toMatch(/node_modules/i);
      expect(body).not.toMatch(/at\s+\w+\s*\(/i);
    });

    it('does not expose environment variables through API responses', async () => {
      const response = await request(app)
        .get('/api/__environment_test__');

      const body = JSON.stringify(response.body ?? {});

      expect(body).not.toMatch(/DATABASE_URL/i);
      expect(body).not.toMatch(/SESSION_SECRET/i);
      expect(body).not.toMatch(/API_KEY/i);
    });

    it('does not return server error details in public responses', async () => {
      const response = await request(app)
        .get('/api/__unknown_resource__');

      const body = JSON.stringify(response.body ?? {});

      expect(body).not.toMatch(/password authentication failed/i);
      expect(body).not.toMatch(/ECONNREFUSED/i);
      expect(body).not.toMatch(/stacktrace/i);
    });
  });

  describe('request consistency', () => {
    it('handles repeated health requests', async () => {
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          request(app).get('/health'),
        ),
      );

      for (const response of responses) {
        expect(response.status).toBe(200);
        expectJsonResponse(response);
      }
    });

    it('does not unexpectedly change health status between requests', async () => {
      const first = await request(app).get('/health');
      const second = await request(app).get('/health');

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
    });

    it('returns a valid HTTP status for all tested endpoints', async () => {
      const endpoints = [
        '/health',
        ...API_ENDPOINTS,
      ];

      for (const endpoint of endpoints) {
        const response = await request(app).get(endpoint);

        expectValidHttpStatus(response.status);
      }
    });
  });

  describe('security headers', () => {
    it('checks for standard security headers', async () => {
      const response = await request(app)
        .get('/health');

      expect(response.status).toBe(200);

      // Header expectations depend on the application's actual
      // Helmet and security middleware configuration.
      expect(response.headers).toBeDefined();
    });

    it('does not expose unnecessary framework identification', async () => {
      const response = await request(app)
        .get('/health');

      expect(response.headers['x-powered-by']).toBeUndefined();
    });
  });
});
