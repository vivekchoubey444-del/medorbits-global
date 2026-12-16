'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/repositories/admission.repository.js
 * Version: 1.0.0
 *
 * Admission Management Repository
 *
 * Policy: MO-REPOSITORY-ADMISSION-001
 *
 * Responsibilities:
 * - Admission application retrieval.
 * - Application status management.
 * - Applicant application history.
 * - Course discovery.
 * - College and university discovery.
 * - Admission dashboard statistics.
 * - Administrative admission monitoring.
 *
 * Architecture:
 * Routes -> Middleware -> Controllers -> Services -> Repositories -> Database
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
 * - Bounded pagination.
 * - No password hashes returned.
 * - No direct document storage access.
 *
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* 01. DATABASE ADAPTER                                                       */
/* -------------------------------------------------------------------------- */

const databaseModule = require('../config/database');

const db =
  databaseModule.default ||
  databaseModule.pool ||
  databaseModule.db ||
  databaseModule;

if (
  !db ||
  (
    typeof db.execute !== 'function' &&
    typeof db.query !== 'function'
  )
) {
  throw new TypeError(
    '[AdmissionRepository] Database adapter must expose execute() or query().'
  );
}

/**
 * Execute a parameterized SQL query.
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
 * Retrieve multiple database records.
 */
async function queryRows(sql, params = []) {
  const result = await execute(sql, params);

  return Array.isArray(result) ? result : [];
}

/**
 * Retrieve one database record.
 */
async function queryOne(sql, params = []) {
  const rows = await queryRows(sql, params);

  return rows[0] || null;
}

/* -------------------------------------------------------------------------- */
/* 02. CONSTANTS                                                              */
/* -------------------------------------------------------------------------- */

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const APPLICATION_STATUSES = Object.freeze([
  'draft',
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'withdrawn',
]);

const SORT_OPTIONS = Object.freeze({
  newest: 'a.created_at DESC, a.id DESC',
  oldest: 'a.created_at ASC, a.id ASC',
  updated: 'a.updated_at DESC, a.id DESC',
  applicant: 'a.applicant_name ASC, a.id ASC',
});

/* -------------------------------------------------------------------------- */
/* 03. NORMALIZATION                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Normalize positive integer values.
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
 * Normalize pagination.
 */
function normalizePagination(query = {}) {
  const page = positiveInteger(
    query.page,
    DEFAULT_PAGE
  );

  const requestedLimit = positiveInteger(
    query.limit,
    DEFAULT_LIMIT
  );

  const limit = Math.min(
    requestedLimit,
    MAX_LIMIT
  );

  return {
    page,
    limit,
    offset: (page - 1) * limit,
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

  if (
    !normalized ||
    normalized.length > maxLength
  ) {
    return null;
  }

  return normalized;
}

/**
 * Normalize search input.
 */
function normalizeSearch(value) {
  const search = normalizeString(value, 150);

  return search ? `%${search}%` : null;
}

/**
 * Normalize dates for MySQL.
 */
function normalizeDate(value) {
  if (
    typeof value !== 'string' &&
    !(value instanceof Date)
  ) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString()
    .slice(0, 19)
    .replace('T', ' ');
}

/**
 * Normalize database count values.
 */
function toNumber(value) {
  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

/**
 * Build pagination metadata.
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
 * Normalize application status.
 */
function normalizeStatus(status) {
  const value = normalizeString(status, 30);

  if (!value) {
    return null;
  }

  if (!APPLICATION_STATUSES.includes(value)) {
    const error = new TypeError(
      'Invalid admission application status.'
    );

    error.code = 'INVALID_APPLICATION_STATUS';

    throw error;
  }

  return value;
}

/**
 * Resolve a safe sort expression.
 */
function normalizeSort(value) {
  const key = normalizeString(value, 30) || 'newest';

  return SORT_OPTIONS[key] || SORT_OPTIONS.newest;
}

/* -------------------------------------------------------------------------- */
/* 04. PAGINATED QUERY                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Execute a paginated query.
 *
 * All SQL identifiers and ordering expressions must originate
 * from repository-controlled constants.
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
/* 05. ADMISSION DASHBOARD                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Retrieve admission dashboard statistics.
 */
async function overview() {
  const [
    applicationStatistics,
    statusDistribution,
    courseStatistics,
    collegeStatistics,
    recentApplications,
  ] = await Promise.all([

    // Overall application statistics.
    queryOne(`
      SELECT
        COUNT(*) AS total,

        COALESCE(
          SUM(status = 'draft'),
          0
        ) AS draft,

        COALESCE(
          SUM(status = 'submitted'),
          0
        ) AS submitted,

        COALESCE(
          SUM(status = 'under_review'),
          0
        ) AS under_review,

        COALESCE(
          SUM(status = 'approved'),
          0
        ) AS approved,

        COALESCE(
          SUM(status = 'rejected'),
          0
        ) AS rejected,

        COALESCE(
          SUM(status = 'withdrawn'),
          0
        ) AS withdrawn,

        COALESCE(
          SUM(
            created_at >= DATE_SUB(
              UTC_TIMESTAMP(3),
              INTERVAL 30 DAY
            )
          ),
          0
        ) AS last30Days

      FROM applications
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

    // Active course count.
    queryOne(`
      SELECT
        COUNT(*) AS total
      FROM courses
      WHERE is_active = TRUE
    `),

    // Active college count.
    queryOne(`
      SELECT
        COUNT(*) AS total
      FROM colleges
      WHERE is_active = TRUE
    `),

    // Recently submitted applications.
    queryRows(`
      SELECT
        a.id,
        a.public_id,
        a.application_number,
        a.applicant_name,
        a.applicant_email,
        a.applicant_phone,
        a.status,
        a.submitted_at,
        a.created_at,
        a.updated_at,

        c.name AS course_name,
        cl.name AS college_name

      FROM applications a

      LEFT JOIN courses c
        ON c.id = a.course_id

      LEFT JOIN colleges cl
        ON cl.id = a.college_id

      ORDER BY a.created_at DESC, a.id DESC
      LIMIT 10
    `),
  ]);

  return {
    generatedAt: new Date().toISOString(),

    applications: {
      total: toNumber(applicationStatistics?.total),
      draft: toNumber(applicationStatistics?.draft),
      submitted: toNumber(applicationStatistics?.submitted),
      underReview: toNumber(applicationStatistics?.under_review),
      approved: toNumber(applicationStatistics?.approved),
      rejected: toNumber(applicationStatistics?.rejected),
      withdrawn: toNumber(applicationStatistics?.withdrawn),
      last30Days: toNumber(applicationStatistics?.last30Days),

      byStatus: statusDistribution.map((item) => ({
        status: item.status,
        total: toNumber(item.total),
      })),
    },

    courses: {
      active: toNumber(courseStatistics?.total),
    },

    colleges: {
      active: toNumber(collegeStatistics?.total),
    },

    recentApplications,
  };
}

/* -------------------------------------------------------------------------- */
/* 06. APPLICATION LISTING                                                    */
/* -------------------------------------------------------------------------- */

/**
 * List admission applications.
 *
 * Supported filters:
 * - search
 * - status
 * - userId
 * - courseId
 * - collegeId
 * - dateFrom
 * - dateTo
 * - sort
 * - page
 * - limit
 */
async function listApplications(query = {}) {
  const pagination = normalizePagination(query);

  const search = normalizeSearch(query.search);
  const status = normalizeStatus(query.status);

  const userId = positiveInteger(query.userId);
  const courseId = positiveInteger(query.courseId);
  const collegeId = positiveInteger(query.collegeId);

  const dateFrom = normalizeDate(query.dateFrom);
  const dateTo = normalizeDate(query.dateTo);

  const orderBy = normalizeSort(query.sort);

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

  if (search) {
    where.sql += `
      AND (
        a.application_number LIKE ?
        OR a.applicant_name LIKE ?
        OR a.applicant_email LIKE ?
        OR a.applicant_phone LIKE ?
      )
    `;

    where.params.push(
      search,
      search,
      search,
      search
    );
  }

  if (status) {
    where.sql += ' AND a.status = ?';
    where.params.push(status);
  }

  if (userId) {
    where.sql += ' AND a.user_id = ?';
    where.params.push(userId);
  }

  if (courseId) {
    where.sql += ' AND a.course_id = ?';
    where.params.push(courseId);
  }

  if (collegeId) {
    where.sql += ' AND a.college_id = ?';
    where.params.push(collegeId);
  }

  if (dateFrom) {
    where.sql += ' AND a.created_at >= ?';
    where.params.push(dateFrom);
  }

  if (dateTo) {
    where.sql += ' AND a.created_at <= ?';
    where.params.push(dateTo);
  }

  return paginatedQuery({
    select: `
      SELECT
        a.id,
        a.public_id,
        a.application_number,
        a.user_id,
        a.course_id,
        a.college_id,
        a.applicant_name,
        a.applicant_email,
        a.applicant_phone,
        a.status,
        a.notes,
        a.submitted_at,
        a.reviewed_at,
        a.reviewed_by,
        a.created_at,
        a.updated_at,

        c.name AS course_name,
        c.slug AS course_slug,
        c.category AS course_category,

        cl.name AS college_name,
        cl.slug AS college_slug,
        cl.city AS college_city,
        cl.state AS college_state

      FROM applications a

      LEFT JOIN courses c
        ON c.id = a.course_id

      LEFT JOIN colleges cl
        ON cl.id = a.college_id
    `,

    count: `
      SELECT COUNT(*) AS total
      FROM applications a
    `,

    where,
    orderBy,
    pagination,
  });
}

/* -------------------------------------------------------------------------- */
/* 07. APPLICATION RETRIEVAL                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Find an application by internal database ID.
 */
async function findApplicationById(id) {
  const applicationId = positiveInteger(id);

  if (!applicationId) {
    return null;
  }

  return queryOne(`
    SELECT
      a.id,
      a.public_id,
      a.application_number,
      a.user_id,
      a.course_id,
      a.college_id,
      a.applicant_name,
      a.applicant_email,
      a.applicant_phone,
      a.status,
      a.notes,
      a.submitted_at,
      a.reviewed_at,
      a.reviewed_by,
      a.created_at,
      a.updated_at,

      c.name AS course_name,
      c.slug AS course_slug,
      c.category AS course_category,
      c.eligibility AS course_eligibility,

      cl.name AS college_name,
      cl.slug AS college_slug,
      cl.city AS college_city,
      cl.state AS college_state,
      cl.country AS college_country,

      u.name AS reviewer_name

    FROM applications a

    LEFT JOIN courses c
      ON c.id = a.course_id

    LEFT JOIN colleges cl
      ON cl.id = a.college_id

    LEFT JOIN users u
      ON u.id = a.reviewed_by

    WHERE a.id = ?
    LIMIT 1
  `, [applicationId]);
}

/**
 * Find an application using its public UUID.
 */
async function findApplicationByPublicId(publicId) {
  const id = normalizeString(publicId, 36);

  if (
    !id ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
  ) {
    return null;
  }

  return queryOne(`
    SELECT
      a.id,
      a.public_id,
      a.application_number,
      a.user_id,
      a.course_id,
      a.college_id,
      a.applicant_name,
      a.applicant_email,
      a.applicant_phone,
      a.status,
      a.notes,
      a.submitted_at,
      a.reviewed_at,
      a.reviewed_by,
      a.created_at,
      a.updated_at,

      c.name AS course_name,
      cl.name AS college_name

    FROM applications a

    LEFT JOIN courses c
      ON c.id = a.course_id

    LEFT JOIN colleges cl
      ON cl.id = a.college_id

    WHERE a.public_id = ?
    LIMIT 1
  `, [id]);
}

/**
 * Retrieve applications belonging to a user.
 */
async function listApplicationsByUserId(userId, query = {}) {
  const id = positiveInteger(userId);

  if (!id) {
    return {
      items: [],
      pagination: buildPagination(1, DEFAULT_LIMIT, 0),
    };
  }

  return listApplications({
    ...query,
    userId: id,
  });
}

/* -------------------------------------------------------------------------- */
/* 08. APPLICATION STATUS MANAGEMENT                                          */
/* -------------------------------------------------------------------------- */

/**
 * Update application status.
 *
 * The controller/service must enforce administrative authorization.
 *
 * The reviewer ID must be supplied by authenticated server-side context,
 * never trusted directly from an unverified request body.
 */
async function updateApplicationStatus(
  id,
  status,
  reviewerId,
  options = {}
) {
  const applicationId = positiveInteger(id);
  const actorId = positiveInteger(reviewerId);

  if (!applicationId) {
    return null;
  }

  if (!actorId) {
    const error = new TypeError(
      'A valid authenticated reviewer ID is required.'
    );

    error.code = 'INVALID_REVIEWER_ID';

    throw error;
  }

  const nextStatus = normalizeStatus(status);

  if (!nextStatus) {
    const error = new TypeError(
      'Application status is required.'
    );

    error.code = 'APPLICATION_STATUS_REQUIRED';

    throw error;
  }

  const existing = await findApplicationById(applicationId);

  if (!existing) {
    return null;
  }

  if (
    existing.status === 'approved' ||
    existing.status === 'rejected' ||
    existing.status === 'withdrawn'
  ) {
    const error = new Error(
      'A terminal application status cannot be changed through this operation.'
    );

    error.code = 'APPLICATION_STATUS_FINAL';

    throw error;
  }

  const notes = normalizeString(options.notes, 5000);

  await execute(`
    UPDATE applications
    SET
      status = ?,
      reviewed_at = CURRENT_TIMESTAMP(3),
      reviewed_by = ?,
      notes = COALESCE(?, notes),
      updated_at = CURRENT_TIMESTAMP(3)
    WHERE id = ?
  `, [
    nextStatus,
    actorId,
    notes,
    applicationId,
  ]);

  return findApplicationById(applicationId);
}

/* -------------------------------------------------------------------------- */
/* 09. COURSE DISCOVERY                                                       */
/* -------------------------------------------------------------------------- */

/**
 * List active courses available for admission.
 *
 * Supported filters:
 * - search
 * - category
 * - qualificationLevel
 */
async function listCourses(query = {}) {
  const pagination = normalizePagination(query);

  const search = normalizeSearch(query.search);
  const category = normalizeString(query.category, 100);
  const qualificationLevel = normalizeString(
    query.qualificationLevel,
    100
  );

  const where = {
    sql: 'WHERE is_active = TRUE',
    params: [],
  };

  if (search) {
    where.sql += `
      AND (
        name LIKE ?
        OR slug LIKE ?
        OR code LIKE ?
      )
    `;

    where.params.push(search, search, search);
  }

  if (category) {
    where.sql += ' AND category = ?';
    where.params.push(category);
  }

  if (qualificationLevel) {
    where.sql += ' AND qualification_level = ?';
    where.params.push(qualificationLevel);
  }

  return paginatedQuery({
    select: `
      SELECT
        id,
        public_id,
        name,
        slug,
        code,
        category,
        qualification_level,
        description,
        duration_months,
        eligibility,
        entrance_exam,
        is_active,
        created_at,
        updated_at
      FROM courses
    `,

    count: `
      SELECT COUNT(*) AS total
      FROM courses
    `,

    where,
    orderBy: 'name ASC, id ASC',
    pagination,
  });
}

/**
 * Find one active course by ID.
 */
async function findCourseById(id) {
  const courseId = positiveInteger(id);

  if (!courseId) {
    return null;
  }

  return queryOne(`
    SELECT
      id,
      public_id,
      name,
      slug,
      code,
      category,
      qualification_level,
      description,
      duration_months,
      eligibility,
      entrance_exam,
      is_active,
      created_at,
      updated_at
    FROM courses
    WHERE id = ?
      AND is_active = TRUE
    LIMIT 1
  `, [courseId]);
}

/* -------------------------------------------------------------------------- */
/* 10. COLLEGE DISCOVERY                                                      */
/* -------------------------------------------------------------------------- */

/**
 * List active colleges.
 *
 * Supported filters:
 * - search
 * - country
 * - state
 * - city
 * - universityId
 */
async function listColleges(query = {}) {
  const pagination = normalizePagination(query);

  const search = normalizeSearch(query.search);

  const country = normalizeString(query.country, 100);
  const state = normalizeString(query.state, 120);
  const city = normalizeString(query.city, 120);

  const universityId = positiveInteger(
    query.universityId
  );

  const where = {
    sql: 'WHERE cl.is_active = TRUE',
    params: [],
  };

  if (search) {
    where.sql += `
      AND (
        cl.name LIKE ?
        OR cl.slug LIKE ?
        OR cl.city LIKE ?
        OR cl.state LIKE ?
      )
    `;

    where.params.push(
      search,
      search,
      search,
      search
    );
  }

  if (country) {
    where.sql += ' AND cl.country = ?';
    where.params.push(country);
  }

  if (state) {
    where.sql += ' AND cl.state = ?';
    where.params.push(state);
  }

  if (city) {
    where.sql += ' AND cl.city = ?';
    where.params.push(city);
  }

  if (universityId) {
    where.sql += ' AND cl.university_id = ?';
    where.params.push(universityId);
  }

  return paginatedQuery({
    select: `
      SELECT
        cl.id,
        cl.public_id,
        cl.university_id,
        cl.name,
        cl.slug,
        cl.college_type,
        cl.country,
        cl.state,
        cl.city,
        cl.address,
        cl.pincode,
        cl.website,
        cl.affiliation_details,
        cl.description,
        cl.is_active,
        cl.created_at,
        cl.updated_at,

        un.name AS university_name

      FROM colleges cl

      LEFT JOIN universities un
        ON un.id = cl.university_id
    `,

    count: `
      SELECT COUNT(*) AS total
      FROM colleges cl
    `,

    where,
    orderBy: 'cl.name ASC, cl.id ASC',
    pagination,
  });
}

/**
 * Find an active college by ID.
 */
async function findCollegeById(id) {
  const collegeId = positiveInteger(id);

  if (!collegeId) {
    return null;
  }

  return queryOne(`
    SELECT
      cl.id,
      cl.public_id,
      cl.university_id,
      cl.name,
      cl.slug,
      cl.college_type,
      cl.country,
      cl.state,
      cl.city,
      cl.address,
      cl.pincode,
      cl.website,
      cl.affiliation_details,
      cl.description,
      cl.is_active,
      cl.created_at,
      cl.updated_at,

      un.name AS university_name,
      un.university_type

    FROM colleges cl

    LEFT JOIN universities un
      ON un.id = cl.university_id

    WHERE cl.id = ?
      AND cl.is_active = TRUE
    LIMIT 1
  `, [collegeId]);
}

/* -------------------------------------------------------------------------- */
/* 11. UNIVERSITY DISCOVERY                                                   */
/* -------------------------------------------------------------------------- */

/**
 * List active universities.
 *
 * Supported filters:
 * - search
 * - country
 * - state
 * - city
 */
async function listUniversities(query = {}) {
  const pagination = normalizePagination(query);

  const search = normalizeSearch(query.search);

  const country = normalizeString(query.country, 100);
  const state = normalizeString(query.state, 120);
  const city = normalizeString(query.city, 120);

  const where = {
    sql: 'WHERE is_active = TRUE',
    params: [],
  };

  if (search) {
    where.sql += `
      AND (
        name LIKE ?
        OR slug LIKE ?
        OR city LIKE ?
        OR state LIKE ?
      )
    `;

    where.params.push(
      search,
      search,
      search,
      search
    );
  }

  if (country) {
    where.sql += ' AND country = ?';
    where.params.push(country);
  }

  if (state) {
    where.sql += ' AND state = ?';
    where.params.push(state);
  }

  if (city) {
    where.sql += ' AND city = ?';
    where.params.push(city);
  }

  return paginatedQuery({
    select: `
      SELECT
        id,
        public_id,
        name,
        slug,
        university_type,
        country,
        state,
        city,
        website,
        recognition_details,
        description,
        is_active,
        created_at,
        updated_at
      FROM universities
    `,

    count: `
      SELECT COUNT(*) AS total
      FROM universities
    `,

    where,
    orderBy: 'name ASC, id ASC',
    pagination,
  });
}

/* -------------------------------------------------------------------------- */
/* 12. REPOSITORY EXPORTS                                                     */
/* -------------------------------------------------------------------------- */

const admissionRepository = Object.freeze({

  // Dashboard.
  overview,

  // Applications.
  listApplications,
  findApplicationById,
  findApplicationByPublicId,
  listApplicationsByUserId,
  updateApplicationStatus,

  // Courses.
  listCourses,
  findCourseById,

  // Colleges.
  listColleges,
  findCollegeById,

  // Universities.
  listUniversities,
});

module.exports = admissionRepository;

/* =============================================================================
 * END OF ADMISSION REPOSITORY
 * ============================================================================= */
