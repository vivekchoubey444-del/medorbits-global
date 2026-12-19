'use strict';

/**
 * =============================================================================
 * MEDORBITS -- REVIEW CONTROLLER
 * =============================================================================
 *
 * File: src/controllers/review.controller.js
 * Version: 1.0.0
 *
 * Responsibilities:
 *   - Retrieve published reviews.
 *   - Retrieve individual reviews.
 *   - Submit authenticated user reviews.
 *   - Update reviews owned by the authenticated user.
 *   - Moderate reviews through authorized administrative workflows.
 *   - Validate pagination, ratings, and review content.
 *
 * Security:
 *   - Authentication is enforced by route middleware.
 *   - Administrative permissions are enforced by route middleware.
 *   - Users cannot modify another user's review.
 *   - Public responses expose published reviews only.
 *   - User-supplied status and moderation fields are never trusted.
 *   - Database operations are delegated to the repository.
 *
 * Repository contract:
 *   findMany(options)
 *   findPublishedById(id)
 *   findById(id)
 *   create(data)
 *   updateOwned(id, ownerId, data)
 *   updateModeration(id, data)
 *
 * IMPORTANT:
 *   Adapt repository method names to the actual MedOrbits implementation.
 * =============================================================================
 */

const HTTP_STATUS = Object.freeze({
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
});

const REVIEW_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  HIDDEN: 'hidden',
});

const ALLOWED_REVIEW_STATUSES = Object.freeze(
  Object.values(REVIEW_STATUS)
);

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 100;

const MIN_RATING = 1;
const MAX_RATING = 5;

const MIN_TITLE_LENGTH = 3;
const MAX_TITLE_LENGTH = 120;
const MIN_CONTENT_LENGTH = 10;
const MAX_CONTENT_LENGTH = 3000;
const MAX_RESOURCE_ID_LENGTH = 128;

/**
 * Fields that must never be accepted from public review submissions.
 */
const PROTECTED_FIELDS = Object.freeze([
  'user_id',
  'owner_id',
  'author_id',
  'status',
  'moderation_status',
  'moderated_by',
  'moderated_at',
  'moderation_note',
  'is_verified',
  'is_featured',
  'is_published',
  'published_at',
  'approved_at',
  'rejected_at',
  'created_at',
  'updated_at',
  'deleted_at',
  'helpful_count',
  'report_count',
]);

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'secret',
  'clientsecret',
  'apikey',
  'authorization',
  'cookie',
  'sessiontoken',
  'otp',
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
 * Normalize an identifier.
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
    identifier.length > MAX_RESOURCE_ID_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(identifier)
  ) {
    return null;
  }

  return identifier;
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
 * Validate a rating.
 *
 * @param {unknown} value
 * @returns {number|null}
 */
function normalizeRating(value) {
  const rating = Number(value);

  if (
    !Number.isInteger(rating) ||
    rating < MIN_RATING ||
    rating > MAX_RATING
  ) {
    return null;
  }

  return rating;
}

/**
 * Normalize a text field.
 *
 * @param {unknown} value
 * @param {number} minimum
 * @param {number} maximum
 * @returns {string|null}
 */
function normalizeText(value, minimum, maximum) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();

  if (
    normalized.length < minimum ||
    normalized.length > maximum ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(normalized)
  ) {
    return null;
  }

  return normalized;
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

  const allowedTypes = new Set([
    'course',
    'college',
    'university',
    'service',
    'counselling',
    'internship',
    'job',
    'platform',
  ]);

  return allowedTypes.has(resourceType)
    ? resourceType
    : null;
}

/**
 * Recursively redact sensitive response fields.
 *
 * @param {unknown} value
 * @param {number} depth
 * @returns {unknown}
 */
function redactSensitiveData(value, depth = 0) {
  if (depth > 10) {
    return '[MAX_DEPTH_EXCEEDED]';
  }

  if (Array.isArray(value)) {
    return value.map((item) =>
      redactSensitiveData(item, depth + 1)
    );
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  const result = {};

  for (const [key, item] of Object.entries(value)) {
    const normalizedKey = key
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase();

    if (SENSITIVE_KEYS.has(normalizedKey)) {
      result[key] = '[REDACTED]';
      continue;
    }

    result[key] = redactSensitiveData(
      item,
      depth + 1
    );
  }

  return result;
}

/**
 * Extract safe public review fields.
 *
 * Avoid returning unrestricted database records.
 *
 * @param {object} review
 * @param {boolean} includeModeration
 * @returns {object|null}
 */
function serializeReview(review, includeModeration = false) {
  if (
    !review ||
    typeof review !== 'object' ||
    Array.isArray(review)
  ) {
    return null;
  }

  const output = {
    id: review.id ?? review._id ?? null,
    resource_type: review.resource_type ?? null,
    resource_id: review.resource_id ?? null,
    rating: review.rating ?? null,
    title: review.title ?? null,
    content: review.content ?? null,
    author: review.author
      ? redactSensitiveData(review.author)
      : undefined,
    created_at: review.created_at ?? null,
    updated_at: review.updated_at ?? null,
  };

  if (includeModeration) {
    output.status = review.status ?? null;
    output.moderation_note = review.moderation_note ?? null;
    output.moderated_at = review.moderated_at ?? null;
    output.moderated_by = review.moderated_by ?? null;
  }

  return output;
}

/**
 * Validate the public review submission payload.
 *
 * @param {object} body
 * @returns {{data: object|null, error: string|null}}
 */
function validateReviewPayload(body = {}) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body)
  ) {
    return {
      data: null,
      error: 'Invalid review payload.',
    };
  }

  const resourceType = normalizeResourceType(
    body.resource_type
  );

  if (!resourceType) {
    return {
      data: null,
      error: 'Invalid review resource type.',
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

  const rating = normalizeRating(body.rating);

  if (rating === null) {
    return {
      data: null,
      error: 'Rating must be an integer between 1 and 5.',
    };
  }

  const title = normalizeText(
    body.title,
    MIN_TITLE_LENGTH,
    MAX_TITLE_LENGTH
  );

  if (!title) {
    return {
      data: null,
      error: `Review title must contain ${MIN_TITLE_LENGTH} to ${MAX_TITLE_LENGTH} characters.`,
    };
  }

  const content = normalizeText(
    body.content,
    MIN_CONTENT_LENGTH,
    MAX_CONTENT_LENGTH
  );

  if (!content) {
    return {
      data: null,
      error: `Review content must contain ${MIN_CONTENT_LENGTH} to ${MAX_CONTENT_LENGTH} characters.`,
    };
  }

  return {
    data: {
      resource_type: resourceType,
      resource_id: resourceId,
      rating,
      title,
      content,
    },
    error: null,
  };
}

/**
 * Create review controller.
 *
 * Required repository methods:
 *
 * findMany({
 *   filters,
 *   page,
 *   limit,
 *   offset,
 *   sortBy,
 *   sortOrder,
 *   publishedOnly
 * })
 *
 * findPublishedById(id)
 * findById(id)
 * create(data)
 * updateOwned(id, ownerId, data)
 * updateModeration(id, data)
 *
 * @param {object} dependencies
 * @param {object} dependencies.reviewRepository
 * @param {object} [dependencies.logger]
 * @returns {object}
 */
function createReviewController({
  reviewRepository,
  logger = console,
} = {}) {
  if (
    !reviewRepository ||
    typeof reviewRepository.findMany !== 'function' ||
    typeof reviewRepository.findPublishedById !== 'function' ||
    typeof reviewRepository.findById !== 'function' ||
    typeof reviewRepository.create !== 'function' ||
    typeof reviewRepository.updateOwned !== 'function' ||
    typeof reviewRepository.updateModeration !== 'function'
  ) {
    throw new TypeError(
      'Review repository does not implement the required methods.'
    );
  }

  /**
   * GET /api/reviews
   *
   * Retrieve published reviews.
   *
   * Optional filters:
   *   resource_type
   *   resource_id
   *   rating
   *   page
   *   limit
   */
  async function list(req, res, next) {
    try {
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
            'Invalid resource type.'
          );
        }

        filters.resource_type = resourceType;
      }

      if (req.query?.resource_id !== undefined) {
        const resourceId = normalizeIdentifier(
          req.query.resource_id
        );

        if (!resourceId) {
          return sendResponse(
            res,
            HTTP_STATUS.BAD_REQUEST,
            'INVALID_RESOURCE_ID',
            'Invalid resource identifier.'
          );
        }

        filters.resource_id = resourceId;
      }

      if (req.query?.rating !== undefined) {
        const rating = normalizeRating(
          req.query.rating
        );

        if (rating === null) {
          return sendResponse(
            res,
            HTTP_STATUS.BAD_REQUEST,
            'INVALID_RATING',
            'Rating must be between 1 and 5.'
          );
        }

        filters.rating = rating;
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

      const result = await reviewRepository.findMany({
        filters,
        page,
        limit,
        offset,
        sortBy: 'created_at',
        sortOrder: 'desc',
        publishedOnly: true,
      });

      if (
        !result ||
        !Array.isArray(result.records) ||
        !Number.isSafeInteger(result.total) ||
        result.total < 0
      ) {
        throw new TypeError(
          'Review repository returned an invalid result.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'REVIEWS_RETRIEVED',
        'Reviews retrieved successfully.',
        {
          reviews: result.records.map((review) =>
            serializeReview(review)
          ),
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
      logger.error?.('[Review] List operation failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * GET /api/reviews/:id
   *
   * Retrieve one published review.
   */
  async function getById(req, res, next) {
    try {
      const id = normalizeIdentifier(
        req.params?.id
      );

      if (!id) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REVIEW_ID',
          'Invalid review identifier.'
        );
      }

      const review = await reviewRepository.findPublishedById(id);

      if (!review) {
        return sendResponse(
          res,
          HTTP_STATUS.NOT_FOUND,
          'REVIEW_NOT_FOUND',
          'Review was not found.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'REVIEW_RETRIEVED',
        'Review retrieved successfully.',
        {
          review: serializeReview(review),
        }
      );
    } catch (error) {
      logger.error?.('[Review] Detail operation failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * POST /api/reviews
   *
   * Submit an authenticated user review.
   *
   * New reviews always enter pending moderation.
   * Ownership and author fields come from the authenticated session.
   */
  async function create(req, res, next) {
    try {
      const userId = normalizeIdentifier(
        req.user?.id ?? req.user?._id
      );

      if (!userId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required to submit a review.'
        );
      }

      const { data, error } = validateReviewPayload(
        req.body
      );

      if (error) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REVIEW',
          error
        );
      }

      const review = await reviewRepository.create({
        ...data,
        user_id: userId,
        status: REVIEW_STATUS.PENDING,
        is_verified: false,
      });

      if (!review) {
        throw new Error('Review creation returned no record.');
      }

      return sendResponse(
        res,
        HTTP_STATUS.CREATED,
        'REVIEW_SUBMITTED',
        'Review submitted successfully and is awaiting moderation.',
        {
          review: serializeReview(review, true),
        }
      );
    } catch (error) {
      if (error?.code === 'REVIEW_DUPLICATE') {
        return sendResponse(
          res,
          HTTP_STATUS.CONFLICT,
          'DUPLICATE_REVIEW',
          'A review already exists for this resource.'
        );
      }

      logger.error?.('[Review] Creation failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * PATCH /api/reviews/:id
   *
   * Update a review owned by the authenticated user.
   *
   * Only content fields can be modified.
   * Moderation status cannot be changed here.
   */
  async function update(req, res, next) {
    try {
      const userId = normalizeIdentifier(
        req.user?.id ?? req.user?._id
      );

      if (!userId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.'
        );
      }

      const id = normalizeIdentifier(
        req.params?.id
      );

      if (!id) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REVIEW_ID',
          'Invalid review identifier.'
        );
      }

      if (
        !req.body ||
        typeof req.body !== 'object' ||
        Array.isArray(req.body)
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REVIEW',
          'Invalid review update payload.'
        );
      }

      const allowedFields = new Set([
        'rating',
        'title',
        'content',
      ]);

      const suppliedFields = Object.keys(req.body);

      if (
        suppliedFields.length === 0 ||
        suppliedFields.some(
          (field) => !allowedFields.has(field)
        )
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REVIEW_FIELDS',
          'Only rating, title, and content can be updated.'
        );
      }

      const data = {};

      if (Object.hasOwn(req.body, 'rating')) {
        const rating = normalizeRating(req.body.rating);

        if (rating === null) {
          return sendResponse(
            res,
            HTTP_STATUS.BAD_REQUEST,
            'INVALID_RATING',
            'Rating must be an integer between 1 and 5.'
          );
        }

        data.rating = rating;
      }

      if (Object.hasOwn(req.body, 'title')) {
        const title = normalizeText(
          req.body.title,
          MIN_TITLE_LENGTH,
          MAX_TITLE_LENGTH
        );

        if (!title) {
          return sendResponse(
            res,
            HTTP_STATUS.BAD_REQUEST,
            'INVALID_TITLE',
            'Invalid review title.'
          );
        }

        data.title = title;
      }

      if (Object.hasOwn(req.body, 'content')) {
        const content = normalizeText(
          req.body.content,
          MIN_CONTENT_LENGTH,
          MAX_CONTENT_LENGTH
        );

        if (!content) {
          return sendResponse(
            res,
            HTTP_STATUS.BAD_REQUEST,
            'INVALID_CONTENT',
            'Invalid review content.'
          );
        }

        data.content = content;
      }

      const review = await reviewRepository.updateOwned(
        id,
        userId,
        {
          ...data,
          status: REVIEW_STATUS.PENDING,
        }
      );

      if (!review) {
        return sendResponse(
          res,
          HTTP_STATUS.NOT_FOUND,
          'REVIEW_NOT_FOUND',
          'Review was not found or cannot be updated.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'REVIEW_UPDATED',
        'Review updated and submitted for moderation.',
        {
          review: serializeReview(review, true),
        }
      );
    } catch (error) {
      logger.error?.('[Review] Update failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * PATCH /api/reviews/:id/moderation
   *
   * Administrative moderation operation.
   *
   * Route middleware must enforce administrator permissions.
   */
  async function moderate(req, res, next) {
    try {
      const moderatorId = normalizeIdentifier(
        req.user?.id ?? req.user?._id
      );

      if (!moderatorId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Administrator authentication is required.'
        );
      }

      const id = normalizeIdentifier(
        req.params?.id
      );

      if (!id) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REVIEW_ID',
          'Invalid review identifier.'
        );
      }

      const status = req.body?.status;

      if (
        typeof status !== 'string' ||
        !ALLOWED_REVIEW_STATUSES.includes(status)
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REVIEW_STATUS',
          'Invalid moderation status.'
        );
      }

      const moderationNote =
        req.body?.moderation_note === undefined
          ? null
          : normalizeText(
              req.body.moderation_note,
              1,
              1000
            );

      if (
        req.body?.moderation_note !== undefined &&
        moderationNote === null
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_MODERATION_NOTE',
          'Invalid moderation note.'
        );
      }

      const review = await reviewRepository.updateModeration(
        id,
        {
          status,
          moderation_note: moderationNote,
          moderated_by: moderatorId,
          moderated_at: new Date(),
        }
      );

      if (!review) {
        return sendResponse(
          res,
          HTTP_STATUS.NOT_FOUND,
          'REVIEW_NOT_FOUND',
          'Review was not found.'
        );
      }

      logger.info?.('[Review] Moderation completed.', {
        reviewId: id,
        moderatorId,
        status,
        requestId: req.id,
      });

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'REVIEW_MODERATED',
        'Review moderation completed.',
        {
          review: serializeReview(review, true),
        }
      );
    } catch (error) {
      logger.error?.('[Review] Moderation failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  return Object.freeze({
    list,
    getById,
    create,
    update,
    moderate,
  });
}

module.exports = {
  HTTP_STATUS,
  REVIEW_STATUS,
  PROTECTED_FIELDS,
  createReviewController,
  normalizeIdentifier,
  normalizeRating,
  normalizeText,
  parsePositiveInteger,
  redactSensitiveData,
  serializeReview,
  validateReviewPayload,
};
