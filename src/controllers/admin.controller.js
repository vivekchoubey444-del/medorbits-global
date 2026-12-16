/**
 * =============================================================================
 * MEDORBITS GLOBAL | ADMIN CONTROLLER
 * File: src/controllers/admin.controller.js
 * Version: 1.0.0
 *
 * Purpose:
 *   - Administrative API request handling.
 *   - Dashboard and platform statistics.
 *   - User and admission management.
 *   - Audit log access.
 *   - System health reporting.
 *
 * Architecture:
 *   Express Routes
 *       └── Admin Controller
 *               └── Admin Service
 *                       └── Models / Database Layer
 *
 * Security:
 *   - Authentication and authorization enforced by middleware.
 *   - No direct database access.
 *   - No credentials or secrets exposed.
 *   - No sensitive internal errors returned to clients.
 * =============================================================================
 */

import {
  getPaginationConfig,
  USER_STATUS,
  ADMISSION_CONSTANTS,
} from '../constants/index.js';

// =============================================================================
// CONTROLLER IDENTITY
// =============================================================================

export const ADMIN_CONTROLLER_IDENTITY = Object.freeze({
  name: 'MedOrbits Admin Controller',
  version: '1.0.0',
  module: 'admin.controller',
});

// =============================================================================
// CONFIGURATION
// =============================================================================

export const ADMIN_CONTROLLER_CONFIG = Object.freeze({
  defaultPage: 1,
  defaultLimit: 20,
  maximumLimit: 100,

  allowedUserStatuses: Object.freeze(
    Object.values(USER_STATUS),
  ),

  allowedApplicationStatuses: Object.freeze(
    Object.values(ADMISSION_CONSTANTS.STATUS),
  ),
});

// =============================================================================
// ERROR HANDLING
// =============================================================================

export class AdminControllerError extends Error {
  constructor(message, options = {}) {
    super(message, {
      cause: options.cause,
    });

    this.name = 'AdminControllerError';
    this.code = options.code ?? 'ADMIN_CONTROLLER_ERROR';
    this.statusCode = options.statusCode ?? 500;
  }
}

// =============================================================================
// RESPONSE HELPERS
// =============================================================================

function sendSuccess(
  res,
  data,
  message = 'Request completed successfully.',
  statusCode = 200,
  meta = null,
) {
  const response = {
    success: true,
    message,
    data,
  };

  if (meta) {
    response.meta = meta;
  }

  return res.status(statusCode).json(response);
}

function sendError(
  res,
  message,
  statusCode = 500,
  code = 'ADMIN_REQUEST_FAILED',
) {
  return res.status(statusCode).json({
    success: false,
    message,
    error: {
      code,
    },
  });
}

function asyncHandler(handler) {
  return function adminAsyncHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

// =============================================================================
// VALIDATION HELPERS
// =============================================================================

function validateIdentifier(value, field = 'id') {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > 128
  ) {
    throw new AdminControllerError(
      `A valid ${field} is required.`,
      {
        code: 'INVALID_IDENTIFIER',
        statusCode: 400,
      },
    );
  }

  return value.trim();
}

function validateStatus(value, allowedStatuses, field) {
  if (
    typeof value !== 'string' ||
    !allowedStatuses.includes(value)
  ) {
    throw new AdminControllerError(
      `Invalid ${field}.`,
      {
        code: 'INVALID_STATUS',
        statusCode: 400,
      },
    );
  }

  return value;
}

function getPagination(query = {}) {
  const page = Number(query.page ?? ADMIN_CONTROLLER_CONFIG.defaultPage);
  const limit = Number(query.limit ?? ADMIN_CONTROLLER_CONFIG.defaultLimit);

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(limit) ||
    limit < 1
  ) {
    throw new AdminControllerError(
      'Invalid pagination parameters.',
      {
        code: 'INVALID_PAGINATION',
        statusCode: 400,
      },
    );
  }

  const pagination = getPaginationConfig(
    page,
    Math.min(limit, ADMIN_CONTROLLER_CONFIG.maximumLimit),
  );

  return pagination;
}

function getOptionalSearch(query = {}) {
  const search = query.search;

  if (search === undefined || search === '') {
    return undefined;
  }

  if (
    typeof search !== 'string' ||
    search.trim().length > 150
  ) {
    throw new AdminControllerError(
      'Invalid search parameter.',
      {
        code: 'INVALID_SEARCH',
        statusCode: 400,
      },
    );
  }

  return search.trim();
}

// =============================================================================
// SERVICE VALIDATION
// =============================================================================

function requireServiceMethod(service, methodName) {
  if (
    !service ||
    typeof service[methodName] !== 'function'
  ) {
    throw new AdminControllerError(
      `Admin service method "${methodName}" is unavailable.`,
      {
        code: 'ADMIN_SERVICE_METHOD_UNAVAILABLE',
        statusCode: 500,
      },
    );
  }

  return service[methodName].bind(service);
}

// =============================================================================
// CONTROLLER FACTORY
// =============================================================================

export function createAdminController({
  adminService,
  logger = console,
} = {}) {
  if (!adminService) {
    throw new AdminControllerError(
      'Admin service dependency is required.',
      {
        code: 'ADMIN_SERVICE_REQUIRED',
      },
    );
  }

  function handleControllerError(res, error, next) {
    if (error instanceof AdminControllerError) {
      return sendError(
        res,
        error.message,
        error.statusCode,
        error.code,
      );
    }

    if (typeof next === 'function') {
      return next(error);
    }

    logger.error?.('Admin controller error:', {
      name: error?.name,
      message: error?.message,
      code: error?.code,
    });

    return sendError(
      res,
      'An internal administrative operation failed.',
      500,
      'ADMIN_INTERNAL_ERROR',
    );
  }

  function controller(handler) {
    return asyncHandler(async (req, res, next) => {
      try {
        return await handler(req, res, next);
      } catch (error) {
        return handleControllerError(res, error, next);
      }
    });
  }

  // ===========================================================================
  // DASHBOARD
  // ===========================================================================

  const getDashboard = controller(async (req, res) => {
    const service = requireServiceMethod(
      adminService,
      'getDashboard',
    );

    const result = await service({
      adminId: req.user?.id,
    });

    return sendSuccess(
      res,
      result,
      'Admin dashboard retrieved successfully.',
    );
  });

  // ===========================================================================
  // USER MANAGEMENT
  // ===========================================================================

  const getUsers = controller(async (req, res) => {
    const service = requireServiceMethod(
      adminService,
      'getUsers',
    );

    const pagination = getPagination(req.query);
    const search = getOptionalSearch(req.query);

    const result = await service({
      ...pagination,
      search,
      status: req.query.status,
      role: req.query.role,
    });

    return sendSuccess(
      res,
      result,
      'Users retrieved successfully.',
      200,
      pagination,
    );
  });

  const getUserById = controller(async (req, res) => {
    const userId = validateIdentifier(
      req.params.userId,
      'user ID',
    );

    const service = requireServiceMethod(
      adminService,
      'getUserById',
    );

    const result = await service(userId);

    if (!result) {
      throw new AdminControllerError(
        'User not found.',
        {
          code: 'USER_NOT_FOUND',
          statusCode: 404,
        },
      );
    }

    return sendSuccess(
      res,
      result,
      'User retrieved successfully.',
    );
  });

  const updateUserStatus = controller(async (req, res) => {
    const userId = validateIdentifier(
      req.params.userId,
      'user ID',
    );

    const status = validateStatus(
      req.body?.status,
      ADMIN_CONTROLLER_CONFIG.allowedUserStatuses,
      'user status',
    );

    if (req.user?.id === userId) {
      throw new AdminControllerError(
        'Administrators cannot change their own account status through this endpoint.',
        {
          code: 'SELF_STATUS_CHANGE_NOT_ALLOWED',
          statusCode: 403,
        },
      );
    }

    const service = requireServiceMethod(
      adminService,
      'updateUserStatus',
    );

    const result = await service({
      userId,
      status,
      adminId: req.user?.id,
    });

    return sendSuccess(
      res,
      result,
      'User status updated successfully.',
    );
  });

  // ===========================================================================
  // ADMISSION MANAGEMENT
  // ===========================================================================

  const getApplications = controller(async (req, res) => {
    const service = requireServiceMethod(
      adminService,
      'getApplications',
    );

    const pagination = getPagination(req.query);
    const search = getOptionalSearch(req.query);

    const result = await service({
      ...pagination,
      search,
      status: req.query.status,
      course: req.query.course,
      academicSession: req.query.academicSession,
    });

    return sendSuccess(
      res,
      result,
      'Admission applications retrieved successfully.',
      200,
      pagination,
    );
  });

  const getApplicationById = controller(async (req, res) => {
    const applicationId = validateIdentifier(
      req.params.applicationId,
      'application ID',
    );

    const service = requireServiceMethod(
      adminService,
      'getApplicationById',
    );

    const result = await service(applicationId);

    if (!result) {
      throw new AdminControllerError(
        'Admission application not found.',
        {
          code: 'APPLICATION_NOT_FOUND',
          statusCode: 404,
        },
      );
    }

    return sendSuccess(
      res,
      result,
      'Admission application retrieved successfully.',
    );
  });

  const updateApplicationStatus = controller(
    async (req, res) => {
      const applicationId = validateIdentifier(
        req.params.applicationId,
        'application ID',
      );

      const status = validateStatus(
        req.body?.status,
        ADMIN_CONTROLLER_CONFIG.allowedApplicationStatuses,
        'application status',
      );

      const service = requireServiceMethod(
        adminService,
        'updateApplicationStatus',
      );

      const result = await service({
        applicationId,
        status,
        adminId: req.user?.id,
        remarks:
          typeof req.body?.remarks === 'string'
            ? req.body.remarks.trim().slice(0, 2000)
            : undefined,
      });

      return sendSuccess(
        res,
        result,
        'Application status updated successfully.',
      );
    },
  );

  // ===========================================================================
  // AUDIT LOGS
  // ===========================================================================

  const getAuditLogs = controller(async (req, res) => {
    const service = requireServiceMethod(
      adminService,
      'getAuditLogs',
    );

    const pagination = getPagination(req.query);

    const result = await service({
      ...pagination,
      actorId: req.query.actorId,
      action: req.query.action,
      resourceType: req.query.resourceType,
      from: req.query.from,
      to: req.query.to,
    });

    return sendSuccess(
      res,
      result,
      'Audit logs retrieved successfully.',
      200,
      pagination,
    );
  });

  // ===========================================================================
  // SYSTEM HEALTH
  // ===========================================================================

  const getSystemHealth = controller(async (req, res) => {
    const service = requireServiceMethod(
      adminService,
      'getSystemHealth',
    );

    const result = await service();

    return sendSuccess(
      res,
      result,
      'System health retrieved successfully.',
    );
  });

  // ===========================================================================
  // PUBLIC CONTROLLER API
  // ===========================================================================

  return Object.freeze({
    getDashboard,

    getUsers,
    getUserById,
    updateUserStatus,

    getApplications,
    getApplicationById,
    updateApplicationStatus,

    getAuditLogs,

    getSystemHealth,
  });
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export default createAdminController;
