'use strict';

/**
 * =============================================================================
 * MEDORBITS -- SAVED ITEMS CONTROLLER
 * =============================================================================
 *
 * File: src/controllers/saved-items.controller.js
 * Version: 1.0.0
 *
 * Responsibilities:
 *   - Save resources to a user's personal collection.
 *   - Retrieve a user's saved resources.
 *   - Check whether a resource is saved.
 *   - Remove saved resources.
 *   - Support pagination and resource filtering.
 *
 * Security:
 *   - Authentication required for every operation.
 *   - Users can access only their own saved items.
 *   - User IDs are taken exclusively from authenticated identity.
 *   - Client-supplied ownership fields are never trusted.
 *   - Database queries must be parameterized.
 *   - Duplicate bookmarks must be prevented at database level.
 *
 * Repository contract:
 *   create(data)
 *   findMany(options)
 *   findByUserAndResource(userId, resourceType, resourceId)
 *   exists(userId, resourceType, resourceId)
 *   deleteByUserAndResource(userId, resourceType, resourceId)
 *
 * IMPORTANT:
 *   Repository methods are integration contracts. Adapt them to the
 *   actual MedOrbits repository implementation.
 * =============================================================================
 */

const HTTP_STATUS = Object.freeze({
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
});

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_IDENTIFIER_LENGTH = 128;

const RESOURCE_TYPES = Object.freeze([
  'college',
  'university',
  'course',
  'job',
  'internship',
  'scholarship',
  'hostel',
  'entrance_exam',
  'career',
  'article',
  'service',
]);

const ALLOWED_SORT_ORDERS = Object.freeze([
  'asc',
  'desc',
]);

/**
 * Send a consistent API response.
 *
 * @param {object} res
 * @param {number} status
 * @param {string} code
 * @param {string} message
 * @param {object} [data]
 * @returns {object}
 */
function sendResponse(res, status, code, message, data) {
  const response = {
    success: status >= 200 && status < 300,
    code,
    message,
  };

  if (data !== undefined) {
    response.data = data;
  }

  return res.status(status).json(response);
}

/**
 * Normalize a resource identifier.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
function normalizeIdentifier(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const identifier = value.trim();

  if (
    !identifier ||
    identifier.length > MAX_IDENTIFIER_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(identifier)
  ) {
    return null;
  }

  return identifier;
}

/**
 * Normalize a resource type.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
function normalizeResourceType(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const resourceType = value.trim().toLowerCase();

  return RESOURCE_TYPES.includes(resourceType)
    ? resourceType
    : null;
}

/**
 * Parse a positive integer.
 *
 * @param {unknown} value
 * @param {number} fallback
 * @param {number} maximum
 * @returns {number|null}
 */
function parsePositiveInteger(
  value,
  fallback,
  maximum = Number.MAX_SAFE_INTEGER
) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 1 ||
    parsed > maximum
  ) {
    return null;
  }

  return parsed;
}

/**
 * Resolve the authenticated user identifier.
 *
 * Supports common authentication payload conventions.
 *
 * @param {object} req
 * @returns {string|null}
 */
function getAuthenticatedUserId(req) {
  return normalizeIdentifier(
    req.user?.id ??
    req.user?._id ??
    req.user?.userId
  );
}

/**
 * Validate a saved-item payload.
 *
 * Only resource information is accepted.
 * Ownership and timestamps are generated server-side.
 *
 * @param {object} body
 * @returns {{data: object|null, error: string|null}}
 */
function validateSavedItemPayload(body = {}) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body)
  ) {
    return {
      data: null,
      error: 'Invalid saved-item payload.',
    };
  }

  const resourceType = normalizeResourceType(
    body.resource_type
  );

  if (!resourceType) {
    return {
      data: null,
      error: 'Unsupported resource type.',
    };
  }

  const resourceId = normalizeIdentifier(
    body.resource_id
  );

  if (!resourceId) {
    return {
      data: null,
      error: 'A valid resource identifier is required.',
    };
  }

  return {
    data: {
      resource_type: resourceType,
      resource_id: resourceId,
    },
    error: null,
  };
}

/**
 * Serialize a saved-item record.
 *
 * Avoid returning internal database fields or ownership metadata
 * that is not required by the client.
 *
 * @param {object} item
 * @returns {object|null}
 */
function serializeSavedItem(item) {
  if (
    !item ||
    typeof item !== 'object' ||
    Array.isArray(item)
  ) {
    return null;
  }

  return {
    id: item.id ?? item._id ?? null,
    resource_type: item.resource_type ?? null,
    resource_id: item.resource_id ?? null,
    resource: item.resource ?? null,
    created_at: item.created_at ?? null,
  };
}

/**
 * Create saved-items controller.
 *
 * Required repository methods:
 *
 * create({
 *   user_id,
 *   resource_type,
 *   resource_id
 * })
 *
 * findMany({
 *   userId,
 *   filters,
 *   page,
 *   limit,
 *   offset,
 *   sortOrder
 * })
 *
 * findByUserAndResource(userId, resourceType, resourceId)
 *
 * exists(userId, resourceType, resourceId)
 *
 * deleteByUserAndResource(userId, resourceType, resourceId)
 *
 * @param {object} dependencies
 * @param {object} dependencies.savedItemsRepository
 * @param {object} [dependencies.logger]
 * @returns {object}
 */
function createSavedItemsController({
  savedItemsRepository,
  logger = console,
} = {}) {
  const requiredMethods = [
    'create',
    'findMany',
    'findByUserAndResource',
    'exists',
    'deleteByUserAndResource',
  ];

  if (
    !savedItemsRepository ||
    requiredMethods.some(
      (method) =>
        typeof savedItemsRepository[method] !== 'function'
    )
  ) {
    throw new TypeError(
      'Saved items repository does not implement the required methods.'
    );
  }

  /**
   * POST /api/saved-items
   *
   * Save a resource to the authenticated user's collection.
   */
  async function create(req, res, next) {
    try {
      const userId = getAuthenticatedUserId(req);

      if (!userId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.'
        );
      }

      const { data, error } = validateSavedItemPayload(
        req.body
      );

      if (error) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_SAVED_ITEM',
          error
        );
      }

      const existing =
        await savedItemsRepository.findByUserAndResource(
          userId,
          data.resource_type,
          data.resource_id
        );

      if (existing) {
        return sendResponse(
          res,
          HTTP_STATUS.CONFLICT,
          'ITEM_ALREADY_SAVED',
          'This item is already in your saved collection.',
          {
            item: serializeSavedItem(existing),
          }
        );
      }

      const savedItem = await savedItemsRepository.create({
        user_id: userId,
        resource_type: data.resource_type,
        resource_id: data.resource_id,
      });

      if (!savedItem) {
        throw new Error(
          'Saved item repository returned no record.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.CREATED,
        'ITEM_SAVED',
        'Item saved successfully.',
        {
          item: serializeSavedItem(savedItem),
        }
      );
    } catch (error) {
      if (
        error?.code === 'SAVED_ITEM_DUPLICATE' ||
        error?.code === '23505'
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.CONFLICT,
          'ITEM_ALREADY_SAVED',
          'This item is already saved.'
        );
      }

      logger.error?.('[SavedItems] Create failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * GET /api/saved-items
   *
   * Retrieve saved items belonging to the authenticated user.
   *
   * Query parameters:
   *   page
   *   limit
   *   resource_type
   */
  async function list(req, res, next) {
    try {
      const userId = getAuthenticatedUserId(req);

      if (!userId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.'
        );
      }

      const page = parsePositiveInteger(
        req.query?.page,
        DEFAULT_PAGE
      );

      const limit = parsePositiveInteger(
        req.query?.limit,
        DEFAULT_LIMIT,
        MAX_LIMIT
      );

      if (page === null || limit === null) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_PAGINATION',
          'Invalid pagination parameters.'
        );
      }

      const filters = {};

      if (req.query?.resource_type !== undefined) {
        const resourceType = normalizeResourceType(
          req.query.resource_type
        );

        if (!resourceType) {
          return sendResponse(
            res,
            HTTP_STATUS.BAD_REQUEST,
            'INVALID_RESOURCE_TYPE',
            'Unsupported resource type.'
          );
        }

        filters.resource_type = resourceType;
      }

      const offset = (page - 1) * limit;

      if (!Number.isSafeInteger(offset)) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_PAGINATION',
          'Requested page is out of range.'
        );
      }

      const result = await savedItemsRepository.findMany({
        userId,
        filters,
        page,
        limit,
        offset,
        sortOrder: 'desc',
      });

      if (
        !result ||
        !Array.isArray(result.records) ||
        !Number.isSafeInteger(result.total) ||
        result.total < 0
      ) {
        throw new TypeError(
          'Saved items repository returned an invalid result.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'SAVED_ITEMS_RETRIEVED',
        'Saved items retrieved successfully.',
        {
          items: result.records.map(serializeSavedItem),
          pagination: {
            page,
            limit,
            total: result.total,
            totalPages: Math.ceil(result.total / limit),
            hasNextPage: offset + limit < result.total,
            hasPreviousPage: page > 1,
          },
        }
      );
    } catch (error) {
      logger.error?.('[SavedItems] List failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * GET /api/saved-items/check/:resourceType/:resourceId
   *
   * Check whether the authenticated user has saved a resource.
   */
  async function check(req, res, next) {
    try {
      const userId = getAuthenticatedUserId(req);

      if (!userId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.'
        );
      }

      const resourceType = normalizeResourceType(
        req.params?.resourceType
      );

      const resourceId = normalizeIdentifier(
        req.params?.resourceId
      );

      if (!resourceType || !resourceId) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_RESOURCE',
          'Invalid resource type or identifier.'
        );
      }

      const saved = await savedItemsRepository.exists(
        userId,
        resourceType,
        resourceId
      );

      if (typeof saved !== 'boolean') {
        throw new TypeError(
          'Saved items repository returned an invalid existence result.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'SAVED_ITEM_STATUS',
        'Saved item status retrieved.',
        {
          resource_type: resourceType,
          resource_id: resourceId,
          saved,
        }
      );
    } catch (error) {
      logger.error?.('[SavedItems] Check failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * DELETE /api/saved-items/:resourceType/:resourceId
   *
   * Remove a saved resource belonging to the authenticated user.
   */
  async function remove(req, res, next) {
    try {
      const userId = getAuthenticatedUserId(req);

      if (!userId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.'
        );
      }

      const resourceType = normalizeResourceType(
        req.params?.resourceType
      );

      const resourceId = normalizeIdentifier(
        req.params?.resourceId
      );

      if (!resourceType || !resourceId) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_RESOURCE',
          'Invalid resource type or identifier.'
        );
      }

      const deleted =
        await savedItemsRepository.deleteByUserAndResource(
          userId,
          resourceType,
          resourceId
        );

      if (!deleted) {
        return sendResponse(
          res,
          HTTP_STATUS.NOT_FOUND,
          'SAVED_ITEM_NOT_FOUND',
          'Saved item was not found.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'SAVED_ITEM_REMOVED',
        'Item removed from your saved collection.',
        {
          resource_type: resourceType,
          resource_id: resourceId,
        }
      );
    } catch (error) {
      logger.error?.('[SavedItems] Remove failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  return Object.freeze({
    create,
    list,
    check,
    remove,
  });
}

module.exports = {
  HTTP_STATUS,
  RESOURCE_TYPES,
  createSavedItemsController,
  getAuthenticatedUserId,
  normalizeIdentifier,
  normalizeResourceType,
  parsePositiveInteger,
  validateSavedItemPayload,
  serializeSavedItem,
};
