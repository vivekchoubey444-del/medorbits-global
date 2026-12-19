/**
 * =============================================================================
 * MEDORBITS GLOBAL -- CACHE CONFIGURATION
 * =============================================================================
 *
 * File: src/config/cache.config.js
 * Version: 1.0.0
 *
 * Runtime: Node.js >= 22
 * Module system: ES Modules
 *
 * PURPOSE
 *   Centralize application caching configuration and policies.
 *
 * FEATURES
 *   - Optional cache enablement.
 *   - Memory and Redis-compatible driver configuration.
 *   - Environment-based cache settings.
 *   - Configurable TTL policies.
 *   - Cache key namespacing.
 *   - TTL normalization and validation.
 *   - Safe configuration exports.
 *
 * SECURITY
 *   - Never expose Redis credentials through public configuration.
 *   - Do not cache sensitive information by default.
 *   - Do not cache private student records or authentication tokens
 *     without an explicitly reviewed security policy.
 *   - No cache connection is established during module import.
 *
 * =============================================================================
 */

'use strict';

// =============================================================================
// ENVIRONMENT HELPERS
// =============================================================================

const ENV = process.env;

function readString(name, fallback = '') {
  const value = ENV[name];

  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return String(value).trim();
}

function readBoolean(name, fallback) {
  const value = readString(name);

  if (!value) {
    return fallback;
  }

  const normalized = value.toLowerCase();

  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }

  throw new Error(
    `Invalid boolean environment variable: ${name}`
  );
}

function readInteger(name, fallback, options = {}) {
  const {
    min = 0,
    max = Number.MAX_SAFE_INTEGER,
  } = options;

  const value = readString(name);

  if (!value) {
    return fallback;
  }

  if (!/^\d+$/.test(value)) {
    throw new Error(
      `Invalid integer environment variable: ${name}`
    );
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < min ||
    parsed > max
  ) {
    throw new Error(
      `Environment variable ${name} must be between ${min} and ${max}`
    );
  }

  return parsed;
}

// =============================================================================
// CACHE DRIVER
// =============================================================================

const CACHE_DRIVERS = Object.freeze({
  NONE: 'none',
  MEMORY: 'memory',
  REDIS: 'redis',
});

const CACHE_DRIVER = readString(
  'CACHE_DRIVER',
  CACHE_DRIVERS.NONE
).toLowerCase();

if (!Object.values(CACHE_DRIVERS).includes(CACHE_DRIVER)) {
  throw new Error(
    `Unsupported CACHE_DRIVER: ${CACHE_DRIVER}`
  );
}

const CACHE_REQUESTED = readBoolean(
  'CACHE_ENABLED',
  CACHE_DRIVER !== CACHE_DRIVERS.NONE
);

const CACHE_ENABLED =
  CACHE_REQUESTED &&
  CACHE_DRIVER !== CACHE_DRIVERS.NONE;

// =============================================================================
// CACHE NAMESPACE
// =============================================================================

const CACHE_PREFIX = readString(
  'CACHE_PREFIX',
  'medorbits'
);

if (!/^[a-zA-Z0-9:_-]{1,64}$/.test(CACHE_PREFIX)) {
  throw new Error(
    'CACHE_PREFIX must contain 1–64 alphanumeric characters, colons, underscores, or hyphens.'
  );
}

const CACHE_ENVIRONMENT = readString(
  'NODE_ENV',
  'development'
).toLowerCase();

const CACHE_NAMESPACE = [
  CACHE_PREFIX,
  CACHE_ENVIRONMENT,
].join(':');

// =============================================================================
// CACHE TTL POLICIES
// =============================================================================

const CACHE_TTL = Object.freeze({
  DEFAULT: readInteger(
    'CACHE_DEFAULT_TTL',
    300,
    { min: 1, max: 86400 }
  ),

  SHORT: readInteger(
    'CACHE_SHORT_TTL',
    60,
    { min: 1, max: 86400 }
  ),

  MEDIUM: readInteger(
    'CACHE_MEDIUM_TTL',
    300,
    { min: 1, max: 86400 }
  ),

  LONG: readInteger(
    'CACHE_LONG_TTL',
    1800,
    { min: 1, max: 604800 }
  ),

  STATIC: readInteger(
    'CACHE_STATIC_TTL',
    3600,
    { min: 1, max: 604800 }
  ),
});

const CACHE_MAX_TTL = readInteger(
  'CACHE_MAX_TTL',
  86400,
  { min: 1, max: 604800 }
);

// =============================================================================
// MEMORY CACHE SETTINGS
// =============================================================================

const MEMORY_CACHE_CONFIG = Object.freeze({
  maxEntries: readInteger(
    'CACHE_MEMORY_MAX_ENTRIES',
    1000,
    { min: 1, max: 1000000 }
  ),

  checkPeriodSeconds: readInteger(
    'CACHE_MEMORY_CHECK_PERIOD',
    60,
    { min: 1, max: 3600 }
  ),
});

// =============================================================================
// REDIS CONFIGURATION
// =============================================================================

const REDIS_URL = readString('REDIS_URL');

if (
  CACHE_ENABLED &&
  CACHE_DRIVER === CACHE_DRIVERS.REDIS
) {
  if (!REDIS_URL) {
    throw new Error(
      'REDIS_URL is required when CACHE_DRIVER=redis and caching is enabled.'
    );
  }

  let parsedRedisUrl;

  try {
    parsedRedisUrl = new URL(REDIS_URL);
  } catch {
    throw new Error(
      'REDIS_URL must be a valid Redis connection URL.'
    );
  }

  if (!['redis:', 'rediss:'].includes(parsedRedisUrl.protocol)) {
    throw new Error(
      'REDIS_URL must use redis:// or rediss://.'
    );
  }

  if (!parsedRedisUrl.hostname) {
    throw new Error(
      'REDIS_URL must contain a valid hostname.'
    );
  }
}

const REDIS_CONFIG = Object.freeze({
  url: CACHE_ENABLED &&
    CACHE_DRIVER === CACHE_DRIVERS.REDIS
      ? REDIS_URL
      : null,

  connectTimeoutMs: readInteger(
    'CACHE_REDIS_CONNECT_TIMEOUT',
    5000,
    { min: 100, max: 120000 }
  ),

  commandTimeoutMs: readInteger(
    'CACHE_REDIS_COMMAND_TIMEOUT',
    3000,
    { min: 100, max: 120000 }
  ),

  maxRetries: readInteger(
    'CACHE_REDIS_MAX_RETRIES',
    3,
    { min: 0, max: 20 }
  ),

  retryDelayMs: readInteger(
    'CACHE_REDIS_RETRY_DELAY',
    250,
    { min: 0, max: 30000 }
  ),

  tlsRequired: REDIS_URL.startsWith('rediss://'),
});

// =============================================================================
// CACHE SAFETY POLICIES
// =============================================================================

const CACHE_POLICY = Object.freeze({
  enabled: CACHE_ENABLED,

  cacheErrors: false,

  cacheAuthenticationTokens: false,

  cacheSessionCredentials: false,

  cachePrivateDocuments: false,

  cachePaymentCredentials: false,

  cacheSensitiveStudentRecords: false,

  useNamespace: true,

  failOpen: readBoolean(
    'CACHE_FAIL_OPEN',
    true
  ),

  defaultTtl: CACHE_TTL.DEFAULT,

  maximumTtl: CACHE_MAX_TTL,
});

// =============================================================================
// COMPLETE CACHE CONFIGURATION
// =============================================================================

const CACHE_CONFIG = Object.freeze({
  enabled: CACHE_ENABLED,

  driver: CACHE_ENABLED
    ? CACHE_DRIVER
    : CACHE_DRIVERS.NONE,

  prefix: CACHE_PREFIX,

  environment: CACHE_ENVIRONMENT,

  namespace: CACHE_NAMESPACE,

  ttl: CACHE_TTL,

  maxTtl: CACHE_MAX_TTL,

  memory: MEMORY_CACHE_CONFIG,

  redis: REDIS_CONFIG,

  policy: CACHE_POLICY,
});

// =============================================================================
// CACHE KEY UTILITIES
// =============================================================================

/**
 * Builds a namespaced cache key.
 *
 * Example:
 *   buildCacheKey('colleges', 'medical', 'india')
 *
 * Result:
 *   medorbits:production:colleges:medical:india
 *
 * @param {...string} segments
 * @returns {string}
 */
function buildCacheKey(...segments) {
  if (segments.length === 0) {
    throw new TypeError(
      'At least one cache key segment is required.'
    );
  }

  const normalizedSegments = segments.map((segment) => {
    if (
      typeof segment !== 'string' ||
      segment.trim().length === 0
    ) {
      throw new TypeError(
        'Cache key segments must be non-empty strings.'
      );
    }

    const normalized = segment
      .trim()
      .replace(/[^a-zA-Z0-9:_-]/g, '_');

    if (normalized.length > 128) {
      throw new RangeError(
        'Cache key segments cannot exceed 128 characters.'
      );
    }

    return normalized;
  });

  return [
    CACHE_NAMESPACE,
    ...normalizedSegments,
  ].join(':');
}

/**
 * Normalizes a requested TTL.
 *
 * A value of zero disables expiration at the cache-adapter level.
 * Individual cache adapters must explicitly support that behavior.
 *
 * @param {number} ttlSeconds
 * @returns {number}
 */
function normalizeCacheTtl(ttlSeconds) {
  if (
    !Number.isSafeInteger(ttlSeconds) ||
    ttlSeconds < 0
  ) {
    throw new TypeError(
      'Cache TTL must be a non-negative safe integer.'
    );
  }

  if (ttlSeconds === 0) {
    return 0;
  }

  return Math.min(
    ttlSeconds,
    CACHE_MAX_TTL
  );
}

/**
 * Returns whether the cache subsystem is enabled.
 *
 * @returns {boolean}
 */
function isCacheEnabled() {
  return CACHE_ENABLED;
}

/**
 * Returns a safe cache configuration summary.
 * Redis credentials and connection URLs are excluded.
 *
 * @returns {object}
 */
function getCacheConfig() {
  return Object.freeze({
    enabled: CACHE_CONFIG.enabled,
    driver: CACHE_CONFIG.driver,
    prefix: CACHE_CONFIG.prefix,
    environment: CACHE_CONFIG.environment,
    namespace: CACHE_CONFIG.namespace,
    ttl: CACHE_CONFIG.ttl,
    maxTtl: CACHE_CONFIG.maxTtl,
    memory: CACHE_CONFIG.memory,
    redis: Object.freeze({
      configured: Boolean(REDIS_CONFIG.url),
      connectTimeoutMs: REDIS_CONFIG.connectTimeoutMs,
      commandTimeoutMs: REDIS_CONFIG.commandTimeoutMs,
      maxRetries: REDIS_CONFIG.maxRetries,
      retryDelayMs: REDIS_CONFIG.retryDelayMs,
      tlsRequired: REDIS_CONFIG.tlsRequired,
    }),
    policy: CACHE_CONFIG.policy,
  });
}

// =============================================================================
// EXPORTS
// =============================================================================

export {
  CACHE_DRIVERS,
  CACHE_CONFIG,
  CACHE_ENABLED,
  CACHE_DRIVER,
  CACHE_PREFIX,
  CACHE_NAMESPACE,
  CACHE_TTL,
  CACHE_MAX_TTL,
  CACHE_POLICY,
  MEMORY_CACHE_CONFIG,
  REDIS_CONFIG,
  buildCacheKey,
  normalizeCacheTtl,
  isCacheEnabled,
  getCacheConfig,
};

export default CACHE_CONFIG;

// =============================================================================
// END OF FILE
// =============================================================================
