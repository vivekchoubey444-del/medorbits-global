
/**
 * MedOrbits Global
 * File: /apps/tests/unit/fixtures/tokens.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Authentication token fixtures for unit and integration tests.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in modules only.
 *
 * Security:
 *   - Test secrets only.
 *   - No production credentials.
 *   - JWT signing is provided for isolated tests.
 *   - Production token verification must use the application's
 *     configured trusted authentication provider.
 */

import {
  createHmac,
  randomBytes,
  randomUUID,
} from 'node:crypto';

const TEST_SECRET = 'medorbits-unit-test-secret-never-use-in-production';

const DEFAULT_ISSUER = 'https://auth.example.test';
const DEFAULT_AUDIENCE = 'medorbits-test-api';

const DEFAULT_LIFETIME_SECONDS = 3600;

/**
 * Base64URL encode a value.
 *
 * @param {string|Buffer|object} value
 * @returns {string}
 */
function base64UrlEncode(value) {
  const input =
    Buffer.isBuffer(value)
      ? value
      : typeof value === 'string'
        ? Buffer.from(value)
        : Buffer.from(JSON.stringify(value));

  return input.toString('base64url');
}

/**
 * Base64URL decode a value.
 *
 * @param {string} value
 * @returns {Buffer}
 */
function base64UrlDecode(value) {
  return Buffer.from(value, 'base64url');
}

/**
 * Create a JWT HMAC signature.
 *
 * @param {string} input
 * @param {string} secret
 * @returns {string}
 */
function signInput(input, secret) {
  return createHmac('sha256', secret)
    .update(input)
    .digest('base64url');
}

/**
 * Create a JWT-like HS256 token for isolated tests.
 *
 * This helper is not a replacement for a production JWT library.
 *
 * @param {object} claims
 * @param {object} options
 * @returns {string}
 */
export function createTestToken(
  claims = {},
  {
    secret = TEST_SECRET,
    issuer = DEFAULT_ISSUER,
    audience = DEFAULT_AUDIENCE,
    lifetimeSeconds = DEFAULT_LIFETIME_SECONDS,
    subject = `user_${randomUUID()}`,
    now = Math.floor(Date.now() / 1000),
    algorithm = 'HS256',
    includeExpiration = true,
  } = {},
) {
  if (typeof secret !== 'string' || secret.length === 0) {
    throw new TypeError('A non-empty test secret is required');
  }

  const header = {
    alg: algorithm,
    typ: 'JWT',
  };

  const payload = {
    iss: issuer,
    aud: audience,
    sub: subject,
    iat: now,
    ...(includeExpiration
      ? { exp: now + lifetimeSeconds }
      : {}),
    ...claims,
  };

  const encodedHeader = base64UrlEncode(header);
  const encodedPayload = base64UrlEncode(payload);

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = signInput(signingInput, secret);

  return `${signingInput}.${signature}`;
}

/**
 * Decode a JWT payload without verifying its signature.
 *
 * This function is for test inspection only.
 *
 * @param {string} token
 * @returns {object}
 */
export function decodeTestToken(token) {
  if (typeof token !== 'string') {
    throw new TypeError('Token must be a string');
  }

  const parts = token.split('.');

  if (parts.length !== 3) {
    throw new Error('Malformed token');
  }

  const payload = JSON.parse(
    base64UrlDecode(parts[1]).toString('utf8'),
  );

  return payload;
}

/**
 * Create a valid access token.
 *
 * @param {object} options
 * @returns {string}
 */
export function createValidAccessToken(options = {}) {
  return createTestToken(
    {
      token_use: 'access',
      ...options.claims,
    },
    options,
  );
}

/**
 * Create an expired access token.
 *
 * @param {object} options
 * @returns {string}
 */
export function createExpiredAccessToken(options = {}) {
  const now = options.now ?? Math.floor(Date.now() / 1000);

  return createTestToken(
    {
      token_use: 'access',
      exp: now - 3600,
      iat: now - 7200,
      ...options.claims,
    },
    {
      ...options,
      now,
    },
  );
}

/**
 * Create a token that is not valid yet.
 *
 * @param {object} options
 * @returns {string}
 */
export function createFutureAccessToken(options = {}) {
  const now = options.now ?? Math.floor(Date.now() / 1000);

  return createTestToken(
    {
      token_use: 'access',
      nbf: now + 3600,
      ...options.claims,
    },
    {
      ...options,
      now,
    },
  );
}

/**
 * Create an access token with a missing subject.
 *
 * @param {object} options
 * @returns {string}
 */
export function createTokenWithoutSubject(options = {}) {
  const claims = { ...options.claims };
  delete claims.sub;

  return createTestToken(
    {
      ...claims,
      token_use: 'access',
    },
    {
      ...options,
      subject: undefined,
    },
  );
}

/**
 * Create a token with an incorrect issuer.
 *
 * @param {object} options
 * @returns {string}
 */
export function createWrongIssuerToken(options = {}) {
  return createValidAccessToken({
    ...options,
    issuer: 'https://untrusted-issuer.example.test',
  });
}

/**
 * Create a token with an incorrect audience.
 *
 * @param {object} options
 * @returns {string}
 */
export function createWrongAudienceToken(options = {}) {
  return createValidAccessToken({
    ...options,
    audience: 'untrusted-api',
  });
}

/**
 * Create a token with an unsupported algorithm header.
 *
 * @param {object} options
 * @returns {string}
 */
export function createUnsupportedAlgorithmToken(options = {}) {
  return createTestToken(
    {
      token_use: 'access',
      ...options.claims,
    },
    {
      ...options,
      algorithm: 'none',
    },
  );
}

/**
 * Create a token with an invalid signature.
 *
 * @param {object} options
 * @returns {string}
 */
export function createTamperedToken(options = {}) {
  const token = createValidAccessToken(options);
  const parts = token.split('.');

  const alteredSignature =
    parts[2].length > 0
      ? `${parts[2][0] === 'A' ? 'B' : 'A'}${parts[2].slice(1)}`
      : 'invalid-signature';

  return `${parts[0]}.${parts[1]}.${alteredSignature}`;
}

/**
 * Create a token with a modified payload and original signature.
 *
 * @param {object} options
 * @returns {string}
 */
export function createModifiedPayloadToken(options = {}) {
  const token = createValidAccessToken(options);
  const parts = token.split('.');

  const payload = JSON.parse(
    base64UrlDecode(parts[1]).toString('utf8'),
  );

  payload.sub = 'attacker-controlled-user';

  return `${parts[0]}.${base64UrlEncode(payload)}.${parts[2]}`;
}

/**
 * Create a malformed token.
 *
 * @param {string} [value]
 * @returns {string}
 */
export function createMalformedToken(value = 'not-a-jwt-token') {
  return value;
}

/**
 * Create a token with no signature.
 *
 * @param {object} options
 * @returns {string}
 */
export function createUnsignedToken(options = {}) {
  const header = base64UrlEncode({
    alg: 'none',
    typ: 'JWT',
  });

  const payload = base64UrlEncode({
    iss: DEFAULT_ISSUER,
    aud: DEFAULT_AUDIENCE,
    sub: `user_${randomUUID()}`,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...options.claims,
  });

  return `${header}.${payload}.`;
}

/**
 * Create a token with a custom role.
 *
 * Note:
 *   Authorization must be based on the trusted principal loaded by
 *   the application, not blindly on an unverified token role claim.
 *
 * @param {string} role
 * @param {object} options
 * @returns {string}
 */
export function createRoleToken(role = 'student', options = {}) {
  return createValidAccessToken({
    ...options,
    claims: {
      ...options.claims,
      role,
    },
  });
}

/**
 * Create a token with administrator claims.
 *
 * @param {object} options
 * @returns {string}
 */
export function createAdminToken(options = {}) {
  return createRoleToken('admin', {
    ...options,
    claims: {
      ...options.claims,
      roles: ['admin'],
    },
  });
}

/**
 * Create a token with student claims.
 *
 * @param {object} options
 * @returns {string}
 */
export function createStudentToken(options = {}) {
  return createRoleToken('student', options);
}

/**
 * Create a token with counsellor claims.
 *
 * @param {object} options
 * @returns {string}
 */
export function createCounsellorToken(options = {}) {
  return createRoleToken('counsellor', options);
}

/**
 * Create a token with tenant claims.
 *
 * @param {string} tenantId
 * @param {object} options
 * @returns {string}
 */
export function createTenantToken(
  tenantId = `tenant_${randomUUID()}`,
  options = {},
) {
  return createValidAccessToken({
    ...options,
    claims: {
      ...options.claims,
      tenantId,
    },
  });
}

/**
 * Create a token with permission claims.
 *
 * @param {string[]} permissions
 * @param {object} options
 * @returns {string}
 */
export function createPermissionToken(
  permissions = ['documents:read'],
  options = {},
) {
  if (!Array.isArray(permissions)) {
    throw new TypeError('permissions must be an array');
  }

  return createValidAccessToken({
    ...options,
    claims: {
      ...options.claims,
      permissions,
    },
  });
}

/**
 * Create a token without an expiration claim.
 *
 * @param {object} options
 * @returns {string}
 */
export function createNonExpiringToken(options = {}) {
  return createTestToken(
    {
      token_use: 'access',
      ...options.claims,
    },
    {
      ...options,
      includeExpiration: false,
    },
  );
}

/**
 * Create a token with a custom expiration.
 *
 * @param {number} expiration
 * @param {object} options
 * @returns {string}
 */
export function createTokenWithExpiration(
  expiration,
  options = {},
) {
  if (!Number.isFinite(expiration)) {
    throw new TypeError('Expiration must be a finite number');
  }

  return createTestToken(
    {
      ...options.claims,
      exp: expiration,
    },
    options,
  );
}

/**
 * Create a token with a custom not-before claim.
 *
 * @param {number} notBefore
 * @param {object} options
 * @returns {string}
 */
export function createTokenWithNotBefore(
  notBefore,
  options = {},
) {
  if (!Number.isFinite(notBefore)) {
    throw new TypeError('Not-before value must be a finite number');
  }

  return createTestToken(
    {
      ...options.claims,
      nbf: notBefore,
    },
    options,
  );
}

/**
 * Create an Authorization header.
 *
 * @param {string} token
 * @param {string} [scheme]
 * @returns {object}
 */
export function createAuthorizationHeader(
  token,
  scheme = 'Bearer',
) {
  return {
    authorization: `${scheme} ${token}`,
  };
}

/**
 * Create a valid bearer authorization header.
 *
 * @param {object} options
 * @returns {object}
 */
export function createValidBearerHeader(options = {}) {
  return createAuthorizationHeader(
    createValidAccessToken(options),
  );
}

/**
 * Create an expired bearer authorization header.
 *
 * @param {object} options
 * @returns {object}
 */
export function createExpiredBearerHeader(options = {}) {
  return createAuthorizationHeader(
    createExpiredAccessToken(options),
  );
}

/**
 * Create an invalid bearer authorization header.
 *
 * @returns {object}
 */
export function createInvalidBearerHeader() {
  return {
    authorization: 'Bearer malformed.token',
  };
}

/**
 * Create an authorization header with the wrong scheme.
 *
 * @param {object} options
 * @returns {object}
 */
export function createWrongSchemeHeader(options = {}) {
  const token = createValidAccessToken(options);

  return {
    authorization: `Basic ${token}`,
  };
}

/**
 * Create an opaque random test token.
 *
 * This is not a JWT.
 *
 * @param {number} [byteLength]
 * @returns {string}
 */
export function createOpaqueToken(byteLength = 32) {
  if (!Number.isInteger(byteLength) || byteLength < 16 || byteLength > 4096) {
    throw new RangeError('byteLength must be between 16 and 4096');
  }

  return randomBytes(byteLength).toString('base64url');
}

/**
 * Export test-only configuration values.
 *
 * @returns {object}
 */
export function getTestTokenConfig() {
  return {
    issuer: DEFAULT_ISSUER,
    audience: DEFAULT_AUDIENCE,
    lifetimeSeconds: DEFAULT_LIFETIME_SECONDS,
  };
}

/**
 * Export the test secret for explicitly configured test verifiers.
 *
 * Never expose this value in application responses or logs.
 *
 * @returns {string}
 */
export function getTestTokenSecret() {
  return TEST_SECRET;
}
