'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /models/publishing/routes.js
 * Module: Publishing Routes
 * Version: 1.0.0
 * Runtime: Node.js >= 22
 *
 * PURPOSE
 *   - Register publishing content API endpoints.
 *   - Delegate HTTP requests to the publishing controller.
 *   - Apply authentication and permission middleware.
 *   - Support content lifecycle operations.
 *   - Keep routing separate from business and database logic.
 *
 * ARCHITECTURE
 *   Express Router
 *       ↓
 *   Authentication Middleware
 *       ↓
 *   Permission Middleware
 *       ↓
 *   Publishing Controller
 *       ↓
 *   Publishing Service
 *       ↓
 *   Publishing Model
 *       ↓
 *   PostgreSQL
 *
 * IMPORTANT
 *   - Controller and middleware dependencies are injected.
 *   - Authentication is required by default.
 *   - Do not expose administrative publishing operations publicly.
 *   - This file does not implement authorization by itself.
 * =============================================================================
 */

import express from 'express';

// =============================================================================
// CONSTANTS
// =============================================================================

const ROUTE_PREFIX = '/publishing';

const DEFAULT_PERMISSIONS = Object.freeze({
  read: 'publishing.read',
  create: 'publishing.create',
  update: 'publishing.update',
  delete: 'publishing.delete',
  publish: 'publishing.publish',
  schedule: 'publishing.schedule',
  archive: 'publishing.archive',
  restore: 'publishing.restore'
});

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// =============================================================================
// ROUTE ERROR
// =============================================================================

export class PublishingRouteError extends Error {
  constructor(message, options = {}) {
    super(message);

    this.name = 'PublishingRouteError';
    this.code = options.code || 'PUBLISHING_ROUTE_ERROR';
    this.statusCode = options.statusCode || 500;
  }
}

// =============================================================================
// VALIDATION MIDDLEWARE
// =============================================================================

function validateContentId(req, res, next) {
  const { id } = req.params;

  if (
    typeof id !== 'string' ||
    !UUID_PATTERN.test(id)
  ) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_CONTENT_ID',
        message: 'A valid content UUID is required.'
      }
    });
  }

  return next();
}

function validateSlug(req, res, next) {
  const { slug } = req.params;

  if (
    typeof slug !== 'string' ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_CONTENT_SLUG',
        message: 'A valid content slug is required.'
      }
    });
  }

  return next();
}

function validatePagination(req, res, next) {
  const { limit, offset } = req.query;

  if (limit !== undefined) {
    const parsedLimit = Number(limit);

    if (
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 100
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_LIMIT',
          message: 'limit must be an integer between 1 and 100.'
        }
      });
    }
  }

  if (offset !== undefined) {
    const parsedOffset = Number(offset);

    if (
      !Number.isSafeInteger(parsedOffset) ||
      parsedOffset < 0
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_OFFSET',
          message: 'offset must be a non-negative integer.'
        }
      });
    }
  }

  return next();
}

function validateRequestBody(req, res, next) {
  if (
    !req.body ||
    typeof req.body !== 'object' ||
    Array.isArray(req.body)
  ) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_REQUEST_BODY',
        message: 'A valid JSON object is required.'
      }
    });
  }

  return next();
}

// =============================================================================
// CONTROLLER VALIDATION
// =============================================================================

function validateController(controller) {
  const requiredMethods = [
    'list',
    'create',
    'getById',
    'getBySlug',
    'update',
    'publish',
    'schedule',
    'archive',
    'restore',
    'remove'
  ];

  for (const method of requiredMethods) {
    if (typeof controller?.[method] !== 'function') {
      throw new PublishingRouteError(
        `Publishing controller method "${method}" is required.`,
        {
          code: 'PUBLISHING_CONTROLLER_METHOD_MISSING'
        }
      );
    }
  }
}

// =============================================================================
// MIDDLEWARE HELPERS
// =============================================================================

function createPermissionMiddleware(
  requirePermission,
  permission
) {
  if (typeof requirePermission !== 'function') {
    return null;
  }

  return requirePermission(permission);
}

function getRouteMiddleware({
  authenticate,
  requirePermission,
  permission,
  customMiddleware = []
}) {
  const middleware = [];

  if (authenticate) {
    middleware.push(authenticate);
  }

  const permissionMiddleware = createPermissionMiddleware(
    requirePermission,
    permission
  );

  if (permissionMiddleware) {
    middleware.push(permissionMiddleware);
  }

  middleware.push(...customMiddleware);

  return middleware;
}

// =============================================================================
// ROUTER FACTORY
// =============================================================================

/**
 * Create the publishing Express router.
 *
 * @param {object} options
 * @param {object} options.controller Publishing controller.
 * @param {Function} options.authenticate Authentication middleware.
 * @param {Function} options.requirePermission Permission middleware factory.
 * @param {object} options.permissions Optional permission overrides.
 * @param {object} options.middleware Optional route middleware.
 * @returns {import('express').Router}
 */
export function createPublishingRouter({
  controller,
  authenticate,
  requirePermission,
  permissions = {},
  middleware = {},
  requireAuthentication = true
} = {}) {
  validateController(controller);

  if (
    requireAuthentication &&
    typeof authenticate !== 'function'
  ) {
    throw new PublishingRouteError(
      'Authentication middleware is required.',
      {
        code: 'PUBLISHING_AUTHENTICATION_MIDDLEWARE_MISSING'
      }
    );
  }

  if (
    requirePermission !== undefined &&
    typeof requirePermission !== 'function'
  ) {
    throw new PublishingRouteError(
      'requirePermission must be a middleware factory.'
    );
  }

  const permissionMap = Object.freeze({
    ...DEFAULT_PERMISSIONS,
    ...permissions
  });

  const router = express.Router();

  // ---------------------------------------------------------------------------
  // Common route middleware
  // ---------------------------------------------------------------------------

  if (requireAuthentication) {
    router.use(authenticate);
  }

  // ---------------------------------------------------------------------------
  // GET /publishing
  // List publishing content
  // ---------------------------------------------------------------------------

  router.get(
    '/',
    ...getRouteMiddleware({
      authenticate: null,
      requirePermission,
      permission: permissionMap.read,
      customMiddleware: [
        validatePagination,
        ...(middleware.list || [])
      ]
    }),
    controller.list
  );

  // ---------------------------------------------------------------------------
  // GET /publishing/slug/:slug
  // Retrieve content using its slug
  // ---------------------------------------------------------------------------

  router.get(
    '/slug/:slug',
    ...getRouteMiddleware({
      authenticate: null,
      requirePermission,
      permission: permissionMap.read,
      customMiddleware: [
        validateSlug,
        ...(middleware.getBySlug || [])
      ]
    }),
    controller.getBySlug
  );

  // ---------------------------------------------------------------------------
  // GET /publishing/:id
  // Retrieve content using its UUID
  // ---------------------------------------------------------------------------

  router.get(
    '/:id',
    ...getRouteMiddleware({
      authenticate: null,
      requirePermission,
      permission: permissionMap.read,
      customMiddleware: [
        validateContentId,
        ...(middleware.getById || [])
      ]
    }),
    controller.getById
  );

  // ---------------------------------------------------------------------------
  // POST /publishing
  // Create content
  // ---------------------------------------------------------------------------

  router.post(
    '/',
    ...getRouteMiddleware({
      authenticate: null,
      requirePermission,
      permission: permissionMap.create,
      customMiddleware: [
        validateRequestBody,
        ...(middleware.create || [])
      ]
    }),
    controller.create
  );

  // ---------------------------------------------------------------------------
  // PATCH /publishing/:id
  // Update content
  // ---------------------------------------------------------------------------

  router.patch(
    '/:id',
    ...getRouteMiddleware({
      authenticate: null,
      requirePermission,
      permission: permissionMap.update,
      customMiddleware: [
        validateContentId,
        validateRequestBody,
        ...(middleware.update || [])
      ]
    }),
    controller.update
  );

  // ---------------------------------------------------------------------------
  // POST /publishing/:id/publish
  // Publish content immediately
  // ---------------------------------------------------------------------------

  router.post(
    '/:id/publish',
    ...getRouteMiddleware({
      authenticate: null,
      requirePermission,
      permission: permissionMap.publish,
      customMiddleware: [
        validateContentId,
        ...(middleware.publish || [])
      ]
    }),
    controller.publish
  );

  // ---------------------------------------------------------------------------
  // POST /publishing/:id/schedule
  // Schedule content
  // ---------------------------------------------------------------------------

  router.post(
    '/:id/schedule',
    ...getRouteMiddleware({
      authenticate: null,
      requirePermission,
      permission: permissionMap.schedule,
      customMiddleware: [
        validateContentId,
        validateRequestBody,
        ...(middleware.schedule || [])
      ]
    }),
    controller.schedule
  );

  // ---------------------------------------------------------------------------
  // POST /publishing/:id/archive
  // Archive content
  // ---------------------------------------------------------------------------

  router.post(
    '/:id/archive',
    ...getRouteMiddleware({
      authenticate: null,
      requirePermission,
      permission: permissionMap.archive,
      customMiddleware: [
        validateContentId,
        ...(middleware.archive || [])
      ]
    }),
    controller.archive
  );

  // ---------------------------------------------------------------------------
  // POST /publishing/:id/restore
  // Restore soft-deleted content
  // ---------------------------------------------------------------------------

  router.post(
    '/:id/restore',
    ...getRouteMiddleware({
      authenticate: null,
      requirePermission,
      permission: permissionMap.restore,
      customMiddleware: [
        validateContentId,
        ...(middleware.restore || [])
      ]
    }),
    controller.restore
  );

  // ---------------------------------------------------------------------------
  // DELETE /publishing/:id
  // Soft-delete content
  // ---------------------------------------------------------------------------

  router.delete(
    '/:id',
    ...getRouteMiddleware({
      authenticate: null,
      requirePermission,
      permission: permissionMap.delete,
      customMiddleware: [
        validateContentId,
        ...(middleware.remove || [])
      ]
    }),
    controller.remove
  );

  // ---------------------------------------------------------------------------
  // Router metadata
  // ---------------------------------------------------------------------------

  Object.defineProperty(router, 'publishingRoutePrefix', {
    value: ROUTE_PREFIX,
    enumerable: false,
    writable: false,
    configurable: false
  });

  return router;
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export default createPublishingRouter;
