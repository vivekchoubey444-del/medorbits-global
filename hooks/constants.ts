/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /hooks/constants.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Shared constants for frontend hooks.
 *
 * Design:
 *   - Centralized hook configuration.
 *   - Consistent API and pagination behavior.
 *   - Type-safe query and workflow identifiers.
 *   - No environment-specific secrets.
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* API CONFIGURATION                                                          */
/* -------------------------------------------------------------------------- */

export const API_CONSTANTS = {
  DEFAULT_TIMEOUT_MS: 30_000,
  UPLOAD_TIMEOUT_MS: 120_000,
  RETRY_DELAY_MS: 1_000,
  MAX_RETRIES: 2,
} as const;

/* -------------------------------------------------------------------------- */
/* PAGINATION                                                                 */
/* -------------------------------------------------------------------------- */

export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MAX_LIMIT: 100,
  MIN_LIMIT: 1,
} as const;

/* -------------------------------------------------------------------------- */
/* REQUEST STATUS                                                             */
/* -------------------------------------------------------------------------- */

export const REQUEST_STATUS = {
  IDLE: 'idle',
  LOADING: 'loading',
  SUCCESS: 'success',
  ERROR: 'error',
} as const;

export type RequestStatus =
  (typeof REQUEST_STATUS)[keyof typeof REQUEST_STATUS];

/* -------------------------------------------------------------------------- */
/* HTTP STATUS                                                                */
/* -------------------------------------------------------------------------- */

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION_ERROR: 422,
  RATE_LIMITED: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

/* -------------------------------------------------------------------------- */
/* QUERY CONFIGURATION                                                        */
/* -------------------------------------------------------------------------- */

export const QUERY_CONSTANTS = {
  DEFAULT_STALE_TIME_MS: 30_000,
  DEFAULT_CACHE_TIME_MS: 300_000,
  DEFAULT_RETRY_COUNT: 2,
  SEARCH_DEBOUNCE_MS: 350,
  AUTOSAVE_DEBOUNCE_MS: 800,
} as const;

/**
 * Stable query-key namespace.
 *
 * Extend this object when adding new hook domains.
 */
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

/* -------------------------------------------------------------------------- */
/* WORKFLOW STATES                                                            */
/* -------------------------------------------------------------------------- */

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

/* -------------------------------------------------------------------------- */
/* AUTHENTICATION                                                             */
/* -------------------------------------------------------------------------- */

export const AUTH_CONSTANTS = {
  TOKEN_REFRESH_BUFFER_MS: 60_000,
  SESSION_WARNING_MS: 300_000,
  MAX_LOGIN_ATTEMPTS: 5,
} as const;

/* -------------------------------------------------------------------------- */
/* FORM VALIDATION                                                            */
/* -------------------------------------------------------------------------- */

export const FORM_CONSTANTS = {
  MIN_PASSWORD_LENGTH: 8,
  MAX_PASSWORD_LENGTH: 128,
  MAX_NAME_LENGTH: 100,
  MAX_EMAIL_LENGTH: 254,
  MAX_PHONE_LENGTH: 20,
  MAX_TEXT_LENGTH: 5_000,
} as const;

/* -------------------------------------------------------------------------- */
/* FILE UPLOADS                                                               */
/* -------------------------------------------------------------------------- */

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

/* -------------------------------------------------------------------------- */
/* REAL-TIME CONNECTIONS                                                      */
/* -------------------------------------------------------------------------- */

export const REALTIME_CONSTANTS = {
  RECONNECT_INITIAL_DELAY_MS: 1_000,
  RECONNECT_MAX_DELAY_MS: 30_000,
  MAX_RECONNECT_ATTEMPTS: 5,
  HEARTBEAT_INTERVAL_MS: 30_000,
} as const;

/* -------------------------------------------------------------------------- */
/* SEARCH                                                                     */
/* -------------------------------------------------------------------------- */

export const SEARCH_CONSTANTS = {
  MIN_QUERY_LENGTH: 2,
  MAX_QUERY_LENGTH: 200,
  DEFAULT_RESULT_LIMIT: 10,
} as const;

/* -------------------------------------------------------------------------- */
/* LOCAL STORAGE KEYS                                                         */
/* -------------------------------------------------------------------------- */

export const STORAGE_KEYS = {
  THEME: 'medorbits_theme',
  LANGUAGE: 'medorbits_language',
  ACCESSIBILITY: 'medorbits_accessibility',
  COOKIE_CONSENT: 'medorbits_cookie_consent',
} as const;

/* -------------------------------------------------------------------------- */
/* GENERAL                                                                    */
/* -------------------------------------------------------------------------- */

export const GENERAL_CONSTANTS = {
  DEFAULT_LANGUAGE: 'en',
  DEFAULT_CURRENCY: 'INR',
  DEFAULT_COUNTRY: 'IN',
  DEFAULT_TIMEZONE: 'Asia/Kolkata',
  DATE_FORMAT: 'DD MMM YYYY',
  DATE_TIME_FORMAT: 'DD MMM YYYY, hh:mm A',
} as const;

/* -------------------------------------------------------------------------- */
/* TYPE EXPORTS                                                               */
/* -------------------------------------------------------------------------- */

export type QueryKeyNamespace =
  (typeof QUERY_KEYS)[keyof typeof QUERY_KEYS];

export type RequestStatusValue =
  (typeof REQUEST_STATUS)[keyof typeof REQUEST_STATUS];

export type HttpStatusCode =
  (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];

/* =============================================================================
 * END OF FILE
 * =============================================================================
 */
