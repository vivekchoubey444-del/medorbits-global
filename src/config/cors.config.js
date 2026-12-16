/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/cors.config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Centralized frontend CORS and cross-origin request configuration.
 *
 * Responsibilities:
 *   - Frontend origin identification.
 *   - API origin configuration.
 *   - Cross-origin request compatibility.
 *   - Credential policy metadata.
 *   - Development and production origin validation.
 *
 * Security:
 *   - Browser configuration cannot enforce server-side CORS.
 *   - Never use wildcard origins with credentialed requests.
 *   - Backend must validate Origin headers.
 *   - CORS is not an authentication or authorization mechanism.
 * =============================================================================
 */

// =============================================================================
// ENVIRONMENT
// =============================================================================

const ENV = import.meta.env ?? {};

const IS_PRODUCTION = ENV.PROD === true;

const CURRENT_ORIGIN =
  typeof window !== 'undefined'
    ? window.location.origin
    : null;

const getBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return String(value).trim().toLowerCase() === 'true';
};

// =============================================================================
// ORIGIN NORMALIZATION
// =============================================================================

const normalizeOrigin = (value) => {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }

  const input = value.trim();

  if (
    input === '*' ||
    input.startsWith('//') ||
    /[\s<>"'`]/.test(input)
  ) {
    return null;
  }

  try {
    const url = new URL(input);

    if (!['http:', 'https:'].includes(url.protocol)) {
      return null;
    }

    if (url.username || url.password) {
      return null;
    }

    if (
      url.pathname !== '/' ||
      url.search ||
      url.hash
    ) {
      return null;
    }

    if (IS_PRODUCTION && url.protocol !== 'https:') {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
};

// =============================================================================
// FRONTEND ORIGIN CONFIGURATION
// =============================================================================

const configuredFrontendOrigin = normalizeOrigin(
  ENV.VITE_FRONTEND_URL
);

export const FRONTEND_ORIGIN =
  configuredFrontendOrigin || CURRENT_ORIGIN;

// =============================================================================
// API ORIGIN CONFIGURATION
// =============================================================================

export const API_ORIGIN = normalizeOrigin(
  ENV.VITE_API_ORIGIN
);

// =============================================================================
// ALLOWED ORIGIN METADATA
//
// These origins describe expected frontend deployments.
// They do not configure browser CORS or authorize backend requests.
// =============================================================================

const configuredOrigins = String(
  ENV.VITE_ALLOWED_FRONTEND_ORIGINS || ''
)
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = [
  FRONTEND_ORIGIN,
  ...configuredOrigins
].filter(Boolean);

export const EXPECTED_FRONTEND_ORIGINS = Object.freeze([
  ...new Set(allowedOrigins)
]);

// =============================================================================
// CREDENTIAL POLICY
// =============================================================================

export const CORS_CREDENTIAL_CONFIG = Object.freeze({
  enabled: getBoolean(
    ENV.VITE_CORS_CREDENTIALS,
    true
  ),

  authenticationMethod: 'http-only-cookie',

  allowAuthorizationHeader: true,

  allowCookieAuthentication: true,

  wildcardOriginAllowed: false,

  exposeCredentialsToJavaScript: false
});

// =============================================================================
// REQUEST HEADER POLICY
// =============================================================================

export const CORS_REQUEST_CONFIG = Object.freeze({
  mode: 'cors',

  credentials: CORS_CREDENTIAL_CONFIG.enabled
    ? 'include'
    : 'same-origin',

  headers: Object.freeze([
    'Accept',
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'X-CSRF-Token'
  ]),

  methods: Object.freeze([
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS'
  ]),

  cache: 'no-store'
});

// =============================================================================
// RESPONSE HEADER METADATA
//
// These headers must be emitted by the backend.
// Listing them here does not cause the browser to receive them.
// =============================================================================

export const CORS_RESPONSE_CONFIG = Object.freeze({
  allowedHeaders: Object.freeze([
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'X-CSRF-Token'
  ]),

  exposedHeaders: Object.freeze([
    'Content-Length',
    'Content-Disposition',
    'X-Request-ID'
  ]),

  maxAge: 600,

  varyOrigin: true
});

// =============================================================================
// PREFLIGHT CONFIGURATION
// =============================================================================

export const CORS_PREFLIGHT_CONFIG = Object.freeze({
  enabled: true,

  method: 'OPTIONS',

  maxAge: CORS_RESPONSE_CONFIG.maxAge,

  cache: 'no-store'
});

// =============================================================================
// SECURITY POLICY
// =============================================================================

export const CORS_SECURITY_CONFIG = Object.freeze({
  enabled: true,

  allowWildcardOrigin: false,

  allowNullOrigin: false,

  allowCredentialsWithWildcard: false,

  validateOriginOnBackend: true,

  validatePreflightOnBackend: true,

  requireHttpsInProduction: true,

  rejectUnknownOrigins: true,

  requireCsrfProtectionForCookieAuthentication: true,

  exposeInternalServerHeaders: false
});

// =============================================================================
// DEVELOPMENT CONFIGURATION
// =============================================================================

export const CORS_DEVELOPMENT_CONFIG = Object.freeze({
  enabled: !IS_PRODUCTION,

  defaultFrontendOrigins: Object.freeze([
    'http://localhost:3000',
    'http://localhost:4173',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:4173',
    'http://127.0.0.1:5173'
  ]),

  allowLocalhost: !IS_PRODUCTION,

  allowNetworkOrigins: getBoolean(
    ENV.VITE_CORS_ALLOW_NETWORK_ORIGINS,
    false
  )
});

// =============================================================================
// ORIGIN VALIDATION UTILITIES
// =============================================================================

export const isValidOrigin = (origin) => {
  return normalizeOrigin(origin) !== null;
};

export const isExpectedFrontendOrigin = (origin) => {
  const normalizedOrigin = normalizeOrigin(origin);

  if (!normalizedOrigin) {
    return false;
  }

  if (
    EXPECTED_FRONTEND_ORIGINS.includes(normalizedOrigin)
  ) {
    return true;
  }

  if (
    !IS_PRODUCTION &&
    CORS_DEVELOPMENT_CONFIG.allowLocalhost
  ) {
    try {
      const hostname = new URL(normalizedOrigin).hostname;

      return (
        hostname === 'localhost' ||
        hostname === '127.0.0.1'
      );
    } catch {
      return false;
    }
  }

  return false;
};

// =============================================================================
// CONFIGURATION VALIDATION
// =============================================================================

export const validateCorsConfig = () => {
  const errors = [];

  if (
    CORS_CREDENTIAL_CONFIG.enabled &&
    CORS_CREDENTIAL_CONFIG.wildcardOriginAllowed
  ) {
    errors.push(
      'Credentialed requests cannot use a wildcard origin.'
    );
  }

  if (
    IS_PRODUCTION &&
    FRONTEND_ORIGIN?.startsWith('http://')
  ) {
    errors.push(
      'Production frontend origin must use HTTPS.'
    );
  }

  if (
    IS_PRODUCTION &&
    EXPECTED_FRONTEND_ORIGINS.length === 0
  ) {
    errors.push(
      'No production frontend origins have been configured.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
};

// =============================================================================
// COMPLETE CORS CONFIGURATION
// =============================================================================

export const CORS_CONFIG = Object.freeze({
  environment: ENV.MODE || 'development',

  frontendOrigin: FRONTEND_ORIGIN,

  apiOrigin: API_ORIGIN,

  expectedFrontendOrigins: EXPECTED_FRONTEND_ORIGINS,

  credentials: CORS_CREDENTIAL_CONFIG,

  request: CORS_REQUEST_CONFIG,

  response: CORS_RESPONSE_CONFIG,

  preflight: CORS_PREFLIGHT_CONFIG,

  security: CORS_SECURITY_CONFIG,

  development: CORS_DEVELOPMENT_CONFIG
});

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export default CORS_CONFIG;
