'use strict';

/**
 * MEDORBITS GLOBAL -- APPLICATION CONFIGURATION
 *
 * File: /mobile/src/config.js
 * Version: 3.2.2
 *
 * Responsibilities:
 * - Centralized application configuration.
 * - Environment detection.
 * - API configuration.
 * - Feature flags.
 * - Runtime validation.
 * - Safe defaults.
 *
 * Security:
 * - Never store private credentials here.
 * - Client-side environment variables are public.
 * - Backend authorization remains authoritative.
 */

const APP_NAME = 'MedOrbits Global';
const APP_VERSION = '3.2.2';
const APP_ID = 'com.medorbits.global';

const ENVIRONMENTS = Object.freeze({
  DEVELOPMENT: 'development',
  STAGING: 'staging',
  PRODUCTION: 'production',
  TEST: 'test',
});

const DEFAULT_API_URL = 'https://medorbits.in/api';

const DEFAULT_TIMEOUT_MS = 15000;

const DEFAULT_CONFIG = Object.freeze({
  appName: APP_NAME,
  appVersion: APP_VERSION,
  appId: APP_ID,

  environment: ENVIRONMENTS.PRODUCTION,

  apiBaseUrl: DEFAULT_API_URL,
  requestTimeout: DEFAULT_TIMEOUT_MS,

  enableLogging: false,
  enableNotifications: true,
  enableAnalytics: false,
  enableOfflineMode: true,

  enableDebugTools: false,
  enableCrashReporting: false,

  platform: 'web',

  websiteUrl: 'https://medorbits.in',
  privacyPolicyUrl: 'https://medorbits.in/privacy-policy',
  termsUrl: 'https://medorbits.in/terms',
  supportEmail: 'support@medorbits.in',

  pagination: Object.freeze({
    defaultLimit: 20,
    maximumLimit: 100,
  }),

  network: Object.freeze({
    timeoutMs: DEFAULT_TIMEOUT_MS,
    retryAttempts: 0,
  }),

  security: Object.freeze({
    requireHttps: true,
    allowInsecureRequests: false,
    exposeDebugInformation: false,
  }),
});

/**
 * Read environment variables safely.
 *
 * Supports:
 * - Vite: import.meta.env
 * - Node.js: process.env
 * - Browser global configuration
 *
 * @returns {object}
 */
function getEnvironmentVariables() {
  let viteEnvironment = {};

  try {
    viteEnvironment = import.meta.env ?? {};
  } catch {
    // import.meta.env may not be available in every runtime.
  }

  const nodeEnvironment =
    typeof process !== 'undefined' &&
    process.env &&
    typeof process.env === 'object'
      ? process.env
      : {};

  const browserEnvironment =
    typeof globalThis !== 'undefined' &&
    globalThis.MEDORBITS_CONFIG &&
    typeof globalThis.MEDORBITS_CONFIG === 'object'
      ? globalThis.MEDORBITS_CONFIG
      : {};

  return {
    ...nodeEnvironment,
    ...browserEnvironment,
    ...viteEnvironment,
  };
}

/**
 * Read a boolean environment value.
 *
 * @param {unknown} value
 * @param {boolean} fallback
 * @returns {boolean}
 */
function parseBoolean(value, fallback) {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value !== 'string') {
    return fallback;
  }

  switch (value.trim().toLowerCase()) {
    case 'true':
    case '1':
    case 'yes':
    case 'on':
      return true;

    case 'false':
    case '0':
    case 'no':
    case 'off':
      return false;

    default:
      return fallback;
  }
}

/**
 * Normalize environment name.
 *
 * @param {unknown} value
 * @returns {string}
 */
function normalizeEnvironment(value) {
  if (typeof value !== 'string') {
    return DEFAULT_CONFIG.environment;
  }

  const environment = value.trim().toLowerCase();

  return Object.values(ENVIRONMENTS).includes(environment)
    ? environment
    : DEFAULT_CONFIG.environment;
}

/**
 * Normalize API base URL.
 *
 * @param {unknown} value
 * @returns {string}
 */
function normalizeApiUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return DEFAULT_API_URL;
  }

  const normalized = value.trim();

  let parsed;

  try {
    parsed = new URL(normalized);
  } catch {
    throw new TypeError('API_BASE_URL must be a valid absolute URL.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new TypeError('API_BASE_URL must use HTTP or HTTPS.');
  }

  if (parsed.username || parsed.password) {
    throw new TypeError('API_BASE_URL must not contain credentials.');
  }

  return normalized.replace(/\/+$/, '');
}

/**
 * Normalize a positive integer.
 *
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
function normalizePositiveInteger(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const number = Number(value);

  if (!Number.isSafeInteger(number) || number <= 0) {
    return fallback;
  }

  return number;
}

/**
 * Detect application platform.
 *
 * @returns {string}
 */
function detectPlatform() {
  try {
    const capacitor = globalThis.Capacitor;

    const platform = capacitor?.getPlatform?.();

    if (typeof platform === 'string' && platform.trim()) {
      return platform.toLowerCase();
    }
  } catch {
    // Use web fallback.
  }

  return 'web';
}

/**
 * Build runtime configuration.
 *
 * @param {object} [overrides]
 * @returns {Readonly<object>}
 */
export function getConfig(overrides = {}) {
  if (
    overrides === null ||
    typeof overrides !== 'object' ||
    Array.isArray(overrides)
  ) {
    throw new TypeError('Configuration overrides must be an object.');
  }

  const environmentVariables = getEnvironmentVariables();

  const environment = normalizeEnvironment(
    overrides.environment ??
    environmentVariables.APP_ENV ??
    environmentVariables.NODE_ENV,
  );

  const apiBaseUrl = normalizeApiUrl(
    overrides.apiBaseUrl ??
    environmentVariables.API_BASE_URL ??
    environmentVariables.VITE_API_BASE_URL ??
    DEFAULT_API_URL,
  );

  const requestTimeout = normalizePositiveInteger(
    overrides.requestTimeout ??
    environmentVariables.API_TIMEOUT_MS,
    DEFAULT_TIMEOUT_MS,
  );

  const enableLogging = parseBoolean(
    overrides.enableLogging ??
    environmentVariables.ENABLE_LOGGING,
    environment === ENVIRONMENTS.DEVELOPMENT,
  );

  const enableNotifications = parseBoolean(
    overrides.enableNotifications ??
    environmentVariables.ENABLE_NOTIFICATIONS,
    DEFAULT_CONFIG.enableNotifications,
  );

  const enableAnalytics = parseBoolean(
    overrides.enableAnalytics ??
    environmentVariables.ENABLE_ANALYTICS,
    DEFAULT_CONFIG.enableAnalytics,
  );

  const enableOfflineMode = parseBoolean(
    overrides.enableOfflineMode ??
    environmentVariables.ENABLE_OFFLINE_MODE,
    DEFAULT_CONFIG.enableOfflineMode,
  );

  const enableDebugTools = parseBoolean(
    overrides.enableDebugTools ??
    environmentVariables.ENABLE_DEBUG_TOOLS,
    environment === ENVIRONMENTS.DEVELOPMENT,
  );

  const enableCrashReporting = parseBoolean(
    overrides.enableCrashReporting ??
    environmentVariables.ENABLE_CRASH_REPORTING,
    DEFAULT_CONFIG.enableCrashReporting,
  );

  const config = {
    ...DEFAULT_CONFIG,
    ...overrides,

    appName: APP_NAME,
    appVersion: APP_VERSION,
    appId: APP_ID,

    environment,
    apiBaseUrl,
    requestTimeout,

    enableLogging,
    enableNotifications,
    enableAnalytics,
    enableOfflineMode,
    enableDebugTools,
    enableCrashReporting,

    platform: overrides.platform ?? detectPlatform(),

    websiteUrl: DEFAULT_CONFIG.websiteUrl,
    privacyPolicyUrl: DEFAULT_CONFIG.privacyPolicyUrl,
    termsUrl: DEFAULT_CONFIG.termsUrl,
    supportEmail: DEFAULT_CONFIG.supportEmail,

    pagination: {
      ...DEFAULT_CONFIG.pagination,
      ...(overrides.pagination ?? {}),
    },

    network: {
      ...DEFAULT_CONFIG.network,
      ...(overrides.network ?? {}),
      timeoutMs: requestTimeout,
    },

    security: {
      ...DEFAULT_CONFIG.security,
      ...(overrides.security ?? {}),
    },
  };

  if (
    config.environment === ENVIRONMENTS.PRODUCTION &&
    config.security.allowInsecureRequests
  ) {
    throw new Error(
      'Insecure requests cannot be enabled in production.',
    );
  }

  if (
    config.environment === ENVIRONMENTS.PRODUCTION &&
    config.security.requireHttps &&
    new URL(config.apiBaseUrl).protocol !== 'https:'
  ) {
    throw new Error(
      'Production API configuration requires HTTPS.',
    );
  }

  return deepFreeze(config);
}

/**
 * Validate a configuration object.
 *
 * @param {object} config
 * @returns {{valid: boolean, errors: string[]}}
 */
export function validateConfig(config) {
  const errors = [];

  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return {
      valid: false,
      errors: ['Configuration must be an object.'],
    };
  }

  if (
    typeof config.appName !== 'string' ||
    !config.appName.trim()
  ) {
    errors.push('appName must be a non-empty string.');
  }

  if (
    typeof config.appVersion !== 'string' ||
    !/^\d+\.\d+\.\d+$/.test(config.appVersion)
  ) {
    errors.push('appVersion must follow semantic versioning.');
  }

  if (
    !Object.values(ENVIRONMENTS).includes(config.environment)
  ) {
    errors.push('Invalid application environment.');
  }

  if (
    typeof config.apiBaseUrl !== 'string' ||
    !config.apiBaseUrl.trim()
  ) {
    errors.push('apiBaseUrl must be a non-empty string.');
  } else {
    try {
      const apiUrl = new URL(config.apiBaseUrl);

      if (!['http:', 'https:'].includes(apiUrl.protocol)) {
        errors.push('apiBaseUrl must use HTTP or HTTPS.');
      }

      if (apiUrl.username || apiUrl.password) {
        errors.push('apiBaseUrl must not contain credentials.');
      }

      if (
        config.environment === ENVIRONMENTS.PRODUCTION &&
        config.security?.requireHttps !== false &&
        apiUrl.protocol !== 'https:'
      ) {
        errors.push('Production API URL must use HTTPS.');
      }
    } catch {
      errors.push('apiBaseUrl must be a valid absolute URL.');
    }
  }

  if (
    !Number.isFinite(config.requestTimeout) ||
    config.requestTimeout <= 0
  ) {
    errors.push('requestTimeout must be a positive number.');
  }

  for (const key of [
    'enableLogging',
    'enableNotifications',
    'enableAnalytics',
    'enableOfflineMode',
    'enableDebugTools',
    'enableCrashReporting',
  ]) {
    if (typeof config[key] !== 'boolean') {
      errors.push(`${key} must be a boolean.`);
    }
  }

  if (
    config.environment === ENVIRONMENTS.PRODUCTION &&
    config.security?.allowInsecureRequests === true
  ) {
    errors.push(
      'Insecure requests cannot be enabled in production.',
    );
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Deep-freeze configuration objects.
 *
 * @param {object} value
 * @returns {object}
 */
function deepFreeze(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  Object.freeze(value);

  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }

  return value;
}

/**
 * Get environment constants.
 *
 * @returns {Readonly<object>}
 */
export function getEnvironments() {
  return ENVIRONMENTS;
}

/**
 * Get a safe configuration snapshot.
 *
 * @returns {Readonly<object>}
 */
export function getPublicConfig() {
  const config = getConfig();

  return Object.freeze({
    appName: config.appName,
    appVersion: config.appVersion,
    appId: config.appId,
    environment: config.environment,
    apiBaseUrl: config.apiBaseUrl,
    platform: config.platform,
    enableNotifications: config.enableNotifications,
    enableOfflineMode: config.enableOfflineMode,
  });
}

/**
 * Default configuration.
 *
 * This is a frozen template, not a live runtime configuration.
 */
export { DEFAULT_CONFIG };

export { ENVIRONMENTS };

const config = Object.freeze({
  getConfig,
  validateConfig,
  getEnvironments,
  getPublicConfig,
  DEFAULT_CONFIG,
  ENVIRONMENTS,
});

export default config;
