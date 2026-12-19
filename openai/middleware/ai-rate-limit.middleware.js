'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File       : ai-rate-limit.middleware.js
 * Directory  : /openai/middleware/
 * Version    : 3.2.2
 * Module     : ES Module
 * Runtime    : Node.js 22+
 *
 * PURPOSE
 * - Protect OpenAI endpoints against excessive requests.
 * - Apply per-user and per-IP limits.
 * - Prevent AI API abuse.
 * - Support distributed rate-limit storage.
 * - Limit concurrent AI operations.
 * - Provide standardized HTTP 429 responses.
 * - Support endpoint-specific rate limits.
 *
 * IMPORTANT
 * - Memory storage is suitable for development and single-process testing.
 * - Production deployments with multiple instances should use Redis or
 *   another atomic shared storage implementation.
 * - Configure Express trust proxy explicitly before trusting req.ip.
 *
 * ============================================================================
 */

import { randomUUID } from 'node:crypto';

/* ============================================================================
 * 1. CONSTANTS
 * ============================================================================
 */

export const AI_RATE_LIMIT_VERSION = '3.2.2';

export const AI_RATE_LIMIT_ERRORS = Object.freeze({
  RATE_LIMITED: 'AI_RATE_LIMIT_EXCEEDED',
  INVALID_CONFIGURATION: 'AI_RATE_LIMIT_INVALID_CONFIGURATION',
  STORAGE_ERROR: 'AI_RATE_LIMIT_STORAGE_ERROR',
  CONCURRENCY_LIMITED: 'AI_CONCURRENCY_LIMIT_EXCEEDED',
});

export const AI_RATE_LIMIT_DEFAULTS = Object.freeze({
  enabled: true,

  windowMs: 60_000,

  maxRequests: 60,

  maxRequestsPerUser: 20,

  maxRequestsPerIp: 30,

  maxRequestsPerAnonymousIp: 10,

  maxConcurrentRequests: 5,

  standardHeaders: true,

  legacyHeaders: false,

  keyPrefix: 'medorbits:ai:ratelimit',

  failClosed: true,

  skipSuccessfulRequests: false,

  skipFailedRequests: false,
});

/* ============================================================================
 * 2. CONFIGURATION VALIDATION
 * ============================================================================
 */

export function validateRateLimitConfig(config = {}) {
  if (
    !config ||
    typeof config !== 'object' ||
    Array.isArray(config)
  ) {
    throw new TypeError(
      'Rate-limit configuration must be an object.',
    );
  }

  const positiveIntegerFields = [
    'windowMs',
    'maxRequests',
    'maxRequestsPerUser',
    'maxRequestsPerIp',
    'maxRequestsPerAnonymousIp',
    'maxConcurrentRequests',
  ];

  for (const field of positiveIntegerFields) {
    if (
      config[field] !== undefined &&
      (
        !Number.isSafeInteger(config[field]) ||
        config[field] <= 0
      )
    ) {
      throw new RangeError(
        `Invalid rate-limit configuration: ${field}.`,
      );
    }
  }

  if (
    config.keyPrefix !== undefined &&
    (
      typeof config.keyPrefix !== 'string' ||
      !config.keyPrefix.trim()
    )
  ) {
    throw new TypeError(
      'keyPrefix must be a non-empty string.',
    );
  }

  return true;
}

/* ============================================================================
 * 3. MEMORY STORAGE
 * ============================================================================
 *
 * Fixed-window storage for development and single-process deployments.
 *
 * Expired entries are removed periodically when another request accesses
 * the store. No background timer is required.
 *
 * ============================================================================
 */

export class MemoryRateLimitStore {
  #records = new Map();

  async increment(key, windowMs, now = Date.now()) {
    const existing = this.#records.get(key);

    if (!existing || now >= existing.resetAt) {
      const record = {
        count: 1,
        resetAt: now + windowMs,
      };

      this.#records.set(key, record);

      return {
        count: record.count,
        resetAt: record.resetAt,
      };
    }

    existing.count += 1;

    return {
      count: existing.count,
      resetAt: existing.resetAt,
    };
  }

  async decrement(key) {
    const record = this.#records.get(key);

    if (!record) {
      return false;
    }

    record.count = Math.max(0, record.count - 1);

    return true;
  }

  async get(key) {
    const record = this.#records.get(key);

    if (!record) {
      return null;
    }

    if (Date.now() >= record.resetAt) {
      this.#records.delete(key);
      return null;
    }

    return {
      count: record.count,
      resetAt: record.resetAt,
    };
  }

  async delete(key) {
    return this.#records.delete(key);
  }

  async clear() {
    this.#records.clear();
  }

  async cleanup(now = Date.now()) {
    let removed = 0;

    for (const [key, record] of this.#records.entries()) {
      if (now >= record.resetAt) {
        this.#records.delete(key);
        removed += 1;
      }
    }

    return removed;
  }
}

/* ============================================================================
 * 4. STORAGE ADAPTER VALIDATION
 * ============================================================================
 */

function validateStore(store) {
  if (
    !store ||
    typeof store.increment !== 'function'
  ) {
    throw new TypeError(
      'Rate-limit store must implement increment().',
    );
  }

  return store;
}

/* ============================================================================
 * 5. CLIENT IDENTIFICATION
 * ============================================================================
 */

function getAuthenticatedUserId(req) {
  const userId = req.user?.id;

  if (
    userId === undefined ||
    userId === null ||
    !['string', 'number'].includes(typeof userId)
  ) {
    return null;
  }

  const normalized = String(userId).trim();

  return normalized || null;
}

function getClientIp(req) {
  // req.ip is safe only when Express trust proxy is configured correctly.
  const ip = req.ip;

  if (typeof ip !== 'string' || !ip.trim()) {
    return 'unknown';
  }

  return ip.trim();
}

/* ============================================================================
 * 6. RATE-LIMIT KEY GENERATION
 * ============================================================================
 */

export function createRateLimitKey({
  prefix = AI_RATE_LIMIT_DEFAULTS.keyPrefix,
  type,
  identifier,
} = {}) {
  if (
    typeof prefix !== 'string' ||
    !prefix.trim() ||
    typeof type !== 'string' ||
    !type.trim() ||
    typeof identifier !== 'string' ||
    !identifier.trim()
  ) {
    throw new TypeError(
      'Invalid rate-limit key parameters.',
    );
  }

  return [
    prefix,
    type,
    encodeURIComponent(identifier),
  ].join(':');
}

/* ============================================================================
 * 7. RATE-LIMIT RESPONSE
 * ============================================================================
 */

function sendRateLimitResponse(
  req,
  res,
  {
    limit,
    remaining,
    resetAt,
    retryAfter,
    scope,
  },
) {
  const now = Date.now();

  const retrySeconds = Math.max(
    1,
    Math.ceil(retryAfter / 1000),
  );

  if (req.rateLimit?.standardHeaders !== false) {
    res.setHeader('RateLimit-Limit', String(limit));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader(
      'RateLimit-Reset',
      String(Math.max(0, Math.ceil((resetAt - now) / 1000))),
    );
  }

  res.setHeader('Retry-After', String(retrySeconds));

  return res.status(429).json({
    success: false,

    error: {
      code: AI_RATE_LIMIT_ERRORS.RATE_LIMITED,
      message: 'Too many AI requests. Please try again later.',
      retryAfter: retrySeconds,
      scope,
    },
  });
}

/* ============================================================================
 * 8. SINGLE-SCOPE RATE LIMITER
 * ============================================================================
 */

export function createAIRateLimiter(options = {}) {
  const config = {
    ...AI_RATE_LIMIT_DEFAULTS,
    ...options,
  };

  validateRateLimitConfig(config);

  const store = validateStore(
    config.store || new MemoryRateLimitStore(),
  );

  return async function aiRateLimiter(req, res, next) {
    if (!config.enabled) {
      return next();
    }

    const identifier = config.keyGenerator
      ? await config.keyGenerator(req)
      : getClientIp(req);

    if (
      typeof identifier !== 'string' ||
      !identifier.trim()
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: AI_RATE_LIMIT_ERRORS.INVALID_CONFIGURATION,
          message: 'Unable to identify the request source.',
        },
      });
    }

    const key = createRateLimitKey({
      prefix: config.keyPrefix,
      type: config.scope || 'general',
      identifier,
    });

    let result;

    try {
      result = await store.increment(
        key,
        config.windowMs,
      );

      if (
        !result ||
        !Number.isSafeInteger(result.count) ||
        !Number.isFinite(result.resetAt)
      ) {
        throw new Error('Invalid rate-limit storage response.');
      }
    } catch {
      if (config.failClosed) {
        return res.status(503).json({
          success: false,
          error: {
            code: AI_RATE_LIMIT_ERRORS.STORAGE_ERROR,
            message: 'AI request protection is temporarily unavailable.',
          },
        });
      }

      return next();
    }

    const remaining = Math.max(
      0,
      config.maxRequests - result.count,
    );

    req.rateLimit = {
      limit: config.maxRequests,
      remaining,
      resetAt: result.resetAt,
      standardHeaders: config.standardHeaders,
      scope: config.scope || 'general',
    };

    if (config.standardHeaders) {
      res.setHeader(
        'RateLimit-Limit',
        String(config.maxRequests),
      );

      res.setHeader(
        'RateLimit-Remaining',
        String(remaining),
      );

      res.setHeader(
        'RateLimit-Reset',
        String(
          Math.max(
            0,
            Math.ceil((result.resetAt - Date.now()) / 1000),
          ),
        ),
      );
    }

    if (config.legacyHeaders) {
      res.setHeader('X-RateLimit-Limit', String(config.maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
    }

    if (result.count > config.maxRequests) {
      return sendRateLimitResponse(req, res, {
        limit: config.maxRequests,
        remaining: 0,
        resetAt: result.resetAt,
        retryAfter: result.resetAt - Date.now(),
        scope: config.scope || 'general',
      });
    }

    return next();
  };
}

/* ============================================================================
 * 9. PER-USER RATE LIMITER
 * ============================================================================
 */

export function aiUserRateLimit(options = {}) {
  const config = {
    ...AI_RATE_LIMIT_DEFAULTS,
    ...options,
    scope: 'user',
    keyGenerator: (req) => {
      const userId = getAuthenticatedUserId(req);

      return userId
        ? `user:${userId}`
        : `anonymous:${getClientIp(req)}`;
    },
    maxRequests:
      options.maxRequests ??
      AI_RATE_LIMIT_DEFAULTS.maxRequestsPerUser,
  };

  return createAIRateLimiter(config);
}

/* ============================================================================
 * 10. PER-IP RATE LIMITER
 * ============================================================================
 */

export function aiIpRateLimit(options = {}) {
  return createAIRateLimiter({
    ...options,
    scope: 'ip',
    keyGenerator: (req) => getClientIp(req),
    maxRequests:
      options.maxRequests ??
      AI_RATE_LIMIT_DEFAULTS.maxRequestsPerIp,
  });
}

/* ============================================================================
 * 11. ANONYMOUS REQUEST LIMITER
 * ============================================================================
 */

export function aiAnonymousRateLimit(options = {}) {
  const config = {
    ...AI_RATE_LIMIT_DEFAULTS,
    ...options,
    scope: 'anonymous',
    maxRequests:
      options.maxRequests ??
      AI_RATE_LIMIT_DEFAULTS.maxRequestsPerAnonymousIp,
    keyGenerator: (req) => {
      const userId = getAuthenticatedUserId(req);

      return userId
        ? `user:${userId}`
        : `ip:${getClientIp(req)}`;
    },
  };

  return createAIRateLimiter(config);
}

/* ============================================================================
 * 12. CONCURRENT REQUEST LIMITER
 * ============================================================================
 *
 * Limits active AI operations per user or IP.
 * The in-memory implementation is process-local.
 *
 * ============================================================================
 */

export function createAIConcurrencyLimiter(options = {}) {
  const maxConcurrentRequests =
    options.maxConcurrentRequests ??
    AI_RATE_LIMIT_DEFAULTS.maxConcurrentRequests;

  if (
    !Number.isSafeInteger(maxConcurrentRequests) ||
    maxConcurrentRequests < 1
  ) {
    throw new RangeError(
      'maxConcurrentRequests must be a positive integer.',
    );
  }

  const activeRequests = new Map();

  const keyGenerator =
    options.keyGenerator ||
    ((req) =>
      getAuthenticatedUserId(req) ||
      `ip:${getClientIp(req)}`);

  return function aiConcurrencyLimiter(req, res, next) {
    const identifier = keyGenerator(req);

    if (
      typeof identifier !== 'string' ||
      !identifier.trim()
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: AI_RATE_LIMIT_ERRORS.INVALID_CONFIGURATION,
          message: 'Unable to identify the request source.',
        },
      });
    }

    const current = activeRequests.get(identifier) || 0;

    if (current >= maxConcurrentRequests) {
      return res.status(429).json({
        success: false,
        error: {
          code: AI_RATE_LIMIT_ERRORS.CONCURRENCY_LIMITED,
          message: 'Too many concurrent AI operations.',
        },
      });
    }

    activeRequests.set(identifier, current + 1);

    let released = false;

    const release = () => {
      if (released) {
        return;
      }

      released = true;

      const active = activeRequests.get(identifier) || 0;

      if (active <= 1) {
        activeRequests.delete(identifier);
      } else {
        activeRequests.set(identifier, active - 1);
      }
    };

    // Release on response completion or connection termination.
    res.once('finish', release);
    res.once('close', release);

    // Expose a safe manual release for long-running integrations.
    req.releaseAIConcurrency = release;

    return next();
  };
}

/* ============================================================================
 * 13. ENDPOINT-SPECIFIC RATE LIMITERS
 * ============================================================================
 */

export function createAIEndpointRateLimiters(options = {}) {
  const store = options.store || new MemoryRateLimitStore();

  const shared = {
    store,
    failClosed: options.failClosed ?? true,
  };

  return Object.freeze({
    assistant: aiUserRateLimit({
      ...shared,
      windowMs: 60_000,
      maxRequests: 20,
    }),

    chat: aiUserRateLimit({
      ...shared,
      windowMs: 60_000,
      maxRequests: 30,
    }),

    search: aiUserRateLimit({
      ...shared,
      windowMs: 60_000,
      maxRequests: 15,
    }),

    documentAnalysis: aiUserRateLimit({
      ...shared,
      windowMs: 60_000,
      maxRequests: 5,
    }),

    embeddings: aiUserRateLimit({
      ...shared,
      windowMs: 60_000,
      maxRequests: 30,
    }),

    moderation: aiUserRateLimit({
      ...shared,
      windowMs: 60_000,
      maxRequests: 60,
    }),
  });
}

/* ============================================================================
 * 14. DISTRIBUTED STORE ADAPTER
 * ============================================================================
 *
 * Adapt a Redis client or another atomic storage provider.
 *
 * Required contract:
 *
 * increment(key, windowMs) => {
 *   count: number,
 *   resetAt: number
 * }
 *
 * The adapter must implement atomic increment and expiry in one operation.
 *
 * ============================================================================
 */

export function createDistributedRateLimitStore(adapter) {
  if (
    !adapter ||
    typeof adapter.increment !== 'function'
  ) {
    throw new TypeError(
      'Distributed store adapter must implement increment().',
    );
  }

  return Object.freeze({
    async increment(key, windowMs) {
      const result = await adapter.increment(
        key,
        windowMs,
      );

      if (
        !result ||
        !Number.isSafeInteger(result.count) ||
        !Number.isFinite(result.resetAt)
      ) {
        throw new Error(
          'Distributed rate-limit adapter returned invalid data.',
        );
      }

      return {
        count: result.count,
        resetAt: result.resetAt,
      };
    },
  });
}

/* ============================================================================
 * 15. REQUEST ID MIDDLEWARE
 * ============================================================================
 */

export function aiRateLimitRequestId(req, res, next) {
  const requestId = randomUUID();

  req.aiRequestId = requestId;

  res.setHeader(
    'X-AI-Request-ID',
    requestId,
  );

  return next();
}

/* ============================================================================
 * 16. DEFAULT EXPORT
 * ============================================================================
 */

const aiRateLimitMiddleware = Object.freeze({
  AI_RATE_LIMIT_VERSION,
  AI_RATE_LIMIT_ERRORS,
  AI_RATE_LIMIT_DEFAULTS,

  MemoryRateLimitStore,

  validateRateLimitConfig,
  createRateLimitKey,

  createAIRateLimiter,
  aiUserRateLimit,
  aiIpRateLimit,
  aiAnonymousRateLimit,

  createAIConcurrencyLimiter,
  createAIEndpointRateLimiters,

  createDistributedRateLimitStore,
  aiRateLimitRequestId,
});

export default aiRateLimitMiddleware;
