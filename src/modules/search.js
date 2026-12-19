'use strict';

/**
 * MedOrbits Search Module
 *
 * Provides reusable search, filtering, sorting, pagination,
 * normalization, and query utilities.
 *
 * Environment: Node.js / ESM
 * Version: 3.2.2
 */

export const SEARCH_DEFAULTS = Object.freeze({
  page: 1,
  limit: 20,
  maxLimit: 100,
  sortOrder: 'asc',
  minQueryLength: 1,
  maxQueryLength: 200,
});

export const SEARCH_ERRORS = Object.freeze({
  INVALID_QUERY: 'INVALID_SEARCH_QUERY',
  INVALID_DATA: 'INVALID_SEARCH_DATA',
  INVALID_OPTIONS: 'INVALID_SEARCH_OPTIONS',
  INVALID_FIELD: 'INVALID_SEARCH_FIELD',
  INVALID_PAGE: 'INVALID_SEARCH_PAGE',
  INVALID_LIMIT: 'INVALID_SEARCH_LIMIT',
});

const SENSITIVE_FIELDS = new Set([
  'password',
  'token',
  'accesstoken',
  'refreshtoken',
  'secret',
  'authorization',
  'cookie',
  'cvv',
  'cardnumber',
  'medicalrecord',
  'documentcontent',
]);

function isPlainObject(value) {
  if (!value || typeof value !== 'object') return false;

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('en');
}

function normalizeFieldName(field) {
  if (typeof field !== 'string' || !field.trim()) {
    throw new TypeError(SEARCH_ERRORS.INVALID_FIELD);
  }

  const normalized = field.trim();

  if (
    normalized.startsWith('$') ||
    normalized.includes('\0') ||
    normalized.split('.').some((part) =>
      ['__proto__', 'prototype', 'constructor'].includes(part)
    )
  ) {
    throw new TypeError(SEARCH_ERRORS.INVALID_FIELD);
  }

  return normalized;
}

/**
 * Read a safe nested property.
 */
export function getFieldValue(object, field) {
  if (!object || typeof object !== 'object') {
    return undefined;
  }

  const path = normalizeFieldName(field).split('.');
  let current = object;

  for (const key of path) {
    if (
      current === null ||
      current === undefined ||
      !Object.prototype.hasOwnProperty.call(current, key)
    ) {
      return undefined;
    }

    current = current[key];
  }

  return current;
}

/**
 * Check whether a field is eligible for text search.
 */
function isSearchableField(field) {
  const normalized = field
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();

  return !SENSITIVE_FIELDS.has(normalized);
}

/**
 * Validate and normalize a search query.
 */
export function normalizeSearchQuery(query, options = {}) {
  const minLength = options.minQueryLength ??
    SEARCH_DEFAULTS.minQueryLength;

  const maxLength = options.maxQueryLength ??
    SEARCH_DEFAULTS.maxQueryLength;

  if (typeof query !== 'string') {
    throw new TypeError(SEARCH_ERRORS.INVALID_QUERY);
  }

  const normalized = normalizeText(query);

  if (
    normalized.length < minLength ||
    normalized.length > maxLength
  ) {
    throw new RangeError(SEARCH_ERRORS.INVALID_QUERY);
  }

  return normalized;
}

/**
 * Search records across explicitly selected fields.
 *
 * Sensitive fields are excluded.
 */
export function searchRecords(records, query, options = {}) {
  if (!Array.isArray(records)) {
    throw new TypeError(SEARCH_ERRORS.INVALID_DATA);
  }

  const normalizedQuery = normalizeSearchQuery(query, options);

  const fields = options.fields ?? [];

  if (!Array.isArray(fields) || fields.length === 0) {
    throw new TypeError(
      'Explicit searchable fields are required.',
    );
  }

  const searchableFields = fields
    .map(normalizeFieldName)
    .filter(isSearchableField);

  if (searchableFields.length === 0) {
    return [];
  }

  return records.filter((record) => {
    if (!isPlainObject(record)) return false;

    return searchableFields.some((field) => {
      const value = getFieldValue(record, field);

      if (
        typeof value !== 'string' &&
        typeof value !== 'number'
      ) {
        return false;
      }

      return normalizeText(value).includes(normalizedQuery);
    });
  });
}

/**
 * Search records using multiple query terms.
 */
export function searchByTerms(records, query, options = {}) {
  const normalizedQuery = normalizeSearchQuery(query, options);

  const terms = normalizedQuery
    .split(/\s+/)
    .filter(Boolean);

  const fields = options.fields ?? [];
  const mode = options.mode ?? 'all';

  if (!['all', 'any'].includes(mode)) {
    throw new TypeError(SEARCH_ERRORS.INVALID_OPTIONS);
  }

  const results = terms.map((term) =>
    searchRecords(records, term, {
      ...options,
      fields,
    })
  );

  if (mode === 'any') {
    const unique = new Set(results.flat());
    return [...unique];
  }

  if (results.length === 0) return [];

  return results[0].filter((record) =>
    results.every((result) => result.includes(record))
  );
}

/**
 * Filter records by exact field values.
 */
export function filterRecords(records, filters = {}) {
  if (!Array.isArray(records) || !isPlainObject(filters)) {
    throw new TypeError(SEARCH_ERRORS.INVALID_DATA);
  }

  const entries = Object.entries(filters);

  for (const [field] of entries) {
    normalizeFieldName(field);
  }

  return records.filter((record) => {
    if (!isPlainObject(record)) return false;

    return entries.every(([field, expected]) => {
      const actual = getFieldValue(record, field);

      if (Array.isArray(expected)) {
        return expected.includes(actual);
      }

      return actual === expected;
    });
  });
}

/**
 * Sort records by an explicitly selected field.
 */
export function sortRecords(records, options = {}) {
  if (!Array.isArray(records)) {
    throw new TypeError(SEARCH_ERRORS.INVALID_DATA);
  }

  const field = normalizeFieldName(options.field);
  const order = options.order ?? SEARCH_DEFAULTS.sortOrder;

  if (!['asc', 'desc'].includes(order)) {
    throw new TypeError(SEARCH_ERRORS.INVALID_OPTIONS);
  }

  const direction = order === 'asc' ? 1 : -1;

  return [...records].sort((a, b) => {
    const first = getFieldValue(a, field);
    const second = getFieldValue(b, field);

    if (first === second) return 0;

    if (first === null || first === undefined) return 1;
    if (second === null || second === undefined) return -1;

    if (
      typeof first === 'number' &&
      typeof second === 'number'
    ) {
      return (first - second) * direction;
    }

    if (first instanceof Date && second instanceof Date) {
      return (first.getTime() - second.getTime()) * direction;
    }

    return String(first).localeCompare(
      String(second),
      undefined,
      {
        numeric: true,
        sensitivity: 'base',
      },
    ) * direction;
  });
}

/**
 * Paginate an array of records.
 */
export function paginateRecords(records, options = {}) {
  if (!Array.isArray(records)) {
    throw new TypeError(SEARCH_ERRORS.INVALID_DATA);
  }

  const page = options.page ?? SEARCH_DEFAULTS.page;
  const limit = options.limit ?? SEARCH_DEFAULTS.limit;
  const maxLimit = options.maxLimit ?? SEARCH_DEFAULTS.maxLimit;

  if (!Number.isInteger(page) || page < 1) {
    throw new RangeError(SEARCH_ERRORS.INVALID_PAGE);
  }

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    !Number.isInteger(maxLimit) ||
    maxLimit < 1 ||
    limit > maxLimit
  ) {
    throw new RangeError(SEARCH_ERRORS.INVALID_LIMIT);
  }

  const total = records.length;
  const totalPages = Math.ceil(total / limit);
  const offset = (page - 1) * limit;

  return Object.freeze({
    data: records.slice(offset, offset + limit),
    pagination: Object.freeze({
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1 && totalPages > 0,
    }),
  });
}

/**
 * Execute search, filtering, sorting, and pagination.
 */
export function executeSearch(records, options = {}) {
  if (!Array.isArray(records)) {
    throw new TypeError(SEARCH_ERRORS.INVALID_DATA);
  }

  let results = [...records];

  if (options.query !== undefined && options.query !== '') {
    results = searchRecords(
      results,
      options.query,
      {
        fields: options.fields,
        minQueryLength: options.minQueryLength,
        maxQueryLength: options.maxQueryLength,
      },
    );
  }

  if (options.filters !== undefined) {
    results = filterRecords(results, options.filters);
  }

  if (options.sort) {
    results = sortRecords(results, options.sort);
  }

  return paginateRecords(results, {
    page: options.page,
    limit: options.limit,
    maxLimit: options.maxLimit,
  });
}

/**
 * Calculate a simple text relevance score.
 *
 * This is a lightweight local ranking utility, not a full-text
 * search engine.
 */
export function calculateRelevance(record, query, fields = []) {
  if (!isPlainObject(record) || !Array.isArray(fields)) {
    return 0;
  }

  const normalizedQuery = normalizeSearchQuery(query);

  let score = 0;

  for (const field of fields) {
    const safeField = normalizeFieldName(field);

    if (!isSearchableField(safeField)) continue;

    const value = getFieldValue(record, safeField);

    if (typeof value !== 'string') continue;

    const normalizedValue = normalizeText(value);

    if (normalizedValue === normalizedQuery) {
      score += 10;
    } else if (normalizedValue.startsWith(normalizedQuery)) {
      score += 5;
    } else if (normalizedValue.includes(normalizedQuery)) {
      score += 2;
    }
  }

  return score;
}

export default Object.freeze({
  SEARCH_DEFAULTS,
  SEARCH_ERRORS,
  getFieldValue,
  normalizeSearchQuery,
  searchRecords,
  searchByTerms,
  filterRecords,
  sortRecords,
  paginateRecords,
  executeSearch,
  calculateRelevance,
});
