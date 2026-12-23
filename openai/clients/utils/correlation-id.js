/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * Correlation ID and Request Context Utility
 *
 * File          : /openai/clients/utils/correlation-id.js
 * Version       : 10.0.0
 * Project       : MedOrbits Global
 * Project Ver   : 3.2.3
 * Runtime       : Node.js >= 22.19.0
 * Module        : ECMAScript Module
 * Policy        : MO-OPENAI-CLIENTS-001
 * Classification: Internal Infrastructure Utility
 * Status        : Active
 *
 * ============================================================================
 * 1. PURPOSE
 * ============================================================================
 *
 * Provides a centralized correlation identifier and request-context
 * management system for MedOrbits OpenAI integrations.
 *
 * Responsibilities:
 *
 * - Generate cryptographically secure correlation identifiers.
 * - Validate externally supplied correlation identifiers.
 * - Prevent request-header injection.
 * - Prevent identifier spoofing by default.
 * - Propagate identifiers across asynchronous operations.
 * - Maintain isolated asynchronous request contexts.
 * - Integrate with Express-compatible middleware.
 * - Support distributed tracing identifiers.
 * - Preserve upstream correlation information safely.
 * - Provide safe structured logging metadata.
 * - Support nested asynchronous operations.
 * - Support explicit context propagation.
 * - Provide immutable context snapshots.
 * - Avoid dependencies on Express or OpenAI SDK.
 *
 * ============================================================================
 * 2. SECURITY POLICY
 * ============================================================================
 *
 * - Never use Math.random() for security-sensitive identifiers.
 * - Never trust arbitrary incoming request IDs.
 * - Never accept control characters in identifiers.
 * - Never allow arbitrary objects as identifiers.
 * - Never expose credentials through request context.
 * - Never store request bodies in asynchronous context.
 * - Never store authorization headers in asynchronous context.
 * - Never mutate a parent asynchronous context.
 * - Never overwrite an existing valid correlation ID silently.
 * - Never use a correlation ID as an authentication credential.
 *
 * ============================================================================
 * 3. ARCHITECTURE
 * ============================================================================
 *
 * Incoming Request
 *       |
 *       v
 * Correlation ID Middleware
 *       |
 *       v
 * Validate Incoming Identifier
 *       |
 *       +-----------------------------+
 *       |                             |
 *       v                             v
 * Trusted Identifier          Generate UUID
 *       |                             |
 *       +--------------+--------------+
 *                      |
 *                      v
 *             Request Context
 *                      |
 *                      v
 *               AsyncLocalStorage
 *                      |
 *          +-----------+-----------+
 *          |           |           |
 *          v           v           v
 *        API        Adapter      Logger
 *          |           |           |
 *          +-----------+-----------+
 *                      |
 *                      v
 *             Correlated Operations
 *
 * ============================================================================
 * 4. IDENTIFIER FORMAT
 * ============================================================================
 *
 * Default correlation ID:
 *
 *   UUID v4
 *
 * Example:
 *
 *   6b1e8e8c-2f35-4b47-9c20-3e3b2d8d9a10
 *
 * Supported identifier types:
 *
 * - Internally generated UUID v4.
 * - Validated application correlation identifiers.
 * - Validated distributed trace identifiers.
 *
 * W3C trace identifiers are handled separately from request correlation IDs.
 *
 * ============================================================================
 */

import {
  randomUUID,
  randomBytes,
} from 'node:crypto';

import {
  AsyncLocalStorage,
} from 'node:async_hooks';

/**
 * ============================================================================
 * 5. VERSION AND DEFAULTS
 * ============================================================================
 */

export const CORRELATION_ID_VERSION = '10.0.0';

export const CORRELATION_ID_DEFAULTS = Object.freeze({
  headerName: 'X-Request-ID',

  correlationHeaderName: 'X-Correlation-ID',

  traceHeaderName: 'traceparent',

  spanHeaderName: 'tracestate',

  trustIncomingRequestId: false,

  trustIncomingCorrelationId: false,

  trustIncomingTraceparent: false,

  allowCustomIdentifiers: true,

  allowUUIDOnly: false,

  maxIdentifierLength: 128,

  minIdentifierLength: 8,

  maxTraceStateLength: 512,

  includeResponseHeader: true,

  overwriteResponseHeader: true,

  generateTraceId: true,

  generateSpanId: true,

  includeTraceMetadata: true,

  includeTimestamp: true,

  includeEnvironment: false,

  contextName: 'medorbits-openai',

  environment: process.env.NODE_ENV ?? 'production',
});

/**
 * ============================================================================
 * 6. ERROR CODES
 * ============================================================================
 */

export const CORRELATION_ID_ERRORS = Object.freeze({
  INVALID_IDENTIFIER: 'CORRELATION_INVALID_IDENTIFIER',

  INVALID_OPTIONS: 'CORRELATION_INVALID_OPTIONS',

  INVALID_CONTEXT: 'CORRELATION_INVALID_CONTEXT',

  INVALID_TRACEPARENT: 'CORRELATION_INVALID_TRACEPARENT',

  INVALID_TRACESTATE: 'CORRELATION_INVALID_TRACESTATE',

  CONTEXT_UNAVAILABLE: 'CORRELATION_CONTEXT_UNAVAILABLE',

  CONTEXT_CONFLICT: 'CORRELATION_CONTEXT_CONFLICT',

  HEADER_UNAVAILABLE: 'CORRELATION_HEADER_UNAVAILABLE',

  MIDDLEWARE_ERROR: 'CORRELATION_MIDDLEWARE_ERROR',
});

/**
 * ============================================================================
 * 7. ERROR CLASS
 * ============================================================================
 */

export class CorrelationIdError extends Error {
  constructor(
    code,
    message,
    details = {},
    options = {},
  ) {
    super(message, options);

    this.name = 'CorrelationIdError';

    this.code = code;

    this.details = Object.freeze({
      ...details,
    });

    Error.captureStackTrace?.(
      this,
      CorrelationIdError,
    );
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      details: this.details,
    };
  }
}

/**
 * ============================================================================
 * 8. INTERNAL STATE
 * ============================================================================
 */

const requestContextStorage = new AsyncLocalStorage();

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SAFE_IDENTIFIER_PATTERN =
  /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;

const TRACE_ID_PATTERN =
  /^[0-9a-f]{32}$/i;

const SPAN_ID_PATTERN =
  /^[0-9a-f]{16}$/i;

const TRACEPARENT_PATTERN =
  /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i;

const RESERVED_TRACE_VERSION = 'ff';

const RESERVED_TRACE_FLAGS = new Set([
  '00',
  '01',
]);

/**
 * ============================================================================
 * 9. GENERAL VALIDATION
 * ============================================================================
 */

function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function assertPlainObject(value, name) {
  if (!isPlainObject(value)) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_OPTIONS,
      `${name} must be a plain object.`,
    );
  }
}

function validateBoolean(value, name) {
  if (typeof value !== 'boolean') {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_OPTIONS,
      `${name} must be a boolean.`,
    );
  }

  return value;
}

function validateInteger(
  value,
  name,
  minimum,
  maximum,
) {
  if (
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_OPTIONS,
      `${name} must be an integer between ${minimum} and ${maximum}.`,
    );
  }

  return value;
}

function validateHeaderName(value, name) {
  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9-]{1,64}$/.test(value)
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_OPTIONS,
      `${name} must be a valid HTTP header name.`,
    );
  }

  return value;
}

/**
 * ============================================================================
 * 10. CONFIGURATION NORMALIZATION
 * ============================================================================
 */

function normalizeOptions(options = {}) {
  assertPlainObject(options, 'options');

  const config = {
    ...CORRELATION_ID_DEFAULTS,
    ...options,
  };

  config.headerName = validateHeaderName(
    config.headerName,
    'headerName',
  );

  config.correlationHeaderName = validateHeaderName(
    config.correlationHeaderName,
    'correlationHeaderName',
  );

  config.traceHeaderName = validateHeaderName(
    config.traceHeaderName,
    'traceHeaderName',
  );

  config.spanHeaderName = validateHeaderName(
    config.spanHeaderName,
    'spanHeaderName',
  );

  validateInteger(
    config.minIdentifierLength,
    'minIdentifierLength',
    1,
    128,
  );

  validateInteger(
    config.maxIdentifierLength,
    'maxIdentifierLength',
    config.minIdentifierLength,
    128,
  );

  validateInteger(
    config.maxTraceStateLength,
    'maxTraceStateLength',
    1,
    512,
  );

  for (const key of [
    'trustIncomingRequestId',
    'trustIncomingCorrelationId',
    'trustIncomingTraceparent',
    'allowCustomIdentifiers',
    'allowUUIDOnly',
    'includeResponseHeader',
    'overwriteResponseHeader',
    'generateTraceId',
    'generateSpanId',
    'includeTraceMetadata',
    'includeTimestamp',
    'includeEnvironment',
  ]) {
    validateBoolean(config[key], key);
  }

  if (
    typeof config.contextName !== 'string' ||
    config.contextName.trim().length === 0 ||
    config.contextName.length > 128
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_OPTIONS,
      'contextName must be a non-empty string.',
    );
  }

  if (
    typeof config.environment !== 'string' ||
    config.environment.trim().length === 0
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_OPTIONS,
      'environment must be a non-empty string.',
    );
  }

  return Object.freeze(config);
}

/**
 * ============================================================================
 * 11. CORRELATION ID GENERATION
 * ============================================================================
 */

/**
 * Generates a cryptographically secure UUID v4.
 *
 * Node.js crypto.randomUUID() uses a cryptographically secure
 * pseudorandom number generator.
 */
export function generateCorrelationId() {
  return randomUUID();
}

/**
 * Generates a high-entropy opaque identifier.
 *
 * This is useful for systems that require an identifier which
 * does not reveal the UUID format.
 */
export function generateOpaqueCorrelationId(bytes = 24) {
  validateInteger(
    bytes,
    'bytes',
    16,
    64,
  );

  return randomBytes(bytes).toString('base64url');
}

/**
 * Generates a W3C-compatible trace ID.
 *
 * A trace ID must contain exactly 32 hexadecimal characters
 * and must not be all zeroes.
 */
export function generateTraceId() {
  return randomBytes(16).toString('hex');
}

/**
 * Generates a W3C-compatible span ID.
 *
 * A span ID must contain exactly 16 hexadecimal characters
 * and must not be all zeroes.
 */
export function generateSpanId() {
  return randomBytes(8).toString('hex');
}

/**
 * ============================================================================
 * 12. CORRELATION ID VALIDATION
 * ============================================================================
 */

/**
 * Validates an identifier without modifying it.
 */
export function isValidCorrelationId(
  value,
  options = {},
) {
  const config = normalizeOptions(options);

  if (
    typeof value !== 'string' ||
    value.length < config.minIdentifierLength ||
    value.length > config.maxIdentifierLength
  ) {
    return false;
  }

  if (
    value.trim() !== value ||
    /[\u0000-\u0020\u007f]/.test(value)
  ) {
    return false;
  }

  if (!SAFE_IDENTIFIER_PATTERN.test(value)) {
    return false;
  }

  if (UUID_V4_PATTERN.test(value)) {
    return true;
  }

  if (!config.allowCustomIdentifiers) {
    return false;
  }

  if (config.allowUUIDOnly) {
    return false;
  }

  return true;
}

/**
 * Throws when the supplied identifier is invalid.
 */
export function assertValidCorrelationId(
  value,
  options = {},
) {
  if (!isValidCorrelationId(value, options)) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_IDENTIFIER,
      'The supplied correlation identifier is invalid.',
    );
  }

  return value;
}

/**
 * Validates an incoming identifier and returns null if invalid.
 */
export function normalizeCorrelationId(
  value,
  options = {},
) {
  if (!isValidCorrelationId(value, options)) {
    return null;
  }

  return value;
}

/**
 * ============================================================================
 * 13. W3C TRACE CONTEXT
 * ============================================================================
 */

/**
 * Validates a trace ID.
 */
export function isValidTraceId(value) {
  return (
    typeof value === 'string' &&
    TRACE_ID_PATTERN.test(value) &&
    !/^0+$/.test(value)
  );
}

/**
 * Validates a span ID.
 */
export function isValidSpanId(value) {
  return (
    typeof value === 'string' &&
    SPAN_ID_PATTERN.test(value) &&
    !/^0+$/.test(value)
  );
}

/**
 * Parses a W3C traceparent value.
 *
 * Version 00 is supported.
 * Future versions are rejected until their extended fields
 * are explicitly implemented.
 */
export function parseTraceparent(value) {
  if (
    typeof value !== 'string' ||
    value.length !== 55
  ) {
    return null;
  }

  const match = TRACEPARENT_PATTERN.exec(value);

  if (!match) {
    return null;
  }

  const [
    ,
    version,
    traceId,
    spanId,
    flags,
  ] = match;

  if (
    version !== '00' ||
    version === RESERVED_TRACE_VERSION ||
    !isValidTraceId(traceId) ||
    !isValidSpanId(spanId) ||
    !RESERVED_TRACE_FLAGS.has(flags.toLowerCase())
  ) {
    return null;
  }

  return Object.freeze({
    version: version.toLowerCase(),
    traceId: traceId.toLowerCase(),
    spanId: spanId.toLowerCase(),
    traceFlags: flags.toLowerCase(),
    sampled: (parseInt(flags, 16) & 1) === 1,
  });
}

/**
 * Creates a W3C traceparent header value.
 */
export function createTraceparent({
  traceId = generateTraceId(),
  spanId = generateSpanId(),
  sampled = false,
} = {}) {
  if (!isValidTraceId(traceId)) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_TRACEPARENT,
      'traceId is invalid.',
    );
  }

  if (!isValidSpanId(spanId)) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_TRACEPARENT,
      'spanId is invalid.',
    );
  }

  validateBoolean(sampled, 'sampled');

  const flags = sampled ? '01' : '00';

  return `00-${traceId}-${spanId}-${flags}`;
}

/**
 * ============================================================================
 * 14. TRACE STATE VALIDATION
 * ============================================================================
 */

/**
 * Validates W3C tracestate syntax conservatively.
 *
 * The implementation rejects malformed members and duplicate keys.
 */
export function isValidTraceState(
  value,
  options = {},
) {
  const config = normalizeOptions(options);

  if (typeof value !== 'string') {
    return false;
  }

  if (
    value.length === 0 ||
    value.length > config.maxTraceStateLength
  ) {
    return false;
  }

  const members = value.split(',');

  if (members.length > 32) {
    return false;
  }

  const keys = new Set();

  for (const member of members) {
    const normalized = member.trim();

    const separator = normalized.indexOf('=');

    if (
      separator <= 0 ||
      separator === normalized.length - 1
    ) {
      return false;
    }

    const key = normalized.slice(0, separator);
    const stateValue = normalized.slice(separator + 1);

    if (
      !/^[a-z0-9][a-z0-9_\-*\/]{0,255}$/.test(key) ||
      !/^[\x20-\x7e]{1,256}$/.test(stateValue) ||
      /[,=]/.test(stateValue)
    ) {
      return false;
    }

    if (keys.has(key)) {
      return false;
    }

    keys.add(key);
  }

  return true;
}

/**
 * ============================================================================
 * 15. HEADER ACCESS
 * ============================================================================
 */

function readHeader(req, headerName) {
  if (!req || typeof req !== 'object') {
    return undefined;
  }

  const headers = req.headers;

  if (!headers || typeof headers !== 'object') {
    return undefined;
  }

  const normalized = headerName.toLowerCase();

  const value =
    headers[normalized] ??
    headers[headerName];

  if (Array.isArray(value)) {
    return value.length === 1
      ? value[0]
      : undefined;
  }

  return value;
}

function writeHeader(res, headerName, value) {
  if (
    !res ||
    res.headersSent ||
    typeof res.setHeader !== 'function'
  ) {
    return false;
  }

  res.setHeader(
    headerName,
    value,
  );

  return true;
}

/**
 * ============================================================================
 * 16. REQUEST IDENTIFIER RESOLUTION
 * ============================================================================
 */

/**
 * Resolves a correlation ID using the following precedence:
 *
 * 1. Existing trusted request context.
 * 2. Existing validated req.id.
 * 3. Existing validated req.requestId.
 * 4. Trusted incoming X-Correlation-ID.
 * 5. Trusted incoming X-Request-ID.
 * 6. Newly generated UUID.
 *
 * Incoming identifiers are ignored by default.
 */
export function getCorrelationId(
  req,
  options = {},
) {
  const config = normalizeOptions(options);

  const existingContextId =
    req?.context?.correlationId;

  if (
    isValidCorrelationId(
      existingContextId,
      config,
    )
  ) {
    return existingContextId;
  }

  if (
    isValidCorrelationId(
      req?.correlationId,
      config,
    )
  ) {
    return req.correlationId;
  }

  if (
    isValidCorrelationId(
      req?.requestId,
      config,
    )
  ) {
    return req.requestId;
  }

  if (
    isValidCorrelationId(
      req?.id,
      config,
    )
  ) {
    return req.id;
  }

  if (config.trustIncomingCorrelationId) {
    const incoming = readHeader(
      req,
      config.correlationHeaderName,
    );

    const normalized = normalizeCorrelationId(
      incoming,
      config,
    );

    if (normalized) {
      return normalized;
    }
  }

  if (config.trustIncomingRequestId) {
    const incoming = readHeader(
      req,
      config.headerName,
    );

    const normalized = normalizeCorrelationId(
      incoming,
      config,
    );

    if (normalized) {
      return normalized;
    }
  }

  return generateCorrelationId();
}

/**
 * ============================================================================
 * 17. TRACE CONTEXT RESOLUTION
 * ============================================================================
 */

function resolveTraceContext(req, config) {
  if (!config.generateTraceId) {
    return null;
  }

  let parsed = null;

  if (config.trustIncomingTraceparent) {
    const incoming = readHeader(
      req,
      config.traceHeaderName,
    );

    parsed = parseTraceparent(incoming);
  }

  const traceId = parsed?.traceId ??
    generateTraceId();

  const spanId = config.generateSpanId
    ? generateSpanId()
    : parsed?.spanId ?? generateSpanId();

  return Object.freeze({
    traceId,
    spanId,
    traceFlags: parsed?.traceFlags ?? '00',
    sampled: parsed?.sampled ?? false,
    parentSpanId: parsed?.spanId ?? null,
  });
}

/**
 * ============================================================================
 * 18. CONTEXT CREATION
 * ============================================================================
 */

/**
 * Creates an immutable request context.
 *
 * Only approved operational metadata is stored.
 */
export function createRequestContext({
  correlationId,
  requestId,
  traceId,
  spanId,
  traceFlags = '00',
  parentSpanId = null,
  method = null,
  route = null,
  environment,
  metadata = {},
} = {}) {
  const resolvedCorrelationId =
    correlationId ??
    requestId ??
    generateCorrelationId();

  assertValidCorrelationId(
    resolvedCorrelationId,
  );

  if (
    traceId !== undefined &&
    !isValidTraceId(traceId)
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_CONTEXT,
      'The request context contains an invalid trace ID.',
    );
  }

  if (
    spanId !== undefined &&
    !isValidSpanId(spanId)
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_CONTEXT,
      'The request context contains an invalid span ID.',
    );
  }

  if (
    parentSpanId !== null &&
    !isValidSpanId(parentSpanId)
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_CONTEXT,
      'The request context contains an invalid parent span ID.',
    );
  }

  if (
    typeof traceFlags !== 'string' ||
    !/^[0-9a-f]{2}$/i.test(traceFlags)
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_CONTEXT,
      'The request context contains invalid trace flags.',
    );
  }

  assertPlainObject(
    metadata,
    'metadata',
  );

  const context = {
    contextName: CORRELATION_ID_DEFAULTS.contextName,

    correlationId: resolvedCorrelationId,

    requestId: resolvedCorrelationId,

    traceId: traceId ?? null,

    spanId: spanId ?? null,

    parentSpanId,

    traceFlags: traceFlags.toLowerCase(),

    method: typeof method === 'string'
      ? method.toUpperCase().slice(0, 16)
      : null,

    route: typeof route === 'string'
      ? route.slice(0, 256)
      : null,

    environment: typeof environment === 'string'
      ? environment.slice(0, 64)
      : null,

    metadata: Object.freeze({
      ...metadata,
    }),

    createdAt: new Date().toISOString(),
  };

  return Object.freeze(context);
}

/**
 * ============================================================================
 * 19. REQUEST CONTEXT ACCESS
 * ============================================================================
 */

/**
 * Returns the current asynchronous request context.
 */
export function getRequestContext() {
  return requestContextStorage.getStore() ?? null;
}

/**
 * Returns the current correlation ID.
 */
export function getCurrentCorrelationId() {
  return getRequestContext()?.correlationId ?? null;
}

/**
 * Returns the current request ID.
 */
export function getCurrentRequestId() {
  return getRequestContext()?.requestId ?? null;
}

/**
 * Returns the current trace ID.
 */
export function getCurrentTraceId() {
  return getRequestContext()?.traceId ?? null;
}

/**
 * Returns the current span ID.
 */
export function getCurrentSpanId() {
  return getRequestContext()?.spanId ?? null;
}

/**
 * ============================================================================
 * 20. ASYNCHRONOUS CONTEXT EXECUTION
 * ============================================================================
 */

/**
 * Runs a callback inside an isolated request context.
 *
 * Context automatically propagates through supported asynchronous
 * Node.js operations initiated inside the callback.
 */
export function runWithRequestContext(
  context,
  callback,
) {
  assertPlainObject(
    context,
    'context',
  );

  if (typeof callback !== 'function') {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_CONTEXT,
      'callback must be a function.',
    );
  }

  const normalizedContext = Object.isFrozen(context)
    ? context
    : createRequestContext(context);

  return requestContextStorage.run(
    normalizedContext,
    callback,
  );
}

/**
 * Runs a callback using a child context.
 *
 * The parent context remains unchanged.
 */
export function runWithChildContext(
  overrides = {},
  callback,
) {
  assertPlainObject(
    overrides,
    'overrides',
  );

  if (typeof callback !== 'function') {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_CONTEXT,
      'callback must be a function.',
    );
  }

  const parent = getRequestContext();

  if (!parent) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.CONTEXT_UNAVAILABLE,
      'A parent request context is required.',
    );
  }

  const child = createRequestContext({
    ...parent,
    ...overrides,

    correlationId: parent.correlationId,

    requestId: parent.requestId,

    traceId: parent.traceId,

    parentSpanId: parent.spanId,

    spanId: generateSpanId(),

    metadata: {
      ...parent.metadata,
      ...overrides.metadata,
    },
  });

  return runWithRequestContext(
    child,
    callback,
  );
}

/**
 * ============================================================================
 * 21. CONTEXT SNAPSHOTS
 * ============================================================================
 */

/**
 * Returns a safe immutable snapshot of the active context.
 */
export function getRequestContextSnapshot() {
  const context = getRequestContext();

  if (!context) {
    return null;
  }

  return Object.freeze({
    contextName: context.contextName,
    correlationId: context.correlationId,
    requestId: context.requestId,
    traceId: context.traceId,
    spanId: context.spanId,
    parentSpanId: context.parentSpanId,
    traceFlags: context.traceFlags,
    method: context.method,
    route: context.route,
    environment: context.environment,
    createdAt: context.createdAt,
  });
}

/**
 * ============================================================================
 * 22. STRUCTURED LOGGING METADATA
 * ============================================================================
 */

/**
 * Returns a safe metadata object for application logs.
 *
 * Does not return request data, authorization information,
 * credentials or model input.
 */
export function getCorrelationLogMetadata() {
  const context = getRequestContext();

  if (!context) {
    return Object.freeze({
      correlationId: null,
      requestId: null,
      traceId: null,
      spanId: null,
    });
  }

  return Object.freeze({
    correlationId: context.correlationId,
    requestId: context.requestId,
    traceId: context.traceId,
    spanId: context.spanId,
    parentSpanId: context.parentSpanId,
    method: context.method,
    route: context.route,
  });
}

/**
 * ============================================================================
 * 23. REQUEST ATTACHMENT
 * ============================================================================
 */

/**
 * Attaches correlation metadata to a request.
 *
 * Existing valid application context is preserved.
 */
export function attachCorrelationId(
  req,
  options = {},
) {
  if (
    !req ||
    typeof req !== 'object' ||
    Array.isArray(req)
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_CONTEXT,
      'A valid request object is required.',
    );
  }

  const config = normalizeOptions(options);

  const correlationId = getCorrelationId(
    req,
    config,
  );

  const trace = resolveTraceContext(
    req,
    config,
  );

  req.correlationId = correlationId;

  req.requestId = correlationId;

  if (!req.id) {
    req.id = correlationId;
  }

  const context = createRequestContext({
    correlationId,

    traceId: trace?.traceId,

    spanId: trace?.spanId,

    parentSpanId: trace?.parentSpanId,

    traceFlags: trace?.traceFlags,

    method: req.method,

    route: req.route?.path ?? req.baseUrl ?? null,

    environment: config.includeEnvironment
      ? config.environment
      : null,
  });

  req.correlationContext = context;

  return context;
}

/**
 * ============================================================================
 * 24. RESPONSE HEADER MANAGEMENT
 * ============================================================================
 */

/**
 * Writes response correlation headers.
 *
 * Must be called before response headers are sent.
 */
export function attachCorrelationHeaders(
  res,
  context,
  options = {},
) {
  if (
    !res ||
    typeof res !== 'object'
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.HEADER_UNAVAILABLE,
      'A valid response object is required.',
    );
  }

  const config = normalizeOptions(options);

  if (res.headersSent) {
    return false;
  }

  const normalizedContext = context ??
    getRequestContext();

  if (
    !normalizedContext ||
    !isValidCorrelationId(
      normalizedContext.correlationId,
      config,
    )
  ) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_CONTEXT,
      'A valid correlation context is required.',
    );
  }

  if (config.includeResponseHeader) {
    writeHeader(
      res,
      config.headerName,
      normalizedContext.correlationId,
    );

    writeHeader(
      res,
      config.correlationHeaderName,
      normalizedContext.correlationId,
    );
  }

  if (
    config.includeTraceMetadata &&
    normalizedContext.traceId &&
    normalizedContext.spanId
  ) {
    const traceparent = createTraceparent({
      traceId: normalizedContext.traceId,
      spanId: normalizedContext.spanId,
      sampled: normalizedContext.traceFlags === '01',
    });

    writeHeader(
      res,
      config.traceHeaderName,
      traceparent,
    );
  }

  return true;
}

/**
 * ============================================================================
 * 25. EXPRESS-COMPATIBLE MIDDLEWARE
 * ============================================================================
 */

/**
 * Creates Express-compatible correlation middleware.
 *
 * Register before application routes.
 *
 * Example:
 *
 * app.use(createCorrelationIdMiddleware());
 */
export function createCorrelationIdMiddleware(
  options = {},
) {
  const config = normalizeOptions(options);

  return function correlationIdMiddleware(
    req,
    res,
    next,
  ) {
    if (
      !req ||
      !res ||
      typeof next !== 'function'
    ) {
      return next(
        new CorrelationIdError(
          CORRELATION_ID_ERRORS.MIDDLEWARE_ERROR,
          'Invalid middleware arguments.',
        ),
      );
    }

    let context;

    try {
      context = attachCorrelationId(
        req,
        config,
      );

      if (
        config.includeResponseHeader &&
        !res.headersSent
      ) {
        attachCorrelationHeaders(
          res,
          context,
          config,
        );
      }
    } catch (error) {
      return next(error);
    }

    return runWithRequestContext(
      context,
      () => next(),
    );
  };
}

/**
 * ============================================================================
 * 26. MANUAL CONTEXT MIDDLEWARE
 * ============================================================================
 */

/**
 * Creates middleware that accepts a pre-existing request context.
 *
 * Useful when an upstream request-context middleware has already
 * populated req.correlationContext.
 */
export function createExistingContextMiddleware() {
  return function existingContextMiddleware(
    req,
    res,
    next,
  ) {
    if (typeof next !== 'function') {
      throw new CorrelationIdError(
        CORRELATION_ID_ERRORS.MIDDLEWARE_ERROR,
        'next must be a function.',
      );
    }

    const context = req?.correlationContext;

    if (
      !context ||
      !isValidCorrelationId(context.correlationId)
    ) {
      return next(
        new CorrelationIdError(
          CORRELATION_ID_ERRORS.CONTEXT_UNAVAILABLE,
          'A valid request correlation context is required.',
        ),
      );
    }

    return runWithRequestContext(
      context,
      () => next(),
    );
  };
}

/**
 * ============================================================================
 * 27. EXPLICIT CONTEXT PROPAGATION
 * ============================================================================
 */

/**
 * Binds a callback to a context snapshot.
 *
 * Useful when a callback must be passed to another subsystem.
 */
export function bindRequestContext(
  callback,
  context = getRequestContext(),
) {
  if (typeof callback !== 'function') {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_CONTEXT,
      'callback must be a function.',
    );
  }

  if (!context) {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.CONTEXT_UNAVAILABLE,
      'No request context is available to bind.',
    );
  }

  return function boundRequestContext(...args) {
    return runWithRequestContext(
      context,
      () => callback.apply(this, args),
    );
  };
}

/**
 * ============================================================================
 * 28. CONTEXT VALIDATION
 * ============================================================================
 */

/**
 * Validates a request context object.
 */
export function isValidRequestContext(context) {
  if (!isPlainObject(context)) {
    return false;
  }

  if (
    !isValidCorrelationId(context.correlationId)
  ) {
    return false;
  }

  if (
    context.requestId !== undefined &&
    context.requestId !== context.correlationId
  ) {
    return false;
  }

  if (
    context.traceId !== null &&
    context.traceId !== undefined &&
    !isValidTraceId(context.traceId)
  ) {
    return false;
  }

  if (
    context.spanId !== null &&
    context.spanId !== undefined &&
    !isValidSpanId(context.spanId)
  ) {
    return false;
  }

  return true;
}

/**
 * ============================================================================
 * 29. CONTEXT RESET
 * ============================================================================
 */

/**
 * Runs a callback outside any inherited request context.
 */
export function runWithoutRequestContext(callback) {
  if (typeof callback !== 'function') {
    throw new CorrelationIdError(
      CORRELATION_ID_ERRORS.INVALID_CONTEXT,
      'callback must be a function.',
    );
  }

  return requestContextStorage.exit(callback);
}

/**
 * ============================================================================
 * 30. STATUS AND DIAGNOSTICS
 * ============================================================================
 */

export function getCorrelationIdStatus() {
  return Object.freeze({
    name: 'MedOrbitsCorrelationId',
    version: CORRELATION_ID_VERSION,
    runtime: 'node',
    contextStorage: 'AsyncLocalStorage',
    activeContextAvailable: Boolean(
      getRequestContext(),
    ),
    activeCorrelationId: getCurrentCorrelationId(),
    capabilities: Object.freeze({
      secureGeneration: true,
      uuidV4: true,
      opaqueIdentifiers: true,
      requestContextPropagation: true,
      asynchronousContextIsolation: true,
      distributedTraceSupport: true,
      expressCompatibleMiddleware: true,
      structuredLoggingMetadata: true,
      credentialSafeContext: true,
    }),
  });
}

/**
 * ============================================================================
 * 31. VERSION UTILITY
 * ============================================================================
 */

export function getCorrelationIdVersion() {
  return CORRELATION_ID_VERSION;
}

/**
 * ============================================================================
 * 32. MODULE METADATA
 * ============================================================================
 */

export const CORRELATION_ID_METADATA = Object.freeze({
  name: 'MedOrbits Correlation ID Utility',

  version: CORRELATION_ID_VERSION,

  module: 'openai/clients/utils/correlation-id.js',

  project: 'MedOrbits Global',

  projectVersion: '3.2.3',

  runtime: 'node',

  minimumNodeVersion: '22.19.0',

  dependencies: Object.freeze([
    'node:crypto',
    'node:async_hooks',
  ]),

  capabilities: Object.freeze({
    correlationIdGeneration: true,
    opaqueIdGeneration: true,
    traceIdGeneration: true,
    spanIdGeneration: true,
    requestContextPropagation: true,
    asynchronousIsolation: true,
    distributedTracing: true,
    expressCompatibleMiddleware: true,
    structuredLogging: true,
    responseHeaderPropagation: true,
  }),

  security: Object.freeze({
    cryptographicRandomness: true,
    incomingIdentifierTrustDisabledByDefault: true,
    controlCharacterRejection: true,
    headerInjectionProtection: true,
    credentialStorage: false,
    requestBodyStorage: false,
    authorizationHeaderStorage: false,
  }),
});

/**
 * ============================================================================
 * 33. DEFAULT EXPORT
 * ============================================================================
 */

const correlationIdModule = Object.freeze({
  CORRELATION_ID_VERSION,

  CORRELATION_ID_DEFAULTS,

  CORRELATION_ID_ERRORS,

  CORRELATION_ID_METADATA,

  CorrelationIdError,

  generateCorrelationId,
  generateOpaqueCorrelationId,
  generateTraceId,
  generateSpanId,

  isValidCorrelationId,
  assertValidCorrelationId,
  normalizeCorrelationId,

  isValidTraceId,
  isValidSpanId,
  parseTraceparent,
  createTraceparent,
  isValidTraceState,

  getCorrelationId,
  createRequestContext,

  getRequestContext,
  getCurrentCorrelationId,
  getCurrentRequestId,
  getCurrentTraceId,
  getCurrentSpanId,

  runWithRequestContext,
  runWithChildContext,
  runWithoutRequestContext,

  getRequestContextSnapshot,
  getCorrelationLogMetadata,

  attachCorrelationId,
  attachCorrelationHeaders,

  createCorrelationIdMiddleware,
  createExistingContextMiddleware,

  bindRequestContext,
  isValidRequestContext,

  getCorrelationIdStatus,
  getCorrelationIdVersion,
});

export default correlationIdModule;

/**
 * ============================================================================
 * END OF FILE
 * ============================================================================
 */
