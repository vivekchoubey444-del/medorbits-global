'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File       : ai-auth.middleware.js
 * Directory  : /openai/middleware/
 * Version    : 3.2.2
 * Module     : ES Module
 * Runtime    : Node.js 22+
 *
 * PURPOSE
 * - Authenticate users accessing AI endpoints.
 * - Enforce role-based access control.
 * - Enforce AI-specific permissions.
 * - Prevent unauthorized AI operations.
 * - Validate authenticated user context.
 * - Protect administrative AI operations.
 * - Support optional permission policies.
 *
 * SECURITY
 * - Never trust user IDs supplied in request bodies.
 * - Never accept roles from client-controlled headers.
 * - Authentication must be performed by trusted middleware.
 * - Authorization must be checked on every protected request.
 *
 * ============================================================================
 */

import { timingSafeEqual } from 'node:crypto';

/* ============================================================================
 * 1. CONSTANTS
 * ============================================================================
 */

export const AI_AUTH_VERSION = '3.2.2';

export const AI_AUTH_ERRORS = Object.freeze({
  UNAUTHENTICATED: 'AI_AUTH_UNAUTHENTICATED',
  INVALID_CONTEXT: 'AI_AUTH_INVALID_CONTEXT',
  FORBIDDEN: 'AI_AUTH_FORBIDDEN',
  INSUFFICIENT_PERMISSION: 'AI_AUTH_INSUFFICIENT_PERMISSION',
  INVALID_ROLE: 'AI_AUTH_INVALID_ROLE',
  ADMIN_REQUIRED: 'AI_AUTH_ADMIN_REQUIRED',
  SERVICE_UNAVAILABLE: 'AI_AUTH_SERVICE_UNAVAILABLE',
});

export const AI_ROLES = Object.freeze({
  ADMIN: 'admin',
  SUPER_ADMIN: 'super_admin',
  COUNSELLOR: 'counsellor',
  ADVISOR: 'advisor',
  RECRUITER: 'recruiter',
  STUDENT: 'student',
  USER: 'user',
});

export const AI_PERMISSIONS = Object.freeze({
  USE_ASSISTANT: 'ai:assistant:use',
  USE_CHAT: 'ai:chat:use',
  USE_SEARCH: 'ai:search:use',
  USE_GUIDANCE: 'ai:guidance:use',

  VIEW_HISTORY: 'ai:history:view',
  DELETE_HISTORY: 'ai:history:delete',

  USE_DOCUMENT_ANALYSIS: 'ai:documents:analyze',
  USE_RECOMMENDATIONS: 'ai:recommendations:use',

  MODERATE_CONTENT: 'ai:moderation:manage',
  VIEW_ANALYTICS: 'ai:analytics:view',

  MANAGE_MODELS: 'ai:models:manage',
  MANAGE_CONFIGURATION: 'ai:config:manage',
  MANAGE_USAGE: 'ai:usage:manage',
});

/* ============================================================================
 * 2. ROLE PERMISSIONS
 * ============================================================================
 *
 * These are default permissions only.
 * A database-backed permission service should be authoritative when
 * implementing custom organizational access policies.
 *
 * ============================================================================
 */

export const DEFAULT_ROLE_PERMISSIONS = Object.freeze({
  [AI_ROLES.SUPER_ADMIN]: Object.freeze([
    ...Object.values(AI_PERMISSIONS),
  ]),

  [AI_ROLES.ADMIN]: Object.freeze([
    AI_PERMISSIONS.USE_ASSISTANT,
    AI_PERMISSIONS.USE_CHAT,
    AI_PERMISSIONS.USE_SEARCH,
    AI_PERMISSIONS.USE_GUIDANCE,
    AI_PERMISSIONS.VIEW_HISTORY,
    AI_PERMISSIONS.DELETE_HISTORY,
    AI_PERMISSIONS.USE_DOCUMENT_ANALYSIS,
    AI_PERMISSIONS.USE_RECOMMENDATIONS,
    AI_PERMISSIONS.MODERATE_CONTENT,
    AI_PERMISSIONS.VIEW_ANALYTICS,
    AI_PERMISSIONS.MANAGE_MODELS,
    AI_PERMISSIONS.MANAGE_CONFIGURATION,
    AI_PERMISSIONS.MANAGE_USAGE,
  ]),

  [AI_ROLES.COUNSELLOR]: Object.freeze([
    AI_PERMISSIONS.USE_ASSISTANT,
    AI_PERMISSIONS.USE_CHAT,
    AI_PERMISSIONS.USE_GUIDANCE,
    AI_PERMISSIONS.VIEW_HISTORY,
    AI_PERMISSIONS.USE_RECOMMENDATIONS,
  ]),

  [AI_ROLES.ADVISOR]: Object.freeze([
    AI_PERMISSIONS.USE_ASSISTANT,
    AI_PERMISSIONS.USE_CHAT,
    AI_PERMISSIONS.USE_GUIDANCE,
    AI_PERMISSIONS.VIEW_HISTORY,
    AI_PERMISSIONS.USE_RECOMMENDATIONS,
  ]),

  [AI_ROLES.RECRUITER]: Object.freeze([
    AI_PERMISSIONS.USE_ASSISTANT,
    AI_PERMISSIONS.USE_CHAT,
    AI_PERMISSIONS.USE_RECOMMENDATIONS,
  ]),

  [AI_ROLES.STUDENT]: Object.freeze([
    AI_PERMISSIONS.USE_ASSISTANT,
    AI_PERMISSIONS.USE_CHAT,
    AI_PERMISSIONS.USE_SEARCH,
    AI_PERMISSIONS.USE_GUIDANCE,
    AI_PERMISSIONS.VIEW_HISTORY,
    AI_PERMISSIONS.USE_RECOMMENDATIONS,
  ]),

  [AI_ROLES.USER]: Object.freeze([
    AI_PERMISSIONS.USE_ASSISTANT,
    AI_PERMISSIONS.USE_CHAT,
    AI_PERMISSIONS.USE_SEARCH,
  ]),
});

/* ============================================================================
 * 3. RESPONSE HELPERS
 * ============================================================================
 */

function sendError(res, statusCode, code, message) {
  return res.status(statusCode).json({
    success: false,

    error: {
      code,
      message,
    },
  });
}

/* ============================================================================
 * 4. AUTHENTICATED USER VALIDATION
 * ============================================================================
 */

export function isValidAIUser(user) {
  if (!user || typeof user !== 'object' || Array.isArray(user)) {
    return false;
  }

  if (
    typeof user.id !== 'string' &&
    typeof user.id !== 'number'
  ) {
    return false;
  }

  if (String(user.id).trim().length === 0) {
    return false;
  }

  if (
    typeof user.role !== 'string' ||
    !Object.hasOwn(AI_ROLES, user.role.toUpperCase()) &&
    !Object.values(AI_ROLES).includes(user.role)
  ) {
    return false;
  }

  if (user.permissions !== undefined && !Array.isArray(user.permissions)) {
    return false;
  }

  return true;
}

/* ============================================================================
 * 5. PERMISSION RESOLUTION
 * ============================================================================
 */

export function getUserAIPermissions(user) {
  if (!isValidAIUser(user)) {
    return [];
  }

  const role = user.role.toLowerCase();

  const rolePermissions =
    DEFAULT_ROLE_PERMISSIONS[role] || [];

  const explicitPermissions =
    Array.isArray(user.permissions)
      ? user.permissions.filter(
          (permission) => typeof permission === 'string',
        )
      : [];

  return [
    ...new Set([
      ...rolePermissions,
      ...explicitPermissions,
    ]),
  ];
}

/* ============================================================================
 * 6. PERMISSION CHECKER
 * ============================================================================
 */

export function hasAIPermission(user, permission) {
  if (
    typeof permission !== 'string' ||
    !permission.trim()
  ) {
    return false;
  }

  if (!isValidAIUser(user)) {
    return false;
  }

  return getUserAIPermissions(user).includes(permission);
}

/* ============================================================================
 * 7. AUTHENTICATION MIDDLEWARE
 * ============================================================================
 *
 * Requires an upstream authentication middleware to populate req.user.
 *
 * Example:
 * router.post(
 *   '/assistant',
 *   authenticate,
 *   aiAuthenticate,
 *   controller.assistant
 * );
 *
 * ============================================================================
 */

export function aiAuthenticate(req, res, next) {
  try {
    if (!req.user) {
      return sendError(
        res,
        401,
        AI_AUTH_ERRORS.UNAUTHENTICATED,
        'Authentication is required to access AI services.',
      );
    }

    if (!isValidAIUser(req.user)) {
      return sendError(
        res,
        401,
        AI_AUTH_ERRORS.INVALID_CONTEXT,
        'The authenticated user context is invalid.',
      );
    }

    if (
      req.user.isActive === false ||
      req.user.status === 'suspended' ||
      req.user.status === 'disabled'
    ) {
      return sendError(
        res,
        403,
        AI_AUTH_ERRORS.FORBIDDEN,
        'Your account cannot access AI services.',
      );
    }

    return next();
  } catch {
    return sendError(
      res,
      500,
      AI_AUTH_ERRORS.SERVICE_UNAVAILABLE,
      'AI authentication is temporarily unavailable.',
    );
  }
}

/* ============================================================================
 * 8. ROLE AUTHORIZATION
 * ============================================================================
 */

export function requireAIRole(...allowedRoles) {
  const roles = allowedRoles
    .flat()
    .filter((role) => typeof role === 'string')
    .map((role) => role.toLowerCase());

  return function aiRoleAuthorization(req, res, next) {
    if (!isValidAIUser(req.user)) {
      return sendError(
        res,
        401,
        AI_AUTH_ERRORS.UNAUTHENTICATED,
        'Authentication is required.',
      );
    }

    const userRole = req.user.role.toLowerCase();

    if (!roles.includes(userRole)) {
      return sendError(
        res,
        403,
        AI_AUTH_ERRORS.INVALID_ROLE,
        'You do not have the required role.',
      );
    }

    return next();
  };
}

/* ============================================================================
 * 9. PERMISSION AUTHORIZATION
 * ============================================================================
 */

export function requireAIPermission(permission) {
  return function aiPermissionAuthorization(req, res, next) {
    if (!isValidAIUser(req.user)) {
      return sendError(
        res,
        401,
        AI_AUTH_ERRORS.UNAUTHENTICATED,
        'Authentication is required.',
      );
    }

    if (!hasAIPermission(req.user, permission)) {
      return sendError(
        res,
        403,
        AI_AUTH_ERRORS.INSUFFICIENT_PERMISSION,
        'You do not have permission to perform this AI operation.',
      );
    }

    return next();
  };
}

/* ============================================================================
 * 10. MULTIPLE PERMISSIONS
 * ============================================================================
 */

export function requireAnyAIPermission(...permissions) {
  const required = permissions.flat();

  return function aiAnyPermissionAuthorization(req, res, next) {
    if (!isValidAIUser(req.user)) {
      return sendError(
        res,
        401,
        AI_AUTH_ERRORS.UNAUTHENTICATED,
        'Authentication is required.',
      );
    }

    const allowed = required.some(
      (permission) => hasAIPermission(req.user, permission),
    );

    if (!allowed) {
      return sendError(
        res,
        403,
        AI_AUTH_ERRORS.INSUFFICIENT_PERMISSION,
        'You do not have permission to perform this AI operation.',
      );
    }

    return next();
  };
}

/* ============================================================================
 * 11. ALL PERMISSIONS
 * ============================================================================
 */

export function requireAllAIPermissions(...permissions) {
  const required = permissions.flat();

  return function aiAllPermissionAuthorization(req, res, next) {
    if (!isValidAIUser(req.user)) {
      return sendError(
        res,
        401,
        AI_AUTH_ERRORS.UNAUTHENTICATED,
        'Authentication is required.',
      );
    }

    const allowed = required.every(
      (permission) => hasAIPermission(req.user, permission),
    );

    if (!allowed) {
      return sendError(
        res,
        403,
        AI_AUTH_ERRORS.INSUFFICIENT_PERMISSION,
        'You do not have all required AI permissions.',
      );
    }

    return next();
  };
}

/* ============================================================================
 * 12. ADMINISTRATOR AUTHORIZATION
 * ============================================================================
 */

export function requireAIAdmin(req, res, next) {
  if (!isValidAIUser(req.user)) {
    return sendError(
      res,
      401,
      AI_AUTH_ERRORS.UNAUTHENTICATED,
      'Authentication is required.',
    );
  }

  const allowedRoles = [
    AI_ROLES.ADMIN,
    AI_ROLES.SUPER_ADMIN,
  ];

  if (!allowedRoles.includes(req.user.role.toLowerCase())) {
    return sendError(
      res,
      403,
      AI_AUTH_ERRORS.ADMIN_REQUIRED,
      'Administrator access is required.',
    );
  }

  return next();
}

/* ============================================================================
 * 13. RESOURCE OWNERSHIP
 * ============================================================================
 *
 * Prevents users from accessing another user's AI conversation or history.
 * Resource IDs and owner IDs must come from trusted server-side data.
 *
 * ============================================================================
 */

export function requireAIResourceOwner({
  getOwnerId,
  allowAdmin = true,
} = {}) {
  if (typeof getOwnerId !== 'function') {
    throw new TypeError(
      'getOwnerId must be a function.',
    );
  }

  return async function aiResourceOwnership(req, res, next) {
    try {
      if (!isValidAIUser(req.user)) {
        return sendError(
          res,
          401,
          AI_AUTH_ERRORS.UNAUTHENTICATED,
          'Authentication is required.',
        );
      }

      const isAdmin = [
        AI_ROLES.ADMIN,
        AI_ROLES.SUPER_ADMIN,
      ].includes(req.user.role.toLowerCase());

      if (allowAdmin && isAdmin) {
        return next();
      }

      const ownerId = await getOwnerId(req);

      if (
        ownerId === null ||
        ownerId === undefined ||
        String(ownerId) !== String(req.user.id)
      ) {
        return sendError(
          res,
          403,
          AI_AUTH_ERRORS.FORBIDDEN,
          'You cannot access this AI resource.',
        );
      }

      return next();
    } catch {
      return sendError(
        res,
        500,
        AI_AUTH_ERRORS.SERVICE_UNAVAILABLE,
        'Resource authorization is temporarily unavailable.',
      );
    }
  };
}

/* ============================================================================
 * 14. SERVICE-TO-SERVICE AUTHORIZATION
 * ============================================================================
 *
 * Optional middleware for internal service-to-service routes.
 *
 * Store the secret in a server-side environment variable.
 * Never expose it to frontend applications.
 *
 * ============================================================================
 */

function safeSecretCompare(provided, expected) {
  if (
    typeof provided !== 'string' ||
    typeof expected !== 'string'
  ) {
    return false;
  }

  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(
    providedBuffer,
    expectedBuffer,
  );
}

export function requireAIServiceToken({
  getToken = () => process.env.AI_SERVICE_TOKEN,
  headerName = 'x-ai-service-token',
} = {}) {
  if (typeof getToken !== 'function') {
    throw new TypeError('getToken must be a function.');
  }

  return function aiServiceAuthorization(req, res, next) {
    const expectedToken = getToken();

    if (
      typeof expectedToken !== 'string' ||
      expectedToken.length < 32
    ) {
      return sendError(
        res,
        503,
        AI_AUTH_ERRORS.SERVICE_UNAVAILABLE,
        'Internal AI service authentication is not configured.',
      );
    }

    const providedToken = req.get(headerName);

    if (!safeSecretCompare(providedToken, expectedToken)) {
      return sendError(
        res,
        401,
        AI_AUTH_ERRORS.UNAUTHENTICATED,
        'Invalid internal service credentials.',
      );
    }

    return next();
  };
}

/* ============================================================================
 * 15. PERMISSION POLICY FACTORY
 * ============================================================================
 */

export function createAIAuthorizationPolicy({
  roles = [],
  permissions = [],
  requireAll = false,
  adminOnly = false,
} = {}) {
  return function aiAuthorizationPolicy(req, res, next) {
    if (!isValidAIUser(req.user)) {
      return sendError(
        res,
        401,
        AI_AUTH_ERRORS.UNAUTHENTICATED,
        'Authentication is required.',
      );
    }

    const userRole = req.user.role.toLowerCase();

    if (adminOnly) {
      const isAdmin = [
        AI_ROLES.ADMIN,
        AI_ROLES.SUPER_ADMIN,
      ].includes(userRole);

      if (!isAdmin) {
        return sendError(
          res,
          403,
          AI_AUTH_ERRORS.ADMIN_REQUIRED,
          'Administrator access is required.',
        );
      }
    }

    if (roles.length > 0 && !roles.includes(userRole)) {
      return sendError(
        res,
        403,
        AI_AUTH_ERRORS.INVALID_ROLE,
        'Your role cannot access this operation.',
      );
    }

    if (permissions.length > 0) {
      const checks = permissions.map(
        (permission) => hasAIPermission(req.user, permission),
      );

      const allowed = requireAll
        ? checks.every(Boolean)
        : checks.some(Boolean);

      if (!allowed) {
        return sendError(
          res,
          403,
          AI_AUTH_ERRORS.INSUFFICIENT_PERMISSION,
          'You do not have the required AI permissions.',
        );
      }
    }

    return next();
  };
}

/* ============================================================================
 * 16. DEFAULT EXPORT
 * ============================================================================
 */

const aiAuthMiddleware = Object.freeze({
  AI_AUTH_VERSION,
  AI_AUTH_ERRORS,
  AI_ROLES,
  AI_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,

  isValidAIUser,
  getUserAIPermissions,
  hasAIPermission,

  aiAuthenticate,
  requireAIRole,
  requireAIPermission,
  requireAnyAIPermission,
  requireAllAIPermissions,
  requireAIAdmin,
  requireAIResourceOwner,
  requireAIServiceToken,
  createAIAuthorizationPolicy,
});

export default aiAuthMiddleware;
