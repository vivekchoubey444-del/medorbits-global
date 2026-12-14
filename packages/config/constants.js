/**
 * MedOrbits -- Application Constants
 * File: /config/constants.js
 * Version: 3.1.0
 *
 * Purpose:
 * Centralized, immutable constants shared across MedOrbits.
 *
 * Compatibility:
 * - Node.js >= 22
 * - ES Modules
 *
 * Security:
 * - No credentials or secret values.
 * - Runtime secrets must come from validated environment variables.
 */

const freeze = (value) => {
  if (
    value === null ||
    typeof value !== "object" ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  Object.freeze(value);

  for (const nestedValue of Object.values(value)) {
    freeze(nestedValue);
  }

  return value;
};

// ============================================================
// APPLICATION
// ============================================================

export const APP = freeze({
  NAME: "MedOrbits",
  VERSION: "3.1.0",
  DESCRIPTION: "Medical Education and Career Guidance Platform",
  DEFAULT_LOCALE: "en",
  DEFAULT_TIMEZONE: "Asia/Kolkata",
  DEFAULT_CURRENCY: "INR",
  DEFAULT_COUNTRY: "IN",
});

// ============================================================
// ENVIRONMENTS
// ============================================================

export const ENVIRONMENTS = freeze({
  DEVELOPMENT: "development",
  TEST: "test",
  PRODUCTION: "production",
});

// ============================================================
// LOGGING
// ============================================================

export const LOG_LEVELS = freeze({
  FATAL: "fatal",
  ERROR: "error",
  WARN: "warn",
  INFO: "info",
  DEBUG: "debug",
  TRACE: "trace",
  SILENT: "silent",
});

// ============================================================
// HTTP
// ============================================================

export const HTTP_METHODS = freeze({
  GET: "GET",
  POST: "POST",
  PUT: "PUT",
  PATCH: "PATCH",
  DELETE: "DELETE",
  OPTIONS: "OPTIONS",
  HEAD: "HEAD",
});

export const HTTP_STATUS = freeze({
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,

  MOVED_PERMANENTLY: 301,
  FOUND: 302,
  NOT_MODIFIED: 304,

  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  GONE: 410,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,

  INTERNAL_SERVER_ERROR: 500,
  NOT_IMPLEMENTED: 501,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
  GATEWAY_TIMEOUT: 504,
});

// ============================================================
// API
// ============================================================

export const API = freeze({
  PREFIX: "/api",
  VERSION: "v1",
  VERSIONED_PREFIX: "/api/v1",

  ROUTES: {
    HEALTH: "/health",

    AUTH: "/auth",
    USERS: "/users",
    ROLES: "/roles",
    PERMISSIONS: "/permissions",
    PROFILES: "/profiles",

    STUDENTS: "/students",
    PARENTS: "/parents",
    COUNSELLORS: "/counsellors",
    CONSULTANTS: "/consultants",

    COURSES: "/courses",
    COLLEGES: "/colleges",
    UNIVERSITIES: "/universities",
    ADMISSIONS: "/admissions",
    COUNSELLING: "/counselling",
    ENTRANCE_EXAMS: "/entrance-exams",
    SCHOLARSHIPS: "/scholarships",

    APPLICATIONS: "/applications",
    DOCUMENTS: "/documents",
    DOCUMENT_VERIFICATION: "/document-verification",

    PAYMENTS: "/payments",
    SUBSCRIPTIONS: "/subscriptions",
    INVOICES: "/invoices",
    REFUNDS: "/refunds",

    NOTIFICATIONS: "/notifications",
    ENQUIRIES: "/enquiries",
    SUPPORT: "/support",

    CAREERS: "/careers",
    JOBS: "/jobs",
    RECRUITMENT: "/recruitment",

    CONTENT: "/content",
    PUBLISHING: "/publishing",
    MEDIA: "/media",

    SEARCH: "/search",
    REPORTS: "/reports",
    ANALYTICS: "/analytics",
    AUDIT: "/audit",
    WEBHOOKS: "/webhooks",
  },
});

// ============================================================
// AUTHENTICATION
// ============================================================

export const AUTH = freeze({
  TOKEN_TYPES: {
    ACCESS: "access",
    REFRESH: "refresh",
  },

  HEADER_NAME: "authorization",
  BEARER_PREFIX: "Bearer ",

  PASSWORD_MIN_LENGTH: 12,
  PASSWORD_MAX_LENGTH: 128,

  DEFAULT_SESSION_COOKIE: "medorbits.sid",
  DEFAULT_SESSION_MAX_AGE_MS: 24 * 60 * 60 * 1000,

  MAX_LOGIN_ATTEMPTS: 5,
  LOGIN_LOCKOUT_MS: 15 * 60 * 1000,

  ACCESS_TOKEN_DEFAULT_TTL: "15m",
  REFRESH_TOKEN_DEFAULT_TTL: "7d",

  PASSWORD_HASH_ROUNDS: 12,

  MFA_METHODS: [
    "totp",
    "email",
    "sms",
  ],
});

// ============================================================
// USER ROLES
// ============================================================

export const USER_ROLES = freeze({
  STUDENT: "student",
  PARENT: "parent",
  COUNSELLOR: "counsellor",
  CONSULTANT: "consultant",
  COLLEGE_ADMIN: "college_admin",
  EMPLOYER: "employer",
  RECRUITER: "recruiter",
  STAFF: "staff",
  ADMIN: "admin",
  SUPER_ADMIN: "super_admin",
});

// ============================================================
// SECURITY
// ============================================================

export const SECURITY = freeze({
  DEFAULT_CORS_METHODS: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ],

  DEFAULT_CORS_HEADERS: [
    "Content-Type",
    "Authorization",
    "Accept",
    "Origin",
    "X-Requested-With",
    "X-Request-ID",
  ],

  REQUEST_ID_HEADER: "x-request-id",

  CONTENT_SECURITY_POLICY: {
    OBJECT_SRC: "'none'",
    BASE_URI: "'self'",
    FRAME_ANCESTORS: "'none'",
  },

  DEFAULT_RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000,
  DEFAULT_RATE_LIMIT_MAX_REQUESTS: 100,

  MAX_REQUEST_BODY_BYTES: 10 * 1024 * 1024,
  MAX_UPLOAD_SIZE_BYTES: 10 * 1024 * 1024,

  MAX_JSON_DEPTH: 20,

  PASSWORD_MIN_ENTROPY_BITS: 60,

  SECURITY_HEADERS: [
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Strict-Transport-Security",
  ],
});

// ============================================================
// PAGINATION
// ============================================================

export const PAGINATION = freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
  MIN_LIMIT: 1,
});

// ============================================================
// DATABASE
// ============================================================

export const DATABASE = freeze({
  CLIENT: "postgres",

  DEFAULT_POOL_MIN: 0,
  DEFAULT_POOL_MAX: 10,

  DEFAULT_CONNECTION_TIMEOUT_MS: 10_000,
  DEFAULT_IDLE_TIMEOUT_MS: 30_000,

  DEFAULT_QUERY_TIMEOUT_MS: 30_000,
  DEFAULT_STATEMENT_TIMEOUT_MS: 30_000,

  DEFAULT_RETRY_ATTEMPTS: 3,
  DEFAULT_RETRY_DELAY_MS: 2_000,

  HEALTH_CHECK_ENABLED: true,

  AUTO_SYNC: false,
  AUTO_MIGRATE: false,

  TRANSACTION_ISOLATION: {
    READ_COMMITTED: "READ COMMITTED",
    REPEATABLE_READ: "REPEATABLE READ",
    SERIALIZABLE: "SERIALIZABLE",
  },
});

// ============================================================
// FILE UPLOAD
// ============================================================

export const FILE_UPLOAD = freeze({
  MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024,

  ALLOWED_DOCUMENT_EXTENSIONS: [
    ".pdf",
    ".jpg",
    ".jpeg",
    ".png",
  ],

  ALLOWED_IMAGE_EXTENSIONS: [
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
  ],

  ALLOWED_DOCUMENT_MIME_TYPES: [
    "application/pdf",
    "image/jpeg",
    "image/png",
  ],

  ALLOWED_IMAGE_MIME_TYPES: [
    "image/jpeg",
    "image/png",
    "image/webp",
  ],

  DOCUMENT_CATEGORIES: [
    "identity",
    "academic",
    "entrance_exam",
    "domicile",
    "category",
    "financial",
    "medical",
    "other",
  ],
});

// ============================================================
// COURSES
// ============================================================

export const COURSES = freeze({
  MBBS: "MBBS",
  BDS: "BDS",
  BAMS: "BAMS",
  BHMS: "BHMS",
  BUMS: "BUMS",
  BSMS: "BSMS",
  BPT: "BPT",
  BSC_NURSING: "BSc Nursing",
  PARAMEDICAL: "Paramedical",
  PHARMACY: "Pharmacy",
  BTECH: "BTech",
  BSC: "BSc",
  BBA: "BBA",
  MBA: "MBA",
  OTHER: "Other",
});

// ============================================================
// ADMISSION
// ============================================================

export const ADMISSION_STATUS = freeze({
  UPCOMING: "upcoming",
  OPEN: "open",
  REGISTRATION_CLOSED: "registration_closed",
  COUNSELLING: "counselling",
  SEAT_ALLOTMENT: "seat_allotment",
  DOCUMENT_VERIFICATION: "document_verification",
  ADMISSION_IN_PROGRESS: "admission_in_progress",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
});

// ============================================================
// APPLICATION STATUS
// ============================================================

export const APPLICATION_STATUS = freeze({
  DRAFT: "draft",
  SUBMITTED: "submitted",
  UNDER_REVIEW: "under_review",
  DOCUMENTS_REQUIRED: "documents_required",
  APPROVED: "approved",
  REJECTED: "rejected",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
});

// ============================================================
// DOCUMENT STATUS
// ============================================================

export const DOCUMENT_STATUS = freeze({
  UPLOADED: "uploaded",
  PENDING: "pending",
  UNDER_REVIEW: "under_review",
  VERIFIED: "verified",
  REJECTED: "rejected",
  EXPIRED: "expired",
  REUPLOAD_REQUIRED: "reupload_required",
});

// ============================================================
// PUBLISHING
// ============================================================

export const PUBLISHING = freeze({
  STATUS: {
    DRAFT: "draft",
    IN_REVIEW: "in_review",
    APPROVED: "approved",
    SCHEDULED: "scheduled",
    PUBLISHED: "published",
    ARCHIVED: "archived",
    REJECTED: "rejected",
  },

  CONTENT_TYPES: {
    ARTICLE: "article",
    NEWS: "news",
    ANNOUNCEMENT: "announcement",
    GUIDE: "guide",
    PAGE: "page",
    BROCHURE: "brochure",
  },

  DEFAULT_MAX_REVISIONS: 50,
  DEFAULT_SCHEDULER_INTERVAL_MS: 30_000,
  DEFAULT_SCHEDULER_BATCH_SIZE: 20,

  PUBLIC_READ_ENABLED: true,
  AUTH_REQUIRED: true,
});

// ============================================================
// PAYMENTS
// ============================================================

export const PAYMENT_STATUS = freeze({
  PENDING: "pending",
  PROCESSING: "processing",
  SUCCESS: "success",
  FAILED: "failed",
  REFUNDED: "refunded",
  CANCELLED: "cancelled",
});

export const PAYMENT_PROVIDERS = freeze({
  RAZORPAY: "razorpay",
  STRIPE: "stripe",
  MANUAL: "manual",
  NONE: "none",
});

// ============================================================
// STORAGE
// ============================================================

export const STORAGE_PROVIDERS = freeze({
  LOCAL: "local",
  S3: "s3",
  NONE: "none",
});

// ============================================================
// NOTIFICATIONS
// ============================================================

export const NOTIFICATION_CHANNELS = freeze({
  EMAIL: "email",
  SMS: "sms",
  PUSH: "push",
  IN_APP: "in_app",
});

// ============================================================
// AUDIT EVENTS
// ============================================================

export const AUDIT_EVENTS = freeze({
  AUTH_LOGIN: "auth.login",
  AUTH_LOGOUT: "auth.logout",
  AUTH_FAILED: "auth.failed",

  USER_CREATED: "user.created",
  USER_UPDATED: "user.updated",
  USER_DELETED: "user.deleted",
  USER_ROLE_CHANGED: "user.role_changed",

  APPLICATION_CREATED: "application.created",
  APPLICATION_UPDATED: "application.updated",
  APPLICATION_SUBMITTED: "application.submitted",

  DOCUMENT_UPLOADED: "document.uploaded",
  DOCUMENT_VERIFIED: "document.verified",
  DOCUMENT_REJECTED: "document.rejected",

  PAYMENT_CREATED: "payment.created",
  PAYMENT_SUCCEEDED: "payment.succeeded",
  PAYMENT_FAILED: "payment.failed",
  PAYMENT_REFUNDED: "payment.refunded",

  CONTENT_CREATED: "content.created",
  CONTENT_UPDATED: "content.updated",
  CONTENT_APPROVED: "content.approved",
  CONTENT_PUBLISHED: "content.published",
  CONTENT_ARCHIVED: "content.archived",

  SECURITY_ALERT: "security.alert",
  CONFIGURATION_CHANGED: "configuration.changed",
});

// ============================================================
// ERROR CODES
// ============================================================

export const ERROR_CODES = freeze({
  VALIDATION_ERROR: "VALIDATION_ERROR",

  AUTHENTICATION_REQUIRED: "AUTHENTICATION_REQUIRED",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  ACCESS_DENIED: "ACCESS_DENIED",

  RESOURCE_NOT_FOUND: "RESOURCE_NOT_FOUND",
  RESOURCE_CONFLICT: "RESOURCE_CONFLICT",

  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",

  DATABASE_ERROR: "DATABASE_ERROR",
  DATABASE_UNAVAILABLE: "DATABASE_UNAVAILABLE",

  PAYMENT_ERROR: "PAYMENT_ERROR",
  DOCUMENT_ERROR: "DOCUMENT_ERROR",

  PUBLISHING_ERROR: "PUBLISHING_ERROR",

  INTERNAL_ERROR: "INTERNAL_ERROR",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
});

// ============================================================
// TIME
// ============================================================

export const TIME = freeze({
  SECOND: 1_000,
  MINUTE: 60 * 1_000,
  HOUR: 60 * 60 * 1_000,
  DAY: 24 * 60 * 60 * 1_000,
  WEEK: 7 * 24 * 60 * 60 * 1_000,
});

// ============================================================
// DEFAULTS
// ============================================================

export const DEFAULTS = freeze({
  NODE_ENV: ENVIRONMENTS.PRODUCTION,

  PORT: 3000,
  HOST: "0.0.0.0",

  LOG_LEVEL: LOG_LEVELS.INFO,
  LOG_FORMAT: "json",

  PAGE: PAGINATION.DEFAULT_PAGE,
  PAGE_SIZE: PAGINATION.DEFAULT_LIMIT,

  LOCALE: APP.DEFAULT_LOCALE,
  TIMEZONE: APP.DEFAULT_TIMEZONE,
  CURRENCY: APP.DEFAULT_CURRENCY,
});

// ============================================================
// ENVIRONMENT HELPERS
// ============================================================

export function isProduction(
  environment = process.env.NODE_ENV,
) {
  return environment === ENVIRONMENTS.PRODUCTION;
}

export function isDevelopment(
  environment = process.env.NODE_ENV,
) {
  return environment === ENVIRONMENTS.DEVELOPMENT;
}

export function isTest(
  environment = process.env.NODE_ENV,
) {
  return environment === ENVIRONMENTS.TEST;
}

export function getEnvironment() {
  const environment = process.env.NODE_ENV;

  if (
    Object.values(ENVIRONMENTS).includes(environment)
  ) {
    return environment;
  }

  return ENVIRONMENTS.DEVELOPMENT;
}

// ============================================================
// API HELPERS
// ============================================================

export function getApiRoute(routeName) {
  if (
    typeof routeName !== "string" ||
    !routeName.trim()
  ) {
    throw new TypeError(
      "A valid API route name is required.",
    );
  }

  const normalizedName = routeName
    .trim()
    .toUpperCase();

  const route = API.ROUTES[normalizedName];

  if (!route) {
    throw new Error(
      `Unknown API route: ${routeName}`,
    );
  }

  return `${API.VERSIONED_PREFIX}${route}`;
}

// ============================================================
// PAGINATION HELPERS
// ============================================================

export function normalizePagination(page, limit) {
  const parsedPage = Number(page);
  const parsedLimit = Number(limit);

  const safePage =
    Number.isSafeInteger(parsedPage) &&
    parsedPage > 0
      ? parsedPage
      : PAGINATION.DEFAULT_PAGE;

  const safeLimit =
    Number.isSafeInteger(parsedLimit) &&
    parsedLimit > 0
      ? Math.min(
          Math.max(parsedLimit, PAGINATION.MIN_LIMIT),
          PAGINATION.MAX_LIMIT,
        )
      : PAGINATION.DEFAULT_LIMIT;

  return freeze({
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  });
}

// ============================================================
// VALIDATION HELPERS
// ============================================================

export function isValidRole(role) {
  return Object.values(USER_ROLES).includes(role);
}

export function isValidCourse(course) {
  return Object.values(COURSES).includes(course);
}

export function isValidPaymentStatus(status) {
  return Object.values(PAYMENT_STATUS).includes(status);
}

export function isValidApplicationStatus(status) {
  return Object.values(APPLICATION_STATUS).includes(status);
}

export function isValidDocumentStatus(status) {
  return Object.values(DOCUMENT_STATUS).includes(status);
}

export function isValidPublishingStatus(status) {
  return Object.values(PUBLISHING.STATUS).includes(status);
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default freeze({
  APP,
  ENVIRONMENTS,
  LOG_LEVELS,
  HTTP_METHODS,
  HTTP_STATUS,
  API,
  AUTH,
  USER_ROLES,
  SECURITY,
  PAGINATION,
  DATABASE,
  FILE_UPLOAD,
  COURSES,
  ADMISSION_STATUS,
  APPLICATION_STATUS,
  DOCUMENT_STATUS,
  PUBLISHING,
  PAYMENT_STATUS,
  PAYMENT_PROVIDERS,
  STORAGE_PROVIDERS,
  NOTIFICATION_CHANNELS,
  AUDIT_EVENTS,
  ERROR_CODES,
  TIME,
  DEFAULTS,

  isProduction,
  isDevelopment,
  isTest,
  getEnvironment,

  getApiRoute,
  normalizePagination,

  isValidRole,
  isValidCourse,
  isValidPaymentStatus,
  isValidApplicationStatus,
  isValidDocumentStatus,
  isValidPublishingStatus,
});
