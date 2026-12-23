/**
 * =============================================================================
 * MEDORBITS GLOBAL | OPENAI TIMEOUT ENGINE
 * File: /openai/clients/client.timeout.js
 * Version: 6.0.0
 * Project Version: 3.2.3
 * Policy: MO-OPENAI-TIMEOUT-001
 *
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * Responsibilities:
 *   - Request timeout enforcement
 *   - AbortSignal composition
 *   - External cancellation
 *   - Deadline management
 *   - Abort-aware delays
 *   - Promise timeout handling
 *   - Resource and listener cleanup
 *   - Structured timeout errors
 *
 * =============================================================================
 */

import { performance } from 'node:perf_hooks';

// =============================================================================
// VERSION
// =============================================================================

export const OPENAI_TIMEOUT_VERSION = '6.0.0';

// =============================================================================
// CONSTANTS
// =============================================================================

export const TIMEOUT_ERRORS = Object.freeze({
    INVALID_TIMEOUT: 'OPENAI_INVALID_TIMEOUT',
    TIMEOUT: 'OPENAI_TIMEOUT',
    ABORTED: 'OPENAI_ABORTED',
    DEADLINE_EXCEEDED: 'OPENAI_DEADLINE_EXCEEDED',
    INVALID_SIGNAL: 'OPENAI_INVALID_ABORT_SIGNAL',
    INVALID_OPERATION: 'OPENAI_INVALID_OPERATION',
});

export const TIMEOUT_DEFAULTS = Object.freeze({
    DEFAULT_TIMEOUT_MS: 30_000,
    MIN_TIMEOUT_MS: 1,
    MAX_TIMEOUT_MS: 300_000,
    MAX_TIMER_DELAY_MS: 2_147_483_647,
});

// =============================================================================
// INTERNAL UTILITIES
// =============================================================================

function isAbortSignal(value) {
    return (
        typeof AbortSignal !== 'undefined' &&
        value instanceof AbortSignal
    );
}

function validateSignal(signal, field = 'signal') {
    if (signal === undefined || signal === null) {
        return undefined;
    }

    if (!isAbortSignal(signal)) {
        throw new OpenAITimeoutError(
            `${field} must be a valid AbortSignal.`,
            {
                code: TIMEOUT_ERRORS.INVALID_SIGNAL,
            }
        );
    }

    return signal;
}

function validateTimeout(timeout, options = {}) {
    const {
        allowZero = false,
        max = TIMEOUT_DEFAULTS.MAX_TIMEOUT_MS,
    } = options;

    if (
        typeof timeout !== 'number' ||
        !Number.isSafeInteger(timeout)
    ) {
        throw new OpenAITimeoutError(
            'Timeout must be a safe integer.',
            {
                code: TIMEOUT_ERRORS.INVALID_TIMEOUT,
                timeout,
            }
        );
    }

    const minimum = allowZero ? 0 : 1;

    if (timeout < minimum || timeout > max) {
        throw new OpenAITimeoutError(
            `Timeout must be between ${minimum} and ${max} milliseconds.`,
            {
                code: TIMEOUT_ERRORS.INVALID_TIMEOUT,
                timeout,
            }
        );
    }

    return timeout;
}

function validateOperation(operation) {
    if (typeof operation !== 'function') {
        throw new OpenAITimeoutError(
            'Operation must be a function.',
            {
                code: TIMEOUT_ERRORS.INVALID_OPERATION,
            }
        );
    }

    return operation;
}

function abortReason(signal) {
    try {
        return signal?.reason;
    } catch {
        return undefined;
    }
}

function elapsedSince(startedAt) {
    return Math.max(0, performance.now() - startedAt);
}

function createAbortError(signal, options = {}) {
    const reason = abortReason(signal);

    if (reason instanceof OpenAITimeoutError) {
        return reason;
    }

    return new OpenAITimeoutError(
        reason instanceof Error
            ? reason.message
            : typeof reason === 'string'
                ? reason
                : 'Operation was aborted.',
        {
            code: TIMEOUT_ERRORS.ABORTED,
            operation: options.operation,
            elapsedMs: options.elapsedMs,
            cause: reason instanceof Error ? reason : undefined,
            retryable: false,
        }
    );
}

// =============================================================================
// ERROR CLASS
// =============================================================================

export class OpenAITimeoutError extends Error {
    constructor(message, options = {}) {
        super(message, options.cause !== undefined
            ? { cause: options.cause }
            : undefined);

        this.name = 'OpenAITimeoutError';

        this.code = options.code ?? TIMEOUT_ERRORS.TIMEOUT;

        this.timeout = options.timeout;

        this.elapsedMs = options.elapsedMs;

        this.deadline = options.deadline;

        this.operation = options.operation;

        this.retryable = options.retryable ?? false;

        this.timestamp = new Date().toISOString();

        if (options.metadata !== undefined) {
            this.metadata = Object.freeze({
                ...options.metadata,
            });
        }

        Error.captureStackTrace?.(
            this,
            OpenAITimeoutError
        );
    }

    toJSON() {
        return {
            name: this.name,
            message: this.message,
            code: this.code,
            timeout: this.timeout,
            elapsedMs: this.elapsedMs,
            deadline: this.deadline,
            operation: this.operation,
            retryable: this.retryable,
            timestamp: this.timestamp,
            metadata: this.metadata,
        };
    }
}

// =============================================================================
// VALIDATION
// =============================================================================

export function validateTimeoutValue(timeout, options = {}) {
    return validateTimeout(timeout, options);
}

export function throwIfAborted(signal, options = {}) {
    validateSignal(signal);

    if (signal?.aborted) {
        throw createAbortError(signal, options);
    }
}

// =============================================================================
// TIMEOUT SIGNAL
// =============================================================================

export function createTimeoutSignal(
    timeout = TIMEOUT_DEFAULTS.DEFAULT_TIMEOUT_MS,
    options = {}
) {
    validateTimeout(timeout);

    const {
        operation,
        unref = false,
    } = options;

    const controller = new AbortController();

    const startedAt = performance.now();

    let timer;
    let cleaned = false;

    const cleanup = () => {
        if (cleaned) return;

        cleaned = true;

        if (timer) {
            clearTimeout(timer);
            timer = undefined;
        }
    };

    timer = setTimeout(() => {
        if (cleaned || controller.signal.aborted) return;

        controller.abort(
            new OpenAITimeoutError(
                `Operation exceeded ${timeout} ms.`,
                {
                    code: TIMEOUT_ERRORS.TIMEOUT,
                    timeout,
                    elapsedMs: elapsedSince(startedAt),
                    operation,
                    retryable: true,
                }
            )
        );

        cleanup();
    }, timeout);

    if (unref) {
        timer.unref?.();
    }

    return Object.freeze({
        signal: controller.signal,
        controller,
        timeout,
        cleanup,

        get cleaned() {
            return cleaned;
        },
    });
}

// =============================================================================
// ABORT SIGNAL COMPOSITION
// =============================================================================

export function combineAbortSignals(signals = []) {
    if (!Array.isArray(signals)) {
        throw new OpenAITimeoutError(
            'Signals must be an array.',
            {
                code: TIMEOUT_ERRORS.INVALID_SIGNAL,
            }
        );
    }

    const validSignals = signals
        .filter((signal) => signal !== null && signal !== undefined)
        .map((signal, index) => (
            validateSignal(signal, `signals[${index}]`)
        ));

    const controller = new AbortController();

    const listeners = [];

    let cleaned = false;

    const cleanup = () => {
        if (cleaned) return;

        cleaned = true;

        for (const { signal, listener } of listeners) {
            signal.removeEventListener('abort', listener);
        }

        listeners.length = 0;
    };

    const abort = (signal) => {
        if (controller.signal.aborted) return;

        controller.abort(abortReason(signal));

        cleanup();
    };

    const alreadyAborted = validSignals.find(
        (signal) => signal.aborted
    );

    if (alreadyAborted) {
        controller.abort(abortReason(alreadyAborted));
    } else {
        for (const signal of validSignals) {
            const listener = () => abort(signal);

            signal.addEventListener('abort', listener, {
                once: true,
            });

            listeners.push({
                signal,
                listener,
            });
        }
    }

    return Object.freeze({
        signal: controller.signal,
        controller,
        cleanup,

        get cleaned() {
            return cleaned;
        },
    });
}

// =============================================================================
// REQUEST TIMEOUT
// =============================================================================

export function createRequestTimeout(options = {}) {
    const {
        timeout = TIMEOUT_DEFAULTS.DEFAULT_TIMEOUT_MS,
        signal,
        operation,
    } = options;

    validateTimeout(timeout);
    validateSignal(signal);

    const timeoutResource = createTimeoutSignal(timeout, {
        operation,
    });

    const combined = combineAbortSignals([
        timeoutResource.signal,
        signal,
    ]);

    let cleaned = false;

    const cleanup = () => {
        if (cleaned) return;

        cleaned = true;

        combined.cleanup();
        timeoutResource.cleanup();
    };

    return Object.freeze({
        signal: combined.signal,
        timeout,
        operation,
        cleanup,

        get cleaned() {
            return cleaned;
        },
    });
}

// =============================================================================
// PROMISE TIMEOUT
// =============================================================================

export function withPromiseTimeout(
    promise,
    timeout = TIMEOUT_DEFAULTS.DEFAULT_TIMEOUT_MS,
    options = {}
) {
    validateTimeout(timeout);

    const {
        signal,
        operation,
    } = options;

    validateSignal(signal);

    const startedAt = performance.now();

    if (signal?.aborted) {
        return Promise.reject(
            createAbortError(signal, { operation })
        );
    }

    return new Promise((resolve, reject) => {
        let settled = false;
        let timer;

        const cleanup = () => {
            if (timer) {
                clearTimeout(timer);
                timer = undefined;
            }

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
                createAbortError(signal, {
                    operation,
                    elapsedMs: elapsedSince(startedAt),
                })
            );
        };

        timer = setTimeout(() => {
            settle(
                reject,
                new OpenAITimeoutError(
                    `Operation exceeded ${timeout} ms.`,
                    {
                        code: TIMEOUT_ERRORS.TIMEOUT,
                        timeout,
                        elapsedMs: elapsedSince(startedAt),
                        operation,
                        retryable: true,
                    }
                )
            );
        }, timeout);

        signal?.addEventListener('abort', onAbort, {
            once: true,
        });

        if (signal?.aborted) {
            onAbort();
            return;
        }

        Promise.resolve(promise).then(
            (value) => settle(resolve, value),
            (error) => settle(reject, error)
        );
    });
}

// =============================================================================
// OPERATION TIMEOUT
// =============================================================================

export async function withTimeout(
    operation,
    timeout = TIMEOUT_DEFAULTS.DEFAULT_TIMEOUT_MS,
    options = {}
) {
    validateOperation(operation);
    validateTimeout(timeout);

    const {
        signal: externalSignal,
        operation: operationName,
    } = options;

    validateSignal(externalSignal);

    throwIfAborted(externalSignal, {
        operation: operationName,
    });

    const startedAt = performance.now();

    const request = createRequestTimeout({
        timeout,
        signal: externalSignal,
        operation: operationName,
    });

    try {
        const task = Promise.resolve().then(() => {
            throwIfAborted(request.signal, {
                operation: operationName,
            });

            return operation({
                signal: request.signal,
                timeout,
                operation: operationName,
            });
        });

        return await withPromiseTimeout(
            task,
            timeout,
            {
                signal: request.signal,
                operation: operationName,
            }
        );
    } catch (error) {
        if (error instanceof OpenAITimeoutError) {
            throw error;
        }

        if (request.signal.aborted) {
            throw createAbortError(request.signal, {
                operation: operationName,
                elapsedMs: elapsedSince(startedAt),
            });
        }

        throw error;
    } finally {
        request.cleanup();
    }
}

// =============================================================================
// DEADLINE MANAGEMENT
// =============================================================================

export function createDeadline(
    timeout = TIMEOUT_DEFAULTS.DEFAULT_TIMEOUT_MS
) {
    validateTimeout(timeout);

    const startedAt = performance.now();
    const deadline = startedAt + timeout;

    return Object.freeze({
        timeout,
        deadline,
        startedAt,

        get remainingMs() {
            return Math.max(
                0,
                Math.ceil(deadline - performance.now())
            );
        },

        get expired() {
            return performance.now() >= deadline;
        },

        throwIfExpired(operation) {
            if (performance.now() >= deadline) {
                throw new OpenAITimeoutError(
                    'Operation deadline exceeded.',
                    {
                        code: TIMEOUT_ERRORS.DEADLINE_EXCEEDED,
                        timeout,
                        elapsedMs: elapsedSince(startedAt),
                        deadline,
                        operation,
                        retryable: false,
                    }
                );
            }
        },
    });
}

// =============================================================================
// ABORT-AWARE SLEEP
// =============================================================================

export function sleep(delay, options = {}) {
    validateTimeout(delay, {
        allowZero: true,
        max: TIMEOUT_DEFAULTS.MAX_TIMER_DELAY_MS,
    });

    const { signal } = options;

    validateSignal(signal);
    throwIfAborted(signal);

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
            settle(reject, createAbortError(signal));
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
// REMAINING TIME
// =============================================================================

export function getRemainingTimeout(deadline, options = {}) {
    if (
        typeof deadline !== 'number' ||
        !Number.isFinite(deadline)
    ) {
        throw new OpenAITimeoutError(
            'Deadline must be a finite number.',
            {
                code: TIMEOUT_ERRORS.INVALID_TIMEOUT,
            }
        );
    }

    const minimum = options.minimum ?? 0;

    if (
        typeof minimum !== 'number' ||
        !Number.isFinite(minimum) ||
        minimum < 0
    ) {
        throw new OpenAITimeoutError(
            'Minimum must be a non-negative finite number.',
            {
                code: TIMEOUT_ERRORS.INVALID_TIMEOUT,
            }
        );
    }

    return Math.max(
        minimum,
        Math.floor(deadline - performance.now())
    );
}

// =============================================================================
// ERROR METADATA
// =============================================================================

export function getTimeoutMetadata(error) {
    if (!(error instanceof OpenAITimeoutError)) {
        return null;
    }

    return error.toJSON();
}

// =============================================================================
// ERROR CLASSIFICATION
// =============================================================================

export function isTimeoutError(error) {
    if (!error || typeof error !== 'object') {
        return false;
    }

    return (
        error instanceof OpenAITimeoutError &&
        (
            error.code === TIMEOUT_ERRORS.TIMEOUT ||
            error.code === TIMEOUT_ERRORS.DEADLINE_EXCEEDED
        )
    ) || (
        error.code === TIMEOUT_ERRORS.TIMEOUT ||
        error.code === TIMEOUT_ERRORS.DEADLINE_EXCEEDED ||
        error.name === 'TimeoutError'
    );
}

export function isAbortError(error) {
    if (!error || typeof error !== 'object') {
        return false;
    }

    return (
        error.code === TIMEOUT_ERRORS.ABORTED ||
        error.name === 'AbortError' ||
        error.name === 'CanceledError'
    );
}

export function isTimeoutOrAbortError(error) {
    return isTimeoutError(error) || isAbortError(error);
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

const OpenAITimeout = Object.freeze({
    version: OPENAI_TIMEOUT_VERSION,

    TIMEOUT_ERRORS,
    TIMEOUT_DEFAULTS,

    OpenAITimeoutError,

    validateTimeoutValue,
    throwIfAborted,

    createTimeoutSignal,
    combineAbortSignals,
    createRequestTimeout,

    withPromiseTimeout,
    withTimeout,

    createDeadline,
    sleep,

    getRemainingTimeout,
    getTimeoutMetadata,

    isTimeoutError,
    isAbortError,
    isTimeoutOrAbortError,
});

export default OpenAITimeout;

// =============================================================================
// END OF FILE
// =============================================================================
