
/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/controllers/verification.controller.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Centralized verification workflow controller.
 *
 * Responsibilities:
 *   - Create verification requests.
 *   - Retrieve verification records.
 *   - List and filter verification requests.
 *   - Update verification status and review details.
 *   - Normalize request data and pagination.
 *   - Enforce allowlisted input fields.
 *   - Standardize API responses and error handling.
 *
 * Architecture:
 *   HTTP Controller -> Verification Service -> Repository -> Database
 *
 * Runtime:
 *   Node.js >=22
 *   Native ECMAScript Modules
 * =============================================================================
 */

import {
  controllerHandler,
  sendSuccess,
  ControllerError,
  normalizeIdentifier,
  normalizePagination,
  normalizeFilters,
  normalizeSearch,
  normalizeSorting,
  sanitizeFields,
  requireServiceMethod,
  createPaginationMeta
} from './controller.helper.js';

import verificationService from '../services/verification.service.js';
import verificationValidator from '../validators/verification.validator.js';

/* =============================================================================
   IDENTITY
============================================================================= */

export const VERIFICATION_CONTROLLER_IDENTITY = Object.freeze({
  name: 'MedOrbits Verification Controller',
  module: 'verification.controller',
  version: '1.0.0',
  domain: 'verification',
  runtime: 'node',
  moduleSystem: 'esm'
});

/* =============================================================================
   CONFIGURATION
============================================================================= */

export const VERIFICATION_CONTROLLER_CONFIG = Object.freeze({
  pagination: Object.freeze({
    defaultPage: 1,
    defaultLimit: 20,
    maxLimit: 100,
    maxPage: 100000
  }),

  verificationTypes: Object.freeze([
    'document',
    'identity',
    'academic',
    'institution',
    'employment',
    'internship',
    'payment',
    'certificate',
    'other'
  ]),

  statuses: Object.freeze([
    'pending',
    'in_review',
    'verified',
    'rejected',
    'requires_action',
    'cancelled'
  ]),

  writableFields: Object.freeze([
    'verificationType',
    'subject',
    'description',
    'documentId',
    'documentType',
    'applicantId',
    'institutionId',
    'referenceNumber',
    'submittedData',
    'priority'
  ]),

  reviewFields: Object.freeze([
    'status',
    'reviewNotes',
    'rejectionReason',
    'requiresAction',
    'actionRequiredMessage'
  ]),

  filterFields: Object.freeze([
    'verificationType',
    'status',
    'priority',
    'applicantId',
    'institutionId',
    'documentType',
    'search'
  ]),

  sortFields: Object.freeze([
    'createdAt',
    'updatedAt',
    'submittedAt',
    'reviewedAt',
    'status',
    'priority'
  ]),

  responseFields: Object.freeze([
    'id',
    'verificationId',
    'verificationType',
    'subject',
    'description',
    'documentId',
    'documentType',
    'applicantId',
    'institutionId',
    'referenceNumber',
    'status',
    'priority',
    'reviewNotes',
    'rejectionReason',
    'requiresAction',
    'actionRequiredMessage',
    'submittedAt',
    'reviewedAt',
    'reviewedBy',
    'createdAt',
    'updatedAt'
  ])
});

/* =============================================================================
   INTERNAL HELPERS
============================================================================= */

const config = VERIFICATION_CONTROLLER_CONFIG;

function getActorId(req) {
  return (
    req.user?.id ??
    req.user?.userId ??
    req.auth?.userId ??
    null
  );
}

function getActorRole(req) {
  return req.user?.role ?? req.auth?.role ?? null;
}

function getRequestContext(req) {
  return Object.freeze({
    actorId: getActorId(req),
    actorRole: getActorRole(req),
    requestId: req.id ?? req.requestId ?? null,
    ip: req.ip ?? null
  });
}

function normalizeType(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ControllerError(
      'A verification type is required.',
      'VERIFICATION_TYPE_REQUIRED',
      400
    );
  }

  const type = value.trim().toLowerCase();

  if (!config.verificationTypes.includes(type)) {
    throw new ControllerError(
      'Unsupported verification type.',
      'INVALID_VERIFICATION_TYPE',
      400
    );
  }

  return type;
}

function normalizeStatus(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ControllerError(
      'A verification status is required.',
      'VERIFICATION_STATUS_REQUIRED',
      400
    );
  }

  const status = value.trim().toLowerCase();

  if (!config.statuses.includes(status)) {
    throw new ControllerError(
      'Unsupported verification status.',
      'INVALID_VERIFICATION_STATUS',
      400
    );
  }

  return status;
}

function normalizeVerificationFilters(query = {}) {
  const filters = normalizeFilters(
    query,
    config.filterFields
  );

  if (filters.verificationType) {
    filters.verificationType = normalizeType(
      filters.verificationType
    );
  }

  if (filters.status) {
    filters.status = normalizeStatus(filters.status);
  }

  if (filters.applicantId) {
    filters.applicantId = normalizeIdentifier(
      filters.applicantId,
      'applicantId'
    );
  }

  if (filters.institutionId) {
    filters.institutionId = normalizeIdentifier(
      filters.institutionId,
      'institutionId'
    );
  }

  if (filters.search) {
    filters.search = normalizeSearch({
      search: filters.search
    });
  }

  return filters;
}

function normalizeVerificationPagination(query = {}) {
  const pagination = normalizePagination(query, {
    defaultPage: config.pagination.defaultPage,
    defaultLimit: config.pagination.defaultLimit,
    maxLimit: config.pagination.maxLimit,
    maxPage: config.pagination.maxPage
  });

  const sorting = normalizeSorting(
    query,
    config.sortFields,
    {
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc'
    }
  );

  return Object.freeze({
    ...pagination,
    ...sorting
  });
}

function sanitizeVerification(record) {
  if (!record || typeof record !== 'object') {
    return null;
  }

  return sanitizeFields(
    record,
    config.responseFields
  );
}

function sanitizeVerificationList(records) {
  if (!Array.isArray(records)) {
    return [];
  }

  return records
    .map(sanitizeVerification)
    .filter(Boolean);
}

function getValidationMethod(method) {
  const validator = verificationValidator?.[method];

  if (typeof validator !== 'function') {
    throw new ControllerError(
      `Verification validator method "${method}" is unavailable.`,
      'VERIFICATION_VALIDATOR_UNAVAILABLE',
      500
    );
  }

  return validator;
}

async function validatePayload(method, payload) {
  const validator = getValidationMethod(method);
  const result = await validator(payload);

  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new ControllerError(
      'Verification validation returned an invalid payload.',
      'INVALID_VALIDATION_RESULT',
      500
    );
  }

  return result;
}

function getListResult(result) {
  if (Array.isArray(result)) {
    return {
      records: result,
      total: result.length
    };
  }

  if (!result || typeof result !== 'object') {
    throw new ControllerError(
      'Invalid verification service response.',
      'INVALID_SERVICE_RESPONSE',
      500
    );
  }

  const records = result.records ?? result.items ?? result.data;

  if (!Array.isArray(records)) {
    throw new ControllerError(
      'Verification service did not return a records array.',
      'INVALID_SERVICE_RESPONSE',
      500
    );
  }

  const total = Number(
    result.total ?? result.meta?.total ?? records.length
  );

  if (!Number.isSafeInteger(total) || total < 0) {
    throw new ControllerError(
      'Verification service returned an invalid total.',
      'INVALID_SERVICE_RESPONSE',
      500
    );
  }

  return { records, total };
}

function assertReviewPermission(req) {
  const role = getActorRole(req);

  if (!['admin', 'super_admin', 'verification_officer'].includes(role)) {
    throw new ControllerError(
      'You are not authorized to review verification requests.',
      'VERIFICATION_REVIEW_FORBIDDEN',
      403
    );
  }
}

/* =============================================================================
   LIST VERIFICATION REQUESTS
============================================================================= */

export const list = controllerHandler(async (req, res) => {
  requireServiceMethod(verificationService, 'list');

  const filters = normalizeVerificationFilters(req.query);
  const pagination = normalizeVerificationPagination(req.query);

  const result = await verificationService.list({
    ...filters,
    ...pagination,
    requestedBy: getRequestContext(req)
  });

  const { records, total } = getListResult(result);

  const items = sanitizeVerificationList(records);

  return sendSuccess(res, {
    message: 'Verification requests retrieved successfully.',
    data: items,
    meta: createPaginationMeta({
      page: pagination.page,
      limit: pagination.limit,
      total
    })
  });
});

/* =============================================================================
   GET VERIFICATION BY ID
============================================================================= */

export const get = controllerHandler(async (req, res) => {
  requireServiceMethod(verificationService, 'getById');

  const id = normalizeIdentifier(
    req.params.id,
    'verificationId'
  );

  const record = await verificationService.getById(
    id,
    getRequestContext(req)
  );

  if (!record) {
    throw new ControllerError(
      'Verification request was not found.',
      'VERIFICATION_NOT_FOUND',
      404
    );
  }

  return sendSuccess(res, {
    message: 'Verification request retrieved successfully.',
    data: sanitizeVerification(record)
  });
});

/* =============================================================================
   CREATE VERIFICATION REQUEST
============================================================================= */

export const create = controllerHandler(async (req, res) => {
  requireServiceMethod(verificationService, 'create');

  const payload = sanitizeFields(
    req.body ?? {},
    config.writableFields
  );

  payload.verificationType = normalizeType(
    payload.verificationType
  );

  const validatedPayload = await validatePayload(
    'create',
    payload
  );

  const record = await verificationService.create(
    validatedPayload,
    getRequestContext(req)
  );

  if (!record) {
    throw new ControllerError(
      'Verification request could not be created.',
      'VERIFICATION_CREATE_FAILED',
      500
    );
  }

  return sendSuccess(res, {
    message: 'Verification request submitted successfully.',
    data: sanitizeVerification(record)
  }, 201);
});

/* =============================================================================
   UPDATE VERIFICATION REQUEST
============================================================================= */

export const update = controllerHandler(async (req, res) => {
  requireServiceMethod(verificationService, 'update');

  const id = normalizeIdentifier(
    req.params.id,
    'verificationId'
  );

  const payload = sanitizeFields(
    req.body ?? {},
    config.writableFields
  );

  if (Object.keys(payload).length === 0) {
    throw new ControllerError(
      'At least one valid field is required.',
      'EMPTY_UPDATE_PAYLOAD',
      400
    );
  }

  if (payload.verificationType) {
    payload.verificationType = normalizeType(
      payload.verificationType
    );
  }

  const validatedPayload = await validatePayload(
    'update',
    payload
  );

  const record = await verificationService.update(
    id,
    validatedPayload,
    getRequestContext(req)
  );

  if (!record) {
    throw new ControllerError(
      'Verification request was not found or could not be updated.',
      'VERIFICATION_UPDATE_FAILED',
      404
    );
  }

  return sendSuccess(res, {
    message: 'Verification request updated successfully.',
    data: sanitizeVerification(record)
  });
});

/* =============================================================================
   REVIEW VERIFICATION REQUEST
============================================================================= */

export const review = controllerHandler(async (req, res) => {
  assertReviewPermission(req);

  requireServiceMethod(verificationService, 'review');

  const id = normalizeIdentifier(
    req.params.id,
    'verificationId'
  );

  const payload = sanitizeFields(
    req.body ?? {},
    config.reviewFields
  );

  payload.status = normalizeStatus(payload.status);

  if (
    payload.status === 'rejected' &&
    !String(payload.rejectionReason ?? '').trim()
  ) {
    throw new ControllerError(
      'A rejection reason is required.',
      'REJECTION_REASON_REQUIRED',
      400
    );
  }

  if (
    payload.status === 'requires_action' &&
    !String(payload.actionRequiredMessage ?? '').trim()
  ) {
    throw new ControllerError(
      'An action-required message is required.',
      'ACTION_MESSAGE_REQUIRED',
      400
    );
  }

  const record = await verificationService.review(
    id,
    payload,
    getRequestContext(req)
  );

  if (!record) {
    throw new ControllerError(
      'Verification request was not found.',
      'VERIFICATION_NOT_FOUND',
      404
    );
  }

  return sendSuccess(res, {
    message: 'Verification review completed successfully.',
    data: sanitizeVerification(record)
  });
});

/* =============================================================================
   CANCEL VERIFICATION REQUEST
============================================================================= */

export const cancel = controllerHandler(async (req, res) => {
  requireServiceMethod(verificationService, 'cancel');

  const id = normalizeIdentifier(
    req.params.id,
    'verificationId'
  );

  const record = await verificationService.cancel(
    id,
    getRequestContext(req)
  );

  if (!record) {
    throw new ControllerError(
      'Verification request was not found or could not be cancelled.',
      'VERIFICATION_CANCEL_FAILED',
      404
    );
  }

  return sendSuccess(res, {
    message: 'Verification request cancelled successfully.',
    data: sanitizeVerification(record)
  });
});

/* =============================================================================
   GET CURRENT USER VERIFICATION REQUESTS
============================================================================= */

export const listMine = controllerHandler(async (req, res) => {
  requireServiceMethod(verificationService, 'listMine');

  const actorId = getActorId(req);

  if (!actorId) {
    throw new ControllerError(
      'Authentication is required.',
      'AUTHENTICATION_REQUIRED',
      401
    );
  }

  const pagination = normalizeVerificationPagination(req.query);

  const result = await verificationService.listMine(
    actorId,
    pagination,
    getRequestContext(req)
  );

  const { records, total } = getListResult(result);

  return sendSuccess(res, {
    message: 'Your verification requests retrieved successfully.',
    data: sanitizeVerificationList(records),
    meta: createPaginationMeta({
      page: pagination.page,
      limit: pagination.limit,
      total
    })
  });
});

/* =============================================================================
   EXPORTS
============================================================================= */

export const verificationController = Object.freeze({
  list,
  get,
  create,
  update,
  review,
  cancel,
  listMine
});

export default verificationController;
