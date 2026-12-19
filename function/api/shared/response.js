'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/api/shared/response.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Standardized serverless API response utilities.
 *
 * Features:
 *   - Consistent JSON response structure
 *   - Standard HTTP status handling
 *   - Request ID propagation
 *   - Security headers
 *   - CORS support
 *   - Safe error responses
 *   - No sensitive information in production errors
 * =============================================================================
 */

const crypto = require('node:crypto');

const DEFAULT_HEADERS = Object.freeze({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
});

const STATUS_MESSAGES = Object.freeze({
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  204: 'No Content',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  413: 'Payload Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
});

const ERROR_CODES = Object.freeze({
  BAD_REQUEST: 'INVALID_REQUEST',
  UNAUTHORIZED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'RESOURCE_NOT_FOUND',
  METHOD_NOT_ALLOWED: 'METHOD_NOT_ALLOWED',
  CONFLICT: 'CONFLICT',
  VALIDATION: 'VALIDATION_ERROR',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL: 'INTERNAL_ERROR',
  UNAVAILABLE: 'SERVICE_UNAVAILABLE',
});

function normalizeStatus(status) {
  const value = Number(status);

  if (
    !Number.isInteger(value) ||
    value < 100 ||
    value > 599
  ) {
    return 500;
  }

  return value;
}

function normalizeHeaders(headers = {}) {
  const result = { ...DEFAULT_HEADERS };

  if (!headers || typeof headers !== 'object') {
    return result;
  }

  for (const [key, value] of Object.entries(headers)) {
    if (
      typeof key === 'string' &&
      value !== undefined &&
      value !== null
    ) {
      result[key] = String(value);
    }
  }

  return result;
}

function getRequestId(req) {
  const suppliedId =
    req?.headers?.['x-request-id'] ||
    req?.headers?.['X-Request-Id'];

  if (
    typeof suppliedId === 'string' &&
    /^[a-zA-Z0-9._-]{1,128}$/.test(suppliedId)
  ) {
    return suppliedId;
  }

  return crypto.randomUUID();
}

function getCorsHeaders(req, options = {}) {
  const origin = req?.headers?.origin;

  const allowedOrigins = Array.isArray(options.allowedOrigins)
    ? options.allowedOrigins
    : [];

  const headers = {};

  if (
    typeof origin === 'string' &&
    allowedOrigins.includes(origin)
  ) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers.Vary = 'Origin';
  }

  if (options.allowCredentials === true) {
    headers['Access-Control-Allow-Credentials'] = 'true';
  }

  headers['Access-Control-Allow-Methods'] =
    options.allowedMethods ||
    'GET, POST, PATCH, PUT, DELETE, OPTIONS';

  headers['Access-Control-Allow-Headers'] =
    options.allowedHeaders ||
    'Content-Type, Authorization, X-Request-Id';

  headers['Access-Control-Max-Age'] = '600';

  return headers;
}

function createResponse(req, status, body, options = {}) {
  const statusCode = normalizeStatus(status);
  const requestId = getRequestId(req);

  const headers = {
    ...getCorsHeaders(req, options.cors),
    ...normalizeHeaders(options.headers),
    'X-Request-Id': requestId,
  };

  if (statusCode === 204 || statusCode === 304) {
    return {
      statusCode,
      headers,
      body: '',
    };
  }

  const payload = {
    ...(
      body && typeof body === 'object' && !Array.isArray(body)
        ? body
        : { data: body ?? null }
    ),
    meta: {
      ...(
        body?.meta && typeof body.meta === 'object'
          ? body.meta
          : {}
      ),
      requestId,
    },
  };

  return {
    statusCode,
    headers,
    body: JSON.stringify(payload),
  };
}

function success(req, data = null, options = {}) {
  const status = normalizeStatus(options.status || 200);

  return createResponse(
    req,
    status,
    {
      success: true,
      message: options.message || STATUS_MESSAGES[status] || 'Success',
      data,
    },
    options
  );
}

function created(req, data = null, options = {}) {
  return success(req, data, {
    ...options,
    status: 201,
    message: options.message || 'Resource created successfully.',
  });
}

function accepted(req, data = null, options = {}) {
  return success(req, data, {
    ...options,
    status: 202,
    message: options.message || 'Request accepted.',
  });
}

function noContent(req, options = {}) {
  return createResponse(req, 204, null, options);
}

function error(req, status, code, message, details = [], options = {}) {
  const statusCode = normalizeStatus(status);

  const safeDetails = Array.isArray(details)
    ? details.filter((item) => (
        item &&
        typeof item === 'object' &&
        !Array.isArray(item)
      ))
    : [];

  return createResponse(
    req,
    statusCode,
    {
      success: false,
      error: {
        code: code || ERROR_CODES.INTERNAL,
        message:
          message ||
          STATUS_MESSAGES[statusCode] ||
          'An unexpected error occurred.',
        details: safeDetails,
      },
    },
    options
  );
}

function badRequest(req, message = 'Invalid request.', details = [], options = {}) {
  return error(
    req,
    400,
    ERROR_CODES.BAD_REQUEST,
    message,
    details,
    options
  );
}

function unauthorized(req, message = 'Authentication is required.', options = {}) {
  return error(
    req,
    401,
    ERROR_CODES.UNAUTHORIZED,
    message,
    [],
    options
  );
}

function forbidden(req, message = 'You do not have permission to perform this action.', options = {}) {
  return error(
    req,
    403,
    ERROR_CODES.FORBIDDEN,
    message,
    [],
    options
  );
}

function notFound(req, message = 'The requested resource was not found.', options = {}) {
  return error(
    req,
    404,
    ERROR_CODES.NOT_FOUND,
    message,
    [],
    options
  );
}

function methodNotAllowed(req, allowedMethods = [], options = {}) {
  const methods = Array.isArray(allowedMethods)
    ? allowedMethods.filter((method) => typeof method === 'string')
    : [];

  return error(
    req,
    405,
    ERROR_CODES.METHOD_NOT_ALLOWED,
    'The requested HTTP method is not allowed.',
    [],
    {
      ...options,
      headers: {
        ...options.headers,
        ...(methods.length
          ? { Allow: methods.join(', ') }
          : {}),
      },
    }
  );
}

function conflict(req, message = 'The request conflicts with the current resource state.', details = [], options = {}) {
  return error(
    req,
    409,
    ERROR_CODES.CONFLICT,
    message,
    details,
    options
  );
}

function validationError(req, details = [], message = 'Validation failed.', options = {}) {
  return error(
    req,
    422,
    ERROR_CODES.VALIDATION,
    message,
    details,
    options
  );
}

function rateLimited(req, retryAfter = 60, options = {}) {
  const seconds = Math.max(1, Math.min(Number(retryAfter) || 60, 86400));

  return error(
    req,
    429,
    ERROR_CODES.RATE_LIMITED,
    'Too many requests. Please try again later.',
    [],
    {
      ...options,
      headers: {
        ...options.headers,
        'Retry-After': String(seconds),
      },
    }
  );
}

function serverError(req, options = {}) {
  const isDevelopment = process.env.NODE_ENV === 'development';

  const message = isDevelopment && options.debugMessage
    ? String(options.debugMessage)
    : 'An unexpected server error occurred.';

  return error(
    req,
    500,
    ERROR_CODES.INTERNAL,
    message,
    [],
    options
  );
}

function serviceUnavailable(req, options = {}) {
  return error(
    req,
    503,
    ERROR_CODES.UNAVAILABLE,
    'The service is temporarily unavailable.',
    [],
    options
  );
}

function handleOptions(req, options = {}) {
  return {
    statusCode: 204,
    headers: {
      ...getCorsHeaders(req, options.cors),
      ...normalizeHeaders(options.headers),
      'X-Request-Id': getRequestId(req),
    },
    body: '',
  };
}

module.exports = Object.freeze({
  DEFAULT_HEADERS,
  STATUS_MESSAGES,
  ERROR_CODES,

  createResponse,

  success,
  created,
  accepted,
  noContent,

  error,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  methodNotAllowed,
  conflict,
  validationError,
  rateLimited,
  serverError,
  serviceUnavailable,

  getRequestId,
  getCorsHeaders,
  handleOptions,
});
