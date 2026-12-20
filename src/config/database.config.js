/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/database.config.js
 * Version: 3.3.0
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
 *   - Internal database errors are never exposed to the browser.
 *
 * Backend dependency:
 *   GET /api/health/ready
 *
 * Expected response:
 *   {
 *     "status": "ok",
 *     "database": {
 *       "status": "ready"
 *     }
 *   }
 * =============================================================================
 */

import { getApiUrl } from './api.config.js';

// =============================================================================
// ENVIRONMENT
// =============================================================================

const ENV = import.meta.env ?? {};

const IS_PRODUCTION = ENV.PROD === true;

const getBoolean = (value, fallback = false) => {
  if (
    value === undefined ||
    value === null ||
    value === ''
  ) {
    return fallback;
  }

  return String(value).trim().toLowerCase() === 'true';
};

const getNumber = (
  value,
  fallback,
  minimum = 0
) => {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed >= minimum
    ? parsed
    : fallback;
};

const freezeArray = (values) =>
  Object.freeze([...values]);

// =============================================================================
// DATABASE IDENTITY
// =============================================================================

export const DATABASE_IDENTITY = Object.freeze({
  provider: 'postgresql',
  engine: 'PostgreSQL',
  architecture: 'client-server',
  accessMode: 'backend-api-only',
  application: 'MedOrbits Global',
  applicationVersion: '3.3.0'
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

const HEALTH_ENDPOINT = getApiUrl(
  ENV.VITE_DATABASE_HEALTH_ENDPOINT || '/health/ready'
);

export const DATABASE_API_CONFIG = Object.freeze({
  healthEndpoint: HEALTH_ENDPOINT,

  statusEndpoint: HEALTH_ENDPOINT,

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

  supportedStates: freezeArray(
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

  acceptedDatabaseStates: freezeArray([
    'ready',
    'connected'
  ]),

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
// INTERNAL RESULT HELPERS
// =============================================================================

const createHealthResult = ({
  available = false,
  status = DATABASE_STATUS.UNKNOWN,
  reason,
  httpStatus,
  responseTime
} = {}) => {
  const result = {
    available,
    status
  };

  if (reason) {
    result.reason = reason;
  }

  if (
    Number.isInteger(httpStatus) &&
    httpStatus >= 100 &&
    httpStatus <= 599
  ) {
    result.httpStatus = httpStatus;
  }

  if (
    Number.isFinite(responseTime) &&
    responseTime >= 0
  ) {
    result.responseTime = responseTime;
  }

  return Object.freeze(result);
};

const isAcceptedDatabaseState = (value) =>
  DATABASE_HEALTH_CONFIG.acceptedDatabaseStates.includes(
    value
  );

const isValidHealthResponse = (result) => {
  if (
    !result ||
    typeof result !== 'object' ||
    Array.isArray(result)
  ) {
    return false;
  }

  if (
    !result.database ||
    typeof result.database !== 'object' ||
    Array.isArray(result.database)
  ) {
    return false;
  }

  return isAcceptedDatabaseState(
    result.database.status
  );
};

// =============================================================================
// DATABASE HEALTH CHECK
// =============================================================================

export const checkDatabaseHealth = async ({
  signal
} = {}) => {
  if (!DATABASE_ACCESS_CONFIG.enabled) {
    return createHealthResult({
      status: DATABASE_STATUS.UNAVAILABLE,
      reason: 'database_integration_disabled'
    });
  }

  if (!DATABASE_HEALTH_CONFIG.enabled) {
    return createHealthResult({
      status: DATABASE_STATUS.UNKNOWN,
      reason: 'health_monitoring_disabled'
    });
  }

  if (
    typeof fetch !== 'function' ||
    typeof AbortController !== 'function'
  ) {
    return createHealthResult({
      status: DATABASE_STATUS.UNAVAILABLE,
      reason: 'browser_api_unavailable'
    });
  }

  // Do not start a network request if the caller has already aborted.
  if (signal?.aborted) {
    return createHealthResult({
      status: DATABASE_STATUS.DISCONNECTED,
      reason: 'request_aborted'
    });
  }

  const controller = new AbortController();

  let timeoutId;
  let callerAborted = false;

  const startedAt = Date.now();

  const abortFromCaller = () => {
    callerAborted = true;
    controller.abort();
  };

  if (signal) {
    signal.addEventListener(
      'abort',
      abortFromCaller,
      { once: true }
    );

    // Handle abort between the initial check and listener registration.
    if (signal.aborted) {
      abortFromCaller();
    }
  }

  if (callerAborted) {
    signal?.removeEventListener(
      'abort',
      abortFromCaller
    );

    return createHealthResult({
      status: DATABASE_STATUS.DISCONNECTED,
      reason: 'request_aborted'
    });
  }

  timeoutId = setTimeout(
    () => controller.abort(),
    DATABASE_HEALTH_CONFIG.timeout
  );

  try {
    const response = await fetch(
      DATABASE_HEALTH_CONFIG.endpoint,
      {
        method: DATABASE_HEALTH_CONFIG.method,

        credentials: DATABASE_API_CONFIG.credentials,

        cache: DATABASE_API_CONFIG.cache,

        headers: DATABASE_API_CONFIG.headers,

        redirect: 'error',

        signal: controller.signal
      }
    );

    const responseTime = Date.now() - startedAt;

    if (!response.ok) {
      return createHealthResult({
        status: DATABASE_STATUS.UNAVAILABLE,
        reason: 'health_endpoint_unavailable',
        httpStatus: response.status,
        responseTime
      });
    }

    const contentType = response.headers.get(
      'content-type'
    );

    if (
      !contentType ||
      !contentType.toLowerCase().includes('application/json')
    ) {
      return createHealthResult({
        status: DATABASE_STATUS.UNKNOWN,
        reason: 'invalid_health_response',
        httpStatus: response.status,
        responseTime
      });
    }

    let result;

    try {
      result = await response.json();
    } catch {
      return createHealthResult({
        status: DATABASE_STATUS.UNKNOWN,
        reason: 'invalid_health_response',
        httpStatus: response.status,
        responseTime
      });
    }

    if (!isValidHealthResponse(result)) {
      return createHealthResult({
        status: DATABASE_STATUS.UNKNOWN,
        reason: 'database_readiness_not_confirmed',
        httpStatus: response.status,
        responseTime
      });
    }

    return createHealthResult({
      available: true,
      status: DATABASE_STATUS.CONNECTED,
      httpStatus: response.status,
      responseTime
    });

  } catch (error) {
    const responseTime = Date.now() - startedAt;

    if (callerAborted || signal?.aborted) {
      return createHealthResult({
        status: DATABASE_STATUS.DISCONNECTED,
        reason: 'request_aborted',
        responseTime
      });
    }

    if (
      error?.name === 'AbortError' ||
      controller.signal.aborted
    ) {
      return createHealthResult({
        status: DATABASE_STATUS.UNAVAILABLE,
        reason: 'request_timeout',
        responseTime
      });
    }

    return createHealthResult({
      status: DATABASE_STATUS.UNAVAILABLE,
      reason: 'network_error',
      responseTime
    });

  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }

    signal?.removeEventListener(
      'abort',
      abortFromCaller
    );
  }
};

// =============================================================================
// DATABASE CONFIGURATION VALIDATION
// =============================================================================

export const validateDatabaseConfig = () => {
  const errors = [];

  if (
    DATABASE_ACCESS_CONFIG.directClientConnection !== false
  ) {
    errors.push(
      'Direct frontend database connections are prohibited.'
    );
  }

  if (
    DATABASE_ACCESS_CONFIG.allowClientSideSQL !== false
  ) {
    errors.push(
      'Client-side SQL execution is prohibited.'
    );
  }

  if (
    DATABASE_ACCESS_CONFIG.allowClientSideTransactions !== false
  ) {
    errors.push(
      'Client-side database transactions are prohibited.'
    );
  }

  if (
    DATABASE_ACCESS_CONFIG.allowClientSideMigrations !== false
  ) {
    errors.push(
      'Client-side database migrations are prohibited.'
    );
  }

  if (
    DATABASE_SECURITY_CONFIG.credentialsInFrontend !== false
  ) {
    errors.push(
      'Database credentials must not be exposed to the frontend.'
    );
  }

  if (
    DATABASE_SECURITY_CONFIG.connectionStringInFrontend !== false
  ) {
    errors.push(
      'Database connection strings must not be exposed to the frontend.'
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
    typeof DATABASE_API_CONFIG.healthEndpoint !== 'string' ||
    DATABASE_API_CONFIG.healthEndpoint.trim().length === 0
  ) {
    errors.push(
      'Database health endpoint is missing.'
    );
  } else {
    try {
      const endpoint = new URL(
        DATABASE_API_CONFIG.healthEndpoint,
        'https://medorbits.invalid'
      );

      const isRelative =
        DATABASE_API_CONFIG.healthEndpoint.startsWith('/');

      if (
        !isRelative &&
        endpoint.protocol !== 'https:'
      ) {
        errors.push(
          'External database health endpoints must use HTTPS.'
        );
      }

      if (
        isRelative &&
        !DATABASE_API_CONFIG.healthEndpoint.startsWith('/')
      ) {
        errors.push(
          'Relative database health endpoints must start with /.'
        );
      }

      if (
        IS_PRODUCTION &&
        !isRelative &&
        endpoint.protocol !== 'https:'
      ) {
        errors.push(
          'Production API communication must use HTTPS.'
        );
      }
    } catch {
      errors.push(
        'Invalid database health endpoint.'
      );
    }
  }

  if (
    !Number.isFinite(DATABASE_API_CONFIG.timeout) ||
    DATABASE_API_CONFIG.timeout < 1000
  ) {
    errors.push(
      'Database API timeout must be at least 1000 milliseconds.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: freezeArray(errors)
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
