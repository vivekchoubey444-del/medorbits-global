'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/repositories/admin.repository.js
 * Version: 1.0.0
 *
 * Administrative Data Access Repository
 *
 * Responsibilities:
 * - Administrative dashboard aggregation.
 * - User administration and status management.
 * - Application monitoring.
 * - Document verification monitoring.
 * - Administrative audit-log retrieval.
 * - Pagination, filtering and sorting.
 *
 * Architecture:
 * Routes -> Middleware -> Controllers -> Services -> Repositories -> MySQL
 *
 * Database:
 * MySQL 8+
 *
 * Module:
 * CommonJS
 *
 * Security:
 * - Parameterized SQL.
 * - Whitelisted filters and sorting.
 * - No password hashes in returned records.
 * - No internal document storage paths in returned records.
 * =============================================================================
 */

const databaseModule = require('../config/database');

/* -------------------------------------------------------------------------- */
/* 01. DATABASE ADAPTER                                                       */
/* -------------------------------------------------------------------------- */

const db =
  databaseModule.default ||
  databaseModule.pool ||
  databaseModule.db ||
  databaseModule;

if (
  !db ||
  (typeof db.execute !== 'function' &&
    typeof db.query !== 'function')
) {
  throw new TypeError(
    '[AdminRepository] Database adapter must expose execute() or query().'
  );
}

/**
 * Execute a parameterized database query.
 *
 * Supports mysql2/promise-compatible adapters.
 */
async function execute(sql, params = []) {
  const method =
    typeof db.execute === 'function'
      ? db.execute
      : db.query;

  const result = await method.call(db, sql, params);

  // mysql2/promise returns [rows, fields].
  if (
    Array.isArray(result) &&
    result.length === 2 &&
    Array.isArray(result[1])
  ) {
    return result[0];
  }

  return result;
}

/**
 * Return database rows.
 */
async function queryRows(sql, params = []) {
  const result = await execute(sql, params);

  return Array.isArray(result) ? result : [];
}

/**
 * Return the first database record.
 */
async function queryOne(sql, params = []) {
  const rows = await queryRows(sql, params);

  return rows[0] || null;
}

/**
 * Normalize database count values.
 */
function toNumber(value) {
  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

/* -------------------------------------------------------------------------- */
/* 02. VALIDATION AND PAGINATION                                              */
/* -------------------------------------------------------------------------- */

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const USER_STATUSES = Object.freeze([
  'active',
  'pending',
  'suspended',
  'disabled',
]);

const USER_FIELDS = `
  id,
  public_id,
  name,
  email,
  phone,
  role,
  status,
  email_verified,
  email_verified_at,
  phone_verified,
  phone_verified_at,
  last_login_at,
  created_at,
  updated_at
`;

/**
 * Normalize a positive integer.
 */
function positiveInteger(value, fallback = null) {
  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number < 1
  ) {
    return fallback;
  }

  return number;
}

/**
 * Normalize pagination parameters.
 */
function normalizePagination(query = {}) {
  const page =
    positiveInteger(query.page, DEFAULT_PAGE);

  const requestedLimit =
    positiveInteger(query.limit, DEFAULT_LIMIT);

  const limit = Math.min(requestedLimit, MAX_LIMIT);

  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}

/**
 * Build standard pagination metadata.
 */
function buildPagination(page, limit, total) {
  const totalPages = Math.ceil(total / limit);

  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

/**
 * Normalize optional string filters.
 */
function normalizeString(value, maxLength = 255) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    return null;
  }

  return normalized;
}

/**
 * Validate a date filter.
 */
function normalizeDate(value) {
  if (typeof value !== 'string' && !(value instanceof Date)) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * Normalize search text.
 */
function normalizeSearch(value) {
  const search = normalizeString(value, 150);

  return search
    ? `%${search}%`
    : null;
}

/* -------------------------------------------------------------------------- */
/* 03. SQL FILTER HELPERS                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Build safe WHERE conditions from predefined SQL expressions.
 *
 * SQL expressions must be repository-controlled constants.
 * User input is always passed through parameters.
 */
function buildWhere(filters) {
  const conditions = [];
  const params = [];

  for (const filter of filters) {
    if (!filter || filter.value === null || filter.value === undefined) {
      continue;
    }

    conditions.push(filter.sql);
    params.push(filter.value);
  }

  return {
    sql: conditions.length
      ? `WHERE ${conditions.join(' AND ')}`
      : '',
    params,
  };
}

/**
 * Execute a paginated list query.
 */
async function paginatedQuery({
  select,
  count,
  where,
  orderBy,
  pagination,
}) {
  const [items, countResult] = await Promise.all([
    queryRows(
      `${select}
       ${where.sql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [
        ...where.params,
        pagination.limit,
        pagination.offset,
      ]
    ),

    queryOne(
      count,
      where.params
    ),
  ]);

  const total = toNumber(countResult?.total);

  return {
    items,
    pagination: buildPagination(
      pagination.page,
      pagination.limit,
      total
    ),
  };
}

/* -------------------------------------------------------------------------- */
/* 04. DASHBOARD OVERVIEW                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Retrieve administrative dashboard statistics.
 *
 * @returns {Promise<Object>}
 */
async function overview() {
  const [
    userStatistics,
    applicationStatuses,
    documentStatuses,
    auditStatistics,
    recentActivity,
  ] = await Promise.all([

    // User statistics.
    queryOne(`
      SELECT
        COUNT(*) AS total,
        COALESCE(
          SUM(status = 'active'),
          0
        ) AS active,
        COALESCE(
          SUM(status = 'pending'),
          0
        ) AS pending,
        COALESCE(
          SUM(status = 'suspended'),
          0
        ) AS suspended,
        COALESCE(
          SUM(role = 'admin'),
          0
        ) AS administrators
      FROM users
      WHERE deleted_at IS NULL
    `),

    // Application status distribution.
    queryRows(`
      SELECT
        status,
        COUNT(*) AS total
      FROM applications
      GROUP BY status
      ORDER BY total DESC
    `),

    // Document status distribution.
    queryRows(`
      SELECT
        status,
        COUNT(*) AS total
      FROM documents
      GROUP BY status
      ORDER BY total DESC
    `),

    // Recent audit activity.
    queryOne(`
      SELECT
        COUNT(*) AS total,
        COALESCE(
          SUM(created_at >= DATE_SUB(
            UTC_TIMESTAMP(3),
            INTERVAL 24 HOUR
          )),
          0
        ) AS last24Hours
      FROM audit_logs
    `),

    // Latest administrative activity.
    queryRows(`
      SELECT
        al.id,
        al.actor_user_id,
        al.action,
        al.resource_type,
        al.resource_id,
        al.outcome,
        al.request_id,
        al.created_at,
        u.name AS actor_name
      FROM audit_logs al
      LEFT JOIN users u
        ON u.id = al.actor_user_id
      ORDER BY al.created_at DESC, al.id DESC
      LIMIT 10
    `),
  ]);

  return {
    generatedAt: new Date().toISOString(),

    users: {
      total: toNumber(userStatistics?.total),
      active: toNumber(userStatistics?.active),
      pending: toNumber(userStatistics?.pending),
      suspended: toNumber(userStatistics?.suspended),
      administrators: toNumber(
        userStatistics?.administrators
      ),
    },

    applications: {
      total: applicationStatuses.reduce(
        (sum, item) => sum + toNumber(item.total),
        0
      ),
      byStatus: applicationStatuses.map((item) => ({
        status: item.status,
        total: toNumber(item.total),
      })),
    },

    documents: {
      total: documentStatuses.reduce(
        (sum, item) => sum + toNumber(item.total),
        0
      ),
      byStatus: documentStatuses.map((item) => ({
        status: item.status,
        total: toNumber(item.total),
      })),
    },

    audit: {
      total: toNumber(auditStatistics?.total),
      last24Hours: toNumber(
        auditStatistics?.last24Hours
      ),
    },

    recentActivity,
  };
}

/* -------------------------------------------------------------------------- */
/* 05. USER ADMINISTRATION                                                    */
/* -------------------------------------------------------------------------- */

/**
 * List users with pagination and filtering.
 *
 * Supported filters:
 * - search
 * - role
 * - status
 */
async function listUsers(query = {}) {
  const pagination = normalizePagination(query);

  const search = normalizeSearch(query.search);
  const role = normalizeString(query.role, 30);
  const status = normalizeString(query.status, 30);

  const filters = [
    {
      sql: 'deleted_at IS NULL',
      value: true,
    },
    {
      sql: '(name LIKE ? OR email LIKE ?)',
      value: search,
    },
    {
      sql: 'role = ?',
      value: role,
    },
    {
      sql: 'status = ?',
      value: status,
    },
  ];

  const where = {
    sql: 'WHERE deleted_at IS NULL',
    params: [],
  };

  if (search) {
    where.sql += ' AND (name LIKE ? OR email LIKE ?)';
    where.params.push(search, search);
  }

  if (role) {
    where.sql += ' AND role = ?';
    where.params.push(role);
  }

  if (status) {
    if (!USER_STATUSES.includes(status)) {
      const error = new TypeError('Invalid user status filter.');
      error.code = 'INVALID_USER_STATUS';
      throw error;
    }

    where.sql += ' AND status = ?';
    where.params.push(status);
  }

  return paginatedQuery({
    select: `
      SELECT ${USER_FIELDS}
      FROM users
    `,

    count: `
      SELECT COUNT(*) AS total
      FROM users
    `,

    where,
    orderBy: 'created_at DESC, id DESC',
    pagination,
  });
}

/**
 * Find a user by database ID.
 *
 * Sensitive authentication fields are excluded.
 */
async function findUserById(id) {
  const userId = positiveInteger(id);

  if (!userId) {
    return null;
  }

  return queryOne(`
    SELECT ${USER_FIELDS}
    FROM users
    WHERE id = ?
      AND deleted_at IS NULL
    LIMIT 1
  `, [userId]);
}

/**
 * Update an account's administrative status.
 *
 * Supported statuses are defined by the current MySQL schema.
 */
async function updateUserStatus(id, status) {
  const userId = positiveInteger(id);

  if (!userId) {
    return null;
  }

  if (!USER_STATUSES.includes(status)) {
    const error = new TypeError('Invalid user status.');
    error.code = 'INVALID_USER_STATUS';
    throw error;
  }

  const existing = await findUserById(userId);

  if (!existing) {
    return null;
  }

  await execute(`
    UPDATE users
    SET
      status = ?,
      updated_at = CURRENT_TIMESTAMP(3)
    WHERE id = ?
      AND deleted_at IS NULL
  `, [
    status,
    userId,
  ]);

  return findUserById(userId);
}

/* -------------------------------------------------------------------------- */
/* 06. APPLICATION ADMINISTRATION                                             */
/* -------------------------------------------------------------------------- */

/**
 * List applications with pagination and filtering.
 *
 * Supported filters:
 * - search
 * - status
 * - userId
 */
async function listApplications(query = {}) {
  const pagination = normalizePagination(query);

  const search = normalizeSearch(query.search);
  const status = normalizeString(query.status, 30);
  const userId = positiveInteger(query.userId);

  const where = {
    sql: 'WHERE 1 = 1',
    params: [],
  };

  if (search) {
    where.sql += `
      AND (
        applicant_name LIKE ?
        OR applicant_email LIKE ?
        OR application_number LIKE ?
      )
    `;

    where.params.push(
      search,
      search,
      search
    );
  }

  if (status) {
    where.sql += ' AND status = ?';
    where.params.push(status);
  }

  if (userId) {
    where.sql += ' AND user_id = ?';
    where.params.push(userId);
  }

  return paginatedQuery({
    select: `
      SELECT
        id,
        public_id,
        application_number,
        user_id,
        course_id,
        college_id,
        applicant_name,
        applicant_email,
        applicant_phone,
        status,
        submitted_at,
        reviewed_at,
        reviewed_by,
        created_at,
        updated_at
      FROM applications
    `,

    count: `
      SELECT COUNT(*) AS total
      FROM applications
    `,

    where,
    orderBy: 'created_at DESC, id DESC',
    pagination,
  });
}

/* -------------------------------------------------------------------------- */
/* 07. DOCUMENT ADMINISTRATION                                                */
/* -------------------------------------------------------------------------- */

/**
 * List document records.
 *
 * Internal storage keys and filesystem paths are deliberately excluded.
 *
 * Supported filters:
 * - status
 * - documentType
 * - userId
 * - applicationId
 */
async function listDocuments(query = {}) {
  const pagination = normalizePagination(query);

  const status = normalizeString(query.status, 30);
  const documentType = normalizeString(
    query.documentType,
    100
  );

  const userId = positiveInteger(query.userId);
  const applicationId = positiveInteger(
    query.applicationId
  );

  const where = {
    sql: 'WHERE 1 = 1',
    params: [],
  };

  if (status) {
    where.sql += ' AND status = ?';
    where.params.push(status);
  }

  if (documentType) {
    where.sql += ' AND document_type = ?';
    where.params.push(documentType);
  }

  if (userId) {
    where.sql += ' AND user_id = ?';
    where.params.push(userId);
  }

  if (applicationId) {
    where.sql += ' AND application_id = ?';
    where.params.push(applicationId);
  }

  return paginatedQuery({
    select: `
      SELECT
        id,
        public_id,
        user_id,
        application_id,
        document_type,
        original_filename,
        mime_type,
        file_size_bytes,
        checksum_sha256,
        status,
        uploaded_at,
        reviewed_at,
        reviewed_by,
        rejection_reason,
        created_at,
        updated_at
      FROM documents
    `,

    count: `
      SELECT COUNT(*) AS total
      FROM documents
    `,

    where,
    orderBy: 'created_at DESC, id DESC',
    pagination,
  });
}

/* -------------------------------------------------------------------------- */
/* 08. AUDIT LOG ADMINISTRATION                                               */
/* -------------------------------------------------------------------------- */

/**
 * Retrieve audit records.
 *
 * Supported filters:
 * - action
 * - resourceType
 * - outcome
 * - actorUserId
 * - dateFrom
 * - dateTo
 */
async function listAuditLogs(query = {}) {
  const pagination = normalizePagination(query);

  const action = normalizeString(query.action, 120);
  const resourceType = normalizeString(
    query.resourceType,
    100
  );

  const outcome = normalizeString(query.outcome, 30);
  const actorUserId = positiveInteger(
    query.actorUserId
  );

  const dateFrom = normalizeDate(query.dateFrom);
  const dateTo = normalizeDate(query.dateTo);

  const allowedOutcomes = [
    'success',
    'failure',
    'denied',
  ];

  if (outcome && !allowedOutcomes.includes(outcome)) {
    const error = new TypeError('Invalid audit outcome.');
    error.code = 'INVALID_AUDIT_OUTCOME';
    throw error;
  }

  if (dateFrom && dateTo && dateFrom > dateTo) {
    const error = new TypeError(
      'dateFrom must not be later than dateTo.'
    );

    error.code = 'INVALID_DATE_RANGE';
    throw error;
  }

  const where = {
    sql: 'WHERE 1 = 1',
    params: [],
  };

  if (action) {
    where.sql += ' AND al.action = ?';
    where.params.push(action);
  }

  if (resourceType) {
    where.sql += ' AND al.resource_type = ?';
    where.params.push(resourceType);
  }

  if (outcome) {
    where.sql += ' AND al.outcome = ?';
    where.params.push(outcome);
  }

  if (actorUserId) {
    where.sql += ' AND al.actor_user_id = ?';
    where.params.push(actorUserId);
  }

  if (dateFrom) {
    where.sql += ' AND al.created_at >= ?';
    where.params.push(dateFrom);
  }

  if (dateTo) {
    where.sql += ' AND al.created_at <= ?';
    where.params.push(dateTo);
  }

  return paginatedQuery({
    select: `
      SELECT
        al.id,
        al.actor_user_id,
        al.action,
        al.resource_type,
        al.resource_id,
        al.outcome,
        al.request_id,
        al.created_at,
        u.name AS actor_name,
        u.email AS actor_email
      FROM audit_logs al
      LEFT JOIN users u
        ON u.id = al.actor_user_id
    `,

    count: `
      SELECT COUNT(*) AS total
      FROM audit_logs al
    `,

    where,
    orderBy: 'al.created_at DESC, al.id DESC',
    pagination,
  });
}

/* -------------------------------------------------------------------------- */
/* 09. REPOSITORY EXPORTS                                                     */
/* -------------------------------------------------------------------------- */

const adminRepository = Object.freeze({
  // Dashboard.
  overview,

  // Users.
  listUsers,
  findUserById,
  updateUserStatus,

  // Applications.
  listApplications,

  // Documents.
  listDocuments,

  // Audit.
  listAuditLogs,
});

module.exports = adminRepository;

/* =============================================================================
 * END OF ADMIN REPOSITORY
 * ============================================================================= */
