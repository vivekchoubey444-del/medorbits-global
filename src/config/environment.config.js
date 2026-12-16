/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/config/environment.config.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - Centralized frontend environment configuration.
 *   - Vite environment variable access.
 *   - Development, staging, test and production profiles.
 *   - Runtime environment validation.
 *   - Safe frontend configuration defaults.
 *
 * SECURITY
 *   - Only VITE_ variables are exposed to frontend code.
 *   - Never store database credentials, private API keys or server secrets.
 *   - Backend environment configuration must remain server-side.
 * =============================================================================
 */

const RAW_ENV = import.meta.env ?? {};

const readString = (value, fallback = '') => {
  if (typeof value !== 'string') return fallback;

  const normalized = value.trim();
  return normalized || fallback;
};

const readBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return fallback;

  const normalized = value.trim().toLowerCase();

  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;

  return fallback;
};

const readNumber = (value, fallback, minimum = 0, maximum = Infinity) => {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) return fallback;

  return Math.min(maximum, Math.max(minimum, parsed));
};

const normalizeEnvironment = (value) => {
  const normalized = readString(value, 'production').toLowerCase();

  const aliases = {
    dev: 'development',
    development: 'development',
    test: 'test',
    testing: 'test',
    stage: 'staging',
    staging: 'staging',
    prod: 'production',
    production: 'production',
  };

  return aliases[normalized] ?? 'production';
};

/* ---------------------------------------------------------------------------
 * Environment identity
 * ------------------------------------------------------------------------- */

export const ENVIRONMENT_NAME = normalizeEnvironment(
  RAW_ENV.VITE_APP_ENV || RAW_ENV.MODE
);

export const ENVIRONMENT_MODE = readString(
  RAW_ENV.MODE,
  ENVIRONMENT_NAME
);

export const IS_DEVELOPMENT = ENVIRONMENT_NAME === 'development';
export const IS_TEST = ENVIRONMENT_NAME === 'test';
export const IS_STAGING = ENVIRONMENT_NAME === 'staging';
export const IS_PRODUCTION = ENVIRONMENT_NAME === 'production';

export const ENVIRONMENT_IDENTITY = Object.freeze({
  name: ENVIRONMENT_NAME,
  mode: ENVIRONMENT_MODE,
  isDevelopment: IS_DEVELOPMENT,
  isTest: IS_TEST,
  isStaging: IS_STAGING,
  isProduction: IS_PRODUCTION,
});

/* ---------------------------------------------------------------------------
 * Application environment variables
 * ------------------------------------------------------------------------- */

export const ENVIRONMENT_VARIABLES = Object.freeze({
  appName: readString(
    RAW_ENV.VITE_APP_NAME,
    'MedOrbits Global'
  ),

  appVersion: readString(
    RAW_ENV.VITE_APP_VERSION,
    '3.2.2'
  ),

  appUrl: readString(
    RAW_ENV.VITE_APP_URL,
    ''
  ),

  apiBaseUrl: readString(
    RAW_ENV.VITE_API_BASE_URL,
    '/api'
  ),

  apiTimeout: readNumber(
    RAW_ENV.VITE_API_TIMEOUT,
    30000,
    1000,
    120000
  ),

  defaultLanguage: readString(
    RAW_ENV.VITE_DEFAULT_LANGUAGE,
    'en'
  ),

  defaultTimezone: readString(
    RAW_ENV.VITE_DEFAULT_TIMEZONE,
    'Asia/Kolkata'
  ),

  enableDebug: readBoolean(
    RAW_ENV.VITE_ENABLE_DEBUG,
    IS_DEVELOPMENT
  ),

  enableAnalytics: readBoolean(
    RAW_ENV.VITE_ENABLE_ANALYTICS,
    IS_PRODUCTION
  ),

  enableServiceWorker: readBoolean(
    RAW_ENV.VITE_ENABLE_SERVICE_WORKER,
    IS_PRODUCTION
  ),

  enableSourceMaps: readBoolean(
    RAW_ENV.VITE_ENABLE_SOURCE_MAPS,
    IS_DEVELOPMENT
  ),
});

/* ---------------------------------------------------------------------------
 * Environment-specific profiles
 * ------------------------------------------------------------------------- */

export const ENVIRONMENT_PROFILES = Object.freeze({
  development: Object.freeze({
    name: 'development',
    debug: true,
    analytics: false,
    serviceWorker: false,
    sourceMaps: true,
    logLevel: 'debug',
    apiTimeout: 30000,
  }),

  test: Object.freeze({
    name: 'test',
    debug: false,
    analytics: false,
    serviceWorker: false,
    sourceMaps: false,
    logLevel: 'error',
    apiTimeout: 15000,
  }),

  staging: Object.freeze({
    name: 'staging',
    debug: false,
    analytics: true,
    serviceWorker: true,
    sourceMaps: false,
    logLevel: 'warn',
    apiTimeout: 30000,
  }),

  production: Object.freeze({
    name: 'production',
    debug: false,
    analytics: true,
    serviceWorker: true,
    sourceMaps: false,
    logLevel: 'error',
    apiTimeout: 30000,
  }),
});

export const ACTIVE_ENVIRONMENT_PROFILE =
  ENVIRONMENT_PROFILES[ENVIRONMENT_NAME] ??
  ENVIRONMENT_PROFILES.production;

/* ---------------------------------------------------------------------------
 * Feature switches
 * ------------------------------------------------------------------------- */

export const ENVIRONMENT_FEATURES = Object.freeze({
  debug: ENVIRONMENT_VARIABLES.enableDebug,
  analytics: ENVIRONMENT_VARIABLES.enableAnalytics,
  serviceWorker: ENVIRONMENT_VARIABLES.enableServiceWorker,
  sourceMaps: ENVIRONMENT_VARIABLES.enableSourceMaps,

  developmentTools: IS_DEVELOPMENT,
  mockApi: IS_TEST && readBoolean(RAW_ENV.VITE_ENABLE_MOCK_API, false),
  maintenanceMode: readBoolean(
    RAW_ENV.VITE_MAINTENANCE_MODE,
    false
  ),
});

/* ---------------------------------------------------------------------------
 * Runtime security policy
 * ------------------------------------------------------------------------- */

export const ENVIRONMENT_SECURITY = Object.freeze({
  exposeServerSecrets: false,
  exposeDatabaseCredentials: false,
  exposePrivateApiKeys: false,

  requireHttpsInProduction: true,

  allowDebugInProduction: false,
  allowSourceMapsInProduction: false,

  allowMockApi: IS_TEST,

  frontendVariablePrefix: 'VITE_',
});

/* ---------------------------------------------------------------------------
 * Environment validation
 * ------------------------------------------------------------------------- */

export const ENVIRONMENT_REQUIRED_VARIABLES = Object.freeze({
  production: Object.freeze([
    'VITE_API_BASE_URL',
  ]),

  staging: Object.freeze([
    'VITE_API_BASE_URL',
  ]),

  development: Object.freeze([]),

  test: Object.freeze([]),
});

export const validateEnvironment = () => {
  const errors = [];
  const warnings = [];

  const requiredVariables =
    ENVIRONMENT_REQUIRED_VARIABLES[ENVIRONMENT_NAME] ?? [];

  for (const variable of requiredVariables) {
    if (!readString(RAW_ENV[variable])) {
      errors.push(`Missing required environment variable: ${variable}`);
    }
  }

  if (
    IS_PRODUCTION &&
    ENVIRONMENT_VARIABLES.enableDebug
  ) {
    warnings.push(
      'Debug mode should be disabled in production.'
    );
  }

  if (
    IS_PRODUCTION &&
    ENVIRONMENT_VARIABLES.enableSourceMaps
  ) {
    warnings.push(
      'Source maps should be disabled in production unless explicitly protected.'
    );
  }

  if (
    IS_PRODUCTION &&
    ENVIRONMENT_VARIABLES.apiBaseUrl.startsWith('http://')
  ) {
    errors.push(
      'Production API URL must use HTTPS.'
    );
  }

  if (
    ENVIRONMENT_VARIABLES.apiBaseUrl.startsWith('//')
  ) {
    errors.push(
      'Protocol-relative API URLs are not permitted.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,
    environment: ENVIRONMENT_NAME,
    errors: Object.freeze(errors),
    warnings: Object.freeze(warnings),
  });
};

/* ---------------------------------------------------------------------------
 * Environment helpers
 * ------------------------------------------------------------------------- */

export const getEnvironmentVariable = (
  name,
  fallback = ''
) => {
  if (
    typeof name !== 'string' ||
    !name.startsWith('VITE_')
  ) {
    return fallback;
  }

  return RAW_ENV[name] ?? fallback;
};

export const isEnvironment = (environment) =>
  ENVIRONMENT_NAME === normalizeEnvironment(environment);

export const getEnvironmentProfile = (environment = ENVIRONMENT_NAME) => {
  const normalized = normalizeEnvironment(environment);

  return ENVIRONMENT_PROFILES[normalized];
};

export const getEnvironmentStatus = () => {
  const validation = validateEnvironment();

  return Object.freeze({
    ...ENVIRONMENT_IDENTITY,
    valid: validation.valid,
    errors: validation.errors,
    warnings: validation.warnings,
  });
};

/* ---------------------------------------------------------------------------
 * Central environment configuration
 * ------------------------------------------------------------------------- */

export const ENVIRONMENT_CONFIG = Object.freeze({
  identity: ENVIRONMENT_IDENTITY,
  variables: ENVIRONMENT_VARIABLES,
  profiles: ENVIRONMENT_PROFILES,
  activeProfile: ACTIVE_ENVIRONMENT_PROFILE,
  features: ENVIRONMENT_FEATURES,
  security: ENVIRONMENT_SECURITY,
  requiredVariables: ENVIRONMENT_REQUIRED_VARIABLES,

  validate: validateEnvironment,
  getVariable: getEnvironmentVariable,
  getProfile: getEnvironmentProfile,
  getStatus: getEnvironmentStatus,
  isEnvironment,
});

export default ENVIRONMENT_CONFIG;
