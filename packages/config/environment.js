'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /packages/config/environment.js
 * Version: 1.0.0
 * Runtime: Node.js >= 20
 *
 * PURPOSE
 *   - Detect the active application environment.
 *   - Expose environment-specific runtime flags.
 *   - Normalize environment names and aliases.
 *   - Validate environment configuration.
 *   - Provide safe environment-specific defaults.
 *
 * SUPPORTED ENVIRONMENTS
 *   - development
 *   - production
 *   - test
 * =============================================================================
 */

import {
  ENVIRONMENTS,
  ENVIRONMENT_ALIASES,
  SUPPORTED_ENVIRONMENTS
} from './constants.js';

import {
  validateEnvironment
} from './env.schema.js';

// =============================================================================
// CONSTANTS
// =============================================================================

const DEFAULT_ENVIRONMENT = ENVIRONMENTS.DEVELOPMENT;

const ENVIRONMENT_SET = new Set(
  SUPPORTED_ENVIRONMENTS || [
    'development',
    'production',
    'test'
  ]
);

// =============================================================================
// ENVIRONMENT NORMALIZATION
// =============================================================================

/**
 * Normalize an environment name.
 *
 * @param {string} value
 * @returns {string}
 */
export function normalizeEnvironment(value) {
  const raw = String(
    value || DEFAULT_ENVIRONMENT
  ).trim().toLowerCase();

  const aliases = ENVIRONMENT_ALIASES || {};

  const normalized = aliases[raw] || raw;

  if (!ENVIRONMENT_SET.has(normalized)) {
    throw new Error(
      `Unsupported environment: ${raw}. ` +
      `Supported environments: ${[...ENVIRONMENT_SET].join(', ')}`
    );
  }

  return normalized;
}

// =============================================================================
// ENVIRONMENT DETECTION
// =============================================================================

/**
 * Get the active environment.
 *
 * Priority:
 *   1. Explicit options.environment
 *   2. NODE_ENV
 *   3. Development default
 *
 * @param {object} options
 * @returns {string}
 */
export function getEnvironment(options = {}) {
  return normalizeEnvironment(
    options.environment ||
    options.env?.NODE_ENV ||
    process.env.NODE_ENV ||
    DEFAULT_ENVIRONMENT
  );
}

// =============================================================================
// ENVIRONMENT FLAGS
// =============================================================================

export function isDevelopment(options = {}) {
  return getEnvironment(options) === ENVIRONMENTS.DEVELOPMENT;
}

export function isProduction(options = {}) {
  return getEnvironment(options) === ENVIRONMENTS.PRODUCTION;
}

export function isTest(options = {}) {
  return getEnvironment(options) === ENVIRONMENTS.TEST;
}

export function isNonProduction(options = {}) {
  return !isProduction(options);
}

// =============================================================================
// ENVIRONMENT CONFIGURATION
// =============================================================================

const ENVIRONMENT_DEFAULTS = Object.freeze({
  development: Object.freeze({
    debug: true,
    logging: 'debug',
    secureCookies: false,
    httpsRequired: false,
    rateLimiting: false,
    exposeErrors: true,
    databaseSsl: false,
    paymentMode: 'test',
    mockExternalServices: false
  }),

  production: Object.freeze({
    debug: false,
    logging: 'info',
    secureCookies: true,
    httpsRequired: true,
    rateLimiting: true,
    exposeErrors: false,
    databaseSsl: true,
    paymentMode: 'live',
    mockExternalServices: false
  }),

  test: Object.freeze({
    debug: false,
    logging: 'error',
    secureCookies: false,
    httpsRequired: false,
    rateLimiting: false,
    exposeErrors: true,
    databaseSsl: false,
    paymentMode: 'test',
    mockExternalServices: true
  })
});

/**
 * Get immutable environment defaults.
 *
 * @param {object} options
 * @returns {object}
 */
export function getEnvironmentDefaults(options = {}) {
  const environment = getEnvironment(options);

  return ENVIRONMENT_DEFAULTS[environment];
}

// =============================================================================
// ENVIRONMENT VALIDATION
// =============================================================================

/**
 * Validate environment variables.
 *
 * @param {object} options
 * @returns {object}
 */
export function validateCurrentEnvironment(options = {}) {
  const source = options.env || process.env;

  const validated = validateEnvironment(source);

  const environment = normalizeEnvironment(
    options.environment ||
    validated.NODE_ENV
  );

  if (validated.NODE_ENV !== environment) {
    throw new Error(
      'Environment mismatch between requested environment and NODE_ENV.'
    );
  }

  return Object.freeze({
    environment,
    variables: validated,
    defaults: getEnvironmentDefaults({ environment })
  });
}

// =============================================================================
// ENVIRONMENT SUMMARY
// =============================================================================

/**
 * Return safe runtime environment information.
 *
 * Never include passwords, tokens, secrets or database URLs.
 *
 * @param {object} options
 * @returns {object}
 */
export function getEnvironmentSummary(options = {}) {
  const environment = getEnvironment(options);
  const defaults = getEnvironmentDefaults({ environment });

  return Object.freeze({
    environment,
    isDevelopment: environment === ENVIRONMENTS.DEVELOPMENT,
    isProduction: environment === ENVIRONMENTS.PRODUCTION,
    isTest: environment === ENVIRONMENTS.TEST,
    nodeVersion: process.version,
    platform: process.platform,
    architecture: process.arch,
    defaults
  });
}

// =============================================================================
// ENVIRONMENT ASSERTIONS
// =============================================================================

/**
 * Prevent operations that must not run in production.
 *
 * @param {string} operation
 * @param {object} options
 */
export function assertNonProduction(
  operation = 'This operation',
  options = {}
) {
  if (isProduction(options)) {
    throw new Error(
      `${operation} is not permitted in production.`
    );
  }
}

/**
 * Require production environment.
 *
 * @param {string} operation
 * @param {object} options
 */
export function assertProduction(
  operation = 'This operation',
  options = {}
) {
  if (!isProduction(options)) {
    throw new Error(
      `${operation} requires the production environment.`
    );
  }
}

/**
 * Require test environment.
 *
 * @param {string} operation
 * @param {object} options
 */
export function assertTest(
  operation = 'This operation',
  options = {}
) {
  if (!isTest(options)) {
    throw new Error(
      `${operation} requires the test environment.`
    );
  }
}

// =============================================================================
// EXPORTS
// =============================================================================

export {
  DEFAULT_ENVIRONMENT,
  ENVIRONMENT_DEFAULTS
};

export default Object.freeze({
  normalizeEnvironment,
  getEnvironment,
  isDevelopment,
  isProduction,
  isTest,
  isNonProduction,
  getEnvironmentDefaults,
  validateCurrentEnvironment,
  getEnvironmentSummary,
  assertNonProduction,
  assertProduction,
  assertTest
});
