'use strict';

/**
 * MedOrbits Global
 * File: src/models/permission.model.js
 * Version: 3.2.2
 *
 * Purpose:
 * - Define permission constants and structures.
 * - Validate permission definitions.
 * - Evaluate resource-level permissions.
 * - Support role-based access control (RBAC).
 * - Provide reusable permission utilities.
 *
 * Security:
 * - Permission checks must run on the server.
 * - Never trust roles or permissions supplied by clients.
 * - Database persistence belongs in the repository layer.
 */

export const PERMISSION_ACTIONS = Object.freeze([
  'create',
  'read',
  'update',
  'delete',
  'manage',
  'approve',
  'reject',
  'publish',
  'export',
  'verify',
  'assign',
  'review',
]);

export const PERMISSION_RESOURCES = Object.freeze([
  'users',
  'roles',
  'permissions',
  'admissions',
  'applications',
  'courses',
  'colleges',
  'universities',
  'documents',
  'payments',
  'subscriptions',
  'notifications',
  'jobs',
  'internships',
  'content',
  'reports',
  'analytics',
  'settings',
  'audit_logs',
  'system',
]);

export const PERMISSION_ERRORS = Object.freeze({
  INVALID_PERMISSION: 'INVALID_PERMISSION',
  INVALID_RESOURCE: 'INVALID_PERMISSION_RESOURCE',
  INVALID_ACTION: 'INVALID_PERMISSION_ACTION',
  INVALID_ROLE: 'INVALID_PERMISSION_ROLE',
  INVALID_DEFINITION: 'INVALID_PERMISSION_DEFINITION',
  ACCESS_DENIED: 'PERMISSION_ACCESS_DENIED',
});

/**
 * Normalize a permission identifier.
 *
 * Supported format:
 * resource:action
 *
 * Example:
 * applications:read
 */
export function normalizePermission(permission) {
  if (
    typeof permission !== 'string' ||
    !permission.trim()
  ) {
    throw new TypeError(PERMISSION_ERRORS.INVALID_PERMISSION);
  }

  const normalized = permission.trim().toLowerCase();
  const parts = normalized.split(':');

  if (parts.length !== 2) {
    throw new TypeError(PERMISSION_ERRORS.INVALID_PERMISSION);
  }

  const [resource, action] = parts;

  if (!PERMISSION_RESOURCES.includes(resource)) {
    throw new TypeError(PERMISSION_ERRORS.INVALID_RESOURCE);
  }

  if (!PERMISSION_ACTIONS.includes(action)) {
    throw new TypeError(PERMISSION_ERRORS.INVALID_ACTION);
  }

  return `${resource}:${action}`;
}

/**
 * Create a permission definition.
 */
export function createPermissionDefinition({
  resource,
  action,
  description = '',
  isActive = true,
} = {}) {
  if (
    typeof resource !== 'string' ||
    typeof action !== 'string'
  ) {
    throw new TypeError(PERMISSION_ERRORS.INVALID_DEFINITION);
  }

  const permission = normalizePermission(
    `${resource}:${action}`,
  );

  if (typeof description !== 'string') {
    throw new TypeError(PERMISSION_ERRORS.INVALID_DEFINITION);
  }

  if (typeof isActive !== 'boolean') {
    throw new TypeError(PERMISSION_ERRORS.INVALID_DEFINITION);
  }

  const [normalizedResource, normalizedAction] =
    permission.split(':');

  return Object.freeze({
    permission,
    resource: normalizedResource,
    action: normalizedAction,
    description: description.trim(),
    isActive,
  });
}

/**
 * Create the complete permission matrix.
 */
export function createPermissionMatrix() {
  const matrix = {};

  for (const resource of PERMISSION_RESOURCES) {
    matrix[resource] = Object.freeze(
      PERMISSION_ACTIONS.map(
        (action) => `${resource}:${action}`,
      ),
    );
  }

  return Object.freeze(matrix);
}

/**
 * Return all supported permissions.
 */
export function getAllPermissions() {
  return PERMISSION_RESOURCES.flatMap((resource) =>
    PERMISSION_ACTIONS.map(
      (action) => `${resource}:${action}`,
    ),
  );
}

/**
 * Check whether a permission is supported.
 */
export function isValidPermission(permission) {
  try {
    normalizePermission(permission);
    return true;
  } catch {
    return false;
  }
}

/**
 * Normalize a list of permissions.
 */
export function normalizePermissions(permissions = []) {
  if (!Array.isArray(permissions)) {
    throw new TypeError(PERMISSION_ERRORS.INVALID_PERMISSION);
  }

  return [...new Set(permissions.map(normalizePermission))];
}

/**
 * Check whether a role has a specific permission.
 */
export function roleHasPermission(role, permission) {
  if (!role || typeof role !== 'object') {
    return false;
  }

  const normalizedPermission = normalizePermission(permission);

  if (role.isActive === false) {
    return false;
  }

  if (role.permissions === '*') {
    return true;
  }

  if (!Array.isArray(role.permissions)) {
    return false;
  }

  return role.permissions.some((item) => {
    try {
      return normalizePermission(item) === normalizedPermission;
    } catch {
      return false;
    }
  });
}

/**
 * Evaluate user permission access.
 *
 * The user and role objects must originate from trusted
 * server-side authentication and authorization data.
 */
export function userHasPermission(user, permission, roles = []) {
  if (!user || typeof user !== 'object') {
    return false;
  }

  if (
    user.isActive === false ||
    user.status === 'suspended' ||
    user.status === 'deleted'
  ) {
    return false;
  }

  const normalizedPermission = normalizePermission(permission);

  const userPermissions = Array.isArray(user.permissions)
    ? user.permissions
    : [];

  const directPermission = userPermissions.some((item) => {
    try {
      return normalizePermission(item) === normalizedPermission;
    } catch {
      return false;
    }
  });

  if (directPermission) {
    return true;
  }

  const assignedRoles = Array.isArray(user.roles)
    ? user.roles
    : user.role
      ? [user.role]
      : [];

  return assignedRoles.some((assignedRole) => {
    const role = typeof assignedRole === 'string'
      ? roles.find((item) => item?.name === assignedRole)
      : assignedRole;

    return roleHasPermission(role, normalizedPermission);
  });
}

/**
 * Check whether a user has at least one permission.
 */
export function userHasAnyPermission(user, permissions, roles = []) {
  if (!Array.isArray(permissions) || permissions.length === 0) {
    return false;
  }

  return permissions.some((permission) =>
    userHasPermission(user, permission, roles),
  );
}

/**
 * Check whether a user has every requested permission.
 */
export function userHasAllPermissions(user, permissions, roles = []) {
  if (!Array.isArray(permissions) || permissions.length === 0) {
    return false;
  }

  return permissions.every((permission) =>
    userHasPermission(user, permission, roles),
  );
}

/**
 * Require a permission or throw an authorization error.
 */
export function assertPermission(user, permission, roles = []) {
  if (!userHasPermission(user, permission, roles)) {
    const error = new Error(PERMISSION_ERRORS.ACCESS_DENIED);

    error.code = PERMISSION_ERRORS.ACCESS_DENIED;
    error.statusCode = 403;
    error.isOperational = true;

    throw error;
  }

  return true;
}

/**
 * Create a permission record suitable for persistence.
 */
export function createPermissionRecord(input = {}) {
  const definition = createPermissionDefinition(input);

  return Object.freeze({
    ...definition,
    id: input.id ?? null,
    createdAt: input.createdAt ?? null,
    updatedAt: input.updatedAt ?? null,
  });
}

/**
 * Return permission constants and utility methods.
 */
export default Object.freeze({
  PERMISSION_ACTIONS,
  PERMISSION_RESOURCES,
  PERMISSION_ERRORS,
  normalizePermission,
  createPermissionDefinition,
  createPermissionMatrix,
  getAllPermissions,
  isValidPermission,
  normalizePermissions,
  roleHasPermission,
  userHasPermission,
  userHasAnyPermission,
  userHasAllPermissions,
  assertPermission,
  createPermissionRecord,
});
