/**
 * =============================================================================
 * MEDORBITS GLOBAL | INTERNSHIP CONTROLLER
 * File: src/controllers/internship.controller.js
 * Version: 1.0.0
 *
 * Purpose:
 *   - Internship listing and discovery.
 *   - Internship detail retrieval.
 *   - Internship creation and updates.
 *   - Employer and industry filtering.
 *   - Internship application information.
 *
 * Architecture:
 *   Express Routes
 *       └── Internship Controller
 *               ├── Controller Helpers
 *               ├── Internship Service
 *               └── Internship Validator
 *                       └── Internship Repository
 *                               └── PostgreSQL
 *
 * Security:
 *   - Explicit writable-field allowlist.
 *   - Response-field sanitization.
 *   - No direct database access.
 *   - No unrestricted deletion.
 *   - Authorization enforced by route middleware.
 * =============================================================================
 */

import {
  controllerHandler,
  sendSuccess,
  normalizeIdentifier,
  normalizePagination,
  normalizeFilters,
  normalizeSearch,
  normalizeDate,
  normalizeSorting,
  sanitizeFields,
  requireServiceMethod,
  createPaginationMeta,
} from './controller.helper.js';

import internshipService from '../services/internship.service.js';
import internshipValidator from '../validators/internship.validator.js';

// =============================================================================
// IDENTITY
// =============================================================================

export const INTERNSHIP_CONTROLLER_IDENTITY = Object.freeze({
  name: 'MedOrbits Internship Controller',
  version: '1.0.0',
  module: 'internship.controller',
});

// =============================================================================
// CONFIGURATION
// =============================================================================

export const INTERNSHIP_CONTROLLER_CONFIG = Object.freeze({
  maximumLimit: 100,
  maximumPage: 100000,

  maximumSearchLength: 150,

  writableFields: Object.freeze([
    'title',
    'slug',
    'description',
    'companyName',
    'employerId',
    'industry',
    'internshipType',
    'workMode',
    'location',
    'country',
    'state',
    'city',
    'stipend',
    'currency',
    'duration',
    'durationUnit',
    'startDate',
    'applicationDeadline',
    'requirements',
    'responsibilities',
    'skills',
    'eligibility',
    'benefits',
    'applicationUrl',
    'contactEmail',
    'status',
  ]),

  filterFields: Object.freeze([
    'search',
    'title',
    'companyName',
    'employerId',
    'industry',
    'internshipType',
    'workMode',
    'country',
    'state',
    'city',
    'status',
    'from',
    'to',
  ]),

  sortableFields: Object.freeze([
    'title',
    'companyName',
    'stipend',
    'startDate',
    'applicationDeadline',
    'createdAt',
    'updatedAt',
  ]),

  responseFields: Object.freeze([
    'id',
    'internshipId',
    'title',
    'slug',
    'description',
    'companyName',
    'employerId',
    'industry',
    'internshipType',
    'workMode',
    'location',
    'country',
    'state',
    'city',
    'stipend',
    'currency',
    'duration',
    'durationUnit',
    'startDate',
    'applicationDeadline',
    'requirements',
    'responsibilities',
    'skills',
    'eligibility',
    'benefits',
    'applicationUrl',
    'contactEmail',
    'status',
    'createdAt',
    'updatedAt',
    'created_at',
    'updated_at',
  ]),
});

// =============================================================================
// INPUT NORMALIZATION
// =============================================================================

function normalizeInternshipFilters(query = {}) {
  const filters = normalizeFilters(
    query,
    INTERNSHIP_CONTROLLER_CONFIG.filterFields,
    {
      maximumLength: 500,
    },
  );

  if (filters.search !== undefined) {
    filters.search = normalizeSearch(
      filters.search,
      {
        maximumLength:
          INTERNSHIP_CONTROLLER_CONFIG.maximumSearchLength,
      },
    );
  }

  if (filters.employerId !== undefined) {
    if (!/^[1-9]\d{0,14}$/.test(filters.employerId)) {
      throw new Error('Invalid employer ID filter.');
    }

    filters.employerId = Number(filters.employerId);
  }

  for (const field of ['from', 'to']) {
    if (filters[field] !== undefined) {
      filters[field] = normalizeDate(
        filters[field],
        field,
      );
    }
  }

  if (
    filters.from &&
    filters.to &&
    filters.from > filters.to
  ) {
    throw new Error(
      'The from date must not be after the to date.',
    );
  }

  return filters;
}

function normalizeInternshipSorting(query = {}) {
  return normalizeSorting(
    query,
    INTERNSHIP_CONTROLLER_CONFIG.sortableFields,
    {
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
    },
  );
}

function normalizeInternshipPagination(query = {}) {
  const pagination = normalizePagination(
    query,
    {
      maximumLimit:
        INTERNSHIP_CONTROLLER_CONFIG.maximumLimit,
      maximumPage:
        INTERNSHIP_CONTROLLER_CONFIG.maximumPage,
    },
  );

  if (
    pagination.page >
    INTERNSHIP_CONTROLLER_CONFIG.maximumPage
  ) {
    throw new Error('Internship page number is too large.');
  }

  return pagination;
}

// =============================================================================
// REQUEST VALIDATION
// =============================================================================

function validateCreatePayload(body = {}) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body)
  ) {
    throw new Error('Invalid internship request body.');
  }

  if (internshipValidator?.create) {
    return internshipValidator.create(body);
  }

  throw new Error(
    'Internship create validator is not configured.',
  );
}

function validateUpdatePayload(body = {}) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body)
  ) {
    throw new Error('Invalid internship update body.');
  }

  if (internshipValidator?.update) {
    return internshipValidator.update(body);
  }

  throw new Error(
    'Internship update validator is not configured.',
  );
}

// =============================================================================
// RESPONSE SANITIZATION
// =============================================================================

function sanitizeInternship(internship) {
  return sanitizeFields(
    internship,
    INTERNSHIP_CONTROLLER_CONFIG.responseFields,
  );
}

function sanitizeInternshipCollection(internships) {
  if (!Array.isArray(internships)) {
    throw new Error(
      'Internship service returned an invalid collection.',
    );
  }

  return internships.map(sanitizeInternship);
}

// =============================================================================
// LIST INTERNSHIPS
// =============================================================================

export const list = controllerHandler(
  async (req, res) => {
    const service = requireServiceMethod(
      internshipService,
      'list',
    );

    const pagination =
      normalizeInternshipPagination(req.query);

    const filters =
      normalizeInternshipFilters(req.query);

    const sorting =
      normalizeInternshipSorting(req.query);

    const result = await service({
      ...pagination,
      ...filters,
      ...sorting,
      requestedBy: req.user?.id ?? null,
    });

    const records = Array.isArray(result)
      ? result
      : result?.data ?? result?.items;

    if (!Array.isArray(records)) {
      throw new Error(
        'Invalid internship listing response.',
      );
    }

    const safeRecords =
      sanitizeInternshipCollection(records);

    const total =
      result?.total ??
      result?.meta?.total ??
      safeRecords.length;

    const meta = createPaginationMeta({
      page: pagination.page,
      limit: pagination.limit,
      total,
    });

    return sendSuccess(
      res,
      safeRecords,
      'Internships retrieved successfully.',
      200,
      meta,
    );
  },
);

// =============================================================================
// GET INTERNSHIP
// =============================================================================

export const get = controllerHandler(
  async (req, res) => {
    const internshipId = normalizeIdentifier(
      req.params.internshipId ?? req.params.id,
      'internship ID',
    );

    const service = requireServiceMethod(
      internshipService,
      'getById',
    );

    const result = await service(
      internshipId,
      {
        requestedBy: req.user?.id ?? null,
      },
    );

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Internship not found.',
        error: {
          code: 'INTERNSHIP_NOT_FOUND',
        },
      });
    }

    return sendSuccess(
      res,
      sanitizeInternship(result),
      'Internship retrieved successfully.',
    );
  },
);

// =============================================================================
// CREATE INTERNSHIP
// =============================================================================

export const create = controllerHandler(
  async (req, res) => {
    const service = requireServiceMethod(
      internshipService,
      'create',
    );

    const validated = await validateCreatePayload(
      req.body,
    );

    if (
      !validated ||
      typeof validated !== 'object' ||
      Array.isArray(validated)
    ) {
      throw new Error(
        'Internship validator returned an invalid payload.',
      );
    }

    const allowedPayload = Object.create(null);

    for (
      const field of
      INTERNSHIP_CONTROLLER_CONFIG.writableFields
    ) {
      if (
        Object.prototype.hasOwnProperty.call(
          validated,
          field,
        )
      ) {
        allowedPayload[field] = validated[field];
      }
    }

    const result = await service(
      allowedPayload,
      {
        createdBy: req.user?.id ?? null,
      },
    );

    return sendSuccess(
      res,
      sanitizeInternship(result),
      'Internship created successfully.',
      201,
    );
  },
);

// =============================================================================
// UPDATE INTERNSHIP
// =============================================================================

export const update = controllerHandler(
  async (req, res) => {
    const internshipId = normalizeIdentifier(
      req.params.internshipId ?? req.params.id,
      'internship ID',
    );

    const service = requireServiceMethod(
      internshipService,
      'update',
    );

    const validated = await validateUpdatePayload(
      req.body,
    );

    if (
      !validated ||
      typeof validated !== 'object' ||
      Array.isArray(validated)
    ) {
      throw new Error(
        'Internship validator returned an invalid payload.',
      );
    }

    const allowedPayload = Object.create(null);

    for (
      const field of
      INTERNSHIP_CONTROLLER_CONFIG.writableFields
    ) {
      if (
        Object.prototype.hasOwnProperty.call(
          validated,
          field,
        )
      ) {
        allowedPayload[field] = validated[field];
      }
    }

    if (Object.keys(allowedPayload).length === 0) {
      throw new Error(
        'No permitted internship fields were provided.',
      );
    }

    const result = await service(
      internshipId,
      allowedPayload,
      {
        updatedBy: req.user?.id ?? null,
      },
    );

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Internship not found.',
        error: {
          code: 'INTERNSHIP_NOT_FOUND',
        },
      });
    }

    return sendSuccess(
      res,
      sanitizeInternship(result),
      'Internship updated successfully.',
    );
  },
);

// =============================================================================
// CONTROLLER EXPORT
// =============================================================================

const internshipController = Object.freeze({
  list,
  get,
  create,
  update,
});

export default internshipController;
