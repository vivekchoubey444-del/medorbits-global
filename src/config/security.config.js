/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/config/security.config.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - Centralized frontend security configuration.
 *   - Authentication and session security policies.
 *   - API request and browser security controls.
 *   - Input validation and output safety policies.
 *   - File upload and data protection policies.
 *   - Security configuration validation.
 *
 * SECURITY POLICY
 *   - Never store secrets in frontend configuration.
 *   - Never trust client-side authorization decisions.
 *   - Never expose database credentials or private API keys.
 *   - Enforce all critical security controls on the backend.
 * =============================================================================
 */

import { IS_DEVELOPMENT, IS_PRODUCTION } from './environment.config.js';

/* ---------------------------------------------------------------------------
 * Security identity
 * ------------------------------------------------------------------------- */

export const SECURITY_IDENTITY = Object.freeze({
  name: 'MedOrbits Global Security Configuration',
  version: '3.2.2',
  scope: 'frontend',
  enforcement: 'backend-and-infrastructure',
});

/* ---------------------------------------------------------------------------
 * Global security policy
 * ------------------------------------------------------------------------- */

export const SECURITY_POLICY = Object.freeze({
  enabled: true,

  enforceHTTPSInProduction: true,

  trustClientAuthorization: false,

  allowClientSideSecretStorage: false,

  allowDirectDatabaseAccess: false,

  allowUnsafeInlineScripts: false,

  allowUnsafeEval: false,

  requireBackendValidation: true,

  requireServerSideAuthorization: true,

  requireSecureTransport: true,

  requireAuditLogging: true,

  defaultDeny: true,
});

/* ---------------------------------------------------------------------------
 * Authentication security
 * ------------------------------------------------------------------------- */

export const AUTH_SECURITY_CONFIG = Object.freeze({
  requireAuthenticationForPrivateRoutes: true,

  requireBackendRoleVerification: true,

  requirePermissionChecks: true,

  allowGuestAccess: true,

  allowRememberMe: false,

  sessionRenewal: true,

  sessionValidation: true,

  tokenStorage: 'http-only-secure-cookie',

  accessTokenInLocalStorage: false,

  refreshTokenInLocalStorage: false,

  passwordPolicy: Object.freeze({
    minimumLength: 12,
    maximumLength: 128,
    requireUppercase: true,
    requireLowercase: true,
    requireNumber: true,
    requireSpecialCharacter: true,
  }),

  multiFactorAuthentication: Object.freeze({
    enabled: true,
    requiredForAdministrators: true,
    requiredForSensitiveOperations: true,
  }),
});

/* ---------------------------------------------------------------------------
 * Session security
 * ------------------------------------------------------------------------- */

export const SESSION_SECURITY_CONFIG = Object.freeze({
  cookie: Object.freeze({
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: 'lax',
    path: '/',
  }),

  idleTimeoutMinutes: 30,

  absoluteTimeoutHours: 12,

  renewBeforeExpiryMinutes: 5,

  invalidateOnLogout: true,

  invalidateOnPasswordChange: true,

  invalidateOnAccountDeactivation: true,

  enforceConcurrentSessionPolicy: true,

  concurrentSessions: 3,
});

/* ---------------------------------------------------------------------------
 * API request security
 * ------------------------------------------------------------------------- */

export const API_SECURITY_CONFIG = Object.freeze({
  requireHTTPSInProduction: true,

  withCredentials: true,

  requireCSRFProtection: true,

  requireOriginValidation: true,

  requireBackendAuthentication: true,

  requireRateLimiting: true,

  requireRequestValidation: true,

  requireResponseValidation: false,

  preventSensitiveQueryParameters: true,

  preventCredentialExposureInURLs: true,

  allowedMethods: Object.freeze([
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS',
  ]),

  allowedContentTypes: Object.freeze([
    'application/json',
    'multipart/form-data',
  ]),

  maximumRequestSizeBytes: 10 * 1024 * 1024,
});

/* ---------------------------------------------------------------------------
 * Cross-site request forgery protection
 * ------------------------------------------------------------------------- */

export const CSRF_SECURITY_CONFIG = Object.freeze({
  enabled: true,

  cookieName: 'csrf_token',

  headerName: 'X-CSRF-Token',

  protectedMethods: Object.freeze([
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
  ]),

  requireSameOrigin: true,

  tokenValidation: 'backend',

  tokenStorage: 'memory',

  allowTokenInURL: false,
});

/* ---------------------------------------------------------------------------
 * Content Security Policy
 *
 * This is policy metadata for the deployment layer.
 * Configure actual CSP response headers through Express or the hosting layer.
 * ------------------------------------------------------------------------- */

export const CONTENT_SECURITY_POLICY = Object.freeze({
  'default-src': Object.freeze([
    "'self'",
  ]),

  'script-src': Object.freeze([
    "'self'",
  ]),

  'style-src': Object.freeze([
    "'self'",
    "'unsafe-inline'",
  ]),

  'img-src': Object.freeze([
    "'self'",
    'data:',
    'blob:',
    'https:',
  ]),

  'font-src': Object.freeze([
    "'self'",
    'data:',
    'https:',
  ]),

  'connect-src': Object.freeze([
    "'self'",
    'https:',
    'wss:',
  ]),

  'media-src': Object.freeze([
    "'self'",
    'https:',
    'blob:',
  ]),

  'object-src': Object.freeze([
    "'none'",
  ]),

  'base-uri': Object.freeze([
    "'self'",
  ]),

  'form-action': Object.freeze([
    "'self'",
  ]),

  'frame-ancestors': Object.freeze([
    "'none'",
  ]),

  'upgrade-insecure-requests': IS_PRODUCTION,
});

/* ---------------------------------------------------------------------------
 * HTTP security headers
 * ------------------------------------------------------------------------- */

export const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',

  'X-Frame-Options': 'DENY',

  'Referrer-Policy': 'strict-origin-when-cross-origin',

  'Permissions-Policy': [
    'camera=()',
    'microphone=()',
    'geolocation=()',
    'payment=()',
  ].join(', '),

  'Cross-Origin-Opener-Policy': 'same-origin',

  'Cross-Origin-Resource-Policy': 'same-origin',

  'Strict-Transport-Security': IS_PRODUCTION
    ? 'max-age=31536000; includeSubDomains'
    : null,
});

/* ---------------------------------------------------------------------------
 * Input validation security
 * ------------------------------------------------------------------------- */

export const INPUT_SECURITY_CONFIG = Object.freeze({
  trimStrings: true,

  normalizeUnicode: true,

  rejectNullBytes: true,

  rejectControlCharacters: true,

  maximumStringLength: 20000,

  maximumObjectDepth: 10,

  maximumArrayLength: 1000,

  preventPrototypePollution: true,

  rejectUnexpectedFields: true,

  validateOnClient: true,

  validateOnServer: true,

  allowRawHTML: false,

  allowUnsafeURLs: false,
});

/* ---------------------------------------------------------------------------
 * Output and rendering security
 * ------------------------------------------------------------------------- */

export const OUTPUT_SECURITY_CONFIG = Object.freeze({
  escapeHTML: true,

  sanitizeHTML: true,

  sanitizeRichText: true,

  preventDOMInjection: true,

  preventUnsafeHTMLRendering: true,

  preventJavascriptURLs: true,

  preventDataURLsForNavigation: true,

  useTextContentForPlainText: true,

  requireTrustedHTMLForRichContent: true,
});

/* ---------------------------------------------------------------------------
 * File upload security
 * ------------------------------------------------------------------------- */

export const FILE_SECURITY_CONFIG = Object.freeze({
  enabled: true,

  validateFileExtension: true,

  validateMimeType: true,

  inspectFileSignatureOnServer: true,

  malwareScanningRequired: true,

  privateStorageRequired: true,

  publicExecutableFiles: false,

  maximumFiles: 10,

  maximumFileSizeBytes: 10 * 1024 * 1024,

  maximumTotalSizeBytes: 30 * 1024 * 1024,

  allowedExtensions: Object.freeze([
    '.pdf',
    '.jpg',
    '.jpeg',
    '.png',
    '.webp',
    '.doc',
    '.docx',
    '.xls',
    '.xlsx',
    '.csv',
  ]),

  blockedExtensions: Object.freeze([
    '.exe',
    '.dll',
    '.bat',
    '.cmd',
    '.com',
    '.msi',
    '.sh',
    '.ps1',
    '.vbs',
    '.js',
    '.mjs',
    '.jar',
    '.php',
    '.html',
    '.htm',
    '.svg',
  ]),
});

/* ---------------------------------------------------------------------------
 * Personal data protection
 * ------------------------------------------------------------------------- */

export const DATA_SECURITY_CONFIG = Object.freeze({
  minimizeDataCollection: true,

  requirePurposeLimitation: true,

  requireConsentWhereApplicable: true,

  encryptSensitiveDataAtRest: true,

  encryptSensitiveDataInTransit: true,

  preventSensitiveDataInURLs: true,

  preventSensitiveDataInLogs: true,

  preventSensitiveDataInBrowserStorage: true,

  restrictDocumentAccess: true,

  requireServerSideAccessControl: true,

  enforceRetentionPolicies: true,

  requireSecureDocumentDelivery: true,
});

/* ---------------------------------------------------------------------------
 * Browser storage security
 * ------------------------------------------------------------------------- */

export const STORAGE_SECURITY_CONFIG = Object.freeze({
  localStorage: Object.freeze({
    allow: true,
    permittedData: Object.freeze([
      'language_preference',
      'theme_preference',
      'accessibility_preference',
    ]),
    prohibitedData: Object.freeze([
      'password',
      'access_token',
      'refresh_token',
      'session_id',
      'payment_credentials',
      'personal_documents',
    ]),
  }),

  sessionStorage: Object.freeze({
    allow: true,
    permittedData: Object.freeze([
      'temporary_ui_state',
      'non_sensitive_form_state',
    ]),
  }),

  indexedDB: Object.freeze({
    allow: false,
    reason: 'Sensitive application data must remain server-controlled.',
  }),

  cookies: Object.freeze({
    allowNonSensitivePreferences: true,
    authenticationCookiesManagedByBackend: true,
  }),
});

/* ---------------------------------------------------------------------------
 * Rate limiting policy
 *
 * Backend middleware must implement actual rate limits.
 * ------------------------------------------------------------------------- */

export const RATE_LIMIT_SECURITY_CONFIG = Object.freeze({
  enabled: true,

  login: Object.freeze({
    windowSeconds: 900,
    maximumRequests: 5,
  }),

  passwordReset: Object.freeze({
    windowSeconds: 3600,
    maximumRequests: 3,
  }),

  emailVerification: Object.freeze({
    windowSeconds: 3600,
    maximumRequests: 5,
  }),

  generalApi: Object.freeze({
    windowSeconds: 60,
    maximumRequests: 100,
  }),

  fileUpload: Object.freeze({
    windowSeconds: 3600,
    maximumRequests: 20,
  }),

  payment: Object.freeze({
    windowSeconds: 60,
    maximumRequests: 10,
  }),
});

/* ---------------------------------------------------------------------------
 * Payment security
 * ------------------------------------------------------------------------- */

export const PAYMENT_SECURITY_POLICY = Object.freeze({
  requireServerGeneratedOrder: true,

  requireServerSideAmountValidation: true,

  requireGatewaySignatureVerification: true,

  requireWebhookSignatureVerification: true,

  requireIdempotency: true,

  preventClientSidePaymentApproval: true,

  preventClientSideRefundApproval: true,

  neverStoreCardSecurityCodes: true,

  neverStoreRawCardCredentials: true,
});

/* ---------------------------------------------------------------------------
 * Logging and monitoring security
 * ------------------------------------------------------------------------- */

export const LOGGING_SECURITY_CONFIG = Object.freeze({
  redactPasswords: true,

  redactTokens: true,

  redactCookies: true,

  redactPaymentCredentials: true,

  redactPersonalDocuments: true,

  redactSensitivePersonalData: true,

  avoidStackTraceExposureToUsers: true,

  requireBackendAuditLogs: true,

  avoidSecurityDecisionsBasedOnFrontendLogs: true,
});

/* ---------------------------------------------------------------------------
 * Security event categories
 * ------------------------------------------------------------------------- */

export const SECURITY_EVENTS = Object.freeze({
  LOGIN_SUCCESS: 'login_success',
  LOGIN_FAILURE: 'login_failure',
  LOGOUT: 'logout',

  SESSION_EXPIRED: 'session_expired',
  SESSION_REVOKED: 'session_revoked',

  ACCESS_DENIED: 'access_denied',
  PERMISSION_DENIED: 'permission_denied',

  PASSWORD_CHANGED: 'password_changed',
  MFA_CHALLENGE: 'mfa_challenge',

  FILE_UPLOAD_REJECTED: 'file_upload_rejected',
  SUSPICIOUS_REQUEST: 'suspicious_request',

  PAYMENT_VERIFICATION_FAILED: 'payment_verification_failed',

  ACCOUNT_LOCKED: 'account_locked',
});

/* ---------------------------------------------------------------------------
 * Environment-specific security configuration
 * ------------------------------------------------------------------------- */

export const SECURITY_ENVIRONMENT_CONFIG = Object.freeze({
  development: Object.freeze({
    enforceHTTPS: false,
    debugSecurity: true,
    verboseErrors: true,
  }),

  production: Object.freeze({
    enforceHTTPS: true,
    debugSecurity: false,
    verboseErrors: false,
  }),
});

export const ACTIVE_SECURITY_PROFILE = IS_PRODUCTION
  ? SECURITY_ENVIRONMENT_CONFIG.production
  : SECURITY_ENVIRONMENT_CONFIG.development;

/* ---------------------------------------------------------------------------
 * Security utilities
 * ------------------------------------------------------------------------- */

export const isAllowedHttpMethod = (method) =>
  API_SECURITY_CONFIG.allowedMethods.includes(
    String(method).toUpperCase()
  );

export const isAllowedContentType = (contentType) => {
  if (typeof contentType !== 'string') return false;

  const normalized = contentType
    .split(';')[0]
    .trim()
    .toLowerCase();

  return API_SECURITY_CONFIG.allowedContentTypes.includes(
    normalized
  );
};

export const isAllowedFileExtension = (filename) => {
  if (typeof filename !== 'string') return false;

  const extension = filename
    .split('.')
    .pop()
    ?.toLowerCase();

  if (!extension) return false;

  return FILE_SECURITY_CONFIG.allowedExtensions.includes(
    `.${extension}`
  );
};

export const isBlockedFileExtension = (filename) => {
  if (typeof filename !== 'string') return true;

  const extension = filename
    .split('.')
    .pop()
    ?.toLowerCase();

  if (!extension) return true;

  return FILE_SECURITY_CONFIG.blockedExtensions.includes(
    `.${extension}`
  );
};

export const isSecureUrl = (url) => {
  if (typeof url !== 'string') return false;

  try {
    const parsed = new URL(url, import.meta.env?.BASE_URL || '/');

    if (IS_PRODUCTION && parsed.protocol !== 'https:') {
      return false;
    }

    return ['https:', 'http:'].includes(parsed.protocol);
  } catch {
    return false;
  }
};

/* ---------------------------------------------------------------------------
 * Security configuration validation
 * ------------------------------------------------------------------------- */

export const validateSecurityConfig = () => {
  const errors = [];
  const warnings = [];

  if (!SECURITY_POLICY.enabled) {
    errors.push('Global security policy is disabled.');
  }

  if (
    IS_PRODUCTION &&
    !SECURITY_POLICY.enforceHTTPSInProduction
  ) {
    errors.push('HTTPS enforcement must be enabled in production.');
  }

  if (
    AUTH_SECURITY_CONFIG.accessTokenInLocalStorage ||
    AUTH_SECURITY_CONFIG.refreshTokenInLocalStorage
  ) {
    errors.push('Authentication tokens must not be stored in localStorage.');
  }

  if (
    SESSION_SECURITY_CONFIG.idleTimeoutMinutes <= 0 ||
    SESSION_SECURITY_CONFIG.absoluteTimeoutHours <= 0
  ) {
    errors.push('Session timeout values must be positive.');
  }

  if (
    FILE_SECURITY_CONFIG.maximumFileSizeBytes <= 0 ||
    FILE_SECURITY_CONFIG.maximumFiles <= 0
  ) {
    errors.push('File upload limits must be positive.');
  }

  if (
    PAYMENT_SECURITY_POLICY.neverStoreRawCardCredentials !== true
  ) {
    errors.push('Raw card credentials must never be stored.');
  }

  if (
    OUTPUT_SECURITY_CONFIG.allowRawHTML
  ) {
    errors.push('Raw HTML rendering must not be enabled by default.');
  }

  if (
    !DATA_SECURITY_CONFIG.requireServerSideAccessControl
  ) {
    errors.push('Server-side access control is required.');
  }

  if (
    IS_DEVELOPMENT &&
    ACTIVE_SECURITY_PROFILE.verboseErrors
  ) {
    warnings.push(
      'Verbose development errors must never be exposed in production.'
    );
  }

  if (
    IS_PRODUCTION &&
    !SECURITY_HEADERS['Strict-Transport-Security']
  ) {
    warnings.push(
      'Configure HSTS at the production server or edge.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
    warnings: Object.freeze(warnings),
  });
};

/* ---------------------------------------------------------------------------
 * Central security configuration
 * ------------------------------------------------------------------------- */

export const SECURITY_CONFIG = Object.freeze({
  identity: SECURITY_IDENTITY,

  policy: SECURITY_POLICY,

  authentication: AUTH_SECURITY_CONFIG,
  session: SESSION_SECURITY_CONFIG,

  api: API_SECURITY_CONFIG,
  csrf: CSRF_SECURITY_CONFIG,

  contentSecurityPolicy: CONTENT_SECURITY_POLICY,
  headers: SECURITY_HEADERS,

  input: INPUT_SECURITY_CONFIG,
  output: OUTPUT_SECURITY_CONFIG,

  files: FILE_SECURITY_CONFIG,
  data: DATA_SECURITY_CONFIG,
  storage: STORAGE_SECURITY_CONFIG,

  rateLimits: RATE_LIMIT_SECURITY_CONFIG,
  payments: PAYMENT_SECURITY_POLICY,

  logging: LOGGING_SECURITY_CONFIG,
  events: SECURITY_EVENTS,

  environment: SECURITY_ENVIRONMENT_CONFIG,
  activeProfile: ACTIVE_SECURITY_PROFILE,

  isAllowedHttpMethod,
  isAllowedContentType,
  isAllowedFileExtension,
  isBlockedFileExtension,
  isSecureUrl,

  validate: validateSecurityConfig,
});

export default SECURITY_CONFIG;
