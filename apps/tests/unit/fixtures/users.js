
/**
 * MedOrbits Global
 * File: /apps/tests/unit/fixtures/users.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Standardized user and principal fixtures for authentication,
 *   authorization, RBAC, tenant isolation, and account validation tests.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in modules only.
 *
 * Security:
 *   All identities and credentials are synthetic test data.
 */

import { randomUUID } from 'node:crypto';

/**
 * Generate a unique test identifier.
 *
 * @param {string} [prefix]
 * @returns {string}
 */
export function createUserId(prefix = 'user') {
  return `${prefix}_${randomUUID()}`;
}

/**
 * Generate a unique test email address.
 *
 * @param {string} [prefix]
 * @returns {string}
 */
export function createUserEmail(prefix = 'user') {
  const safePrefix = String(prefix)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .slice(0, 40) || 'user';

  return `${safePrefix}.${randomUUID()}@example.test`;
}

/**
 * Generate a synthetic tenant identifier.
 *
 * @returns {string}
 */
export function createTenantId() {
  return `tenant_${randomUUID()}`;
}

/**
 * Standard account roles used in test fixtures.
 */
export const USER_ROLES = Object.freeze({
  ADMIN: 'admin',
  STUDENT: 'student',
  COUNSELLOR: 'counsellor',
  STAFF: 'staff',
  SUPPORT: 'support',
  RECRUITER: 'recruiter',
  INSTITUTION: 'institution',
});

/**
 * Standard account statuses used in test fixtures.
 */
export const USER_STATUSES = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  SUSPENDED: 'suspended',
  PENDING: 'pending',
  DELETED: 'deleted',
});

/**
 * Standard permission identifiers for unit tests.
 */
export const USER_PERMISSIONS = Object.freeze({
  USERS_READ: 'users:read',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',

  DOCUMENTS_READ: 'documents:read',
  DOCUMENTS_UPLOAD: 'documents:upload',
  DOCUMENTS_DELETE: 'documents:delete',
  DOCUMENTS_DOWNLOAD: 'documents:download',

  PAYMENTS_READ: 'payments:read',
  PAYMENTS_CREATE: 'payments:create',
  PAYMENTS_REFUND: 'payments:refund',

  LEADS_READ: 'leads:read',
  LEADS_CREATE: 'leads:create',
  LEADS_UPDATE: 'leads:update',

  APPLICATIONS_READ: 'applications:read',
  APPLICATIONS_CREATE: 'applications:create',
  APPLICATIONS_UPDATE: 'applications:update',

  SETTINGS_READ: 'settings:read',
  SETTINGS_UPDATE: 'settings:update',
});

/**
 * Default user fixture values.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createUser(overrides = {}) {
  const id = overrides.id ?? overrides.userId ?? createUserId();

  return {
    id,
    userId: id,
    email: createUserEmail(),
    name: 'Test User',
    firstName: 'Test',
    lastName: 'User',
    role: USER_ROLES.STUDENT,
    roles: [USER_ROLES.STUDENT],
    status: USER_STATUSES.ACTIVE,
    isActive: true,
    emailVerified: true,
    phoneVerified: false,
    phone: '+919876543210',
    tenantId: null,
    permissions: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Create a student user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createStudentUser(overrides = {}) {
  return createUser({
    role: USER_ROLES.STUDENT,
    roles: [USER_ROLES.STUDENT],
    name: 'Test Student',
    firstName: 'Test',
    lastName: 'Student',
    permissions: [],
    ...overrides,
  });
}

/**
 * Create an administrator user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createAdminUser(overrides = {}) {
  return createUser({
    role: USER_ROLES.ADMIN,
    roles: [USER_ROLES.ADMIN],
    name: 'Test Administrator',
    firstName: 'Test',
    lastName: 'Administrator',
    permissions: [
      USER_PERMISSIONS.USERS_READ,
      USER_PERMISSIONS.USERS_CREATE,
      USER_PERMISSIONS.USERS_UPDATE,
      USER_PERMISSIONS.USERS_DELETE,
      USER_PERMISSIONS.DOCUMENTS_READ,
      USER_PERMISSIONS.DOCUMENTS_DOWNLOAD,
      USER_PERMISSIONS.DOCUMENTS_DELETE,
      USER_PERMISSIONS.PAYMENTS_READ,
      USER_PERMISSIONS.PAYMENTS_REFUND,
      USER_PERMISSIONS.LEADS_READ,
      USER_PERMISSIONS.APPLICATIONS_READ,
      USER_PERMISSIONS.SETTINGS_READ,
      USER_PERMISSIONS.SETTINGS_UPDATE,
    ],
    ...overrides,
  });
}

/**
 * Create a counsellor user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createCounsellorUser(overrides = {}) {
  return createUser({
    role: USER_ROLES.COUNSELLOR,
    roles: [USER_ROLES.COUNSELLOR],
    name: 'Test Counsellor',
    firstName: 'Test',
    lastName: 'Counsellor',
    permissions: [
      USER_PERMISSIONS.LEADS_READ,
      USER_PERMISSIONS.LEADS_UPDATE,
      USER_PERMISSIONS.APPLICATIONS_READ,
      USER_PERMISSIONS.APPLICATIONS_UPDATE,
      USER_PERMISSIONS.DOCUMENTS_READ,
    ],
    ...overrides,
  });
}

/**
 * Create a staff user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createStaffUser(overrides = {}) {
  return createUser({
    role: USER_ROLES.STAFF,
    roles: [USER_ROLES.STAFF],
    name: 'Test Staff Member',
    permissions: [
      USER_PERMISSIONS.LEADS_READ,
      USER_PERMISSIONS.APPLICATIONS_READ,
    ],
    ...overrides,
  });
}

/**
 * Create a support user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createSupportUser(overrides = {}) {
  return createUser({
    role: USER_ROLES.SUPPORT,
    roles: [USER_ROLES.SUPPORT],
    name: 'Test Support Agent',
    permissions: [
      USER_PERMISSIONS.USERS_READ,
      USER_PERMISSIONS.DOCUMENTS_READ,
    ],
    ...overrides,
  });
}

/**
 * Create a recruiter user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createRecruiterUser(overrides = {}) {
  return createUser({
    role: USER_ROLES.RECRUITER,
    roles: [USER_ROLES.RECRUITER],
    name: 'Test Recruiter',
    permissions: [
      USER_PERMISSIONS.APPLICATIONS_READ,
      USER_PERMISSIONS.APPLICATIONS_UPDATE,
    ],
    ...overrides,
  });
}

/**
 * Create an institution user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createInstitutionUser(overrides = {}) {
  return createUser({
    role: USER_ROLES.INSTITUTION,
    roles: [USER_ROLES.INSTITUTION],
    name: 'Test Institution',
    permissions: [
      USER_PERMISSIONS.APPLICATIONS_READ,
      USER_PERMISSIONS.DOCUMENTS_READ,
    ],
    ...overrides,
  });
}

/**
 * Create an inactive user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createInactiveUser(overrides = {}) {
  return createUser({
    status: USER_STATUSES.INACTIVE,
    isActive: false,
    ...overrides,
  });
}

/**
 * Create a suspended user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createSuspendedUser(overrides = {}) {
  return createUser({
    status: USER_STATUSES.SUSPENDED,
    isActive: false,
    ...overrides,
  });
}

/**
 * Create a pending user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createPendingUser(overrides = {}) {
  return createUser({
    status: USER_STATUSES.PENDING,
    isActive: false,
    emailVerified: false,
    ...overrides,
  });
}

/**
 * Create a deleted user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createDeletedUser(overrides = {}) {
  return createUser({
    status: USER_STATUSES.DELETED,
    isActive: false,
    deletedAt: new Date().toISOString(),
    ...overrides,
  });
}

/**
 * Create an unverified user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createUnverifiedUser(overrides = {}) {
  return createUser({
    emailVerified: false,
    phoneVerified: false,
    ...overrides,
  });
}

/**
 * Create a tenant-scoped user.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createTenantUser(overrides = {}) {
  const tenantId = overrides.tenantId ?? createTenantId();

  return createUser({
    tenantId,
    ...overrides,
  });
}

/**
 * Create a user with specific permissions.
 *
 * @param {string[]} permissions
 * @param {object} overrides
 * @returns {object}
 */
export function createUserWithPermissions(
  permissions = [],
  overrides = {},
) {
  if (!Array.isArray(permissions)) {
    throw new TypeError('permissions must be an array');
  }

  return createUser({
    permissions: [...permissions],
    ...overrides,
  });
}

/**
 * Create a multi-role user.
 *
 * @param {string[]} roles
 * @param {object} overrides
 * @returns {object}
 */
export function createMultiRoleUser(roles = [], overrides = {}) {
  if (!Array.isArray(roles) || roles.length === 0) {
    throw new TypeError('At least one role is required');
  }

  return createUser({
    role: roles[0],
    roles: [...new Set(roles)],
    ...overrides,
  });
}

/**
 * Create a principal object for authentication tests.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createPrincipal(overrides = {}) {
  const user = createUser(overrides);

  return {
    id: user.id,
    userId: user.userId,
    email: user.email,
    role: user.role,
    roles: [...user.roles],
    status: user.status,
    isActive: user.isActive,
    tenantId: user.tenantId,
    permissions: [...user.permissions],
  };
}

/**
 * Create a principal loader result.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createPrincipalResult(overrides = {}) {
  return createPrincipal({
    ...overrides,
  });
}

/**
 * Create a user with an intentionally invalid email.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createUserWithInvalidEmail(overrides = {}) {
  return createUser({
    email: 'invalid-email',
    ...overrides,
  });
}

/**
 * Create a user with an intentionally invalid role.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createUserWithInvalidRole(overrides = {}) {
  return createUser({
    role: 'super-root-unknown',
    roles: ['super-root-unknown'],
    ...overrides,
  });
}

/**
 * Create a user with an intentionally invalid identifier.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createUserWithInvalidId(overrides = {}) {
  return createUser({
    id: 'not-a-valid-uuid',
    userId: 'not-a-valid-uuid',
    ...overrides,
  });
}

/**
 * Create a user containing sensitive test fields.
 *
 * Useful for testing serialization and redaction.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createUserWithSensitiveFields(overrides = {}) {
  return createUser({
    password: 'Test-Only-Password-123!',
    passwordHash: 'test-password-hash',
    resetToken: 'test-reset-token',
    accessToken: 'test-access-token',
    refreshToken: 'test-refresh-token',
    mfaSecret: 'test-mfa-secret',
    ...overrides,
  });
}

/**
 * Create a minimal principal containing only identity fields.
 *
 * @param {object} overrides
 * @returns {object}
 */
export function createMinimalPrincipal(overrides = {}) {
  const id = overrides.id ?? createUserId();

  return {
    id,
    userId: id,
    ...overrides,
  };
}

/**
 * Create a collection of different user fixtures.
 *
 * @returns {object}
 */
export function createUserFixtureSet() {
  const tenantId = createTenantId();

  return {
    student: createStudentUser(),
    admin: createAdminUser(),
    counsellor: createCounsellorUser(),
    staff: createStaffUser(),
    support: createSupportUser(),
    recruiter: createRecruiterUser(),
    institution: createInstitutionUser(),
    inactive: createInactiveUser(),
    suspended: createSuspendedUser(),
    pending: createPendingUser(),
    deleted: createDeletedUser(),
    unverified: createUnverifiedUser(),
    tenantUser: createTenantUser({ tenantId }),
    otherTenantUser: createTenantUser(),
  };
}

/**
 * Create a plain serializable user snapshot.
 *
 * Excludes common credential and authentication fields.
 *
 * @param {object} user
 * @returns {object}
 */
export function createSafeUserSnapshot(user) {
  if (!user || typeof user !== 'object' || Array.isArray(user)) {
    throw new TypeError('A user object is required');
  }

  const sensitiveFields = new Set([
    'password',
    'passwordHash',
    'password_hash',
    'resetToken',
    'reset_token',
    'accessToken',
    'access_token',
    'refreshToken',
    'refresh_token',
    'mfaSecret',
    'mfa_secret',
    'secret',
    'apiKey',
    'api_key',
  ]);

  return Object.fromEntries(
    Object.entries(user).filter(([key]) => !sensitiveFields.has(key)),
  );
}
