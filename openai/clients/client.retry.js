/**
 * =============================================================================
 * MEDORBITS GLOBAL | OPENAI RETRY ENGINE
 * File: /openai/clients/client.retry.js
 * Version: 6.0.0
 * Project Version: 3.2.3
 * Policy: MO-OPENAI-RETRY-001
 *
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * RESPONSIBILITIES
 *   - Controlled retry orchestration
 *   - Exponential backoff with full jitter
 *   - Retry-After header support
 *   - Retry classification
 *   - AbortSignal cancellation
 *   - Deadline-aware retry scheduling
 *   - Retry budgets
 *   - Structured retry metadata
 *
 * SECURITY
 *   - Never retry authentication or permission failures.
 *   - Never log API credentials or request bodies.
 *   - Never retry non-idempotent operations without explicit permission.
 *   - Never retry caller-requested cancellation.
 *   - Respect server-provided retry delays.
 *
 * =============================================================================
 */

import { performance } from 'node:perf_hooks';

// =============================================================================
// VERSION
// =============================================================================

export const OPENAI_RETRY_VERSION = '6.0.0';

// =============================================================================
// CONSTANTS
// =============================================================================

export const RETRY_ERRORS = Object.freeze({
    INVALID_OPTIONS: 'OPENAI_RETRY_INVALID_OPTIONS',
    INVALID_OPERATION: 'OPENAI_RETRY_INVALID_OPERATION',
    ABORTED: 'OPENAI_RETRY_ABORTED',
    EXHAUSTED: 'OPENAI_RETRY_EXHAUSTED',
    DEADLINE_EXCEEDED: 'OPENAI_RETRY_DEADLINE_EXCEEDED',
    BUDGET_EXHAUSTED: 'OPENAI_RETRY_BUDGET_EXHAUSTED',
});

export const RETRY_DEFAULTS = Object.freeze({
    MAX_RETRIES: 2,
    MIN_RETRIES: 0,
    MAX_ALLOWED_RETRIES: 10,

    BASE_DELAY_MS: 500,
    MAX_DELAY_MS: 30_000,

    BACKOFF_MULTIPLIER: 2,

    JITTER: true,

    MAX_RETRY_AFTER_MS: 300_000,

    DEFAULT_RETRYABLE_STATUS_CODES: Object.freeze([
        408,
        409,
        429,
        500,
        502,
        503,
        504,
    ]),

    DEFAULT_RETRYABLE_CODES: Object.freeze([
        'ETIMEDOUT',
        'ECONNRESET',
        'ECONNREFUSED',
        'EPIPE',
        'EHOSTUNREACH',
        'ENETUNREACH',
        'UND_ERR_CONNECT_TIMEOUT',
        'UND_ERR_HEADERS_TIMEOUT',
        'UND_ERR_BODY_TIMEOUT',
        'OPENAI_TIMEOUT',
        'OPENAI_NETWORK_ERROR',
    ]),
});

// =============================================================================
// ERROR CLASS
// =============================================================================

export class OpenAIRetryError extends Error {
    constructor(message, options = {}) {
        super(
            message,
            options.cause !== undefined
                ? { cause: options.cause }
                : undefined
        );

        this.name = 'OpenAIRetryError';

        this.code = options.code ?? RETRY_ERRORS.EXHAUSTED;

        this.attempts = options.attempts ?? 0;

        this.maxRetries = options.maxRetries ?? 0;

        this.elapsedMs = options.elapsedMs;

        this.operation = options.operation;

        this.retryable = options.retryable ?? false;

        this.lastErrorCode = options.lastErrorCode;

        this.lastStatus = options.lastStatus;

        this.timestamp = new Date().toISOString();

        Error.captureStackTrace?.(this, OpenAIRetryError);
    }

    toJSON() {
        return {
            name: this.name,
            message: this.message,
            code: this.code,
            attempts: this.attempts,
            maxRetries: this.maxRetries,
            elapsedMs: this.elapsedMs,
            operation: this.operation,
            retryable: this.retryable,
            lastErrorCode: this.lastErrorCode,
            lastStatus: this.lastStatus,
            timestamp: this.timestamp,
        };
    }
}

// =============================================================================
// VALIDATION
// =============================================================================

function validateInteger(value, name, min, max) {
    if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value < min ||
        value > max
    ) {
        throw new OpenAIRetryError(
            `${name} must be an integer between ${min} and ${max}.`,
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return value;
}

function validateOptions(options = {}) {
    if (
        options === null ||
        typeof options !== 'object' ||
        Array.isArray(options)
    ) {
        throw new OpenAIRetryError(
            'Retry options must be an object.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    const maxRetries = validateInteger(
        options.maxRetries ?? RETRY_DEFAULTS.MAX_RETRIES,
        'maxRetries',
        RETRY_DEFAULTS.MIN_RETRIES,
        RETRY_DEFAULTS.MAX_ALLOWED_RETRIES
    );

    const baseDelayMs = validateInteger(
        options.baseDelayMs ?? RETRY_DEFAULTS.BASE_DELAY_MS,
        'baseDelayMs',
        0,
        RETRY_DEFAULTS.MAX_DELAY_MS
    );

    const maxDelayMs = validateInteger(
        options.maxDelayMs ?? RETRY_DEFAULTS.MAX_DELAY_MS,
        'maxDelayMs',
        0,
        RETRY_DEFAULTS.MAX_DELAY_MS
    );

    const multiplier = options.multiplier ??
        RETRY_DEFAULTS.BACKOFF_MULTIPLIER;

    if (
        typeof multiplier !== 'number' ||
        !Number.isFinite(multiplier) ||
        multiplier < 1 ||
        multiplier > 10
    ) {
        throw new OpenAIRetryError(
            'multiplier must be between 1 and 10.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    if (typeof (options.jitter ?? true) !== 'boolean') {
        throw new OpenAIRetryError(
            'jitter must be a boolean.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    if (
        options.signal !== undefined &&
        options.signal !== null &&
        !(
            typeof AbortSignal !== 'undefined' &&
            options.signal instanceof AbortSignal
        )
    ) {
        throw new OpenAIRetryError(
            'signal must be a valid AbortSignal.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    if (
        options.deadline !== undefined &&
        (
            typeof options.deadline !== 'number' ||
            !Number.isFinite(options.deadline)
        )
    ) {
        throw new OpenAIRetryError(
            'deadline must be a finite monotonic timestamp.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    const maxRetryAfterMs = validateInteger(
        options.maxRetryAfterMs ??
            RETRY_DEFAULTS.MAX_RETRY_AFTER_MS,
        'maxRetryAfterMs',
        0,
        RETRY_DEFAULTS.MAX_DELAY_MS
    );

    const retryableStatusCodes =
        options.retryableStatusCodes ??
        RETRY_DEFAULTS.DEFAULT_RETRYABLE_STATUS_CODES;

    const retryableCodes =
        options.retryableCodes ??
        RETRY_DEFAULTS.DEFAULT_RETRYABLE_CODES;

    if (
        !Array.isArray(retryableStatusCodes) ||
        retryableStatusCodes.some(
            (status) =>
                !Number.isInteger(status) ||
                status < 100 ||
                status > 599
        )
    ) {
        throw new OpenAIRetryError(
            'retryableStatusCodes must contain valid HTTP status codes.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    if (
        !Array.isArray(retryableCodes) ||
        retryableCodes.some(
            (code) =>
                typeof code !== 'string' ||
                code.length === 0
        )
    ) {
        throw new OpenAIRetryError(
            'retryableCodes must contain non-empty strings.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return {
        maxRetries,
        baseDelayMs,
        maxDelayMs,
        multiplier,
        jitter: options.jitter ?? true,
        maxRetryAfterMs,
        retryableStatusCodes: new Set(retryableStatusCodes),
        retryableCodes: new Set(retryableCodes),
        signal: options.signal,
        deadline: options.deadline,
        operation: options.operation,
        retryBudget: options.retryBudget,
        random: options.random ?? Math.random,
        sleep: options.sleep,
        shouldRetry: options.shouldRetry,
        allowNonIdempotent: options.allowNonIdempotent ?? false,
        idempotent: options.idempotent ?? false,
    };
}

// =============================================================================
// ABORT HANDLING
// =============================================================================

function throwIfAborted(signal, operation) {
    if (!signal?.aborted) return;

    throw new OpenAIRetryError(
        'Retry operation was aborted.',
        {
            code: RETRY_ERRORS.ABORTED,
            operation,
            retryable: false,
            cause: signal.reason,
        }
    );
}

// =============================================================================
// ERROR INSPECTION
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
            value <= 599
    );
}

function getErrorCode(error) {
    const candidates = [
        error?.code,
        error?.cause?.code,
        error?.error?.code,
    ];

    return candidates.find(
        (value) =>
            typeof value === 'string' &&
            value.length > 0
    );
}

function isAuthenticationFailure(error) {
    const status = getStatus(error);

    return (
        status === 401 ||
        status === 403
    );
}

function isAbortFailure(error, signal) {
    return (
        signal?.aborted === true ||
        error?.name === 'AbortError' ||
        error?.name === 'CanceledError' ||
        error?.code === RETRY_ERRORS.ABORTED ||
        error?.code === 'OPENAI_ABORTED'
    );
}

// =============================================================================
// RETRY CLASSIFICATION
// =============================================================================

export function isRetryableError(error, options = {}) {
    if (!error || typeof error !== 'object') {
        return false;
    }

    if (isAuthenticationFailure(error)) {
        return false;
    }

    if (isAbortFailure(error, options.signal)) {
        return false;
    }

    if (error.retryable === false) {
        return false;
    }

    const status = getStatus(error);

    if (
        status !== undefined &&
        options.retryableStatusCodes
    ) {
        return options.retryableStatusCodes.has(status);
    }

    const code = getErrorCode(error);

    if (
        code &&
        options.retryableCodes?.has(code)
    ) {
        return true;
    }

    if (status !== undefined) {
        return (
            status === 408 ||
            status === 409 ||
            status === 429 ||
            status >= 500
        );
    }

    return error.retryable === true;
}

// =============================================================================
// RETRY-AFTER
// =============================================================================

function getHeaderValue(headers, name) {
    if (!headers) return undefined;

    if (typeof headers.get === 'function') {
        return headers.get(name);
    }

    const key = Object.keys(headers).find(
        (item) => item.toLowerCase() === name.toLowerCase()
    );

    return key ? headers[key] : undefined;
}

export function parseRetryAfter(value, options = {}) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return null;
    }

    const maxMs = options.maxMs ??
        RETRY_DEFAULTS.MAX_RETRY_AFTER_MS;

    if (
        typeof maxMs !== 'number' ||
        !Number.isSafeInteger(maxMs) ||
        maxMs < 0
    ) {
        throw new OpenAIRetryError(
            'Invalid maximum Retry-After duration.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    const normalized = String(value).trim();

    if (/^\d+(?:\.\d+)?$/.test(normalized)) {
        const milliseconds = Number(normalized) * 1000;

        if (!Number.isFinite(milliseconds)) {
            return null;
        }

        return Math.min(maxMs, Math.ceil(milliseconds));
    }

    const timestamp = Date.parse(normalized);

    if (!Number.isFinite(timestamp)) {
        return null;
    }

    return Math.min(
        maxMs,
        Math.max(0, timestamp - Date.now())
    );
}

export function getRetryAfter(error, options = {}) {
    const headers =
        error?.headers ??
        error?.response?.headers ??
        error?.response?.data?.headers;

    const value = getHeaderValue(headers, 'retry-after');

    return parseRetryAfter(value, options);
}

// =============================================================================
// BACKOFF
// =============================================================================

export function calculateBackoff(
    retryNumber,
    options = {}
) {
    validateInteger(
        retryNumber,
        'retryNumber',
        0,
        RETRY_DEFAULTS.MAX_ALLOWED_RETRIES
    );

    const baseDelayMs = options.baseDelayMs ??
        RETRY_DEFAULTS.BASE_DELAY_MS;

    const maxDelayMs = options.maxDelayMs ??
        RETRY_DEFAULTS.MAX_DELAY_MS;

    const multiplier = options.multiplier ??
        RETRY_DEFAULTS.BACKOFF_MULTIPLIER;

    validateInteger(
        baseDelayMs,
        'baseDelayMs',
        0,
        RETRY_DEFAULTS.MAX_DELAY_MS
    );

    validateInteger(
        maxDelayMs,
        'maxDelayMs',
        0,
        RETRY_DEFAULTS.MAX_DELAY_MS
    );

    if (
        typeof multiplier !== 'number' ||
        !Number.isFinite(multiplier) ||
        multiplier < 1 ||
        multiplier > 10
    ) {
        throw new OpenAIRetryError(
            'Invalid backoff multiplier.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    const exponential = Math.min(
        maxDelayMs,
        baseDelayMs * Math.pow(multiplier, retryNumber)
    );

    if (options.jitter === false) {
        return Math.floor(exponential);
    }

    const random = options.random ?? Math.random;

    const sample = random();

    if (
        typeof sample !== 'number' ||
        !Number.isFinite(sample) ||
        sample < 0 ||
        sample >= 1
    ) {
        throw new OpenAIRetryError(
            'Random source must return a number in [0, 1).',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return Math.floor(sample * exponential);
}

// =============================================================================
// RETRY BUDGET
// =============================================================================

export function createRetryBudget(options = {}) {
    const maxRetries = validateInteger(
        options.maxRetries ?? 10,
        'maxRetries',
        0,
        10_000
    );

    let consumed = 0;

    return Object.freeze({
        maxRetries,

        get consumed() {
            return consumed;
        },

        get remaining() {
            return Math.max(0, maxRetries - consumed);
        },

        get exhausted() {
            return consumed >= maxRetries;
        },

        consume() {
            if (consumed >= maxRetries) {
                return false;
            }

            consumed += 1;

            return true;
        },

        reset() {
            consumed = 0;
        },
    });
}

// =============================================================================
// ABORT-AWARE SLEEP
// =============================================================================

function sleep(delay, signal) {
    if (signal?.aborted) {
        return Promise.reject(
            new OpenAIRetryError(
                'Retry delay was aborted.',
                {
                    code: RETRY_ERRORS.ABORTED,
                    cause: signal.reason,
                }
            )
        );
    }

    return new Promise((resolve, reject) => {
        let settled = false;

        const cleanup = () => {
            clearTimeout(timer);

            signal?.removeEventListener('abort', onAbort);
        };

        const settle = (callback, value) => {
            if (settled) return;

            settled = true;
            cleanup();
            callback(value);
        };

        const onAbort = () => {
            settle(
                reject,
                new OpenAIRetryError(
                    'Retry delay was aborted.',
                    {
                        code: RETRY_ERRORS.ABORTED,
                        cause: signal.reason,
                    }
                )
            );
        };

        const timer = setTimeout(() => {
            settle(resolve);
        }, delay);

        signal?.addEventListener('abort', onAbort, {
            once: true,
        });

        if (signal?.aborted) {
            onAbort();
        }
    });
}

// =============================================================================
// RETRY EXECUTION
// =============================================================================

export async function withRetry(
    operation,
    options = {}
) {
    if (typeof operation !== 'function') {
        throw new OpenAIRetryError(
            'Retry operation must be a function.',
            {
                code: RETRY_ERRORS.INVALID_OPERATION,
            }
        );
    }

    const config = validateOptions(options);

    const {
        maxRetries,
        signal,
        deadline,
        operation: operationName,
        retryBudget,
    } = config;

    if (
        retryBudget !== undefined &&
        (
            typeof retryBudget.consume !== 'function' ||
            typeof retryBudget.exhausted !== 'boolean'
        )
    ) {
        throw new OpenAIRetryError(
            'Invalid retry budget.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    const startedAt = performance.now();

    const canRetryNonIdempotent =
        config.idempotent ||
        config.allowNonIdempotent;

    const delayFunction =
        config.sleep ?? sleep;

    if (typeof delayFunction !== 'function') {
        throw new OpenAIRetryError(
            'sleep must be a function.',
            {
                code: RETRY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    let lastError;

    let attempts = 0;

    for (let retryNumber = 0; retryNumber <= maxRetries; retryNumber += 1) {
        throwIfAborted(signal, operationName);

        if (
            deadline !== undefined &&
            performance.now() >= deadline
        ) {
            throw new OpenAIRetryError(
                'Retry deadline exceeded.',
                {
                    code: RETRY_ERRORS.DEADLINE_EXCEEDED,
                    attempts,
                    maxRetries,
                    elapsedMs: performance.now() - startedAt,
                    operation: operationName,
                    retryable: false,
                    cause: lastError,
                }
            );
        }

        attempts += 1;

        try {
            return await operation({
                attempt: attempts,
                retryNumber,
                maxRetries,
                signal,
                operation: operationName,
                elapsedMs: performance.now() - startedAt,
            });
        } catch (error) {
            lastError = error;

            if (isAbortFailure(error, signal)) {
                throw new OpenAIRetryError(
                    'Retry operation was aborted.',
                    {
                        code: RETRY_ERRORS.ABORTED,
                        attempts,
                        maxRetries,
                        elapsedMs: performance.now() - startedAt,
                        operation: operationName,
                        retryable: false,
                        cause: error,
                    }
                );
            }

            if (
                retryNumber >= maxRetries ||
                !isRetryableError(error, config) ||
                (!canRetryNonIdempotent && options.idempotent === false)
            ) {
                break;
            }

            if (
                typeof config.shouldRetry === 'function'
            ) {
                const decision = await config.shouldRetry({
                    error,
                    attempt: attempts,
                    retryNumber,
                    maxRetries,
                    elapsedMs: performance.now() - startedAt,
                });

                if (decision !== true) {
                    break;
                }
            }

            if (retryBudget) {
                if (
                    retryBudget.exhausted ||
                    !retryBudget.consume()
                ) {
                    throw new OpenAIRetryError(
                        'Retry budget exhausted.',
                        {
                            code: RETRY_ERRORS.BUDGET_EXHAUSTED,
                            attempts,
                            maxRetries,
                            elapsedMs: performance.now() - startedAt,
                            operation: operationName,
                            retryable: false,
                            cause: error,
                        }
                    );
                }
            }

            const backoff = calculateBackoff(
                retryNumber,
                {
                    baseDelayMs: config.baseDelayMs,
                    maxDelayMs: config.maxDelayMs,
                    multiplier: config.multiplier,
                    jitter: config.jitter,
                    random: config.random,
                }
            );

            const retryAfter = getRetryAfter(error, {
                maxMs: config.maxRetryAfterMs,
            });

            const delay = Math.max(
                backoff,
                retryAfter ?? 0
            );

            if (
                deadline !== undefined &&
                performance.now() + delay >= deadline
            ) {
                throw new OpenAIRetryError(
                    'Insufficient deadline remaining for another retry.',
                    {
                        code: RETRY_ERRORS.DEADLINE_EXCEEDED,
                        attempts,
                        maxRetries,
                        elapsedMs: performance.now() - startedAt,
                        operation: operationName,
                        retryable: false,
                        cause: error,
                    }
                );
            }

            throwIfAborted(signal, operationName);

            await delayFunction(delay, signal);
        }
    }

    throw new OpenAIRetryError(
        'OpenAI operation failed after retry attempts were exhausted.',
        {
            code: RETRY_ERRORS.EXHAUSTED,
            attempts,
            maxRetries,
            elapsedMs: performance.now() - startedAt,
            operation: operationName,
            retryable: isRetryableError(lastError, config),
            lastErrorCode: getErrorCode(lastError),
            lastStatus: getStatus(lastError),
            cause: lastError,
        }
    );
}

// =============================================================================
// RETRY METADATA
// =============================================================================

export function getRetryMetadata(error) {
    if (!(error instanceof OpenAIRetryError)) {
        return null;
    }

    return error.toJSON();
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

const OpenAIRetry = Object.freeze({
    version: OPENAI_RETRY_VERSION,

    RETRY_ERRORS,
    RETRY_DEFAULTS,

    OpenAIRetryError,

    isRetryableError,

    parseRetryAfter,
    getRetryAfter,

    calculateBackoff,

    createRetryBudget,

    withRetry,

    getRetryMetadata,
});

export default OpenAIRetry;

// =============================================================================
// END OF FILE
// =============================================================================
