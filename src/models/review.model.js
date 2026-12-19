'use strict';

/**
 * MedOrbits Global
 * File: src/models/review.model.js
 * Version: 3.2.2
 *
 * Purpose:
 * - Define review statuses and supported review targets.
 * - Validate review submissions.
 * - Normalize ratings and review content.
 * - Support moderation and publication workflows.
 * - Provide review statistics and filtering utilities.
 *
 * Note:
 * This is an ORM-independent domain model.
 * Database persistence belongs in review.repository.js.
 */

import { randomUUID } from 'node:crypto';

export const REVIEW_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  FLAGGED: 'flagged',
  HIDDEN: 'hidden',
  DELETED: 'deleted',
});

export const REVIEW_TARGET_TYPES = Object.freeze([
  'college',
  'university',
  'course',
  'internship',
  'service',
  'counsellor',
]);

export const REVIEW_ERRORS = Object.freeze({
  INVALID_REVIEW: 'INVALID_REVIEW',
  INVALID_AUTHOR: 'INVALID_REVIEW_AUTHOR',
  INVALID_TARGET: 'INVALID_REVIEW_TARGET',
  INVALID_RATING: 'INVALID_REVIEW_RATING',
  INVALID_CONTENT: 'INVALID_REVIEW_CONTENT',
  INVALID_STATUS: 'INVALID_REVIEW_STATUS',
  INVALID_TRANSITION: 'INVALID_REVIEW_TRANSITION',
  REVIEW_NOT_FOUND: 'REVIEW_NOT_FOUND',
});

export const REVIEW_CONFIG = Object.freeze({
  MIN_RATING: 1,
  MAX_RATING: 5,
  MIN_COMMENT_LENGTH: 10,
  MAX_COMMENT_LENGTH: 3000,
  MAX_TITLE_LENGTH: 150,
  MAX_RESPONSE_LENGTH: 2000,
  DEFAULT_STATUS: REVIEW_STATUS.PENDING,
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [REVIEW_STATUS.PENDING]: Object.freeze([
    REVIEW_STATUS.APPROVED,
    REVIEW_STATUS.REJECTED,
    REVIEW_STATUS.FLAGGED,
    REVIEW_STATUS.HIDDEN,
  ]),

  [REVIEW_STATUS.FLAGGED]: Object.freeze([
    REVIEW_STATUS.PENDING,
    REVIEW_STATUS.APPROVED,
    REVIEW_STATUS.REJECTED,
    REVIEW_STATUS.HIDDEN,
  ]),

  [REVIEW_STATUS.APPROVED]: Object.freeze([
    REVIEW_STATUS.HIDDEN,
    REVIEW_STATUS.FLAGGED,
  ]),

  [REVIEW_STATUS.REJECTED]: Object.freeze([
    REVIEW_STATUS.PENDING,
    REVIEW_STATUS.DELETED,
  ]),

  [REVIEW_STATUS.HIDDEN]: Object.freeze([
    REVIEW_STATUS.PENDING,
    REVIEW_STATUS.DELETED,
  ]),

  [REVIEW_STATUS.DELETED]: Object.freeze([]),
});

function isPlainObject(value) {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ');
}

function requireIdentifier(value, fieldName) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > 128
  ) {
    throw new TypeError(`${fieldName} is required.`);
  }

  return value.trim();
}

function normalizeRating(value) {
  const rating = Number(value);

  if (
    !Number.isFinite(rating) ||
    rating < REVIEW_CONFIG.MIN_RATING ||
    rating > REVIEW_CONFIG.MAX_RATING
  ) {
    throw new RangeError(REVIEW_ERRORS.INVALID_RATING);
  }

  return Math.round(rating * 10) / 10;
}

function normalizeStatus(status) {
  const value = status ?? REVIEW_CONFIG.DEFAULT_STATUS;

  if (!Object.values(REVIEW_STATUS).includes(value)) {
    throw new TypeError(REVIEW_ERRORS.INVALID_STATUS);
  }

  return value;
}

function normalizeTargetType(type) {
  if (
    typeof type !== 'string' ||
    !REVIEW_TARGET_TYPES.includes(type.trim().toLowerCase())
  ) {
    throw new TypeError(REVIEW_ERRORS.INVALID_TARGET);
  }

  return type.trim().toLowerCase();
}

function normalizeComment(comment) {
  const value = normalizeText(comment);

  if (
    value.length < REVIEW_CONFIG.MIN_COMMENT_LENGTH ||
    value.length > REVIEW_CONFIG.MAX_COMMENT_LENGTH
  ) {
    throw new RangeError(REVIEW_ERRORS.INVALID_CONTENT);
  }

  return value;
}

/**
 * Validate review title.
 */
export function validateReviewTitle(title) {
  if (title === undefined || title === null || title === '') {
    return '';
  }

  if (typeof title !== 'string') {
    throw new TypeError(REVIEW_ERRORS.INVALID_CONTENT);
  }

  const normalized = normalizeText(title);

  if (normalized.length > REVIEW_CONFIG.MAX_TITLE_LENGTH) {
    throw new RangeError(REVIEW_ERRORS.INVALID_CONTENT);
  }

  return normalized;
}

/**
 * Validate review rating.
 */
export function validateReviewRating(rating) {
  return normalizeRating(rating);
}

/**
 * Validate review content.
 */
export function validateReviewContent(content) {
  return normalizeComment(content);
}

/**
 * Validate review target.
 */
export function validateReviewTarget(target) {
  if (!isPlainObject(target)) {
    throw new TypeError(REVIEW_ERRORS.INVALID_TARGET);
  }

  return Object.freeze({
    type: normalizeTargetType(target.type),
    id: requireIdentifier(target.id, 'Target ID'),
  });
}

/**
 * Create a review domain object.
 */
export function createReview(input = {}) {
  if (!isPlainObject(input)) {
    throw new TypeError(REVIEW_ERRORS.INVALID_REVIEW);
  }

  const authorId = requireIdentifier(
    input.authorId,
    'Author ID',
  );

  const target = validateReviewTarget({
    type: input.targetType,
    id: input.targetId,
  });

  const rating = validateReviewRating(input.rating);
  const content = validateReviewContent(input.content);
  const title = validateReviewTitle(input.title);

  const now = new Date().toISOString();

  const createdAt = input.createdAt
    ? new Date(input.createdAt).toISOString()
    : now;

  return {
    id: input.id
      ? requireIdentifier(input.id, 'Review ID')
      : randomUUID(),

    authorId,
    targetType: target.type,
    targetId: target.id,
    rating,
    title,
    content,

    status: normalizeStatus(input.status),

    helpfulCount: 0,
    reportCount: 0,

    verifiedPurchase: input.verifiedPurchase === true,

    moderation: {
      moderatedBy: null,
      moderatedAt: null,
      reason: null,
    },

    response: null,

    createdAt,
    updatedAt: now,
    publishedAt: null,
    deletedAt: null,
  };
}

/**
 * Validate an existing review object.
 */
export function validateReview(review) {
  if (!isPlainObject(review)) {
    throw new TypeError(REVIEW_ERRORS.INVALID_REVIEW);
  }

  requireIdentifier(review.id, 'Review ID');
  requireIdentifier(review.authorId, 'Author ID');

  validateReviewTarget({
    type: review.targetType,
    id: review.targetId,
  });

  validateReviewRating(review.rating);
  validateReviewContent(review.content);
  normalizeStatus(review.status);

  return true;
}

/**
 * Update editable review fields.
 *
 * Status, moderation, publication, and ownership fields
 * cannot be changed through this function.
 */
export function updateReview(review, updates = {}) {
  validateReview(review);

  if (!isPlainObject(updates)) {
    throw new TypeError(REVIEW_ERRORS.INVALID_REVIEW);
  }

  const allowedFields = new Set([
    'rating',
    'title',
    'content',
  ]);

  const invalidFields = Object.keys(updates).filter(
    (field) => !allowedFields.has(field),
  );

  if (invalidFields.length > 0) {
    throw new TypeError(
      `Unsupported review fields: ${invalidFields.join(', ')}`,
    );
  }

  const updated = {
    ...review,
    moderation: { ...review.moderation },
    response: review.response
      ? { ...review.response }
      : null,
  };

  if (Object.hasOwn(updates, 'rating')) {
    updated.rating = validateReviewRating(updates.rating);
  }

  if (Object.hasOwn(updates, 'title')) {
    updated.title = validateReviewTitle(updates.title);
  }

  if (Object.hasOwn(updates, 'content')) {
    updated.content = validateReviewContent(updates.content);
  }

  updated.updatedAt = new Date().toISOString();

  return updated;
}

/**
 * Transition a review to another moderation status.
 */
export function transitionReviewStatus(
  review,
  nextStatus,
  moderatorId,
  reason = null,
) {
  validateReview(review);

  const currentStatus = normalizeStatus(review.status);
  const targetStatus = normalizeStatus(nextStatus);

  if (
    !ALLOWED_TRANSITIONS[currentStatus].includes(targetStatus)
  ) {
    throw new Error(REVIEW_ERRORS.INVALID_TRANSITION);
  }

  const moderator = requireIdentifier(
    moderatorId,
    'Moderator ID',
  );

  const now = new Date().toISOString();

  const updated = {
    ...review,
    status: targetStatus,
    moderation: {
      moderatedBy: moderator,
      moderatedAt: now,
      reason: reason === null
        ? null
        : normalizeText(reason).slice(0, 1000),
    },
    updatedAt: now,
  };

  if (targetStatus === REVIEW_STATUS.APPROVED) {
    updated.publishedAt = review.publishedAt ?? now;
  }

  if (targetStatus === REVIEW_STATUS.DELETED) {
    updated.deletedAt = now;
  }

  return updated;
}

/**
 * Add an official response to an approved review.
 */
export function addReviewResponse(
  review,
  response,
  responderId,
) {
  validateReview(review);

  if (review.status !== REVIEW_STATUS.APPROVED) {
    throw new Error(
      'Only approved reviews can receive official responses.',
    );
  }

  const content = normalizeText(response);

  if (
    !content ||
    content.length > REVIEW_CONFIG.MAX_RESPONSE_LENGTH
  ) {
    throw new RangeError(REVIEW_ERRORS.INVALID_CONTENT);
  }

  const now = new Date().toISOString();

  return {
    ...review,
    response: {
      content,
      responderId: requireIdentifier(
        responderId,
        'Responder ID',
      ),
      createdAt: now,
    },
    updatedAt: now,
  };
}

/**
 * Filter reviews using explicit criteria.
 */
export function filterReviews(reviews, filters = {}) {
  if (!Array.isArray(reviews) || !isPlainObject(filters)) {
    throw new TypeError(REVIEW_ERRORS.INVALID_REVIEW);
  }

  return reviews.filter((review) => {
    if (!isPlainObject(review)) return false;

    if (
      filters.targetType &&
      review.targetType !== filters.targetType
    ) {
      return false;
    }

    if (
      filters.targetId &&
      review.targetId !== filters.targetId
    ) {
      return false;
    }

    if (
      filters.authorId &&
      review.authorId !== filters.authorId
    ) {
      return false;
    }

    if (
      filters.status &&
      review.status !== filters.status
    ) {
      return false;
    }

    if (
      filters.minRating !== undefined &&
      review.rating < filters.minRating
    ) {
      return false;
    }

    if (
      filters.maxRating !== undefined &&
      review.rating > filters.maxRating
    ) {
      return false;
    }

    if (
      filters.verifiedPurchase === true &&
      review.verifiedPurchase !== true
    ) {
      return false;
    }

    return true;
  });
}

/**
 * Calculate rating statistics.
 *
 * Only approved reviews are included by default.
 */
export function getReviewStatistics(
  reviews,
  options = {},
) {
  if (!Array.isArray(reviews)) {
    throw new TypeError(REVIEW_ERRORS.INVALID_REVIEW);
  }

  const approvedOnly = options.approvedOnly !== false;

  const eligible = reviews.filter((review) => {
    if (!isPlainObject(review)) return false;

    return (
      !approvedOnly ||
      review.status === REVIEW_STATUS.APPROVED
    );
  });

  const ratings = eligible
    .map((review) => Number(review.rating))
    .filter(
      (rating) =>
        Number.isFinite(rating) &&
        rating >= REVIEW_CONFIG.MIN_RATING &&
        rating <= REVIEW_CONFIG.MAX_RATING,
    );

  const total = ratings.length;

  const distribution = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  for (const rating of ratings) {
    distribution[Math.round(rating)] += 1;
  }

  const average = total
    ? ratings.reduce((sum, rating) => sum + rating, 0) / total
    : 0;

  return Object.freeze({
    total,
    average: Math.round(average * 100) / 100,
    distribution: Object.freeze(distribution),
  });
}

/**
 * Sort reviews by rating, date, or helpful count.
 */
export function sortReviews(
  reviews,
  field = 'createdAt',
  order = 'desc',
) {
  if (!Array.isArray(reviews)) {
    throw new TypeError(REVIEW_ERRORS.INVALID_REVIEW);
  }

  const allowedFields = new Set([
    'rating',
    'createdAt',
    'helpfulCount',
  ]);

  if (
    !allowedFields.has(field) ||
    !['asc', 'desc'].includes(order)
  ) {
    throw new TypeError(REVIEW_ERRORS.INVALID_REVIEW);
  }

  const direction = order === 'asc' ? 1 : -1;

  return [...reviews].sort((a, b) => {
    const first = field === 'createdAt'
      ? Date.parse(a[field])
      : Number(a[field] ?? 0);

    const second = field === 'createdAt'
      ? Date.parse(b[field])
      : Number(b[field] ?? 0);

    return (first - second) * direction;
  });
}

export default Object.freeze({
  REVIEW_STATUS,
  REVIEW_TARGET_TYPES,
  REVIEW_ERRORS,
  REVIEW_CONFIG,
  normalizePermission: undefined,
  validateReviewTitle,
  validateReviewRating,
  validateReviewContent,
  validateReviewTarget,
  createReview,
  validateReview,
  updateReview,
  transitionReviewStatus,
  addReviewResponse,
  filterReviews,
  getReviewStatistics,
  sortReviews,
});
