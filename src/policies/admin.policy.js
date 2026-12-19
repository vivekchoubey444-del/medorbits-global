'use strict';

/**
 * MedOrbits Admin Authorization Policy
 *
 * Centralized server-side authorization rules for administrative
 * operations. Deny by default.
 */

export const ADMIN_ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  OPERATIONS_ADMIN: 'operations_admin',
  ADMISSIONS_ADMIN: 'admissions_admin',
  FINANCE_ADMIN: 'finance_admin',
  SUPPORT_ADMIN: 'support_admin',
  CONTENT_ADMIN: 'content_admin',
  MODERATOR: 'moderator',
});

export const ADMIN_PERMISSIONS = Object.freeze({
  DASHBOARD_READ: 'admin:dashboard:read',

  USERS_READ: 'admin:users:read',
  USERS_CREATE: 'admin:users:create',
  USERS_UPDATE: 'admin:users:update',
  USERS_SUSPEND: 'admin:users:suspend',
  USERS_DELETE: 'admin:users:delete',

  ADMISSIONS_READ: 'admin:admissions:read',
  ADMISSIONS_REVIEW: 'admin:admissions:review',
  ADMISSIONS_APPROVE: 'admin:admissions:approve',
  ADMISSIONS_REJECT: 'admin:admissions:reject',

  APPLICATIONS_READ: 'admin:applications:read',
  APPLICATIONS_REVIEW: 'admin:applications:review',
  APPLICATIONS_UPDATE: 'admin:applications:update',

  PAYMENTS_READ: 'admin:payments:read',
  PAYMENTS_RECONCILE: 'admin:payments:reconcile',
  PAYMENTS_REFUND: 'admin:payments:refund',

  SUBSCRIPTIONS_READ: 'admin:subscriptions:read',
  SUBSCRIPTIONS_MANAGE: 'admin:subscriptions:manage',

  DOCUMENTS_READ: 'admin:documents:read',
  DOCUMENTS_VERIFY: 'admin:documents:verify',

  NOTIFICATIONS_READ: 'admin:notifications:read',
  NOTIFICATIONS_MANAGE: 'admin:notifications:manage',

  CONTENT_READ: 'admin:content:read',
  CONTENT_CREATE: 'admin:content:create',
  CONTENT_UPDATE: 'admin:content:update',
  CONTENT_DELETE: 'admin:content:delete',
  CONTENT_PUBLISH: 'admin:content:publish',

  REPORTS_READ: 'admin:reports:read',
  ANALYTICS_READ: 'admin:analytics:read',
  SETTINGS_READ: 'admin:settings:read',
  SETTINGS_UPDATE: 'admin:settings:update',

  AUDIT_LOGS_READ: 'admin:audit-logs:read',

  ROLES_READ: 'admin:roles:read',
  ROLES_MANAGE: 'admin:roles:manage',

  SYSTEM_READ: 'admin:system:read',
  SYSTEM_MANAGE: 'admin:system:manage',
});

const ALL_PERMISSIONS = Object.freeze(
  Object.values(ADMIN_PERMISSIONS),
);

const ROLE_PERMISSIONS = Object.freeze({
  [ADMIN_ROLES.SUPER_ADMIN]: ALL_PERMISSIONS,

  [ADMIN_ROLES.ADMIN]: Object.freeze([
    ADMIN_PERMISSIONS.DASHBOARD_READ,
    ADMIN_PERMISSIONS.USERS_READ,
    ADMIN_PERMISSIONS.USERS_CREATE,
    ADMIN_PERMISSIONS.USERS_UPDATE,
    ADMIN_PERMISSIONS.USERS_SUSPEND,
    ADMIN_PERMISSIONS.ADMISSIONS_READ,
    ADMIN_PERMISSIONS.ADMISSIONS_REVIEW,
    ADMIN_PERMISSIONS.ADMISSIONS_APPROVE,
    ADMIN_PERMISSIONS.ADMISSIONS_REJECT,
    ADMIN_PERMISSIONS.APPLICATIONS_READ,
    ADMIN_PERMISSIONS.APPLICATIONS_REVIEW,
    ADMIN_PERMISSIONS.APPLICATIONS_UPDATE,
    ADMIN_PERMISSIONS.PAYMENTS_READ,
    ADMIN_PERMISSIONS.SUBSCRIPTIONS_READ,
    ADMIN_PERMISSIONS.DOCUMENTS_READ,
    ADMIN_PERMISSIONS.DOCUMENTS_VERIFY,
    ADMIN_PERMISSIONS.NOTIFICATIONS_READ,
    ADMIN_PERMISSIONS.NOTIFICATIONS_MANAGE,
    ADMIN_PERMISSIONS.CONTENT_READ,
    ADMIN_PERMISSIONS.CONTENT_CREATE,
    ADMIN_PERMISSIONS.CONTENT_UPDATE,
    ADMIN_PERMISSIONS.CONTENT_DELETE,
    ADMIN_PERMISSIONS.CONTENT_PUBLISH,
    ADMIN_PERMISSIONS.REPORTS_READ,
    ADMIN_PERMISSIONS.ANALYTICS_READ,
    ADMIN_PERMISSIONS.AUDIT_LOGS_READ,
  ]),

  [ADMIN_ROLES.OPERATIONS_ADMIN]: Object.freeze([
    ADMIN_PERMISSIONS.DASHBOARD_READ,
    ADMIN_PERMISSIONS.USERS_READ,
    ADMIN_PERMISSIONS.USERS_UPDATE,
    ADMIN_PERMISSIONS.APPLICATIONS_READ,
    ADMIN_PERMISSIONS.APPLICATIONS_REVIEW,
    ADMIN_PERMISSIONS.APPLICATIONS_UPDATE,
    ADMIN_PERMISSIONS.DOCUMENTS_READ,
    ADMIN_PERMISSIONS.DOCUMENTS_VERIFY,
    ADMIN_PERMISSIONS.NOTIFICATIONS_READ,
    ADMIN_PERMISSIONS.REPORTS_READ,
  ]),

  [ADMIN_ROLES.ADMISSIONS_ADMIN]: Object.freeze([
    ADMIN_PERMISSIONS.DASHBOARD_READ,
    ADMIN_PERMISSIONS.ADMISSIONS_READ,
    ADMIN_PERMISSIONS.ADMISSIONS_REVIEW,
    ADMIN_PERMISSIONS.ADMISSIONS_APPROVE,
    ADMIN_PERMISSIONS.ADMISSIONS_REJECT,
    ADMIN_PERMISSIONS.APPLICATIONS_READ,
    ADMIN_PERMISSIONS.APPLICATIONS_REVIEW,
    ADMIN_PERMISSIONS.APPLICATIONS_UPDATE,
    ADMIN_PERMISSIONS.DOCUMENTS_READ,
    ADMIN_PERMISSIONS.DOCUMENTS_VERIFY,
    ADMIN_PERMISSIONS.REPORTS_READ,
  ]),

  [ADMIN_ROLES.FINANCE_ADMIN]: Object.freeze([
    ADMIN_PERMISSIONS.DASHBOARD_READ,
    ADMIN_PERMISSIONS.PAYMENTS_READ,
    ADMIN_PERMISSIONS.PAYMENTS_RECONCILE,
    ADMIN_PERMISSIONS.SUBSCRIPTIONS_READ,
    ADMIN_PERMISSIONS.SUBSCRIPTIONS_MANAGE,
    ADMIN_PERMISSIONS.REPORTS_READ,
    ADMIN_PERMISSIONS.ANALYTICS_READ,
  ]),

  [ADMIN_ROLES.SUPPORT_ADMIN]: Object.freeze([
    ADMIN_PERMISSIONS.DASHBOARD_READ,
    ADMIN_PERMISSIONS.USERS_READ,
    ADMIN_PERMISSIONS.APPLICATIONS_READ,
    ADMIN_PERMISSIONS.NOTIFICATIONS_READ,
    ADMIN_PERMISSIONS.NOTIFICATIONS_MANAGE,
  ]),

  [ADMIN_ROLES.CONTENT_ADMIN]: Object.freeze([
    ADMIN_PERMISSIONS.DASHBOARD_READ,
    ADMIN_PERMISSIONS.CONTENT_READ,
    ADMIN_PERMISSIONS.CONTENT_CREATE,
    ADMIN_PERMISSIONS.CONTENT_UPDATE,
    ADMIN_PERMISSIONS.CONTENT_DELETE,
    ADMIN_PERMISSIONS.CONTENT_PUBLISH,
  ]),

  [ADMIN_ROLES.MODERATOR]: Object.freeze([
    ADMIN_PERMISSIONS.DASHBOARD_READ,
    ADMIN_PERMISSIONS.USERS_READ,
    ADMIN_PERMISSIONS.CONTENT_READ,
    ADMIN_PERMISSIONS.CONTENT_UPDATE,
  ]),
});

export const ADMIN_POLICY_ERRORS = Object.freeze({
  INVALID_USER: 'ADMIN_POLICY_INVALID_USER',
  INVALID_ROLE: 'ADMIN_POLICY_INVALID_ROLE',
  INVALID_PERMISSION: 'ADMIN_POLICY_INVALID_PERMISSION',
  ACCOUNT_DISABLED: 'ADMIN_POLICY_ACCOUNT_DISABLED',
  ACCESS_DENIED: 'ADMIN_POLICY_ACCESS_DENIED',
});

/**
 * Extract normalized role identifiers from a verified user object.
 */
export function getAdminRoles(user) {
  if (!user || typeof user !== 'object') {
    return [];
  }

  const roles = Array.isArray(user.roles)
    ? user.roles
    : [user.role];

  return [
    ...new Set(
      roles.filter(
        (role) =>
          typeof role === 'string' &&
          Object.values(ADMIN_ROLES).includes(role),
      ),
    ),
  ];
}

/**
 * Check whether the account is eligible for administrative access.
 *
 * User identity and account status must come from trusted server-side
 * authentication and database records.
 */
export function isAdminAccountActive(user) {
  if (!user || typeof user !== 'object') {
    return false;
  }

  if (user.isDeleted === true || user.deletedAt) {
    return false;
  }

  if (user.isSuspended === true || user.suspendedAt) {
    return false;
  }

  if (user.isActive === false || user.disabled === true) {
    return false;
  }

  if (
    typeof user.status === 'string' &&
    !['active', 'verified'].includes(user.status.toLowerCase())
  ) {
    return false;
  }

  return true;
}

/**
 * Determine whether a user has an administrative role.
 */
export function isAdmin(user) {
  return (
    isAdminAccountActive(user) &&
    getAdminRoles(user).length > 0
  );
}

/**
 * Return permissions granted by the user's assigned roles.
 */
export function getAdminPermissions(user) {
  if (!isAdmin(user)) {
    return [];
  }

  const permissions = new Set();

  for (const role of getAdminRoles(user)) {
    for (const permission of ROLE_PERMISSIONS[role] ?? []) {
      permissions.add(permission);
    }
  }

  return [...permissions];
}

/**
 * Check whether a user has a specific administrative permission.
 */
export function hasAdminPermission(user, permission) {
  if (
    typeof permission !== 'string' ||
    !ALL_PERMISSIONS.includes(permission)
  ) {
    return false;
  }

  return getAdminPermissions(user).includes(permission);
}

/**
 * Check whether a user has at least one requested permission.
 */
export function hasAnyAdminPermission(user, permissions = []) {
  if (!Array.isArray(permissions) || permissions.length === 0) {
    return false;
  }

  return permissions.some((permission) =>
    hasAdminPermission(user, permission),
  );
}

/**
 * Check whether a user has every requested permission.
 */
export function hasAllAdminPermissions(user, permissions = []) {
  if (!Array.isArray(permissions) || permissions.length === 0) {
    return false;
  }

  return permissions.every((permission) =>
    hasAdminPermission(user, permission),
  );
}

/**
 * Check whether a user has a specific administrative role.
 */
export function hasAdminRole(user, role) {
  if (!Object.values(ADMIN_ROLES).includes(role)) {
    return false;
  }

  return isAdmin(user) && getAdminRoles(user).includes(role);
}

/**
 * Check whether a user has the super administrator role.
 */
export function isSuperAdmin(user) {
  return hasAdminRole(user, ADMIN_ROLES.SUPER_ADMIN);
}

/**
 * Evaluate an administrative authorization request.
 */
export function evaluateAdminAccess(
  user,
  permission,
  options = {},
) {
  if (!user || typeof user !== 'object') {
    return Object.freeze({
      allowed: false,
      reason: ADMIN_POLICY_ERRORS.INVALID_USER,
    });
  }

  if (!isAdminAccountActive(user)) {
    return Object.freeze({
      allowed: false,
      reason: ADMIN_POLICY_ERRORS.ACCOUNT_DISABLED,
    });
  }

  if (getAdminRoles(user).length === 0) {
    return Object.freeze({
      allowed: false,
      reason: ADMIN_POLICY_ERRORS.INVALID_ROLE,
    });
  }

  if (!ALL_PERMISSIONS.includes(permission)) {
    return Object.freeze({
      allowed: false,
      reason: ADMIN_POLICY_ERRORS.INVALID_PERMISSION,
    });
  }

  if (!hasAdminPermission(user, permission)) {
    return Object.freeze({
      allowed: false,
      reason: ADMIN_POLICY_ERRORS.ACCESS_DENIED,
    });
  }

  if (
    typeof options.additionalCheck === 'function' &&
    options.additionalCheck(user, options.context) !== true
  ) {
    return Object.freeze({
      allowed: false,
      reason: ADMIN_POLICY_ERRORS.ACCESS_DENIED,
    });
  }

  return Object.freeze({
    allowed: true,
    reason: null,
  });
}

/**
 * Assert that an administrative operation is authorized.
 *
 * Throws an error with a stable policy code when access is denied.
 */
export function assertAdminPermission(
  user,
  permission,
  options = {},
) {
  const result = evaluateAdminAccess(
    user,
    permission,
    options,
  );

  if (!result.allowed) {
    const error = new Error('Administrative access denied.');

    error.name = 'AuthorizationError';
    error.code = result.reason;
    error.statusCode = 403;

    throw error;
  }

  return true;
}

/**
 * Create an Express-compatible authorization middleware.
 *
 * Authentication middleware must execute before this middleware.
 */
export function requireAdminPermission(
  permission,
  options = {},
) {
  if (!ALL_PERMISSIONS.includes(permission)) {
    throw new TypeError('A valid administrative permission is required.');
  }

  const userProperty = options.userProperty ?? 'user';

  return function adminPermissionMiddleware(req, res, next) {
    const user = req?.[userProperty];

    const result = evaluateAdminAccess(
      user,
      permission,
      {
        additionalCheck: options.additionalCheck,
        context: req,
      },
    );

    if (!result.allowed) {
      return res.status(
        result.reason === ADMIN_POLICY_ERRORS.INVALID_USER ? 401 : 403,
      ).json({
        success: false,
        error: {
          code: result.reason,
          message: result.reason === ADMIN_POLICY_ERRORS.INVALID_USER
            ? 'Authentication is required.'
            : 'You are not authorized to perform this action.',
        },
      });
    }

    return next();
  };
}

/**
 * Create middleware requiring every permission in a list.
 */
export function requireAllAdminPermissions(permissions = []) {
  if (
    !Array.isArray(permissions) ||
    permissions.length === 0 ||
    permissions.some((permission) => !ALL_PERMISSIONS.includes(permission))
  ) {
    throw new TypeError('Valid administrative permissions are required.');
  }

  return function allAdminPermissionsMiddleware(req, res, next) {
    const user = req?.user;

    if (!isAdminAccountActive(user) || !hasAllAdminPermissions(user, permissions)) {
      return res.status(user ? 403 : 401).json({
        success: false,
        error: {
          code: ADMIN_POLICY_ERRORS.ACCESS_DENIED,
          message: user
            ? 'You are not authorized to perform this action.'
            : 'Authentication is required.',
        },
      });
    }

    return next();
  };
}

export default Object.freeze({
  ADMIN_ROLES,
  ADMIN_PERMISSIONS,
  ADMIN_POLICY_ERRORS,
  getAdminRoles,
  getAdminPermissions,
  isAdmin,
  isSuperAdmin,
  hasAdminRole,
  hasAdminPermission,
  hasAnyAdminPermission,
  hasAllAdminPermissions,
  evaluateAdminAccess,
  assertAdminPermission,
  requireAdminPermission,
  requireAllAdminPermissions,
});
