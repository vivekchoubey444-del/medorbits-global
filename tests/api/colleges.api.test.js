'use strict';

const request = require('supertest');
const app = require('../../src/app');

const BASE_URL = '/api/colleges';
const JSON_CONTENT_TYPE = /application\/json/i;

const sensitiveResponsePatterns = [
  /stack trace/i,
  /node_modules[\\/]/i,
  /\bsqlstate\b/i,
  /\bDATABASE_URL\s*=/i,
  /\bSESSION_SECRET\s*=/i,
  /\bAI_API_KEY\s*=/i,
  /\bpassword_hash\b/i,
  /\bpasswordHash\b/i,
  /\bprivate_key\b/i,
  /\bsecret_access_key\b/i,
  /\bmysql:\/\//i,
  /\bpostgres(?:ql)?:\/\//i,
  /\bBEGIN\s+(?:RSA|OPENSSH|EC)\s+PRIVATE KEY\b/i,
];

const forbiddenFields = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'clientsecret',
  'client_secret',
  'privatekey',
  'private_key',
  'databaseurl',
  'database_url',
  'sessionsecret',
  'session_secret',
  'aiapikey',
  'ai_api_key',
  'secretaccesskey',
  'secret_access_key',
]);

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

function normalizeFieldName(value) {
  return String(value).replace(/[^a-z0-9]/gi, '').toLowerCase();
}

function expectJsonResponse(response) {
  expect(response.headers['content-type']).toMatch(
    JSON_CONTENT_TYPE,
  );

  expect(response.body).toEqual(expect.any(Object));
  expect(response.body).not.toBeNull();
  expect(Array.isArray(response.body)).toBe(false);
}

function expectSafeResponse(response) {
  const text = responseText(response);

  for (const pattern of sensitiveResponsePatterns) {
    expect(text).not.toMatch(pattern);
  }
}

function expectNoSensitiveFields(value) {
  if (Array.isArray(value)) {
    for (const item of value) {
      expectNoSensitiveFields(item);
    }

    return;
  }

  if (!value || typeof value !== 'object') {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    expect(forbiddenFields.has(normalizeFieldName(key))).toBe(
      false,
    );

    expectNoSensitiveFields(child);
  }
}

function expectSafeError(response) {
  expectSafeResponse(response);
  expectNoSensitiveFields(response.body);
}

function getResponseData(body) {
  if (Array.isArray(body)) {
    return body;
  }

  if (!body || typeof body !== 'object') {
    return null;
  }

  const candidates = [
    body.data,
    body.colleges,
    body.items,
    body.results,
    body.data?.colleges,
    body.data?.items,
    body.data?.results,
  ];

  return candidates.find(Array.isArray) ?? null;
}

function getCollegeIdentifier(college) {
  return (
    college?.id ??
    college?.collegeId ??
    college?.college_id ??
    college?.slug ??
    null
  );
}

function expectSuccessfulCollegeCollection(response) {
  expect(response.status).toBe(200);
  expectJsonResponse(response);
  expectSafeResponse(response);
  expectNoSensitiveFields(response.body);

  const colleges = getResponseData(response.body);

  expect(colleges).not.toBeNull();
  expect(Array.isArray(colleges)).toBe(true);

  return colleges;
}

function expectSafeErrorResponse(response, allowedStatuses) {
  expect(allowedStatuses).toContain(response.status);
  expectSafeError(response);
}

describe('MedOrbits Colleges API', () => {
  describe('College listing', () => {
    test('returns a successful college collection', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json');

      expectSuccessfulCollegeCollection(response);
    });

    test('returns college records without sensitive fields', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json');

      expectSuccessfulCollegeCollection(response);
    });

    test('supports pagination with page and limit parameters', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json')
        .query({
          page: 1,
          limit: 10,
        });

      const colleges = expectSuccessfulCollegeCollection(response);

      expect(colleges.length).toBeLessThanOrEqual(10);
    });

    test('rejects invalid pagination values', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json')
        .query({
          page: -1,
          limit: -10,
        });

      expectSafeErrorResponse(response, [400, 422]);
      expectJsonResponse(response);
    });

    test('handles zero pagination values according to validation rules', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json')
        .query({
          page: 0,
          limit: 0,
        });

      expect([200, 400, 422]).toContain(response.status);
      expectSafeResponse(response);

      if (response.status === 200) {
        expectSuccessfulCollegeCollection(response);
      } else {
        expectJsonResponse(response);
      }
    });
  });

  describe('College detail', () => {
    test('returns a valid college object for an existing college', async () => {
      const listing = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json');

      const colleges = expectSuccessfulCollegeCollection(listing);

      expect(
        colleges.length,
        'The test environment must contain at least one seeded college',
      ).toBeGreaterThan(0);

      const college = colleges[0];
      const identifier = getCollegeIdentifier(college);

      expect(identifier).toBeTruthy();

      const response = await request(app)
        .get(`${BASE_URL}/${encodeURIComponent(String(identifier))}`)
        .set('Accept', 'application/json');

      expect(response.status).toBe(200);
      expectJsonResponse(response);
      expectSafeResponse(response);
      expectNoSensitiveFields(response.body);

      const payload = response.body.data ?? response.body;
      const detail = payload.college ?? payload;

      expect(detail).toEqual(expect.any(Object));
      expect(detail).not.toBeNull();

      const returnedIdentifier = getCollegeIdentifier(detail);

      if (returnedIdentifier !== null) {
        expect(String(returnedIdentifier)).toBe(String(identifier));
      }
    });

    test('returns 404 for an unknown college identifier', async () => {
      const response = await request(app)
        .get(`${BASE_URL}/COLLEGE-DOES-NOT-EXIST`)
        .set('Accept', 'application/json');

      expectSafeErrorResponse(response, [404]);
    });

    test('handles malformed college identifiers safely', async () => {
      const response = await request(app)
        .get(`${BASE_URL}/%00`)
        .set('Accept', 'application/json');

      expect([400, 404, 422]).toContain(response.status);
      expectSafeResponse(response);
    });
  });

  describe('Search and filters', () => {
    test('supports college search', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json')
        .query({
          search: 'medical',
        });

      expectSuccessfulCollegeCollection(response);
    });

    test('supports country filtering', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json')
        .query({
          countryCode: 'IN',
        });

      expectSuccessfulCollegeCollection(response);
    });

    test('supports course filtering', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json')
        .query({
          course: 'MBBS',
        });

      expectSuccessfulCollegeCollection(response);
    });

    test('handles combined search and filter parameters', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json')
        .query({
          search: 'medical',
          countryCode: 'IN',
          course: 'MBBS',
          page: 1,
          limit: 10,
        });

      const colleges = expectSuccessfulCollegeCollection(response);

      expect(colleges.length).toBeLessThanOrEqual(10);
    });

    test('handles script-like search input safely', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json')
        .query({
          search: '<script>alert(1)</script>',
        });

      expect([200, 400, 422]).toContain(response.status);
      expectSafeResponse(response);

      if (response.status === 200) {
        expectSuccessfulCollegeCollection(response);
      } else {
        expectJsonResponse(response);
      }
    });

    test('handles path-like filter values safely', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json')
        .query({
          countryCode: '../../etc/passwd',
        });

      expect([200, 400, 422]).toContain(response.status);
      expectSafeResponse(response);

      if (response.status === 200) {
        expectSuccessfulCollegeCollection(response);
      } else {
        expectJsonResponse(response);
      }
    });

    test('handles SQL injection-like search input safely', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json')
        .query({
          search: "' OR 1=1 --",
        });

      expect([200, 400, 422]).toContain(response.status);
      expectSafeResponse(response);

      if (response.status === 200) {
        expectSuccessfulCollegeCollection(response);
      } else {
        expectJsonResponse(response);
      }
    });
  });

  describe('Data validation and response safety', () => {
    test('does not expose database errors or stack traces', async () => {
      const response = await request(app)
        .get(`${BASE_URL}/INVALID-COLLEGE-ID`)
        .set('Accept', 'application/json');

      expectSafeResponse(response);

      expect(responseText(response)).not.toMatch(
        /at\s+\w+\s+\([^)]*\.js:\d+:\d+\)/i,
      );
    });

    test('does not expose sensitive fields in successful listings', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json');

      expectSuccessfulCollegeCollection(response);
    });

    test('does not expose sensitive fields in college details', async () => {
      const listing = await request(app)
        .get(BASE_URL)
        .set('Accept', 'application/json');

      const colleges = expectSuccessfulCollegeCollection(listing);

      expect(colleges.length).toBeGreaterThan(0);

      const identifier = getCollegeIdentifier(colleges[0]);

      expect(identifier).toBeTruthy();

      const response = await request(app)
        .get(`${BASE_URL}/${encodeURIComponent(String(identifier))}`)
        .set('Accept', 'application/json');

      expect(response.status).toBe(200);
      expectJsonResponse(response);
      expectNoSensitiveFields(response.body);
      expectSafeResponse(response);
    });
  });

  describe('Write access and authorization', () => {
    test('does not permit unauthenticated college creation', async () => {
      const response = await request(app)
        .post(BASE_URL)
        .set('Accept', 'application/json')
        .send({
          name: 'Unauthorized Test College',
          status: 'approved',
        });

      expectSafeErrorResponse(response, [401, 403, 404, 405]);
    });

    test('does not permit unauthenticated college deletion', async () => {
      const response = await request(app)
        .delete(`${BASE_URL}/COLLEGE-001`)
        .set('Accept', 'application/json');

      expectSafeErrorResponse(response, [401, 403, 404, 405]);
    });

    test('does not permit unauthenticated college approval', async () => {
      const response = await request(app)
        .patch(`${BASE_URL}/COLLEGE-001`)
        .set('Accept', 'application/json')
        .send({
          status: 'approved',
          isVerified: true,
        });

      expectSafeErrorResponse(response, [401, 403, 404, 405]);
    });
  });
});
