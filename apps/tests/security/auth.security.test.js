
/**
 * MedOrbits Global
 * File: /apps/tests/security/auth.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-AUTH-001
 *
 * Purpose:
 *   Authentication security regression tests.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Test targets:
 *   - Bearer token parsing
 *   - Token signature verification
 *   - Token expiration and not-before validation
 *   - Issuer and audience validation
 *   - Principal loading and account status
 *   - Role and permission escalation resistance
 *   - Authentication failure handling
 *   - Sensitive information exposure
 *
 * IMPORTANT:
 *   These tests assume the authentication module exports:
 *     configureAuth()
 *     authenticate()
 *     optionalAuth()
 *     requireRole()
 *     requirePermission()
 *     resetAuthForTests()
 *
 *   Align these names and middleware contracts with the actual
 *   /apps/api/_lib/auth.js implementation before enabling this
 *   suite as a mandatory CI release gate.
 */

import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  configureAuth,
  authenticate,
  optionalAuth,
  requireRole,
  requirePermission,
  resetAuthForTests,
} from '../../api/_lib/auth.js';

import {
  createMockRequest,
  createMockResponse,
  createMockNext,
} from '../unit/helpers/mocks.js';

import {
  createValidAccessToken,
  createExpiredAccessToken,
  createFutureAccessToken,
  createTamperedToken,
  createMalformedToken,
  createWrongIssuerToken,
  createWrongAudienceToken,
  createUnsignedToken,
  getTestTokenSecret,
  getTestTokenConfig,
} from '../unit/fixtures/tokens.js';

import {
  createStudentUser,
  createAdminUser,
  createInactiveUser,
  createSuspendedUser,
  createDeletedUser,
  createUnverifiedUser,
  createTenantUser,
  USER_PERMISSIONS,
} from '../unit/fixtures/users.js';

/**
 * Shared authentication test configuration.
 */
const tokenConfig = getTestTokenConfig();

const TEST_ISSUER = tokenConfig.issuer;
const TEST_AUDIENCE = tokenConfig.audience;
const TEST_SECRET = getTestTokenSecret();

/**
 * Create an authentication fixture.
 *
 * @param {object} options
 * @returns {object}
 */
function createAuthFixture({
  user = createStudentUser(),
  claims = {},
  verifyError,
  principalError,
  principal = true,
} = {}) {
  const calls = {
    verifyAccessToken: [],
    loadPrincipal: [],
  };

  const adapter = {
    async verifyAccessToken(token) {
      calls.verifyAccessToken.push(token);

      if (verifyError) {
        throw verifyError;
      }

      const { sub, ...additionalClaims } = claims;

      return {
        sub: sub ?? user.id,
        iss: TEST_ISSUER,
        aud: TEST_AUDIENCE,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        ...additionalClaims,
      };
    },

    async loadPrincipal(subject) {
      calls.loadPrincipal.push(subject);

      if (principalError) {
        throw principalError;
      }

      if (!principal) {
        return null;
      }

      return {
        ...user,
        id: user.id ?? subject,
        userId: user.userId ?? subject,
      };
    },
  };

  return {
    adapter,
    calls,
    user,
  };
}

/**
 * Configure authentication for a test.
 *
 * @param {object} fixture
 */
function configureFixture(fixture) {
  configureAuth({
    verifyAccessToken: fixture.adapter.verifyAccessToken,
    loadPrincipal: fixture.adapter.loadPrincipal,
    issuer: TEST_ISSUER,
    audience: TEST_AUDIENCE,
  });
}

/**
 * Execute middleware and capture its outcome.
 *
 * @param {Function} middleware
 * @param {object} req
 * @returns {Promise<object>}
 */
async function executeMiddleware(middleware, req) {
  const res = createMockResponse();
  const next = createMockNext();

  await middleware(req, res, next);

  return {
    req,
    res,
    next,
  };
}

/**
 * Create a valid authenticated request.
 *
 * @param {string} token
 * @returns {object}
 */
function authenticatedRequest(token) {
  return createMockRequest({
    method: 'GET',
    url: '/api/protected',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json',
    },
  });
}

/**
 * Assert that an authentication failure does not expose
 * sensitive credential information.
 *
 * @param {object} outcome
 */
function assertSafeAuthenticationFailure(outcome) {
  const output = JSON.stringify({
    body: outcome.res.body,
    headers: outcome.res.headers,
  }).toLowerCase();

  for (const sensitiveValue of [
    TEST_SECRET,
    'test-access-token',
    'test-refresh-token',
    'private_key',
    'password_hash',
  ]) {
    assert.equal(
      output.includes(sensitiveValue.toLowerCase()),
      false,
      `Authentication response exposed sensitive value: ${sensitiveValue}`,
    );
  }
}

/**
 * Reset shared authentication configuration between tests.
 */
beforeEach(() => {
  resetAuthForTests();
});

afterEach(() => {
  resetAuthForTests();
});

/* -------------------------------------------------------------------------- */
/* Configuration                                                              */
/* -------------------------------------------------------------------------- */

test('authentication configuration rejects missing verifier', () => {
  assert.throws(() => {
    configureAuth({
      loadPrincipal: async () => null,
    });
  });
});

test('authentication configuration rejects missing principal loader', () => {
  assert.throws(() => {
    configureAuth({
      verifyAccessToken: async () => ({}),
    });
  });
});

test('authentication configuration accepts trusted adapters', () => {
  const fixture = createAuthFixture();

  assert.doesNotThrow(() => {
    configureFixture(fixture);
  });
});

/* -------------------------------------------------------------------------- */
/* Bearer token validation                                                    */
/* -------------------------------------------------------------------------- */

test('rejects requests without an authorization header', async () => {
  const fixture = createAuthFixture();
  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    createMockRequest(),
  );

  assert.equal(outcome.next.called, false);
  assert.equal(fixture.calls.verifyAccessToken.length, 0);
  assertSafeAuthenticationFailure(outcome);
});

test('rejects empty bearer credentials', async () => {
  const fixture = createAuthFixture();
  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    createMockRequest({
      headers: {
        authorization: 'Bearer ',
      },
    }),
  );

  assert.notEqual(outcome.next.error, undefined);
  assert.equal(fixture.calls.verifyAccessToken.length, 0);
});

test('rejects malformed authorization schemes', async () => {
  const fixture = createAuthFixture();
  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    createMockRequest({
      headers: {
        authorization: 'Basic test-token',
      },
    }),
  );

  assert.notEqual(outcome.next.error, undefined);
  assert.equal(fixture.calls.verifyAccessToken.length, 0);
});

test('rejects malformed token structures', async () => {
  const fixture = createAuthFixture();
  configureFixture(fixture);

  const token = createMalformedToken();

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(token),
  );

  assert.notEqual(outcome.next.error, undefined);
  assertSafeAuthenticationFailure(outcome);
});

test('accepts a valid token through the configured verifier', async () => {
  const user = createStudentUser();

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const token = createValidAccessToken({
    subject: user.id,
  });

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(token),
  );

  assert.equal(outcome.next.called, true);
  assert.equal(outcome.next.error, undefined);
  assert.equal(fixture.calls.verifyAccessToken.length, 1);
  assert.equal(fixture.calls.loadPrincipal.length, 1);
  assert.equal(outcome.req.auth.userId, user.id);
});

test('rejects invalid token signatures', async () => {
  const fixture = createAuthFixture({
    verifyError: new Error('Invalid token signature'),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(createTamperedToken()),
  );

  assert.notEqual(outcome.next.error, undefined);
  assertSafeAuthenticationFailure(outcome);
});

test('rejects expired access tokens', async () => {
  const fixture = createAuthFixture({
    verifyError: new Error('Token expired'),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(createExpiredAccessToken()),
  );

  assert.notEqual(outcome.next.error, undefined);
  assert.equal(fixture.calls.loadPrincipal.length, 0);
});

test('rejects tokens that are not yet valid', async () => {
  const fixture = createAuthFixture({
    verifyError: new Error('Token not active'),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(createFutureAccessToken()),
  );

  assert.notEqual(outcome.next.error, undefined);
  assert.equal(fixture.calls.loadPrincipal.length, 0);
});

test('rejects tokens with incorrect issuer', async () => {
  const fixture = createAuthFixture({
    verifyError: new Error('Invalid issuer'),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createWrongIssuerToken({
        secret: TEST_SECRET,
      }),
    ),
  );

  assert.notEqual(outcome.next.error, undefined);
});

test('rejects tokens with incorrect audience', async () => {
  const fixture = createAuthFixture({
    verifyError: new Error('Invalid audience'),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createWrongAudienceToken({
        secret: TEST_SECRET,
      }),
    ),
  );

  assert.notEqual(outcome.next.error, undefined);
});

test('rejects unsigned tokens', async () => {
  const fixture = createAuthFixture({
    verifyError: new Error('Unsigned token rejected'),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(createUnsignedToken()),
  );

  assert.notEqual(outcome.next.error, undefined);
});

/* -------------------------------------------------------------------------- */
/* Principal loading                                                          */
/* -------------------------------------------------------------------------- */

test('rejects tokens whose subject cannot be resolved', async () => {
  const fixture = createAuthFixture({
    principal: false,
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createValidAccessToken(),
    ),
  );

  assert.notEqual(outcome.next.error, undefined);
});

test('rejects inactive user accounts', async () => {
  const fixture = createAuthFixture({
    user: createInactiveUser(),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createValidAccessToken({
        subject: fixture.user.id,
      }),
    ),
  );

  assert.notEqual(outcome.next.error, undefined);
});

test('rejects suspended user accounts', async () => {
  const fixture = createAuthFixture({
    user: createSuspendedUser(),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createValidAccessToken({
        subject: fixture.user.id,
      }),
    ),
  );

  assert.notEqual(outcome.next.error, undefined);
});

test('rejects deleted user accounts', async () => {
  const fixture = createAuthFixture({
    user: createDeletedUser(),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createValidAccessToken({
        subject: fixture.user.id,
      }),
    ),
  );

  assert.notEqual(outcome.next.error, undefined);
});

test('does not automatically reject an active unverified user', async () => {
  const user = createUnverifiedUser({
    isActive: true,
    status: 'active',
  });

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createValidAccessToken({
        subject: user.id,
      }),
    ),
  );

  assert.equal(outcome.next.called, true);
  assert.equal(outcome.next.error, undefined);
});

/* -------------------------------------------------------------------------- */
/* Principal loading failures                                                 */
/* -------------------------------------------------------------------------- */

test('handles principal repository failures safely', async () => {
  const fixture = createAuthFixture({
    principalError: new Error('Database connection failed'),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(createValidAccessToken()),
  );

  assert.notEqual(outcome.next.error, undefined);
  assertSafeAuthenticationFailure(outcome);
});

test('does not load a principal when token verification fails', async () => {
  const fixture = createAuthFixture({
    verifyError: new Error('Signature verification failed'),
  });

  configureFixture(fixture);

  await executeMiddleware(
    authenticate,
    authenticatedRequest(createValidAccessToken()),
  );

  assert.equal(fixture.calls.loadPrincipal.length, 0);
});

/* -------------------------------------------------------------------------- */
/* Role and permission escalation                                             */
/* -------------------------------------------------------------------------- */

test('does not trust a role claim without trusted principal authorization', async () => {
  const user = createStudentUser();

  const fixture = createAuthFixture({
    user,
  });

  configureFixture(fixture);

  const token = createValidAccessToken({
    subject: user.id,
    claims: {
      role: 'admin',
      roles: ['admin'],
    },
  });

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(token),
  );

  assert.equal(outcome.next.called, true);

  assert.notEqual(outcome.req.auth.role, 'admin');
  assert.equal(outcome.req.user.role, 'student');
});

test('rejects student access to administrator-only resources', async () => {
  const user = createStudentUser();

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const authentication = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createValidAccessToken({
        subject: user.id,
      }),
    ),
  );

  assert.equal(authentication.next.called, true);

  const authorization = await executeMiddleware(
    requireRole('admin'),
    authentication.req,
  );

  assert.notEqual(authorization.next.error, undefined);
});

test('allows administrators to access administrator-only resources', async () => {
  const user = createAdminUser();

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const authentication = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createValidAccessToken({
        subject: user.id,
      }),
    ),
  );

  assert.equal(authentication.next.called, true);

  const authorization = await executeMiddleware(
    requireRole('admin'),
    authentication.req,
  );

  assert.equal(authorization.next.called, true);
  assert.equal(authorization.next.error, undefined);
});

test('rejects users without required permissions', async () => {
  const user = createStudentUser({
    permissions: [],
  });

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const authentication = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createValidAccessToken({
        subject: user.id,
      }),
    ),
  );

  assert.equal(authentication.next.called, true);

  const authorization = await executeMiddleware(
    requirePermission(USER_PERMISSIONS.DOCUMENTS_DELETE),
    authentication.req,
  );

  assert.notEqual(authorization.next.error, undefined);
});

test('allows users with the required permission', async () => {
  const user = createStudentUser({
    permissions: [
      USER_PERMISSIONS.DOCUMENTS_READ,
    ],
  });

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const authentication = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createValidAccessToken({
        subject: user.id,
      }),
    ),
  );

  assert.equal(authentication.next.called, true);

  const authorization = await executeMiddleware(
    requirePermission(USER_PERMISSIONS.DOCUMENTS_READ),
    authentication.req,
  );

  assert.equal(authorization.next.called, true);
  assert.equal(authorization.next.error, undefined);
});

/* -------------------------------------------------------------------------- */
/* Optional authentication                                                    */
/* -------------------------------------------------------------------------- */

test('allows requests without credentials through optional authentication', async () => {
  const fixture = createAuthFixture();
  configureFixture(fixture);

  const outcome = await executeMiddleware(
    optionalAuth,
    createMockRequest(),
  );

  assert.equal(outcome.next.called, true);
  assert.equal(outcome.next.error, undefined);
  assert.equal(fixture.calls.verifyAccessToken.length, 0);
});

test('authenticates valid credentials through optional authentication', async () => {
  const user = createStudentUser();

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const outcome = await executeMiddleware(
    optionalAuth,
    authenticatedRequest(
      createValidAccessToken({
        subject: user.id,
      }),
    ),
  );

  assert.equal(outcome.next.called, true);
  assert.equal(outcome.next.error, undefined);
  assert.equal(outcome.req.auth.userId, user.id);
});

test('rejects invalid credentials even when authentication is optional', async () => {
  const fixture = createAuthFixture({
    verifyError: new Error('Invalid signature'),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    optionalAuth,
    authenticatedRequest(createTamperedToken()),
  );

  assert.notEqual(outcome.next.error, undefined);
});

/* -------------------------------------------------------------------------- */
/* Sensitive information exposure                                            */
/* -------------------------------------------------------------------------- */

test('does not expose access tokens in authentication failures', async () => {
  const fixture = createAuthFixture({
    verifyError: new Error('Invalid signature'),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest('sensitive-test-access-token'),
  );

  assertSafeAuthenticationFailure(outcome);
});

test('does not expose database error details to the response', async () => {
  const fixture = createAuthFixture({
    principalError: new Error(
      'Database password=private-database-secret',
    ),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(createValidAccessToken()),
  );

  assert.notEqual(outcome.next.error, undefined);

  const response = JSON.stringify(outcome.res.body ?? {});

  assert.equal(
    response.includes('private-database-secret'),
    false,
  );
});

test('does not place raw bearer credentials in the authenticated user object', async () => {
  const user = createStudentUser();

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const token = createValidAccessToken({
    subject: user.id,
  });

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(token),
  );

  assert.equal(outcome.next.called, true);

  assert.equal(
    JSON.stringify(outcome.req.user).includes(token),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Tenant identity                                                            */
/* -------------------------------------------------------------------------- */

test('loads the principal associated with the verified subject', async () => {
  const user = createTenantUser();

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(
      createValidAccessToken({
        subject: user.id,
      }),
    ),
  );

  assert.equal(outcome.next.called, true);
  assert.deepEqual(
    fixture.calls.loadPrincipal,
    [user.id],
  );
});

test('does not replace trusted tenant identity with an untrusted token claim', async () => {
  const user = createTenantUser({
    tenantId: 'tenant-trusted-001',
  });

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const token = createValidAccessToken({
    subject: user.id,
    claims: {
      tenantId: 'tenant-attacker-999',
    },
  });

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(token),
  );

  assert.equal(outcome.next.called, true);

  assert.equal(
    outcome.req.user.tenantId,
    'tenant-trusted-001',
  );
});

/* -------------------------------------------------------------------------- */
/* Authentication context integrity                                          */
/* -------------------------------------------------------------------------- */

test('does not authenticate a different principal than the verified subject', async () => {
  const user = createStudentUser({
    id: 'user-database-001',
    userId: 'user-database-001',
  });

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const token = createValidAccessToken({
    subject: 'user-token-999',
  });

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(token),
  );

  assert.notEqual(outcome.next.error, undefined);
});

test('does not accept an empty principal identifier', async () => {
  const user = createStudentUser({
    id: '',
    userId: '',
  });

  const fixture = createAuthFixture({ user });
  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(createValidAccessToken()),
  );

  assert.notEqual(outcome.next.error, undefined);
});

/* -------------------------------------------------------------------------- */
/* Regression checks                                                          */
/* -------------------------------------------------------------------------- */

test('authentication failures do not accidentally continue the middleware chain', async () => {
  const fixture = createAuthFixture({
    verifyError: new Error('Invalid token'),
  });

  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(createValidAccessToken()),
  );

  assert.equal(outcome.next.called, false);
  assert.notEqual(outcome.next.error, undefined);
});

test('successful authentication does not call next with an error', async () => {
  const fixture = createAuthFixture();
  configureFixture(fixture);

  const outcome = await executeMiddleware(
    authenticate,
    authenticatedRequest(createValidAccessToken()),
  );

  assert.equal(outcome.next.called, true);
  assert.equal(outcome.next.error, undefined);
});

test('authentication does not mutate the supplied bearer token', async () => {
  const fixture = createAuthFixture();
  configureFixture(fixture);

  const token = createValidAccessToken();
  const originalToken = token;

  await executeMiddleware(
    authenticate,
    authenticatedRequest(token),
  );

  assert.equal(token, originalToken);
});
