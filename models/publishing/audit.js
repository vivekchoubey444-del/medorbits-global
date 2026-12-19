'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /models/publishing/audit.js
 * Module: Publishing Audit Model
 * Version: 1.0.0
 * Runtime: Node.js >= 22
 * Database: PostgreSQL 16+
 *
 * PURPOSE
 *   - Persist immutable publishing audit events.
 *   - Record publishing actions, actors and content references.
 *   - Capture before/after state and contextual metadata.
 *   - Support transactional content updates and audit persistence.
 *   - Provide filtered, paginated audit history.
 *
 * DATABASE CONTRACT
 *   Table: publishing_audit_logs
 *
 * IMPORTANT
 *   - This model does not create database tables.
 *   - Apply the corresponding PostgreSQL migration before use.
 *   - Audit records must not be updated or deleted through this model.
 *   - Content changes and their audit records must share one transaction.
 * =============================================================================
 */

import database from '../../config/database.js';

import { randomUUID } from 'node:crypto';

// =============================================================================
// CONSTANTS
// =============================================================================

const TABLE = 'publishing_audit_logs';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const DEFAULT_OFFSET = 0;

const MAX_USER_AGENT_LENGTH = 1024;
const MAX_REQUEST_ID_LENGTH = 128;
const MAX_ACTION_LENGTH = 100;
const MAX_ENTITY_TYPE_LENGTH = 80;
const MAX_ENTITY_ID_LENGTH = 128;

const ACTION_PATTERN = /^[a-z][a-z0-9_.:-]*$/i;

const ENTITY_TYPE_PATTERN = /^[a-z][a-z0-9_.-]*$/i;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_SORT_COLUMNS = Object.freeze({
  createdAt: 'created_at',
  action: 'action',
  entityType: 'entity_type',
  actorId: 'actor_id'
});

const ALLOWED_SORT_DIRECTIONS = Object.freeze([
  'ASC',
  'DESC'
]);

// =============================================================================
// ERRORS
// =============================================================================

export class PublishingAuditError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'PublishingAuditError';
    this.code = options.code || 'PUBLISHING_AUDIT_ERROR';
    this.statusCode = options.statusCode || 500;
  }
}

function validationError(message) {
  return new PublishingAuditError(message, {
    code: 'PUBLISHING_AUDIT_VALIDATION_ERROR',
    statusCode: 400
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

function validateOptionalUUID(value, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw validationError(`${fieldName} must be a valid UUID.`);
  }

  return value;
}

function validateRequiredUUID(value, fieldName) {
  const result = validateOptionalUUID(value, fieldName);

  if (!result) {
    throw validationError(`${fieldName} is required.`);
  }

  return result;
}

function validateActorId(value) {
  if (value === undefined || value === null) {
    return null;
  }

  const normalized = String(value);

  if (!/^[1-9]\d*$/.test(normalized)) {
    throw validationError('actorId must be a positive integer.');
  }

  return normalized;
}

function validateText(value, fieldName, maxLength, options = {}) {
  const {
    required = false,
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

  if (!normalized) {
    return null;
  }

  if (normalized.length > maxLength) {
    throw validationError(
      `${fieldName} cannot exceed ${maxLength} characters.`
    );
  }

  if (pattern && !pattern.test(normalized)) {
    throw validationError(`${fieldName} has an invalid format.`);
  }

  return normalized;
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
  } catch (error) {
    throw validationError(`${fieldName} contains invalid JSON data.`);
  }
}

function validateIPAddress(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (typeof value !== 'string' || value.length > 45) {
    throw validationError('ipAddress must be a valid IP address.');
  }

  return value.trim();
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

function normalizeDate(value, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw validationError(`${fieldName} must be a valid date.`);
  }

  return date.toISOString();
}

// =============================================================================
// AUDIT EVENT NORMALIZATION
// =============================================================================

function normalizeAuditEvent(input) {
  validateObject(input, 'audit event');

  const action = validateText(
    input.action,
    'action',
    MAX_ACTION_LENGTH,
    {
      required: true,
      pattern: ACTION_PATTERN
    }
  );

  const entityType = validateText(
    input.entityType,
    'entityType',
    MAX_ENTITY_TYPE_LENGTH,
    {
      required: true,
      pattern: ENTITY_TYPE_PATTERN
    }
  );

  const entityId = validateText(
    input.entityId,
    'entityId',
    MAX_ENTITY_ID_LENGTH,
    {
      required: true
    }
  );

  return Object.freeze({
    id: validateOptionalUUID(input.id, 'id') || randomUUID(),

    contentId: validateOptionalUUID(
      input.contentId,
      'contentId'
    ),

    revisionId: validateOptionalUUID(
      input.revisionId,
      'revisionId'
    ),

    actorId: validateActorId(input.actorId),

    action,
    entityType,
    entityId,

    beforeState: validateJSON(
      input.beforeState,
      'beforeState'
    ),

    afterState: validateJSON(
      input.afterState,
      'afterState'
    ),

    metadata: validateJSON(
      input.metadata,
      'metadata'
    ),

    ipAddress: validateIPAddress(input.ipAddress),

    userAgent: validateText(
      input.userAgent,
      'userAgent',
      MAX_USER_AGENT_LENGTH
    ),

    requestId: validateText(
      input.requestId,
      'requestId',
      MAX_REQUEST_ID_LENGTH
    )
  });
}

// =============================================================================
// QUERY HELPERS
// =============================================================================

function getQueryable(client = null) {
  if (
    client &&
    typeof client.query === 'function'
  ) {
    return client;
  }

  if (!database || typeof database.query !== 'function') {
    throw new PublishingAuditError(
      'Database query interface is unavailable.',
      {
        code: 'DATABASE_INTERFACE_UNAVAILABLE'
      }
    );
  }

  return database;
}

function mapAuditRecord(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    contentId: row.content_id,
    revisionId: row.revision_id,
    actorId: row.actor_id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    beforeState: row.before_state,
    afterState: row.after_state,
    metadata: row.metadata,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    requestId: row.request_id,
    createdAt: row.created_at
  };
}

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

  if (filters.contentId !== undefined) {
    addCondition(
      'content_id = ?',
      validateOptionalUUID(filters.contentId, 'contentId')
    );
  }

  if (filters.revisionId !== undefined) {
    addCondition(
      'revision_id = ?',
      validateOptionalUUID(filters.revisionId, 'revisionId')
    );
  }

  if (filters.actorId !== undefined) {
    addCondition(
      'actor_id = ?',
      validateActorId(filters.actorId)
    );
  }

  if (filters.action !== undefined) {
    addCondition(
      'action = ?',
      validateText(filters.action, 'action', MAX_ACTION_LENGTH, {
        pattern: ACTION_PATTERN
      })
    );
  }

  if (filters.entityType !== undefined) {
    addCondition(
      'entity_type = ?',
      validateText(
        filters.entityType,
        'entityType',
        MAX_ENTITY_TYPE_LENGTH,
        {
          pattern: ENTITY_TYPE_PATTERN
        }
      )
    );
  }

  if (filters.entityId !== undefined) {
    addCondition(
      'entity_id = ?',
      validateText(
        filters.entityId,
        'entityId',
        MAX_ENTITY_ID_LENGTH,
        { required: true }
      )
    );
  }

  if (filters.requestId !== undefined) {
    addCondition(
      'request_id = ?',
      validateText(
        filters.requestId,
        'requestId',
        MAX_REQUEST_ID_LENGTH,
        { required: true }
      )
    );
  }

  const fromDate = normalizeDate(filters.fromDate, 'fromDate');
  const toDate = normalizeDate(filters.toDate, 'toDate');

  if (fromDate && toDate && fromDate > toDate) {
    throw validationError('fromDate cannot be later than toDate.');
  }

  if (fromDate) {
    addCondition('created_at >= ?', fromDate);
  }

  if (toDate) {
    addCondition('created_at <= ?', toDate);
  }

  return {
    where: conditions.length
      ? `WHERE ${conditions.join(' AND ')}`
      : '',
    values
  };
}

// =============================================================================
// INSERT AUDIT EVENT
// =============================================================================

/**
 * Insert an audit event using a supplied database client.
 *
 * Use this method inside the same transaction as the publishing
 * content or revision update.
 *
 * @param {object} client PostgreSQL PoolClient.
 * @param {object} input Audit event.
 * @returns {Promise<object>} Inserted audit record.
 */
export async function recordInTransaction(client, input) {
  if (!client || typeof client.query !== 'function') {
    throw validationError(
      'A PostgreSQL transaction client is required.'
    );
  }

  const event = normalizeAuditEvent(input);

  const sql = `
    INSERT INTO ${TABLE} (
      id,
      content_id,
      revision_id,
      actor_id,
      action,
      entity_type,
      entity_id,
      before_state,
      after_state,
      metadata,
      ip_address,
      user_agent,
      request_id
    )
    VALUES (
      $1,
      $2,
      $3,
      $4,
      $5,
      $6,
      $7,
      $8::jsonb,
      $9::jsonb,
      $10::jsonb,
      $11,
      $12,
      $13
    )
    RETURNING *
  `;

  const values = [
    event.id,
    event.contentId,
    event.revisionId,
    event.actorId,
    event.action,
    event.entityType,
    event.entityId,
    JSON.stringify(event.beforeState),
    JSON.stringify(event.afterState),
    JSON.stringify(event.metadata),
    event.ipAddress,
    event.userAgent,
    event.requestId
  ];

  const result = await client.query(sql, values);

  return mapAuditRecord(result.rows[0]);
}

/**
 * Record a standalone audit event.
 *
 * This method creates its own transaction.
 * For publishing workflows, prefer recordInTransaction().
 *
 * @param {object} input Audit event.
 * @returns {Promise<object>}
 */
export async function create(input) {
  if (!database || typeof database.transaction !== 'function') {
    throw new PublishingAuditError(
      'Database transaction interface is unavailable.',
      {
        code: 'DATABASE_TRANSACTION_UNAVAILABLE'
      }
    );
  }

  return database.transaction(async (client) => {
    return recordInTransaction(client, input);
  });
}

// =============================================================================
// FIND AUDIT EVENT
// =============================================================================

/**
 * Retrieve an audit event by its UUID.
 *
 * @param {string} id Audit event UUID.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object|null>}
 */
export async function findById(id, client = null) {
  const auditId = validateRequiredUUID(id, 'id');
  const queryable = getQueryable(client);

  const result = await queryable.query(
    `
      SELECT *
      FROM ${TABLE}
      WHERE id = $1
      LIMIT 1
    `,
    [auditId]
  );

  return mapAuditRecord(result.rows[0]);
}

// =============================================================================
// LIST AUDIT EVENTS
// =============================================================================

/**
 * Retrieve filtered publishing audit history.
 *
 * Supported filters:
 *   contentId, revisionId, actorId, action,
 *   entityType, entityId, requestId,
 *   fromDate, toDate, limit, offset,
 *   sortBy, sortDirection.
 *
 * @param {object} filters
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function list(filters = {}, client = null) {
  validateObject(filters, 'filters');

  const queryable = getQueryable(client);
  const { where, values } = buildFilters(filters);

  const limit = normalizeLimit(filters.limit);
  const offset = normalizeOffset(filters.offset);

  const sortBy =
    ALLOWED_SORT_COLUMNS[filters.sortBy] || 'created_at';

  const sortDirection = String(
    filters.sortDirection || 'DESC'
  ).toUpperCase();

  if (!ALLOWED_SORT_DIRECTIONS.includes(sortDirection)) {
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

  const dataValues = [
    ...values,
    limit,
    offset
  ];

  const result = await queryable.query(
    `
      SELECT *
      FROM ${TABLE}
      ${where}
      ORDER BY ${sortBy} ${sortDirection}, id ${sortDirection}
      LIMIT $${values.length + 1}
      OFFSET $${values.length + 2}
    `,
    dataValues
  );

  return {
    data: result.rows.map(mapAuditRecord),
    pagination: {
      total: Number(countResult.rows[0].total),
      limit,
      offset,
      returned: result.rowCount
    }
  };
}

// =============================================================================
// CONTENT HISTORY
// =============================================================================

/**
 * Retrieve the audit history for one content record.
 *
 * @param {string} contentId Content UUID.
 * @param {object} options Pagination options.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function findByContentId(
  contentId,
  options = {},
  client = null
) {
  const id = validateRequiredUUID(contentId, 'contentId');

  return list(
    {
      ...options,
      contentId: id
    },
    client
  );
}

// =============================================================================
// ACTOR HISTORY
// =============================================================================

/**
 * Retrieve audit history for a specific actor.
 *
 * @param {string|number} actorId User ID.
 * @param {object} options Pagination options.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function findByActorId(
  actorId,
  options = {},
  client = null
) {
  const id = validateActorId(actorId);

  if (!id) {
    throw validationError('actorId is required.');
  }

  return list(
    {
      ...options,
      actorId: id
    },
    client
  );
}

// =============================================================================
// ENTITY HISTORY
// =============================================================================

/**
 * Retrieve history for a publishing entity.
 *
 * @param {string} entityType Entity type.
 * @param {string} entityId Entity identifier.
 * @param {object} options Pagination options.
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<object>}
 */
export async function findByEntity(
  entityType,
  entityId,
  options = {},
  client = null
) {
  return list(
    {
      ...options,
      entityType,
      entityId
    },
    client
  );
}

// =============================================================================
// COUNT
// =============================================================================

/**
 * Count audit records matching the supplied filters.
 *
 * @param {object} filters
 * @param {object|null} client Optional transaction client.
 * @returns {Promise<number>}
 */
export async function count(filters = {}, client = null) {
  const queryable = getQueryable(client);
  const { where, values } = buildFilters(filters);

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
// EXPORTS
// =============================================================================

const publishingAuditModel = Object.freeze({
  create,
  recordInTransaction,
  findById,
  list,
  findByContentId,
  findByActorId,
  findByEntity,
  count
});

export default publishingAuditModel;
