/**
 * MedOrbits -- Shared Test Mocks
 * File: tests/mocks.js
 *
 * Purpose:
 *   Centralized mock responses, API payloads, request objects,
 *   and reusable test fixtures.
 *
 * Usage:
 *   import { mockResponses } from './mocks.js';
 *
 * Rules:
 *   - Never use real production credentials.
 *   - Never include real user or patient information.
 *   - Keep fixtures deterministic and isolated.
 */

const freeze = (value) => {
  if (
    value === null ||
    typeof value !== 'object' ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  Object.values(value).forEach(freeze);

  return Object.freeze(value);
};

/**
 * Standard API response fixtures.
 */
export const mockResponses = freeze({
  success: {
    status: 200,
    data: {
      success: true,
      message: 'Success',
    },
  },

  created: {
    status: 201,
    data: {
      success: true,
      message: 'Resource created successfully',
    },
  },

  accepted: {
    status: 202,
    data: {
      success: true,
      message: 'Request accepted',
    },
  },

  noContent: {
    status: 204,
    data: null,
  },

  badRequest: {
    status: 400,
    data: {
      success: false,
      error: 'Bad request',
      code: 'BAD_REQUEST',
    },
  },

  unauthorized: {
    status: 401,
    data: {
      success: false,
      error: 'Unauthorized',
      code: 'UNAUTHORIZED',
    },
  },

  forbidden: {
    status: 403,
    data: {
      success: false,
      error: 'Forbidden',
      code: 'FORBIDDEN',
    },
  },

  notFound: {
    status: 404,
    data: {
      success: false,
      error: 'Not found',
      code: 'NOT_FOUND',
    },
  },

  conflict: {
    status: 409,
    data: {
      success: false,
      error: 'Resource conflict',
      code: 'CONFLICT',
    },
  },

  validationError: {
    status: 422,
    data: {
      success: false,
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: [],
    },
  },

  rateLimited: {
    status: 429,
    data: {
      success: false,
      error: 'Too many requests',
      code: 'RATE_LIMITED',
    },
  },

  serverError: {
    status: 500,
    data: {
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR',
    },
  },

  serviceUnavailable: {
    status: 503,
    data: {
      success: false,
      error: 'Service temporarily unavailable',
      code: 'SERVICE_UNAVAILABLE',
    },
  },
});

/**
 * Generic test user.
 * All values are synthetic.
 */
export const mockUser = freeze({
  id: 'test-user-001',
  name: 'Test User',
  email: 'test.user@example.test',
  role: 'student',
  status: 'active',
  emailVerified: true,
  createdAt: '2026-01-01T00:00:00.000Z',
});

/**
 * Generic test administrator.
 */
export const mockAdmin = freeze({
  id: 'test-admin-001',
  name: 'Test Administrator',
  email: 'test.admin@example.test',
  role: 'admin',
  status: 'active',
  emailVerified: true,
});

/**
 * Synthetic admission application.
 */
export const mockApplication = freeze({
  id: 'test-application-001',
  applicationNumber: 'MO-TEST-0001',
  applicantName: 'Test Applicant',
  email: 'applicant@example.test',
  course: 'MBBS',
  admissionSession: '2026-27',
  status: 'submitted',
  createdAt: '2026-01-01T00:00:00.000Z',
});

/**
 * Synthetic course record.
 */
export const mockCourse = freeze({
  id: 'test-course-001',
  name: 'Bachelor of Medicine and Bachelor of Surgery',
  shortName: 'MBBS',
  category: 'medical',
  level: 'undergraduate',
  durationYears: 5.5,
  status: 'active',
});

/**
 * Synthetic college record.
 */
export const mockCollege = freeze({
  id: 'test-college-001',
  name: 'Example Medical College',
  city: 'Test City',
  state: 'Test State',
  country: 'India',
  institutionType: 'medical',
  status: 'active',
});

/**
 * Generic API request fixture.
 */
export const mockRequest = freeze({
  method: 'GET',
  originalUrl: '/api/v1/test',
  path: '/api/v1/test',
  headers: {
    'content-type': 'application/json',
  },
  params: {},
  query: {},
  body: {},
  user: null,
});

/**
 * Generic authenticated request fixture.
 */
export const mockAuthenticatedRequest = freeze({
  ...mockRequest,
  user: mockUser,
});

/**
 * Generic pagination fixture.
 */
export const mockPagination = freeze({
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
});

/**
 * Generic database result fixtures.
 */
export const mockDatabaseResults = freeze({
  empty: [],
  single: [{ id: 'test-record-001' }],
  multiple: [
    { id: 'test-record-001' },
    { id: 'test-record-002' },
  ],
});

/**
 * Generic external service responses.
 */
export const mockExternalServices = freeze({
  email: {
    success: {
      accepted: true,
      messageId: 'test-message-001',
    },
    failure: {
      accepted: false,
      error: 'Email delivery failed',
    },
  },

  payment: {
    success: {
      id: 'test-payment-001',
      status: 'captured',
      amount: 10000,
      currency: 'INR',
    },
    failure: {
      id: 'test-payment-failed-001',
      status: 'failed',
      error: 'Payment could not be completed',
    },
  },

  storage: {
    success: {
      key: 'test-files/document-001.pdf',
      uploaded: true,
    },
    failure: {
      uploaded: false,
      error: 'File upload failed',
    },
  },
});

/**
 * Create an isolated mutable copy of a fixture.
 *
 * Useful when an individual test needs to modify mock data.
 *
 * @param {unknown} fixture
 * @returns {unknown}
 */
export function cloneMock(fixture) {
  if (typeof structuredClone === 'function') {
    return structuredClone(fixture);
  }

  return JSON.parse(JSON.stringify(fixture));
}

/**
 * Create a standardized mock API response.
 *
 * @param {number} status
 * @param {object|null} data
 * @param {object} [overrides]
 * @returns {object}
 */
export function createMockResponse(status, data, overrides = {}) {
  if (
    !Number.isInteger(status) ||
    status < 100 ||
    status > 599
  ) {
    throw new TypeError('A valid HTTP status code is required.');
  }

  return {
    status,
    data,
    ...overrides,
  };
}

/**
 * Create a synthetic error response.
 *
 * @param {number} status
 * @param {string} message
 * @param {string} [code]
 * @returns {object}
 */
export function createMockError(status, message, code = 'TEST_ERROR') {
  if (typeof message !== 'string' || !message.trim()) {
    throw new TypeError('A non-empty error message is required.');
  }

  return createMockResponse(status, {
    success: false,
    error: message,
    code,
  });
}

export default freeze({
  mockResponses,
  mockUser,
  mockAdmin,
  mockApplication,
  mockCourse,
  mockCollege,
  mockRequest,
  mockAuthenticatedRequest,
  mockPagination,
  mockDatabaseResults,
  mockExternalServices,
  cloneMock,
  createMockResponse,
  createMockError,
});
