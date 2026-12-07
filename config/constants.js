
/**
 * MedOrbits -- Application Constants
 * File: /config/constants.js
 * Version: 3.0.1
 *
 * Purpose:
 * Centralized, immutable constants shared across the application.
 *
 * Compatibility:
 * - Node.js >= 22
 * - ES Modules
 *
 * Security:
 * - No credentials or secret values are defined here.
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

export const APP = freeze({
  NAME: "MedOrbits",
  VERSION: "3.0.1",
  DESCRIPTION: "Medical Education and Career Guidance Platform",
  DEFAULT_LOCALE: "en",
  DEFAULT_TIMEZONE: "Asia/Kolkata",
});

export const ENVIRONMENTS = freeze({
  DEVELOPMENT: "development",
  TEST: "test",
  PRODUCTION: "production",
});

export const LOG_LEVELS = freeze({
  FATAL: "fatal",
  ERROR: "error",
  WARN: "warn",
  INFO: "info",
  DEBUG: "debug",
  TRACE: "trace",
  SILENT: "silent",
});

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

export const API = freeze({
  PREFIX: "/api",
  VERSION: "v1",
  VERSIONED_PREFIX: "/api/v1",

  ROUTES: {
    AUTH: "/auth",
    USERS: "/users",
    PROPERTIES: "/properties",
    SEARCH: "/search",
    APPLICATIONS: "/applications",
    DOCUMENTS: "/documents",
    PAYMENTS: "/payments",
    NOTIFICATIONS: "/notifications",
    COURSES: "/courses",
    COLLEGES: "/colleges",
    UNIVERSITIES: "/universities",
    SCHOLARSHIPS: "/scholarships",
    CAREERS: "/careers",
    HEALTH: "/health",
  },
});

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
});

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
});

export const PAGINATION = freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
  MIN_LIMIT: 1,
});

export const DATABASE = freeze({
  DEFAULT_POOL_MIN: 0,
  DEFAULT_POOL_MAX: 10,
  DEFAULT_CONNECTION_TIMEOUT_MS: 10_000,
  DEFAULT_IDLE_TIMEOUT_MS: 30_000,
  DEFAULT_QUERY_TIMEOUT_MS: 30_000,
});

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
});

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
  OTHER: "Other",
});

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

export const STORAGE_PROVIDERS = freeze({
  LOCAL: "local",
  S3: "s3",
  NONE: "none",
});

export const NOTIFICATION_CHANNELS = freeze({
  EMAIL: "email",
  SMS: "sms",
  PUSH: "push",
  IN_APP: "in_app",
});

export const ERROR_CODES = freeze({
  VALIDATION_ERROR: "VALIDATION_ERROR",
  AUTHENTICATION_REQUIRED: "AUTHENTICATION_REQUIRED",
  ACCESS_DENIED: "ACCESS_DENIED",
  RESOURCE_NOT_FOUND: "RESOURCE_NOT_FOUND",
  RESOURCE_CONFLICT: "RESOURCE_CONFLICT",
  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",
  DATABASE_ERROR: "DATABASE_ERROR",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
});

export const TIME = freeze({
  SECOND: 1_000,
  MINUTE: 60 * 1_000,
  HOUR: 60 * 60 * 1_000,
  DAY: 24 * 60 * 60 * 1_000,
});

export const DEFAULTS = freeze({
  NODE_ENV: ENVIRONMENTS.PRODUCTION,
  PORT: 3000,
  HOST: "0.0.0.0",
  LOG_LEVEL: LOG_LEVELS.INFO,
  LOG_FORMAT: "json",
  PAGE: PAGINATION.DEFAULT_PAGE,
  PAGE_SIZE: PAGINATION.DEFAULT_LIMIT,
});

export function isProduction(environment = process.env.NODE_ENV) {
  return environment === ENVIRONMENTS.PRODUCTION;
}

export function isDevelopment(environment = process.env.NODE_ENV) {
  return environment === ENVIRONMENTS.DEVELOPMENT;
}

export function isTest(environment = process.env.NODE_ENV) {
  return environment === ENVIRONMENTS.TEST;
}

export function getEnvironment() {
  const environment = process.env.NODE_ENV;

  if (Object.values(ENVIRONMENTS).includes(environment)) {
    return environment;
  }

  return ENVIRONMENTS.DEVELOPMENT;
}

export function getApiRoute(routeName) {
  if (typeof routeName !== "string" || !routeName.trim()) {
    throw new TypeError("A valid API route name is required.");
  }

  const route = API.ROUTES[routeName.trim().toUpperCase()];

  if (!route) {
    throw new Error(`Unknown API route: ${routeName}`);
  }

  return `${API.VERSIONED_PREFIX}${route}`;
}

export function normalizePagination(page, limit) {
  const parsedPage = Number.parseInt(page, 10);
  const parsedLimit = Number.parseInt(limit, 10);

  const safePage =
    Number.isSafeInteger(parsedPage) && parsedPage > 0
      ? parsedPage
      : PAGINATION.DEFAULT_PAGE;

  const safeLimit =
    Number.isSafeInteger(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, PAGINATION.MAX_LIMIT)
      : PAGINATION.DEFAULT_LIMIT;

  return freeze({
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  });
}

export default freeze({
  APP,
  ENVIRONMENTS,
  LOG_LEVELS,
  HTTP_METHODS,
  HTTP_STATUS,
  API,
  AUTH,
  SECURITY,
  PAGINATION,
  DATABASE,
  FILE_UPLOAD,
  COURSES,
  APPLICATION_STATUS,
  PAYMENT_STATUS,
  PAYMENT_PROVIDERS,
  STORAGE_PROVIDERS,
  NOTIFICATION_CHANNELS,
  ERROR_CODES,
  TIME,
  DEFAULTS,
  isProduction,
  isDevelopment,
  isTest,
  getEnvironment,
  getApiRoute,
  normalizePagination,
});
