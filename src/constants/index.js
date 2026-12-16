/**
 * =============================================================================
 * MEDORBITS GLOBAL | CENTRAL CONSTANT REGISTRY
 * File: src/constants/index.js
 * Version: 1.0.0
 *
 * Purpose:
 *   - Centralized application constants.
 *   - Shared frontend and backend identifiers.
 *   - Standardized statuses, roles and permissions.
 *   - Admissions and education classifications.
 *   - API, database and security constants.
 *
 * Architecture:
 *   constants/
 *       └── index.js
 *
 * Principles:
 *   - ES Modules.
 *   - Immutable constant objects.
 *   - No runtime service dependencies.
 *   - No environment secrets.
 *   - No database connections.
 * =============================================================================
 */

// =============================================================================
// APPLICATION IDENTITY
// =============================================================================

export const APP_IDENTITY = Object.freeze({
  NAME: 'MedOrbits Global',
  SHORT_NAME: 'MedOrbits',
  PACKAGE_NAME: 'medorbits',
  VERSION: '3.2.2',
  DESCRIPTION:
    'Medical Education, Admissions, Student Services and Career Guidance Platform',
  MODULE_SYSTEM: 'ESM',
});

// =============================================================================
// ENVIRONMENTS
// =============================================================================

export const ENVIRONMENTS = Object.freeze({
  DEVELOPMENT: 'development',
  TEST: 'test',
  STAGING: 'staging',
  PRODUCTION: 'production',
});

// =============================================================================
// APPLICATION STATUS
// =============================================================================

export const APP_STATUS = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  MAINTENANCE: 'maintenance',
  SUSPENDED: 'suspended',
  DEPRECATED: 'deprecated',
});

// =============================================================================
// API CONSTANTS
// =============================================================================

export const API_CONSTANTS = Object.freeze({
  DEFAULT_VERSION: 'v1',
  DEFAULT_PREFIX: '/api',
  CONTENT_TYPE_JSON: 'application/json',
  ACCEPT_JSON: 'application/json',

  HTTP_METHODS: Object.freeze({
    GET: 'GET',
    POST: 'POST',
    PUT: 'PUT',
    PATCH: 'PATCH',
    DELETE: 'DELETE',
    OPTIONS: 'OPTIONS',
    HEAD: 'HEAD',
  }),

  STATUS_CODES: Object.freeze({
    OK: 200,
    CREATED: 201,
    ACCEPTED: 202,
    NO_CONTENT: 204,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    METHOD_NOT_ALLOWED: 405,
    CONFLICT: 409,
    UNPROCESSABLE_ENTITY: 422,
    TOO_MANY_REQUESTS: 429,
    INTERNAL_SERVER_ERROR: 500,
    BAD_GATEWAY: 502,
    SERVICE_UNAVAILABLE: 503,
    GATEWAY_TIMEOUT: 504,
  }),
});

// =============================================================================
// AUTHENTICATION
// =============================================================================

export const AUTH_CONSTANTS = Object.freeze({
  TOKEN_TYPES: Object.freeze({
    ACCESS: 'access',
    REFRESH: 'refresh',
    RESET: 'password_reset',
    VERIFICATION: 'email_verification',
  }),

  AUTH_METHODS: Object.freeze({
    PASSWORD: 'password',
    OTP: 'otp',
    OAUTH: 'oauth',
  }),

  ACCOUNT_STATUS: Object.freeze({
    ACTIVE: 'active',
    PENDING: 'pending',
    UNVERIFIED: 'unverified',
    LOCKED: 'locked',
    DISABLED: 'disabled',
    SUSPENDED: 'suspended',
  }),

  PASSWORD: Object.freeze({
    MIN_LENGTH: 12,
    MAX_LENGTH: 128,
  }),

  OTP: Object.freeze({
    LENGTH: 6,
    EXPIRY_SECONDS: 300,
    MAX_ATTEMPTS: 5,
  }),
});

// =============================================================================
// USER ROLES
// =============================================================================

export const USER_ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  MANAGER: 'manager',
  COUNSELLOR: 'counsellor',
  ADMISSION_OFFICER: 'admission_officer',
  CAREER_ADVISOR: 'career_advisor',
  RECRUITER: 'recruiter',
  STUDENT: 'student',
  PARENT: 'parent',
  FACULTY: 'faculty',
  UNIVERSITY: 'university',
  GUEST: 'guest',
});

// =============================================================================
// USER STATUS
// =============================================================================

export const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  PENDING: 'pending',
  BLOCKED: 'blocked',
  SUSPENDED: 'suspended',
  DELETED: 'deleted',
});

// =============================================================================
// PERMISSIONS
// =============================================================================

export const PERMISSIONS = Object.freeze({
  USERS_READ: 'users:read',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',

  ADMISSIONS_READ: 'admissions:read',
  ADMISSIONS_CREATE: 'admissions:create',
  ADMISSIONS_UPDATE: 'admissions:update',
  ADMISSIONS_DELETE: 'admissions:delete',

  DOCUMENTS_READ: 'documents:read',
  DOCUMENTS_UPLOAD: 'documents:upload',
  DOCUMENTS_UPDATE: 'documents:update',
  DOCUMENTS_DELETE: 'documents:delete',

  PAYMENTS_READ: 'payments:read',
  PAYMENTS_CREATE: 'payments:create',
  PAYMENTS_REFUND: 'payments:refund',

  REPORTS_READ: 'reports:read',
  REPORTS_EXPORT: 'reports:export',

  SETTINGS_READ: 'settings:read',
  SETTINGS_UPDATE: 'settings:update',

  AUDIT_READ: 'audit:read',
});

// =============================================================================
// ADMISSIONS
// =============================================================================

export const ADMISSION_CONSTANTS = Object.freeze({
  STATUS: Object.freeze({
    DRAFT: 'draft',
    SUBMITTED: 'submitted',
    UNDER_REVIEW: 'under_review',
    DOCUMENT_VERIFICATION: 'document_verification',
    ELIGIBLE: 'eligible',
    INELIGIBLE: 'ineligible',
    APPROVED: 'approved',
    REJECTED: 'rejected',
    WAITLISTED: 'waitlisted',
    CANCELLED: 'cancelled',
    COMPLETED: 'completed',
  }),

  APPLICATION_TYPES: Object.freeze({
    NEW: 'new',
    RENEWAL: 'renewal',
    TRANSFER: 'transfer',
    COUNSELLING: 'counselling',
  }),

  ACADEMIC_SESSIONS: Object.freeze([
    '2025-26',
    '2026-27',
  ]),
});

// =============================================================================
// EDUCATION
// =============================================================================

export const EDUCATION_CONSTANTS = Object.freeze({
  LEVELS: Object.freeze({
    SCHOOL: 'school',
    UNDERGRADUATE: 'undergraduate',
    POSTGRADUATE: 'postgraduate',
    DIPLOMA: 'diploma',
    DOCTORAL: 'doctoral',
    CERTIFICATE: 'certificate',
  }),

  MEDICAL_COURSES: Object.freeze([
    'MBBS',
    'BDS',
    'BAMS',
    'BUMS',
    'BHMS',
    'BSMS',
    'BNYS',
    'MD',
    'MS',
    'MDS',
    'DM',
    'MCh',
  ]),

  OTHER_COURSES: Object.freeze([
    'Nursing',
    'Paramedical',
    'Allied Health Sciences',
    'Pharmacy',
    'Physiotherapy',
    'Medical Laboratory Technology',
  ]),

  EXAMINATIONS: Object.freeze([
    'NEET-UG',
    'NEET-PG',
    'NEET-SS',
    'CUET',
  ]),
});

// =============================================================================
// APPLICATION WORKFLOW
// =============================================================================

export const WORKFLOW_STATUS = Object.freeze({
  PENDING: 'pending',
  INITIATED: 'initiated',
  IN_PROGRESS: 'in_progress',
  UNDER_REVIEW: 'under_review',
  ON_HOLD: 'on_hold',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
});

// =============================================================================
// DOCUMENT MANAGEMENT
// =============================================================================

export const DOCUMENT_CONSTANTS = Object.freeze({
  STATUS: Object.freeze({
    PENDING: 'pending',
    UPLOADED: 'uploaded',
    UNDER_REVIEW: 'under_review',
    VERIFIED: 'verified',
    REJECTED: 'rejected',
    EXPIRED: 'expired',
  }),

  ALLOWED_EXTENSIONS: Object.freeze([
    '.pdf',
    '.jpg',
    '.jpeg',
    '.png',
  ]),

  MIME_TYPES: Object.freeze([
    'application/pdf',
    'image/jpeg',
    'image/png',
  ]),

  DEFAULT_MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024,
});

// =============================================================================
// PAYMENT
// =============================================================================

export const PAYMENT_CONSTANTS = Object.freeze({
  STATUS: Object.freeze({
    PENDING: 'pending',
    PROCESSING: 'processing',
    SUCCESS: 'success',
    FAILED: 'failed',
    CANCELLED: 'cancelled',
    REFUNDED: 'refunded',
    PARTIALLY_REFUNDED: 'partially_refunded',
  }),

  METHODS: Object.freeze({
    UPI: 'upi',
    CARD: 'card',
    NET_BANKING: 'net_banking',
    WALLET: 'wallet',
    BANK_TRANSFER: 'bank_transfer',
  }),

  CURRENCY: 'INR',
});

// =============================================================================
// DATABASE
// =============================================================================

export const DATABASE_CONSTANTS = Object.freeze({
  PROVIDER: 'postgresql',
  DRIVER: 'pg',

  TRANSACTION_ISOLATION: Object.freeze({
    READ_UNCOMMITTED: 'READ UNCOMMITTED',
    READ_COMMITTED: 'READ COMMITTED',
    REPEATABLE_READ: 'REPEATABLE READ',
    SERIALIZABLE: 'SERIALIZABLE',
  }),

  CONNECTION_STATUS: Object.freeze({
    INITIALIZED: 'initialized',
    CONNECTED: 'connected',
    DISCONNECTED: 'disconnected',
    DEGRADED: 'degraded',
    FAILED: 'failed',
  }),

  MIGRATION_STATUS: Object.freeze({
    PENDING: 'pending',
    APPLIED: 'applied',
    FAILED: 'failed',
    SKIPPED: 'skipped',
  }),
});

// =============================================================================
// TRANSACTIONS
// =============================================================================

export const TRANSACTION_CONSTANTS = Object.freeze({
  STATUS: Object.freeze({
    PENDING: 'pending',
    ACTIVE: 'active',
    COMMITTED: 'committed',
    ROLLED_BACK: 'rolled_back',
    FAILED: 'failed',
  }),

  DEFAULT_MAX_ATTEMPTS: 3,

  RETRYABLE_POSTGRES_CODES: Object.freeze([
    '40001',
    '40P01',
    '55P03',
  ]),
});

// =============================================================================
// NOTIFICATIONS
// =============================================================================

export const NOTIFICATION_CONSTANTS = Object.freeze({
  CHANNELS: Object.freeze({
    EMAIL: 'email',
    SMS: 'sms',
    PUSH: 'push',
    IN_APP: 'in_app',
  }),

  STATUS: Object.freeze({
    PENDING: 'pending',
    QUEUED: 'queued',
    SENT: 'sent',
    DELIVERED: 'delivered',
    FAILED: 'failed',
    READ: 'read',
  }),

  PRIORITY: Object.freeze({
    LOW: 'low',
    NORMAL: 'normal',
    HIGH: 'high',
    CRITICAL: 'critical',
  }),
});

// =============================================================================
// CAREER AND RECRUITMENT
// =============================================================================

export const CAREER_CONSTANTS = Object.freeze({
  APPLICATION_STATUS: Object.freeze({
    APPLIED: 'applied',
    SCREENING: 'screening',
    SHORTLISTED: 'shortlisted',
    INTERVIEW: 'interview',
    SELECTED: 'selected',
    REJECTED: 'rejected',
    WITHDRAWN: 'withdrawn',
  }),

  EMPLOYMENT_TYPES: Object.freeze([
    'full_time',
    'part_time',
    'contract',
    'internship',
    'remote',
  ]),
});

// =============================================================================
// LANGUAGES
// =============================================================================

export const LANGUAGE_CONSTANTS = Object.freeze({
  DEFAULT: 'en',

  SUPPORTED: Object.freeze([
    'en',
    'hi',
    'bn',
    'as',
    'ne',
    'mr',
    'gu',
    'pa',
    'ur',
    'or',
    'ps',
    'fa',
    'fr',
    'de',
    'es',
    'zh',
    'ar',
    'ru',
    'ka',
    'kk',
    'uz',
    'ky',
  ]),

  RTL: Object.freeze([
    'ur',
    'fa',
    'ar',
  ]),
});

// =============================================================================
// SECURITY
// =============================================================================

export const SECURITY_CONSTANTS = Object.freeze({
  DEFAULT_RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000,
  DEFAULT_RATE_LIMIT_MAX_REQUESTS: 100,

  REQUEST_ID_HEADER: 'x-request-id',

  SECURITY_HEADERS: Object.freeze({
    CONTENT_TYPE: 'X-Content-Type-Options',
    FRAME_OPTIONS: 'X-Frame-Options',
    REFERRER_POLICY: 'Referrer-Policy',
  }),
});

// =============================================================================
// LOGGING
// =============================================================================

export const LOG_LEVELS = Object.freeze({
  ERROR: 'error',
  WARN: 'warn',
  INFO: 'info',
  HTTP: 'http',
  DEBUG: 'debug',
  TRACE: 'trace',
});

// =============================================================================
// FILE SYSTEM
// =============================================================================

export const FILE_CONSTANTS = Object.freeze({
  DEFAULT_ENCODING: 'utf-8',

  TYPES: Object.freeze({
    JSON: 'application/json',
    PDF: 'application/pdf',
    CSV: 'text/csv',
    TEXT: 'text/plain',
  }),
});

// =============================================================================
// TIME
// =============================================================================

export const TIME_CONSTANTS = Object.freeze({
  SECOND: 1000,
  MINUTE: 60 * 1000,
  HOUR: 60 * 60 * 1000,
  DAY: 24 * 60 * 60 * 1000,
  WEEK: 7 * 24 * 60 * 60 * 1000,
});

// =============================================================================
// PAGINATION
// =============================================================================

export const PAGINATION_CONSTANTS = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
});

// =============================================================================
// ERROR CODES
// =============================================================================

export const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR: 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR: 'AUTHORIZATION_ERROR',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  RESOURCE_CONFLICT: 'RESOURCE_CONFLICT',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  DATABASE_ERROR: 'DATABASE_ERROR',
  TRANSACTION_ERROR: 'TRANSACTION_ERROR',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
});

// =============================================================================
// EVENT NAMES
// =============================================================================

export const EVENT_NAMES = Object.freeze({
  USER_CREATED: 'user.created',
  USER_UPDATED: 'user.updated',
  USER_DELETED: 'user.deleted',

  APPLICATION_SUBMITTED: 'application.submitted',
  APPLICATION_APPROVED: 'application.approved',
  APPLICATION_REJECTED: 'application.rejected',

  DOCUMENT_UPLOADED: 'document.uploaded',
  DOCUMENT_VERIFIED: 'document.verified',

  PAYMENT_INITIATED: 'payment.initiated',
  PAYMENT_COMPLETED: 'payment.completed',
  PAYMENT_FAILED: 'payment.failed',

  NOTIFICATION_SENT: 'notification.sent',
});

// =============================================================================
// CENTRAL NAMESPACE
// =============================================================================

export const CONSTANTS = Object.freeze({
  APP: APP_IDENTITY,
  ENVIRONMENTS,
  APP_STATUS,

  API: API_CONSTANTS,

  AUTH: AUTH_CONSTANTS,
  USER_ROLES,
  USER_STATUS,
  PERMISSIONS,

  ADMISSIONS: ADMISSION_CONSTANTS,
  EDUCATION: EDUCATION_CONSTANTS,
  WORKFLOW_STATUS,

  DOCUMENTS: DOCUMENT_CONSTANTS,
  PAYMENTS: PAYMENT_CONSTANTS,

  DATABASE: DATABASE_CONSTANTS,
  TRANSACTIONS: TRANSACTION_CONSTANTS,

  NOTIFICATIONS: NOTIFICATION_CONSTANTS,
  CAREERS: CAREER_CONSTANTS,

  LANGUAGES: LANGUAGE_CONSTANTS,
  SECURITY: SECURITY_CONSTANTS,
  LOG_LEVELS,
  FILES: FILE_CONSTANTS,
  TIME: TIME_CONSTANTS,
  PAGINATION: PAGINATION_CONSTANTS,

  ERRORS: ERROR_CODES,
  EVENTS: EVENT_NAMES,
});

// =============================================================================
// CONSTANT UTILITIES
// =============================================================================

export function isSupportedLanguage(language) {
  return LANGUAGE_CONSTANTS.SUPPORTED.includes(
    language,
  );
}

export function isRightToLeftLanguage(language) {
  return LANGUAGE_CONSTANTS.RTL.includes(
    language,
  );
}

export function isValidUserRole(role) {
  return Object.values(USER_ROLES).includes(role);
}

export function isValidEnvironment(environment) {
  return Object.values(ENVIRONMENTS).includes(
    environment,
  );
}

export function isValidIsolationLevel(level) {
  return Object.values(
    DATABASE_CONSTANTS.TRANSACTION_ISOLATION,
  ).includes(level);
}

export function getPaginationConfig(
  page = PAGINATION_CONSTANTS.DEFAULT_PAGE,
  limit = PAGINATION_CONSTANTS.DEFAULT_LIMIT,
) {
  const safePage =
    Number.isInteger(page) && page > 0
      ? page
      : PAGINATION_CONSTANTS.DEFAULT_PAGE;

  const safeLimit =
    Number.isInteger(limit) && limit > 0
      ? Math.min(limit, PAGINATION_CONSTANTS.MAX_LIMIT)
      : PAGINATION_CONSTANTS.DEFAULT_LIMIT;

  return Object.freeze({
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  });
}

// =============================================================================
// VALIDATION
// =============================================================================

export function validateConstants() {
  const checks = {
    applicationIdentity:
      Boolean(APP_IDENTITY.NAME && APP_IDENTITY.VERSION),

    environments:
      Object.values(ENVIRONMENTS).length > 0,

    userRoles:
      Object.values(USER_ROLES).length > 0,

    permissions:
      Object.values(PERMISSIONS).length > 0,

    education:
      EDUCATION_CONSTANTS.MEDICAL_COURSES.length > 0,

    languages:
      LANGUAGE_CONSTANTS.SUPPORTED.includes(
        LANGUAGE_CONSTANTS.DEFAULT,
      ),

    database:
      DATABASE_CONSTANTS.PROVIDER === 'postgresql',

    transactionIsolation:
      Object.values(
        DATABASE_CONSTANTS.TRANSACTION_ISOLATION,
      ).length === 4,
  };

  const failedChecks = Object.entries(checks)
    .filter(([, passed]) => !passed)
    .map(([name]) => name);

  return Object.freeze({
    valid: failedChecks.length === 0,
    checks: Object.freeze(checks),
    failedChecks: Object.freeze(failedChecks),
    module: 'constants',
    version: '1.0.0',
  });
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export default CONSTANTS;
