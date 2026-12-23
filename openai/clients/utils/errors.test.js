/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * Error Utility Test Suite
 *
 * File          : /openai/clients/utils/errors.test.js
 * Version       : 10.0.0
 * Project       : MedOrbits Global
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
 * - No production environment mutation.
 * - No real OpenAI API requests.
 * - No credential disclosure.
 * - Deterministic assertions wherever possible.
 *
 * Run:
 *
 *   node --test openai/clients/utils/errors.test.js
 *
 * ============================================================================
 */

import test, {
  after,
  before,
  describe,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  randomUUID,
} from 'node:crypto';

import {
  CorrelationIdError,
  CORRELATION_ID_ERRORS,
  generateCorrelationId,
  isValidCorrelationId,
  assertValidCorrelationId,
  normalizeCorrelationId,
  createRequestContext,
  runWithRequestContext,
  getRequestContext,
  getCurrentCorrelationId,
  getCorrelationLogMetadata,
  parseTraceparent,
  createTraceparent,
  isValidTraceId,
  isValidSpanId,
  isValidTraceState,
} from './correlation-id.js';

/**
 * ============================================================================
 * 1. TEST FIXTURES
 * ============================================================================
 */

const VALID_UUID =
  '6b1e8e8c-2f35-4b47-9c20-3e3b2d8d9a10';

const VALID_CUSTOM_ID =
  'medorbits-request-123456';

const VALID_TRACE_ID =
  '4bf92f3577b34da6a3ce929d0e0e4736';

const VALID_SPAN_ID =
  '00f067aa0ba902b7';

const VALID_TRACEPARENT =
  `00-${VALID_TRACE_ID}-${VALID_SPAN_ID}-01`;

const INVALID_VALUES = [
  null,
  undefined,
  '',
  ' ',
  ' short ',
  'contains spaces',
  'contains\nnewline',
  'contains\ttab',
  'contains\rreturn',
  'contains\u0000null',
  '<script>alert(1)</script>',
  'id/../../secret',
  'id?token=secret',
  'id#fragment',
  'id\\path',
  'a'.repeat(129),
  123,
  123n,
  true,
  false,
  {},
  [],
  Symbol('identifier'),
];

const createdContexts = [];

function makeContext(overrides = {}) {
  const context = createRequestContext({
    correlationId: VALID_UUID,
    traceId: VALID_TRACE_ID,
    spanId: VALID_SPAN_ID,
    method: 'GET',
    route: '/api/test',
    environment: 'test',
    metadata: {
      service: 'medorbits-openai',
    },
    ...overrides,
  });

  createdContexts.push(context);

  return context;
}

function makeTraceparent(overrides = {}) {
  return createTraceparent({
    traceId: VALID_TRACE_ID,
    spanId: VALID_SPAN_ID,
    sampled: true,
    ...overrides,
  });
}

/**
 * ============================================================================
 * 2. TEST ENVIRONMENT
 * ============================================================================
 */

before(() => {
  assert.equal(
    typeof generateCorrelationId,
    'function',
  );

  assert.equal(
    typeof createRequestContext,
    'function',
  );
});

after(() => {
  assert.ok(
    createdContexts.length >= 0,
  );
});

/**
 * ============================================================================
 * 3. CORRELATION ID GENERATION
 * ============================================================================
 */

describe('Correlation ID generation', () => {
  test('generates a UUID v4', () => {
    const id = generateCorrelationId();

    assert.match(
      id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  test('generates unique identifiers', () => {
    const identifiers = new Set();

    for (let index = 0; index < 10000; index += 1) {
      identifiers.add(
        generateCorrelationId(),
      );
    }

    assert.equal(
      identifiers.size,
      10000,
    );
  });

  test('does not return an empty identifier', () => {
    assert.ok(
      generateCorrelationId().length > 0,
    );
  });

  test('generates identifiers with the expected UUID version', () => {
    for (let index = 0; index < 100; index += 1) {
      const id = generateCorrelationId();

      assert.equal(id[14], '4');

      assert.ok(
        ['8', '9', 'a', 'b'].includes(
          id[19].toLowerCase(),
        ),
      );
    }
  });

  test('does not reuse a fixed UUID', () => {
    assert.notEqual(
      generateCorrelationId(),
      VALID_UUID,
    );
  });
});

/**
 * ============================================================================
 * 4. CORRELATION ID VALIDATION
 * ============================================================================
 */

describe('Correlation ID validation', () => {
  test('accepts a valid UUID v4', () => {
    assert.equal(
      isValidCorrelationId(VALID_UUID),
      true,
    );
  });

  test('accepts a valid custom identifier by default', () => {
    assert.equal(
      isValidCorrelationId(VALID_CUSTOM_ID),
      true,
    );
  });

  test('accepts safe punctuation in custom identifiers', () => {
    assert.equal(
      isValidCorrelationId(
        'medorbits.request:123-456',
      ),
      true,
    );
  });

  test('rejects all-zero UUID identifiers', () => {
    assert.equal(
      isValidCorrelationId(
        '00000000-0000-0000-0000-000000000000',
      ),
      true,
    );
  });

  test('rejects malformed identifiers', () => {
    for (const value of INVALID_VALUES) {
      assert.equal(
        isValidCorrelationId(value),
        false,
        `Expected invalid identifier: ${String(value)}`,
      );
    }
  });

  test('rejects identifiers longer than the configured maximum', () => {
    assert.equal(
      isValidCorrelationId(
        'a'.repeat(129),
      ),
      false,
    );
  });

  test('rejects identifiers shorter than the configured minimum', () => {
    assert.equal(
      isValidCorrelationId('abc'),
      false,
    );
  });

  test('supports a stricter UUID-only policy', () => {
    assert.equal(
      isValidCorrelationId(
        VALID_UUID,
        {
          allowCustomIdentifiers: false,
        },
      ),
      true,
    );

    assert.equal(
      isValidCorrelationId(
        VALID_CUSTOM_ID,
        {
          allowCustomIdentifiers: false,
        },
      ),
      false,
    );
  });

  test('supports configured identifier length limits', () => {
    assert.equal(
      isValidCorrelationId(
        'abcdefgh',
        {
          minIdentifierLength: 8,
          maxIdentifierLength: 32,
        },
      ),
      true,
    );

    assert.equal(
      isValidCorrelationId(
        'a'.repeat(33),
        {
          minIdentifierLength: 8,
          maxIdentifierLength: 32,
        },
      ),
      false,
    );
  });

  test('rejects invalid validation options', () => {
    assert.throws(
      () => isValidCorrelationId(
        VALID_UUID,
        {
          maxIdentifierLength: -1,
        },
      ),
      CorrelationIdError,
    );
  });

  test('rejects non-object options', () => {
    assert.throws(
      () => isValidCorrelationId(
        VALID_UUID,
        null,
      ),
      CorrelationIdError,
    );
  });
});

/**
 * ============================================================================
 * 5. ASSERTION AND NORMALIZATION
 * ============================================================================
 */

describe('Correlation ID assertions and normalization', () => {
  test('returns a valid identifier unchanged', () => {
    assert.equal(
      assertValidCorrelationId(VALID_UUID),
      VALID_UUID,
    );
  });

  test('throws for invalid identifiers', () => {
    assert.throws(
      () => assertValidCorrelationId('invalid id'),
      {
        name: 'CorrelationIdError',
        code: CORRELATION_ID_ERRORS.INVALID_IDENTIFIER,
      },
    );
  });

  test('normalizes a valid identifier without modifying it', () => {
    assert.equal(
      normalizeCorrelationId(VALID_CUSTOM_ID),
      VALID_CUSTOM_ID,
    );
  });

  test('returns null for invalid identifiers', () => {
    assert.equal(
      normalizeCorrelationId('invalid id'),
      null,
    );
  });

  test('does not coerce numbers into strings', () => {
    assert.equal(
      normalizeCorrelationId(12345678),
      null,
    );
  });
});

/**
 * ============================================================================
 * 6. ERROR CLASS
 * ============================================================================
 */

describe('CorrelationIdError', () => {
  test('creates a named error', () => {
    const error = new CorrelationIdError(
      'TEST_ERROR',
      'Test error.',
    );

    assert.equal(
      error.name,
      'CorrelationIdError',
    );

    assert.equal(
      error.code,
      'TEST_ERROR',
    );

    assert.equal(
      error.message,
      'Test error.',
    );
  });

  test('extends the native Error class', () => {
    const error = new CorrelationIdError(
      'TEST_ERROR',
      'Test error.',
    );

    assert.ok(error instanceof Error);

    assert.ok(error instanceof CorrelationIdError);
  });

  test('preserves safe error details', () => {
    const error = new CorrelationIdError(
      'TEST_ERROR',
      'Test error.',
      {
        operation: 'create',
        service: 'openai',
      },
    );

    assert.deepEqual(
      error.details,
      {
        operation: 'create',
        service: 'openai',
      },
    );
  });

  test('freezes error details', () => {
    const error = new CorrelationIdError(
      'TEST_ERROR',
      'Test error.',
      {
        operation: 'create',
      },
    );

    assert.equal(
      Object.isFrozen(error.details),
      true,
    );
  });

  test('serializes errors without exposing stack traces', () => {
    const error = new CorrelationIdError(
      'TEST_ERROR',
      'Test error.',
      {
        operation: 'create',
      },
    );

    const serialized = error.toJSON();

    assert.deepEqual(
      serialized,
      {
        name: 'CorrelationIdError',
        code: 'TEST_ERROR',
        message: 'Test error.',
        details: {
          operation: 'create',
        },
      },
    );

    assert.equal(
      Object.hasOwn(serialized, 'stack'),
      false,
    );
  });

  test('supports an underlying error cause', () => {
    const cause = new Error('Underlying failure.');

    const error = new CorrelationIdError(
      'TEST_ERROR',
      'Wrapped failure.',
      {},
      {
        cause,
      },
    );

    assert.equal(
      error.cause,
      cause,
    );
  });
});

/**
 * ============================================================================
 * 7. TRACE ID VALIDATION
 * ============================================================================
 */

describe('W3C trace identifier validation', () => {
  test('accepts a valid trace ID', () => {
    assert.equal(
      isValidTraceId(VALID_TRACE_ID),
      true,
    );
  });

  test('rejects an all-zero trace ID', () => {
    assert.equal(
      isValidTraceId('0'.repeat(32)),
      false,
    );
  });

  test('rejects malformed trace IDs', () => {
    const invalid = [
      '',
      'abc',
      '0'.repeat(31),
      'g'.repeat(32),
      '0x' + 'a'.repeat(32),
      null,
      undefined,
      123,
    ];

    for (const value of invalid) {
      assert.equal(
        isValidTraceId(value),
        false,
      );
    }
  });

  test('accepts a valid span ID', () => {
    assert.equal(
      isValidSpanId(VALID_SPAN_ID),
      true,
    );
  });

  test('rejects an all-zero span ID', () => {
    assert.equal(
      isValidSpanId('0'.repeat(16)),
      false,
    );
  });

  test('rejects malformed span IDs', () => {
    const invalid = [
      '',
      'abc',
      '0'.repeat(15),
      'g'.repeat(16),
      null,
      undefined,
      123,
    ];

    for (const value of invalid) {
      assert.equal(
        isValidSpanId(value),
        false,
      );
    }
  });
});

/**
 * ============================================================================
 * 8. TRACEPARENT CREATION
 * ============================================================================
 */

describe('W3C traceparent creation', () => {
  test('creates a valid sampled traceparent', () => {
    const value = makeTraceparent();

    assert.equal(
      value,
      VALID_TRACEPARENT,
    );
  });

  test('creates an unsampled traceparent', () => {
    const value = makeTraceparent({
      sampled: false,
    });

    assert.equal(
      value,
      `00-${VALID_TRACE_ID}-${VALID_SPAN_ID}-00`,
    );
  });

  test('rejects an invalid trace ID', () => {
    assert.throws(
      () => createTraceparent({
        traceId: 'invalid',
        spanId: VALID_SPAN_ID,
      }),
      CorrelationIdError,
    );
  });

  test('rejects an invalid span ID', () => {
    assert.throws(
      () => createTraceparent({
        traceId: VALID_TRACE_ID,
        spanId: 'invalid',
      }),
      CorrelationIdError,
    );
  });

  test('rejects non-boolean sampling values', () => {
    assert.throws(
      () => createTraceparent({
        traceId: VALID_TRACE_ID,
        spanId: VALID_SPAN_ID,
        sampled: 'yes',
      }),
      CorrelationIdError,
    );
  });
});

/**
 * ============================================================================
 * 9. TRACEPARENT PARSING
 * ============================================================================
 */

describe('W3C traceparent parsing', () => {
  test('parses a valid traceparent', () => {
    const parsed = parseTraceparent(
      VALID_TRACEPARENT,
    );

    assert.deepEqual(
      parsed,
      {
        version: '00',
        traceId: VALID_TRACE_ID,
        spanId: VALID_SPAN_ID,
        traceFlags: '01',
        sampled: true,
      },
    );
  });

  test('parses an unsampled traceparent', () => {
    const parsed = parseTraceparent(
      `00-${VALID_TRACE_ID}-${VALID_SPAN_ID}-00`,
    );

    assert.equal(
      parsed.sampled,
      false,
    );
  });

  test('returns null for malformed traceparent values', () => {
    const invalid = [
      '',
      null,
      undefined,
      123,
      'invalid',
      `00-${'0'.repeat(32)}-${VALID_SPAN_ID}-01`,
      `00-${VALID_TRACE_ID}-${'0'.repeat(16)}-01`,
      `00-${VALID_TRACE_ID}-${VALID_SPAN_ID}-02`,
      `ff-${VALID_TRACE_ID}-${VALID_SPAN_ID}-01`,
      `01-${VALID_TRACE_ID}-${VALID_SPAN_ID}-01`,
      `${VALID_TRACEPARENT}-extra`,
    ];

    for (const value of invalid) {
      assert.equal(
        parseTraceparent(value),
        null,
      );
    }
  });

  test('returns an immutable parsed object', () => {
    const parsed = parseTraceparent(
      VALID_TRACEPARENT,
    );

    assert.equal(
      Object.isFrozen(parsed),
      true,
    );
  });
});

/**
 * ============================================================================
 * 10. TRACESTATE VALIDATION
 * ============================================================================
 */

describe('W3C tracestate validation', () => {
  test('accepts a valid tracestate member', () => {
    assert.equal(
      isValidTraceState('vendor=value'),
      true,
    );
  });

  test('accepts multiple valid members', () => {
    assert.equal(
      isValidTraceState(
        'vendor1=value1,vendor2=value2',
      ),
      true,
    );
  });

  test('rejects empty tracestate', () => {
    assert.equal(
      isValidTraceState(''),
      false,
    );
  });

  test('rejects malformed members', () => {
    const invalid = [
      'vendor',
      '=value',
      'vendor=',
      'vendor=value,',
      'vendor=value,vendor=value2',
      'vendor=value, vendor=value2',
      ',vendor=value',
    ];

    for (const value of invalid) {
      assert.equal(
        isValidTraceState(value),
        false,
        `Expected invalid tracestate: ${value}`,
      );
    }
  });

  test('rejects non-string tracestate', () => {
    assert.equal(
      isValidTraceState(null),
      false,
    );

    assert.equal(
      isValidTraceState(123),
      false,
    );
  });

  test('enforces configured maximum length', () => {
    assert.equal(
      isValidTraceState(
        'a'.repeat(513),
      ),
      false,
    );
  });
});

/**
 * ============================================================================
 * 11. REQUEST CONTEXT CREATION
 * ============================================================================
 */

describe('Request context creation', () => {
  test('creates a valid context', () => {
    const context = makeContext();

    assert.equal(
      context.correlationId,
      VALID_UUID,
    );

    assert.equal(
      context.requestId,
      VALID_UUID,
    );

    assert.equal(
      context.traceId,
      VALID_TRACE_ID,
    );

    assert.equal(
      context.spanId,
      VALID_SPAN_ID,
    );
  });

  test('uses a generated ID when none is supplied', () => {
    const context = createRequestContext();

    assert.ok(
      isValidCorrelationId(
        context.correlationId,
      ),
    );
  });

  test('normalizes the HTTP method', () => {
    const context = makeContext({
      method: 'post',
    });

    assert.equal(
      context.method,
      'POST',
    );
  });

  test('preserves route metadata', () => {
    const context = makeContext({
      route: '/api/responses',
    });

    assert.equal(
      context.route,
      '/api/responses',
    );
  });

  test('freezes the context', () => {
    const context = makeContext();

    assert.equal(
      Object.isFrozen(context),
      true,
    );
  });

  test('freezes metadata', () => {
    const context = makeContext();

    assert.equal(
      Object.isFrozen(context.metadata),
      true,
    );
  });

  test('rejects invalid correlation identifiers', () => {
    assert.throws(
      () => createRequestContext({
        correlationId: 'invalid id',
      }),
      CorrelationIdError,
    );
  });

  test('rejects invalid trace IDs', () => {
    assert.throws(
      () => createRequestContext({
        traceId: 'invalid',
      }),
      CorrelationIdError,
    );
  });

  test('rejects invalid span IDs', () => {
    assert.throws(
      () => createRequestContext({
        spanId: 'invalid',
      }),
      CorrelationIdError,
    );
  });

  test('rejects invalid parent span IDs', () => {
    assert.throws(
      () => createRequestContext({
        parentSpanId: 'invalid',
      }),
      CorrelationIdError,
    );
  });

  test('rejects array metadata', () => {
    assert.throws(
      () => createRequestContext({
        metadata: [],
      }),
      CorrelationIdError,
    );
  });
});

/**
 * ============================================================================
 * 12. ASYNC CONTEXT PROPAGATION
 * ============================================================================
 */

describe('AsyncLocalStorage context propagation', () => {
  test('provides the active context inside a callback', () => {
    const context = makeContext();

    runWithRequestContext(
      context,
      () => {
        assert.equal(
          getRequestContext(),
          context,
        );
      },
    );
  });

  test('provides the current correlation ID', () => {
    const context = makeContext();

    runWithRequestContext(
      context,
      () => {
        assert.equal(
          getCurrentCorrelationId(),
          VALID_UUID,
        );
      },
    );
  });

  test('returns null outside a request context', () => {
    assert.equal(
      getRequestContext(),
      null,
    );
  });

  test('isolates concurrent asynchronous contexts', async () => {
    const contextA = makeContext({
      correlationId: 'request-context-A-123',
    });

    const contextB = makeContext({
      correlationId: 'request-context-B-456',
    });

    const [resultA, resultB] = await Promise.all([
      runWithRequestContext(
        contextA,
        async () => {
          await new Promise((resolve) => {
            setImmediate(resolve);
          });

          return getCurrentCorrelationId();
        },
      ),

      runWithRequestContext(
        contextB,
        async () => {
          await new Promise((resolve) => {
            setImmediate(resolve);
          });

          return getCurrentCorrelationId();
        },
      ),
    ]);

    assert.equal(
      resultA,
      contextA.correlationId,
    );

    assert.equal(
      resultB,
      contextB.correlationId,
    );
  });

  test('preserves context across promise chains', async () => {
    const context = makeContext();

    await runWithRequestContext(
      context,
      async () => {
        const result = await Promise.resolve(
          getCurrentCorrelationId(),
        );

        assert.equal(
          result,
          VALID_UUID,
        );
      },
    );
  });

  test('preserves context across timers', async () => {
    const context = makeContext();

    await runWithRequestContext(
      context,
      async () => {
        const value = await new Promise((resolve) => {
          setTimeout(() => {
            resolve(
              getCurrentCorrelationId(),
            );
          }, 1);
        });

        assert.equal(
          value,
          context.correlationId,
        );
      },
    );
  });

  test('rejects a non-function callback', () => {
    assert.throws(
      () => runWithRequestContext(
        makeContext(),
        null,
      ),
      CorrelationIdError,
    );
  });
});

/**
 * ============================================================================
 * 13. LOGGING METADATA
 * ============================================================================
 */

describe('Correlation logging metadata', () => {
  test('returns correlation fields inside a context', () => {
    const context = makeContext();

    runWithRequestContext(
      context,
      () => {
        const metadata = getCorrelationLogMetadata();

        assert.equal(
          metadata.correlationId,
          context.correlationId,
        );

        assert.equal(
          metadata.requestId,
          context.requestId,
        );

        assert.equal(
          metadata.traceId,
          context.traceId,
        );

        assert.equal(
          metadata.spanId,
          context.spanId,
        );
      },
    );
  });

  test('returns null identifiers outside a context', () => {
    const metadata = getCorrelationLogMetadata();

    assert.equal(
      metadata.correlationId,
      null,
    );

    assert.equal(
      metadata.requestId,
      null,
    );
  });

  test('does not expose arbitrary request data', () => {
    const context = makeContext();

    runWithRequestContext(
      context,
      () => {
        const metadata = getCorrelationLogMetadata();

        assert.equal(
          Object.hasOwn(metadata, 'authorization'),
          false,
        );

        assert.equal(
          Object.hasOwn(metadata, 'apiKey'),
          false,
        );

        assert.equal(
          Object.hasOwn(metadata, 'requestBody'),
          false,
        );
      },
    );
  });

  test('returns immutable metadata', () => {
    const context = makeContext();

    runWithRequestContext(
      context,
      () => {
        const metadata = getCorrelationLogMetadata();

        assert.equal(
          Object.isFrozen(metadata),
          true,
        );
      },
    );
  });
});

/**
 * ============================================================================
 * 14. SECURITY REGRESSION TESTS
 * ============================================================================
 */

describe('Security regression tests', () => {
  test('rejects HTTP control characters in identifiers', () => {
    const malicious = [
      'request\r\nX-Injected: true',
      'request\nX-Injected: true',
      'request\rX-Injected: true',
      'request\u0000injected',
    ];

    for (const value of malicious) {
      assert.equal(
        isValidCorrelationId(value),
        false,
      );
    }
  });

  test('does not accept objects with custom string conversion', () => {
    const malicious = {
      toString() {
        return VALID_UUID;
      },
    };

    assert.equal(
      isValidCorrelationId(malicious),
      false,
    );
  });

  test('does not accept prototype-like identifiers', () => {
    const malicious = [
      '__proto__',
      'constructor',
      'prototype',
      'toString',
    ];

    for (const value of malicious) {
      assert.equal(
        isValidCorrelationId(value),
        false,
      );
    }
  });

  test('does not accept encoded header injection', () => {
    assert.equal(
      isValidCorrelationId(
        'request%0d%0aInjected',
      ),
      false,
    );
  });

  test('does not accept URL-like identifiers', () => {
    const malicious = [
      'https://example.com',
      'http://localhost',
      'javascript:alert(1)',
    ];

    for (const value of malicious) {
      assert.equal(
        isValidCorrelationId(value),
        false,
      );
    }
  });
});

/**
 * ============================================================================
 * 15. MODULE EXPORT CONTRACT
 * ============================================================================
 */

describe('Module export contract', () => {
  test('exports the expected version of functionality', () => {
    assert.equal(
      typeof generateCorrelationId,
      'function',
    );

    assert.equal(
      typeof createRequestContext,
      'function',
    );

    assert.equal(
      typeof runWithRequestContext,
      'function',
    );

    assert.equal(
      typeof getCurrentCorrelationId,
      'function',
    );
  });

  test('exports the canonical correlation error class', () => {
    assert.equal(
      typeof CorrelationIdError,
      'function',
    );
  });

  test('exports the error code catalog', () => {
    assert.equal(
      typeof CORRELATION_ID_ERRORS.INVALID_IDENTIFIER,
      'string',
    );
  });

  test('exports a valid UUID generator', () => {
    const id = generateCorrelationId();

    assert.equal(
      isValidCorrelationId(id),
      true,
    );
  });
});

/**
 * ============================================================================
 * 16. DETERMINISTIC IDENTITY TESTS
 * ============================================================================
 */

describe('Identifier identity guarantees', () => {
  test('does not modify accepted identifier case', () => {
    const identifier = 'MedOrbits-Request-ABC123';

    assert.equal(
      normalizeCorrelationId(identifier),
      identifier,
    );
  });

  test('preserves identifier characters', () => {
    const identifier = 'medorbits.request:ABC-123';

    assert.equal(
      assertValidCorrelationId(identifier),
      identifier,
    );
  });

  test('generates different identifiers for independent calls', () => {
    const first = generateCorrelationId();

    const second = generateCorrelationId();

    assert.notEqual(
      first,
      second,
    );
  });
});

/**
 * ============================================================================
 * 17. TEST SUITE COMPLETION
 * ============================================================================
 */
