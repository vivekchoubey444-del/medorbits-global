/**
 * =============================================================================
 * MEDORBITS GLOBAL | CONTROLLER HELPERS
 * File: src/controllers/controller.helper.js
 * Version: 1.0.0
 *
 * Purpose:
 *   - Shared controller utilities.
 *   - Standardized API responses.
 *   - Asynchronous request handling.
 *   - Pagination and filter normalization.
 *   - Request parameter validation.
 *   - Consistent controller error handling.
 *
 * Architecture:
 *   Controllers
 *       └── controller.helper.js
 *               └── Shared utilities
 *
 * Security:
 *   - Strict field allowlisting.
 *   - No direct database access.
 *   - No sensitive error exposure.
 *   - No unrestricted query parameters.
 * =============================================================================
 */

// =============================================================================
// IDENTITY
// =============================================================================

export const CONTROLLER_HELPER_IDENTITY = Object.freeze({
  name: 'MedOrbits Controller Helpers',
  version: '1.0.0',
  module: 'controller.helper',
});

// =============================================================================
// CONFIGURATION
// =============================================================================

export const CONTROLLER_HELPER_CONFIG = Object.freeze({
  pagination: Object.freeze({
    defaultPage: 1,
    defaultLimit: 20,
    maximumLimit: 100,
    maximumPage: 100000,
  }),

  search: Object.freeze({
    maximumLength: 150,
  }),

  identifier: Object.freeze({
    maximumLength: 128,
  }),

  response: Object.freeze({
    defaultSuccessMessage: 'Request completed successfully.',
    defaultErrorMessage: 'An unexpected error occurred.',
  }),
});

// =============================================================================
// HTTP ERROR
// =============================================================================

export class ControllerError extends Error {
  constructor(message, options = {}) {
    super(message, {
      cause: options.cause,
    });

    this.name = 'ControllerError';

    this.code =
      options.code ?? 'CONTROLLER_ERROR';

    this.statusCode =
      options.statusCode ?? 500;

    this.details =
      options.details ?? null;
  }
}

// =============================================================================
// ASYNC HANDLER
// =============================================================================

/**
 * Wrap an asynchronous Express controller.
 *
 * Automatically forwards rejected promises to Express
 * error-handling middleware.
 */
export function asyncHandler(handler) {
  if (typeof handler !== 'function') {
    throw new TypeError(
      'asyncHandler requires a function.',
    );
  }

  return function wrappedController(req, res, next) {
    return Promise.resolve(
      handler(req, res, next),
    ).catch(next);
  };
}

// =============================================================================
// SUCCESS RESPONSE
// =============================================================================

/**
 * Send a standardized successful API response.
 */
export function sendSuccess(
  res,
  data = null,
  message =
    CONTROLLER_HELPER_CONFIG.response.defaultSuccessMessage,
  statusCode = 200,
  meta = null,
) {
  const response = {
    success: true,
    message,
    data,
  };

  if (meta !== null && meta !== undefined) {
    response.meta = meta;
  }

  return res.status(statusCode).json(response);
}

// =============================================================================
// ERROR RESPONSE
// =============================================================================

/**
 * Send a standardized error response.
 *
 * Internal exception messages and stack traces should
 * never be exposed through this helper.
 */
export function sendError(
  res,
  options = {},
) {
  const statusCode =
    options.statusCode ?? 500;

  const response = {
    success: false,
    message:
      options.message ??
      CONTROLLER_HELPER_CONFIG.response.defaultErrorMessage,

    error: {
      code:
        options.code ?? 'REQUEST_FAILED',
    },
  };

  if (
    options.details !== undefined &&
    options.details !== null
  ) {
    response.error.details = options.details;
  }

  return res.status(statusCode).json(response);
}

// =============================================================================
// ERROR FORWARDING
// =============================================================================

/**
 * Forward an error to centralized Express error middleware.
 */
export function handleControllerError(
  error,
  next,
) {
  if (typeof next === 'function') {
    return next(error);
  }

  throw error;
}

// =============================================================================
// IDENTIFIER VALIDATION
// =============================================================================

/**
 * Validate a resource identifier.
 */
export function normalizeIdentifier(
  value,
  field = 'id',
  options = {},
) {
  const maximumLength =
    options.maximumLength ??
    CONTROLLER_HELPER_CONFIG.identifier.maximumLength;

  if (
    typeof value !== 'string' &&
    typeof value !== 'number'
  ) {
    throw new ControllerError(
      `A valid ${field} is required.`,
      {
        code: 'INVALID_IDENTIFIER',
        statusCode: 400,
      },
    );
  }

  const normalized = String(value).trim();

  if (
    !normalized ||
    normalized.length > maximumLength
  ) {
    throw new ControllerError(
      `Invalid ${field}.`,
      {
        code: 'INVALID_IDENTIFIER',
        statusCode: 400,
      },
    );
  }

  return normalized;
}

// =============================================================================
// PAGINATION
// =============================================================================

/**
 * Normalize pagination parameters.
 */
export function normalizePagination(
  query = {},
  options = {},
) {
  const defaultPage =
    options.defaultPage ??
    CONTROLLER_HELPER_CONFIG.pagination.defaultPage;

  const defaultLimit =
    options.defaultLimit ??
    CONTROLLER_HELPER_CONFIG.pagination.defaultLimit;

  const maximumLimit =
    options.maximumLimit ??
    CONTROLLER_HELPER_CONFIG.pagination.maximumLimit;

  const maximumPage =
    options.maximumPage ??
    CONTROLLER_HELPER_CONFIG.pagination.maximumPage;

  const rawPage = query.page ?? defaultPage;
  const rawLimit = query.limit ?? defaultLimit;

  if (
    !/^[1-9]\d*$/.test(String(rawPage)) ||
    !/^[1-9]\d*$/.test(String(rawLimit))
  ) {
    throw new ControllerError(
      'Invalid pagination parameters.',
      {
        code: 'INVALID_PAGINATION',
        statusCode: 400,
      },
    );
  }

  const page = Number(rawPage);
  const requestedLimit = Number(rawLimit);

  if (
    !Number.isSafeInteger(page) ||
    page > maximumPage ||
    !Number.isSafeInteger(requestedLimit)
  ) {
    throw new ControllerError(
      'Pagination parameters exceed permitted limits.',
      {
        code: 'PAGINATION_LIMIT_EXCEEDED',
        statusCode: 400,
      },
    );
  }

  const limit = Math.min(
    requestedLimit,
    maximumLimit,
  );

  return Object.freeze({
    page,
    limit,
    offset: (page - 1) * limit,
  });
}

// =============================================================================
// FILTER NORMALIZATION
// =============================================================================

/**
 * Return only explicitly permitted query filters.
 *
 * Values are trimmed strings. Individual controllers
 * should perform field-specific type validation afterward.
 */
export function normalizeFilters(
  query = {},
  allowedFields = [],
  options = {},
) {
  if (
    !query ||
    typeof query !== 'object' ||
    Array.isArray(query)
  ) {
    throw new ControllerError(
      'Invalid filter parameters.',
      {
        code: 'INVALID_FILTERS',
        statusCode: 400,
      },
    );
  }

  if (!Array.isArray(allowedFields)) {
    throw new ControllerError(
      'Allowed filter fields must be an array.',
      {
        code: 'INVALID_FILTER_FIELDS',
        statusCode: 500,
      },
    );
  }

  const maximumLength =
    options.maximumLength ??
    500;

  const filters = Object.create(null);

  for (const field of allowedFields) {
    if (
      typeof field !== 'string' ||
      !Object.prototype.hasOwnProperty.call(query, field)
    ) {
      continue;
    }

    const value = query[field];

    if (
      value === undefined ||
      value === null ||
      value === ''
    ) {
      continue;
    }

    if (
      typeof value !== 'string' &&
      typeof value !== 'number' &&
      typeof value !== 'boolean'
    ) {
      throw new ControllerError(
        `Invalid ${field} filter.`,
        {
          code: 'INVALID_FILTER_VALUE',
          statusCode: 400,
        },
      );
    }

    const normalized = String(value).trim();

    if (
      normalized.length === 0 ||
      normalized.length > maximumLength
    ) {
      throw new ControllerError(
        `Invalid ${field} filter length.`,
        {
          code: 'INVALID_FILTER_VALUE',
          statusCode: 400,
        },
      );
    }

    filters[field] = normalized;
  }

  return filters;
}

// =============================================================================
// SEARCH VALIDATION
// =============================================================================

export function normalizeSearch(
  value,
  options = {},
) {
  if (
    value === undefined ||
    value === null ||
    value === ''
  ) {
    return undefined;
  }

  const maximumLength =
    options.maximumLength ??
    CONTROLLER_HELPER_CONFIG.search.maximumLength;

  if (typeof value !== 'string') {
    throw new ControllerError(
      'Search parameter must be a string.',
      {
        code: 'INVALID_SEARCH',
        statusCode: 400,
      },
    );
  }

  const search = value.trim();

  if (
    !search ||
    search.length > maximumLength
  ) {
    throw new ControllerError(
      'Invalid search parameter length.',
      {
        code: 'INVALID_SEARCH',
        statusCode: 400,
      },
    );
  }

  return search;
}

// =============================================================================
// ENUM VALIDATION
// =============================================================================

export function validateEnum(
  value,
  allowedValues,
  field = 'value',
  options = {},
) {
  if (
    !Array.isArray(allowedValues) ||
    allowedValues.length === 0
  ) {
    throw new ControllerError(
      'Invalid enum validation configuration.',
      {
        code: 'INVALID_ENUM_CONFIGURATION',
        statusCode: 500,
      },
    );
  }

  if (
    value === undefined &&
    options.required !== true
  ) {
    return undefined;
  }

  if (
    typeof value !== 'string' ||
    !allowedValues.includes(value)
  ) {
    throw new ControllerError(
      `Invalid ${field}.`,
      {
        code: 'INVALID_ENUM_VALUE',
        statusCode: 400,
      },
    );
  }

  return value;
}

// =============================================================================
// DATE VALIDATION
// =============================================================================

export function normalizeDate(
  value,
  field = 'date',
) {
  if (typeof value !== 'string') {
    throw new ControllerError(
      `${field} must use YYYY-MM-DD format.`,
      {
        code: 'INVALID_DATE',
        statusCode: 400,
      },
    );
  }

  const match =
    /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    throw new ControllerError(
      `${field} must use YYYY-MM-DD format.`,
      {
        code: 'INVALID_DATE',
        statusCode: 400,
      },
    );
  }

  const [, year, month, day] = match;

  const date = new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
    ),
  );

  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    throw new ControllerError(
      `${field} is not a valid calendar date.`,
      {
        code: 'INVALID_DATE',
        statusCode: 400,
      },
    );
  }

  return value;
}

// =============================================================================
// SORTING VALIDATION
// =============================================================================

export function normalizeSorting(
  query = {},
  allowedFields = [],
  options = {},
) {
  const sortBy =
    query.sortBy ??
    options.defaultSortBy;

  const sortOrder =
    query.sortOrder ??
    options.defaultSortOrder ??
    'desc';

  if (
    sortBy !== undefined &&
    (
      typeof sortBy !== 'string' ||
      !allowedFields.includes(sortBy)
    )
  ) {
    throw new ControllerError(
      'Unsupported sorting field.',
      {
        code: 'INVALID_SORT_FIELD',
        statusCode: 400,
      },
    );
  }

  if (
    typeof sortOrder !== 'string' ||
    !['asc', 'desc'].includes(
      sortOrder.toLowerCase(),
    )
  ) {
    throw new ControllerError(
      'Sort order must be asc or desc.',
      {
        code: 'INVALID_SORT_ORDER',
        statusCode: 400,
      },
    );
  }

  return Object.freeze({
    sortBy,
    sortOrder: sortOrder.toLowerCase(),
  });
}

// =============================================================================
// RESPONSE SANITIZATION
// =============================================================================

/**
 * Select only explicitly permitted response fields.
 */
export function sanitizeFields(
  record,
  allowedFields = [],
) {
  if (
    !record ||
    typeof record !== 'object' ||
    Array.isArray(record)
  ) {
    throw new ControllerError(
      'Invalid resource returned by repository.',
      {
        code: 'INVALID_REPOSITORY_RESPONSE',
        statusCode: 500,
      },
    );
  }

  if (!Array.isArray(allowedFields)) {
    throw new ControllerError(
      'Response allowlist must be an array.',
      {
        code: 'INVALID_RESPONSE_ALLOWLIST',
        statusCode: 500,
      },
    );
  }

  const safe = Object.create(null);

  for (const field of allowedFields) {
    if (
      Object.prototype.hasOwnProperty.call(
        record,
        field,
      )
    ) {
      safe[field] = record[field];
    }
  }

  return safe;
}

export function sanitizeCollection(
  records,
  allowedFields = [],
) {
  if (!Array.isArray(records)) {
    throw new ControllerError(
      'Expected a collection of records.',
      {
        code: 'INVALID_REPOSITORY_COLLECTION',
        statusCode: 500,
      },
    );
  }

  return records.map((record) =>
    sanitizeFields(record, allowedFields),
  );
}

// =============================================================================
// SERVICE METHOD VALIDATION
// =============================================================================

export function requireServiceMethod(
  service,
  methodName,
) {
  if (
    !service ||
    typeof service[methodName] !== 'function'
  ) {
    throw new ControllerError(
      `Service method "${methodName}" is unavailable.`,
      {
        code: 'SERVICE_METHOD_UNAVAILABLE',
        statusCode: 500,
      },
    );
  }

  return service[methodName].bind(service);
}

// =============================================================================
// PAGINATION RESPONSE
// =============================================================================

export function createPaginationMeta({
  page,
  limit,
  total,
}) {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    !Number.isSafeInteger(total) ||
    total < 0
  ) {
    throw new ControllerError(
      'Invalid pagination metadata.',
      {
        code: 'INVALID_PAGINATION_METADATA',
        statusCode: 500,
      },
    );
  }

  const totalPages = Math.ceil(total / limit);

  return Object.freeze({
    page,
    limit,
    total,
    totalPages,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  });
}

// =============================================================================
// CONTROLLER ERROR WRAPPER
// =============================================================================

/**
 * Handles known controller errors locally and forwards
 * unexpected errors to centralized Express error middleware.
 */
export function controllerHandler(handler) {
  return asyncHandler(
    async (req, res, next) => {
      try {
        return await handler(req, res, next);
      } catch (error) {
        if (error instanceof ControllerError) {
          return sendError(res, {
            message: error.message,
            statusCode: error.statusCode,
            code: error.code,
            details: error.details,
          });
        }

        return next(error);
      }
    },
  );
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export const controllerHelpers = Object.freeze({
  identity: CONTROLLER_HELPER_IDENTITY,
  config: CONTROLLER_HELPER_CONFIG,

  asyncHandler,
  controllerHandler,

  sendSuccess,
  sendError,
  handleControllerError,

  normalizeIdentifier,
  normalizePagination,
  normalizeFilters,
  normalizeSearch,
  validateEnum,
  normalizeDate,
  normalizeSorting,

  sanitizeFields,
  sanitizeCollection,

  requireServiceMethod,
  createPaginationMeta,
});

export default controllerHelpers;
