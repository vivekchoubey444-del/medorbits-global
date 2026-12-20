// =============================================================================
// MEDORBITS GLOBAL
// File: /apps/web/src/hooks/constants.ts
// Version: 1.1.0
//
// Purpose:
//   Shared constants and configuration for frontend hooks.
//
// Design:
//   - Centralized hook configuration.
//   - Consistent API and pagination behavior.
//   - Type-safe query and workflow identifiers.
//   - Immutable configuration values.
//   - No environment-specific secrets.
// =============================================================================

// API CONFIGURATION

export const API_CONSTANTS = {
  DEFAULT_TIMEOUT_MS: 30_000,
  UPLOAD_TIMEOUT_MS: 120_000,
  RETRY_DELAY_MS: 1_000,
  MAX_RETRIES: 2,
} as const;

// PAGINATION

export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MIN_LIMIT: 1,
  MAX_LIMIT: 100,
} as const;

export type PaginationConfig = {
  page: number;
  limit: number;
};

export function normalizePagination(
  page = PAGINATION.DEFAULT_PAGE,
  limit = PAGINATION.DEFAULT_LIMIT,
): PaginationConfig {
  return {
    page: Math.max(PAGINATION.DEFAULT_PAGE, Math.floor(page)),
    limit: Math.min(
      PAGINATION.MAX_LIMIT,
      Math.max(PAGINATION.MIN_LIMIT, Math.floor(limit)),
    ),
  };
}

// REQUEST STATUS

export const REQUEST_STATUS = {
  IDLE: 'idle',
  LOADING: 'loading',
  SUCCESS: 'success',
  ERROR: 'error',
} as const;

export type RequestStatus =
  (typeof REQUEST_STATUS)[keyof typeof REQUEST_STATUS];

// HTTP STATUS

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,
  MOVED_PERMANENTLY: 301,
  FOUND: 302,
  NOT_MODIFIED: 304,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  PAYMENT_REQUIRED: 402,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  GONE: 410,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  VALIDATION_ERROR: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  NOT_IMPLEMENTED: 501,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
  GATEWAY_TIMEOUT: 504,
} as const;

export type HttpStatusCode =
  (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];

// QUERY CONFIGURATION

export const QUERY_CONSTANTS = {
  DEFAULT_STALE_TIME_MS: 30_000,
  DEFAULT_CACHE_TIME_MS: 300_000,
  DEFAULT_RETRY_COUNT: 2,
  SEARCH_DEBOUNCE_MS: 350,
  AUTOSAVE_DEBOUNCE_MS: 800,
} as const;

// QUERY KEY NAMESPACES

export const QUERY_KEYS = {
  AUTH: 'auth',
  USER: 'user',
  PROFILE: 'profile',
  DASHBOARD: 'dashboard',
  COURSES: 'courses',
  COLLEGES: 'colleges',
  UNIVERSITIES: 'universities',
  ADMISSIONS: 'admissions',
  APPLICATIONS: 'applications',
  DOCUMENTS: 'documents',
  SCHOLARSHIPS: 'scholarships',
  JOBS: 'jobs',
  INTERNSHIPS: 'internships',
  RECRUITMENT: 'recruitment',
  NOTIFICATIONS: 'notifications',
  MESSAGES: 'messages',
  PAYMENTS: 'payments',
  ANALYTICS: 'analytics',
  SETTINGS: 'settings',
  SUPPORT: 'support',
} as const;

export type QueryKeyNamespace =
  (typeof QUERY_KEYS)[keyof typeof QUERY_KEYS];

// WORKFLOW STATUS

export const WORKFLOW_STATUS = {
  DRAFT: 'draft',
  PENDING: 'pending',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'under_review',
  VERIFIED: 'verified',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  NEEDS_CORRECTION: 'needs_correction',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const;

export type WorkflowStatus =
  (typeof WORKFLOW_STATUS)[keyof typeof WORKFLOW_STATUS];

// AUTHENTICATION

export const AUTH_CONSTANTS = {
  TOKEN_REFRESH_BUFFER_MS: 60_000,
  SESSION_WARNING_MS: 300_000,
  MAX_LOGIN_ATTEMPTS: 5,
} as const;

// FORM VALIDATION

export const FORM_CONSTANTS = {
  MIN_PASSWORD_LENGTH: 8,
  MAX_PASSWORD_LENGTH: 128,
  MAX_NAME_LENGTH: 100,
  MAX_EMAIL_LENGTH: 254,
  MAX_PHONE_LENGTH: 20,
  MAX_TEXT_LENGTH: 5_000,
} as const;

// FILE UPLOADS

export const UPLOAD_CONSTANTS = {
  MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024,
  MAX_IMAGE_SIZE_BYTES: 5 * 1024 * 1024,
  MAX_DOCUMENT_SIZE_BYTES: 10 * 1024 * 1024,
  ALLOWED_IMAGE_TYPES: [
    'image/jpeg',
    'image/png',
    'image/webp',
  ],
  ALLOWED_DOCUMENT_TYPES: [
    'application/pdf',
    'image/jpeg',
    'image/png',
  ],
} as const;

export type AllowedImageMimeType =
  (typeof UPLOAD_CONSTANTS.ALLOWED_IMAGE_TYPES)[number];

export type AllowedDocumentMimeType =
  (typeof UPLOAD_CONSTANTS.ALLOWED_DOCUMENT_TYPES)[number];

// REAL-TIME CONNECTIONS

export const REALTIME_CONSTANTS = {
  RECONNECT_INITIAL_DELAY_MS: 1_000,
  RECONNECT_MAX_DELAY_MS: 30_000,
  MAX_RECONNECT_ATTEMPTS: 5,
  HEARTBEAT_INTERVAL_MS: 30_000,
} as const;

// SEARCH

export const SEARCH_CONSTANTS = {
  MIN_QUERY_LENGTH: 2,
  MAX_QUERY_LENGTH: 200,
  DEFAULT_RESULT_LIMIT: 10,
} as const;

// LOCAL STORAGE KEYS

export const STORAGE_KEYS = {
  THEME: 'medorbits_theme',
  LANGUAGE: 'medorbits_language',
  ACCESSIBILITY: 'medorbits_accessibility',
  COOKIE_CONSENT: 'medorbits_cookie_consent',
} as const;

export type StorageKey =
  (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

// GENERAL CONFIGURATION

export const GENERAL_CONSTANTS = {
  DEFAULT_LANGUAGE: 'en',
  DEFAULT_CURRENCY: 'INR',
  DEFAULT_COUNTRY: 'IN',
  DEFAULT_TIMEZONE: 'Asia/Kolkata',
  DATE_FORMAT: 'DD MMM YYYY',
  DATE_TIME_FORMAT: 'DD MMM YYYY, hh:mm A',
} as const;

// EXPORTED TYPES

export type RequestStatusValue = RequestStatus;