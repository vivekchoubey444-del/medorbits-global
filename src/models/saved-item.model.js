'use strict';

/**
 * MedOrbits Global
 * File: src/models/saved-item.model.js
 * Version: 3.2.2
 *
 * Purpose:
 * - Define saved-item types and validation rules.
 * - Create and update saved-item records.
 * - Support user-specific bookmarks.
 * - Prevent duplicate saved items.
 * - Filter, sort, and summarize saved items.
 *
 * Architecture:
 * - Domain model only.
 * - Database persistence belongs in saved-item.repository.js.
 * - Authorization belongs in the service/controller layer.
 */

import { randomUUID } from 'node:crypto';

export const SAVED_ITEM_TYPES = Object.freeze([
  'college',
  'university',
  'course',
  'scholarship',
  'job',
  'internship',
  'hostel',
  'service',
  'article',
  'event',
]);

export const SAVED_ITEM_STATUS = Object.freeze({
  ACTIVE: 'active',
  ARCHIVED: 'archived',
  DELETED: 'deleted',
});

export const SAVED_ITEM_ERRORS = Object.freeze({
  INVALID_ITEM: 'INVALID_SAVED_ITEM',
  INVALID_USER: 'INVALID_SAVED_ITEM_USER',
  INVALID_TYPE: 'INVALID_SAVED_ITEM_TYPE',
  INVALID_TARGET: 'INVALID_SAVED_ITEM_TARGET',
  INVALID_STATUS: 'INVALID_SAVED_ITEM_STATUS',
  DUPLICATE_ITEM: 'SAVED_ITEM_ALREADY_EXISTS',
  ITEM_NOT_FOUND: 'SAVED_ITEM_NOT_FOUND',
  INVALID_UPDATE: 'INVALID_SAVED_ITEM_UPDATE',
});

const MAX_ID_LENGTH = 128;
const MAX_NOTE_LENGTH = 1000;

const ALLOWED_TRANSITIONS = Object.freeze({
  [SAVED_ITEM_STATUS.ACTIVE]: Object.freeze([
    SAVED_ITEM_STATUS.ARCHIVED,
    SAVED_ITEM_STATUS.DELETED,
  ]),
  [SAVED_ITEM_STATUS.ARCHIVED]: Object.freeze([
    SAVED_ITEM_STATUS.ACTIVE,
    SAVED_ITEM_STATUS.DELETED,
  ]),
  [SAVED_ITEM_STATUS.DELETED]: Object.freeze([]),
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

function normalizeIdentifier(value, errorCode) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > MAX_ID_LENGTH
  ) {
    throw new TypeError(errorCode);
  }

  return value.trim();
}

function normalizeType(type) {
  if (
    typeof type !== 'string' ||
    !SAVED_ITEM_TYPES.includes(type.trim().toLowerCase())
  ) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_TYPE);
  }

  return type.trim().toLowerCase();
}

function normalizeStatus(status) {
  const value = status ?? SAVED_ITEM_STATUS.ACTIVE;

  if (!Object.values(SAVED_ITEM_STATUS).includes(value)) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_STATUS);
  }

  return value;
}

function normalizeNote(note) {
  if (note === undefined || note === null) {
    return null;
  }

  if (typeof note !== 'string') {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_UPDATE);
  }

  const value = normalizeText(note);

  if (value.length > MAX_NOTE_LENGTH) {
    throw new RangeError(SAVED_ITEM_ERRORS.INVALID_UPDATE);
  }

  return value || null;
}

/**
 * Build a stable logical key for duplicate detection.
 */
export function getSavedItemKey(item) {
  if (!isPlainObject(item)) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_ITEM);
  }

  const userId = normalizeIdentifier(
    item.userId,
    SAVED_ITEM_ERRORS.INVALID_USER,
  );

  const type = normalizeType(item.itemType);

  const targetId = normalizeIdentifier(
    item.targetId,
    SAVED_ITEM_ERRORS.INVALID_TARGET,
  );

  return `${userId}:${type}:${targetId}`;
}

/**
 * Validate saved-item input.
 */
export function validateSavedItem(input) {
  if (!isPlainObject(input)) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_ITEM);
  }

  normalizeIdentifier(
    input.userId,
    SAVED_ITEM_ERRORS.INVALID_USER,
  );

  normalizeType(input.itemType);

  normalizeIdentifier(
    input.targetId,
    SAVED_ITEM_ERRORS.INVALID_TARGET,
  );

  normalizeStatus(input.status);

  normalizeNote(input.note);

  return true;
}

/**
 * Create a saved-item domain record.
 */
export function createSavedItem(input = {}) {
  validateSavedItem(input);

  const now = new Date().toISOString();

  return {
    id: input.id
      ? normalizeIdentifier(
          input.id,
          SAVED_ITEM_ERRORS.INVALID_ITEM,
        )
      : randomUUID(),

    userId: normalizeIdentifier(
      input.userId,
      SAVED_ITEM_ERRORS.INVALID_USER,
    ),

    itemType: normalizeType(input.itemType),

    targetId: normalizeIdentifier(
      input.targetId,
      SAVED_ITEM_ERRORS.INVALID_TARGET,
    ),

    note: normalizeNote(input.note),

    status: normalizeStatus(input.status),

    metadata: isPlainObject(input.metadata)
      ? { ...input.metadata }
      : {},

    createdAt: input.createdAt
      ? new Date(input.createdAt).toISOString()
      : now,

    updatedAt: now,

    archivedAt: null,
    deletedAt: null,
  };
}

/**
 * Update user-editable saved-item fields.
 */
export function updateSavedItem(item, updates = {}) {
  validateSavedItem(item);

  if (!isPlainObject(updates)) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_UPDATE);
  }

  const allowedFields = new Set([
    'note',
    'metadata',
  ]);

  const invalidFields = Object.keys(updates).filter(
    (field) => !allowedFields.has(field),
  );

  if (invalidFields.length > 0) {
    throw new TypeError(
      `${SAVED_ITEM_ERRORS.INVALID_UPDATE}: ${invalidFields.join(', ')}`,
    );
  }

  const updated = {
    ...item,
    metadata: isPlainObject(item.metadata)
      ? { ...item.metadata }
      : {},
  };

  if (Object.hasOwn(updates, 'note')) {
    updated.note = normalizeNote(updates.note);
  }

  if (Object.hasOwn(updates, 'metadata')) {
    if (!isPlainObject(updates.metadata)) {
      throw new TypeError(SAVED_ITEM_ERRORS.INVALID_UPDATE);
    }

    updated.metadata = { ...updates.metadata };
  }

  updated.updatedAt = new Date().toISOString();

  return updated;
}

/**
 * Change saved-item lifecycle status.
 */
export function transitionSavedItem(item, nextStatus) {
  validateSavedItem(item);

  const currentStatus = normalizeStatus(item.status);
  const targetStatus = normalizeStatus(nextStatus);

  if (
    !ALLOWED_TRANSITIONS[currentStatus].includes(targetStatus)
  ) {
    throw new Error(
      `Invalid saved-item transition: ${currentStatus} -> ${targetStatus}`,
    );
  }

  const now = new Date().toISOString();

  const updated = {
    ...item,
    status: targetStatus,
    updatedAt: now,
  };

  if (targetStatus === SAVED_ITEM_STATUS.ARCHIVED) {
    updated.archivedAt = now;
  }

  if (targetStatus === SAVED_ITEM_STATUS.ACTIVE) {
    updated.archivedAt = null;
  }

  if (targetStatus === SAVED_ITEM_STATUS.DELETED) {
    updated.deletedAt = now;
  }

  return updated;
}

/**
 * Check whether an equivalent active saved item exists.
 */
export function hasSavedItem(items, candidate) {
  if (!Array.isArray(items)) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_ITEM);
  }

  const candidateKey = getSavedItemKey(candidate);

  return items.some((item) => {
    if (
      !isPlainObject(item) ||
      item.status === SAVED_ITEM_STATUS.DELETED
    ) {
      return false;
    }

    return getSavedItemKey(item) === candidateKey;
  });
}

/**
 * Add an item while preventing duplicates.
 *
 * This is an in-memory helper. Database-level uniqueness
 * constraints are still required for concurrent requests.
 */
export function addSavedItem(items, input) {
  if (!Array.isArray(items)) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_ITEM);
  }

  const item = createSavedItem(input);

  if (hasSavedItem(items, item)) {
    throw new Error(SAVED_ITEM_ERRORS.DUPLICATE_ITEM);
  }

  return Object.freeze([...items, item]);
}

/**
 * Filter saved items.
 */
export function filterSavedItems(items, filters = {}) {
  if (!Array.isArray(items) || !isPlainObject(filters)) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_ITEM);
  }

  return items.filter((item) => {
    if (!isPlainObject(item)) return false;

    if (
      filters.userId &&
      item.userId !== filters.userId
    ) {
      return false;
    }

    if (
      filters.itemType &&
      item.itemType !== filters.itemType
    ) {
      return false;
    }

    if (
      filters.targetId &&
      item.targetId !== filters.targetId
    ) {
      return false;
    }

    if (
      filters.status &&
      item.status !== filters.status
    ) {
      return false;
    }

    if (
      filters.includeDeleted !== true &&
      item.status === SAVED_ITEM_STATUS.DELETED
    ) {
      return false;
    }

    return true;
  });
}

/**
 * Sort saved items by creation or update date.
 */
export function sortSavedItems(
  items,
  field = 'createdAt',
  order = 'desc',
) {
  if (!Array.isArray(items)) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_ITEM);
  }

  if (
    !['createdAt', 'updatedAt'].includes(field) ||
    !['asc', 'desc'].includes(order)
  ) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_UPDATE);
  }

  const direction = order === 'asc' ? 1 : -1;

  return [...items].sort((a, b) => {
    const first = Date.parse(a[field]);
    const second = Date.parse(b[field]);

    return (
      (Number.isFinite(first) ? first : 0) -
      (Number.isFinite(second) ? second : 0)
    ) * direction;
  });
}

/**
 * Calculate saved-item counts.
 */
export function getSavedItemSummary(items, userId) {
  if (!Array.isArray(items)) {
    throw new TypeError(SAVED_ITEM_ERRORS.INVALID_ITEM);
  }

  const normalizedUserId = normalizeIdentifier(
    userId,
    SAVED_ITEM_ERRORS.INVALID_USER,
  );

  const userItems = items.filter(
    (item) =>
      isPlainObject(item) &&
      item.userId === normalizedUserId &&
      item.status !== SAVED_ITEM_STATUS.DELETED,
  );

  const byType = {};

  for (const type of SAVED_ITEM_TYPES) {
    byType[type] = 0;
  }

  for (const item of userItems) {
    if (Object.hasOwn(byType, item.itemType)) {
      byType[item.itemType] += 1;
    }
  }

  return Object.freeze({
    total: userItems.length,
    active: userItems.filter(
      (item) => item.status === SAVED_ITEM_STATUS.ACTIVE,
    ).length,
    archived: userItems.filter(
      (item) => item.status === SAVED_ITEM_STATUS.ARCHIVED,
    ).length,
    byType: Object.freeze(byType),
  });
}

export default Object.freeze({
  SAVED_ITEM_TYPES,
  SAVED_ITEM_STATUS,
  SAVED_ITEM_ERRORS,
  getSavedItemKey,
  validateSavedItem,
  createSavedItem,
  updateSavedItem,
  transitionSavedItem,
  hasSavedItem,
  addSavedItem,
  filterSavedItems,
  sortSavedItems,
  getSavedItemSummary,
});
