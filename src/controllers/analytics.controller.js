/**
 * =============================================================================
 * MEDORBITS GLOBAL | ANALYTICS CONTROLLER
 * File: src/controllers/analytics.controller.js
 * Version: 1.0.0
 *
 * Purpose:
 *   - Centralized analytics API request handling.
 *   - Platform-wide KPI reporting.
 *   - User and student analytics.
 *   - Admission and counselling analytics.
 *   - Course and institution analytics.
 *   - Revenue and payment analytics.
 *   - Time-series analytics.
 *
 * Architecture:
 *   Express Routes
 *       └── Analytics Controller
 *               └── Analytics Service
 *                       └── Repositories
 *                               └── PostgreSQL
 *
 * Security:
 *   - No direct database access.
 *   - No credentials exposed.
 *   - No unrestricted query execution.
 *   - Aggregated data preferred over personal data.
 *   - Authorization enforced through middleware.
 * =============================================================================
 */

// =============================================================================
// IDENTITY
// =============================================================================

export const ANALYTICS_CONTROLLER_IDENTITY = Object.freeze({
  name: 'MedOrbits Analytics Controller',
  version: '1.0.0',
  module: 'analytics.controller',
});

// =============================================================================
// CONFIGURATION
// =============================================================================

export const ANALYTICS_CONTROLLER_CONFIG = Object.freeze({
  defaultPage: 1,
  defaultLimit: 20,
  maximumLimit: 100,
  maximumDateRangeDays: 1095,

  defaultGranularity: 'month',

  granularities: Object.freeze([
    'day',
    'week',
    'month',
    'quarter',
    'year',
  ]),

  dimensions: Object.freeze([
    'course',
    'institution',
    'state',
    'country',
    'academicSession',
    'admissionStatus',
    'applicationSource',
    'paymentStatus',
  ]),

  metrics: Object.freeze([
    'users',
    'students',
    'applications',
    'admissions',
    'enrollments',
    'revenue',
    'payments',
    'conversions',
  ]),

  dateFields: Object.freeze([
    'createdAt',
    'updatedAt',
    'applicationDate',
    'paymentDate',
    'enrollmentDate',
  ]),

  sortOrders: Object.freeze([
    'asc',
    'desc',
  ]),
});

// =============================================================================
// ERRORS
// =============================================================================

export class AnalyticsControllerError extends Error {
  constructor(message, options = {}) {
    super(message, {
      cause: options.cause,
    });

    this.name = 'AnalyticsControllerError';

    this.code =
      options.code ?? 'ANALYTICS_CONTROLLER_ERROR';

    this.statusCode =
      options.statusCode ?? 500;
  }
}

// =============================================================================
// RESPONSE HELPERS
// =============================================================================

function sendSuccess(
  res,
  data,
  message = 'Analytics retrieved successfully.',
  statusCode = 200,
  meta = null,
) {
  const response = {
    success: true,
    message,
    data,
  };

  if (meta) {
    response.meta = meta;
  }

  return res.status(statusCode).json(response);
}

// =============================================================================
// ASYNC HANDLER
// =============================================================================

function asyncHandler(handler) {
  return function analyticsAsyncHandler(req, res, next) {
    Promise.resolve(
      handler(req, res, next),
    ).catch(next);
  };
}

// =============================================================================
// VALIDATION HELPERS
// =============================================================================

function validateObject(value, field = 'options') {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    throw new AnalyticsControllerError(
      `${field} must be an object.`,
      {
        code: 'INVALID_OPTIONS',
        statusCode: 400,
      },
    );
  }
}

function validateDate(value, field) {
  if (typeof value !== 'string') {
    throw new AnalyticsControllerError(
      `${field} must use YYYY-MM-DD format.`,
      {
        code: 'INVALID_DATE',
        statusCode: 400,
      },
    );
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    throw new AnalyticsControllerError(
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
    throw new AnalyticsControllerError(
      `${field} is not a valid calendar date.`,
      {
        code: 'INVALID_DATE',
        statusCode: 400,
      },
    );
  }

  return value;
}

function validateDateRange(query = {}) {
  const from = query.from
    ? validateDate(query.from, 'from')
    : undefined;

  const to = query.to
    ? validateDate(query.to, 'to')
    : undefined;

  if (from && to && from > to) {
    throw new AnalyticsControllerError(
      'The start date cannot be after the end date.',
      {
        code: 'INVALID_DATE_RANGE',
        statusCode: 400,
      },
    );
  }

  if (from && to) {
    const difference =
      (
        Date.parse(`${to}T00:00:00.000Z`) -
        Date.parse(`${from}T00:00:00.000Z`)
      ) / 86400000;

    if (
      difference >
      ANALYTICS_CONTROLLER_CONFIG.maximumDateRangeDays
    ) {
      throw new AnalyticsControllerError(
        'The requested analytics date range is too large.',
        {
          code: 'DATE_RANGE_EXCEEDED',
          statusCode: 400,
        },
      );
    }
  }

  return Object.freeze({
    from,
    to,
  });
}

function validatePagination(query = {}) {
  const page = Number(
    query.page ??
    ANALYTICS_CONTROLLER_CONFIG.defaultPage,
  );

  const limit = Number(
    query.limit ??
    ANALYTICS_CONTROLLER_CONFIG.defaultLimit,
  );

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1
  ) {
    throw new AnalyticsControllerError(
      'Invalid analytics pagination parameters.',
      {
        code: 'INVALID_PAGINATION',
        statusCode: 400,
      },
    );
  }

  const safeLimit = Math.min(
    limit,
    ANALYTICS_CONTROLLER_CONFIG.maximumLimit,
  );

  return Object.freeze({
    page,
    limit: safeLimit,
    offset: (page - 1) * safeLimit,
  });
}

function validateEnum(
  value,
  allowedValues,
  field,
) {
  if (
    value !== undefined &&
    (
      typeof value !== 'string' ||
      !allowedValues.includes(value)
    )
  ) {
    throw new AnalyticsControllerError(
      `Invalid ${field}.`,
      {
        code: 'INVALID_ANALYTICS_FILTER',
        statusCode: 400,
      },
    );
  }

  return value;
}

function validateSearch(value) {
  if (value === undefined || value === '') {
    return undefined;
  }

  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.trim().length > 150
  ) {
    throw new AnalyticsControllerError(
      'Invalid analytics search parameter.',
      {
        code: 'INVALID_SEARCH',
        statusCode: 400,
      },
    );
  }

  return value.trim();
}

// =============================================================================
// ANALYTICS FILTER NORMALIZATION
// =============================================================================

function normalizeAnalyticsFilters(query = {}) {
  const dateRange = validateDateRange(query);
  const pagination = validatePagination(query);

  const granularity = validateEnum(
    query.granularity,
    ANALYTICS_CONTROLLER_CONFIG.granularities,
    'granularity',
  );

  const dimension = validateEnum(
    query.dimension,
    ANALYTICS_CONTROLLER_CONFIG.dimensions,
    'dimension',
  );

  const metric = validateEnum(
    query.metric,
    ANALYTICS_CONTROLLER_CONFIG.metrics,
    'metric',
  );

  const dateField = validateEnum(
    query.dateField,
    ANALYTICS_CONTROLLER_CONFIG.dateFields,
    'date field',
  );

  const sortOrder = validateEnum(
    query.sortOrder?.toLowerCase(),
    ANALYTICS_CONTROLLER_CONFIG.sortOrders,
    'sort order',
  );

  return Object.freeze({
    ...dateRange,
    ...pagination,

    granularity:
      granularity ??
      ANALYTICS_CONTROLLER_CONFIG.defaultGranularity,

    dimension,
    metric,
    dateField,

    sortOrder:
      sortOrder ?? 'desc',

    academicSession:
      validateSearch(query.academicSession),

    course:
      validateSearch(query.course),

    institution:
      validateSearch(query.institution),

    country:
      validateSearch(query.country),

    state:
      validateSearch(query.state),

    search:
      validateSearch(query.search),
  });
}

// =============================================================================
// SERVICE VALIDATION
// =============================================================================

function requireServiceMethod(
  service,
  methodName,
) {
  if (
    !service ||
    typeof service[methodName] !== 'function'
  ) {
    throw new AnalyticsControllerError(
      `Analytics service method "${methodName}" is unavailable.`,
      {
        code: 'ANALYTICS_SERVICE_UNAVAILABLE',
        statusCode: 500,
      },
    );
  }

  return service[methodName].bind(service);
}

// =============================================================================
// CONTROLLER FACTORY
// =============================================================================

export function createAnalyticsController({
  analyticsService,
} = {}) {
  if (!analyticsService) {
    throw new AnalyticsControllerError(
      'Analytics service dependency is required.',
      {
        code: 'ANALYTICS_SERVICE_REQUIRED',
      },
    );
  }

  function controller(handler) {
    return asyncHandler(
      async (req, res, next) => {
        try {
          return await handler(req, res, next);
        } catch (error) {
          if (
            error instanceof AnalyticsControllerError
          ) {
            return res.status(error.statusCode).json({
              success: false,
              message: error.message,
              error: {
                code: error.code,
              },
            });
          }

          return next(error);
        }
      },
    );
  }

  // ===========================================================================
  // PLATFORM OVERVIEW
  // ===========================================================================

  const getOverview = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getOverview',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Platform analytics overview retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // DASHBOARD KPIs
  // ===========================================================================

  const getDashboardMetrics = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getDashboardMetrics',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Dashboard metrics retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // USER ANALYTICS
  // ===========================================================================

  const getUserAnalytics = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getUserAnalytics',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'User analytics retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // STUDENT ANALYTICS
  // ===========================================================================

  const getStudentAnalytics = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getStudentAnalytics',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Student analytics retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // ADMISSION ANALYTICS
  // ===========================================================================

  const getAdmissionAnalytics = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getAdmissionAnalytics',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Admission analytics retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // COURSE ANALYTICS
  // ===========================================================================

  const getCourseAnalytics = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getCourseAnalytics',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Course analytics retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // INSTITUTION ANALYTICS
  // ===========================================================================

  const getInstitutionAnalytics = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getInstitutionAnalytics',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Institution analytics retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // REVENUE ANALYTICS
  // ===========================================================================

  const getRevenueAnalytics = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getRevenueAnalytics',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Revenue analytics retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // PAYMENT ANALYTICS
  // ===========================================================================

  const getPaymentAnalytics = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getPaymentAnalytics',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Payment analytics retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // TIME-SERIES TRENDS
  // ===========================================================================

  const getTrends = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getTrends',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      if (!filters.metric) {
        throw new AnalyticsControllerError(
          'A valid metric is required for trend analytics.',
          {
            code: 'METRIC_REQUIRED',
            statusCode: 400,
          },
        );
      }

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Analytics trends retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // CONVERSION ANALYTICS
  // ===========================================================================

  const getConversionAnalytics = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getConversionAnalytics',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Conversion analytics retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // GEOGRAPHICAL ANALYTICS
  // ===========================================================================

  const getGeographicalAnalytics = controller(
    async (req, res) => {
      const service = requireServiceMethod(
        analyticsService,
        'getGeographicalAnalytics',
      );

      const filters = normalizeAnalyticsFilters(
        req.query,
      );

      const result = await service({
        ...filters,
        requestedBy: req.user?.id,
      });

      return sendSuccess(
        res,
        result,
        'Geographical analytics retrieved successfully.',
      );
    },
  );

  // ===========================================================================
  // PUBLIC CONTROLLER API
  // ===========================================================================

  return Object.freeze({
    getOverview,
    getDashboardMetrics,

    getUserAnalytics,
    getStudentAnalytics,

    getAdmissionAnalytics,
    getCourseAnalytics,
    getInstitutionAnalytics,

    getRevenueAnalytics,
    getPaymentAnalytics,

    getTrends,
    getConversionAnalytics,
    getGeographicalAnalytics,
  });
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export default createAnalyticsController;
