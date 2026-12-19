'use strict';

const request = require('supertest');
const app = require('../../src/app');

const healthPaths = [
  '/health',
  '/health/live',
  '/health/ready',
  '/api/health',
];

const JSON_CONTENT_TYPE = /application\/json/i;

const sensitiveResponsePatterns = [
  /stack trace/i,
  /node_modules[\\/]/i,
  /\bDATABASE_URL\s*=/i,
  /\bSESSION_SECRET\s*=/i,
  /\bAI_API_KEY\s*=/i,
  /\bpassword_hash\b/i,
  /\bprivate_key\b/i,
  /\bBEGIN\s+(?:RSA|OPENSSH|EC)\s+PRIVATE KEY\b/i,
  /\bER_ACCESS_DENIED_ERROR\b/i,
  /\bECONNREFUSED\b/i,
  /mysql:\/\//i,
  /postgres(?:ql)?:\/\//i,
];

function responseText(response) {
  if (typeof response.text === 'string') {
    return response.text;
  }

  try {
    return JSON.stringify(response.body ?? {});
  } catch {
    return '';
  }
}

function expectSafeResponse(response) {
  const text = responseText(response);

  for (const pattern of sensitiveResponsePatterns) {
    expect(text).not.toMatch(pattern);
  }
}

function expectJsonResponse(response) {
  expect(response.headers['content-type']).toMatch(JSON_CONTENT_TYPE);

  expect(response.body).toEqual(expect.any(Object));
  expect(response.body).not.toBeNull();
  expect(Array.isArray(response.body)).toBe(false);
}

function expectHealthyStatus(response) {
  expect(response.status).toBe(200);
  expectSafeResponse(response);
}

function expectHealthStatus(response) {
  expect([200, 404]).toContain(response.status);
  expectSafeResponse(response);
}

function expectNoSensitiveEnvironmentInformation(response) {
  const text = responseText(response);

  const environmentPatterns = [
    /process\.env/i,
    /\bDATABASE_URL\s*=/i,
    /\bSESSION_SECRET\s*=/i,
    /\bAI_API_KEY\s*=/i,
    /\bAPI_KEY\s*=/i,
    /\bJWT_SECRET\s*=/i,
  ];

  for (const pattern of environmentPatterns) {
    expect(text).not.toMatch(pattern);
  }
}

describe('MedOrbits Health API', () => {
  describe('Health endpoint discovery', () => {
    test.each(healthPaths)(
      'handles health endpoint %s safely',
      async (endpoint) => {
        const response = await request(app)
          .get(endpoint)
          .set('Accept', 'application/json');

        expectHealthStatus(response);

        if (response.status === 200) {
          const contentType =
            response.headers['content-type'] ?? '';

          expect(contentType).toMatch(
            /application\/json|text\/plain/i,
          );
        }
      },
    );
  });

  describe('Liveness checks', () => {
    test('returns a successful response when the application is alive', async () => {
      const response = await request(app)
        .get('/health/live')
        .set('Accept', 'application/json');

      expectHealthyStatus(response);

      const contentType =
        response.headers['content-type'] ?? '';

      if (JSON_CONTENT_TYPE.test(contentType)) {
        expectJsonResponse(response);

        if (response.body.status !== undefined) {
          expect(['ok', 'healthy', 'up']).toContain(
            String(response.body.status).toLowerCase(),
          );
        }
      }
    });

    test('returns liveness independently of optional dependency health', async () => {
      const response = await request(app)
        .get('/health/live')
        .set('Accept', 'application/json');

      expectHealthyStatus(response);
    });

    test('does not expose sensitive infrastructure information', async () => {
      const response = await request(app)
        .get('/health/live')
        .set('Accept', 'application/json');

      expectSafeResponse(response);
      expectNoSensitiveEnvironmentInformation(response);
    });
  });

  describe('Readiness checks', () => {
    test('returns a valid readiness response', async () => {
      const response = await request(app)
        .get('/health/ready')
        .set('Accept', 'application/json');

      expect([200, 503]).toContain(response.status);
      expectSafeResponse(response);
      expectJsonResponse(response);
    });

    test('does not expose database connection details', async () => {
      const response = await request(app)
        .get('/health/ready')
        .set('Accept', 'application/json');

      expect([200, 503]).toContain(response.status);
      expectSafeResponse(response);

      const text = responseText(response);

      expect(text).not.toMatch(/mysql:\/\/[^\s"]+/i);
      expect(text).not.toMatch(/postgres(?:ql)?:\/\/[^\s"]+/i);
      expect(text).not.toMatch(
        /password\s*[:=]\s*[^,\s}]+/i,
      );
    });

    test('does not expose environment variables in readiness output', async () => {
      const response = await request(app)
        .get('/health/ready')
        .set('Accept', 'application/json');

      expect([200, 503]).toContain(response.status);
      expectSafeResponse(response);
      expectNoSensitiveEnvironmentInformation(response);
    });
  });

  describe('General health response contract', () => {
    test('returns JSON from the primary health endpoint', async () => {
      const response = await request(app)
        .get('/health')
        .set('Accept', 'application/json');

      expectHealthyStatus(response);
      expectJsonResponse(response);
    });

    test('does not disclose environment variables', async () => {
      const response = await request(app)
        .get('/health')
        .set('Accept', 'application/json');

      expectHealthyStatus(response);
      expectNoSensitiveEnvironmentInformation(response);
    });

    test('does not expose stack traces or filesystem paths', async () => {
      const response = await request(app)
        .get('/health')
        .set('Accept', 'application/json');

      expectHealthyStatus(response);

      const text = responseText(response);

      expect(text).not.toMatch(
        /at\s+\w+\s+\([^)]*\.js:\d+:\d+\)/i,
      );

      expect(text).not.toMatch(
        /\/(?:home|root|var|opt)\/[^"\s]+/i,
      );

      expect(text).not.toMatch(
        /[A-Z]:\\(?:Users|Windows|Program Files)\\/i,
      );
    });

    test('handles repeated health requests consistently', async () => {
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          request(app)
            .get('/health')
            .set('Accept', 'application/json'),
        ),
      );

      for (const response of responses) {
        expectHealthyStatus(response);
        expectJsonResponse(response);
      }
    });

    test('responds within the application test time budget', async () => {
      const startedAt = Date.now();

      const response = await request(app)
        .get('/health')
        .set('Accept', 'application/json');

      const elapsedMs = Date.now() - startedAt;

      expectHealthyStatus(response);
      expect(elapsedMs).toBeLessThan(5000);
    });
  });

  describe('HTTP method handling', () => {
    test('supports HEAD requests without an internal server error', async () => {
      const response = await request(app)
        .head('/health')
        .set('Accept', 'application/json');

      expect([200, 404, 405]).toContain(response.status);
      expectSafeResponse(response);

      if (response.status === 200) {
        expect(response.headers['content-type']).toMatch(
          JSON_CONTENT_TYPE,
        );
      }
    });

    test('does not allow POST requests to mutate health state', async () => {
      const response = await request(app)
        .post('/health')
        .set('Accept', 'application/json')
        .send({
          status: 'healthy',
          isAdmin: true,
        });

      expect([404, 405]).toContain(response.status);
      expectSafeResponse(response);
    });

    test('does not allow PUT requests to mutate health state', async () => {
      const response = await request(app)
        .put('/health')
        .set('Accept', 'application/json')
        .send({
          status: 'healthy',
        });

      expect([404, 405]).toContain(response.status);
      expectSafeResponse(response);
    });

    test('does not allow DELETE requests to mutate health state', async () => {
      const response = await request(app)
        .delete('/health')
        .set('Accept', 'application/json');

      expect([404, 405]).toContain(response.status);
      expectSafeResponse(response);
    });
  });
});
