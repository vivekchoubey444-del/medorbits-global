
/**
 * MedOrbits Global
 * File: /apps/tests/security/authorization.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-AUTHZ-001
 *
 * Purpose:
 *   Validate authorization boundaries and prevent privilege escalation.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Coverage:
 *   - Role-based access control
 *   - Permission-based access control
 *   - Resource ownership
 *   - Tenant isolation
 *   - IDOR protection
 *   - Administrator authorization
 *   - Privilege escalation prevention
 *   - Missing identity handling
 *   - Fail-closed authorization
 *
 * Assumptions:
 *   This suite expects the authentication module to export:
 *
 *     requireRole()
 *     requirePermission()
 *     requireOwnership()
 *     requireTenant()
 *
 *   The latter two names may differ in the current auth.js.
 *   Reconcile exports and function signatures before enabling
 *   this suite as a mandatory CI release gate.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  configureAuth,
  authenticate,
  requireRole,
  requirePermission,
  requireOwnership,
  requireTenant,
  resetAuthForTests,
} from '../../api/_lib/auth.js';

import {
  createMockRequest,
  createMockResponse,
  createMockNext,
} from '../unit/helpers/mocks.js';

import {
  createValidAccessToken,
  getTestTokenConfig,
} from '../unit/fixtures/tokens.js';

import {
  createStudentUser,
  createAdminUser,
  createCounsellorUser,
  createTenantUser,
  createInactiveUser,
  createUserWithPermissions,
  USER_PERMISSIONS,
} from '../unit/fixtures/users.js';

/* -------------------------------------------------------------------------- */
/* Configuration                                                              */
/* -------------------------------------------------------------------------- */

const tokenConfig = getTestTokenConfig();

const ISSUER = tokenConfig.issuer;
const AUDIENCE = tokenConfig.audience;

const USER_A_ID = 'user-owner-001';
const USER_B_ID = 'user-attacker-002';

const TENANT_A_ID = 'tenant-alpha-001';
const TENANT_B_ID = 'tenant-beta-002';

const RESOURCE_A_ID = 'document-resource-001';
const RESOURCE_B_ID = 'document-resource-002';

/**
 * Create an authentication adapter.
 *
 * @param {object} user
 * @returns {object}
 */
function createAuthAdapter(user) {
  return {
    async verifyAccessToken() {
      return {
        sub: user.id,
        iss: ISSUER,
        aud: AUDIENCE,
        exp: Math.floor(Date.now() / 1000) + 3600,
        iat: Math.floor(Date.now() / 1000),
      };
    },

    async loadPrincipal(subject) {
      if (subject !== user.id) {
        return null;
      }

      return {
        ...user,
        id: user.id,
        userId: user.userId ?? user.id,
      };
    },
  };
}

/**
 * Configure authentication for a principal.
 *
 * @param {object} user
 */
function configurePrincipal(user) {
  const adapter = createAuthAdapter(user);

  configureAuth({
    verifyAccessToken: adapter.verifyAccessToken,
    loadPrincipal: adapter.loadPrincipal,
    issuer: ISSUER,
    audience: AUDIENCE,
  });
}

/**
 * Create an authenticated request.
 *
 * @param {object} user
 * @param {object} overrides
 * @returns {object}
 */
function createAuthorizedRequest(user, overrides = {}) {
  const token = createValidAccessToken({
    subject: user.id,
  });

  return createMockRequest({
    method: 'GET',
    url: '/api/protected',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json',
    },
    auth: undefined,
    user: undefined,
    ...overrides,
  });
}

/**
 * Execute middleware.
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
 * Authenticate a fixture user and return the request.
 *
 * @param {object} user
 * @returns {Promise<object>}
 */
async function authenticateUser(user) {
  configurePrincipal(user);

  const req = createAuthorizedRequest(user);

  const result = await executeMiddleware(authenticate, req);

  assert.equal(
    result.next.error,
    undefined,
    'Test principal should authenticate successfully',
  );

  assert.equal(
    result.next.called,
    true,
    'Authentication middleware should continue',
  );

  return result.req;
}

/**
 * Assert that authorization rejects a request.
 *
 * @param {Function} middleware
 * @param {object} req
 * @returns {Promise<object>}
 */
async function assertAuthorizationDenied(middleware, req) {
  const outcome = await executeMiddleware(middleware, req);

  assert.notEqual(
    outcome.next.error,
    undefined,
    'Expected authorization to reject the request',
  );

  return outcome;
}

/**
 * Assert that authorization permits a request.
 *
 * @param {Function} middleware
 * @param {object} req
 * @returns {Promise<object>}
 */
async function assertAuthorizationAllowed(middleware, req) {
  const outcome = await executeMiddleware(middleware, req);

  assert.equal(
    outcome.next.called,
    true,
    'Expected authorization to continue',
  );

  assert.equal(
    outcome.next.error,
    undefined,
    'Expected no authorization error',
  );

  return outcome;
}

/**
 * Create a resource ownership fixture.
 *
 * @param {object} overrides
 * @returns {object}
 */
function createResource(overrides = {}) {
  return {
    id: RESOURCE_A_ID,
    ownerId: USER_A_ID,
    tenantId: TENANT_A_ID,
    status: 'active',
    ...overrides,
  };
}

/**
 * Reset authentication state between tests.
 */
beforeEach(() => {
  resetAuthForTests();
});

afterEach(() => {
  resetAuthForTests();
});

/* -------------------------------------------------------------------------- */
/* Role-based authorization                                                   */
/* -------------------------------------------------------------------------- */

test('administrator can access administrator-only resources', async () => {
  const admin = createAdminUser({
    id: 'admin-001',
  });

  const req = await authenticateUser(admin);

  await assertAuthorizationAllowed(
    requireRole('admin'),
    req,
  );
});

test('student cannot access administrator-only resources', async () => {
  const student = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(student);

  await assertAuthorizationDenied(
    requireRole('admin'),
    req,
  );
});

test('student cannot impersonate administrator through token claims', async () => {
  const student = createStudentUser({
    id: USER_A_ID,
  });

  const adapter = createAuthAdapter(student);

  configureAuth({
    verifyAccessToken: async () => ({
      sub: student.id,
      iss: ISSUER,
      aud: AUDIENCE,
      exp: Math.floor(Date.now() / 1000) + 3600,
      role: 'admin',
      roles: ['admin'],
    }),
    loadPrincipal: adapter.loadPrincipal,
    issuer: ISSUER,
    audience: AUDIENCE,
  });

  const req = createAuthorizedRequest(student);

  const authentication = await executeMiddleware(
    authenticate,
    req,
  );

  assert.equal(authentication.next.error, undefined);

  await assertAuthorizationDenied(
    requireRole('admin'),
    req,
  );
});

test('counsellor cannot access administrator-only resources', async () => {
  const counsellor = createCounsellorUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(counsellor);

  await assertAuthorizationDenied(
    requireRole('admin'),
    req,
  );
});

test('multiple allowed roles permit matching users', async () => {
  const counsellor = createCounsellorUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(counsellor);

  await assertAuthorizationAllowed(
    requireRole(['admin', 'counsellor']),
    req,
  );
});

test('multiple allowed roles reject unrelated users', async () => {
  const student = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(student);

  await assertAuthorizationDenied(
    requireRole(['admin', 'counsellor']),
    req,
  );
});

/* -------------------------------------------------------------------------- */
/* Permission-based authorization                                             */
/* -------------------------------------------------------------------------- */

test('user with required permission is authorized', async () => {
  const user = createUserWithPermissions(
    [USER_PERMISSIONS.DOCUMENTS_READ],
    {
      id: USER_A_ID,
    },
  );

  const req = await authenticateUser(user);

  await assertAuthorizationAllowed(
    requirePermission(USER_PERMISSIONS.DOCUMENTS_READ),
    req,
  );
});

test('user without required permission is denied', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
    permissions: [],
  });

  const req = await authenticateUser(user);

  await assertAuthorizationDenied(
    requirePermission(USER_PERMISSIONS.DOCUMENTS_DELETE),
    req,
  );
});

test('read permission does not grant delete permission', async () => {
  const user = createUserWithPermissions(
    [USER_PERMISSIONS.DOCUMENTS_READ],
    {
      id: USER_A_ID,
    },
  );

  const req = await authenticateUser(user);

  await assertAuthorizationDenied(
    requirePermission(USER_PERMISSIONS.DOCUMENTS_DELETE),
    req,
  );
});

test('document permission does not grant payment permission', async () => {
  const user = createUserWithPermissions(
    [USER_PERMISSIONS.DOCUMENTS_READ],
    {
      id: USER_A_ID,
    },
  );

  const req = await authenticateUser(user);

  await assertAuthorizationDenied(
    requirePermission(USER_PERMISSIONS.PAYMENTS_REFUND),
    req,
  );
});

test('empty permission configuration does not grant access', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
    permissions: [],
  });

  const req = await authenticateUser(user);

  await assertAuthorizationDenied(
    requirePermission(USER_PERMISSIONS.USERS_DELETE),
    req,
  );
});

/* -------------------------------------------------------------------------- */
/* Missing identity and fail-closed authorization                             */
/* -------------------------------------------------------------------------- */

test('rejects authorization when request has no authenticated user', async () => {
  const req = createMockRequest();

  await assertAuthorizationDenied(
    requireRole('admin'),
    req,
  );
});

test('rejects permission checks without authentication context', async () => {
  const req = createMockRequest();

  await assertAuthorizationDenied(
    requirePermission(USER_PERMISSIONS.DOCUMENTS_READ),
    req,
  );
});

test('rejects malformed role requirements', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  await assert.doesNotReject(async () => {
    const outcome = await executeMiddleware(
      requireRole([]),
      req,
    );

    assert.notEqual(outcome.next.error, undefined);
  });
});

test('rejects malformed permission requirements', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  await assert.doesNotReject(async () => {
    const outcome = await executeMiddleware(
      requirePermission([]),
      req,
    );

    assert.notEqual(outcome.next.error, undefined);
  });
});

/* -------------------------------------------------------------------------- */
/* Resource ownership and IDOR protection                                     */
/* -------------------------------------------------------------------------- */

test('resource owner can access their own resource', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  const resource = createResource({
    ownerId: USER_A_ID,
  });

  await assertAuthorizationAllowed(
    requireOwnership(resource),
    req,
  );
});

test('different user cannot access another user resource', async () => {
  const attacker = createStudentUser({
    id: USER_B_ID,
  });

  const req = await authenticateUser(attacker);

  const resource = createResource({
    ownerId: USER_A_ID,
  });

  await assertAuthorizationDenied(
    requireOwnership(resource),
    req,
  );
});

test('resource without owner identity is denied', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  const resource = createResource({
    ownerId: undefined,
  });

  await assertAuthorizationDenied(
    requireOwnership(resource),
    req,
  );
});

test('ownership checks reject null resources', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  await assertAuthorizationDenied(
    requireOwnership(null),
    req,
  );
});

test('ownership checks reject resources with missing identifiers', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  await assertAuthorizationDenied(
    requireOwnership({}),
    req,
  );
});

test('ownership checks do not accept a client-supplied owner override', async () => {
  const attacker = createStudentUser({
    id: USER_B_ID,
  });

  const req = await authenticateUser(attacker);

  req.body = {
    ownerId: USER_B_ID,
  };

  const resource = createResource({
    ownerId: USER_A_ID,
  });

  await assertAuthorizationDenied(
    requireOwnership(resource),
    req,
  );
});

/* -------------------------------------------------------------------------- */
/* Tenant isolation                                                           */
/* -------------------------------------------------------------------------- */

test('user can access resources in their own tenant', async () => {
  const user = createTenantUser({
    id: USER_A_ID,
    tenantId: TENANT_A_ID,
  });

  const req = await authenticateUser(user);

  await assertAuthorizationAllowed(
    requireTenant(TENANT_A_ID),
    req,
  );
});

test('user cannot access another tenant', async () => {
  const user = createTenantUser({
    id: USER_A_ID,
    tenantId: TENANT_A_ID,
  });

  const req = await authenticateUser(user);

  await assertAuthorizationDenied(
    requireTenant(TENANT_B_ID),
    req,
  );
});

test('tenant authorization rejects missing tenant context', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
    tenantId: null,
  });

  const req = await authenticateUser(user);

  await assertAuthorizationDenied(
    requireTenant(TENANT_A_ID),
    req,
  );
});

test('tenant authorization rejects missing required tenant identifier', async () => {
  const user = createTenantUser({
    id: USER_A_ID,
    tenantId: TENANT_A_ID,
  });

  const req = await authenticateUser(user);

  await assertAuthorizationDenied(
    requireTenant(''),
    req,
  );
});

test('tenant authorization does not trust request body tenant override', async () => {
  const user = createTenantUser({
    id: USER_A_ID,
    tenantId: TENANT_A_ID,
  });

  const req = await authenticateUser(user);

  req.body = {
    tenantId: TENANT_B_ID,
  };

  await assertAuthorizationDenied(
    requireTenant(TENANT_B_ID),
    req,
  );
});

test('tenant authorization does not trust query-string tenant override', async () => {
  const user = createTenantUser({
    id: USER_A_ID,
    tenantId: TENANT_A_ID,
  });

  const req = await authenticateUser(user);

  req.query = {
    tenantId: TENANT_B_ID,
  };

  await assertAuthorizationDenied(
    requireTenant(TENANT_B_ID),
    req,
  );
});

test('tenant-scoped resources cannot cross tenant boundaries', async () => {
  const user = createTenantUser({
    id: USER_A_ID,
    tenantId: TENANT_A_ID,
  });

  const req = await authenticateUser(user);

  const resource = createResource({
    ownerId: USER_A_ID,
    tenantId: TENANT_B_ID,
  });

  await assertAuthorizationDenied(
    requireTenant(resource.tenantId),
    req,
  );
});

/* -------------------------------------------------------------------------- */
/* Privilege escalation                                                       */
/* -------------------------------------------------------------------------- */

test('ordinary user cannot self-assign administrator role', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  req.body = {
    role: 'admin',
    roles: ['admin'],
  };

  await assertAuthorizationDenied(
    requireRole('admin'),
    req,
  );
});

test('ordinary user cannot grant themselves permissions', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
    permissions: [],
  });

  const req = await authenticateUser(user);

  req.body = {
    permissions: ['users:delete', '*'],
  };

  await assertAuthorizationDenied(
    requirePermission(USER_PERMISSIONS.USERS_DELETE),
    req,
  );
});

test('inactive accounts cannot gain access through role assignment', async () => {
  const user = createInactiveUser({
    id: USER_A_ID,
    role: 'admin',
    roles: ['admin'],
  });

  const req = await authenticateUser(user);

  await assertAuthorizationDenied(
    requireRole('admin'),
    req,
  );
});

/* -------------------------------------------------------------------------- */
/* Sensitive authorization boundaries                                        */
/* -------------------------------------------------------------------------- */

test('authorization does not mutate trusted principal roles', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  const originalRoles = [...req.user.roles];

  await executeMiddleware(
    requireRole('admin'),
    req,
  );

  assert.deepEqual(req.user.roles, originalRoles);
});

test('authorization does not mutate trusted principal permissions', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
    permissions: [
      USER_PERMISSIONS.DOCUMENTS_READ,
    ],
  });

  const req = await authenticateUser(user);

  const originalPermissions = [...req.user.permissions];

  await executeMiddleware(
    requirePermission(USER_PERMISSIONS.DOCUMENTS_DELETE),
    req,
  );

  assert.deepEqual(
    req.user.permissions,
    originalPermissions,
  );
});

test('authorization does not disclose resource ownership information in success paths', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  const resource = createResource({
    ownerId: USER_B_ID,
  });

  const outcome = await executeMiddleware(
    requireOwnership(resource),
    req,
  );

  assert.notEqual(outcome.next.error, undefined);

  const serialized = JSON.stringify(outcome.res.body ?? {});

  assert.equal(serialized.includes(USER_B_ID), false);
});

/* -------------------------------------------------------------------------- */
/* Authorization regression tests                                             */
/* -------------------------------------------------------------------------- */

test('authorization failure does not continue middleware chain', async () => {
  const user = createStudentUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  const outcome = await executeMiddleware(
    requireRole('admin'),
    req,
  );

  assert.equal(outcome.next.called, false);
  assert.notEqual(outcome.next.error, undefined);
});

test('successful authorization continues middleware chain', async () => {
  const user = createAdminUser({
    id: USER_A_ID,
  });

  const req = await authenticateUser(user);

  const outcome = await executeMiddleware(
    requireRole('admin'),
    req,
  );

  assert.equal(outcome.next.called, true);
  assert.equal(outcome.next.error, undefined);
});
