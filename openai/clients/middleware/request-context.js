/**
 * MedOrbits Global
 * OpenAI Client - Request Context Middleware
 *
 * File: /openai/clients/middleware/request-context.js
 * Version: 8.0.0
 *
 * Purpose:
 *   Provides isolated request-scoped context for logging, tracing,
 *   diagnostics, request correlation, and downstream OpenAI operations.
 *
 * Runtime:
 *   Node.js >= 22.19.0
 *   ESM
 *
 * Dependencies:
 *   Node.js built-in modules only.
 *
 * Security:
 *   - Does not store request bodies, credentials, or authorization headers.
 *   - Does not expose raw request objects through the public context API.
 *   - Validates externally supplied correlation identifiers.
 *   - Limits metadata size and nesting.
 *   - Uses AsyncLocalStorage to isolate concurrent requests.
 *
 * Integration:
 *   import {
 *     requestContextMiddleware,
 *     getRequestContext,
 *     runWithRequestContext
 *   } from './middleware/request-context.js';
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

/* -------------------------------------------------------------------------- */
/* VERSION                                                                    */
/* -------------------------------------------------------------------------- */

export const REQUEST_CONTEXT_VERSION = '8.0.0';

/* -------------------------------------------------------------------------- */
/* CONSTANTS                                                                  */
/* -------------------------------------------------------------------------- */

export const REQUEST_CONTEXT_HEADERS = Object.freeze({
  REQUEST_ID: 'x-request-id',
  CORRELATION_ID: 'x-correlation-id',
  TRACE_ID: 'x-trace-id',
  SPAN_ID: 'x-span-id',
});

export const REQUEST_CONTEXT_DEFAULTS = Object.freeze({
  enabled: true,

  trustIncomingRequestId: false,
  trustIncomingCorrelationId: false,
  trustIncomingTraceId: false,

  generateRequestId: true,
  generateCorrelationId: true,
  generateTraceId: true,
  generateSpanId: true,

  attachToRequest: true,
  attachToResponse: true,

  responseHeader: REQUEST_CONTEXT_HEADERS.REQUEST_ID,

  captureMethod: true,
  capturePath: true,
  captureUserAgent: false,
  captureClientAddress: false,

  maxIdentifierLength: 128,
  maxMetadataDepth: 5,
  maxMetadataKeys: 50,
  maxMetadataStringLength: 512,
  maxMetadataBytes: 8192,

  includeTiming: true,
  includeStartedAt: true,

  defaultService: 'medorbits-openai',
  defaultEnvironment: 'production',
});

export const REQUEST_CONTEXT_ERRORS = Object.freeze({
  INVALID_OPTIONS: 'REQUEST_CONTEXT_INVALID_OPTIONS',
  INVALID_IDENTIFIER: 'REQUEST_CONTEXT_INVALID_IDENTIFIER',
  INVALID_METADATA: 'REQUEST_CONTEXT_INVALID_METADATA',
  CONTEXT_UNAVAILABLE: 'REQUEST_CONTEXT_UNAVAILABLE',
});

/* -------------------------------------------------------------------------- */
/* ERRORS                                                                     */
/* -------------------------------------------------------------------------- */

export class RequestContextError extends Error {
  constructor(message, {
    code = REQUEST_CONTEXT_ERRORS.CONTEXT_UNAVAILABLE,
    cause,
  } = {}) {
    super(message, cause === undefined ? undefined : { cause });

    this.name = 'RequestContextError';
    this.code = code;

    Error.captureStackTrace?.(this, RequestContextError);
  }
}

/* -------------------------------------------------------------------------- */
/* ASYNC CONTEXT STORAGE                                                      */
/* -------------------------------------------------------------------------- */

const requestContextStorage = new AsyncLocalStorage();

/* -------------------------------------------------------------------------- */
/* VALIDATION                                                                 */
/* -------------------------------------------------------------------------- */

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function validateOptions(options) {
  if (options === undefined) {
    return { ...REQUEST_CONTEXT_DEFAULTS };
  }

  if (!isPlainObject(options)) {
    throw new RequestContextError(
      'Request context options must be a plain object.',
      { code: REQUEST_CONTEXT_ERRORS.INVALID_OPTIONS },
    );
  }

  const allowed = new Set(Object.keys(REQUEST_CONTEXT_DEFAULTS));

  for (const key of Object.keys(options)) {
    if (!allowed.has(key)) {
      throw new RequestContextError(
        `Unsupported request context option: ${key}`,
        { code: REQUEST_CONTEXT_ERRORS.INVALID_OPTIONS },
      );
    }
  }

  const result = {
    ...REQUEST_CONTEXT_DEFAULTS,
    ...options,
  };

  for (const key of [
    'enabled',
    'trustIncomingRequestId',
    'trustIncomingCorrelationId',
    'trustIncomingTraceId',
    'generateRequestId',
    'generateCorrelationId',
    'generateTraceId',
    'generateSpanId',
    'attachToRequest',
    'attachToResponse',
    'captureMethod',
    'capturePath',
    'captureUserAgent',
    'captureClientAddress',
    'includeTiming',
    'includeStartedAt',
  ]) {
    if (typeof result[key] !== 'boolean') {
      throw new RequestContextError(
        `Option "${key}" must be a boolean.`,
        { code: REQUEST_CONTEXT_ERRORS.INVALID_OPTIONS },
      );
    }
  }

  for (const key of [
    'maxIdentifierLength',
    'maxMetadataDepth',
    'maxMetadataKeys',
    'maxMetadataStringLength',
    'maxMetadataBytes',
  ]) {
    if (
      !Number.isSafeInteger(result[key]) ||
      result[key] <= 0
    ) {
      throw new RequestContextError(
        `Option "${key}" must be a positive safe integer.`,
        { code: REQUEST_CONTEXT_ERRORS.INVALID_OPTIONS },
      );
    }
  }

  for (const key of [
    'defaultService',
    'defaultEnvironment',
    'responseHeader',
  ]) {
    if (
      typeof result[key] !== 'string' ||
      result[key].trim().length === 0
    ) {
      throw new RequestContextError(
        `Option "${key}" must be a non-empty string.`,
        { code: REQUEST_CONTEXT_ERRORS.INVALID_OPTIONS },
      );
    }
  }

  result.responseHeader = result.responseHeader.toLowerCase();

  if (!/^[a-z0-9-]+$/.test(result.responseHeader)) {
    throw new RequestContextError(
      'Invalid response header name.',
      { code: REQUEST_CONTEXT_ERRORS.INVALID_OPTIONS },
    );
  }

  return Object.freeze(result);
}

/* -------------------------------------------------------------------------- */
/* IDENTIFIER VALIDATION                                                      */
/* -------------------------------------------------------------------------- */

export function validateContextIdentifier(
  value,
  {
    maxLength = REQUEST_CONTEXT_DEFAULTS.maxIdentifierLength,
  } = {},
) {
  if (typeof value !== 'string') {
    return null;
  }

  const identifier = value.trim();

  if (
    identifier.length === 0 ||
    identifier.length > maxLength
  ) {
    return null;
  }

  /*
   * Restrict identifiers to safe ASCII characters.
   * This prevents header injection and control-character attacks.
   */
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(identifier)) {
    return null;
  }

  return identifier;
}

function generateIdentifier(prefix) {
  return `${prefix}_${randomUUID()}`;
}

function resolveIdentifier({
  incoming,
  trusted,
  generate,
  prefix,
  maxLength,
}) {
  if (trusted && incoming !== undefined) {
    const validated = validateContextIdentifier(incoming, {
      maxLength,
    });

    if (validated) {
      return {
        value: validated,
        source: 'incoming',
      };
    }
  }

  if (generate) {
    return {
      value: generateIdentifier(prefix),
      source: 'generated',
    };
  }

  return {
    value: null,
    source: 'unavailable',
  };
}

/* -------------------------------------------------------------------------- */
/* SAFE METADATA                                                              */
/* -------------------------------------------------------------------------- */

const BLOCKED_METADATA_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'password',
  'passwd',
  'secret',
  'token',
  'access_token',
  'refresh_token',
  'api_key',
  'apikey',
  'openai_api_key',
  'client_secret',
  'private_key',
  'credential',
  'credentials',
  'session',
  'session_id',
  'body',
  'raw_body',
]);

function normalizeMetadataKey(key) {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[-\s]/g, '_');
}

function sanitizeMetadataValue(
  value,
  options,
  depth,
  budget,
  ancestors,
) {
  if (depth > options.maxMetadataDepth) {
    return '[MAX_DEPTH]';
  }

  if (value === null) {
    return null;
  }

  if (
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    if (typeof value === 'string') {
      const safe = value.slice(
        0,
        options.maxMetadataStringLength,
      );

      budget.bytes += Buffer.byteLength(safe, 'utf8');

      return safe;
    }

    return value;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (
    typeof value === 'undefined' ||
    typeof value === 'function' ||
    typeof value === 'symbol' ||
    typeof value === 'bigint'
  ) {
    return '[UNSUPPORTED_VALUE]';
  }

  if (ancestors.has(value)) {
    return '[CIRCULAR]';
  }

  if (Array.isArray(value)) {
    ancestors.add(value);

    const output = [];

    for (const item of value) {
      if (output.length >= options.maxMetadataKeys) {
        output.push('[MAX_ITEMS]');
        break;
      }

      output.push(
        sanitizeMetadataValue(
          item,
          options,
          depth + 1,
          budget,
          ancestors,
        ),
      );
    }

    ancestors.delete(value);

    return output;
  }

  if (!isPlainObject(value)) {
    return '[UNSUPPORTED_OBJECT]';
  }

  ancestors.add(value);

  const output = Object.create(null);
  const keys = Object.keys(value);

  let count = 0;

  for (const key of keys) {
    if (count >= options.maxMetadataKeys) {
      output._truncated = true;
      break;
    }

    const normalizedKey = normalizeMetadataKey(key);

    if (
      BLOCKED_METADATA_KEYS.has(normalizedKey) ||
      normalizedKey.includes('password') ||
      normalizedKey.includes('secret') ||
      normalizedKey.includes('token') ||
      normalizedKey.includes('credential')
    ) {
      continue;
    }

    const descriptor = Object.getOwnPropertyDescriptor(
      value,
      key,
    );

    if (
      !descriptor ||
      !Object.prototype.hasOwnProperty.call(descriptor, 'value')
    ) {
      output[key] = '[UNSUPPORTED_PROPERTY]';
      count += 1;
      continue;
    }

    output[key] = sanitizeMetadataValue(
      descriptor.value,
      options,
      depth + 1,
      budget,
      ancestors,
    );

    count += 1;
  }

  ancestors.delete(value);

  return output;
}

export function sanitizeRequestMetadata(
  metadata,
  options = REQUEST_CONTEXT_DEFAULTS,
) {
  if (metadata === undefined || metadata === null) {
    return Object.freeze(Object.create(null));
  }

  if (!isPlainObject(metadata)) {
    throw new RequestContextError(
      'Request metadata must be a plain object.',
      { code: REQUEST_CONTEXT_ERRORS.INVALID_METADATA },
    );
  }

  const normalizedOptions = {
    ...REQUEST_CONTEXT_DEFAULTS,
    ...options,
  };

  const budget = { bytes: 0 };

  const sanitized = sanitizeMetadataValue(
    metadata,
    normalizedOptions,
    0,
    budget,
    new WeakSet(),
  );

  if (budget.bytes > normalizedOptions.maxMetadataBytes) {
    throw new RequestContextError(
      'Request metadata exceeds the configured size limit.',
      { code: REQUEST_CONTEXT_ERRORS.INVALID_METADATA },
    );
  }

  return deepFreeze(sanitized);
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

  for (const key of Reflect.ownKeys(value)) {
    deepFreeze(value[key], seen);
  }

  return Object.freeze(value);
}

/* -------------------------------------------------------------------------- */
/* REQUEST EXTRACTION                                                         */
/* -------------------------------------------------------------------------- */

function getHeader(request, name) {
  if (!request || typeof request !== 'object') {
    return undefined;
  }

  const headers = request.headers;

  if (!headers) {
    return undefined;
  }

  if (typeof headers.get === 'function') {
    return headers.get(name) ?? undefined;
  }

  const value =
    headers[name] ??
    headers[name.toLowerCase()];

  if (Array.isArray(value)) {
    return value.length === 1 ? value[0] : undefined;
  }

  return typeof value === 'string' ? value : undefined;
}

function getRequestPath(request) {
  const path =
    request?.path ??
    request?.route?.path ??
    request?.url;

  if (typeof path !== 'string') {
    return undefined;
  }

  /*
   * Remove query strings and fragments to prevent accidental
   * disclosure of tokens or personal data in URLs.
   */
  return path.split(/[?#]/, 1)[0].slice(0, 2048);
}

function getRequestMethod(request) {
  if (typeof request?.method !== 'string') {
    return undefined;
  }

  return request.method.toUpperCase().slice(0, 16);
}

function getUserAgent(request) {
  const value = getHeader(request, 'user-agent');

  if (typeof value !== 'string') {
    return undefined;
  }

  return value.slice(0, 512);
}

function getClientAddress(request) {
  /*
   * Do not trust X-Forwarded-For here.
   * Use the framework-provided socket address only.
   */
  const address = request?.socket?.remoteAddress ??
    request?.connection?.remoteAddress;

  if (typeof address !== 'string') {
    return undefined;
  }

  return address.slice(0, 128);
}

/* -------------------------------------------------------------------------- */
/* CONTEXT CREATION                                                           */
/* -------------------------------------------------------------------------- */

export function createRequestContext({
  request,
  options,
  metadata,
  service,
  environment,
} = {}) {
  const config = validateOptions(options);

  if (!config.enabled) {
    return null;
  }

  const requestId = resolveIdentifier({
    incoming: getHeader(
      request,
      REQUEST_CONTEXT_HEADERS.REQUEST_ID,
    ),
    trusted: config.trustIncomingRequestId,
    generate: config.generateRequestId,
    prefix: 'req',
    maxLength: config.maxIdentifierLength,
  });

  const correlationId = resolveIdentifier({
    incoming: getHeader(
      request,
      REQUEST_CONTEXT_HEADERS.CORRELATION_ID,
    ),
    trusted: config.trustIncomingCorrelationId,
    generate: config.generateCorrelationId,
    prefix: 'corr',
    maxLength: config.maxIdentifierLength,
  });

  const traceId = resolveIdentifier({
    incoming: getHeader(
      request,
      REQUEST_CONTEXT_HEADERS.TRACE_ID,
    ),
    trusted: config.trustIncomingTraceId,
    generate: config.generateTraceId,
    prefix: 'trace',
    maxLength: config.maxIdentifierLength,
  });

  const spanId = resolveIdentifier({
    incoming: getHeader(
      request,
      REQUEST_CONTEXT_HEADERS.SPAN_ID,
    ),
    trusted: false,
    generate: config.generateSpanId,
    prefix: 'span',
    maxLength: config.maxIdentifierLength,
  });

  const startedAt = new Date().toISOString();
  const startTime = performance.now();

  const safeMetadata = sanitizeRequestMetadata(
    metadata,
    config,
  );

  const context = {
    version: REQUEST_CONTEXT_VERSION,

    requestId: requestId.value,
    correlationId: correlationId.value,
    traceId: traceId.value,
    spanId: spanId.value,

    identifierSources: {
      requestId: requestId.source,
      correlationId: correlationId.source,
      traceId: traceId.source,
      spanId: spanId.source,
    },

    service: service ?? config.defaultService,
    environment: environment ?? config.defaultEnvironment,

    ...(config.captureMethod
      ? { method: getRequestMethod(request) }
      : {}),

    ...(config.capturePath
      ? { path: getRequestPath(request) }
      : {}),

    ...(config.captureUserAgent
      ? { userAgent: getUserAgent(request) }
      : {}),

    ...(config.captureClientAddress
      ? { clientAddress: getClientAddress(request) }
      : {}),

    ...(config.includeStartedAt
      ? { startedAt }
      : {}),

    metadata: safeMetadata,

    timing: {
      startedAt,
      startTime,
    },
  };

  return deepFreeze(context);
}

/* -------------------------------------------------------------------------- */
/* CONTEXT ACCESS                                                              */
/* -------------------------------------------------------------------------- */

export function getRequestContext() {
  return requestContextStorage.getStore() ?? null;
}

export function hasRequestContext() {
  return requestContextStorage.getStore() !== undefined;
}

export function requireRequestContext() {
  const context = getRequestContext();

  if (!context) {
    throw new RequestContextError(
      'No active request context is available.',
      { code: REQUEST_CONTEXT_ERRORS.CONTEXT_UNAVAILABLE },
    );
  }

  return context;
}

export function getRequestId() {
  return getRequestContext()?.requestId ?? null;
}

export function getCorrelationId() {
  return getRequestContext()?.correlationId ?? null;
}

export function getTraceId() {
  return getRequestContext()?.traceId ?? null;
}

export function getSpanId() {
  return getRequestContext()?.spanId ?? null;
}

/* -------------------------------------------------------------------------- */
/* CONTEXT EXECUTION                                                          */
/* -------------------------------------------------------------------------- */

export function runWithRequestContext(
  context,
  callback,
) {
  if (!isPlainObject(context)) {
    throw new RequestContextError(
      'A valid request context object is required.',
      { code: REQUEST_CONTEXT_ERRORS.INVALID_OPTIONS },
    );
  }

  if (typeof callback !== 'function') {
    throw new TypeError('callback must be a function.');
  }

  const safeContext = deepFreeze({
    ...context,
  });

  return requestContextStorage.run(
    safeContext,
    callback,
  );
}

export function enterRequestContext(context) {
  if (!isPlainObject(context)) {
    throw new RequestContextError(
      'A valid request context object is required.',
      { code: REQUEST_CONTEXT_ERRORS.INVALID_OPTIONS },
    );
  }

  requestContextStorage.enterWith(
    deepFreeze({ ...context }),
  );

  return getRequestContext();
}

/* -------------------------------------------------------------------------- */
/* CONTEXT UPDATES                                                            */
/* -------------------------------------------------------------------------- */

export function createChildRequestContext(
  overrides = {},
) {
  const parent = requireRequestContext();

  if (!isPlainObject(overrides)) {
    throw new RequestContextError(
      'Context overrides must be a plain object.',
      { code: REQUEST_CONTEXT_ERRORS.INVALID_OPTIONS },
    );
  }

  const allowed = new Set([
    'spanId',
    'operation',
    'metadata',
  ]);

  for (const key of Object.keys(overrides)) {
    if (!allowed.has(key)) {
      throw new RequestContextError(
        `Unsupported child context field: ${key}`,
        { code: REQUEST_CONTEXT_ERRORS.INVALID_OPTIONS },
      );
    }
  }

  const metadata = overrides.metadata
    ? sanitizeRequestMetadata(overrides.metadata)
    : parent.metadata;

  return deepFreeze({
    ...parent,
    ...overrides,
    spanId: overrides.spanId ??
      generateIdentifier('span'),
    parentSpanId: parent.spanId,
    metadata,
    timing: {
      startedAt: new Date().toISOString(),
      startTime: performance.now(),
    },
  });
}

/* -------------------------------------------------------------------------- */
/* TIMING                                                                     */
/* -------------------------------------------------------------------------- */

export function getRequestDurationMs() {
  const context = getRequestContext();

  if (!context?.timing) {
    return null;
  }

  return Math.max(
    0,
    performance.now() - context.timing.startTime,
  );
}

export function getRequestTiming() {
  const context = getRequestContext();

  if (!context?.timing) {
    return null;
  }

  return Object.freeze({
    startedAt: context.timing.startedAt,
    durationMs: getRequestDurationMs(),
  });
}

/* -------------------------------------------------------------------------- */
/* LOGGING CONTEXT                                                            */
/* -------------------------------------------------------------------------- */

export function getRequestLogContext() {
  const context = getRequestContext();

  if (!context) {
    return Object.freeze({});
  }

  return Object.freeze({
    requestId: context.requestId,
    correlationId: context.correlationId,
    traceId: context.traceId,
    spanId: context.spanId,
    service: context.service,
    environment: context.environment,
    method: context.method,
    path: context.path,
    durationMs: getRequestDurationMs(),
  });
}

/* -------------------------------------------------------------------------- */
/* RESPONSE HEADERS                                                           */
/* -------------------------------------------------------------------------- */

function setResponseHeader(response, name, value) {
  if (
    !response ||
    typeof value !== 'string' ||
    value.length === 0
  ) {
    return;
  }

  if (response.headersSent || response.writableEnded) {
    return;
  }

  if (typeof response.setHeader === 'function') {
    response.setHeader(name, value);
    return;
  }

  if (typeof response.set === 'function') {
    response.set(name, value);
  }
}

/* -------------------------------------------------------------------------- */
/* REQUEST ATTACHMENT                                                         */
/* -------------------------------------------------------------------------- */

function attachContextToRequest(request, context) {
  if (!request || typeof request !== 'object') {
    return;
  }

  /*
   * Define only non-enumerable properties.
   * This avoids accidental serialization of context into JSON responses.
   */
  const properties = {
    requestContext: context,
    requestId: context.requestId,
    correlationId: context.correlationId,
    traceId: context.traceId,
  };

  for (const [key, value] of Object.entries(properties)) {
    try {
      Object.defineProperty(request, key, {
        configurable: true,
        enumerable: false,
        writable: false,
        value,
      });
    } catch {
      /*
       * A frozen or framework-owned request object may reject attachment.
       * AsyncLocalStorage remains the canonical context source.
       */
    }
  }
}

/* -------------------------------------------------------------------------- */
/* EXPRESS / HTTP MIDDLEWARE                                                  */
/* -------------------------------------------------------------------------- */

export function createRequestContextMiddleware(options = {}) {
  const config = validateOptions(options);

  return function requestContextMiddleware(
    request,
    response,
    next,
  ) {
    if (typeof next !== 'function') {
      throw new TypeError(
        'Request context middleware requires a next function.',
      );
    }

    if (!config.enabled) {
      next();
      return;
    }

    let context;

    try {
      context = createRequestContext({
        request,
        options: config,
      });
    } catch (error) {
      next(error);
      return;
    }

    if (!context) {
      next();
      return;
    }

    if (config.attachToRequest) {
      attachContextToRequest(request, context);
    }

    if (config.attachToResponse) {
      setResponseHeader(
        response,
        config.responseHeader,
        context.requestId,
      );
    }

    requestContextStorage.run(context, () => {
      next();
    });
  };
}

/* -------------------------------------------------------------------------- */
/* DEFAULT MIDDLEWARE                                                         */
/* -------------------------------------------------------------------------- */

export const requestContextMiddleware =
  createRequestContextMiddleware();

/* -------------------------------------------------------------------------- */
/* METADATA                                                                    */
/* -------------------------------------------------------------------------- */

export const REQUEST_CONTEXT_METADATA = Object.freeze({
  name: 'MedOrbits OpenAI Request Context',
  version: REQUEST_CONTEXT_VERSION,
  runtime: 'Node.js >= 22.19.0',
  moduleSystem: 'ESM',
  storage: 'AsyncLocalStorage',
  dependencies: Object.freeze([]),

  capabilities: Object.freeze([
    'request-correlation',
    'async-context-isolation',
    'trace-identifiers',
    'span-identifiers',
    'safe-metadata',
    'request-timing',
    'express-compatible-middleware',
    'structured-log-context',
  ]),

  security: Object.freeze([
    'no-credential-storage',
    'metadata-redaction',
    'identifier-validation',
    'query-string-exclusion',
    'bounded-metadata',
    'non-enumerable-request-attachment',
  ]),
});

/* -------------------------------------------------------------------------- */
/* DEFAULT EXPORT                                                             */
/* -------------------------------------------------------------------------- */

const requestContextModule = Object.freeze({
  REQUEST_CONTEXT_VERSION,
  REQUEST_CONTEXT_HEADERS,
  REQUEST_CONTEXT_DEFAULTS,
  REQUEST_CONTEXT_ERRORS,
  REQUEST_CONTEXT_METADATA,

  RequestContextError,

  validateContextIdentifier,
  sanitizeRequestMetadata,
  createRequestContext,

  getRequestContext,
  hasRequestContext,
  requireRequestContext,

  getRequestId,
  getCorrelationId,
  getTraceId,
  getSpanId,

  runWithRequestContext,
  enterRequestContext,
  createChildRequestContext,

  getRequestDurationMs,
  getRequestTiming,
  getRequestLogContext,

  createRequestContextMiddleware,
  requestContextMiddleware,
});

export default requestContextModule;
