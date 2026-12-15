
/**
 * MedOrbits Global
 * File: /apps/tests/unit/fixtures/requests.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Standardized HTTP request fixtures for API unit tests.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in modules only.
 */

import { randomUUID } from 'node:crypto';

/**
 * Create a unique test identifier.
 *
 * @param {string} [prefix]
 * @returns {string}
 */
function createId(prefix = 'test') {
  return `${prefix}_${randomUUID()}`;
}

/**
 * Create a unique test email.
 *
 * @returns {string}
 */
function createEmail() {
  return `test.${randomUUID()}@example.test`;
}

/**
 * Create a standard request fixture.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createRequest(overrides = {}) {
  const headers = {
    'content-type': 'application/json',
    'user-agent': 'MedOrbits-Unit-Test',
    accept: 'application/json',
    ...overrides.headers,
  };

  return {
    method: 'GET',
    url: '/',
    originalUrl: '/',
    path: '/',
    headers,
    body: {},
    query: {},
    params: {},
    ip: '127.0.0.1',
    socket: {
      remoteAddress: '127.0.0.1',
    },
    get(name) {
      return this.headers[String(name).toLowerCase()];
    },
    header(name) {
      return this.get(name);
    },
    ...overrides,
    headers,
  };
}

/**
 * Create a GET request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createGetRequest(overrides = {}) {
  return createRequest({
    method: 'GET',
    ...overrides,
  });
}

/**
 * Create a POST request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createPostRequest(overrides = {}) {
  return createRequest({
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...overrides.headers,
    },
    ...overrides,
  });
}

/**
 * Create a PUT request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createPutRequest(overrides = {}) {
  return createRequest({
    method: 'PUT',
    ...overrides,
  });
}

/**
 * Create a PATCH request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createPatchRequest(overrides = {}) {
  return createRequest({
    method: 'PATCH',
    ...overrides,
  });
}

/**
 * Create a DELETE request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createDeleteRequest(overrides = {}) {
  return createRequest({
    method: 'DELETE',
    ...overrides,
  });
}

/**
 * Create a valid contact submission.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createValidContactRequest(overrides = {}) {
  return createPostRequest({
    url: '/api/contact',
    body: {
      name: 'Test Contact',
      email: createEmail(),
      phone: '+919876543210',
      subject: 'Admission enquiry',
      message: 'I would like information about admission.',
      ...overrides.body,
    },
    ...overrides,
  });
}

/**
 * Create an invalid contact submission.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createInvalidContactRequest(overrides = {}) {
  return createPostRequest({
    url: '/api/contact',
    body: {
      name: '',
      email: 'invalid-email',
      message: '',
      ...overrides.body,
    },
    ...overrides,
  });
}

/**
 * Create a valid lead submission.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createValidLeadRequest(overrides = {}) {
  return createPostRequest({
    url: '/api/lead',
    body: {
      name: 'Test Applicant',
      email: createEmail(),
      phone: '+919876543210',
      course: 'MBBS',
      qualification: '12th',
      city: 'Noida',
      state: 'Uttar Pradesh',
      source: 'unit-test',
      message: 'Admission guidance required.',
      consent: true,
      ...overrides.body,
    },
    ...overrides,
  });
}

/**
 * Create an invalid lead submission.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createInvalidLeadRequest(overrides = {}) {
  return createPostRequest({
    url: '/api/lead',
    body: {
      name: '',
      email: 'invalid-email',
      consent: false,
      ...overrides.body,
    },
    ...overrides,
  });
}

/**
 * Create a bearer token header.
 *
 * @param {string} [token]
 * @returns {object}
 */
export function createBearerHeaders(token = 'unit-test-access-token') {
  return {
    authorization: `Bearer ${token}`,
    accept: 'application/json',
  };
}

/**
 * Create an authenticated request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createAuthenticatedRequest(overrides = {}) {
  const userId = overrides.userId ?? createId('user');

  const user = {
    id: userId,
    userId,
    email: createEmail(),
    role: 'student',
    status: 'active',
    ...overrides.user,
  };

  return createRequest({
    ...overrides,
    headers: {
      ...createBearerHeaders(overrides.token),
      ...overrides.headers,
    },
    auth: {
      userId: user.userId ?? user.id,
      tenantId: overrides.tenantId ?? null,
      roles: [user.role],
      permissions: [],
      ...overrides.auth,
    },
    user,
  });
}

/**
 * Create an unauthenticated request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createUnauthenticatedRequest(overrides = {}) {
  const headers = { ...overrides.headers };

  delete headers.authorization;
  delete headers.Authorization;

  return createRequest({
    ...overrides,
    headers,
  });
}

/**
 * Create a request with an invalid authorization header.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createInvalidAuthorizationRequest(overrides = {}) {
  return createRequest({
    ...overrides,
    headers: {
      ...overrides.headers,
      authorization: 'InvalidTokenFormat',
    },
  });
}

/**
 * Create a payment checkout request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createPaymentRequest(overrides = {}) {
  return createAuthenticatedRequest({
    method: 'POST',
    url: '/api/payment',
    headers: {
      'content-type': 'application/json',
      'idempotency-key': createId('idem'),
      ...overrides.headers,
    },
    body: {
      productId: 'test-product-001',
      provider: 'stripe',
      ...overrides.body,
    },
    ...overrides,
  });
}

/**
 * Create an invalid payment request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createInvalidPaymentRequest(overrides = {}) {
  return createPaymentRequest({
    body: {
      productId: '',
      provider: 'unknown-provider',
      ...overrides.body,
    },
    ...overrides,
  });
}

/**
 * Create a payment webhook request.
 *
 * The body is retained as raw bytes for signature verification.
 *
 * @param {object} options
 * @returns {object}
 */
export function createPaymentWebhookRequest({
  provider = 'razorpay',
  rawBody = Buffer.from('{"event":"payment.captured"}'),
  signature = 'unit-test-signature',
  secret = 'unit-test-webhook-secret',
  ...overrides
} = {}) {
  const signatureHeader =
    provider === 'stripe'
      ? 'stripe-signature'
      : 'x-razorpay-signature';

  return createRequest({
    method: 'POST',
    url: `/api/webhook/${provider}`,
    headers: {
      'content-type': 'application/json',
      [signatureHeader]: signature,
      ...overrides.headers,
    },
    rawBody,
    body: undefined,
    ...overrides,
    headers: {
      'content-type': 'application/json',
      [signatureHeader]: signature,
      ...overrides.headers,
    },
  });
}

/**
 * Create a document download request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createDocumentDownloadRequest(overrides = {}) {
  return createAuthenticatedRequest({
    method: 'GET',
    url: '/api/download',
    query: {
      id: createId('document'),
      ...overrides.query,
    },
    ...overrides,
  });
}

/**
 * Create a health-check request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createHealthRequest(overrides = {}) {
  return createGetRequest({
    url: '/api/health',
    ...overrides,
  });
}

/**
 * Create a readiness-check request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createReadinessRequest(overrides = {}) {
  return createGetRequest({
    url: '/api/health/ready',
    ...overrides,
  });
}

/**
 * Create a liveness-check request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createLivenessRequest(overrides = {}) {
  return createGetRequest({
    url: '/api/health/live',
    ...overrides,
  });
}

/**
 * Create a malformed JSON request.
 *
 * @param {string} [rawBody]
 * @param {object} overrides
 * @returns {object}
 */
export function createMalformedJsonRequest(
  rawBody = '{"invalid":',
  overrides = {},
) {
  return createPostRequest({
    url: '/api/test',
    headers: {
      'content-type': 'application/json',
      ...overrides.headers,
    },
    body: rawBody,
    ...overrides,
  });
}

/**
 * Create a request with an unsupported content type.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createUnsupportedContentTypeRequest(overrides = {}) {
  return createPostRequest({
    headers: {
      'content-type': 'text/plain',
      ...overrides.headers,
    },
    body: 'plain text payload',
    ...overrides,
  });
}

/**
 * Create a request with an oversized declared body.
 *
 * This only declares a content length; it does not allocate a large body.
 *
 * @param {number} [contentLength]
 * @param {object} overrides
 * @returns {object}
 */
export function createOversizedRequest(
  contentLength = 10_000_000,
  overrides = {},
) {
  return createPostRequest({
    headers: {
      'content-type': 'application/json',
      'content-length': String(contentLength),
      ...overrides.headers,
    },
    ...overrides,
  });
}

/**
 * Create a request with a configurable origin.
 *
 * @param {string} origin
 * @param {object} overrides
 * @returns {object}
 */
export function createOriginRequest(origin, overrides = {}) {
  return createRequest({
    ...overrides,
    headers: {
      ...overrides.headers,
      origin,
    },
  });
}

/**
 * Create a request with pagination parameters.
 *
 * @param {object} options
 * @returns {object}
 */
export function createPaginatedRequest({
  page = '1',
  limit = '20',
  ...overrides
} = {}) {
  return createGetRequest({
    ...overrides,
    query: {
      page,
      limit,
      ...overrides.query,
    },
  });
}

/**
 * Create an invalid pagination request.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createInvalidPaginationRequest(overrides = {}) {
  return createPaginatedRequest({
    page: '-1',
    limit: 'not-a-number',
    ...overrides,
  });
}

/**
 * Create a request with a correlation/request ID.
 *
 * @param {string} [requestId]
 * @param {object} overrides
 * @returns {object}
 */
export function createRequestWithId(
  requestId = randomUUID(),
  overrides = {},
) {
  return createRequest({
    ...overrides,
    headers: {
      ...overrides.headers,
      'x-request-id': requestId,
    },
  });
}

/**
 * Create a request with trusted-proxy headers.
 *
 * Use only in tests that explicitly enable trusted proxy handling.
 *
 * @param {string} ip
 * @param {object} overrides
 * @returns {object}
 */
export function createProxiedRequest(ip = '203.0.113.10', overrides = {}) {
  return createRequest({
    ...overrides,
    headers: {
      ...overrides.headers,
      'x-forwarded-for': ip,
    },
  });
}

/**
 * Create a request with an unsafe object key.
 *
 * Useful for testing prototype-pollution protections.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createUnsafePayloadRequest(overrides = {}) {
  const body = JSON.parse(
    '{"name":"Test","__proto__":{"isAdmin":true},"constructor":{"prototype":{"isAdmin":true}}}',
  );

  return createPostRequest({
    url: '/api/test',
    body: {
      ...body,
      ...overrides.body,
    },
    ...overrides,
  });
}

/**
 * Create a request containing a sensitive-looking payload.
 *
 * Useful for testing logging and response redaction.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createSensitivePayloadRequest(overrides = {}) {
  return createPostRequest({
    url: '/api/test',
    headers: {
      authorization: 'Bearer test-sensitive-token',
      ...overrides.headers,
    },
    body: {
      email: createEmail(),
      password: 'UnitTest-Password-123!',
      access_token: 'test-access-token',
      api_key: 'test-api-key',
      ...overrides.body,
    },
    ...overrides,
  });
}

/**
 * Create a request with an empty body.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createEmptyBodyRequest(overrides = {}) {
  return createPostRequest({
    body: {},
    ...overrides,
  });
}

/**
 * Create a request with a missing content type.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMissingContentTypeRequest(overrides = {}) {
  const headers = {
    ...overrides.headers,
  };

  delete headers['content-type'];
  delete headers['Content-Type'];

  return createPostRequest({
    ...overrides,
    headers,
  });
}

/**
 * Create a request with a method that is not normally supported.
 *
 * @param {string} [method]
 * @param {object} overrides
 * @returns {object}
 */
export function createUnsupportedMethodRequest(
  method = 'TRACE',
  overrides = {},
) {
  return createRequest({
    method,
    ...overrides,
  });
}

/**
 * Create a request with tenant context.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createTenantRequest(overrides = {}) {
  const tenantId = overrides.tenantId ?? createId('tenant');

  return createAuthenticatedRequest({
    ...overrides,
    tenantId,
    auth: {
      ...overrides.auth,
      tenantId,
    },
  });
}

/**
 * Create a request for a specific resource owner.
 *
 * @param {string} ownerId
 * @param {object} overrides
 * @returns {object}
 */
export function createResourceOwnerRequest(ownerId, overrides = {}) {
  return createAuthenticatedRequest({
    ...overrides,
    userId: ownerId,
    user: {
      ...overrides.user,
      id: ownerId,
      userId: ownerId,
    },
  });
}

/**
 * Create a request with administrator identity.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createAdminRequest(overrides = {}) {
  return createAuthenticatedRequest({
    ...overrides,
    user: {
      role: 'admin',
      ...overrides.user,
    },
    auth: {
      ...overrides.auth,
      roles: ['admin'],
      permissions: ['*'],
    },
  });
}
