'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File       : environment.config.js
 * Directory  : /openai/config/
 * Version    : 3.2.2
 * Module     : ES Module
 * Runtime    : Node.js 22+
 *
 * PURPOSE
 *
 * Centralized environment configuration for OpenAI integrations.
 *
 * FEATURES
 * - .env file loading.
 * - Production environment protection.
 * - Hosting variable precedence.
 * - Environment value parsing.
 * - Required configuration validation.
 * - OpenAI feature flag validation.
 * - Loader state tracking.
 * - Test isolation support.
 *
 * SECURITY
 * - Never overwrite hosting-provided variables.
 * - Never log environment values.
 * - Never expose API credentials.
 * - Do not automatically load .env in production.
 *
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';

/* ============================================================================
 * 1. CONSTANTS
 * ============================================================================
 */

export const ENVIRONMENT_VERSION = '3.2.2';

export const ENVIRONMENT_DEFAULTS = Object.freeze({
  OPENAI_ENABLED: 'false',
  OPENAI_TIMEOUT_MS: '30000',
  OPENAI_MAX_RETRIES: '2',
  OPENAI_LOG_REQUESTS: 'false',
});

export const ENVIRONMENT_ERRORS = Object.freeze({
  INVALID_OPTIONS: 'INVALID_ENVIRONMENT_OPTIONS',
  INVALID_PATH: 'INVALID_ENVIRONMENT_PATH',
  FILE_NOT_FOUND: 'ENVIRONMENT_FILE_NOT_FOUND',
  INVALID_FILE: 'INVALID_ENVIRONMENT_FILE',
  INVALID_CONFIGURATION: 'INVALID_ENVIRONMENT_CONFIGURATION',
  MISSING_API_KEY: 'MISSING_OPENAI_API_KEY',
  MISSING_MODEL: 'MISSING_OPENAI_MODEL',
  INVALID_BOOLEAN: 'INVALID_ENVIRONMENT_BOOLEAN',
  INVALID_NUMBER: 'INVALID_ENVIRONMENT_NUMBER',
});

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const BOOLEAN_VALUES = Object.freeze([
  'true',
  'false',
]);

const NUMERIC_CONFIG = Object.freeze({
  OPENAI_TIMEOUT_MS: {
    minimum: 1000,
    maximum: 300000,
    defaultValue: 30000,
  },

  OPENAI_MAX_RETRIES: {
    minimum: 0,
    maximum: 10,
    defaultValue: 2,
  },
});

/* ============================================================================
 * 2. LOADER STATE
 * ============================================================================
 */

let loaded = false;
let loadedPath = null;

/* ============================================================================
 * 3. ENVIRONMENT VALUE PARSER
 * ============================================================================
 */

/**
 * Removes surrounding quotes and handles basic escaped characters.
 *
 * @param {string} value
 * @returns {string}
 */
export function parseEnvironmentValue(value) {
  if (typeof value !== 'string') {
    throw new TypeError('Environment value must be a string.');
  }

  const trimmed = value.trim();

  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed.at(-1);

    if (
      (first === '"' && last === '"') ||
      (first === "'" && last === "'")
    ) {
      const unquoted = trimmed.slice(1, -1);

      if (first === '"') {
        return unquoted
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
      }

      return unquoted;
    }
  }

  // Remove unquoted inline comments.
  return trimmed.replace(/\s+#.*$/, '').trim();
}

/* ============================================================================
 * 4. ENVIRONMENT FILE PARSER
 * ============================================================================
 */

/**
 * Parses environment file contents.
 *
 * Existing environment variables are never overwritten.
 *
 * @param {string} content
 * @param {NodeJS.ProcessEnv} target
 * @returns {number} Number of variables loaded.
 */
export function parseEnvironmentFile(content, target = process.env) {
  if (typeof content !== 'string') {
    throw new TypeError('Environment file content must be a string.');
  }

  if (!target || typeof target !== 'object') {
    throw new TypeError('Environment target must be an object.');
  }

  let count = 0;

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const match = trimmed.match(
      /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/
    );

    if (!match) {
      continue;
    }

    const [, key, rawValue] = match;

    if (!ENV_KEY_PATTERN.test(key)) {
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(target, key)) {
      continue;
    }

    target[key] = parseEnvironmentValue(rawValue);
    count += 1;
  }

  return count;
}

/* ============================================================================
 * 5. ENVIRONMENT FILE RESOLUTION
 * ============================================================================
 */

/**
 * Resolves and validates the environment file path.
 *
 * @param {string} filePath
 * @returns {string}
 */
function resolveEnvironmentPath(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    throw new TypeError('Environment file path must be a non-empty string.');
  }

  return path.resolve(filePath);
}

/**
 * Reads and validates an environment file.
 *
 * @param {string} filePath
 * @returns {string|null}
 */
function readEnvironmentFile(filePath) {
  let stats;

  try {
    stats = fs.statSync(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }

    throw error;
  }

  if (!stats.isFile()) {
    const error = new Error(
      `Environment path is not a regular file: ${filePath}`
    );

    error.code = ENVIRONMENT_ERRORS.INVALID_FILE;

    throw error;
  }

  if (stats.size > 1024 * 1024) {
    const error = new Error(
      'Environment file exceeds the maximum allowed size of 1 MB.'
    );

    error.code = ENVIRONMENT_ERRORS.INVALID_FILE;

    throw error;
  }

  return fs.readFileSync(filePath, 'utf8');
}

/* ============================================================================
 * 6. ENVIRONMENT LOADER
 * ============================================================================
 */

/**
 * Loads environment variables from a .env file.
 *
 * Production environments must receive configuration
 * directly from the hosting platform.
 *
 * @param {object} options
 * @param {string} [options.path]
 * @param {boolean} [options.force=false]
 * @returns {boolean}
 */
export function loadEnvironment(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    const error = new TypeError('Environment options must be an object.');
    error.code = ENVIRONMENT_ERRORS.INVALID_OPTIONS;
    throw error;
  }

  if (
    options.force !== undefined &&
    typeof options.force !== 'boolean'
  ) {
    throw new TypeError('force must be a boolean.');
  }

  // Production receives configuration from the host.
  if (process.env.NODE_ENV === 'production') {
    loaded = true;
    loadedPath = null;

    return false;
  }

  const envPath = resolveEnvironmentPath(
    options.path ?? path.resolve(process.cwd(), '.env')
  );

  if (loaded && !options.force) {
    return loadedPath === envPath;
  }

  const content = readEnvironmentFile(envPath);

  if (content === null) {
    loaded = true;
    loadedPath = envPath;

    return false;
  }

  // Parse without overwriting existing host variables.
  parseEnvironmentFile(content, process.env);

  loaded = true;
  loadedPath = envPath;

  return true;
}

/* ============================================================================
 * 7. BOOLEAN VALIDATION
 * ============================================================================
 */

/**
 * Validates a boolean environment variable.
 *
 * @param {string|undefined} value
 * @param {string} name
 * @param {boolean} defaultValue
 * @returns {boolean}
 */
export function parseEnvironmentBoolean(
  value,
  name,
  defaultValue = false
) {
  if (value === undefined || value === '') {
    return defaultValue;
  }

  const normalized = String(value).trim().toLowerCase();

  if (!BOOLEAN_VALUES.includes(normalized)) {
    const error = new Error(
      `${name} must be either true or false.`
    );

    error.code = ENVIRONMENT_ERRORS.INVALID_BOOLEAN;

    throw error;
  }

  return normalized === 'true';
}

/* ============================================================================
 * 8. NUMERIC VALIDATION
 * ============================================================================
 */

/**
 * Validates a numeric environment variable.
 *
 * @param {string|number|undefined} value
 * @param {string} name
 * @param {object} options
 * @returns {number}
 */
export function parseEnvironmentNumber(
  value,
  name,
  options = {}
) {
  const {
    defaultValue,
    minimum = 0,
    maximum = Number.MAX_SAFE_INTEGER,
  } = options;

  if (value === undefined || value === '') {
    return defaultValue;
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < minimum ||
    parsed > maximum
  ) {
    const error = new Error(
      `${name} must be an integer between ${minimum} and ${maximum}.`
    );

    error.code = ENVIRONMENT_ERRORS.INVALID_NUMBER;

    throw error;
  }

  return parsed;
}

/* ============================================================================
 * 9. OPENAI ENVIRONMENT VALIDATION
 * ============================================================================
 */

/**
 * Validates OpenAI-specific environment configuration.
 *
 * @param {NodeJS.ProcessEnv} env
 * @returns {true}
 */
export function validateEnvironment(env = process.env) {
  if (!env || typeof env !== 'object') {
    throw new TypeError('Environment configuration must be an object.');
  }

  const enabled = parseEnvironmentBoolean(
    env.OPENAI_ENABLED,
    'OPENAI_ENABLED',
    false
  );

  const logRequests = parseEnvironmentBoolean(
    env.OPENAI_LOG_REQUESTS,
    'OPENAI_LOG_REQUESTS',
    false
  );

  parseEnvironmentNumber(
    env.OPENAI_TIMEOUT_MS,
    'OPENAI_TIMEOUT_MS',
    NUMERIC_CONFIG.OPENAI_TIMEOUT_MS
  );

  parseEnvironmentNumber(
    env.OPENAI_MAX_RETRIES,
    'OPENAI_MAX_RETRIES',
    NUMERIC_CONFIG.OPENAI_MAX_RETRIES
  );

  if (enabled) {
    if (
      typeof env.OPENAI_API_KEY !== 'string' ||
      !env.OPENAI_API_KEY.trim()
    ) {
      const error = new Error('Missing OPENAI_API_KEY.');
      error.code = ENVIRONMENT_ERRORS.MISSING_API_KEY;
      throw error;
    }

    if (
      typeof env.OPENAI_MODEL !== 'string' ||
      !env.OPENAI_MODEL.trim()
    ) {
      const error = new Error('Missing OPENAI_MODEL.');
      error.code = ENVIRONMENT_ERRORS.MISSING_MODEL;
      throw error;
    }
  }

  // Prevent accidental request logging in production.
  if (
    env.NODE_ENV === 'production' &&
    logRequests
  ) {
    throw new Error(
      'OPENAI_LOG_REQUESTS must be disabled in production.'
    );
  }

  return true;
}

/* ============================================================================
 * 10. CONFIGURATION SNAPSHOT
 * ============================================================================
 */

/**
 * Returns validated, non-secret OpenAI configuration.
 *
 * @param {NodeJS.ProcessEnv} env
 * @returns {Readonly<object>}
 */
export function getOpenAIEnvironmentConfig(env = process.env) {
  validateEnvironment(env);

  return Object.freeze({
    enabled: parseEnvironmentBoolean(
      env.OPENAI_ENABLED,
      'OPENAI_ENABLED',
      false
    ),

    model: env.OPENAI_MODEL?.trim() || null,

    embeddingModel: env.OPENAI_EMBEDDING_MODEL?.trim() || null,

    moderationModel:
      env.OPENAI_MODERATION_MODEL?.trim() ||
      'omni-moderation-latest',

    timeoutMs: parseEnvironmentNumber(
      env.OPENAI_TIMEOUT_MS,
      'OPENAI_TIMEOUT_MS',
      NUMERIC_CONFIG.OPENAI_TIMEOUT_MS
    ),

    maxRetries: parseEnvironmentNumber(
      env.OPENAI_MAX_RETRIES,
      'OPENAI_MAX_RETRIES',
      NUMERIC_CONFIG.OPENAI_MAX_RETRIES
    ),

    logRequests: parseEnvironmentBoolean(
      env.OPENAI_LOG_REQUESTS,
      'OPENAI_LOG_REQUESTS',
      false
    ),

    environment: env.NODE_ENV || 'development',
  });
}

/* ============================================================================
 * 11. LOADER STATE
 * ============================================================================
 */

/**
 * Returns environment loader state.
 *
 * @returns {Readonly<object>}
 */
export function getEnvironmentLoadState() {
  return Object.freeze({
    loaded,
    path: loadedPath,
  });
}

/* ============================================================================
 * 12. TEST UTILITIES
 * ============================================================================
 */

/**
 * Resets loader state for isolated tests.
 *
 * Does not clear process.env.
 */
export function resetEnvironmentLoaderForTests() {
  loaded = false;
  loadedPath = null;
}

/* ============================================================================
 * 13. DEFAULT EXPORT
 * ============================================================================
 */

const environmentConfig = Object.freeze({
  ENVIRONMENT_VERSION,
  ENVIRONMENT_DEFAULTS,
  ENVIRONMENT_ERRORS,

  parseEnvironmentValue,
  parseEnvironmentFile,
  parseEnvironmentBoolean,
  parseEnvironmentNumber,

  loadEnvironment,
  validateEnvironment,
  getOpenAIEnvironmentConfig,
  getEnvironmentLoadState,
  resetEnvironmentLoaderForTests,
});

export default environmentConfig;
