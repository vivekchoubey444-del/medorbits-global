/**
 * MedOrbits Global
 * OpenAI Client Configuration
 *
 * File: /openai/clients/client.config.js
 * Version: 7.0.0
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * Responsibilities:
 * - Resolve OpenAI configuration from environment variables.
 * - Apply explicit configuration overrides.
 * - Validate configuration values.
 * - Normalize URLs and numeric settings.
 * - Provide safe diagnostic configuration.
 * - Keep credentials out of diagnostic output.
 * - Produce immutable configuration snapshots.
 *
 * No SDK initialization or network requests are performed here.
 */

import {
  CLIENT_CONSTANTS_VERSION,
  CLIENT_DEFAULTS,
  OPENAI_ENVIRONMENT_KEYS,
  OPENAI_MODELS,
  CLIENT_LOG_LEVELS,
  TIMEOUT_DEFAULTS,
  RETRY_DEFAULTS,
  API_COMPATIBILITY,
} from './client.constants.js';

export const CLIENT_CONFIG_VERSION = '7.0.0';

export const CONFIG_ERRORS = Object.freeze({
  INVALID_CONFIG: 'OPENAI_CONFIG_INVALID',

  INVALID_API_KEY: 'OPENAI_CONFIG_INVALID_API_KEY',

  MISSING_API_KEY: 'OPENAI_CONFIG_MISSING_API_KEY',

  INVALID_BASE_URL: 'OPENAI_CONFIG_INVALID_BASE_URL',

  INVALID_MODEL: 'OPENAI_CONFIG_INVALID_MODEL',

  INVALID_TIMEOUT: 'OPENAI_CONFIG_INVALID_TIMEOUT',

  INVALID_RETRIES: 'OPENAI_CONFIG_INVALID_RETRIES',

  INVALID_LOG_LEVEL: 'OPENAI_CONFIG_INVALID_LOG_LEVEL',

  INVALID_ORGANIZATION: 'OPENAI_CONFIG_INVALID_ORGANIZATION',

  INVALID_PROJECT: 'OPENAI_CONFIG_INVALID_PROJECT',

  UNKNOWN_OPTION: 'OPENAI_CONFIG_UNKNOWN_OPTION',
});

export const CONFIG_DEFAULTS = Object.freeze({
  API_KEY_REQUIRED: true,

  ALLOW_CUSTOM_BASE_URL: API_COMPATIBILITY.ALLOW_CUSTOM_BASE_URL,

  ALLOW_LOCAL_HTTP: API_COMPATIBILITY.ALLOW_LOCAL_HTTP,

  REQUIRE_HTTPS: API_COMPATIBILITY.REQUIRE_HTTPS,

  TIMEOUT_MS: CLIENT_DEFAULTS.TIMEOUT_MS,

  MAX_RETRIES: CLIENT_DEFAULTS.MAX_RETRIES,

  LOG_LEVEL: CLIENT_DEFAULTS.LOG_LEVEL,

  MODEL: OPENAI_MODELS.DEFAULT,

  EMBEDDING_MODEL: OPENAI_MODELS.EMBEDDING,

  MODERATION_MODEL: OPENAI_MODELS.MODERATION,

  MAX_JSON_PAYLOAD_BYTES: CLIENT_DEFAULTS.MAX_JSON_PAYLOAD_BYTES,

  INITIALIZATION_TIMEOUT_MS: TIMEOUT_DEFAULTS.INITIALIZATION_MS,

  SHUTDOWN_TIMEOUT_MS: TIMEOUT_DEFAULTS.SHUTDOWN_MS,
});

const ALLOWED_CONFIG_KEYS = new Set([
  'apiKey',
  'apiKeyRequired',
  'baseURL',
  'model',
  'embeddingModel',
  'moderationModel',
  'organization',
  'project',
  'timeout',
  'maxRetries',
  'logLevel',
  'maxJSONPayloadBytes',
  'initializationTimeout',
  'shutdownTimeout',
  'allowCustomBaseURL',
  'allowLocalHTTP',
  'requireHTTPS',
]);

const LOG_LEVELS = new Set(Object.values(CLIENT_LOG_LEVELS));

const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F]/;

const MODEL_IDENTIFIER_PATTERN =
  /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}$/;

const IDENTIFIER_PATTERN =
  /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,255}$/;

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function assertPlainObject(value, name) {
  if (!isPlainObject(value)) {
    throw new OpenAIConfigError(
      `${name} must be a plain object.`,
      CONFIG_ERRORS.INVALID_CONFIG,
    );
  }
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function readString(value, name, options = {}) {
  const {
    required = false,
    maxLength = 4096,
    allowEmpty = false,
  } = options;

  if (value === undefined || value === null) {
    if (required) {
      throw new OpenAIConfigError(
        `${name} is required.`,
        CONFIG_ERRORS.INVALID_CONFIG,
      );
    }

    return undefined;
  }

  if (typeof value !== 'string') {
    throw new OpenAIConfigError(
      `${name} must be a string.`,
      CONFIG_ERRORS.INVALID_CONFIG,
    );
  }

  const normalized = value.trim();

  if (!allowEmpty && normalized.length === 0) {
    if (required) {
      throw new OpenAIConfigError(
        `${name} cannot be empty.`,
        CONFIG_ERRORS.INVALID_CONFIG,
      );
    }

    return undefined;
  }

  if (normalized.length > maxLength) {
    throw new OpenAIConfigError(
      `${name} exceeds the maximum permitted length.`,
      CONFIG_ERRORS.INVALID_CONFIG,
    );
  }

  if (CONTROL_CHARACTERS.test(normalized)) {
    throw new OpenAIConfigError(
      `${name} contains invalid control characters.`,
      CONFIG_ERRORS.INVALID_CONFIG,
    );
  }

  return normalized;
}

function readBoolean(value, name, fallback) {
  if (value === undefined || value === null) {
    return fallback;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  throw new OpenAIConfigError(
    `${name} must be a boolean.`,
    CONFIG_ERRORS.INVALID_CONFIG,
  );
}

function readInteger(value, name, options = {}) {
  const {
    fallback,
    min = 0,
    max = Number.MAX_SAFE_INTEGER,
  } = options;

  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = typeof value === 'number'
    ? value
    : Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < min ||
    parsed > max
  ) {
    throw new OpenAIConfigError(
      `${name} must be an integer between ${min} and ${max}.`,
      CONFIG_ERRORS.INVALID_CONFIG,
    );
  }

  return parsed;
}

function readModel(value, name, fallback) {
  const model = readString(value, name, {
    maxLength: 128,
  }) ?? fallback;

  if (!MODEL_IDENTIFIER_PATTERN.test(model)) {
    throw new OpenAIConfigError(
      `${name} has an invalid model identifier.`,
      CONFIG_ERRORS.INVALID_MODEL,
    );
  }

  return model;
}

function readIdentifier(value, name) {
  const identifier = readString(value, name, {
    maxLength: 256,
  });

  if (identifier === undefined) {
    return undefined;
  }

  if (!IDENTIFIER_PATTERN.test(identifier)) {
    throw new OpenAIConfigError(
      `${name} has an invalid identifier.`,
      name === 'organization'
        ? CONFIG_ERRORS.INVALID_ORGANIZATION
        : CONFIG_ERRORS.INVALID_PROJECT,
    );
  }

  return identifier;
}

function readAPIKey(value, required) {
  const apiKey = readString(value, 'apiKey', {
    maxLength: 4096,
  });

  if (!apiKey) {
    if (required) {
      throw new OpenAIConfigError(
        'OPENAI_API_KEY is required.',
        CONFIG_ERRORS.MISSING_API_KEY,
      );
    }

    return undefined;
  }

  if (
    /\s/.test(apiKey) ||
    CONTROL_CHARACTERS.test(apiKey)
  ) {
    throw new OpenAIConfigError(
      'The OpenAI API key contains invalid characters.',
      CONFIG_ERRORS.INVALID_API_KEY,
    );
  }

  return apiKey;
}

function normalizeBaseURL(value, options) {
  const rawURL = readString(value, 'baseURL', {
    maxLength: 2048,
  }) ?? CLIENT_DEFAULTS.BASE_URL;

  let parsed;

  try {
    parsed = new URL(rawURL);
  } catch {
    throw new OpenAIConfigError(
      'baseURL must be a valid absolute URL.',
      CONFIG_ERRORS.INVALID_BASE_URL,
    );
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new OpenAIConfigError(
      'baseURL must use HTTP or HTTPS.',
      CONFIG_ERRORS.INVALID_BASE_URL,
    );
  }

  if (parsed.username || parsed.password) {
    throw new OpenAIConfigError(
      'Credentials must not be embedded in baseURL.',
      CONFIG_ERRORS.INVALID_BASE_URL,
    );
  }

  if (parsed.search || parsed.hash) {
    throw new OpenAIConfigError(
      'baseURL must not contain a query string or fragment.',
      CONFIG_ERRORS.INVALID_BASE_URL,
    );
  }

  const isLocalHost = [
    'localhost',
    '127.0.0.1',
    '[::1]',
    '::1',
  ].includes(parsed.hostname.toLowerCase());

  if (parsed.protocol === 'http:') {
    if (!options.allowLocalHTTP || !isLocalHost) {
      throw new OpenAIConfigError(
        'HTTP is permitted only for explicitly enabled local development endpoints.',
        CONFIG_ERRORS.INVALID_BASE_URL,
      );
    }
  }

  if (
    options.requireHTTPS &&
    parsed.protocol !== 'https:' &&
    !(options.allowLocalHTTP && isLocalHost)
  ) {
    throw new OpenAIConfigError(
      'HTTPS is required for non-local OpenAI endpoints.',
      CONFIG_ERRORS.INVALID_BASE_URL,
    );
  }

  if (
    !options.allowCustomBaseURL &&
    parsed.origin !== 'https://api.openai.com'
  ) {
    throw new OpenAIConfigError(
      'Custom API base URLs are disabled.',
      CONFIG_ERRORS.INVALID_BASE_URL,
    );
  }

  parsed.pathname = parsed.pathname.replace(/\/+$/, '');

  return parsed.toString().replace(/\/$/, '');
}

function readLogLevel(value) {
  const level = readString(value, 'logLevel', {
    maxLength: 16,
  }) ?? CONFIG_DEFAULTS.LOG_LEVEL;

  const normalized = level.toLowerCase();

  if (!LOG_LEVELS.has(normalized)) {
    throw new OpenAIConfigError(
      `Unsupported log level: ${normalized}.`,
      CONFIG_ERRORS.INVALID_LOG_LEVEL,
    );
  }

  return normalized;
}

function readEnvironmentValue(environment, key) {
  const value = environment[key];

  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  return value;
}

function getEnvironmentConfig(environment) {
  const organization =
    readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.ORGANIZATION,
    ) ??
    readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.ORGANIZATION_ALIAS,
    );

  return {
    apiKey: readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.API_KEY,
    ),

    model: readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.MODEL,
    ),

    embeddingModel: readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.EMBEDDING_MODEL,
    ),

    moderationModel: readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.MODERATION_MODEL,
    ),

    baseURL: readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.BASE_URL,
    ),

    organization,

    project: readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.PROJECT,
    ),

    timeout: readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.TIMEOUT,
    ),

    maxRetries: readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.MAX_RETRIES,
    ),

    logLevel: readEnvironmentValue(
      environment,
      OPENAI_ENVIRONMENT_KEYS.LOG_LEVEL,
    ),
  };
}

function rejectUnknownKeys(config) {
  for (const key of Object.keys(config)) {
    if (!ALLOWED_CONFIG_KEYS.has(key)) {
      throw new OpenAIConfigError(
        `Unknown OpenAI configuration option: ${key}.`,
        CONFIG_ERRORS.UNKNOWN_OPTION,
      );
    }
  }
}

function freezeConfig(config) {
  return Object.freeze({
    ...config,
    metadata: Object.freeze({
      provider: 'openai',
      version: CLIENT_CONFIG_VERSION,
      constantsVersion: CLIENT_CONSTANTS_VERSION,
      resolved: true,
    }),
  });
}

/**
 * Typed configuration error.
 */
export class OpenAIConfigError extends Error {
  constructor(message, code = CONFIG_ERRORS.INVALID_CONFIG, options = {}) {
    super(message, options);

    this.name = 'OpenAIConfigError';

    this.code = code;

    this.status = 500;

    this.retryable = false;

    Error.captureStackTrace?.(this, OpenAIConfigError);
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      retryable: false,
    };
  }
}

/**
 * Resolve and validate an OpenAI configuration.
 *
 * Precedence:
 * 1. Explicit configuration overrides.
 * 2. Environment variables.
 * 3. Safe defaults.
 *
 * @param {object} options
 * @returns {Readonly<object>}
 */
export function resolveOpenAIConfig(options = {}) {
  assertPlainObject(options, 'options');

  const {
    environment,
    apiKeyRequired,
    ...overrides
  } = options;

  rejectUnknownKeys(overrides);

  const env = environment === undefined
    ? process.env
    : environment;

  if (
    env === null ||
    typeof env !== 'object' ||
    Array.isArray(env)
  ) {
    throw new OpenAIConfigError(
      'environment must be an object.',
      CONFIG_ERRORS.INVALID_CONFIG,
    );
  }

  const environmentConfig = getEnvironmentConfig(env);

  const merged = {
    ...environmentConfig,
    ...overrides,
  };

  const required = readBoolean(
    apiKeyRequired,
    'apiKeyRequired',
    CONFIG_DEFAULTS.API_KEY_REQUIRED,
  );

  const allowLocalHTTP = readBoolean(
    merged.allowLocalHTTP,
    'allowLocalHTTP',
    CONFIG_DEFAULTS.ALLOW_LOCAL_HTTP,
  );

  const requireHTTPS = readBoolean(
    merged.requireHTTPS,
    'requireHTTPS',
    CONFIG_DEFAULTS.REQUIRE_HTTPS,
  );

  const allowCustomBaseURL = readBoolean(
    merged.allowCustomBaseURL,
    'allowCustomBaseURL',
    CONFIG_DEFAULTS.ALLOW_CUSTOM_BASE_URL,
  );

  const config = {
    apiKey: readAPIKey(merged.apiKey, required),

    apiKeyRequired: required,

    baseURL: normalizeBaseURL(merged.baseURL, {
      allowLocalHTTP,
      requireHTTPS,
      allowCustomBaseURL,
    }),

    model: readModel(
      merged.model,
      'model',
      CONFIG_DEFAULTS.MODEL,
    ),

    embeddingModel: readModel(
      merged.embeddingModel,
      'embeddingModel',
      CONFIG_DEFAULTS.EMBEDDING_MODEL,
    ),

    moderationModel: readModel(
      merged.moderationModel,
      'moderationModel',
      CONFIG_DEFAULTS.MODERATION_MODEL,
    ),

    organization: readIdentifier(
      merged.organization,
      'organization',
    ),

    project: readIdentifier(
      merged.project,
      'project',
    ),

    timeout: readInteger(
      merged.timeout,
      'timeout',
      {
        fallback: CONFIG_DEFAULTS.TIMEOUT_MS,
        min: TIMEOUT_DEFAULTS.MIN_MS,
        max: TIMEOUT_DEFAULTS.MAX_MS,
      },
    ),

    maxRetries: readInteger(
      merged.maxRetries,
      'maxRetries',
      {
        fallback: RETRY_DEFAULTS.MAX_RETRIES,
        min: 0,
        max: 10,
      },
    ),

    logLevel: readLogLevel(merged.logLevel),

    maxJSONPayloadBytes: readInteger(
      merged.maxJSONPayloadBytes,
      'maxJSONPayloadBytes',
      {
        fallback: CLIENT_DEFAULTS.MAX_JSON_PAYLOAD_BYTES,
        min: 1024,
        max: 100 * 1024 * 1024,
      },
    ),

    initializationTimeout: readInteger(
      merged.initializationTimeout,
      'initializationTimeout',
      {
        fallback: CONFIG_DEFAULTS.INITIALIZATION_TIMEOUT_MS,
        min: TIMEOUT_DEFAULTS.MIN_MS,
        max: TIMEOUT_DEFAULTS.MAX_MS,
      },
    ),

    shutdownTimeout: readInteger(
      merged.shutdownTimeout,
      'shutdownTimeout',
      {
        fallback: CONFIG_DEFAULTS.SHUTDOWN_TIMEOUT_MS,
        min: TIMEOUT_DEFAULTS.MIN_MS,
        max: TIMEOUT_DEFAULTS.MAX_MS,
      },
    ),

    allowCustomBaseURL,

    allowLocalHTTP,

    requireHTTPS,

    provider: 'openai',

    version: CLIENT_CONFIG_VERSION,
  };

  return freezeConfig(config);
}

/**
 * Resolve configuration from process.env.
 */
export function getOpenAIConfig(overrides = {}) {
  return resolveOpenAIConfig(overrides);
}

/**
 * Validate an already resolved configuration.
 *
 * Returns a fresh immutable snapshot.
 */
export function validateOpenAIConfig(config) {
  assertPlainObject(config, 'config');

  const {
    metadata,
    provider,
    version,
    ...values
  } = config;

  return resolveOpenAIConfig({
    ...values,
    apiKeyRequired: config.apiKeyRequired ?? true,
    environment: {},
  });
}

/**
 * Return a safe configuration view.
 *
 * API keys and credentials are never returned.
 */
export function getSafeOpenAIConfig(config) {
  assertPlainObject(config, 'config');

  return Object.freeze({
    provider: config.provider ?? 'openai',

    version: config.version ?? CLIENT_CONFIG_VERSION,

    baseURL: config.baseURL,

    model: config.model,

    embeddingModel: config.embeddingModel,

    moderationModel: config.moderationModel,

    organizationConfigured: Boolean(config.organization),

    projectConfigured: Boolean(config.project),

    apiKeyConfigured: Boolean(config.apiKey),

    timeout: config.timeout,

    maxRetries: config.maxRetries,

    logLevel: config.logLevel,

    maxJSONPayloadBytes: config.maxJSONPayloadBytes,

    initializationTimeout: config.initializationTimeout,

    shutdownTimeout: config.shutdownTimeout,

    allowCustomBaseURL: config.allowCustomBaseURL,

    allowLocalHTTP: config.allowLocalHTTP,

    requireHTTPS: config.requireHTTPS,
  });
}

/**
 * Return a minimal configuration status.
 *
 * Does not reveal credentials, credential fragments, or
 * environment variable contents.
 */
export function getOpenAIConfigStatus(config) {
  if (!config || typeof config !== 'object') {
    return Object.freeze({
      configured: false,
      valid: false,
      provider: 'openai',
      version: CLIENT_CONFIG_VERSION,
    });
  }

  const apiKeyConfigured =
    typeof config.apiKey === 'string' &&
    config.apiKey.length > 0;

  return Object.freeze({
    configured: apiKeyConfigured,

    valid: true,

    provider: config.provider ?? 'openai',

    version: config.version ?? CLIENT_CONFIG_VERSION,

    apiKeyConfigured,

    modelConfigured: Boolean(config.model),

    baseURLConfigured: Boolean(config.baseURL),
  });
}

/**
 * Check whether an object resembles a resolved OpenAI config.
 */
export function isResolvedOpenAIConfig(config) {
  return (
    isPlainObject(config) &&
    config.provider === 'openai' &&
    typeof config.baseURL === 'string' &&
    typeof config.model === 'string' &&
    Number.isSafeInteger(config.timeout) &&
    Number.isSafeInteger(config.maxRetries)
  );
}

/**
 * Get the configuration version.
 */
export function getOpenAIConfigVersion() {
  return CLIENT_CONFIG_VERSION;
}

/**
 * Default configuration module export.
 */
const clientConfig = Object.freeze({
  CLIENT_CONFIG_VERSION,

  CONFIG_ERRORS,

  CONFIG_DEFAULTS,

  OpenAIConfigError,

  resolveOpenAIConfig,

  getOpenAIConfig,

  validateOpenAIConfig,

  getSafeOpenAIConfig,

  getOpenAIConfigStatus,

  isResolvedOpenAIConfig,

  getOpenAIConfigVersion,
});

export default clientConfig;
