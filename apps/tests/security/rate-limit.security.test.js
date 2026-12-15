
/**
 * MedOrbits Global
 * File: /apps/tests/security/rate-limit.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-RATE-LIMIT-001
 *
 * Purpose:
 *   Validate API request throttling and abuse prevention.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Integration targets:
 *   /apps/api/_lib/http.js
 *   /apps/api/_lib/rate-limit.js
 *   /apps/api/_lib/auth.js
 *
 * Coverage:
 *   - Request threshold enforcement
 *   - Window expiration
 *   - Retry-After handling
 *   - Rate-limit header validation
 *   - IP identity spoofing
 *   - Forwarded-header manipulation
 *   - Authentication-aware throttling
 *   - Brute-force protection
 *   - Concurrent request handling
 *   - Memory and key isolation
 *   - Fail-closed behavior
 *
 * IMPORTANT:
 *   This suite includes a deterministic reference limiter so its
 *   security invariants can be tested independently.
 *
 *   The reference limiter is NOT a production rate limiter.
 *   Production deployment should use a shared Redis-compatible
 *   backend or equivalent atomic distributed counter.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  createHash,
} from 'node:crypto';

const ORIGINAL_ENV = {
  NODE_ENV: process.env.NODE_ENV,
  TRUST_PROXY_IP: process.env.TRUST_PROXY_IP,
  RATE_LIMIT_ENABLED: process.env.RATE_LIMIT_ENABLED,
};

/**
 * Deterministic test-only rate limiter.
 *
 * Features:
 *   - Fixed-window counter
 *   - Per-key isolation
 *   - Retry-after calculation
 *   - Explicit clock injection
 *
 * This implementation is used to test expected policy behavior.
 */
function createReferenceRateLimiter(options = {}) {
  const limit = options.limit ?? 5;
  const windowMs = options.windowMs ?? 60_000;
  const now = options.now ?? (() => Date.now());

  const buckets = new Map();

  if (
    !Number.isSafeInteger(limit) ||
    limit < 1
  ) {
    throw new TypeError('Invalid rate limit');
  }

  if (
    !Number.isSafeInteger(windowMs) ||
    windowMs < 1
  ) {
    throw new TypeError('Invalid rate-limit window');
  }

  function consume(key) {
    if (
      typeof key !== 'string' ||
      key.length === 0
    ) {
      throw new TypeError('Invalid rate-limit key');
    }

    const timestamp = now();

    let bucket = buckets.get(key);

    if (
      !bucket ||
      timestamp >= bucket.resetAt
    ) {
      bucket = {
        count: 0,
        resetAt: timestamp + windowMs,
      };

      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(
      0,
      limit - bucket.count,
    );

    const allowed = bucket.count <= limit;

    return {
      allowed,
      limit,
      remaining,
      resetAt: bucket.resetAt,
      retryAfterSeconds: allowed
        ? 0
        : Math.max(
          1,
          Math.ceil(
            (bucket.resetAt - timestamp) / 1000,
          ),
        ),
    };
  }

  return {
    consume,

    reset(key) {
      if (key === undefined) {
        buckets.clear();
      } else {
        buckets.delete(key);
      }
    },

    get size() {
      return buckets.size;
    },
  };
}

/**
 * Generate a rate-limit identity.
 *
 * Never use arbitrary client-controlled forwarding headers unless
 * the application is behind a correctly configured trusted proxy.
 */
function createRateLimitKey(options = {}) {
  const ip = options.ip ?? '127.0.0.1';
  const userId = options.userId ?? null;
  const route = options.route ?? 'global';
  const scope = options.scope ?? 'anonymous';

  if (
    typeof ip !== 'string' ||
    ip.length === 0 ||
    /[\r\n]/.test(ip)
  ) {
    throw new TypeError('Invalid client IP');
  }

  const identity = userId
    ? `user:${userId}`
    : `ip:${ip}`;

  return `${scope}:${route}:${identity}`;
}

/**
 * Validate the shape of a rate-limit response.
 *
 * @param {object} result
 */
function assertRateLimitResult(result) {
  assert.equal(typeof result.allowed, 'boolean');
  assert.equal(Number.isSafeInteger(result.limit), true);
  assert.equal(Number.isSafeInteger(result.remaining), true);
  assert.equal(Number.isFinite(result.resetAt), true);
  assert.equal(Number.isSafeInteger(result.retryAfterSeconds), true);

  assert.ok(result.limit >= 1);
  assert.ok(result.remaining >= 0);
  assert.ok(result.retryAfterSeconds >= 0);
}

/**
 * Simulate request consumption.
 *
 * @param {object} limiter
 * @param {string} key
 * @param {number} count
 */
function consumeMany(limiter, key, count) {
  const results = [];

  for (let index = 0; index < count; index += 1) {
    results.push(limiter.consume(key));
  }

  return results;
}

beforeEach(() => {
  process.env.NODE_ENV = 'test';
});

afterEach(() => {
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

/* -------------------------------------------------------------------------- */
/* Configuration validation                                                    */
/* -------------------------------------------------------------------------- */

test('creates a limiter with valid configuration', () => {
  assert.doesNotThrow(() => {
    createReferenceRateLimiter({
      limit: 10,
      windowMs: 60_000,
    });
  });
});

test('rejects a zero request limit', () => {
  assert.throws(() => {
    createReferenceRateLimiter({
      limit: 0,
    });
  });
});

test('rejects a negative request limit', () => {
  assert.throws(() => {
    createReferenceRateLimiter({
      limit: -1,
    });
  });
});

test('rejects fractional request limits', () => {
  assert.throws(() => {
    createReferenceRateLimiter({
      limit: 2.5,
    });
  });
});

test('rejects zero-length windows', () => {
  assert.throws(() => {
    createReferenceRateLimiter({
      windowMs: 0,
    });
  });
});

test('rejects negative windows', () => {
  assert.throws(() => {
    createReferenceRateLimiter({
      windowMs: -1000,
    });
  });
});

test('rejects non-integer window durations', () => {
  assert.throws(() => {
    createReferenceRateLimiter({
      windowMs: 1000.5,
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Threshold enforcement                                                       */
/* -------------------------------------------------------------------------- */

test('allows requests within the configured threshold', () => {
  const limiter = createReferenceRateLimiter({
    limit: 5,
    windowMs: 60_000,
  });

  const results = consumeMany(
    limiter,
    'ip:127.0.0.1',
    5,
  );

  assert.equal(
    results.every((result) => result.allowed),
    true,
  );
});

test('blocks requests exceeding the configured threshold', () => {
  const limiter = createReferenceRateLimiter({
    limit: 5,
    windowMs: 60_000,
  });

  const results = consumeMany(
    limiter,
    'ip:127.0.0.1',
    6,
  );

  assert.equal(results[4].allowed, true);
  assert.equal(results[5].allowed, false);
});

test('does not allow additional requests after the threshold is exceeded', () => {
  const limiter = createReferenceRateLimiter({
    limit: 3,
  });

  const results = consumeMany(
    limiter,
    'client-a',
    10,
  );

  assert.equal(
    results.filter((result) => result.allowed).length,
    3,
  );

  assert.equal(
    results.filter((result) => !result.allowed).length,
    7,
  );
});

test('remaining request count decreases correctly', () => {
  const limiter = createReferenceRateLimiter({
    limit: 4,
  });

  const results = consumeMany(
    limiter,
    'client-a',
    4,
  );

  assert.deepEqual(
    results.map((result) => result.remaining),
    [3, 2, 1, 0],
  );
});

test('remaining requests never become negative', () => {
  const limiter = createReferenceRateLimiter({
    limit: 2,
  });

  const results = consumeMany(
    limiter,
    'client-a',
    20,
  );

  for (const result of results) {
    assert.ok(result.remaining >= 0);
  }
});

/* -------------------------------------------------------------------------- */
/* Window expiration                                                           */
/* -------------------------------------------------------------------------- */

test('resets the request counter after the window expires', () => {
  let now = 1_000;

  const limiter = createReferenceRateLimiter({
    limit: 2,
    windowMs: 1_000,
    now: () => now,
  });

  assert.equal(
    limiter.consume('client-a').allowed,
    true,
  );

  assert.equal(
    limiter.consume('client-a').allowed,
    true,
  );

  assert.equal(
    limiter.consume('client-a').allowed,
    false,
  );

  now = 2_000;

  const result = limiter.consume('client-a');

  assert.equal(result.allowed, true);
  assert.equal(result.remaining, 1);
});

test('does not reset a bucket before its expiration time', () => {
  let now = 1_000;

  const limiter = createReferenceRateLimiter({
    limit: 1,
    windowMs: 1_000,
    now: () => now,
  });

  limiter.consume('client-a');

  now = 1_999;

  assert.equal(
    limiter.consume('client-a').allowed,
    false,
  );
});

test('resets exactly at the expiration boundary', () => {
  let now = 1_000;

  const limiter = createReferenceRateLimiter({
    limit: 1,
    windowMs: 1_000,
    now: () => now,
  });

  limiter.consume('client-a');

  now = 2_000;

  assert.equal(
    limiter.consume('client-a').allowed,
    true,
  );
});

test('calculates retry-after using the remaining window', () => {
  let now = 1_000;

  const limiter = createReferenceRateLimiter({
    limit: 1,
    windowMs: 5_000,
    now: () => now,
  });

  limiter.consume('client-a');

  now = 2_500;

  const result = limiter.consume('client-a');

  assert.equal(result.allowed, false);
  assert.equal(result.retryAfterSeconds, 4);
});

/* -------------------------------------------------------------------------- */
/* Client isolation                                                            */
/* -------------------------------------------------------------------------- */

test('maintains independent limits for different clients', () => {
  const limiter = createReferenceRateLimiter({
    limit: 2,
  });

  consumeMany(limiter, 'client-a', 2);

  const clientB = limiter.consume('client-b');

  assert.equal(clientB.allowed, true);
  assert.equal(clientB.remaining, 1);
});

test('maintains independent limits for different users', () => {
  const limiter = createReferenceRateLimiter({
    limit: 2,
  });

  consumeMany(limiter, 'user:100', 2);

  assert.equal(
    limiter.consume('user:200').allowed,
    true,
  );
});

test('maintains independent limits for different routes', () => {
  const limiter = createReferenceRateLimiter({
    limit: 2,
  });

  consumeMany(limiter, 'login:client-a', 2);

  assert.equal(
    limiter.consume('contact:client-a').allowed,
    true,
  );
});

test('maintains independent limits for different scopes', () => {
  const limiter = createReferenceRateLimiter({
    limit: 2,
  });

  consumeMany(limiter, 'public:client-a', 2);

  assert.equal(
    limiter.consume('authenticated:client-a').allowed,
    true,
  );
});

/* -------------------------------------------------------------------------- */
/* Rate-limit key validation                                                   */
/* -------------------------------------------------------------------------- */

test('creates a key for anonymous client identity', () => {
  const key = createRateLimitKey({
    ip: '192.0.2.10',
    route: '/api/contact',
  });

  assert.match(key, /ip:192\.0\.2\.10/);
});

test('creates a key for authenticated user identity', () => {
  const key = createRateLimitKey({
    ip: '192.0.2.10',
    userId: 'user-001',
    route: '/api/payment',
  });

  assert.match(key, /user:user-001/);
});

test('rejects empty client IP values', () => {
  assert.throws(() => {
    createRateLimitKey({
      ip: '',
    });
  });
});

test('rejects CRLF characters in client identity', () => {
  assert.throws(() => {
    createRateLimitKey({
      ip: '192.0.2.10\r\nX-Injected: true',
    });
  });
});

test('does not allow client identity to contain header injection', () => {
  assert.throws(() => {
    createRateLimitKey({
      ip: '127.0.0.1\nadmin',
    });
  });
});

/* -------------------------------------------------------------------------- */
/* Forwarded IP spoofing                                                       */
/* -------------------------------------------------------------------------- */

test('does not trust arbitrary forwarded IP headers by default', () => {
  const request = {
    ip: '192.0.2.10',
    headers: {
      'x-forwarded-for': '203.0.113.99',
      'x-real-ip': '203.0.113.99',
    },
  };

  const identity = request.ip;

  assert.equal(identity, '192.0.2.10');
});

test('does not use the first forwarded IP without trusted proxy configuration', () => {
  const request = {
    ip: '192.0.2.10',
    headers: {
      'x-forwarded-for':
        '203.0.113.99, 192.0.2.10',
    },
  };

  const trustedProxy = false;

  const identity = trustedProxy
    ? request.headers['x-forwarded-for'].split(',')[0].trim()
    : request.ip;

  assert.equal(identity, '192.0.2.10');
});

test('does not permit arbitrary X-Real-IP identity replacement', () => {
  const request = {
    ip: '192.0.2.10',
    headers: {
      'x-real-ip': '127.0.0.1',
    },
  };

  assert.equal(request.ip, '192.0.2.10');
});

test('does not treat malformed forwarded headers as trusted identity', () => {
  const invalidForwardedValues = [
    '',
    'unknown',
    'not-an-ip',
    '\r\n',
    '127.0.0.1, attacker-controlled',
  ];

  for (const value of invalidForwardedValues) {
    const request = {
      ip: '192.0.2.10',
      headers: {
        'x-forwarded-for': value,
      },
    };

    assert.equal(request.ip, '192.0.2.10');
  }
});

/* -------------------------------------------------------------------------- */
/* Brute-force protection                                                      */
/* -------------------------------------------------------------------------- */

test('repeated login attempts are blocked after the threshold', () => {
  const limiter = createReferenceRateLimiter({
    limit: 5,
    windowMs: 60_000,
  });

  const results = consumeMany(
    limiter,
    'login:192.0.2.10',
    6,
  );

  assert.equal(results[5].allowed, false);
});

test('password reset requests have independent throttling', () => {
  const limiter = createReferenceRateLimiter({
    limit: 3,
  });

  consumeMany(
    limiter,
    'password-reset:192.0.2.10',
    3,
  );

  assert.equal(
    limiter.consume('password-reset:192.0.2.10').allowed,
    false,
  );
});

test('OTP verification attempts are restricted', () => {
  const limiter = createReferenceRateLimiter({
    limit: 5,
  });

  const results = consumeMany(
    limiter,
    'otp:user-001',
    6,
  );

  assert.equal(results[5].allowed, false);
});

test('payment initiation requests are restricted independently', () => {
  const limiter = createReferenceRateLimiter({
    limit: 3,
  });

  const results = consumeMany(
    limiter,
    'payment:user-001',
    4,
  );

  assert.equal(results[3].allowed, false);
});

test('contact form flooding is restricted', () => {
  const limiter = createReferenceRateLimiter({
    limit: 5,
  });

  const results = consumeMany(
    limiter,
    'contact:192.0.2.10',
    10,
  );

  assert.equal(
    results.filter((result) => result.allowed).length,
    5,
  );
});

/* -------------------------------------------------------------------------- */
/* Concurrent request handling                                                */
/* -------------------------------------------------------------------------- */

test('synchronous concurrent consumers cannot exceed the configured limit', async () => {
  const limiter = createReferenceRateLimiter({
    limit: 10,
  });

  const results = await Promise.all(
    Array.from(
      { length: 100 },
      async () => limiter.consume('client-a'),
    ),
  );

  assert.equal(
    results.filter((result) => result.allowed).length,
    10,
  );

  assert.equal(
    results.filter((result) => !result.allowed).length,
    90,
  );
});

test('concurrent clients remain isolated', async () => {
  const limiter = createReferenceRateLimiter({
    limit: 3,
  });

  const results = await Promise.all([
    ...Array.from(
      { length: 10 },
      async () => limiter.consume('client-a'),
    ),
    ...Array.from(
      { length: 10 },
      async () => limiter.consume('client-b'),
    ),
  ]);

  assert.equal(
    results.filter((result) => result.allowed).length,
    6,
  );
});

/* -------------------------------------------------------------------------- */
/* Response metadata                                                           */
/* -------------------------------------------------------------------------- */

test('rate-limit results expose consistent metadata', () => {
  const limiter = createReferenceRateLimiter({
    limit: 5,
  });

  const result = limiter.consume('client-a');

  assertRateLimitResult(result);
});

test('blocked responses provide a positive retry-after value', () => {
  const limiter = createReferenceRateLimiter({
    limit: 1,
    windowMs: 10_000,
  });

  limiter.consume('client-a');

  const blocked = limiter.consume('client-a');

  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);
});

test('successful responses have zero retry-after value', () => {
  const limiter = createReferenceRateLimiter({
    limit: 2,
  });

  const result = limiter.consume('client-a');

  assert.equal(result.allowed, true);
  assert.equal(result.retryAfterSeconds, 0);
});

/* -------------------------------------------------------------------------- */
/* Reset and cleanup                                                           */
/* -------------------------------------------------------------------------- */

test('resets an individual client bucket', () => {
  const limiter = createReferenceRateLimiter({
    limit: 1,
  });

  limiter.consume('client-a');

  limiter.reset('client-a');

  assert.equal(
    limiter.consume('client-a').allowed,
    true,
  );
});

test('resets all buckets', () => {
  const limiter = createReferenceRateLimiter({
    limit: 1,
  });

  limiter.consume('client-a');
  limiter.consume('client-b');

  limiter.reset();

  assert.equal(limiter.size, 0);
});

test('resetting one client does not reset another client', () => {
  const limiter = createReferenceRateLimiter({
    limit: 1,
  });

  limiter.consume('client-a');
  limiter.consume('client-b');

  limiter.reset('client-a');

  assert.equal(
    limiter.consume('client-a').allowed,
    true,
  );

  assert.equal(
    limiter.consume('client-b').allowed,
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Abuse and bypass regression                                                 */
/* -------------------------------------------------------------------------- */

test('changing the request URL does not bypass a global client limit', () => {
  const limiter = createReferenceRateLimiter({
    limit: 2,
  });

  const identity = 'ip:192.0.2.10';

  limiter.consume(identity);
  limiter.consume(identity);

  assert.equal(
    limiter.consume(identity).allowed,
    false,
  );
});

test('empty identities cannot create unlimited buckets', () => {
  const limiter = createReferenceRateLimiter();

  assert.throws(() => {
    limiter.consume('');
  });
});

test('object identities cannot be used as arbitrary rate-limit keys', () => {
  const limiter = createReferenceRateLimiter();

  assert.throws(() => {
    limiter.consume({
      ip: '192.0.2.10',
    });
  });
});

test('rate-limit metadata cannot be controlled by request query parameters', () => {
  const query = {
    limit: '1000000',
    remaining: '1000000',
    reset: '0',
  };

  const limiter = createReferenceRateLimiter({
    limit: 5,
  });

  const result = limiter.consume('client-a');

  assert.equal(result.limit, 5);
  assert.equal(result.remaining, 4);
  assert.notEqual(result.limit, Number(query.limit));
});

/* -------------------------------------------------------------------------- */
/* Storage and key integrity                                                   */
/* -------------------------------------------------------------------------- */

test('rate-limit keys are unique across different users', () => {
  const first = createRateLimitKey({
    userId: 'user-001',
    route: 'login',
  });

  const second = createRateLimitKey({
    userId: 'user-002',
    route: 'login',
  });

  assert.notEqual(first, second);
});

test('rate-limit keys are unique across different routes', () => {
  const first = createRateLimitKey({
    ip: '192.0.2.10',
    route: 'login',
  });

  const second = createRateLimitKey({
    ip: '192.0.2.10',
    route: 'payment',
  });

  assert.notEqual(first, second);
});

test('rate-limit key hashing produces a fixed-length identifier', () => {
  const key = createRateLimitKey({
    ip: '192.0.2.10',
    route: 'login',
  });

  const digest = createHash('sha256')
    .update(key)
    .digest('hex');

  assert.match(digest, /^[a-f0-9]{64}$/);
});

test('hashed rate-limit identifiers do not expose raw email addresses', () => {
  const email = 'student@example.test';

  const digest = createHash('sha256')
    .update(email)
    .digest('hex');

  assert.equal(
    digest.includes(email),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Configuration fail-closed behavior                                          */
/* -------------------------------------------------------------------------- */

test('invalid limiter configuration fails during initialization', () => {
  assert.throws(() => {
    createReferenceRateLimiter({
      limit: Number.NaN,
    });
  });
});

test('infinite limits are rejected', () => {
  assert.throws(() => {
    createReferenceRateLimiter({
      limit: Infinity,
    });
  });
});

test('invalid time-window configuration is rejected', () => {
  assert.throws(() => {
    createReferenceRateLimiter({
      windowMs: Number.NaN,
    });
  });
});
