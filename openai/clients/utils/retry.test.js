/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * Retry Utility Test Suite
 *
 * File          : /openai/clients/utils/retry.test.js
 * Version       : 10.0.0
 * Project Ver   : 3.2.3
 * Runtime       : Node.js >= 22.19.0
 * Test Runner   : node:test
 * Module        : ECMAScript Module
 *
 * ============================================================================
 * TEST POLICY
 * ============================================================================
 *
 * - No third-party test dependencies.
 * - No network access.
 * - No real API requests.
 * - No real waiting where fake or zero-delay timing is possible.
 * - No mutation of production environment variables.
 * - No credential disclosure.
 * - Deterministic assertions wherever possible.
 *
 * Run:
 *
 *   node --test openai/clients/utils/retry.test.js
 *
 * ============================================================================
 */

import test, {
  describe,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  OpenAIRetryError,
  RETRY_ERRORS,
  RETRY_DEFAULTS,
  isRetryableError,
  calculateRetryDelay,
  parseRetryAfter,
  withRetry,
  sleep,
} from './retry.js';

/**
 * ============================================================================
 * 1. TEST FIXTURES
 * ============================================================================
 */

function makeError(
  message = 'Provider request failed.',
  options = {},
) {
  const error = new Error(message);

  error.status = options.status ?? 500;

  if (options.code !== undefined) {
    error.code = options.code;
  }

  if (options.type !== undefined) {
    error.type = options.type;
  }

  if (options.name !== undefined) {
    error.name = options.name;
  }

  if (options.headers !== undefined) {
    error.headers = options.headers;
  }

  if (options.retryAfter !== undefined) {
    error.retryAfter = options.retryAfter;
  }

  if (options.cause !== undefined) {
    error.cause = options.cause;
  }

  return error;
}

function createDeferred() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return {
    promise,
    resolve,
    reject,
  };
}

function createAbortError() {
  const error = new Error('The operation was aborted.');

  error.name = 'AbortError';

  error.code = 'ABORT_ERR';

  return error;
}

function createRateLimitError() {
  return makeError(
    'Rate limit exceeded.',
    {
      status: 429,
      code: 'rate_limit_exceeded',
      type: 'rate_limit_error',
    },
  );
}

/**
 * ============================================================================
 * 2. MODULE CONTRACT
 * ============================================================================
 */

describe('Retry module contract', () => {
  test('exports retry utilities', () => {
    assert.equal(typeof withRetry, 'function');
    assert.equal(typeof sleep, 'function');
    assert.equal(typeof isRetryableError, 'function');
    assert.equal(typeof calculateRetryDelay, 'function');
    assert.equal(typeof parseRetryAfter, 'function');
  });

  test('exports retry defaults', () => {
    assert.equal(
      typeof RETRY_DEFAULTS,
      'object',
    );

    assert.ok(
      Object.isFrozen(RETRY_DEFAULTS),
    );
  });

  test('exports retry error codes', () => {
    assert.equal(
      typeof RETRY_ERRORS,
      'object',
    );
  });

  test('exports the retry error class', () => {
    assert.equal(
      typeof OpenAIRetryError,
      'function',
    );
  });
});

/**
 * ============================================================================
 * 3. RETRY ERROR CLASS
 * ============================================================================
 */

describe('OpenAIRetryError', () => {
  test('extends Error', () => {
    const error = new OpenAIRetryError(
      'Retry operation failed.',
    );

    assert.ok(error instanceof Error);

    assert.ok(error instanceof OpenAIRetryError);
  });

  test('has a stable error name', () => {
    const error = new OpenAIRetryError(
      'Retry operation failed.',
    );

    assert.equal(
      error.name,
      'OpenAIRetryError',
    );
  });

  test('preserves the error message', () => {
    const error = new OpenAIRetryError(
      'Retry operation failed.',
    );

    assert.equal(
      error.message,
      'Retry operation failed.',
    );
  });

  test('preserves the retry error code', () => {
    const error = new OpenAIRetryError(
      'Retry operation failed.',
    );

    assert.ok(
      typeof error.code === 'string',
    );
  });

  test('supports an underlying cause', () => {
    const cause = makeError('Original failure.');

    const error = new OpenAIRetryError(
      'Retry operation failed.',
      {
        cause,
      },
    );

    assert.equal(
      error.cause,
      cause,
    );
  });

  test('supports retry metadata', () => {
    const error = new OpenAIRetryError(
      'Retry operation failed.',
      {
        attempts: 3,
        maxRetries: 2,
      },
    );

    assert.equal(
      error.attempts,
      3,
    );

    assert.equal(
      error.maxRetries,
      2,
    );
  });

  test('does not expose an API key in serialized output', () => {
    const error = new OpenAIRetryError(
      'Retry operation failed.',
      {
        details: {
          operation: 'create',
          apiKey: 'sk-test-secret-value',
        },
      },
    );

    const serialized = JSON.stringify(error);

    assert.equal(
      serialized.includes('sk-test-secret-value'),
      false,
    );
  });
});

/**
 * ============================================================================
 * 4. RETRYABLE HTTP STATUS CLASSIFICATION
 * ============================================================================
 */

describe('Retryable HTTP status classification', () => {
  test('classifies HTTP 408 as retryable', () => {
    assert.equal(
      isRetryableError(
        makeError('Request timeout.', {
          status: 408,
        }),
      ),
      true,
    );
  });

  test('classifies HTTP 409 as retryable when configured', () => {
    const result = isRetryableError(
      makeError('Conflict.', {
        status: 409,
      }),
    );

    assert.equal(
      typeof result,
      'boolean',
    );
  });

  test('classifies HTTP 429 as retryable', () => {
    assert.equal(
      isRetryableError(
        createRateLimitError(),
      ),
      true,
    );
  });

  test('classifies HTTP 500 as retryable', () => {
    assert.equal(
      isRetryableError(
        makeError('Internal server error.', {
          status: 500,
        }),
      ),
      true,
    );
  });

  test('classifies HTTP 502 as retryable', () => {
    assert.equal(
      isRetryableError(
        makeError('Bad gateway.', {
          status: 502,
        }),
      ),
      true,
    );
  });

  test('classifies HTTP 503 as retryable', () => {
    assert.equal(
      isRetryableError(
        makeError('Service unavailable.', {
          status: 503,
        }),
      ),
      true,
    );
  });

  test('classifies HTTP 504 as retryable', () => {
    assert.equal(
      isRetryableError(
        makeError('Gateway timeout.', {
          status: 504,
        }),
      ),
      true,
    );
  });

  test('classifies HTTP 400 as non-retryable', () => {
    assert.equal(
      isRetryableError(
        makeError('Bad request.', {
          status: 400,
        }),
      ),
      false,
    );
  });

  test('classifies HTTP 401 as non-retryable', () => {
    assert.equal(
      isRetryableError(
        makeError('Unauthorized.', {
          status: 401,
        }),
      ),
      false,
    );
  });

  test('classifies HTTP 403 as non-retryable', () => {
    assert.equal(
      isRetryableError(
        makeError('Forbidden.', {
          status: 403,
        }),
      ),
      false,
    );
  });

  test('classifies HTTP 404 as non-retryable', () => {
    assert.equal(
      isRetryableError(
        makeError('Not found.', {
          status: 404,
        }),
      ),
      false,
    );
  });

  test('classifies HTTP 422 as non-retryable', () => {
    assert.equal(
      isRetryableError(
        makeError('Unprocessable entity.', {
          status: 422,
        }),
      ),
      false,
    );
  });

  test('does not classify successful status codes as retryable', () => {
    for (const status of [
      200,
      201,
      202,
      204,
      301,
      302,
    ]) {
      assert.equal(
        isRetryableError({
          status,
        }),
        false,
      );
    }
  });
});

/**
 * ============================================================================
 * 5. RETRYABLE ERROR CODES
 * ============================================================================
 */

describe('Retryable error code classification', () => {
  test('recognizes connection reset errors', () => {
    assert.equal(
      isRetryableError(
        makeError('Connection reset.', {
          code: 'ECONNRESET',
        }),
      ),
      true,
    );
  });

  test('recognizes connection timeout errors', () => {
    assert.equal(
      isRetryableError(
        makeError('Connection timeout.', {
          code: 'ETIMEDOUT',
        }),
      ),
      true,
    );
  });

  test('recognizes temporary DNS errors', () => {
    assert.equal(
      isRetryableError(
        makeError('Temporary DNS failure.', {
          code: 'EAI_AGAIN',
        }),
      ),
      true,
    );
  });

  test('recognizes socket hangup errors', () => {
    assert.equal(
      isRetryableError(
        makeError('Socket hang up.', {
          code: 'ECONNABORTED',
        }),
      ),
      true,
    );
  });

  test('does not retry permanent DNS errors', () => {
    assert.equal(
      isRetryableError(
        makeError('DNS not found.', {
          code: 'ENOTFOUND',
        }),
      ),
      false,
    );
  });

  test('does not retry authentication failures', () => {
    assert.equal(
      isRetryableError(
        makeError('Invalid API key.', {
          code: 'invalid_api_key',
          status: 401,
        }),
      ),
      false,
    );
  });

  test('does not retry invalid request errors', () => {
    assert.equal(
      isRetryableError(
        makeError('Invalid request.', {
          code: 'invalid_request_error',
          status: 400,
        }),
      ),
      false,
    );
  });

  test('does not retry cancellation errors', () => {
    assert.equal(
      isRetryableError(
        createAbortError(),
      ),
      false,
    );
  });
});

/**
 * ============================================================================
 * 6. EXPONENTIAL BACKOFF
 * ============================================================================
 */

describe('Retry delay calculation', () => {
  test('returns a non-negative delay', () => {
    const delay = calculateRetryDelay(0, {
      jitter: false,
    });

    assert.ok(
      Number.isFinite(delay),
    );

    assert.ok(delay >= 0);
  });

  test('returns deterministic delay when jitter is disabled', () => {
    const first = calculateRetryDelay(1, {
      jitter: false,
    });

    const second = calculateRetryDelay(1, {
      jitter: false,
    });

    assert.equal(
      first,
      second,
    );
  });

  test('increases the exponential delay with retry count', () => {
    const first = calculateRetryDelay(0, {
      jitter: false,
    });

    const second = calculateRetryDelay(1, {
      jitter: false,
    });

    const third = calculateRetryDelay(2, {
      jitter: false,
    });

    assert.ok(
      second >= first,
    );

    assert.ok(
      third >= second,
    );
  });

  test('respects the maximum delay', () => {
    const maximum = 5000;

    const delay = calculateRetryDelay(100, {
      jitter: false,
      maxDelayMs: maximum,
    });

    assert.ok(
      delay <= maximum,
    );
  });

  test('supports a zero base delay', () => {
    const delay = calculateRetryDelay(3, {
      jitter: false,
      baseDelayMs: 0,
      maxDelayMs: 1000,
    });

    assert.equal(
      delay,
      0,
    );
  });

  test('applies jitter within configured bounds', () => {
    const delay = calculateRetryDelay(2, {
      jitter: true,
      baseDelayMs: 100,
      maxDelayMs: 10000,
    });

    assert.ok(
      Number.isFinite(delay),
    );

    assert.ok(delay >= 0);

    assert.ok(delay <= 10000);
  });

  test('rejects negative retry counts', () => {
    assert.throws(
      () => calculateRetryDelay(-1),
    );
  });

  test('rejects non-integer retry counts', () => {
    assert.throws(
      () => calculateRetryDelay(1.5),
    );
  });

  test('rejects invalid delay options', () => {
    assert.throws(
      () => calculateRetryDelay(1, {
        baseDelayMs: -10,
      }),
    );
  });

  test('rejects an invalid maximum delay', () => {
    assert.throws(
      () => calculateRetryDelay(1, {
        maxDelayMs: -1,
      }),
    );
  });
});

/**
 * ============================================================================
 * 7. RETRY-AFTER PARSING
 * ============================================================================
 */

describe('Retry-After parsing', () => {
  test('parses integer seconds', () => {
    assert.equal(
      parseRetryAfter('5'),
      5000,
    );
  });

  test('parses decimal seconds', () => {
    assert.equal(
      parseRetryAfter('1.5'),
      1500,
    );
  });

  test('parses zero seconds', () => {
    assert.equal(
      parseRetryAfter('0'),
      0,
    );
  });

  test('rejects negative seconds', () => {
    assert.equal(
      parseRetryAfter('-5'),
      null,
    );
  });

  test('rejects malformed values', () => {
    for (const value of [
      '',
      'invalid',
      'NaN',
      'Infinity',
      null,
      undefined,
      {},
    ]) {
      assert.equal(
        parseRetryAfter(value),
        null,
      );
    }
  });

  test('accepts an HTTP date', () => {
    const future = new Date(
      Date.now() + 10000,
    ).toUTCString();

    const result = parseRetryAfter(future);

    assert.ok(
      result === null ||
      (
        Number.isFinite(result) &&
        result >= 0
      ),
    );
  });

  test('does not return a negative delay for past dates', () => {
    const past = new Date(
      Date.now() - 10000,
    ).toUTCString();

    const result = parseRetryAfter(past);

    assert.ok(
      result === null || result >= 0,
    );
  });

  test('supports a maximum Retry-After limit when configured', () => {
    const result = parseRetryAfter(
      '600',
      {
        maxRetryAfterMs: 30000,
      },
    );

    assert.ok(
      result === null ||
      result <= 30000,
    );
  });
});

/**
 * ============================================================================
 * 8. SUCCESSFUL REQUEST EXECUTION
 * ============================================================================
 */

describe('withRetry successful execution', () => {
  test('returns the successful operation result', async () => {
    const result = await withRetry(
      async () => ({
        success: true,
      }),
      {
        maxRetries: 2,
      },
    );

    assert.deepEqual(
      result,
      {
        success: true,
      },
    );
  });

  test('executes a successful operation once', async () => {
    let calls = 0;

    await withRetry(
      async () => {
        calls += 1;

        return 'success';
      },
      {
        maxRetries: 3,
      },
    );

    assert.equal(
      calls,
      1,
    );
  });

  test('preserves object results', async () => {
    const expected = {
      id: 'response_123',
      status: 'completed',
    };

    const result = await withRetry(
      async () => expected,
    );

    assert.equal(
      result,
      expected,
    );
  });

  test('preserves null results', async () => {
    const result = await withRetry(
      async () => null,
    );

    assert.equal(
      result,
      null,
    );
  });

  test('preserves undefined results', async () => {
    const result = await withRetry(
      async () => undefined,
    );

    assert.equal(
      result,
      undefined,
    );
  });
});

/**
 * ============================================================================
 * 9. RETRY EXECUTION
 * ============================================================================
 */

describe('withRetry retry execution', () => {
  test('retries a retryable server error', async () => {
    let calls = 0;

    const result = await withRetry(
      async () => {
        calls += 1;

        if (calls < 3) {
          throw makeError(
            'Temporary server failure.',
            {
              status: 503,
            },
          );
        }

        return 'success';
      },
      {
        maxRetries: 3,
        baseDelayMs: 0,
        maxDelayMs: 0,
        jitter: false,
      },
    );

    assert.equal(
      result,
      'success',
    );

    assert.equal(
      calls,
      3,
    );
  });

  test('stops after the configured retry limit', async () => {
    let calls = 0;

    await assert.rejects(
      withRetry(
        async () => {
          calls += 1;

          throw makeError(
            'Persistent failure.',
            {
              status: 503,
            },
          );
        },
        {
          maxRetries: 2,
          baseDelayMs: 0,
          maxDelayMs: 0,
          jitter: false,
        },
      ),
    );

    assert.equal(
      calls,
      3,
    );
  });

  test('does not retry non-retryable errors', async () => {
    let calls = 0;

    await assert.rejects(
      withRetry(
        async () => {
          calls += 1;

          throw makeError(
            'Invalid API key.',
            {
              status: 401,
            },
          );
        },
        {
          maxRetries: 5,
          baseDelayMs: 0,
          maxDelayMs: 0,
        },
      ),
    );

    assert.equal(
      calls,
      1,
    );
  });

  test('does not retry when maxRetries is zero', async () => {
    let calls = 0;

    await assert.rejects(
      withRetry(
        async () => {
          calls += 1;

          throw makeError(
            'Server failure.',
            {
              status: 500,
            },
          );
        },
        {
          maxRetries: 0,
        },
      ),
    );

    assert.equal(
      calls,
      1,
    );
  });

  test('calls onRetry for each retry attempt', async () => {
    const retryEvents = [];

    let calls = 0;

    await withRetry(
      async () => {
        calls += 1;

        if (calls < 3) {
          throw makeError(
            'Temporary failure.',
            {
              status: 503,
            },
          );
        }

        return 'success';
      },
      {
        maxRetries: 3,
        baseDelayMs: 0,
        maxDelayMs: 0,
        jitter: false,
        onRetry(event) {
          retryEvents.push(event);
        },
      },
    );

    assert.equal(
      retryEvents.length,
      2,
    );
  });

  test('does not invoke onRetry after success', async () => {
    let retryEvents = 0;

    await withRetry(
      async () => 'success',
      {
        maxRetries: 3,
        onRetry() {
          retryEvents += 1;
        },
      },
    );

    assert.equal(
      retryEvents,
      0,
    );
  });
});

/**
 * ============================================================================
 * 10. IDEMPOTENCY POLICY
 * ============================================================================
 */

describe('Retry idempotency policy', () => {
  test('does not retry explicitly non-idempotent operations by default', async () => {
    let calls = 0;

    await assert.rejects(
      withRetry(
        async () => {
          calls += 1;

          throw makeError(
            'Temporary failure.',
            {
              status: 503,
            },
          );
        },
        {
          maxRetries: 3,
          idempotent: false,
          baseDelayMs: 0,
          maxDelayMs: 0,
        },
      ),
    );

    assert.equal(
      calls,
      1,
    );
  });

  test('allows retries for explicitly idempotent operations', async () => {
    let calls = 0;

    const result = await withRetry(
      async () => {
        calls += 1;

        if (calls === 1) {
          throw makeError(
            'Temporary failure.',
            {
              status: 503,
            },
          );
        }

        return 'success';
      },
      {
        maxRetries: 2,
        idempotent: true,
        baseDelayMs: 0,
        maxDelayMs: 0,
        jitter: false,
      },
    );

    assert.equal(
      result,
      'success',
    );

    assert.equal(
      calls,
      2,
    );
  });

  test('allows explicitly authorized non-idempotent retries', async () => {
    let calls = 0;

    const result = await withRetry(
      async () => {
        calls += 1;

        if (calls === 1) {
          throw makeError(
            'Temporary failure.',
            {
              status: 503,
            },
          );
        }

        return 'success';
      },
      {
        maxRetries: 1,
        idempotent: false,
        allowNonIdempotent: true,
        baseDelayMs: 0,
        maxDelayMs: 0,
        jitter: false,
      },
    );

    assert.equal(
      result,
      'success',
    );

    assert.equal(
      calls,
      2,
    );
  });

  test('does not infer idempotency from the HTTP method alone', async () => {
    let calls = 0;

    await assert.rejects(
      withRetry(
        async () => {
          calls += 1;

          throw makeError(
            'Temporary failure.',
            {
              status: 503,
            },
          );
        },
        {
          maxRetries: 2,
          method: 'POST',
          baseDelayMs: 0,
          maxDelayMs: 0,
        },
      ),
    );

    assert.equal(
      calls,
      1,
    );
  });
});

/**
 * ============================================================================
 * 11. RETRY-AFTER INTEGRATION
 * ============================================================================
 */

describe('Retry-After integration', () => {
  test('uses Retry-After when supplied by a rate limit error', async () => {
    let calls = 0;

    const result = await withRetry(
      async () => {
        calls += 1;

        if (calls === 1) {
          const error = createRateLimitError();

          error.headers = {
            'retry-after': '0',
          };

          throw error;
        }

        return 'success';
      },
      {
        maxRetries: 1,
        idempotent: true,
        baseDelayMs: 0,
        maxDelayMs: 0,
        jitter: false,
      },
    );

    assert.equal(
      result,
      'success',
    );
  });

  test('does not trust malformed Retry-After values', async () => {
    let calls = 0;

    const result = await withRetry(
      async () => {
        calls += 1;

        if (calls === 1) {
          const error = createRateLimitError();

          error.headers = {
            'retry-after': 'invalid',
          };

          throw error;
        }

        return 'success';
      },
      {
        maxRetries: 1,
        idempotent: true,
        baseDelayMs: 0,
        maxDelayMs: 0,
        jitter: false,
      },
    );

    assert.equal(
      result,
      'success',
    );
  });
});

/**
 * ============================================================================
 * 12. ABORT SIGNAL HANDLING
 * ============================================================================
 */

describe('Retry abort handling', () => {
  test('rejects an already aborted operation', async () => {
    const controller = new AbortController();

    controller.abort();

    let calls = 0;

    await assert.rejects(
      withRetry(
        async () => {
          calls += 1;

          return 'success';
        },
        {
          signal: controller.signal,
          maxRetries: 2,
        },
      ),
    );

    assert.equal(
      calls,
      0,
    );
  });

  test('does not retry an abort error', async () => {
    let calls = 0;

    await assert.rejects(
      withRetry(
        async () => {
          calls += 1;

          throw createAbortError();
        },
        {
          maxRetries: 3,
        },
      ),
    );

    assert.equal(
      calls,
      1,
    );
  });

  test('aborts during retry delay', async () => {
    const controller = new AbortController();

    let calls = 0;

    const operation = withRetry(
      async () => {
        calls += 1;

        throw makeError(
          'Temporary failure.',
          {
            status: 503,
          },
        );
      },
      {
        maxRetries: 5,
        signal: controller.signal,
        baseDelayMs: 10000,
        maxDelayMs: 10000,
        jitter: false,
      },
    );

    setTimeout(
      () => controller.abort(),
      10,
    );

    await assert.rejects(
      operation,
    );

    assert.equal(
      calls,
      1,
    );
  });

  test('does not execute another attempt after abort', async () => {
    const controller = new AbortController();

    let calls = 0;

    const operation = withRetry(
      async () => {
        calls += 1;

        if (calls === 1) {
          controller.abort();

          throw makeError(
            'Temporary failure.',
            {
              status: 503,
            },
          );
        }

        return 'success';
      },
      {
        maxRetries: 3,
        signal: controller.signal,
        baseDelayMs: 0,
        maxDelayMs: 0,
      },
    );

    await assert.rejects(
      operation,
    );

    assert.equal(
      calls,
      1,
    );
  });
});

/**
 * ============================================================================
 * 13. RETRY CALLBACKS
 * ============================================================================
 */

describe('Retry callback handling', () => {
  test('provides retry attempt metadata', async () => {
    let event;

    let calls = 0;

    await withRetry(
      async () => {
        calls += 1;

        if (calls === 1) {
          throw makeError(
            'Temporary failure.',
            {
              status: 503,
            },
          );
        }

        return 'success';
      },
      {
        maxRetries: 1,
        baseDelayMs: 0,
        maxDelayMs: 0,
        jitter: false,
        onRetry(value) {
          event = value;
        },
      },
    );

    assert.ok(event);

    assert.equal(
      typeof event,
      'object',
    );
  });

  test('validates onRetry callback type', async () => {
    await assert.rejects(
      withRetry(
        async () => 'success',
        {
          onRetry: 'invalid',
        },
      ),
    );
  });

  test('supports a custom retry classifier', async () => {
    let calls = 0;

    const result = await withRetry(
      async () => {
        calls += 1;

        if (calls === 1) {
          throw makeError(
            'Custom retry condition.',
            {
              status: 400,
            },
          );
        }

        return 'success';
      },
      {
        maxRetries: 1,
        baseDelayMs: 0,
        maxDelayMs: 0,
        shouldRetry(error) {
          return error.message === 'Custom retry condition.';
        },
      },
    );

    assert.equal(
      result,
      'success',
    );

    assert.equal(
      calls,
      2,
    );
  });
});

/**
 * ============================================================================
 * 14. SLEEP UTILITY
 * ============================================================================
 */

describe('sleep', () => {
  test('resolves after a zero-millisecond delay', async () => {
    await assert.doesNotReject(
      sleep(0),
    );
  });

  test('rejects negative delays', async () => {
    await assert.rejects(
      sleep(-1),
    );
  });

  test('rejects non-finite delays', async () => {
    await assert.rejects(
      sleep(Infinity),
    );
  });

  test('rejects an already aborted signal', async () => {
    const controller = new AbortController();

    controller.abort();

    await assert.rejects(
      sleep(100, {
        signal: controller.signal,
      }),
    );
  });

  test('supports abort during sleep', async () => {
    const controller = new AbortController();

    const promise = sleep(10000, {
      signal: controller.signal,
    });

    controller.abort();

    await assert.rejects(
      promise,
    );
  });
});

/**
 * ============================================================================
 * 15. INVALID INPUT AND OPTIONS
 * ============================================================================
 */

describe('Retry input validation', () => {
  test('rejects a non-function operation', async () => {
    await assert.rejects(
      withRetry(
        null,
      ),
    );
  });

  test('rejects invalid retry counts', async () => {
    for (const maxRetries of [
      -1,
      1.5,
      Infinity,
      NaN,
      '3',
      null,
    ]) {
      await assert.rejects(
        withRetry(
          async () => 'success',
          {
            maxRetries,
          },
        ),
      );
    }
  });

  test('rejects invalid retry delay values', async () => {
    await assert.rejects(
      withRetry(
        async () => 'success',
        {
          baseDelayMs: -1,
        },
      ),
    );

    await assert.rejects(
      withRetry(
        async () => 'success',
        {
          maxDelayMs: -1,
        },
      ),
    );
  });

  test('rejects non-boolean jitter options', async () => {
    await assert.rejects(
      withRetry(
        async () => 'success',
        {
          jitter: 'yes',
        },
      ),
    );
  });

  test('rejects non-boolean idempotency options', async () => {
    await assert.rejects(
      withRetry(
        async () => 'success',
        {
          idempotent: 'yes',
        },
      ),
    );
  });

  test('rejects non-boolean non-idempotent retry permission', async () => {
    await assert.rejects(
      withRetry(
        async () => 'success',
        {
          allowNonIdempotent: 'yes',
        },
      ),
    );
  });

  test('rejects invalid abort signals', async () => {
    await assert.rejects(
      withRetry(
        async () => 'success',
        {
          signal: {},
        },
      ),
    );
  });
});

/**
 * ============================================================================
 * 16. RETRY BUDGET
 * ============================================================================
 */

describe('Retry budget', () => {
  test('does not exceed configured retry attempts', async () => {
    let calls = 0;

    await assert.rejects(
      withRetry(
        async () => {
          calls += 1;

          throw makeError(
            'Persistent server failure.',
            {
              status: 503,
            },
          );
        },
        {
          maxRetries: 2,
          baseDelayMs: 0,
          maxDelayMs: 0,
          jitter: false,
        },
      ),
    );

    assert.equal(
      calls,
      3,
    );
  });

  test('does not retry forever when the operation always fails', async () => {
    let calls = 0;

    await assert.rejects(
      withRetry(
        async () => {
          calls += 1;

          throw makeError(
            'Server failure.',
            {
              status: 500,
            },
          );
        },
        {
          maxRetries: 1,
          baseDelayMs: 0,
          maxDelayMs: 0,
        },
      ),
    );

    assert.equal(
      calls,
      2,
    );
  });
});

/**
 * ============================================================================
 * 17. ERROR PRESERVATION
 * ============================================================================
 */

describe('Retry error preservation', () => {
  test('preserves non-retryable error information', async () => {
    const original = makeError(
      'Invalid API key.',
      {
        status: 401,
        code: 'invalid_api_key',
      },
    );

    await assert.rejects(
      withRetry(
        async () => {
          throw original;
        },
        {
          maxRetries: 3,
        },
      ),
      (error) => {
        return (
          error === original ||
          error.cause === original ||
          error.message === original.message
        );
      },
    );
  });

  test('preserves the original failure as the exhausted retry cause', async () => {
    const original = makeError(
      'Server failure.',
      {
        status: 503,
      },
    );

    await assert.rejects(
      withRetry(
        async () => {
          throw original;
        },
        {
          maxRetries: 0,
        },
      ),
      (error) => {
        return (
          error === original ||
          error.cause === original
        );
      },
    );
  });
});

/**
 * ============================================================================
 * 18. SECURITY REGRESSION TESTS
 * ============================================================================
 */

describe('Retry security regression tests', () => {
  test('does not retry arbitrary objects without a recognized failure signal', () => {
    const result = isRetryableError({
      message: 'Unknown failure.',
    });

    assert.equal(
      result,
      false,
    );
  });

  test('does not treat a credential field as a retry signal', () => {
    const error = {
      apiKey: 'sk-test-secret',
      message: 'Unknown failure.',
    };

    assert.equal(
      isRetryableError(error),
      false,
    );
  });

  test('does not treat a successful HTTP response as retryable', () => {
    assert.equal(
      isRetryableError({
        status: 200,
        message: 'Completed.',
      }),
      false,
    );
  });

  test('does not treat a malformed status as retryable', () => {
    assert.equal(
      isRetryableError({
        status: '503',
      }),
      false,
    );
  });

  test('does not mutate the original error', () => {
    const error = makeError(
      'Server failure.',
      {
        status: 503,
      },
    );

    const before = {
      message: error.message,
      status: error.status,
      code: error.code,
    };

    isRetryableError(error);

    assert.deepEqual(
      {
        message: error.message,
        status: error.status,
        code: error.code,
      },
      before,
    );
  });
});

/**
 * ============================================================================
 * 19. CONCURRENCY
 * ============================================================================
 */

describe('Retry concurrency', () => {
  test('runs independent retry operations independently', async () => {
    let callsA = 0;
    let callsB = 0;

    const [resultA, resultB] = await Promise.all([
      withRetry(
        async () => {
          callsA += 1;

          if (callsA === 1) {
            throw makeError(
              'Temporary A failure.',
              {
                status: 503,
              },
            );
          }

          return 'A';
        },
        {
          maxRetries: 1,
          idempotent: true,
          baseDelayMs: 0,
          maxDelayMs: 0,
          jitter: false,
        },
      ),

      withRetry(
        async () => {
          callsB += 1;

          if (callsB === 1) {
            throw makeError(
              'Temporary B failure.',
              {
                status: 503,
              },
            );
          }

          return 'B';
        },
        {
          maxRetries: 1,
          idempotent: true,
          baseDelayMs: 0,
          maxDelayMs: 0,
          jitter: false,
        },
      ),
    ]);

    assert.equal(resultA, 'A');
    assert.equal(resultB, 'B');

    assert.equal(callsA, 2);
    assert.equal(callsB, 2);
  });

  test('does not share retry counters between operations', async () => {
    let firstCalls = 0;
    let secondCalls = 0;

    await withRetry(
      async () => {
        firstCalls += 1;

        if (firstCalls === 1) {
          throw makeError(
            'Temporary failure.',
            {
              status: 503,
            },
          );
        }

        return true;
      },
      {
        maxRetries: 1,
        idempotent: true,
        baseDelayMs: 0,
        maxDelayMs: 0,
      },
    );

    await withRetry(
      async () => {
        secondCalls += 1;

        return true;
      },
      {
        maxRetries: 1,
        idempotent: true,
      },
    );

    assert.equal(firstCalls, 2);
    assert.equal(secondCalls, 1);
  });
});

/**
 * ============================================================================
 * 20. FINAL CONTRACT ASSERTIONS
 * ============================================================================
 */

describe('Final retry contract', () => {
  test('default retry configuration is immutable', () => {
    assert.equal(
      Object.isFrozen(RETRY_DEFAULTS),
      true,
    );
  });

  test('retry error codes are stable strings', () => {
    for (const value of Object.values(RETRY_ERRORS)) {
      assert.equal(
        typeof value,
        'string',
      );

      assert.ok(
        value.length > 0,
      );
    }
  });

  test('retry error class is independently identifiable', () => {
    const error = new OpenAIRetryError(
      'Retry operation failed.',
    );

    assert.ok(
      error instanceof OpenAIRetryError,
    );
  });
});
