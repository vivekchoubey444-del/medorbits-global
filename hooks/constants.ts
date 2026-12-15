/**
 * MedOrbits Global
 * File: hooks/constants.ts
 *
 * Purpose:
 * Centralized constants for application hooks,
 * API operations, workflows, authentication and realtime.
 */

export const HOOK_DEFAULTS = {
  ENABLED: true,
  DEBUG: false,
  DEBOUNCE_DELAY: 300,
  THROTTLE_DELAY: 300,
  REQUEST_TIMEOUT: 30000,
  RETRY_COUNT: 3,
  RETRY_DELAY: 1000,
  MAX_RETRY_DELAY: 30000,
  CACHE_TIME: 300000,
  STALE_TIME: 60000
} as const;

export const API_CONSTANTS = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
  CONTENT_TYPE: "application/json",
  ACCEPT: "application/json",
  REQUEST_ID_HEADER: "X-Request-ID",
  CSRF_HEADER: "X-CSRF-Token"
} as const;

export const AUTH_CONSTANTS = {
  SESSION_CHECK_INTERVAL: 60000,
  SESSION_WARNING_BEFORE_EXPIRY: 300000,
  MAX_LOGIN_ATTEMPTS: 5,
  PASSWORD_MIN_LENGTH: 8,
  OTP_LENGTH: 6,
  OTP_EXPIRY_SECONDS: 300,
  ROLES: [
    "super_admin",
    "admin",
    "counsellor",
    "student",
    "parent",
    "institution",
    "recruiter",
    "guest"
  ]
} as const;

export const WORKFLOW_CONSTANTS = {
  MAX_RECONNECT_ATTEMPTS: 10,
  RECONNECT_BASE_DELAY: 1000,
  RECONNECT_MAX_DELAY: 30000,
  HEARTBEAT_INTERVAL: 25000,
  HEARTBEAT_TIMEOUT: 10000,
  CONNECTION_TIMEOUT: 15000,
  STALE_CONNECTION_TIMEOUT: 60000,
  PROGRESS_MIN: 0,
  PROGRESS_MAX: 100,
  STATUSES: [
    "pending",
    "queued",
    "running",
    "paused",
    "completed",
    "failed",
    "cancelled"
  ]
} as const;

export const ADMISSION_CONSTANTS = {
  COURSE: {
    MBBS: "MBBS",
    BDS: "BDS",
    BAMS: "BAMS",
    BHMS: "BHMS",
    BUMS: "BUMS",
    BSMS: "BSMS"
  },
  EXAMINATION: {
    NEET_UG: "NEET-UG"
  },
  ACADEMIC_YEAR: "2026-27",
  STATUSES: [
    "draft",
    "submitted",
    "under_review",
    "documents_pending",
    "approved",
    "rejected",
    "allotted",
    "admitted",
    "cancelled"
  ]
} as const;

export const COUNSELLING_CONSTANTS = {
  ROUNDS: [
    "ROUND_1",
    "ROUND_2",
    "ROUND_3",
    "STRAY_VACANCY",
    "SPECIAL_STRAY_VACANCY"
  ],
  QUOTAS: [
    "AIQ",
    "STATE",
    "DEEMED",
    "CENTRAL",
    "MANAGEMENT",
    "NRI",
    "INSTITUTIONAL",
    "OTHER"
  ],
  CATEGORIES: [
    "UR",
    "EWS",
    "OBC_NCL",
    "SC",
    "ST",
    "PwD"
  ]
} as const;

export const DOCUMENT_CONSTANTS = {
  MAX_FILE_SIZE: 10 * 1024 * 1024,
  MAX_FILES_PER_UPLOAD: 10,
  ALLOWED_MIME_TYPES: [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp"
  ],
  ALLOWED_EXTENSIONS: [
    ".pdf",
    ".jpg",
    ".jpeg",
    ".png",
    ".webp"
  ]
} as const;

export const PAYMENT_CONSTANTS = {
  DEFAULT_CURRENCY: "INR",
  CURRENCY_SYMBOL: "₹",
  STATUSES: [
    "pending",
    "processing",
    "completed",
    "failed",
    "refunded"
  ],
  PROVIDERS: [
    "razorpay",
    "stripe"
  ]
} as const;

export const NOTIFICATION_CONSTANTS = {
  MAX_VISIBLE: 5,
  POLLING_INTERVAL: 30000,
  TYPES: [
    "info",
    "success",
    "warning",
    "error"
  ]
} as const;

export const REALTIME_CONSTANTS = {
  HEARTBEAT_INTERVAL: 25000,
  HEARTBEAT_TIMEOUT: 10000,
  RECONNECT_DELAY: 1000,
  MAX_RECONNECT_DELAY: 30000,
  MAX_RECONNECT_ATTEMPTS: 10,
  CONNECTION_TIMEOUT: 15000
} as const;

export const SECURITY_CONSTANTS = {
  CSRF_HEADER: "X-CSRF-Token",
  REQUEST_ID_HEADER: "X-Request-ID",
  SESSION_WARNING_EVENT: "session:warning",
  SESSION_EXPIRED_EVENT: "session:expired",
  AUTH_CHANGED_EVENT: "auth:changed"
} as const;

export const SEARCH_CONSTANTS = {
  MIN_QUERY_LENGTH: 2,
  DEBOUNCE_DELAY: 350,
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100
} as const;

export const STORAGE_KEYS = {
  THEME: "medorbits:theme",
  LANGUAGE: "medorbits:language",
  USER_PREFERENCES: "medorbits:user-preferences",
  SEARCH_HISTORY: "medorbits:search-history",
  COOKIE_CONSENT: "medorbits:cookie-consent"
} as const;

export const EVENT_NAMES = {
  WORKFLOW_STARTED: "workflow.started",
  WORKFLOW_UPDATED: "workflow.updated",
  WORKFLOW_PROGRESS: "workflow.progress",
  WORKFLOW_COMPLETED: "workflow.completed",
  WORKFLOW_FAILED: "workflow.failed",
  WORKFLOW_CANCELLED: "workflow.cancelled",
  NOTIFICATION_RECEIVED: "notification.received",
  ADMISSION_UPDATED: "admission.updated",
  DOCUMENT_UPLOADED: "document.uploaded",
  PAYMENT_UPDATED: "payment.updated",
  CONNECTION_OPENED: "connection.opened",
  CONNECTION_CLOSED: "connection.closed"
} as const;

export const ERROR_CODES = {
  NETWORK_ERROR: "NETWORK_ERROR",
  REQUEST_TIMEOUT: "REQUEST_TIMEOUT",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  SERVER_ERROR: "SERVER_ERROR",
  CONNECTION_ERROR: "CONNECTION_ERROR",
  INVALID_RESPONSE: "INVALID_RESPONSE",
  UPLOAD_FAILED: "UPLOAD_FAILED",
  PAYMENT_FAILED: "PAYMENT_FAILED"
} as const;
