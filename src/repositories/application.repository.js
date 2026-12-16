'use strict';

const databaseModule = require('../config/database');

const db =
  databaseModule.default ||
  databaseModule.pool ||
  databaseModule.db ||
  databaseModule;

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_OFFSET = 100000;

const APPLICATION_STATUSES = Object.freeze([
  'draft',
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'withdrawn',
]);

const SORT_COLUMNS = Object.freeze({
  created_at: 'a.created_at',
  updated_at: 'a.updated_at',
  submitted_at: 'a.submitted_at',
  application_number: 'a.application_number',
  applicant_name: 'a.applicant_name',
  status: 'a.status',
});

function toPositiveInteger(value, fallback) {
  const number = Number.parseInt(value, 10);

  return Number.isSafeInteger(number) && number > 0
    ? number
    : fallback;
}

function normalizePagination(options = {}) {
  const limit = Math.min(
    toPositiveInteger(options.limit, DEFAULT_LIMIT),
    MAX_LIMIT,
  );

  const offset = Math.min(
    Math.max(Number.parseInt(options.offset, 10) || 0, 0),
    MAX_OFFSET,
  );

  return { limit, offset };
}

function normalizeString(value, maxLength = 255) {
  if (value === undefined || value === null) {
    return null;
  }

  const normalized = String(value).trim();

  return normalized
    ? normalized.slice(0, maxLength)
    : null;
}

function normalizeStatus(status) {
  const value = normalizeString(status, 40);

  if (!value) {
    return null;
  }

  if (!APPLICATION_STATUSES.includes(value)) {
    throw new TypeError(`Invalid application status: ${value}`);
  }

  return value;
}

function normalizeSort(options = {}) {
  const requestedColumn = normalizeString(options.sortBy, 40);
  const column = SORT_COLUMNS[requestedColumn]
    ? requestedColumn
    : 'created_at';

  const direction =
    String(options.sortOrder || 'DESC').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  return {
    column: SORT_COLUMNS[column],
    direction,
  };
}

function isValidId(value) {
  return (
    (typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value > 0) ||
    (typeof value === 'string' &&
      /^[1-9]\d*$/.test(value.trim()))
  );
}

function assertId(value, fieldName = 'id') {
  if (!isValidId(value)) {
    throw new TypeError(`Invalid ${fieldName}`);
  }

  return Number(value);
}

function isValidUuid(value) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value.trim(),
    )
  );
}

function assertUuid(value, fieldName = 'publicId') {
  if (!isValidUuid(value)) {
    throw new TypeError(`Invalid ${fieldName}`);
  }

  return value.trim();
}

async function execute(sql, params = []) {
  if (!db || typeof db.query !== 'function') {
    throw new Error(
      'Database adapter must expose a query(sql, params) method.',
    );
  }

  return db.query(sql, params);
}

async function queryRows(sql, params = []) {
  const result = await execute(sql, params);

  if (Array.isArray(result)) {
    if (Array.isArray(result[0])) {
      return result[0];
    }

    return result;
  }

  if (result && Array.isArray(result.rows)) {
    return result.rows;
  }

  return [];
}

async function queryOne(sql, params = []) {
  const rows = await queryRows(sql, params);
  return rows[0] || null;
}

async function queryCount(sql, params = []) {
  const row = await queryOne(sql, params);
  return Number(row?.total || 0);
}

/**
 * Dashboard overview.
 */
async function overview() {
  const row = await queryOne(
    `
      SELECT
        COUNT(*) AS total_applications,
        SUM(status = 'draft') AS draft_applications,
        SUM(status = 'submitted') AS submitted_applications,
        SUM(status = 'under_review') AS under_review_applications,
        SUM(status = 'approved') AS approved_applications,
        SUM(status = 'rejected') AS rejected_applications,
        SUM(status = 'withdrawn') AS withdrawn_applications
      FROM applications
    `,
  );

  return {
    total: Number(row?.total_applications || 0),
    draft: Number(row?.draft_applications || 0),
    submitted: Number(row?.submitted_applications || 0),
    underReview: Number(row?.under_review_applications || 0),
    approved: Number(row?.approved_applications || 0),
    rejected: Number(row?.rejected_applications || 0),
    withdrawn: Number(row?.withdrawn_applications || 0),
  };
}

/**
 * List applications with optional filters.
 */
async function listApplications(options = {}) {
  const { limit, offset } = normalizePagination(options);
  const { column, direction } = normalizeSort(options);

  const conditions = [];
  const params = [];

  const status = normalizeStatus(options.status);

  if (status) {
    conditions.push('a.status = ?');
    params.push(status);
  }

  const userId = options.userId
    ? assertId(options.userId, 'userId')
    : null;

  if (userId) {
    conditions.push('a.user_id = ?');
    params.push(userId);
  }

  const courseId = options.courseId
    ? assertId(options.courseId, 'courseId')
    : null;

  if (courseId) {
    conditions.push('a.course_id = ?');
    params.push(courseId);
  }

  const collegeId = options.collegeId
    ? assertId(options.collegeId, 'collegeId')
    : null;

  if (collegeId) {
    conditions.push('a.college_id = ?');
    params.push(collegeId);
  }

  const search = normalizeString(options.search, 150);

  if (search) {
    conditions.push(`
      (
        a.application_number LIKE ?
        OR a.applicant_name LIKE ?
        OR a.applicant_email LIKE ?
        OR a.applicant_phone LIKE ?
      )
    `);

    const searchValue = `%${search}%`;

    params.push(
      searchValue,
      searchValue,
      searchValue,
      searchValue,
    );
  }

  if (options.fromDate) {
    conditions.push('a.created_at >= ?');
    params.push(options.fromDate);
  }

  if (options.toDate) {
    conditions.push('a.created_at <= ?');
    params.push(options.toDate);
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(' AND ')}`
    : '';

  const count = await queryCount(
    `
      SELECT COUNT(*) AS total
      FROM applications a
      ${whereClause}
    `,
    params,
  );

  const rows = await queryRows(
    `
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
        cl.name AS college_name,
        cl.city AS college_city,
        cl.state AS college_state
      FROM applications a
      LEFT JOIN courses c
        ON c.id = a.course_id
      LEFT JOIN colleges cl
        ON cl.id = a.college_id
      ${whereClause}
      ORDER BY ${column} ${direction}
      LIMIT ? OFFSET ?
    `,
    [...params, limit, offset],
  );

  return {
    rows,
    pagination: {
      total: count,
      limit,
      offset,
      hasMore: offset + rows.length < count,
    },
  };
}

/**
 * Find an application by internal database ID.
 */
async function findApplicationById(id) {
  const applicationId = assertId(id);

  return queryOne(
    `
      SELECT
        a.*,
        c.name AS course_name,
        c.slug AS course_slug,
        c.category AS course_category,
        cl.name AS college_name,
        cl.city AS college_city,
        cl.state AS college_state,
        u.name AS university_name
      FROM applications a
      LEFT JOIN courses c
        ON c.id = a.course_id
      LEFT JOIN colleges cl
        ON cl.id = a.college_id
      LEFT JOIN universities u
        ON u.id = cl.university_id
      WHERE a.id = ?
      LIMIT 1
    `,
    [applicationId],
  );
}

/**
 * Find an application using its public UUID.
 */
async function findApplicationByPublicId(publicId) {
  const value = assertUuid(publicId);

  return queryOne(
    `
      SELECT
        a.*,
        c.name AS course_name,
        c.slug AS course_slug,
        cl.name AS college_name,
        cl.city AS college_city,
        cl.state AS college_state
      FROM applications a
      LEFT JOIN courses c
        ON c.id = a.course_id
      LEFT JOIN colleges cl
        ON cl.id = a.college_id
      WHERE a.public_id = ?
      LIMIT 1
    `,
    [value],
  );
}

/**
 * Find an application by application number.
 */
async function findApplicationByNumber(applicationNumber) {
  const value = normalizeString(applicationNumber, 100);

  if (!value) {
    throw new TypeError('Invalid applicationNumber');
  }

  return queryOne(
    `
      SELECT *
      FROM applications
      WHERE application_number = ?
      LIMIT 1
    `,
    [value],
  );
}

/**
 * List applications belonging to a user.
 */
async function listApplicationsByUserId(userId, options = {}) {
  return listApplications({
    ...options,
    userId: assertId(userId, 'userId'),
  });
}

/**
 * Find an application belonging to a specific user.
 */
async function findUserApplication(userId, applicationId) {
  return queryOne(
    `
      SELECT *
      FROM applications
      WHERE user_id = ?
        AND id = ?
      LIMIT 1
    `,
    [
      assertId(userId, 'userId'),
      assertId(applicationId, 'applicationId'),
    ],
  );
}

/**
 * Create a new application.
 *
 * The caller must provide application_number and applicant details.
 */
async function createApplication(data = {}) {
  const applicationNumber = normalizeString(
    data.applicationNumber,
    100,
  );

  const applicantName = normalizeString(data.applicantName, 150);
  const applicantEmail = normalizeString(data.applicantEmail, 190);
  const applicantPhone = normalizeString(data.applicantPhone, 30);

  if (!applicationNumber) {
    throw new TypeError('applicationNumber is required');
  }

  if (!applicantName) {
    throw new TypeError('applicantName is required');
  }

  if (!applicantEmail) {
    throw new TypeError('applicantEmail is required');
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicantEmail)) {
    throw new TypeError('Invalid applicantEmail');
  }

  const userId = assertId(data.userId, 'userId');

  const courseId = data.courseId
    ? assertId(data.courseId, 'courseId')
    : null;

  const collegeId = data.collegeId
    ? assertId(data.collegeId, 'collegeId')
    : null;

  const status = normalizeStatus(data.status || 'draft');

  if (status !== 'draft') {
    throw new TypeError(
      'New applications must be created with draft status.',
    );
  }

  const notes = normalizeString(data.notes, 5000);

  const result = await execute(
    `
      INSERT INTO applications (
        application_number,
        user_id,
        course_id,
        college_id,
        applicant_name,
        applicant_email,
        applicant_phone,
        status,
        notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      applicationNumber,
      userId,
      courseId,
      collegeId,
      applicantName,
      applicantEmail,
      applicantPhone,
      status,
      notes,
    ],
  );

  const insertId =
    result?.insertId ??
    result?.[0]?.insertId;

  if (!insertId) {
    return null;
  }

  return findApplicationById(insertId);
}

/**
 * Update permitted applicant-facing application fields.
 *
 * Status changes must use updateApplicationStatus().
 */
async function updateApplication(id, data = {}) {
  const applicationId = assertId(id);

  const allowedFields = {
    applicantName: {
      column: 'applicant_name',
      maxLength: 150,
    },
    applicantEmail: {
      column: 'applicant_email',
      maxLength: 190,
    },
    applicantPhone: {
      column: 'applicant_phone',
      maxLength: 30,
    },
    courseId: {
      column: 'course_id',
      id: true,
    },
    collegeId: {
      column: 'college_id',
      id: true,
    },
    notes: {
      column: 'notes',
      maxLength: 5000,
    },
  };

  const assignments = [];
  const params = [];

  for (const [key, config] of Object.entries(allowedFields)) {
    if (!Object.prototype.hasOwnProperty.call(data, key)) {
      continue;
    }

    let value = data[key];

    if (config.id) {
      value = value === null || value === ''
        ? null
        : assertId(value, key);
    } else {
      value = normalizeString(value, config.maxLength);

      if (
        key !== 'notes' &&
        value === null
      ) {
        throw new TypeError(`${key} cannot be empty`);
      }
    }

    if (key === 'applicantEmail' && value) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        throw new TypeError('Invalid applicantEmail');
      }
    }

    assignments.push(`${config.column} = ?`);
    params.push(value);
  }

  if (assignments.length === 0) {
    return findApplicationById(applicationId);
  }

  assignments.push('updated_at = CURRENT_TIMESTAMP');

  await execute(
    `
      UPDATE applications
      SET ${assignments.join(', ')}
      WHERE id = ?
    `,
    [...params, applicationId],
  );

  return findApplicationById(applicationId);
}

/**
 * Update application workflow status.
 *
 * Audit logging and authorization should be handled by the service layer.
 */
async function updateApplicationStatus(
  id,
  status,
  options = {},
) {
  const applicationId = assertId(id);
  const nextStatus = normalizeStatus(status);

  if (!nextStatus) {
    throw new TypeError('status is required');
  }

  const current = await queryOne(
    `
      SELECT id, status
      FROM applications
      WHERE id = ?
      LIMIT 1
    `,
    [applicationId],
  );

  if (!current) {
    return null;
  }

  const finalStatuses = ['approved', 'rejected', 'withdrawn'];

  if (finalStatuses.includes(current.status)) {
    throw new Error(
      `Application cannot be changed from final status "${current.status}".`,
    );
  }

  const reviewedBy = options.reviewedBy
    ? assertId(options.reviewedBy, 'reviewedBy')
    : null;

  const notes = Object.prototype.hasOwnProperty.call(options, 'notes')
    ? normalizeString(options.notes, 5000)
    : undefined;

  const assignments = [
    'status = ?',
    'updated_at = CURRENT_TIMESTAMP',
  ];

  const params = [nextStatus];

  if (nextStatus === 'submitted' && !current.status.includes('submitted')) {
    assignments.push(
      'submitted_at = COALESCE(submitted_at, CURRENT_TIMESTAMP)',
    );
  }

  if (
    ['under_review', 'approved', 'rejected'].includes(nextStatus)
  ) {
    assignments.push('reviewed_at = CURRENT_TIMESTAMP');
    assignments.push('reviewed_by = ?');
    params.push(reviewedBy);
  }

  if (notes !== undefined) {
    assignments.push('notes = ?');
    params.push(notes);
  }

  params.push(applicationId);

  await execute(
    `
      UPDATE applications
      SET ${assignments.join(', ')}
      WHERE id = ?
    `,
    params,
  );

  return findApplicationById(applicationId);
}

/**
 * Delete an application only while it is a draft.
 */
async function deleteDraftApplication(id, userId = null) {
  const applicationId = assertId(id);

  const conditions = [
    'id = ?',
    "status = 'draft'",
  ];

  const params = [applicationId];

  if (userId !== null) {
    conditions.push('user_id = ?');
    params.push(assertId(userId, 'userId'));
  }

  const result = await execute(
    `
      DELETE FROM applications
      WHERE ${conditions.join(' AND ')}
    `,
    params,
  );

  const metadata = result?.[0] || result;

  return Number(metadata?.affectedRows || 0) > 0;
}

/**
 * List available courses for application selection.
 */
async function listCourses(options = {}) {
  const { limit, offset } = normalizePagination(options);
  const search = normalizeString(options.search, 150);

  const conditions = ['c.is_active = 1'];
  const params = [];

  if (search) {
    conditions.push(
      '(c.name LIKE ? OR c.code LIKE ? OR c.category LIKE ?)',
    );

    const value = `%${search}%`;
    params.push(value, value, value);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const total = await queryCount(
    `
      SELECT COUNT(*) AS total
      FROM courses c
      ${whereClause}
    `,
    params,
  );

  const rows = await queryRows(
    `
      SELECT
        c.id,
        c.public_id,
        c.name,
        c.slug,
        c.code,
        c.category,
        c.qualification_level,
        c.description,
        c.duration_months,
        c.eligibility,
        c.entrance_exam
      FROM courses c
      ${whereClause}
      ORDER BY c.name ASC
      LIMIT ? OFFSET ?
    `,
    [...params, limit, offset],
  );

  return {
    rows,
    pagination: {
      total,
      limit,
      offset,
      hasMore: offset + rows.length < total,
    },
  };
}

/**
 * List active colleges, optionally filtered by university.
 */
async function listColleges(options = {}) {
  const { limit, offset } = normalizePagination(options);
  const conditions = ['cl.is_active = 1'];
  const params = [];

  if (options.universityId) {
    conditions.push('cl.university_id = ?');
    params.push(
      assertId(options.universityId, 'universityId'),
    );
  }

  const search = normalizeString(options.search, 150);

  if (search) {
    conditions.push(
      '(cl.name LIKE ? OR cl.city LIKE ? OR cl.state LIKE ?)',
    );

    const value = `%${search}%`;
    params.push(value, value, value);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const total = await queryCount(
    `
      SELECT COUNT(*) AS total
      FROM colleges cl
      ${whereClause}
    `,
    params,
  );

  const rows = await queryRows(
    `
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
        u.name AS university_name
      FROM colleges cl
      LEFT JOIN universities u
        ON u.id = cl.university_id
      ${whereClause}
      ORDER BY cl.name ASC
      LIMIT ? OFFSET ?
    `,
    [...params, limit, offset],
  );

  return {
    rows,
    pagination: {
      total,
      limit,
      offset,
      hasMore: offset + rows.length < total,
    },
  };
}

module.exports = Object.freeze({
  APPLICATION_STATUSES,

  overview,

  listApplications,
  findApplicationById,
  findApplicationByPublicId,
  findApplicationByNumber,
  listApplicationsByUserId,
  findUserApplication,

  createApplication,
  updateApplication,
  updateApplicationStatus,
  deleteDraftApplication,

  listCourses,
  listColleges,
});
