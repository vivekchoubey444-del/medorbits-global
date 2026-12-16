/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/server.config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Centralized frontend-facing server configuration.
 *
 * Features:
 *   - API server configuration.
 *   - Environment detection.
 *   - Health-check settings.
 *   - Network and timeout policies.
 *   - Runtime configuration validation.
 *   - Server availability utilities.
 *
 * Security:
 *   - Browser-safe configuration only.
 *   - No database credentials or private server secrets.
 *   - No direct database connections.
 *   - Backend remains responsible for authentication and authorization.
 * =============================================================================
 */

import { API_BASE_URL, HTTP_CONFIG } from './api.config.js';

// =============================================================================
// ENVIRONMENT
// =============================================================================

const ENV = import.meta.env ?? {};

export const SERVER_ENVIRONMENT = Object.freeze({
  development: ENV.DEV === true,
  production: ENV.PROD === true,
  mode: ENV.MODE || 'development'
});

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
// SERVER IDENTITY
// =============================================================================

export const SERVER_IDENTITY = Object.freeze({
  application: 'MedOrbits Global',
  applicationVersion: '3.2.2',
  service: 'medorbits-api',
  architecture: 'client-server',
  protocol: 'https-json-api'
});

// =============================================================================
// SERVER CONNECTION
// =============================================================================

export const SERVER_CONNECTION = Object.freeze({
  baseURL: API_BASE_URL,

  apiPrefix: '/api',

  timeout: HTTP_CONFIG.timeout,

  credentials: HTTP_CONFIG.credentials,

  mode: HTTP_CONFIG.mode,

  cache: HTTP_CONFIG.cache,

  secureTransportRequired: SERVER_ENVIRONMENT.production,

  directDatabaseAccess: false
});

// =============================================================================
// HEALTH CHECK
// =============================================================================

export const SERVER_HEALTH_CONFIG = Object.freeze({
  enabled: getBoolean(
    ENV.VITE_SERVER_HEALTH_CHECK,
    true
  ),

  endpoint: '/health',

  method: 'GET',

  timeout: getNumber(
    ENV.VITE_SERVER_HEALTH_TIMEOUT,
    10000,
    1000
  ),

  polling: Object.freeze({
    enabled: getBoolean(
      ENV.VITE_SERVER_HEALTH_POLLING,
      false
    ),

    interval: getNumber(
      ENV.VITE_SERVER_HEALTH_INTERVAL,
      60000,
      5000
    )
  }),

  expectedStatuses: Object.freeze([
    200
  ]),

  exposeInternalDetails: false
});

// =============================================================================
// NETWORK POLICY
// =============================================================================

export const SERVER_NETWORK_CONFIG = Object.freeze({
  requestTimeout: getNumber(
    ENV.VITE_SERVER_REQUEST_TIMEOUT,
    SERVER_CONNECTION.timeout,
    1000
  ),

  maxConcurrentRequests: getNumber(
    ENV.VITE_SERVER_MAX_CONCURRENT_REQUESTS,
    20,
    1
  ),

  onlineDetection: true,

  retry: Object.freeze({
    enabled: false,
    maximumAttempts: 0,
    delay: 1000
  }),

  requestHeaders: Object.freeze({
    Accept: 'application/json'
  })
});

// =============================================================================
// SERVER CAPABILITIES
//
// These values describe frontend integrations, not verified server features.
// Enable a capability only after its backend route and implementation exist.
// =============================================================================

export const SERVER_CAPABILITIES = Object.freeze({
  authentication: true,

  studentPortal: true,

  admissionServices: true,

  collegeDirectory: true,

  universityDirectory: true,

  documentManagement: true,

  careerServices: true,

  recruitmentServices: true,

  notifications: true,

  aiServices: getBoolean(
    ENV.VITE_SERVER_AI_ENABLED,
    false
  ),

  paymentServices: getBoolean(
    ENV.VITE_SERVER_PAYMENTS_ENABLED,
    false
  ),

  liveChat: getBoolean(
    ENV.VITE_SERVER_LIVE_CHAT_ENABLED,
    false
  )
});

// =============================================================================
// SERVER STATUS
// =============================================================================

export const SERVER_STATUS = Object.freeze({
  UNKNOWN: 'unknown',
  ONLINE: 'online',
  OFFLINE: 'offline',
  DEGRADED: 'degraded',
  MAINTENANCE: 'maintenance'
});

export const SERVER_STATUS_CONFIG = Object.freeze({
  initialStatus: SERVER_STATUS.UNKNOWN,

  statuses: Object.freeze(
    Object.values(SERVER_STATUS)
  ),

  showDetailedErrors: false,

  showServerInternals: false,

  showMaintenanceMessage: true
});

// =============================================================================
// ERROR HANDLING
// =============================================================================

export const SERVER_ERROR_CONFIG = Object.freeze({
  defaultMessage: 'Unable to communicate with the server.',

  unavailableMessage: 'The service is temporarily unavailable.',

  timeoutMessage: 'The server request timed out.',

  networkMessage: 'Please check your internet connection.',

  maintenanceMessage: 'The service is temporarily under maintenance.',

  unauthorizedMessage: 'Please sign in to continue.',

  exposeStackTrace: false,

  exposeInternalErrors: false
});

// =============================================================================
// MONITORING
// =============================================================================

export const SERVER_MONITORING_CONFIG = Object.freeze({
  enabled: getBoolean(
    ENV.VITE_SERVER_MONITORING_ENABLED,
    !SERVER_ENVIRONMENT.production
  ),

  logRequests: SERVER_ENVIRONMENT.development,

  logResponses: false,

  logSensitiveHeaders: false,

  logRequestBodies: false,

  logResponseBodies: false,

  reportNetworkFailures: true,

  collectLatency: true,

  collectServerMetrics: false
});

// =============================================================================
// RUNTIME VALIDATION
// =============================================================================

export const validateServerConfig = () => {
  const errors = [];

  if (
    typeof SERVER_CONNECTION.baseURL !== 'string' ||
    SERVER_CONNECTION.baseURL.trim() === ''
  ) {
    errors.push('Server API base URL is missing.');
  }

  if (
    SERVER_ENVIRONMENT.production &&
    SERVER_CONNECTION.baseURL.startsWith('http://')
  ) {
    errors.push('Production server connections must use HTTPS.');
  }

  if (
    SERVER_HEALTH_CONFIG.timeout <
    1000
  ) {
    errors.push('Health-check timeout must be at least 1000ms.');
  }

  if (
    SERVER_NETWORK_CONFIG.maxConcurrentRequests <
    1
  ) {
    errors.push('Maximum concurrent requests must be positive.');
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
};

// =============================================================================
// SERVER URL UTILITIES
// =============================================================================

export const getServerApiUrl = (endpoint = '') => {
  const path = String(endpoint).trim();

  if (
    path.startsWith('//') ||
    path.includes('\\') ||
    /[\s<>"'`]/.test(path) ||
    /^[a-z][a-z\d+.-]*:/i.test(path)
  ) {
    throw new Error('[MedOrbits Server] Invalid API endpoint.');
  }

  return [
    SERVER_CONNECTION.baseURL.replace(/\/+$/, ''),
    path.replace(/^\/+/, '')
  ]
    .filter(Boolean)
    .join('/');
};

export const getServerHealthUrl = () => {
  return getServerApiUrl(SERVER_HEALTH_CONFIG.endpoint);
};

// =============================================================================
// SERVER AVAILABILITY CHECK
//
// This function performs one health-check request.
// It does not expose server internals or database diagnostics.
// =============================================================================

export const checkServerAvailability = async ({
  signal
} = {}) => {
  if (!SERVER_HEALTH_CONFIG.enabled) {
    return Object.freeze({
      available: false,
      status: SERVER_STATUS.UNKNOWN,
      reason: 'health_check_disabled'
    });
  }

  const controller = new AbortController();

  const timeoutId = setTimeout(
    () => controller.abort(),
    SERVER_HEALTH_CONFIG.timeout
  );

  const abortFromCaller = () => controller.abort();

  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener(
        'abort',
        abortFromCaller,
        { once: true }
      );
    }
  }

  try {
    const response = await fetch(
      getServerHealthUrl(),
      {
        method: SERVER_HEALTH_CONFIG.method,
        mode: SERVER_CONNECTION.mode,
        credentials: SERVER_CONNECTION.credentials,
        cache: 'no-store',
        headers: SERVER_NETWORK_CONFIG.requestHeaders,
        signal: controller.signal
      }
    );

    return Object.freeze({
      available: response.ok,
      status: response.ok
        ? SERVER_STATUS.ONLINE
        : SERVER_STATUS.DEGRADED,
      httpStatus: response.status
    });
  } catch (error) {
    const timedOut =
      error?.name === 'AbortError' &&
      !signal?.aborted;

    return Object.freeze({
      available: false,
      status: SERVER_STATUS.OFFLINE,
      reason: signal?.aborted
        ? 'request_aborted'
        : timedOut
          ? 'request_timeout'
          : 'network_error'
    });
  } finally {
    clearTimeout(timeoutId);

    signal?.removeEventListener(
      'abort',
      abortFromCaller
    );
  }
};

// =============================================================================
// COMPLETE SERVER CONFIGURATION
// =============================================================================

export const SERVER_CONFIG = Object.freeze({
  identity: SERVER_IDENTITY,
  environment: SERVER_ENVIRONMENT,
  connection: SERVER_CONNECTION,
  health: SERVER_HEALTH_CONFIG,
  network: SERVER_NETWORK_CONFIG,
  capabilities: SERVER_CAPABILITIES,
  status: SERVER_STATUS_CONFIG,
  errors: SERVER_ERROR_CONFIG,
  monitoring: SERVER_MONITORING_CONFIG
});

export default SERVER_CONFIG;
