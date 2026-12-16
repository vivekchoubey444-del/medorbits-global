/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/api.config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Centralized frontend API configuration.
 *   API endpoint definitions, request policies, retry rules,
 *   timeout controls, response handling and API utilities.
 *
 * Security:
 *   - No database credentials or private secrets in frontend code.
 *   - Authentication tokens must be handled securely.
 *   - All protected operations must be authorized by the backend.
 *   - Endpoint paths must match the Express API routes.
 * =============================================================================
 */

import { API_CONFIG as APP_API_CONFIG } from './app.config.js';

// =============================================================================
// ENVIRONMENT
// =============================================================================

const ENV = import.meta.env ?? {};

const IS_PRODUCTION = ENV.PROD === true;
const IS_DEVELOPMENT = ENV.DEV === true;

const getBoolean = (value, fallback) => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return String(value).toLowerCase() === 'true';
};

const getNumber = (value, fallback, minimum = 0) => {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed >= minimum
    ? parsed
    : fallback;
};

// =============================================================================
// API BASE URL
// =============================================================================

const normalizeBaseURL = (value) => {
  const baseURL = String(value || '/api').trim();

  if (!baseURL) {
    return '/api';
  }

  if (
    baseURL.startsWith('//') ||
    baseURL.includes('\\') ||
    /[\s<>"'`]/.test(baseURL)
  ) {
    throw new Error('[MedOrbits API] Invalid API base URL.');
  }

  if (baseURL.startsWith('/')) {
    return baseURL.replace(/\/+$/, '') || '/';
  }

  let parsedURL;

  try {
    parsedURL = new URL(baseURL);
  } catch {
    throw new Error('[MedOrbits API] API base URL must be a valid URL or path.');
  }

  if (!['http:', 'https:'].includes(parsedURL.protocol)) {
    throw new Error('[MedOrbits API] Unsupported API URL protocol.');
  }

  if (parsedURL.username || parsedURL.password) {
    throw new Error('[MedOrbits API] Credentials are not allowed in API URLs.');
  }

  if (IS_PRODUCTION && parsedURL.protocol !== 'https:') {
    throw new Error('[MedOrbits API] HTTPS is required in production.');
  }

  return parsedURL.toString().replace(/\/+$/, '');
};

export const API_BASE_URL = normalizeBaseURL(
  ENV.VITE_API_BASE_URL ?? APP_API_CONFIG?.baseURL ?? '/api'
);

// =============================================================================
// HTTP CONFIGURATION
// =============================================================================

export const HTTP_CONFIG = Object.freeze({
  method: 'GET',

  mode: 'cors',

  credentials: getBoolean(
    ENV.VITE_API_WITH_CREDENTIALS,
    APP_API_CONFIG?.withCredentials ?? true
  )
    ? 'include'
    : 'same-origin',

  cache: 'no-store',

  redirect: 'follow',

  referrerPolicy: 'strict-origin-when-cross-origin',

  timeout: getNumber(
    ENV.VITE_API_TIMEOUT,
    APP_API_CONFIG?.timeout ?? 30000,
    1000
  ),

  headers: Object.freeze({
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest'
  })
});

// =============================================================================
// REQUEST SIZE LIMITS
// =============================================================================

export const REQUEST_LIMITS = Object.freeze({
  maxBodySize: getNumber(
    ENV.VITE_API_MAX_BODY_SIZE,
    10 * 1024 * 1024,
    1024
  ),

  maxQueryLength: getNumber(
    ENV.VITE_API_MAX_QUERY_LENGTH,
    2048,
    128
  ),

  maxHeadersLength: getNumber(
    ENV.VITE_API_MAX_HEADERS_LENGTH,
    8192,
    1024
  ),

  maxConcurrentRequests: getNumber(
    ENV.VITE_API_MAX_CONCURRENT_REQUESTS,
    20,
    1
  )
});

// =============================================================================
// RETRY CONFIGURATION
// =============================================================================

export const RETRY_CONFIG = Object.freeze({
  enabled: getBoolean(ENV.VITE_API_RETRY_ENABLED, true),

  attempts: getNumber(
    ENV.VITE_API_RETRY_ATTEMPTS,
    APP_API_CONFIG?.retryAttempts ?? 2,
    0
  ),

  delay: getNumber(
    ENV.VITE_API_RETRY_DELAY,
    500,
    0
  ),

  maxDelay: getNumber(
    ENV.VITE_API_RETRY_MAX_DELAY,
    5000,
    0
  ),

  backoffMultiplier: 2,

  retryMethods: Object.freeze([
    'GET',
    'HEAD',
    'OPTIONS'
  ]),

  retryStatusCodes: Object.freeze([
    408,
    425,
    429,
    500,
    502,
    503,
    504
  ])
});

// =============================================================================
// API VERSIONING
// =============================================================================

export const API_VERSION_CONFIG = Object.freeze({
  version: String(ENV.VITE_API_VERSION || 'v1'),

  prefix: String(ENV.VITE_API_VERSION_PREFIX || ''),

  includeVersionInPath: getBoolean(
    ENV.VITE_API_INCLUDE_VERSION,
    false
  )
});

// =============================================================================
// API ENDPOINT CONTRACTS
//
// IMPORTANT:
// These are frontend endpoint contracts. Confirm every path against the
// actual backend Express routers before enabling the corresponding feature.
// =============================================================================

export const API_ENDPOINTS = Object.freeze({
  health: '/health',

  auth: Object.freeze({
    login: '/auth/login',
    register: '/auth/register',
    logout: '/auth/logout',
    refresh: '/auth/refresh',
    session: '/auth/session',
    profile: '/auth/profile',
    forgotPassword: '/auth/forgot-password',
    resetPassword: '/auth/reset-password',
    verifyEmail: '/auth/verify-email'
  }),

  users: Object.freeze({
    base: '/users',
    profile: '/users/profile',
    preferences: '/users/preferences'
  }),

  students: Object.freeze({
    base: '/students',
    dashboard: '/students/dashboard',
    applications: '/students/applications',
    documents: '/students/documents'
  }),

  admissions: Object.freeze({
    base: '/admissions',
    courses: '/admissions/courses',
    colleges: '/admissions/colleges',
    universities: '/admissions/universities',
    counselling: '/admissions/counselling',
    eligibility: '/admissions/eligibility',
    cutoffs: '/admissions/cutoffs',
    seatMatrix: '/admissions/seat-matrix'
  }),

  education: Object.freeze({
    base: '/education',
    examinations: '/education/examinations',
    notifications: '/education/notifications',
    resources: '/education/resources'
  }),

  career: Object.freeze({
    base: '/career',
    guidance: '/career/guidance',
    jobs: '/career/jobs',
    recruitment: '/career/recruitment',
    resume: '/career/resume'
  }),

  scholarships: Object.freeze({
    base: '/scholarships'
  }),

  notifications: Object.freeze({
    base: '/notifications',
    unread: '/notifications/unread',
    readAll: '/notifications/read-all'
  }),

  search: Object.freeze({
    base: '/search',
    colleges: '/search/colleges',
    courses: '/search/courses',
    jobs: '/search/jobs'
  }),

  files: Object.freeze({
    base: '/files',
    upload: '/files/upload',
    download: '/files/download',
    metadata: '/files/metadata'
  }),

  ai: Object.freeze({
    base: '/ai',
    assistant: '/ai/assistant',
    guidance: '/ai/guidance'
  })
});

// =============================================================================
// API ERROR CONFIGURATION
// =============================================================================

export const API_ERROR_CONFIG = Object.freeze({
  defaultMessage: 'An unexpected API error occurred.',

  networkMessage: 'Unable to connect to the server. Please try again.',

  timeoutMessage: 'The request timed out. Please try again.',

  unauthorizedMessage: 'Your session has expired. Please sign in again.',

  forbiddenMessage: 'You do not have permission to perform this action.',

  notFoundMessage: 'The requested resource was not found.',

  validationMessage: 'Please check the submitted information.',

  serverMessage: 'The server encountered an error.',

  statuses: Object.freeze({
    badRequest: 400,
    unauthorized: 401,
    forbidden: 403,
    notFound: 404,
    conflict: 409,
    validation: 422,
    rateLimited: 429,
    serverError: 500,
    unavailable: 503
  })
});

// =============================================================================
// MONITORING CONFIGURATION
// =============================================================================

export const API_MONITORING_CONFIG = Object.freeze({
  enabled: getBoolean(
    ENV.VITE_API_MONITORING_ENABLED,
    !IS_PRODUCTION
  ),

  logRequests: getBoolean(
    ENV.VITE_API_LOG_REQUESTS,
    IS_DEVELOPMENT
  ),

  logResponses: getBoolean(
    ENV.VITE_API_LOG_RESPONSES,
    false
  ),

  logErrors: true,

  includeRequestBody: false,

  includeResponseBody: false,

  includeAuthorizationHeaders: false
});

// =============================================================================
// URL UTILITIES
// =============================================================================

const normalizePath = (path) => {
  const value = String(path ?? '').trim();

  if (
    !value ||
    value.startsWith('//') ||
    value.includes('\\') ||
    /[\s<>"'`]/.test(value)
  ) {
    throw new Error('[MedOrbits API] Invalid endpoint path.');
  }

  if (/^[a-z][a-z\d+.-]*:/i.test(value)) {
    throw new Error('[MedOrbits API] Absolute endpoint URLs are not allowed.');
  }

  return value.replace(/^\/+/, '');
};

export const getApiUrl = (endpoint = '') => {
  const normalizedEndpoint = normalizePath(endpoint);

  const versionPrefix = API_VERSION_CONFIG.includeVersionInPath
    ? `${API_VERSION_CONFIG.prefix}/${API_VERSION_CONFIG.version}`
    : API_VERSION_CONFIG.prefix;

  const prefix = [
    API_BASE_URL,
    versionPrefix
  ]
    .filter(Boolean)
    .join('/')
    .replace(/\/+/g, '/');

  return normalizedEndpoint
    ? `${prefix}/${normalizedEndpoint}`.replace(/([^:]\/)\/+/g, '$1')
    : prefix;
};

export const getEndpoint = (resource, action) => {
  const group = API_ENDPOINTS[resource];

  if (!group || typeof group !== 'object') {
    throw new Error(
      `[MedOrbits API] Unknown endpoint resource: ${resource}`
    );
  }

  const endpoint = group[action];

  if (typeof endpoint !== 'string') {
    throw new Error(
      `[MedOrbits API] Unknown endpoint action: ${resource}.${action}`
    );
  }

  return getApiUrl(endpoint);
};

// =============================================================================
// REQUEST CONFIGURATION FACTORY
// =============================================================================

export const createRequestConfig = (options = {}) => {
  const {
    method = HTTP_CONFIG.method,
    headers = {},
    body,
    signal,
    credentials = HTTP_CONFIG.credentials,
    cache = HTTP_CONFIG.cache
  } = options;

  const normalizedMethod = String(method).toUpperCase();

  if (
    !/^[A-Z]+$/.test(normalizedMethod) ||
    normalizedMethod === 'TRACE' ||
    normalizedMethod === 'CONNECT'
  ) {
    throw new Error('[MedOrbits API] Invalid HTTP method.');
  }

  const requestHeaders = {
    ...HTTP_CONFIG.headers,
    ...headers
  };

  const requestConfig = {
    method: normalizedMethod,
    mode: HTTP_CONFIG.mode,
    credentials,
    cache,
    redirect: HTTP_CONFIG.redirect,
    referrerPolicy: HTTP_CONFIG.referrerPolicy,
    headers: requestHeaders
  };

  if (signal) {
    requestConfig.signal = signal;
  }

  if (body !== undefined && normalizedMethod !== 'GET' && normalizedMethod !== 'HEAD') {
    requestConfig.body =
      body instanceof FormData || body instanceof Blob
        ? body
        : JSON.stringify(body);
  }

  if (body instanceof FormData) {
    delete requestHeaders['Content-Type'];
  }

  return requestConfig;
};

// =============================================================================
// EXPORTS
// =============================================================================

export const API_SETTINGS = Object.freeze({
  baseURL: API_BASE_URL,
  http: HTTP_CONFIG,
  limits: REQUEST_LIMITS,
  retry: RETRY_CONFIG,
  version: API_VERSION_CONFIG,
  endpoints: API_ENDPOINTS,
  errors: API_ERROR_CONFIG,
  monitoring: API_MONITORING_CONFIG
});

export default API_SETTINGS;
