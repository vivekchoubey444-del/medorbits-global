/**
 * =============================================================================
 * MEDORBITS GLOBAL | OPENAI CLIENT ERROR MANAGEMENT
 * File: /openai/clients/client.errors.js
 * Version: 8.0.0
 * Project Version: 3.2.3
 * Policy: MO-OPENAI-ERRORS-001
 *
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * RESPONSIBILITIES
 *   - Canonical OpenAI error representation
 *   - Error code registry
 *   - SDK error normalization
 *   - HTTP status classification
 *   - Retryability classification
 *   - Validation error handling
 *   - Timeout and cancellation handling
 *   - Safe error serialization
 *   - Cause-chain diagnostics
 *   - Async request-context integration
 *   - Request and trace correlation
 *
 * SECURITY
 *   - Never expose API credentials.
 *   - Never serialize request bodies by default.
 *   - Never expose authorization headers.
 *   - Never expose raw SDK error objects in public responses.
 *   - Preserve original causes for internal diagnostics.
 *   - Never trust arbitrary incoming request identifiers.
 *
 * =============================================================================
 */

import {
    getRequestContext,
    getRequestId,
    getCorrelationId,
    getTraceId,
    getSpanId,
} from './middleware/request-context.js';

// =============================================================================
// VERSION
// =============================================================================

export const OPENAI_ERRORS_VERSION = '8.0.0';

// =============================================================================
// ERROR CODES
// =============================================================================

export const OPENAI_ERROR_CODES = Object.freeze({
    UNKNOWN: 'OPENAI_UNKNOWN_ERROR',
    CONFIGURATION: 'OPENAI_CONFIGURATION_ERROR',
    VALIDATION: 'OPENAI_VALIDATION_ERROR',
    AUTHENTICATION: 'OPENAI_AUTHENTICATION_ERROR',
    PERMISSION: 'OPENAI_PERMISSION_ERROR',
    NOT_FOUND: 'OPENAI_NOT_FOUND',
    CONFLICT: 'OPENAI_CONFLICT',
    RATE_LIMIT: 'OPENAI_RATE_LIMIT',
    TIMEOUT: 'OPENAI_TIMEOUT',
    DEADLINE_EXCEEDED: 'OPENAI_DEADLINE_EXCEEDED',
    ABORTED: 'OPENAI_ABORTED',
    NETWORK: 'OPENAI_NETWORK_ERROR',
    API: 'OPENAI_API_ERROR',
    SERVER: 'OPENAI_SERVER_ERROR',
    QUOTA: 'OPENAI_QUOTA_EXCEEDED',
    CONTENT_FILTER: 'OPENAI_CONTENT_FILTER',
    INVALID_RESPONSE: 'OPENAI_INVALID_RESPONSE',
    CLIENT_CLOSED: 'OPENAI_CLIENT_CLOSED',
    LIFECYCLE: 'OPENAI_LIFECYCLE_ERROR',
    RETRY_EXHAUSTED: 'OPENAI_RETRY_EXHAUSTED',
    INTERNAL: 'OPENAI_INTERNAL_ERROR',
});

// =============================================================================
// ERROR TYPES
// =============================================================================

export const OPENAI_ERROR_TYPES = Object.freeze({
    API: 'api_error',
    INVALID_REQUEST: 'invalid_request_error',
    AUTHENTICATION: 'authentication_error',
    PERMISSION: 'permission_error',
    NOT_FOUND: 'not_found_error',
    RATE_LIMIT: 'rate_limit_error',
    SERVER: 'server_error',
    TIMEOUT: 'timeout_error',
    VALIDATION: 'validation_error',
    NETWORK: 'network_error',
    ABORT: 'abort_error',
});

// =============================================================================
// HTTP STATUS
// =============================================================================

export const HTTP_STATUS = Object.freeze({
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    REQUEST_TIMEOUT: 408,
    TOO_MANY_REQUESTS: 429,
    INTERNAL_SERVER_ERROR: 500,
    BAD_GATEWAY: 502,
    SERVICE_UNAVAILABLE: 503,
    GATEWAY_TIMEOUT: 504,
});

// =============================================================================
// RETRY POLICY
// =============================================================================

export const RETRYABLE_HTTP_STATUS = Object.freeze([
    408,
    409,
    429,
    500,
    502,
    503,
    504,
]);

export const NON_RETRYABLE_HTTP_STATUS = Object.freeze([
    400,
    401,
    403,
    404,
    405,
    410,
    413,
    415,
    422,
]);

export const RETRYABLE_ERROR_CODES = Object.freeze([
    'ETIMEDOUT',
    'ECONNRESET',
    'ECONNREFUSED',
    'EPIPE',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_HEADERS_TIMEOUT',
    'UND_ERR_BODY_TIMEOUT',
]);

// =============================================================================
// SANITIZATION
// =============================================================================

const SENSITIVE_KEYS = new Set([
    'authorization',
    'apikey',
    'api_key',
    'token',
    'access_token',
    'refresh_token',
    'password',
    'secret',
    'client_secret',
    'cookie',
    'set-cookie',
    'request_body',
    'response_body',
    'openai_api_key',
    'private_key',
    'credentials',
]);

const MAX_MESSAGE_LENGTH = 4000;
const MAX_CAUSE_DEPTH = 5;
const MAX_METADATA_DEPTH = 5;
const MAX_METADATA_KEYS = 50;

function normalizeSensitiveKey(key) {
    return String(key)
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .toLowerCase()
        .replace(/[-\s]/g, '_');
}

function isSensitiveKey(key) {
    const normalized = normalizeSensitiveKey(key);

    return (
        SENSITIVE_KEYS.has(normalized) ||
        normalized.includes('password') ||
        normalized.includes('secret') ||
        normalized.includes('token') ||
        normalized.includes('credential')
    );
}

function sanitizeString(value) {
    return String(value)
        .replace(/sk-[A-Za-z0-9_-]{12,}/g, '[REDACTED]')
        .replace(
            /(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi,
            '$1[REDACTED]',
        )
        .replace(
            /((?:api[_-]?key|access[_-]?token|client[_-]?secret)\s*[:=]\s*)[^\s,;]+/gi,
            '$1[REDACTED]',
        )
        .slice(0, MAX_MESSAGE_LENGTH);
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

function sanitizeValue(
    value,
    depth = 0,
    ancestors = new WeakSet(),
) {
    if (depth > MAX_METADATA_DEPTH) {
        return '[MAX_DEPTH]';
    }

    if (
        value === null ||
        typeof value === 'boolean'
    ) {
        return value;
    }

    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : null;
    }

    if (typeof value === 'string') {
        return sanitizeString(value);
    }

    if (
        typeof value === 'undefined' ||
        typeof value === 'function' ||
        typeof value === 'symbol' ||
        typeof value === 'bigint'
    ) {
        return undefined;
    }

    if (typeof value !== 'object') {
        return undefined;
    }

    if (ancestors.has(value)) {
        return '[CIRCULAR]';
    }

    if (Array.isArray(value)) {
        ancestors.add(value);

        const result = value
            .slice(0, MAX_METADATA_KEYS)
            .map((item) =>
                sanitizeValue(item, depth + 1, ancestors),
            );

        ancestors.delete(value);

        return result;
    }

    if (!isPlainObject(value)) {
        return '[UNSUPPORTED_OBJECT]';
    }

    ancestors.add(value);

    const result = Object.create(null);
    const keys = Object.keys(value).slice(0, MAX_METADATA_KEYS);

    for (const key of keys) {
        if (isSensitiveKey(key)) {
            result[key] = '[REDACTED]';
            continue;
        }

        const descriptor = Object.getOwnPropertyDescriptor(
            value,
            key,
        );

        if (
            !descriptor ||
            !Object.prototype.hasOwnProperty.call(
                descriptor,
                'value',
            )
        ) {
            result[key] = '[UNSUPPORTED_PROPERTY]';
            continue;
        }

        result[key] = sanitizeValue(
            descriptor.value,
            depth + 1,
            ancestors,
        );
    }

    ancestors.delete(value);

    return result;
}

// =============================================================================
// REQUEST CONTEXT INTEGRATION
// =============================================================================

function getActiveRequestContext() {
    try {
        const context = getRequestContext();

        return isPlainObject(context) ? context : null;
    } catch {
        return null;
    }
}

function resolveContextValue(explicitValue, contextValue, getter) {
    if (
        typeof explicitValue === 'string' &&
        explicitValue.trim().length > 0
    ) {
        return sanitizeString(explicitValue.trim());
    }

    if (
        typeof contextValue === 'string' &&
        contextValue.trim().length > 0
    ) {
        return sanitizeString(contextValue.trim());
    }

    try {
        const value = getter();

        if (
            typeof value === 'string' &&
            value.trim().length > 0
        ) {
            return sanitizeString(value.trim());
        }
    } catch {
        // Request context may not exist outside an active request.
    }

    return undefined;
}

function resolveErrorContext(context = {}) {
    const active = getActiveRequestContext();

    return {
        requestId: resolveContextValue(
            context.requestId,
            active?.requestId,
            getRequestId,
        ),

        correlationId: resolveContextValue(
            context.correlationId,
            active?.correlationId,
            getCorrelationId,
        ),

        traceId: resolveContextValue(
            context.traceId,
            active?.traceId,
            getTraceId,
        ),

        spanId: resolveContextValue(
            context.spanId,
            active?.spanId,
            getSpanId,
        ),

        operation: context.operation,
        endpoint: context.endpoint,
    };
}

// =============================================================================
// ERROR CLASS
// =============================================================================

export class OpenAIClientError extends Error {
    constructor(message, options = {}) {
        super(
            sanitizeString(
                message || 'OpenAI client operation failed.',
            ),
            options.cause !== undefined
                ? { cause: options.cause }
                : undefined,
        );

        const context = resolveErrorContext(options);

        this.name = 'OpenAIClientError';

        this.code =
            options.code ?? OPENAI_ERROR_CODES.UNKNOWN;

        this.type = options.type;
        this.status = options.status;
        this.param = options.param;

        this.requestId = context.requestId;
        this.correlationId = context.correlationId;
        this.traceId = context.traceId;
        this.spanId = context.spanId;

        this.endpoint = context.endpoint;
        this.operation = context.operation;

        this.retryable = options.retryable ?? false;

        this.timestamp = new Date().toISOString();

        if (options.metadata !== undefined) {
            this.metadata = sanitizeValue(options.metadata);
        }

        Error.captureStackTrace?.(
            this,
            OpenAIClientError,
        );
    }

    toJSON() {
        return {
            name: this.name,
            message: this.message,
            code: this.code,
            type: this.type,
            status: this.status,
            param: this.param,
            requestId: this.requestId,
            correlationId: this.correlationId,
            traceId: this.traceId,
            spanId: this.spanId,
            endpoint: this.endpoint,
            operation: this.operation,
            retryable: this.retryable,
            timestamp: this.timestamp,
            metadata: this.metadata,
        };
    }
}

// =============================================================================
// SPECIALIZED ERROR CLASSES
// =============================================================================

export class OpenAIConfigurationError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.CONFIGURATION,
            retryable: false,
        });

        this.name = 'OpenAIConfigurationError';
    }
}

export class OpenAIValidationError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.VALIDATION,
            retryable: false,
        });

        this.name = 'OpenAIValidationError';
        this.field = options.field;
        this.path = options.path;
    }

    toJSON() {
        return {
            ...super.toJSON(),
            field: this.field,
            path: this.path,
        };
    }
}

export class OpenAITimeoutError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.TIMEOUT,
            retryable: true,
        });

        this.name = 'OpenAITimeoutError';
        this.timeout = options.timeout;
        this.elapsedMs = options.elapsedMs;
    }

    toJSON() {
        return {
            ...super.toJSON(),
            timeout: this.timeout,
            elapsedMs: this.elapsedMs,
        };
    }
}

export class OpenAIAbortError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.ABORTED,
            retryable: false,
        });

        this.name = 'OpenAIAbortError';
    }
}

export class OpenAIRateLimitError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.RATE_LIMIT,
            status: options.status ?? 429,
            retryable: true,
        });

        this.name = 'OpenAIRateLimitError';
        this.retryAfterMs = options.retryAfterMs;
    }

    toJSON() {
        return {
            ...super.toJSON(),
            retryAfterMs: this.retryAfterMs,
        };
    }
}

export class OpenAIAuthenticationError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.AUTHENTICATION,
            status: options.status ?? 401,
            retryable: false,
        });

        this.name = 'OpenAIAuthenticationError';
    }
}

export class OpenAIPermissionError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.PERMISSION,
            status: options.status ?? 403,
            retryable: false,
        });

        this.name = 'OpenAIPermissionError';
    }
}

export class OpenAINotFoundError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.NOT_FOUND,
            status: options.status ?? 404,
            retryable: false,
        });

        this.name = 'OpenAINotFoundError';
    }
}

export class OpenAINetworkError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.NETWORK,
            retryable: true,
        });

        this.name = 'OpenAINetworkError';
    }
}

export class OpenAIServerError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.SERVER,
            retryable: true,
        });

        this.name = 'OpenAIServerError';
    }
}

export class OpenAIRetryExhaustedError extends OpenAIClientError {
    constructor(message, options = {}) {
        super(message, {
            ...options,
            code: OPENAI_ERROR_CODES.RETRY_EXHAUSTED,
            retryable: false,
        });

        this.name = 'OpenAIRetryExhaustedError';
        this.attempts = options.attempts;
        this.maxRetries = options.maxRetries;
    }

    toJSON() {
        return {
            ...super.toJSON(),
            attempts: this.attempts,
            maxRetries: this.maxRetries,
        };
    }
}

// =============================================================================
// HTTP STATUS CLASSIFICATION
// =============================================================================

export function classifyHTTPStatus(status) {
    if (
        !Number.isInteger(status) ||
        status < 100 ||
        status > 599
    ) {
        return {
            category: 'unknown',
            code: OPENAI_ERROR_CODES.UNKNOWN,
            retryable: false,
        };
    }

    if (status === 401) {
        return {
            category: 'authentication',
            code: OPENAI_ERROR_CODES.AUTHENTICATION,
            retryable: false,
        };
    }

    if (status === 403) {
        return {
            category: 'permission',
            code: OPENAI_ERROR_CODES.PERMISSION,
            retryable: false,
        };
    }

    if (status === 404) {
        return {
            category: 'not_found',
            code: OPENAI_ERROR_CODES.NOT_FOUND,
            retryable: false,
        };
    }

    if (status === 409) {
        return {
            category: 'conflict',
            code: OPENAI_ERROR_CODES.CONFLICT,
            retryable: true,
        };
    }

    if (status === 429) {
        return {
            category: 'rate_limit',
            code: OPENAI_ERROR_CODES.RATE_LIMIT,
            retryable: true,
        };
    }

    if (status === 408 || status === 504) {
        return {
            category: 'timeout',
            code: OPENAI_ERROR_CODES.TIMEOUT,
            retryable: true,
        };
    }

    if (status >= 500) {
        return {
            category: 'server',
            code: OPENAI_ERROR_CODES.SERVER,
            retryable: true,
        };
    }

    if (status >= 400) {
        return {
            category: 'client',
            code: OPENAI_ERROR_CODES.VALIDATION,
            retryable: false,
        };
    }

    return {
        category: 'success',
        code: null,
        retryable: false,
    };
}

// =============================================================================
// ERROR FIELD EXTRACTION
// =============================================================================

function getStatus(error) {
    const candidates = [
        error?.status,
        error?.statusCode,
        error?.response?.status,
    ];

    return candidates.find(
        (value) =>
            Number.isInteger(value) &&
            value >= 100 &&
            value <= 599,
    );
}

function getRequestIdFromError(error) {
    const headers = error?.headers;

    let headerRequestId;

    try {
        headerRequestId =
            typeof headers?.get === 'function'
                ? headers.get('x-request-id')
                : headers?.['x-request-id'];
    } catch {
        headerRequestId = undefined;
    }

    const candidates = [
        error?.request_id,
        error?.requestID,
        error?.requestId,
        headerRequestId,
    ];

    return candidates.find(
        (value) =>
            typeof value === 'string' &&
            value.length > 0,
    );
}

function getErrorPayload(error) {
    return (
        error?.error ??
        error?.response?.data?.error ??
        error?.response?.data ??
        {}
    );
}

function getErrorCode(error, payload) {
    return (
        payload?.code ??
        error?.code ??
        OPENAI_ERROR_CODES.UNKNOWN
    );
}

function getErrorType(error, payload) {
    return (
        payload?.type ??
        error?.type
    );
}

function getErrorMessage(error, payload) {
    const message =
        payload?.message ??
        error?.message ??
        'OpenAI operation failed.';

    return sanitizeString(message);
}

// =============================================================================
// RETRY CLASSIFICATION
// =============================================================================

export function isRetryableOpenAIError(error) {
    if (!error || typeof error !== 'object') {
        return false;
    }

    if (
        error instanceof OpenAIAbortError ||
        error.name === 'AbortError' ||
        error.name === 'CanceledError'
    ) {
        return false;
    }

    if (
        error instanceof OpenAIAuthenticationError ||
        error instanceof OpenAIPermissionError ||
        error instanceof OpenAIValidationError
    ) {
        return false;
    }

    if (error.retryable === false) {
        return false;
    }

    const status = getStatus(error);

    if (status !== undefined) {
        return RETRYABLE_HTTP_STATUS.includes(status);
    }

    const code = error.code ?? error.cause?.code;

    if (
        typeof code === 'string' &&
        RETRYABLE_ERROR_CODES.includes(code)
    ) {
        return true;
    }

    return error.retryable === true;
}

// =============================================================================
// NORMALIZATION
// =============================================================================

export function normalizeOpenAIError(error, context = {}) {
    if (error instanceof OpenAIClientError) {
        return error;
    }

    const resolvedContext = resolveErrorContext({
        ...context,
        requestId:
            context.requestId ??
            getRequestIdFromError(error),
    });

    const commonOptions = {
        ...resolvedContext,
        endpoint: context.endpoint,
        operation: context.operation,
        cause: error,
    };

    if (
        error instanceof OpenAIAbortError ||
        error?.name === 'AbortError' ||
        error?.name === 'CanceledError'
    ) {
        return new OpenAIAbortError(
            getErrorMessage(error, {}),
            commonOptions,
        );
    }

    if (
        error instanceof Error &&
        (
            error.code === OPENAI_ERROR_CODES.TIMEOUT ||
            error.code === OPENAI_ERROR_CODES.DEADLINE_EXCEEDED ||
            error.name === 'TimeoutError' ||
            error.name === 'OpenAITimeoutError'
        )
    ) {
        return new OpenAITimeoutError(
            error.message,
            {
                ...commonOptions,
                timeout: error.timeout,
                elapsedMs: error.elapsedMs,
            },
        );
    }

    const payload = getErrorPayload(error);
    const status = getStatus(error);
    const code = getErrorCode(error, payload);
    const type = getErrorType(error, payload);
    const message = getErrorMessage(error, payload);

    const classification = classifyHTTPStatus(status);

    const options = {
        ...commonOptions,
        status,
        type,
        param: payload?.param ?? error?.param,
        retryable: classification.retryable,
    };

    if (status === 401) {
        return new OpenAIAuthenticationError(message, options);
    }

    if (status === 403) {
        return new OpenAIPermissionError(message, options);
    }

    if (status === 404) {
        return new OpenAINotFoundError(message, options);
    }

    if (status === 429) {
        return new OpenAIRateLimitError(message, {
            ...options,
            retryAfterMs: context.retryAfterMs,
        });
    }

    if (status === 408 || status === 504) {
        return new OpenAITimeoutError(message, options);
    }

    if (status >= 500) {
        return new OpenAIServerError(message, options);
    }

    if (
        typeof code === 'string' &&
        RETRYABLE_ERROR_CODES.includes(code)
    ) {
        return new OpenAINetworkError(message, options);
    }

    if (status === 400 || status === 422) {
        return new OpenAIValidationError(message, {
            ...options,
            field: payload?.param,
        });
    }

    if (
        error?.name === 'OpenAITimeoutError' ||
        code === OPENAI_ERROR_CODES.TIMEOUT ||
        code === OPENAI_ERROR_CODES.DEADLINE_EXCEEDED
    ) {
        return new OpenAITimeoutError(message, options);
    }

    return new OpenAIClientError(message, {
        ...options,
        code: status
            ? classification.code
            : OPENAI_ERROR_CODES.API,
    });
}

// =============================================================================
// CAUSE CHAIN
// =============================================================================

export function getErrorCauseChain(error, options = {}) {
    const maxDepth = options.maxDepth ?? MAX_CAUSE_DEPTH;

    if (
        !Number.isSafeInteger(maxDepth) ||
        maxDepth < 0 ||
        maxDepth > 20
    ) {
        throw new TypeError(
            'maxDepth must be an integer between 0 and 20.',
        );
    }

    const chain = [];
    const seen = new Set();

    let current = error;

    while (
        current &&
        typeof current === 'object' &&
        chain.length <= maxDepth &&
        !seen.has(current)
    ) {
        seen.add(current);

        chain.push({
            name: sanitizeString(current.name ?? 'Error'),
            message: sanitizeString(
                current.message ?? 'Unknown error',
            ),
            code: current.code,
            status: current.status,
        });

        current = current.cause;
    }

    return chain;
}

// =============================================================================
// SAFE SERIALIZATION
// =============================================================================

export function serializeOpenAIError(error, options = {}) {
    if (!error || typeof error !== 'object') {
        return {
            name: 'Error',
            message: sanitizeString(
                typeof error === 'string'
                    ? error
                    : 'Unknown error',
            ),
            code: OPENAI_ERROR_CODES.UNKNOWN,
        };
    }

    const normalized = normalizeOpenAIError(error, {
        operation: options.operation,
    });

    const result = normalized.toJSON();

    if (options.includeCause === true) {
        result.causes = getErrorCauseChain(error, {
            maxDepth: options.maxCauseDepth,
        });
    }

    return sanitizeValue(result);
}

// =============================================================================
// PUBLIC ERROR RESPONSE
// =============================================================================

export function createPublicErrorResponse(error, options = {}) {
    const normalized = normalizeOpenAIError(error, options);

    const includeRequestId =
        options.includeRequestId === true;

    const includeCorrelationId =
        options.includeCorrelationId === true;

    const includeTraceId =
        options.includeTraceId === true;

    return Object.freeze({
        success: false,

        error: Object.freeze({
            code: normalized.code,

            message:
                options.message ??
                'The requested AI operation could not be completed.',

            ...(includeRequestId && normalized.requestId
                ? { requestId: normalized.requestId }
                : {}),

            ...(includeCorrelationId && normalized.correlationId
                ? { correlationId: normalized.correlationId }
                : {}),

            ...(includeTraceId && normalized.traceId
                ? { traceId: normalized.traceId }
                : {}),

            timestamp: normalized.timestamp,
        }),
    });
}

// =============================================================================
// ERROR ASSERTIONS
// =============================================================================

export function assertOpenAIError(error) {
    if (!(error instanceof OpenAIClientError)) {
        throw new TypeError(
            'Expected an OpenAIClientError instance.',
        );
    }

    return error;
}

export function isOpenAIClientError(error) {
    return error instanceof OpenAIClientError;
}

export function isAuthenticationError(error) {
    return (
        error instanceof OpenAIAuthenticationError ||
        getStatus(error) === 401
    );
}

export function isPermissionError(error) {
    return (
        error instanceof OpenAIPermissionError ||
        getStatus(error) === 403
    );
}

export function isRateLimitError(error) {
    return (
        error instanceof OpenAIRateLimitError ||
        getStatus(error) === 429
    );
}

export function isTimeoutError(error) {
    return (
        error instanceof OpenAITimeoutError ||
        error?.code === OPENAI_ERROR_CODES.TIMEOUT ||
        error?.code === OPENAI_ERROR_CODES.DEADLINE_EXCEEDED
    );
}

export function isAbortError(error) {
    return (
        error instanceof OpenAIAbortError ||
        error?.name === 'AbortError' ||
        error?.name === 'CanceledError' ||
        error?.code === OPENAI_ERROR_CODES.ABORTED
    );
}

// =============================================================================
// REQUEST CONTEXT DIAGNOSTICS
// =============================================================================

export function getOpenAIErrorContext() {
    const context = getActiveRequestContext();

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
        operation: context.operation,
        method: context.method,
        path: context.path,
    });
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

const OpenAIClientErrors = Object.freeze({
    version: OPENAI_ERRORS_VERSION,

    OPENAI_ERROR_CODES,
    OPENAI_ERROR_TYPES,

    HTTP_STATUS,

    RETRYABLE_HTTP_STATUS,
    NON_RETRYABLE_HTTP_STATUS,
    RETRYABLE_ERROR_CODES,

    OpenAIClientError,
    OpenAIConfigurationError,
    OpenAIValidationError,
    OpenAITimeoutError,
    OpenAIAbortError,
    OpenAIRateLimitError,
    OpenAIAuthenticationError,
    OpenAIPermissionError,
    OpenAINotFoundError,
    OpenAINetworkError,
    OpenAIServerError,
    OpenAIRetryExhaustedError,

    classifyHTTPStatus,
    isRetryableOpenAIError,

    normalizeOpenAIError,
    getErrorCauseChain,

    serializeOpenAIError,
    createPublicErrorResponse,

    assertOpenAIError,
    isOpenAIClientError,
    isAuthenticationError,
    isPermissionError,
    isRateLimitError,
    isTimeoutError,
    isAbortError,

    getOpenAIErrorContext,
});

export default OpenAIClientErrors;

// =============================================================================
// END OF FILE
// =============================================================================
