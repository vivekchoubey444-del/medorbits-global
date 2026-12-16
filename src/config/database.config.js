/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/database.config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Frontend-safe database integration configuration.
 *
 * Architecture:
 *   React Frontend -> Express API -> PostgreSQL
 *
 * Security:
 *   - No direct browser-to-database connections.
 *   - No database credentials or connection strings.
 *   - No frontend connection pools or SQL execution.
 *   - Backend controls all database operations.
 * =============================================================================
 */

import { getApiUrl } from './api.config.js';

// =============================================================================
// ENVIRONMENT
// =============================================================================

const ENV = import.meta.env ?? {};

const IS_PRODUCTION = ENV.PROD === true;

const getBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return String(value).trim().toLowerCase() === 'true';
};

const getNumber = (value, fallback, minimum = 0) => {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed >= minimum
    ? parsed
    : fallback;
};

// =============================================================================
// DATABASE IDENTITY
// =============================================================================

export const DATABASE_IDENTITY = Object.freeze({
  provider: 'postgresql',
  engine: 'PostgreSQL',
  architecture: 'client-server',
  accessMode: 'backend-api-only',
  application: 'MedOrbits Global',
  applicationVersion: '3.2.2'
});

// =============================================================================
// DATABASE ACCESS POLICY
// =============================================================================

export const DATABASE_ACCESS_CONFIG = Object.freeze({
  enabled: getBoolean(
    ENV.VITE_DATABASE_ENABLED,
    true
  ),

  directClientConnection: false,

  backendConnectionRequired: true,

  apiCommunicationRequired: true,

  allowClientSideSQL: false,

  allowClientSideTransactions: false,

  allowClientSideMigrations: false,

  exposeConnectionDetails: false,

  exposeCredentials: false
});

// =============================================================================
// DATABASE API CONFIGURATION
// =============================================================================

export const DATABASE_API_CONFIG = Object.freeze({
  healthEndpoint: getApiUrl('/health'),

  statusEndpoint: getApiUrl('/health'),

  credentials: 'include',

  timeout: getNumber(
    ENV.VITE_DATABASE_API_TIMEOUT,
    10000,
    1000
  ),

  cache: 'no-store',

  headers: Object.freeze({
    Accept: 'application/json'
  })
});

// =============================================================================
// DATABASE FEATURES
// =============================================================================

export const DATABASE_FEATURES = Object.freeze({
  healthMonitoring: getBoolean(
    ENV.VITE_DATABASE_HEALTH_MONITORING,
    true
  ),

  connectionStatus: true,

  availabilityMonitoring: true,

  offlineMode: true,

  automaticReconnection: false,

  clientSideQueries: false,

  clientSideTransactions: false,

  clientSideMigrations: false
});

// =============================================================================
// DATABASE STATUS
// =============================================================================

export const DATABASE_STATUS = Object.freeze({
  UNKNOWN: 'unknown',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
  CONNECTING: 'connecting',
  UNAVAILABLE: 'unavailable',
  DEGRADED: 'degraded',
  MAINTENANCE: 'maintenance'
});

// =============================================================================
// DATABASE STATUS CONFIGURATION
// =============================================================================

export const DATABASE_STATUS_CONFIG = Object.freeze({
  initialState: DATABASE_STATUS.UNKNOWN,

  supportedStates: Object.freeze(
    Object.values(DATABASE_STATUS)
  ),

  exposeInternalErrors: false,

  exposeDatabaseMetrics: false,

  showConnectionDetails: false
});

// =============================================================================
// DATABASE HEALTH CHECK
// =============================================================================

export const DATABASE_HEALTH_CONFIG = Object.freeze({
  enabled: DATABASE_FEATURES.healthMonitoring,

  endpoint: DATABASE_API_CONFIG.healthEndpoint,

  method: 'GET',

  timeout: DATABASE_API_CONFIG.timeout,

  polling: Object.freeze({
    enabled: getBoolean(
      ENV.VITE_DATABASE_HEALTH_POLLING,
      false
    ),

    interval: getNumber(
      ENV.VITE_DATABASE_HEALTH_INTERVAL,
      60000,
      5000
    )
  }),

  requireDatabaseReadiness: true,

  exposeInternalDetails: false
});

// =============================================================================
// DATABASE SECURITY
// =============================================================================

export const DATABASE_SECURITY_CONFIG = Object.freeze({
  credentialsInFrontend: false,

  connectionStringInFrontend: false,

  databasePasswordInFrontend: false,

  databaseHostInFrontend: false,

  databasePortInFrontend: false,

  directDatabaseAccess: false,

  requireBackendAuthentication: true,

  requireBackendAuthorization: true,

  requireEncryptedTransportInProduction: true,

  sensitiveErrorLogging: false,

  queryLoggingInFrontend: false,

  requireServerSideInputValidation: true,

  requireServerSideAccessControl: true
});

// =============================================================================
// DATABASE MONITORING
// =============================================================================

export const DATABASE_MONITORING_CONFIG = Object.freeze({
  enabled: getBoolean(
    ENV.VITE_DATABASE_MONITORING_ENABLED,
    false
  ),

  collectAvailability: true,

  collectResponseTime: true,

  collectQueryMetrics: false,

  collectConnectionPoolMetrics: false,

  exposeServerMetrics: false,

  logDatabaseErrors: false,

  reportNetworkFailures: true
});

// =============================================================================
// DATABASE ERROR MESSAGES
// =============================================================================

export const DATABASE_MESSAGES = Object.freeze({
  disabled: 'Database services are currently unavailable.',

  connected: 'Database service is available.',

  disconnected: 'Database service is disconnected.',

  unavailable: 'Database service is temporarily unavailable.',

  degraded: 'Database service is experiencing issues.',

  timeout: 'The database health check timed out.',

  networkError: 'Unable to communicate with the database service.',

  unknown: 'Database service status is unknown.'
});

// =============================================================================
// DATABASE HEALTH CHECK
//
// Requires the backend GET /api/health endpoint to return a documented
// database readiness field, for example:
//
// {
//   "status": "ok",
//   "database": {
//     "status": "ready"
//   }
// }
//
// The backend must never expose credentials, SQL errors, or internal
// connection details in this response.
// =============================================================================

export const checkDatabaseHealth = async ({
  signal
} = {}) => {
  if (!DATABASE_ACCESS_CONFIG.enabled) {
    return Object.freeze({
      available: false,
      status: DATABASE_STATUS.UNAVAILABLE,
      reason: 'database_integration_disabled'
    });
  }

  if (!DATABASE_HEALTH_CONFIG.enabled) {
    return Object.freeze({
      available: false,
      status: DATABASE_STATUS.UNKNOWN,
      reason: 'health_monitoring_disabled'
    });
  }

  const controller = new AbortController();

  const timeoutId = setTimeout(
    () => controller.abort(),
    DATABASE_HEALTH_CONFIG.timeout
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
      DATABASE_HEALTH_CONFIG.endpoint,
      {
        method: DATABASE_HEALTH_CONFIG.method,
        credentials: DATABASE_API_CONFIG.credentials,
        cache: DATABASE_API_CONFIG.cache,
        headers: DATABASE_API_CONFIG.headers,
        signal: controller.signal
      }
    );

    if (!response.ok) {
      return Object.freeze({
        available: false,
        status: DATABASE_STATUS.UNAVAILABLE,
        httpStatus: response.status
      });
    }

    const result = await response.json();

    // Only a documented readiness response establishes database readiness.
    const databaseReady =
      result?.database?.status === 'ready' ||
      result?.database?.status === 'connected';

    return Object.freeze({
      available: databaseReady,
      status: databaseReady
        ? DATABASE_STATUS.CONNECTED
        : DATABASE_STATUS.UNKNOWN
    });
  } catch (error) {
    const timedOut =
      error?.name === 'AbortError' &&
      !signal?.aborted;

    return Object.freeze({
      available: false,
      status: DATABASE_STATUS.UNAVAILABLE,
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
// CONFIGURATION VALIDATION
// =============================================================================

export const validateDatabaseConfig = () => {
  const errors = [];

  if (DATABASE_ACCESS_CONFIG.directClientConnection) {
    errors.push(
      'Direct frontend database connections are prohibited.'
    );
  }

  if (DATABASE_SECURITY_CONFIG.credentialsInFrontend) {
    errors.push(
      'Database credentials must not be exposed to the frontend.'
    );
  }

  if (
    IS_PRODUCTION &&
    DATABASE_SECURITY_CONFIG.requireEncryptedTransportInProduction !== true
  ) {
    errors.push(
      'Encrypted transport must be required in production.'
    );
  }

  if (
    !DATABASE_API_CONFIG.healthEndpoint.startsWith('/') &&
    !DATABASE_API_CONFIG.healthEndpoint.startsWith('https://')
  ) {
    errors.push(
      'Invalid database health endpoint.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
};

// =============================================================================
// COMPLETE DATABASE CONFIGURATION
// =============================================================================

export const DATABASE_CONFIG = Object.freeze({
  identity: DATABASE_IDENTITY,

  access: DATABASE_ACCESS_CONFIG,

  api: DATABASE_API_CONFIG,

  features: DATABASE_FEATURES,

  status: DATABASE_STATUS_CONFIG,

  health: DATABASE_HEALTH_CONFIG,

  security: DATABASE_SECURITY_CONFIG,

  monitoring: DATABASE_MONITORING_CONFIG,

  messages: DATABASE_MESSAGES
});

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export default DATABASE_CONFIG;
