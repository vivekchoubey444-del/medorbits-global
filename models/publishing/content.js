'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /models/publishing/content.js
 * Module: Publishing Content Model
 * Version: 1.0.0
 * Runtime: Node.js >= 22
 * Database: PostgreSQL 16+
 *
 * PURPOSE
 *   - Create and manage publishing content.
 *   - Support articles, pages, news and educational resources.
 *   - Manage content status and publication lifecycle.
 *   - Support multilingual content.
 *   - Provide filtered and paginated content retrieval.
 *   - Support transactional publishing workflows.
 *   - Maintain soft-delete behaviour.
 *
 * DATABASE CONTRACT
 *   Table: publishing_contents
 *
 * ARCHITECTURE
 *   Controller -> Service -> Model -> PostgreSQL
 *
 * IMPORTANT
 *   - This model does not create database tables.
 *   - Apply the corresponding database migration before use.
 *   - Database transactions can be supplied by the calling service.
 *   - Publishing audit events should be recorded in the same transaction.
 * =============================================================================
 */

import database from '../../config/database.js';

import { randomUUID } from 'node:crypto';

// =============================================================================
// CONSTANTS
// =============================================================================

const TABLE = 'publishing_contents';

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const DEFAULT_OFFSET = 0;

const MAX_TITLE_LENGTH = 300;
const MAX_SLUG_LENGTH = 320;
const MAX_EXCERPT_LENGTH = 2000;
const MAX_CONTENT_TYPE_LENGTH = 80;
const MAX_LOCALE_LENGTH = 12;
const MAX_SEO_TITLE_LENGTH = 300;
const MAX_SEO_DESCRIPTION_LENGTH = 500;

const CONTENT_STATUSES = Object.freeze([
  'draft',
  'review',
  'scheduled',
  'published',
  'archived',
  'rejected'
]);

const SORT_COLUMNS = Object.freeze({
  title: 'title',
  slug: 'slug',
  status: 'status',
  contentType: 'content_type',
  locale: 'locale',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  publishedAt: 'published_at'
});

const SORT_DIRECTIONS = Object.freeze([
  'ASC',
  'DESC'
]);

const WRITABLE_FIELDS = Object.freeze({
  title: 'title',
  slug: 'slug',
  excerpt: 'excerpt',
  body: 'body',
  contentType: 'content_type',
  status: 'status',
  locale: 'locale',
  featuredImageUrl: 'featured_image_url',
  seoTitle: 'seo_title',
  seoDescription: 'seo_description',
  metadata: 'metadata',
  scheduledAt: 'scheduled_at'
});

// =============================================================================
// ERRORS
// =============================================================================

export class PublishingContentError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'PublishingContentError';
    this.code = options.code || 'PUBLISHING_CONTENT_ERROR';
    this.statusCode = options.statusCode || 500;
  }
}

function validationError(message) {
  return new PublishingContentError(message, {
    code: 'PUBLISHING_CONTENT_VALIDATION_ERROR',
    statusCode: 400
  });
}

function notFoundError() {
  return new PublishingContentError(
    'Publishing content was not found.',
    {
      code: 'PUBLISHING_CONTENT_NOT_FOUND',
      statusCode: 404
    }
  );
}

function conflictError(message) {
  return new PublishingContentError(message, {
    code: 'PUBLISHING_CONTENT_CONFLICT',
    statusCode: 409
  });
}

// =============================================================================
// VALIDATION HELPERS
// =============================================================================

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function validateObject(value, fieldName) {
  if (!isPlainObject(value)) {
    throw validationError(`${fieldName} must be a plain object.`);
  }

  return value;
}

function validateUUID(value, fieldName, required = false) {
  if (value === undefined || value === null || value === '') {
    if (required) {
      throw validationError(`${fieldName} is required.`);
    }

    return null;
  }

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (typeof value !== 'string' || !uuidPattern.test(value)) {
    throw validationError(`${fieldName} must be a valid UUID.`);
  }

  return value;
}

function validateAuthorId(value, required = false) {
  if (value === undefined || value === null || value === '') {
    if (required) {
      throw validationError('authorId is required.');
    }

    return null;
  }

  const normalized = String(value);

  if (!/^[1-9]\d*$/.test(normalized)) {
    throw validationError('authorId must be a positive integer.');
  }

  return normalized;
}

function validateText(
  value,
  fieldName,
  maxLength,
  options = {}
) {
  const {
    required = false,
    allowEmpty = false,
    pattern = null
  } = options;

  if (value === undefined || value === null) {
    if (required) {
      throw validationError(`${fieldName} is required.`);
    }

    return null;
  }

  if (typeof value !== 'string') {
    throw validationError(`${fieldName} must be a string.`);
  }

  const normalized = value.trim();

  if (!normalized && required) {
    throw validationError(`${fieldName} cannot be empty.`);
  }

  if (!normalized && !allowEmpty) {
    return null;
  }

  if (normalized.length > maxLength) {
    throw validationError(
      `${fieldName} cannot exceed ${maxLength} characters.`
    );
  }

  if (pattern && normalized && !pattern.test(normalized)) {
    throw validationError(`${fieldName} has an invalid format.`);
  }

  return normalized;
}

function validateSlug(value, required = false) {
  return validateText(
    value,
    'slug',
    MAX_SLUG_LENGTH,
    {
      required,
      pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/
    }
  );
}

function validateStatus(value, required = false) {
  if (value === undefined || value === null) {
    if (required) {
      throw validationError('status is required.');
    }

    return null;
  }

  if (
    typeof value !== 'string' ||
    !CONTENT_STATUSES.includes(value)
  ) {
    throw validationError(
      `status must be one of: ${CONTENT_STATUSES.join(', ')}.`
    );
  }

  return value;
}

function validateJSON(value, fieldName, defaultValue = {}) {
  if (value === undefined || value === null) {
    return defaultValue;
  }

  validateObject(value, fieldName);

  try {
    const serialized = JSON.stringify(value);

    if (serialized === undefined) {
      throw new Error('Serialization returned undefined.');
    }

    return JSON.parse(serialized);
  } catch {
    throw validationError(`${fieldName} contains invalid JSON data.`);
  }
}

function validateDate(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw validationError(`${fieldName} must be a valid date.`);
  }

  return date.toISOString();
}

function normalizeLimit(value = DEFAULT_LIMIT) {
  const limit = Number(value);

  if (!Number.isInteger(limit) || limit < 1) {
    throw validationError('limit must be a positive integer.');
  }

  return Math.min(limit, MAX_LIMIT);
}

function normalizeOffset(value = DEFAULT_OFFSET) {
  const offset = Number(value);

  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw validationError('offset must be a non-negative integer.');
  }

  return offset;
}

function normalizeBoolean(value, fieldName) {
  if (typeof value !== 'boolean') {
    throw validationError(`${fieldName} must be a boolean.`);
  }

  return value;
}

// =============================================================================
// DATABASE HELPERS
// =============================================================================

function getQueryable(client = null) {
  if (client && typeof client.query === 'function') {
    return client;
  }

  if (!database || typeof database.query !== 'function') {
    throw new PublishingContentError(
      'Database query interface is unavailable.',
      {
        code: 'DATABASE_INTERFACE_UNAVAILABLE'
      }
    );
  }

  return database;
}

// =============================================================================
// CONTENT MAPPING
// =============================================================================

function mapContent(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    authorId: row.author_id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    body: row.body,
    contentType: row.content_type,
    status: row.status,
    locale: row.locale,
    featuredImageUrl: row.featured_image_url,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    metadata: row.metadata,
    scheduledAt: row.scheduled_at,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at
  };
}

// =============================================================================
// CREATE NORMALIZATION
// =============================================================================

function normalizeCreateInput(input) {
  validateObject(input, 'content');

  const title = validateText(
    input.title,
    'title',
    MAX_TITLE_LENGTH,
    { required: true }
  );

  const slug = validateSlug(input.slug, true);

  const body = validateText(
    input.body,
    'body',
    1000000,
    { required: true, allowEmpty: false }
  );

  const status = validateStatus(
    input.status
  ) || 'draft';

  if (status === 'published' && !input.publishedAt) {
    throw validationError(
      'publishedAt is required when creating published content.'
    );
  }

  const scheduledAt = validateDate(
    input.scheduledAt,
    'scheduledAt'
  );

  if (status === 'scheduled' && !scheduledAt) {
    throw validationError(
      'scheduledAt is required for scheduled content.'
    );
  }

  return {
    id: validateUUID(input.id, 'id') || randomUUID(),

    authorId: validateAuthorId(input.authorId),

    title,
    slug,

    excerpt: validateText(
      input.excerpt,
      'excerpt',
      MAX_EXCERPT_LENGTH,
      { allowEmpty: true }
    ),

    body,

    contentType: validateText(
      input.contentType,
      'contentType',
      MAX_CONTENT_TYPE_LENGTH
    ) || 'article',

    status,

    locale: validateText(
      input.locale,
      'locale',
      MAX_LOCALE_LENGTH
    ) || 'en',

    featuredImageUrl: validateText(
      input.featuredImageUrl,
      'featuredImageUrl',
      2048
    ),

    seoTitle: validateText(
      input.seoTitle,
      'seoTitle',
      MAX_SEO_TITLE_LENGTH
    ),

    seoDescription: validateText(
      input.seoDescription,
      'seoDescription',
      MAX_SEO_DESCRIPTION_LENGTH
    ),

    metadata: validateJSON(
      input.metadata,
      'metadata'
    ),

    scheduledAt,

    publishedAt: validateDate(
      input.publishedAt,
      'publishedAt'
    )
  };
}

// =============================================================================
// CREATE CONTENT
// =============================================================================

/**
 * Create publishing content.
 *
 * @param {object} input Content data.
 * @param {object|null} client Optional PostgreSQL transaction client.
 * @returns {Promise<object>}
 */
export async function create(input, client = null) {
  const content = normalizeCreateInput(input);
  const queryable = getQueryable(client);

  const sql = `
    INSERT INTO ${TABLE} (
      id,
      author_id,
      title,
      slug,
      excerpt,
      body,
      content_type,
      status,
      locale,
      featured_image_url,
      seo_title,
      seo_description,
      metadata,
      scheduled_at,
      published_at
    )
    VALUES (
      $1,
      $2,
      $3,
      $4,
      $5,
      $6,
      $7,
      $8,
      $9,
      $10,
      $11,
      $12,
      $13::jsonb,
      $14,
      $15
    )
    RETURNING *
  `;

  const values = [
    content.id,
    content.authorId,
    content.title,
    content.slug,
    content.excerpt,
    content.body,
    content.contentType,
    content.status,
    content.locale,
    content.featuredImageUrl,
    content.seoTitle,
    content.seoDescription,
    JSON.stringify(content.metadata),
    content.scheduledAt,
    content.publishedAt
  ];

  try {
    const result = await queryable.query(sql, values);

    return mapContent(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      throw conflictError(
        'A publishing record with this slug or identifier already exists.'
      );
    }

    throw error;
  }
}

/**
 * Explicit transaction-oriented create alias.
 *
 * @param {object} client PostgreSQL transaction client.
 * @param {object} input Content data.
 * @returns {Promise<object>}
 */
export async function createInTransaction(client, input) {
  if (!client || typeof client.query !== 'function') {
    throw validationError(
      'A PostgreSQL transaction client is required.'
    );
  }

  return create(input, client);
}

// =============================================================================
// FIND BY ID
// =============================================================================

/**
 * Retrieve content by UUID.
 *
 * @param {string} id Content UUID.
 * @param {object} options Query options.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object|null>}
 */
export async function findById(
  id,
  options = {},
  client = null
) {
  const contentId = validateUUID(id, 'id', true);
  const queryable = getQueryable(client);

  validateObject(options, 'options');

  const includeDeleted = options.includeDeleted === true;

  const result = await queryable.query(
    `
      SELECT *
      FROM ${TABLE}
      WHERE id = $1
        ${includeDeleted ? '' : 'AND deleted_at IS NULL'}
      LIMIT 1
    `,
    [contentId]
  );

  return mapContent(result.rows[0]);
}

// =============================================================================
// FIND BY SLUG
// =============================================================================

/**
 * Retrieve content by slug and locale.
 *
 * @param {string} slug Content slug.
 * @param {object} options Query options.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object|null>}
 */
export async function findBySlug(
  slug,
  options = {},
  client = null
) {
  const normalizedSlug = validateSlug(slug, true);

  validateObject(options, 'options');

  const locale = validateText(
    options.locale,
    'locale',
    MAX_LOCALE_LENGTH
  ) || 'en';

  const includeDeleted = options.includeDeleted === true;
  const queryable = getQueryable(client);

  const result = await queryable.query(
    `
      SELECT *
      FROM ${TABLE}
      WHERE slug = $1
        AND locale = $2
        ${includeDeleted ? '' : 'AND deleted_at IS NULL'}
      LIMIT 1
    `,
    [normalizedSlug, locale]
  );

  return mapContent(result.rows[0]);
}

// =============================================================================
// UPDATE NORMALIZATION
// =============================================================================

function normalizeUpdateInput(input) {
  validateObject(input, 'updates');

  const updates = {};

  for (const [field, column] of Object.entries(WRITABLE_FIELDS)) {
    if (!Object.hasOwn(input, field)) {
      continue;
    }

    const value = input[field];

    switch (field) {
      case 'title':
        updates[column] = validateText(
          value,
          field,
          MAX_TITLE_LENGTH,
          { required: true }
        );
        break;

      case 'slug':
        updates[column] = validateSlug(value, true);
        break;

      case 'excerpt':
        updates[column] = validateText(
          value,
          field,
          MAX_EXCERPT_LENGTH,
          { allowEmpty: true }
        );
        break;

      case 'body':
        updates[column] = validateText(
          value,
          field,
          1000000,
          { required: true }
        );
        break;

      case 'contentType':
        updates[column] = validateText(
          value,
          field,
          MAX_CONTENT_TYPE_LENGTH,
          { required: true }
        );
        break;

      case 'status':
        updates[column] = validateStatus(value, true);
        break;

      case 'locale':
        updates[column] = validateText(
          value,
          field,
          MAX_LOCALE_LENGTH,
          { required: true }
        );
        break;

      case 'featuredImageUrl':
        updates[column] = validateText(
          value,
          field,
          2048
        );
        break;

      case 'seoTitle':
        updates[column] = validateText(
          value,
          field,
          MAX_SEO_TITLE_LENGTH
        );
        break;

      case 'seoDescription':
        updates[column] = validateText(
          value,
          field,
          MAX_SEO_DESCRIPTION_LENGTH
        );
        break;

      case 'metadata':
        updates[column] = JSON.stringify(
          validateJSON(value, field)
        );
        break;

      case 'scheduledAt':
        updates[column] = validateDate(
          value,
          field
        );
        break;

      default:
        throw validationError(
          `Unsupported update field: ${field}.`
        );
    }
  }

  if (Object.keys(updates).length === 0) {
    throw validationError(
      'At least one supported update field is required.'
    );
  }

  return updates;
}

// =============================================================================
// UPDATE CONTENT
// =============================================================================

/**
 * Update content fields.
 *
 * Only fields in WRITABLE_FIELDS can be changed.
 * ID, authorId, publishedAt and timestamps are not directly writable.
 *
 * @param {string} id Content UUID.
 * @param {object} input Updated fields.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function update(id, input, client = null) {
  const contentId = validateUUID(id, 'id', true);
  const updates = normalizeUpdateInput(input);
  const queryable = getQueryable(client);

  const fields = Object.entries(updates);

  const assignments = fields.map(([column], index) => {
    const parameter = `$${index + 2}`;

    if (column === 'metadata') {
      return `${column} = ${parameter}::jsonb`;
    }

    return `${column} = ${parameter}`;
  });

  const values = [
    contentId,
    ...fields.map(([, value]) => value)
  ];

  try {
    const result = await queryable.query(
      `
        UPDATE ${TABLE}
        SET
          ${assignments.join(', ')},
          updated_at = NOW()
        WHERE id = $1
          AND deleted_at IS NULL
        RETURNING *
      `,
      values
    );

    if (!result.rows[0]) {
      throw notFoundError();
    }

    return mapContent(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      throw conflictError(
        'A publishing record with this slug already exists.'
      );
    }

    throw error;
  }
}

/**
 * Explicit transaction-oriented update alias.
 *
 * @param {object} client PostgreSQL transaction client.
 * @param {string} id Content UUID.
 * @param {object} input Updated fields.
 * @returns {Promise<object>}
 */
export async function updateInTransaction(
  client,
  id,
  input
) {
  if (!client || typeof client.query !== 'function') {
    throw validationError(
      'A PostgreSQL transaction client is required.'
    );
  }

  return update(id, input, client);
}

// =============================================================================
// CONTENT LIST FILTERS
// =============================================================================

function buildFilters(filters = {}) {
  validateObject(filters, 'filters');

  const conditions = [];
  const values = [];

  function addCondition(expression, value) {
    values.push(value);

    conditions.push(
      expression.replace('?', `$${values.length}`)
    );
  }

  if (filters.status !== undefined) {
    addCondition(
      'status = ?',
      validateStatus(filters.status, true)
    );
  }

  if (filters.contentType !== undefined) {
    addCondition(
      'content_type = ?',
      validateText(
        filters.contentType,
        'contentType',
        MAX_CONTENT_TYPE_LENGTH,
        { required: true }
      )
    );
  }

  if (filters.locale !== undefined) {
    addCondition(
      'locale = ?',
      validateText(
        filters.locale,
        'locale',
        MAX_LOCALE_LENGTH,
        { required: true }
      )
    );
  }

  if (filters.authorId !== undefined) {
    addCondition(
      'author_id = ?',
      validateAuthorId(filters.authorId, true)
    );
  }

  if (filters.slug !== undefined) {
    addCondition(
      'slug = ?',
      validateSlug(filters.slug, true)
    );
  }

  if (filters.search !== undefined) {
    const search = validateText(
      filters.search,
      'search',
      200,
      { required: true }
    );

    addCondition(
      `(
        title ILIKE '%' || ? || '%'
        OR excerpt ILIKE '%' || ? || '%'
      )`,
      search
    );

    // The expression contains two placeholders.
    // The second placeholder is appended below.
    values.push(search);
    conditions[conditions.length - 1] =
      `(
        title ILIKE '%' || $${values.length - 1} || '%'
        OR excerpt ILIKE '%' || $${values.length} || '%'
      )`;
  }

  if (filters.publishedOnly === true) {
    conditions.push(
      `status = 'published' AND published_at IS NOT NULL AND published_at <= NOW()`
    );
  }

  if (filters.excludeArchived === true) {
    conditions.push(`status <> 'archived'`);
  }

  if (filters.fromDate !== undefined) {
    const fromDate = validateDate(
      filters.fromDate,
      'fromDate'
    );

    addCondition('created_at >= ?', fromDate);
  }

  if (filters.toDate !== undefined) {
    const toDate = validateDate(
      filters.toDate,
      'toDate'
    );

    addCondition('created_at <= ?', toDate);
  }

  const includeDeleted = filters.includeDeleted === true;

  if (!includeDeleted) {
    conditions.push('deleted_at IS NULL');
  }

  return {
    where: conditions.length
      ? `WHERE ${conditions.join(' AND ')}`
      : '',
    values
  };
}

// =============================================================================
// LIST CONTENT
// =============================================================================

/**
 * Retrieve filtered and paginated publishing content.
 *
 * @param {object} filters
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function list(filters = {}, client = null) {
  validateObject(filters, 'filters');

  const queryable = getQueryable(client);

  const {
    where,
    values
  } = buildFilters(filters);

  const limit = normalizeLimit(filters.limit);
  const offset = normalizeOffset(filters.offset);

  const sortColumn =
    SORT_COLUMNS[filters.sortBy] || 'created_at';

  const sortDirection = String(
    filters.sortDirection || 'DESC'
  ).toUpperCase();

  if (!SORT_DIRECTIONS.includes(sortDirection)) {
    throw validationError(
      'sortDirection must be ASC or DESC.'
    );
  }

  const countResult = await queryable.query(
    `
      SELECT COUNT(*)::BIGINT AS total
      FROM ${TABLE}
      ${where}
    `,
    values
  );

  const result = await queryable.query(
    `
      SELECT *
      FROM ${TABLE}
      ${where}
      ORDER BY ${sortColumn} ${sortDirection}, id ${sortDirection}
      LIMIT $${values.length + 1}
      OFFSET $${values.length + 2}
    `,
    [
      ...values,
      limit,
      offset
    ]
  );

  return {
    data: result.rows.map(mapContent),
    pagination: {
      total: Number(countResult.rows[0].total),
      limit,
      offset,
      returned: result.rowCount
    }
  };
}

// =============================================================================
// AUTHOR CONTENT
// =============================================================================

/**
 * Retrieve content created by an author.
 *
 * @param {string|number} authorId Author ID.
 * @param {object} options Pagination options.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function findByAuthorId(
  authorId,
  options = {},
  client = null
) {
  const id = validateAuthorId(authorId, true);

  return list(
    {
      ...options,
      authorId: id
    },
    client
  );
}

// =============================================================================
// PUBLISH CONTENT
// =============================================================================

/**
 * Publish content immediately.
 *
 * Publishing is a state transition, not an ordinary field update.
 * The calling service should record the corresponding audit event
 * in the same transaction.
 *
 * @param {string} id Content UUID.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function publish(id, client = null) {
  const contentId = validateUUID(id, 'id', true);
  const queryable = getQueryable(client);

  const result = await queryable.query(
    `
      UPDATE ${TABLE}
      SET
        status = 'published',
        published_at = COALESCE(published_at, NOW()),
        scheduled_at = NULL,
        updated_at = NOW()
      WHERE id = $1
        AND deleted_at IS NULL
        AND status IN ('draft', 'review', 'scheduled')
      RETURNING *
    `,
    [contentId]
  );

  if (!result.rows[0]) {
    const existing = await findById(
      contentId,
      {},
      client
    );

    if (!existing) {
      throw notFoundError();
    }

    throw conflictError(
      `Content cannot be published from status "${existing.status}".`
    );
  }

  return mapContent(result.rows[0]);
}

// =============================================================================
// SCHEDULE CONTENT
// =============================================================================

/**
 * Schedule content for future publication.
 *
 * @param {string} id Content UUID.
 * @param {string|Date} scheduledAt Publication date.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function schedule(
  id,
  scheduledAt,
  client = null
) {
  const contentId = validateUUID(id, 'id', true);

  const publicationDate = validateDate(
    scheduledAt,
    'scheduledAt'
  );

  if (!publicationDate) {
    throw validationError(
      'scheduledAt is required.'
    );
  }

  if (new Date(publicationDate).getTime() <= Date.now()) {
    throw validationError(
      'scheduledAt must be a future date.'
    );
  }

  const queryable = getQueryable(client);

  const result = await queryable.query(
    `
      UPDATE ${TABLE}
      SET
        status = 'scheduled',
        scheduled_at = $2,
        published_at = NULL,
        updated_at = NOW()
      WHERE id = $1
        AND deleted_at IS NULL
        AND status IN ('draft', 'review', 'published', 'scheduled')
      RETURNING *
    `,
    [
      contentId,
      publicationDate
    ]
  );

  if (!result.rows[0]) {
    const existing = await findById(
      contentId,
      {},
      client
    );

    if (!existing) {
      throw notFoundError();
    }

    throw conflictError(
      `Content cannot be scheduled from status "${existing.status}".`
    );
  }

  return mapContent(result.rows[0]);
}

// =============================================================================
// ARCHIVE CONTENT
// =============================================================================

/**
 * Archive a content record.
 *
 * @param {string} id Content UUID.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function archive(id, client = null) {
  const contentId = validateUUID(id, 'id', true);
  const queryable = getQueryable(client);

  const result = await queryable.query(
    `
      UPDATE ${TABLE}
      SET
        status = 'archived',
        scheduled_at = NULL,
        updated_at = NOW()
      WHERE id = $1
        AND deleted_at IS NULL
        AND status <> 'archived'
      RETURNING *
    `,
    [contentId]
  );

  if (!result.rows[0]) {
    const existing = await findById(
      contentId,
      {},
      client
    );

    if (!existing) {
      throw notFoundError();
    }

    throw conflictError(
      'Content is already archived.'
    );
  }

  return mapContent(result.rows[0]);
}

// =============================================================================
// RESTORE CONTENT
// =============================================================================

/**
 * Restore soft-deleted content.
 *
 * Restored content always returns to draft status.
 *
 * @param {string} id Content UUID.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function restore(id, client = null) {
  const contentId = validateUUID(id, 'id', true);
  const queryable = getQueryable(client);

  const result = await queryable.query(
    `
      UPDATE ${TABLE}
      SET
        deleted_at = NULL,
        status = 'draft',
        published_at = NULL,
        scheduled_at = NULL,
        updated_at = NOW()
      WHERE id = $1
        AND deleted_at IS NOT NULL
      RETURNING *
    `,
    [contentId]
  );

  if (!result.rows[0]) {
    throw notFoundError();
  }

  return mapContent(result.rows[0]);
}

// =============================================================================
// SOFT DELETE
// =============================================================================

/**
 * Soft-delete content.
 *
 * @param {string} id Content UUID.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function softDelete(id, client = null) {
  const contentId = validateUUID(id, 'id', true);
  const queryable = getQueryable(client);

  const result = await queryable.query(
    `
      UPDATE ${TABLE}
      SET
        deleted_at = NOW(),
        updated_at = NOW()
      WHERE id = $1
        AND deleted_at IS NULL
      RETURNING *
    `,
    [contentId]
  );

  if (!result.rows[0]) {
    throw notFoundError();
  }

  return mapContent(result.rows[0]);
}

// =============================================================================
// COUNT
// =============================================================================

/**
 * Count content matching the supplied filters.
 *
 * @param {object} filters
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<number>}
 */
export async function count(filters = {}, client = null) {
  const queryable = getQueryable(client);

  const {
    where,
    values
  } = buildFilters(filters);

  const result = await queryable.query(
    `
      SELECT COUNT(*)::BIGINT AS total
      FROM ${TABLE}
      ${where}
    `,
    values
  );

  return Number(result.rows[0].total);
}

// =============================================================================
// EXISTENCE CHECK
// =============================================================================

/**
 * Check whether a slug is already in use for a locale.
 *
 * @param {string} slug Content slug.
 * @param {string} locale Locale code.
 * @param {string|null} excludeId Existing content UUID to exclude.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<boolean>}
 */
export async function slugExists(
  slug,
  locale = 'en',
  excludeId = null,
  client = null
) {
  const normalizedSlug = validateSlug(slug, true);

  const normalizedLocale = validateText(
    locale,
    'locale',
    MAX_LOCALE_LENGTH,
    { required: true }
  );

  const excludedId = validateUUID(
    excludeId,
    'excludeId'
  );

  const queryable = getQueryable(client);

  const result = await queryable.query(
    `
      SELECT EXISTS (
        SELECT 1
        FROM ${TABLE}
        WHERE slug = $1
          AND locale = $2
          AND deleted_at IS NULL
          AND ($3::uuid IS NULL OR id <> $3::uuid)
      ) AS exists
    `,
    [
      normalizedSlug,
      normalizedLocale,
      excludedId
    ]
  );

  return result.rows[0].exists;
}

// =============================================================================
// EXPORTS
// =============================================================================

const publishingContentModel = Object.freeze({
  create,
  createInTransaction,

  findById,
  findBySlug,

  update,
  updateInTransaction,

  list,
  findByAuthorId,

  publish,
  schedule,
  archive,

  restore,
  softDelete,

  count,
  slugExists
});

export default publishingContentModel;
