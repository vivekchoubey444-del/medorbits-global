
'use strict';

/**
 * MedOrbits Local Agent -- Environment Configuration
 * --------------------------------------------------
 * Centralized environment parsing, validation, safe defaults,
 * secret redaction, and configuration inspection.
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-ins only.
 *
 * Security:
 * - Never prints secret values.
 * - Does not automatically load or overwrite .env files.
 * - Resolves repository roots to canonical filesystem paths.
 * - Restricts insecure HTTP to loopback hosts.
 * - Uses strict boolean, integer, string, and URL parsing.
 * - Rejects invalid configuration instead of silently coercing it.
 */

const fs = require('node:fs');
const path = require('node:path');

const ENV_CONFIG_VERSION = '1.1.0';

const DEFAULTS = Object.freeze({
  NODE_ENV: 'development',

  MEDORBITS_AGENT_ENABLED: true,
  MEDORBITS_AGENT_READ_ONLY: true,
  MEDORBITS_AGENT_ALLOW_EXTERNAL_PATHS: false,

  MEDORBITS_AGENT_MAX_FILE_BYTES: 2 * 1024 * 1024,
  MEDORBITS_AGENT_MAX_TOTAL_READ_BYTES: 10 * 1024 * 1024,
  MEDORBITS_AGENT_MAX_FILES: 500,

  MEDORBITS_AGENT_TASK_TIMEOUT_MS: 60_000,
  MEDORBITS_AGENT_MAX_CONCURRENT_TASKS: 2,

  MEDORBITS_AGENT_LOG_LEVEL: 'info',
  MEDORBITS_AGENT_LOG_FORMAT: 'json',
  MEDORBITS_AGENT_LOG_TO_FILE: false,

  MEDORBITS_AGENT_BACKUP_RETENTION: 10,

  OLLAMA_HOST: 'http://127.0.0.1:11434',
  OLLAMA_MODEL: 'llama3.2',
  OLLAMA_TIMEOUT_MS: 60_000
});

const SECRET_KEY_NAMES = Object.freeze([
  'AI_API_KEY',
  'API_KEY',
  'AUTH_TOKEN',
  'API_TOKEN',
  'ACCESS_TOKEN',
  'REFRESH_TOKEN',
  'SESSION_SECRET',
  'DATABASE_URL',
  'DB_PASSWORD',
  'PASSWORD',
  'OLLAMA_API_KEY',
  'PRIVATE_KEY',
  'CLIENT_SECRET',
  'CLIENT_KEY',
  'JWT_SECRET',
  'BEARER_TOKEN'
]);

const SECRET_KEYS = new Set(
  SECRET_KEY_NAMES.map((key) => key.toUpperCase())
);

const ALLOWED_NODE_ENVIRONMENTS = new Set([
  'development',
  'test',
  'production'
]);

const ALLOWED_LOG_LEVELS = new Set([
  'trace',
  'debug',
  'info',
  'warn',
  'error',
  'fatal',
  'silent'
]);

const ALLOWED_LOG_FORMATS = new Set([
  'json',
  'text'
]);

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

class EnvironmentConfigError extends Error {
  constructor(message, options = {}) {
    super(
      message,
      options.cause
        ? { cause: options.cause }
        : undefined
    );

    this.name = 'EnvironmentConfigError';
    this.code = options.code || 'INVALID_ENV_CONFIG';
    this.key = options.key || null;

    Error.captureStackTrace?.(this, EnvironmentConfigError);
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function assertEnvironmentObject(source) {
  if (!isPlainObject(source)) {
    throw new EnvironmentConfigError(
      'Environment source must be a plain object.',
      {
        code: 'INVALID_ENVIRONMENT'
      }
    );
  }
}

function parseBoolean(value, fallback, key) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  if (
    typeof value !== 'string' &&
    typeof value !== 'number'
  ) {
    throw new EnvironmentConfigError(
      `${key} must be a valid boolean.`,
      { key }
    );
  }

  const normalized = String(value).trim().toLowerCase();

  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }

  throw new EnvironmentConfigError(
    `${key} must be a valid boolean.`,
    { key }
  );
}

function parseInteger(value, fallback, key, options = {}) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  if (
    typeof value !== 'string' &&
    typeof value !== 'number'
  ) {
    throw new EnvironmentConfigError(
      `${key} must be an integer.`,
      { key }
    );
  }

  const normalized = String(value).trim();

  if (!/^-?\d+$/.test(normalized)) {
    throw new EnvironmentConfigError(
      `${key} must be an integer.`,
      { key }
    );
  }

  const parsed = Number(normalized);

  if (!Number.isSafeInteger(parsed)) {
    throw new EnvironmentConfigError(
      `${key} is outside the safe integer range.`,
      { key }
    );
  }

  const minimum = options.min ?? 1;
  const maximum = options.max ?? Number.MAX_SAFE_INTEGER;

  if (
    !Number.isSafeInteger(minimum) ||
    !Number.isSafeInteger(maximum) ||
    minimum > maximum
  ) {
    throw new EnvironmentConfigError(
      `Invalid validation bounds for ${key}.`,
      {
        key,
        code: 'INVALID_VALIDATION_BOUNDS'
      }
    );
  }

  if (parsed < minimum || parsed > maximum) {
    throw new EnvironmentConfigError(
      `${key} must be between ${minimum} and ${maximum}.`,
      { key }
    );
  }

  return parsed;
}

function parseEnum(value, fallback, allowed, key) {
  if (!(allowed instanceof Set)) {
    throw new TypeError('Allowed enum values must be a Set.');
  }

  if (
    value !== undefined &&
    value !== null &&
    typeof value !== 'string'
  ) {
    throw new EnvironmentConfigError(
      `${key} must be a string.`,
      { key }
    );
  }

  const result = String(value ?? fallback)
    .trim()
    .toLowerCase();

  if (!allowed.has(result)) {
    throw new EnvironmentConfigError(
      `${key} has an unsupported value.`,
      { key }
    );
  }

  return result;
}

function parseString(value, fallback, key, options = {}) {
  if (
    value !== undefined &&
    value !== null &&
    typeof value !== 'string'
  ) {
    throw new EnvironmentConfigError(
      `${key} must be a string.`,
      { key }
    );
  }

  const result = String(value ?? fallback).trim();

  if (!result && options.allowEmpty !== true) {
    throw new EnvironmentConfigError(
      `${key} must not be empty.`,
      { key }
    );
  }

  const maxLength = options.maxLength ?? 4096;

  if (
    !Number.isSafeInteger(maxLength) ||
    maxLength < 1
  ) {
    throw new EnvironmentConfigError(
      `Invalid maximum length for ${key}.`,
      {
        key,
        code: 'INVALID_VALIDATION_BOUNDS'
      }
    );
  }

  if (result.length > maxLength) {
    throw new EnvironmentConfigError(
      `${key} exceeds its maximum length.`,
      { key }
    );
  }

  if (CONTROL_CHARACTERS.test(result)) {
    throw new EnvironmentConfigError(
      `${key} contains control characters.`,
      { key }
    );
  }

  return result;
}

function isLoopbackHostname(hostname) {
  const normalized = hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '');

  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1'
  );
}

function parseHttpUrl(value, fallback, key, options = {}) {
  const raw = parseString(
    value,
    fallback,
    key,
    { maxLength: 2048 }
  );

  let parsed;

  try {
    parsed = new URL(raw);
  } catch (error) {
    throw new EnvironmentConfigError(
      `${key} must be a valid URL.`,
      {
        key,
        cause: error
      }
    );
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new EnvironmentConfigError(
      `${key} must use HTTP or HTTPS.`,
      { key }
    );
  }

  if (parsed.username || parsed.password) {
    throw new EnvironmentConfigError(
      `${key} must not contain embedded credentials.`,
      { key }
    );
  }

  if (parsed.search || parsed.hash) {
    throw new EnvironmentConfigError(
      `${key} must not contain a query string or fragment.`,
      { key }
    );
  }

  if (
    parsed.pathname !== '/' &&
    options.allowPath !== true
  ) {
    throw new EnvironmentConfigError(
      `${key} must not contain a URL path.`,
      { key }
    );
  }

  const loopback = isLoopbackHostname(parsed.hostname);

  if (
    parsed.protocol === 'http:' &&
    !loopback &&
    options.allowInsecureHttp !== true
  ) {
    throw new EnvironmentConfigError(
      `${key} must use HTTPS for non-loopback hosts.`,
      { key }
    );
  }

  return parsed.origin;
}

function resolveRepositoryRoot(value, cwd = process.cwd()) {
  if (
    typeof cwd !== 'string' ||
    cwd.trim().length === 0
  ) {
    throw new EnvironmentConfigError(
      'Working directory must be a non-empty string.',
      {
        key: 'cwd',
        code: 'INVALID_WORKING_DIRECTORY'
      }
    );
  }

  const input = parseString(
    value,
    cwd,
    'MEDORBITS_REPO_ROOT',
    { maxLength: 4096 }
  );

  let absolute;

  try {
    absolute = path.resolve(cwd, input);
  } catch (error) {
    throw new EnvironmentConfigError(
      'Unable to resolve MEDORBITS_REPO_ROOT.',
      {
        key: 'MEDORBITS_REPO_ROOT',
        code: 'INVALID_REPOSITORY_ROOT',
        cause: error
      }
    );
  }

  let real;

  try {
    real = fs.realpathSync.native(absolute);
  } catch (error) {
    throw new EnvironmentConfigError(
      'MEDORBITS_REPO_ROOT must point to an existing directory.',
      {
        key: 'MEDORBITS_REPO_ROOT',
        code: 'INVALID_REPOSITORY_ROOT',
        cause: error
      }
    );
  }

  let stat;

  try {
    stat = fs.statSync(real);
  } catch (error) {
    throw new EnvironmentConfigError(
      'Unable to inspect MEDORBITS_REPO_ROOT.',
      {
        key: 'MEDORBITS_REPO_ROOT',
        cause: error
      }
    );
  }

  if (!stat.isDirectory()) {
    throw new EnvironmentConfigError(
      'MEDORBITS_REPO_ROOT must be a directory.',
      {
        key: 'MEDORBITS_REPO_ROOT',
        code: 'INVALID_REPOSITORY_ROOT'
      }
    );
  }

  return real;
}

function deepFreeze(value, seen = new WeakSet()) {
  if (
    value === null ||
    typeof value !== 'object' ||
    seen.has(value)
  ) {
    return value;
  }

  seen.add(value);

  if (Array.isArray(value) || isPlainObject(value)) {
    for (const key of Reflect.ownKeys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(
        value,
        key
      );

      if (
        descriptor &&
        Object.hasOwn(descriptor, 'value')
      ) {
        deepFreeze(descriptor.value, seen);
      }
    }
  }

  return Object.freeze(value);
}

function parseConfiguration(source = process.env, options = {}) {
  assertEnvironmentObject(source);

  if (!isPlainObject(options)) {
    throw new EnvironmentConfigError(
      'Configuration options must be a plain object.',
      {
        code: 'INVALID_OPTIONS'
      }
    );
  }

  const cwd = Object.hasOwn(options, 'cwd')
    ? options.cwd
    : process.cwd();

  if (
    typeof cwd !== 'string' ||
    cwd.trim().length === 0
  ) {
    throw new EnvironmentConfigError(
      'Working directory must be a non-empty string.',
      {
        key: 'cwd',
        code: 'INVALID_WORKING_DIRECTORY'
      }
    );
  }

  const nodeEnv = parseEnum(
    source.NODE_ENV,
    DEFAULTS.NODE_ENV,
    ALLOWED_NODE_ENVIRONMENTS,
    'NODE_ENV'
  );

  const root = resolveRepositoryRoot(
    source.MEDORBITS_REPO_ROOT,
    cwd
  );

  const config = {
    version: ENV_CONFIG_VERSION,

    nodeEnv,

    root,

    agent: {
      enabled: parseBoolean(
        source.MEDORBITS_AGENT_ENABLED,
        DEFAULTS.MEDORBITS_AGENT_ENABLED,
        'MEDORBITS_AGENT_ENABLED'
      ),

      readOnly: parseBoolean(
        source.MEDORBITS_AGENT_READ_ONLY,
        DEFAULTS.MEDORBITS_AGENT_READ_ONLY,
        'MEDORBITS_AGENT_READ_ONLY'
      ),

      allowExternalPaths: parseBoolean(
        source.MEDORBITS_AGENT_ALLOW_EXTERNAL_PATHS,
        DEFAULTS.MEDORBITS_AGENT_ALLOW_EXTERNAL_PATHS,
        'MEDORBITS_AGENT_ALLOW_EXTERNAL_PATHS'
      ),

      maxFileBytes: parseInteger(
        source.MEDORBITS_AGENT_MAX_FILE_BYTES,
        DEFAULTS.MEDORBITS_AGENT_MAX_FILE_BYTES,
        'MEDORBITS_AGENT_MAX_FILE_BYTES',
        {
          min: 1024,
          max: 100 * 1024 * 1024
        }
      ),

      maxTotalReadBytes: parseInteger(
        source.MEDORBITS_AGENT_MAX_TOTAL_READ_BYTES,
        DEFAULTS.MEDORBITS_AGENT_MAX_TOTAL_READ_BYTES,
        'MEDORBITS_AGENT_MAX_TOTAL_READ_BYTES',
        {
          min: 1024,
          max: 1024 * 1024 * 1024
        }
      ),

      maxFiles: parseInteger(
        source.MEDORBITS_AGENT_MAX_FILES,
        DEFAULTS.MEDORBITS_AGENT_MAX_FILES,
        'MEDORBITS_AGENT_MAX_FILES',
        {
          min: 1,
          max: 100_000
        }
      ),

      taskTimeoutMs: parseInteger(
        source.MEDORBITS_AGENT_TASK_TIMEOUT_MS,
        DEFAULTS.MEDORBITS_AGENT_TASK_TIMEOUT_MS,
        'MEDORBITS_AGENT_TASK_TIMEOUT_MS',
        {
          min: 100,
          max: 30 * 60 * 1000
        }
      ),

      maxConcurrentTasks: parseInteger(
        source.MEDORBITS_AGENT_MAX_CONCURRENT_TASKS,
        DEFAULTS.MEDORBITS_AGENT_MAX_CONCURRENT_TASKS,
        'MEDORBITS_AGENT_MAX_CONCURRENT_TASKS',
        {
          min: 1,
          max: 64
        }
      ),

      backupRetention: parseInteger(
        source.MEDORBITS_AGENT_BACKUP_RETENTION,
        DEFAULTS.MEDORBITS_AGENT_BACKUP_RETENTION,
        'MEDORBITS_AGENT_BACKUP_RETENTION',
        {
          min: 1,
          max: 1000
        }
      )
    },

    logging: {
      level: parseEnum(
        source.MEDORBITS_AGENT_LOG_LEVEL,
        DEFAULTS.MEDORBITS_AGENT_LOG_LEVEL,
        ALLOWED_LOG_LEVELS,
        'MEDORBITS_AGENT_LOG_LEVEL'
      ),

      format: parseEnum(
        source.MEDORBITS_AGENT_LOG_FORMAT,
        DEFAULTS.MEDORBITS_AGENT_LOG_FORMAT,
        ALLOWED_LOG_FORMATS,
        'MEDORBITS_AGENT_LOG_FORMAT'
      ),

      toFile: parseBoolean(
        source.MEDORBITS_AGENT_LOG_TO_FILE,
        DEFAULTS.MEDORBITS_AGENT_LOG_TO_FILE,
        'MEDORBITS_AGENT_LOG_TO_FILE'
      )
    },

    ollama: {
      host: parseHttpUrl(
        source.OLLAMA_HOST,
        DEFAULTS.OLLAMA_HOST,
        'OLLAMA_HOST'
      ),

      model: parseString(
        source.OLLAMA_MODEL,
        DEFAULTS.OLLAMA_MODEL,
        'OLLAMA_MODEL',
        { maxLength: 200 }
      ),

      timeoutMs: parseInteger(
        source.OLLAMA_TIMEOUT_MS,
        DEFAULTS.OLLAMA_TIMEOUT_MS,
        'OLLAMA_TIMEOUT_MS',
        {
          min: 100,
          max: 30 * 60 * 1000
        }
      )
    }
  };

  if (
    nodeEnv === 'production' &&
    config.agent.allowExternalPaths
  ) {
    throw new EnvironmentConfigError(
      'External filesystem paths cannot be enabled in production.',
      {
        key: 'MEDORBITS_AGENT_ALLOW_EXTERNAL_PATHS',
        code: 'UNSAFE_PRODUCTION_SETTING'
      }
    );
  }

  if (
    config.agent.maxFileBytes >
    config.agent.maxTotalReadBytes
  ) {
    throw new EnvironmentConfigError(
      'Maximum file size cannot exceed the total read budget.',
      {
        key: 'MEDORBITS_AGENT_MAX_FILE_BYTES',
        code: 'INCONSISTENT_LIMITS'
      }
    );
  }

  return deepFreeze(config);
}

/**
 * Redact environment variables before diagnostics or reporting.
 *
 * Returns a new object and never modifies the source.
 */
function redactEnvironment(source = process.env) {
  assertEnvironmentObject(source);

  const output = {};

  for (const [key, value] of Object.entries(source)) {
    const normalizedKey = key.toUpperCase();

    const sensitive =
      SECRET_KEYS.has(normalizedKey) ||
      /(?:SECRET|TOKEN|PASSWORD|CREDENTIAL|PRIVATE.?KEY|API.?KEY)/i.test(
        normalizedKey
      );

    if (sensitive) {
      output[key] =
        value === undefined || value === ''
          ? ''
          : '[REDACTED]';

      continue;
    }

    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      value === undefined ||
      value === null
    ) {
      output[key] = value;
    } else {
      output[key] = '[UNSUPPORTED_VALUE]';
    }
  }

  return output;
}

/**
 * Validate configuration without mutating process.env.
 */
function validateEnvironment(source = process.env, options = {}) {
  try {
    const config = parseConfiguration(source, options);

    return {
      valid: true,
      errors: [],
      config
    };
  } catch (error) {
    return {
      valid: false,

      errors: [{
        code: error.code || 'INVALID_ENV_CONFIG',
        key: error.key || null,
        message: error.message
      }],

      config: null
    };
  }
}

/**
 * Inspect a .env.example-style file.
 *
 * This function:
 * - Reads only the specified example file.
 * - Does not load .env.
 * - Does not change process.env.
 * - Does not print or return secret values.
 * - Reports missing and empty required variables.
 */
function checkExampleFile(filePath, source = process.env) {
  assertEnvironmentObject(source);

  if (
    typeof filePath !== 'string' ||
    filePath.trim().length === 0
  ) {
    throw new EnvironmentConfigError(
      'Environment example file path is required.',
      {
        code: 'INVALID_ENV_EXAMPLE_PATH'
      }
    );
  }

  const absolutePath = path.resolve(filePath);

  let stat;

  try {
    stat = fs.statSync(absolutePath);
  } catch (error) {
    throw new EnvironmentConfigError(
      'Unable to inspect environment example file.',
      {
        code: 'ENV_EXAMPLE_READ_FAILED',
        cause: error
      }
    );
  }

  if (!stat.isFile()) {
    throw new EnvironmentConfigError(
      'Environment example path must be a regular file.',
      {
        code: 'INVALID_ENV_EXAMPLE_PATH'
      }
    );
  }

  if (stat.size > 1024 * 1024) {
    throw new EnvironmentConfigError(
      'Environment example file exceeds the size limit.',
      {
        code: 'ENV_EXAMPLE_TOO_LARGE'
      }
    );
  }

  let contents;

  try {
    contents = fs.readFileSync(absolutePath, 'utf8');
  } catch (error) {
    throw new EnvironmentConfigError(
      'Unable to read environment example file.',
      {
        code: 'ENV_EXAMPLE_READ_FAILED',
        cause: error
      }
    );
  }

  const expectedKeys = new Set();

  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const match = trimmed.match(
      /^([A-Za-z_][A-Za-z0-9_]*)\s*=/
    );

    if (match) {
      expectedKeys.add(match[1]);
    }
  }

  const missing = [];
  const empty = [];

  for (const key of expectedKeys) {
    if (!Object.hasOwn(source, key) || source[key] === undefined) {
      missing.push(key);
      continue;
    }

    if (
      source[key] === null ||
      (
        typeof source[key] === 'string' &&
        source[key].trim() === ''
      )
    ) {
      empty.push(key);
    }
  }

  return {
    file: absolutePath,
    expectedCount: expectedKeys.size,
    missing,
    empty,
    valid: missing.length === 0 && empty.length === 0
  };
}

module.exports = {
  ENV_CONFIG_VERSION,
  DEFAULTS,
  SECRET_KEYS: SECRET_KEY_NAMES,
  EnvironmentConfigError,

  parseBoolean,
  parseInteger,
  parseEnum,
  parseString,
  parseHttpUrl,

  resolveRepositoryRoot,
  parseConfiguration,

  redactEnvironment,
  validateEnvironment,
  checkExampleFile
};
