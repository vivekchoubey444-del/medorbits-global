'use strict';

/**
 * =============================================================================
 * MEDORBITS -- AUDIT LOG CONTROLLER
 * =============================================================================
 *
 * File: src/controllers/audit-log.controller.js
 * Version: 1.0.0
 *
 * Responsibilities:
 *   - Retrieve audit log records.
 *   - Support pagination and filtering.
 *   - Retrieve individual audit records.
 *   - Validate query parameters.
 *   - Prevent sensitive information exposure.
 *
 * Security:
 *   - Read-only controller.
 *   - Administrative authorization must be enforced by route middleware.
 *   - No audit record creation, modification, or deletion through this API.
 *   - Never expose passwords, tokens, credentials, or session secrets.
 *
 * Architecture:
 *   Route
 *     |
 *     v
 *   Authentication / Authorization Middleware
 *     |
 *     v
 *   Audit Log Controller
 *     |
 *     v
 *   Audit Log Repository
 *
 * NOTE:
 *   This implementation assumes CommonJS modules within the src directory.
 *   The repository methods must match the contracts documented below.
 * =============================================================================
 */

const HTTP_STATUS = Object.freeze({
  OK: 200,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  INTERNAL_SERVER_ERROR: 500,
});

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

const ALLOWED_SORT_FIELDS = Object.freeze([
  'created_at',
  'action',
  'event_type',
]);

const ALLOWED_SORT_ORDERS = Object.freeze([
  'asc',
  'desc',
]);

const ALLOWED_FILTERS = Object.freeze([
  'action',
  'event_type',
  'actor_id',
  'resource_type',
  'resource_id',
  'status',
]);

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'setcookie',
  'secret',
  'clientsecret',
  'apikey',
  'privatekey',
  'credential',
  'credentials',
  'sessiontoken',
  'otp',
  'cvv',
  'cvc',
  'cardnumber',
  'accountnumber',
]);

const MAX_FILTER_LENGTH = 150;
const MAX_ID_LENGTH = 128;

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
 * Validate a non-empty identifier.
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
    identifier.length > MAX_ID_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(identifier)
  ) {
    return null;
  }

  return identifier;
}

/**
 * Parse a positive integer query parameter.
 *
 * @param {unknown} value
 * @param {number} fallback
 * @param {number} maximum
 * @returns {number|null}
 */
function parsePositiveInteger(value, fallback, maximum = Number.MAX_SAFE_INTEGER) {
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
 * Normalize a filter value.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
function normalizeFilter(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();

  if (
    !normalized ||
    normalized.length > MAX_FILTER_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(normalized)
  ) {
    return null;
  }

  return normalized;
}

/**
 * Convert an object key into a normalized comparison value.
 *
 * @param {string} key
 * @returns {string}
 */
function normalizeKey(key) {
  return key.replace(/[^a-z0-9]/gi, '').toLowerCase();
}

/**
 * Recursively remove sensitive values from returned metadata.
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

  const sanitized = {};

  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(normalizeKey(key))) {
      sanitized[key] = '[REDACTED]';
      continue;
    }

    sanitized[key] = redactSensitiveData(
      item,
      depth + 1
    );
  }

  return sanitized;
}

/**
 * Sanitize an audit record before returning it.
 *
 * The repository should already select only permitted database columns.
 *
 * @param {object} record
 * @returns {object}
 */
function sanitizeAuditRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return null;
  }

  const sanitized = redactSensitiveData(record);

  return {
    ...sanitized,
    metadata: sanitized.metadata
      ? redactSensitiveData(sanitized.metadata)
      : sanitized.metadata,
  };
}

/**
 * Build validated repository filters.
 *
 * Unknown query parameters are ignored.
 *
 * @param {object} query
 * @returns {{filters: object, error: string|null}}
 */
function buildFilters(query = {}) {
  const filters = {};

  for (const field of ALLOWED_FILTERS) {
    if (query[field] === undefined) {
      continue;
    }

    const value = normalizeFilter(query[field]);

    if (value === null) {
      return {
        filters: {},
        error: `Invalid ${field} filter.`,
      };
    }

    filters[field] = value;
  }

  return {
    filters,
    error: null,
  };
}

/**
 * Create audit log controller.
 *
 * Required repository contract:
 *
 * auditLogRepository.findMany({
 *   filters,
 *   page,
 *   limit,
 *   offset,
 *   sortBy,
 *   sortOrder
 * })
 *
 * Returns:
 * {
 *   records: [],
 *   total: number
 * }
 *
 * auditLogRepository.findById(id)
 *
 * Returns an audit record or null.
 *
 * @param {object} dependencies
 * @param {object} dependencies.auditLogRepository
 * @param {object} [dependencies.logger]
 * @returns {object}
 */
function createAuditLogController({
  auditLogRepository,
  logger = console,
} = {}) {
  if (
    !auditLogRepository ||
    typeof auditLogRepository.findMany !== 'function' ||
    typeof auditLogRepository.findById !== 'function'
  ) {
    throw new TypeError(
      'An auditLogRepository with findMany() and findById() is required.'
    );
  }

  /**
   * GET /api/audit-logs
   *
   * Retrieve paginated audit records.
   *
   * Administrative authorization must be applied by route middleware.
   *
   * @param {object} req
   * @param {object} res
   * @param {function} next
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
          `Page must be positive and limit must be between 1 and ${MAX_LIMIT}.`
        );
      }

      const sortBy = req.query?.sortBy ?? 'created_at';

      if (
        typeof sortBy !== 'string' ||
        !ALLOWED_SORT_FIELDS.includes(sortBy)
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_SORT_FIELD',
          'Invalid audit log sort field.'
        );
      }

      const sortOrder = String(
        req.query?.sortOrder ?? 'desc'
      ).toLowerCase();

      if (!ALLOWED_SORT_ORDERS.includes(sortOrder)) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_SORT_ORDER',
          'Sort order must be asc or desc.'
        );
      }

      const { filters, error } = buildFilters(
        req.query ?? {}
      );

      if (error) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_FILTER',
          error
        );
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

      const result = await auditLogRepository.findMany({
        filters,
        page,
        limit,
        offset,
        sortBy,
        sortOrder,
      });

      if (
        !result ||
        !Array.isArray(result.records) ||
        !Number.isSafeInteger(result.total) ||
        result.total < 0
      ) {
        throw new TypeError(
          'Audit log repository returned an invalid result.'
        );
      }

      const records = result.records.map(
        sanitizeAuditRecord
      );

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'AUDIT_LOGS_RETRIEVED',
        'Audit logs retrieved successfully.',
        {
          records,
          pagination: {
            page,
            limit,
            total: result.total,
            totalPages: Math.ceil(result.total / limit),
            hasNextPage: page * limit < result.total,
            hasPreviousPage: page > 1,
          },
        }
      );
    } catch (error) {
      logger.error?.('[AuditLog] List operation failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      if (typeof next === 'function') {
        return next(error);
      }

      return sendResponse(
        res,
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        'AUDIT_LOG_RETRIEVAL_FAILED',
        'Unable to retrieve audit logs.'
      );
    }
  }

  /**
   * GET /api/audit-logs/:id
   *
   * Retrieve one audit record.
   *
   * @param {object} req
   * @param {object} res
   * @param {function} next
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
          'INVALID_AUDIT_LOG_ID',
          'A valid audit log identifier is required.'
        );
      }

      const record = await auditLogRepository.findById(id);

      if (!record) {
        return sendResponse(
          res,
          HTTP_STATUS.NOT_FOUND,
          'AUDIT_LOG_NOT_FOUND',
          'Audit log record was not found.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'AUDIT_LOG_RETRIEVED',
        'Audit log retrieved successfully.',
        {
          record: sanitizeAuditRecord(record),
        }
      );
    } catch (error) {
      logger.error?.('[AuditLog] Detail operation failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      if (typeof next === 'function') {
        return next(error);
      }

      return sendResponse(
        res,
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        'AUDIT_LOG_RETRIEVAL_FAILED',
        'Unable to retrieve audit log.'
      );
    }
  }

  return Object.freeze({
    list,
    getById,
  });
}

module.exports = {
  HTTP_STATUS,
  RESPONSE_CODES,
  createAuditLogController,
  normalizeIdentifier,
  parsePositiveInteger,
  redactSensitiveData,
  sanitizeAuditRecord,
  buildFilters,
};
