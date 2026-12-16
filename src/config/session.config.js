/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/config/session.config.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - Centralized session management configuration.
 *   - Session lifecycle and expiration policies.
 *   - Idle timeout and session renewal.
 *   - Multi-device session management.
 *   - Session security and validation.
 *   - Session API contracts.
 *
 * SECURITY
 *   - Authentication sessions are managed by the backend.
 *   - Session identifiers must not be stored in localStorage.
 *   - HttpOnly cookies must be configured by the backend.
 *   - Frontend timers are advisory, not security enforcement.
 * =============================================================================
 */

import { getApiUrl } from './api.config.js';
import {
  IS_DEVELOPMENT,
  IS_PRODUCTION,
} from './environment.config.js';

/* ---------------------------------------------------------------------------
 * Session identity
 * ------------------------------------------------------------------------- */

export const SESSION_IDENTITY = Object.freeze({
  name: 'MedOrbits Global Session Manager',
  version: '3.2.2',
  type: 'server-managed',
  storage: 'http-only-cookie',
  transport: 'https',
});

/* ---------------------------------------------------------------------------
 * Session lifecycle
 * ------------------------------------------------------------------------- */

export const SESSION_LIFECYCLE = Object.freeze({
  CREATED: 'created',
  ACTIVE: 'active',
  IDLE: 'idle',
  RENEWING: 'renewing',
  EXPIRED: 'expired',
  REVOKED: 'revoked',
  TERMINATED: 'terminated',
});

/* ---------------------------------------------------------------------------
 * Session duration
 * ------------------------------------------------------------------------- */

export const SESSION_DURATION = Object.freeze({
  idleTimeoutMilliseconds: 30 * 60 * 1000,

  absoluteTimeoutMilliseconds: 12 * 60 * 60 * 1000,

  renewalThresholdMilliseconds: 5 * 60 * 1000,

  activityThrottleMilliseconds: 30 * 1000,

  expirationWarningMilliseconds: 2 * 60 * 1000,

  initializationTimeoutMilliseconds: 15000,

  renewalTimeoutMilliseconds: 15000,
});

/* ---------------------------------------------------------------------------
 * Session cookie policy
 *
 * Actual cookie creation and attributes are backend responsibilities.
 * ------------------------------------------------------------------------- */

export const SESSION_COOKIE_CONFIG = Object.freeze({
  name: 'medorbits_session',

  httpOnly: true,

  secure: IS_PRODUCTION,

  sameSite: 'lax',

  path: '/',

  domain: null,

  exposeToJavaScript: false,

  authenticationCookieManagedByBackend: true,
});

/* ---------------------------------------------------------------------------
 * Session storage policy
 * ------------------------------------------------------------------------- */

export const SESSION_STORAGE_CONFIG = Object.freeze({
  strategy: 'server-managed',

  useHttpOnlyCookie: true,

  useLocalStorage: false,

  useSessionStorage: false,

  storeAccessTokenInBrowser: false,

  storeRefreshTokenInBrowser: false,

  storeSessionIdInBrowser: false,

  allowTemporaryUIState: true,
});

/* ---------------------------------------------------------------------------
 * Session API endpoints
 *
 * These are proposed backend contracts.
 * Match them against the actual Express authentication routes.
 * ------------------------------------------------------------------------- */

const SESSION_API_BASE = '/auth/session';

export const SESSION_ENDPOINTS = Object.freeze({
  base: SESSION_API_BASE,

  initialize: `${SESSION_API_BASE}/initialize`,

  current: `${SESSION_API_BASE}/current`,

  validate: `${SESSION_API_BASE}/validate`,

  renew: `${SESSION_API_BASE}/renew`,

  refresh: `${SESSION_API_BASE}/refresh`,

  logout: `${SESSION_API_BASE}/logout`,

  logoutAll: `${SESSION_API_BASE}/logout-all`,

  revoke: `${SESSION_API_BASE}/revoke`,

  devices: `${SESSION_API_BASE}/devices`,

  revokeDevice: `${SESSION_API_BASE}/devices/revoke`,

  activity: `${SESSION_API_BASE}/activity`,
});

export const SESSION_API_CONFIG = Object.freeze({
  baseUrl: getApiUrl(SESSION_API_BASE),

  timeout: SESSION_DURATION.initializationTimeoutMilliseconds,

  withCredentials: true,

  headers: Object.freeze({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  }),

  retry: Object.freeze({
    enabled: false,
    attempts: 0,
  }),
});

/* ---------------------------------------------------------------------------
 * Session validation
 * ------------------------------------------------------------------------- */

export const SESSION_VALIDATION = Object.freeze({
  requireAuthenticatedUser: true,

  requireValidSession: true,

  requireServerVerification: true,

  validateOnApplicationStart: true,

  validateOnProtectedRoute: true,

  validateAfterBrowserFocus: true,

  validateAfterNetworkReconnect: true,

  rejectExpiredSessions: true,

  rejectRevokedSessions: true,

  rejectInvalidSessionState: true,
});

/* ---------------------------------------------------------------------------
 * Session renewal
 * ------------------------------------------------------------------------- */

export const SESSION_RENEWAL_CONFIG = Object.freeze({
  enabled: true,

  automaticRenewal: true,

  renewBeforeExpiration: true,

  renewalThresholdMilliseconds:
    SESSION_DURATION.renewalThresholdMilliseconds,

  renewalEndpoint: SESSION_ENDPOINTS.renew,

  requireActiveSession: true,

  requireBackendApproval: true,

  preventConcurrentRenewals: true,

  renewalFailureAction: 'revalidate',

  maximumRetryAttempts: 1,
});

/* ---------------------------------------------------------------------------
 * User activity tracking
 * ------------------------------------------------------------------------- */

export const SESSION_ACTIVITY_CONFIG = Object.freeze({
  enabled: true,

  trackActivity: true,

  throttleMilliseconds:
    SESSION_DURATION.activityThrottleMilliseconds,

  events: Object.freeze([
    'pointerdown',
    'keydown',
    'scroll',
    'touchstart',
  ]),

  trackVisibility: true,

  trackBrowserFocus: true,

  trackNetworkStatus: true,

  sendActivityToBackend: false,

  activityEndpoint: SESSION_ENDPOINTS.activity,

  ignoreBackgroundActivity: true,
});

/* ---------------------------------------------------------------------------
 * Session expiration warnings
 * ------------------------------------------------------------------------- */

export const SESSION_EXPIRATION_CONFIG = Object.freeze({
  enabled: true,

  showWarning: true,

  warningBeforeExpiryMilliseconds:
    SESSION_DURATION.expirationWarningMilliseconds,

  allowUserRenewal: true,

  redirectAfterExpiration: true,

  redirectPath: '/login',

  showExpirationMessage: true,

  clearSensitiveUIState: true,
});

/* ---------------------------------------------------------------------------
 * Multi-device session management
 * ------------------------------------------------------------------------- */

export const SESSION_DEVICE_CONFIG = Object.freeze({
  enabled: true,

  allowMultipleDevices: true,

  maximumConcurrentSessions: 3,

  showActiveDevices: true,

  allowRemoteLogout: true,

  allowLogoutAllDevices: true,

  requireReauthenticationForRevocation: true,

  deviceManagementEndpoint: SESSION_ENDPOINTS.devices,
});

/* ---------------------------------------------------------------------------
 * Logout configuration
 * ------------------------------------------------------------------------- */

export const SESSION_LOGOUT_CONFIG = Object.freeze({
  endpoint: SESSION_ENDPOINTS.logout,

  logoutAllEndpoint: SESSION_ENDPOINTS.logoutAll,

  invalidateServerSession: true,

  clearSensitiveApplicationState: true,

  clearAuthenticationContext: true,

  redirectAfterLogout: true,

  redirectPath: '/login',

  useServerRevocation: true,

  localOnlyLogoutAllowed: false,
});

/* ---------------------------------------------------------------------------
 * Cross-tab synchronization
 *
 * BroadcastChannel carries state-change notifications only.
 * Never broadcast session IDs, tokens, or credentials.
 * ------------------------------------------------------------------------- */

export const SESSION_SYNC_CONFIG = Object.freeze({
  enabled: true,

  channelName: 'medorbits-session-events',

  mechanism: 'BroadcastChannel',

  synchronizeLogout: true,

  synchronizeExpiration: true,

  synchronizeRenewal: true,

  broadcastCredentials: false,

  broadcastSessionIdentifiers: false,

  fallbackToStorageEvents: false,
});

export const SESSION_EVENTS = Object.freeze({
  SESSION_INITIALIZED: 'session:initialized',

  SESSION_VALIDATED: 'session:validated',

  SESSION_ACTIVITY: 'session:activity',

  SESSION_RENEWAL_STARTED: 'session:renewal-started',

  SESSION_RENEWED: 'session:renewed',

  SESSION_RENEWAL_FAILED: 'session:renewal-failed',

  SESSION_EXPIRING: 'session:expiring',

  SESSION_EXPIRED: 'session:expired',

  SESSION_REVOKED: 'session:revoked',

  SESSION_LOGOUT: 'session:logout',
});

/* ---------------------------------------------------------------------------
 * Session security
 * ------------------------------------------------------------------------- */

export const SESSION_SECURITY_CONFIG = Object.freeze({
  requireHTTPSInProduction: true,

  requireHttpOnlyCookie: true,

  requireSecureCookieInProduction: true,

  requireSameSiteCookie: true,

  requireCSRFProtection: true,

  requireBackendSessionValidation: true,

  preventSessionIdentifierExposure: true,

  preventTokenStorageInBrowser: true,

  preventSessionFixation: true,

  rotateSessionAfterAuthentication: true,

  rotateSessionAfterPrivilegeChange: true,

  revokeSessionAfterPasswordChange: true,

  revokeSessionAfterAccountDeactivation: true,

  enforceServerSideExpiration: true,

  preventClientSideAuthorization: true,
});

/* ---------------------------------------------------------------------------
 * Session status
 * ------------------------------------------------------------------------- */

export const SESSION_STATUS = Object.freeze({
  UNKNOWN: 'unknown',

  INITIALIZING: 'initializing',

  AUTHENTICATED: 'authenticated',

  UNAUTHENTICATED: 'unauthenticated',

  ACTIVE: 'active',

  IDLE: 'idle',

  EXPIRING: 'expiring',

  EXPIRED: 'expired',

  REVOKED: 'revoked',

  ERROR: 'error',
});

/* ---------------------------------------------------------------------------
 * Session messages
 * ------------------------------------------------------------------------- */

export const SESSION_MESSAGES = Object.freeze({
  INITIALIZING: 'Checking your session.',

  AUTHENTICATED: 'Your session is active.',

  UNAUTHENTICATED: 'Please sign in to continue.',

  SESSION_EXPIRED: 'Your session has expired. Please sign in again.',

  SESSION_EXPIRING: 'Your session is about to expire.',

  SESSION_RENEWED: 'Your session has been renewed.',

  SESSION_RENEWAL_FAILED: 'Unable to renew your session.',

  SESSION_REVOKED: 'Your session is no longer valid.',

  SESSION_TERMINATED: 'You have been signed out.',

  SESSION_ERROR: 'Unable to verify your session.',
});

/* ---------------------------------------------------------------------------
 * Session utilities
 * ------------------------------------------------------------------------- */

export const isSessionLifecycle = (state) =>
  Object.values(SESSION_LIFECYCLE).includes(state);

export const isSessionStatus = (status) =>
  Object.values(SESSION_STATUS).includes(status);

export const getSessionEndpoint = (action) => {
  if (
    typeof action !== 'string' ||
    !Object.hasOwn(SESSION_ENDPOINTS, action)
  ) {
    return null;
  }

  return SESSION_ENDPOINTS[action];
};

export const getSessionUrl = (action) => {
  const endpoint = getSessionEndpoint(action);

  return endpoint ? getApiUrl(endpoint) : null;
};

export const createSessionRequestConfig = (
  action,
  options = {}
) => {
  const endpoint = getSessionEndpoint(action);

  if (!endpoint) {
    throw new Error(`Unknown session action: ${action}`);
  }

  return {
    url: getApiUrl(endpoint),

    method: options.method || 'POST',

    timeout:
      options.timeout ||
      SESSION_API_CONFIG.timeout,

    withCredentials: true,

    headers: {
      ...SESSION_API_CONFIG.headers,
      ...(options.headers || {}),
    },

    ...(options.data !== undefined
      ? { data: options.data }
      : {}),
  };
};

/* ---------------------------------------------------------------------------
 * Session configuration validation
 * ------------------------------------------------------------------------- */

export const validateSessionConfig = () => {
  const errors = [];
  const warnings = [];

  if (
    SESSION_DURATION.idleTimeoutMilliseconds <= 0
  ) {
    errors.push('Session idle timeout must be positive.');
  }

  if (
    SESSION_DURATION.absoluteTimeoutMilliseconds <= 0
  ) {
    errors.push('Session absolute timeout must be positive.');
  }

  if (
    SESSION_DURATION.renewalThresholdMilliseconds >=
    SESSION_DURATION.absoluteTimeoutMilliseconds
  ) {
    errors.push(
      'Session renewal threshold must be shorter than the absolute timeout.'
    );
  }

  if (
    SESSION_STORAGE_CONFIG.useLocalStorage ||
    SESSION_STORAGE_CONFIG.storeAccessTokenInBrowser ||
    SESSION_STORAGE_CONFIG.storeRefreshTokenInBrowser
  ) {
    errors.push(
      'Authentication credentials must not be stored in browser storage.'
    );
  }

  if (
    IS_PRODUCTION &&
    !SESSION_COOKIE_CONFIG.secure
  ) {
    errors.push(
      'Session cookies must be secure in production.'
    );
  }

  if (
    SESSION_COOKIE_CONFIG.httpOnly !== true
  ) {
    errors.push(
      'Authentication cookies must use HttpOnly.'
    );
  }

  if (
    SESSION_DEVICE_CONFIG.maximumConcurrentSessions < 1
  ) {
    errors.push(
      'Maximum concurrent sessions must be at least one.'
    );
  }

  if (
    SESSION_ACTIVITY_CONFIG.sendActivityToBackend &&
    !SESSION_ACTIVITY_CONFIG.activityEndpoint
  ) {
    errors.push(
      'Session activity endpoint is missing.'
    );
  }

  if (
    IS_DEVELOPMENT &&
    SESSION_COOKIE_CONFIG.secure
  ) {
    warnings.push(
      'Secure cookies require HTTPS in the development environment.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
    warnings: Object.freeze(warnings),
  });
};

/* ---------------------------------------------------------------------------
 * Central session configuration
 * ------------------------------------------------------------------------- */

export const SESSION_CONFIG = Object.freeze({
  identity: SESSION_IDENTITY,

  lifecycle: SESSION_LIFECYCLE,

  duration: SESSION_DURATION,

  cookie: SESSION_COOKIE_CONFIG,

  storage: SESSION_STORAGE_CONFIG,

  api: SESSION_API_CONFIG,

  endpoints: SESSION_ENDPOINTS,

  validation: SESSION_VALIDATION,

  renewal: SESSION_RENEWAL_CONFIG,

  activity: SESSION_ACTIVITY_CONFIG,

  expiration: SESSION_EXPIRATION_CONFIG,

  devices: SESSION_DEVICE_CONFIG,

  logout: SESSION_LOGOUT_CONFIG,

  synchronization: SESSION_SYNC_CONFIG,

  events: SESSION_EVENTS,

  security: SESSION_SECURITY_CONFIG,

  status: SESSION_STATUS,

  messages: SESSION_MESSAGES,

  isLifecycle: isSessionLifecycle,

  isStatus: isSessionStatus,

  getEndpoint: getSessionEndpoint,

  getUrl: getSessionUrl,

  createRequestConfig: createSessionRequestConfig,

  validate: validateSessionConfig,
});

export default SESSION_CONFIG;
