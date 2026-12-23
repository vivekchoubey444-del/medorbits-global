/**
 * =============================================================================
 * MEDORBITS GLOBAL | OPENAI CLIENT TIMEOUT MANAGEMENT
 * File: /openai/clients/client.timeout.js
 * Version: 5.0.0
 * Project Version: 3.2.3
 * Policy: MO-OPENAI-TIMEOUT-001
 *
 * RUNTIME
 *   Node.js >= 22.19.0
 *   ESM
 *
 * PURPOSE
 *   Centralized timeout, cancellation, deadline, and abort-signal utilities
 *   for the MedOrbits OpenAI client layer.
 *
 * SECURITY
 *   - Never expose credentials in timeout errors.
 *   - Never swallow caller-requested cancellation.
 *   - Always clean up timers and event listeners.
 *   - Do not leave unhandled promise rejections.
 *
 * =============================================================================
 */

import { performance } from 'node:perf_hooks';

// =============================================================================
// VERSION
// =============================================================================

export const OPENAI_TIMEOUT_VERSION = '5.0.0';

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
    DEFAULT_GRACE_PERIOD_MS: 1_000,
    MAX_DELAY_MS: 2_147_483_647,
});

// =============================================================================
// INTERNAL HELPERS
// =============================================================================

const MAX_TIMER_DELAY = TIMEOUT_DEFAULTS.MAX_DELAY_MS;

function isObject(value) {
    return value !== null && typeof value === 'object';
}

function isAbortSignal(value) {
    return (
        typeof AbortSignal !== 'undefined' &&
        value instanceof AbortSignal
    );
}

function createErrorCause(error) {
    if (error === undefined) {
        return undefined;
    }

    return error;
}

function getAbortReason(signal) {
    if (!signal) {
        return undefined;
    }

    try {
        return signal.reason;
    } catch {
        return undefined;
    }
}

function getErrorMessage(error) {
    if (error instanceof Error) {
        return error.message;
    }

    if (typeof error === 'string') {
        return error;
    }

    return 'The operation was aborted.';
}

function validateTimeout(timeout, options = {}) {
    const {
        allowZero = false,
        max = TIMEOUT_DEFAULTS.MAX_TIMEOUT_MS,
    } = options;

    if (
        typeof timeout !== 'number' ||
        !Number.isFinite(timeout) ||
        !Number.isInteger(timeout)
    ) {
        throw new OpenAITimeoutError(
            'Timeout must be a finite integer.',
            {
                code: TIMEOUT_ERRORS.INVALID_TIMEOUT,
                timeout,
            }
        );
    }

    const minimum = allowZero
        ? 0
        : TIMEOUT_DEFAULTS.MIN_TIMEOUT_MS;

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

function createAbortError(signal, options = {}) {
    const reason = getAbortReason(signal);

    if (reason instanceof OpenAITimeoutError) {
        return reason;
    }

    if (reason instanceof Error) {
        return new OpenAITimeoutError(
            getErrorMessage(reason),
            {
                code: TIMEOUT_ERRORS.ABORTED,
                cause: reason,
                ...options,
            }
        );
    }

    return new OpenAITimeoutError(
        typeof reason === 'string'
            ? reason
            : 'The operation was aborted.',
        {
            code: TIMEOUT_ERRORS.ABORTED,
            ...options,
        }
    );
}

function createTimer(callback, delay) {
    const timer = setTimeout(callback, delay);

    return {
        timer,

        clear() {
            clearTimeout(timer);
        },
    };
}

// =============================================================================
// ERROR CLASS
// =============================================================================

export class OpenAITimeoutError extends Error {
    constructor(message, options = {}) {
        super(message, {
            cause: createErrorCause(options.cause),
        });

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
// TIMEOUT VALIDATION
// =============================================================================

export function validateTimeoutValue(
    timeout,
    options = {}
) {
    return validateTimeout(timeout, options);
}

// =============================================================================
// ABORT STATE
// =============================================================================

export function throwIfAborted(signal, options = {}) {
    validateSignal(signal);

    if (signal?.aborted) {
        throw createAbortError(signal, options);
    }
}

// =============================================================================
// TIMEOUT SIGNAL
// =============================================================================

/**
 * Creates a timeout-controlled AbortSignal.
 *
 * The returned object exposes cleanup() so callers can release the timer
 * when their operation completes before the timeout.
 *
 * The timeout signal is independent of any external signal.
 */
export function createTimeoutSignal(
    timeout = TIMEOUT_DEFAULTS.DEFAULT_TIMEOUT_MS,
    options = {}
) {
    const {
        operation,
        unref = false,
    } = options;

    validateTimeout(timeout);

    const controller = new AbortController();

    const startedAt = performance.now();

    let timer;

    let cleaned = false;

    const cleanup = () => {
        if (cleaned) {
            return;
        }

        cleaned = true;

        if (timer) {
            clearTimeout(timer);
            timer = undefined;
        }
    };

    timer = setTimeout(() => {
        const elapsedMs = Math.max(
            0,
            performance.now() - startedAt
        );

        const error = new OpenAITimeoutError(
            `Operation exceeded its ${timeout} ms timeout.`,
            {
                code: TIMEOUT_ERRORS.TIMEOUT,
                timeout,
                elapsedMs,
                operation,
                retryable: true,
            }
        );

        controller.abort(error);

        cleanup();
    }, timeout);

    if (unref && typeof timer.unref === 'function') {
        timer.unref();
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
// SIGNAL COMPOSITION
// =============================================================================

/**
 * Combines multiple AbortSignals into one signal.
 *
 * The first signal to abort determines the combined signal reason.
 * Call cleanup() when the combined signal is no longer required.
 */
export function combineAbortSignals(signals = []) {
    if (!Array.isArray(signals)) {
        throw new OpenAITimeoutError(
            'Signals must be supplied as an array.',
            {
                code: TIMEOUT_ERRORS.INVALID_SIGNAL,
            }
        );
    }

    const validSignals = signals
        .filter((signal) => signal !== undefined && signal !== null)
        .map((signal, index) => (
            validateSignal(signal, `signals[${index}]`)
        ));

    const controller = new AbortController();

    const listeners = [];

    let cleaned = false;

    const cleanup = () => {
        if (cleaned) {
            return;
        }

        cleaned = true;

        for (const entry of listeners) {
            entry.signal.removeEventListener(
                'abort',
                entry.listener
            );
        }

        listeners.length = 0;
    };

    const abortFromSignal = (signal) => {
        if (controller.signal.aborted) {
            return;
        }

        controller.abort(getAbortReason(signal));

        cleanup();
    };

    const alreadyAborted = validSignals.find(
        (signal) => signal.aborted
    );

    if (alreadyAborted) {
        controller.abort(getAbortReason(alreadyAborted));
    } else {
        for (const signal of validSignals) {
            const listener = () => abortFromSignal(signal);

            signal.addEventListener(
                'abort',
                listener,
                { once: true }
            );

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
// TIMEOUT + EXTERNAL SIGNAL
// =============================================================================

/**
 * Creates a combined timeout and external cancellation signal.
 */
export function createRequestTimeout(options = {}) {
    const {
        timeout = TIMEOUT_DEFAULTS.DEFAULT_TIMEOUT_MS,
        signal,
        operation,
    } = options;

    validateTimeout(timeout);

    validateSignal(signal);

    const timeoutResource = createTimeoutSignal(
        timeout,
        { operation }
    );

    const combined = combineAbortSignals([
        timeoutResource.signal,
        signal,
    ]);

    let cleaned = false;

    const cleanup = () => {
        if (cleaned) {
            return;
        }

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

/**
 * Races a promise against a timeout and optional external cancellation.
 *
 * Important:
 *   This function cannot forcibly stop an arbitrary underlying promise.
 *   Use withTimeout() when the operation supports AbortSignal cancellation.
 */
export async function withPromiseTimeout(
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

    throwIfAborted(signal, { operation });

    const startedAt = performance.now();

    let timer;

    let abortListener;

    let settled = false;

    const cleanup = () => {
        if (timer) {
            clearTimeout(timer);
            timer = undefined;
        }

        if (signal && abortListener) {
            signal.removeEventListener(
                'abort',
                abortListener
            );

            abortListener = undefined;
        }
    };

    const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
            if (settled) {
                return;
            }

            settled = true;

            reject(
                new OpenAITimeoutError(
                    `Operation exceeded its ${timeout} ms timeout.`,
                    {
                        code: TIMEOUT_ERRORS.TIMEOUT,
                        timeout,
                        elapsedMs: performance.now() - startedAt,
                        operation,
                        retryable: true,
                    }
                )
            );
        }, timeout);
    });

    const abortPromise = signal
        ? new Promise((_, reject) => {
            abortListener = () => {
                if (settled) {
                    return;
                }

                settled = true;

                reject(
                    createAbortError(signal, {
                        operation,
                        elapsedMs: performance.now() - startedAt,
                    })
                );
            };

            signal.addEventListener(
                'abort',
                abortListener,
                { once: true }
            );

            if (signal.aborted) {
                abortListener();
            }
        })
        : null;

    const originalPromise = Promise.resolve(promise);

    try {
        const racers = [
            originalPromise,
            timeoutPromise,
        ];

        if (abortPromise) {
            racers.push(abortPromise);
        }

        return await Promise.race(racers);
    } finally {
        settled = true;
        cleanup();
    }
}

// =============================================================================
// ABORT-AWARE OPERATION TIMEOUT
// =============================================================================

/**
 * Executes an operation with a timeout-controlled AbortSignal.
 *
 * The operation receives:
 *   - signal
 *   - timeout
 *   - operation
 *
 * The underlying task must observe the supplied signal to stop its work.
 */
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

    const requestTimeout = createRequestTimeout({
        timeout,
        signal: externalSignal,
        operation: operationName,
    });

    try {
        throwIfAborted(requestTimeout.signal, {
            operation: operationName,
        });

        const task = Promise.resolve().then(() => {
            throwIfAborted(requestTimeout.signal, {
                operation: operationName,
            });

            return operation({
                signal: requestTimeout.signal,
                timeout,
                operation: operationName,
            });
        });

        return await withPromiseTimeout(
            task,
            timeout,
            {
                signal: requestTimeout.signal,
                operation: operationName,
            }
        );
    } catch (error) {
        if (error instanceof OpenAITimeoutError) {
            throw error;
        }

        if (requestTimeout.signal.aborted) {
            throw createAbortError(
                requestTimeout.signal,
                {
                    operation: operationName,
                    elapsedMs: performance.now() - startedAt,
                }
            );
        }

        throw error;
    } finally {
        requestTimeout.cleanup();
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
                deadline - performance.now()
            );
        },

        get expired() {
            return performance.now() >= deadline;
        },

        throwIfExpired(operation) {
            if (performance.now() >= deadline) {
                throw new OpenAITimeoutError(
                    'Operation deadline has been exceeded.',
                    {
                        code: TIMEOUT_ERRORS.DEADLINE_EXCEEDED,
                        timeout,
                        elapsedMs: performance.now() - startedAt,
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
// ABORT-AWARE DELAY
// =============================================================================

/**
 * Delays execution for the specified duration.
 *
 * Supports AbortSignal cancellation and clears its timer on completion.
 */
export function sleep(
    delay,
    options = {}
) {
    validateTimeout(delay, {
        allowZero: true,
        max: MAX_TIMER_DELAY,
    });

    const { signal } = options;

    validateSignal(signal);

    throwIfAborted(signal);

    return new Promise((resolve, reject) => {
        let settled = false;

        const cleanup = () => {
            clearTimeout(timer);

            if (signal) {
                signal.removeEventListener(
                    'abort',
                    onAbort
                );
            }
        };

        const finish = (callback, value) => {
            if (settled) {
                return;
            }

            settled = true;

            cleanup();

            callback(value);
        };

        const onAbort = () => {
            finish(
                reject,
                createAbortError(signal)
            );
        };

        const timer = setTimeout(() => {
            finish(resolve);
        }, delay);

        if (signal) {
            signal.addEventListener(
                'abort',
                onAbort,
                { once: true }
            );

            if (signal.aborted) {
                onAbort();
            }
        }
    });
}

// =============================================================================
// TIMEOUT BUDGET
// =============================================================================

export function getRemainingTimeout(
    deadline,
    options = {}
) {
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

    const remaining = Math.max(
        0,
        deadline - performance.now()
    );

    const minimum = options.minimum ?? 0;

    if (
        typeof minimum !== 'number' ||
        !Number.isFinite(minimum) ||
        minimum < 0
    ) {
        throw new OpenAITimeoutError(
            'Minimum timeout must be a non-negative finite number.',
            {
                code: TIMEOUT_ERRORS.INVALID_TIMEOUT,
            }
        );
    }

    return Math.max(minimum, Math.floor(remaining));
}

// =============================================================================
// TIMEOUT METADATA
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
    if (!error) {
        return false;
    }

    return (
        error instanceof OpenAITimeoutError ||
        error.code === TIMEOUT_ERRORS.TIMEOUT ||
        error.code === TIMEOUT_ERRORS.DEADLINE_EXCEEDED ||
        error.name === 'TimeoutError'
    );
}

export function isAbortError(error) {
    if (!error) {
        return false;
    }

    return (
        error.code === TIMEOUT_ERRORS.ABORTED ||
        error.name === 'AbortError' ||
        error.name === 'CanceledError'
    );
}

export function isTimeoutOrAbortError(error) {
    return (
        isTimeoutError(error) ||
        isAbortError(error)
    );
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
