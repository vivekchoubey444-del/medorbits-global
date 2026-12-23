/**
 * =============================================================================
 * MEDORBITS GLOBAL | OPENAI CLIENT LIFECYCLE MANAGER
 * File: /openai/clients/client.lifecycle.js
 * Version: 6.0.0
 * Project Version: 3.2.3
 * Policy: MO-OPENAI-LIFECYCLE-001
 *
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * RESPONSIBILITIES
 *   - Client lifecycle state management
 *   - Concurrent initialization protection
 *   - Active operation tracking
 *   - Graceful shutdown
 *   - Shutdown timeout enforcement
 *   - Abort propagation
 *   - Resource cleanup
 *   - Lifecycle diagnostics
 *
 * DESIGN PRINCIPLES
 *   - Explicit state transitions
 *   - Idempotent shutdown
 *   - No silent initialization failures
 *   - No unhandled promise rejections
 *   - No new operations after shutdown begins
 *   - No forced resource closure before shutdown timeout
 *
 * =============================================================================
 */

import { performance } from 'node:perf_hooks';

// =============================================================================
// VERSION
// =============================================================================

export const OPENAI_LIFECYCLE_VERSION = '6.0.0';

// =============================================================================
// CONSTANTS
// =============================================================================

export const LIFECYCLE_STATES = Object.freeze({
    NEW: 'new',
    INITIALIZING: 'initializing',
    READY: 'ready',
    CLOSING: 'closing',
    CLOSED: 'closed',
    FAILED: 'failed',
});

export const LIFECYCLE_ERRORS = Object.freeze({
    INVALID_STATE: 'OPENAI_LIFECYCLE_INVALID_STATE',
    INITIALIZATION_FAILED: 'OPENAI_LIFECYCLE_INITIALIZATION_FAILED',
    SHUTDOWN_FAILED: 'OPENAI_LIFECYCLE_SHUTDOWN_FAILED',
    SHUTDOWN_TIMEOUT: 'OPENAI_LIFECYCLE_SHUTDOWN_TIMEOUT',
    OPERATION_REJECTED: 'OPENAI_LIFECYCLE_OPERATION_REJECTED',
    OPERATION_FAILED: 'OPENAI_LIFECYCLE_OPERATION_FAILED',
    INVALID_OPERATION: 'OPENAI_LIFECYCLE_INVALID_OPERATION',
    INVALID_OPTIONS: 'OPENAI_LIFECYCLE_INVALID_OPTIONS',
    ALREADY_CLOSED: 'OPENAI_LIFECYCLE_ALREADY_CLOSED',
});

export const LIFECYCLE_DEFAULTS = Object.freeze({
    SHUTDOWN_TIMEOUT_MS: 30_000,
    MAX_SHUTDOWN_TIMEOUT_MS: 300_000,
    OPERATION_DRAIN_INTERVAL_MS: 25,
});

// =============================================================================
// ERROR CLASS
// =============================================================================

export class OpenAILifecycleError extends Error {
    constructor(message, options = {}) {
        super(
            message,
            options.cause !== undefined
                ? { cause: options.cause }
                : undefined
        );

        this.name = 'OpenAILifecycleError';

        this.code = options.code ??
            LIFECYCLE_ERRORS.INVALID_STATE;

        this.state = options.state;

        this.operation = options.operation;

        this.elapsedMs = options.elapsedMs;

        this.activeOperations = options.activeOperations;

        this.timestamp = new Date().toISOString();

        Error.captureStackTrace?.(
            this,
            OpenAILifecycleError
        );
    }

    toJSON() {
        return {
            name: this.name,
            message: this.message,
            code: this.code,
            state: this.state,
            operation: this.operation,
            elapsedMs: this.elapsedMs,
            activeOperations: this.activeOperations,
            timestamp: this.timestamp,
        };
    }
}

// =============================================================================
// VALIDATION
// =============================================================================

function validateFunction(value, name) {
    if (typeof value !== 'function') {
        throw new OpenAILifecycleError(
            `${name} must be a function.`,
            {
                code: LIFECYCLE_ERRORS.INVALID_OPERATION,
            }
        );
    }

    return value;
}

function validateTimeout(value) {
    if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > LIFECYCLE_DEFAULTS.MAX_SHUTDOWN_TIMEOUT_MS
    ) {
        throw new OpenAILifecycleError(
            'Invalid shutdown timeout.',
            {
                code: LIFECYCLE_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return value;
}

function elapsedSince(startedAt) {
    return Math.max(0, performance.now() - startedAt);
}

// =============================================================================
// LIFECYCLE MANAGER
// =============================================================================

export class OpenAIClientLifecycle {
    #state = LIFECYCLE_STATES.NEW;

    #resource;

    #initializePromise;

    #closePromise;

    #activeOperations = new Map();

    #operationSequence = 0;

    #startedAt;

    #initializedAt;

    #closedAt;

    #failure;

    #shutdownController;

    #cleanupCallbacks = new Set();

    #lastTransitionAt;

    #transitionHistory = [];

    #maxHistory = 50;

    constructor(options = {}) {
        this.#resource = options.resource;

        this.name = options.name ?? 'openai-client';

        this.#lastTransitionAt = Date.now();

        if (options.maxHistory !== undefined) {
            if (
                !Number.isSafeInteger(options.maxHistory) ||
                options.maxHistory < 1 ||
                options.maxHistory > 500
            ) {
                throw new OpenAILifecycleError(
                    'maxHistory must be between 1 and 500.',
                    {
                        code: LIFECYCLE_ERRORS.INVALID_OPTIONS,
                    }
                );
            }

            this.#maxHistory = options.maxHistory;
        }

        this.#recordTransition(
            LIFECYCLE_STATES.NEW,
            'Lifecycle manager created'
        );
    }

    // =========================================================================
    // STATE ACCESS
    // =========================================================================

    get state() {
        return this.#state;
    }

    get isReady() {
        return this.#state === LIFECYCLE_STATES.READY;
    }

    get isClosed() {
        return this.#state === LIFECYCLE_STATES.CLOSED;
    }

    get isClosing() {
        return this.#state === LIFECYCLE_STATES.CLOSING;
    }

    get isFailed() {
        return this.#state === LIFECYCLE_STATES.FAILED;
    }

    get activeOperationCount() {
        return this.#activeOperations.size;
    }

    get resource() {
        return this.#resource;
    }

    get shutdownSignal() {
        return this.#shutdownController?.signal;
    }

    // =========================================================================
    // TRANSITIONS
    // =========================================================================

    #recordTransition(state, reason) {
        const entry = Object.freeze({
            state,
            reason,
            timestamp: new Date().toISOString(),
        });

        this.#transitionHistory.push(entry);

        if (this.#transitionHistory.length > this.#maxHistory) {
            this.#transitionHistory.shift();
        }

        this.#lastTransitionAt = Date.now();
    }

    #transition(nextState, reason) {
        const allowed = {
            [LIFECYCLE_STATES.NEW]: [
                LIFECYCLE_STATES.INITIALIZING,
                LIFECYCLE_STATES.CLOSING,
            ],

            [LIFECYCLE_STATES.INITIALIZING]: [
                LIFECYCLE_STATES.READY,
                LIFECYCLE_STATES.FAILED,
                LIFECYCLE_STATES.CLOSING,
            ],

            [LIFECYCLE_STATES.READY]: [
                LIFECYCLE_STATES.FAILED,
                LIFECYCLE_STATES.CLOSING,
            ],

            [LIFECYCLE_STATES.FAILED]: [
                LIFECYCLE_STATES.CLOSING,
            ],

            [LIFECYCLE_STATES.CLOSING]: [
                LIFECYCLE_STATES.CLOSED,
                LIFECYCLE_STATES.FAILED,
            ],

            [LIFECYCLE_STATES.CLOSED]: [],
        };

        if (!allowed[this.#state]?.includes(nextState)) {
            throw new OpenAILifecycleError(
                `Invalid lifecycle transition: ${this.#state} -> ${nextState}.`,
                {
                    code: LIFECYCLE_ERRORS.INVALID_STATE,
                    state: this.#state,
                }
            );
        }

        const previousState = this.#state;

        this.#state = nextState;

        this.#recordTransition(
            nextState,
            `${previousState} -> ${nextState}: ${reason}`
        );
    }

    // =========================================================================
    // RESOURCE MANAGEMENT
    // =========================================================================

    setResource(resource) {
        if (
            this.#state !== LIFECYCLE_STATES.NEW &&
            this.#state !== LIFECYCLE_STATES.INITIALIZING
        ) {
            throw new OpenAILifecycleError(
                'Resource cannot be replaced after initialization.',
                {
                    code: LIFECYCLE_ERRORS.INVALID_STATE,
                    state: this.#state,
                }
            );
        }

        this.#resource = resource;

        return this;
    }

    registerCleanup(callback) {
        validateFunction(callback, 'cleanup callback');

        if (
            this.#state === LIFECYCLE_STATES.CLOSING ||
            this.#state === LIFECYCLE_STATES.CLOSED
        ) {
            throw new OpenAILifecycleError(
                'Cannot register cleanup after shutdown has started.',
                {
                    code: LIFECYCLE_ERRORS.INVALID_STATE,
                    state: this.#state,
                }
            );
        }

        this.#cleanupCallbacks.add(callback);

        return () => {
            this.#cleanupCallbacks.delete(callback);
        };
    }

    // =========================================================================
    // INITIALIZATION
    // =========================================================================

    async initialize(initializer) {
        validateFunction(initializer, 'initializer');

        if (this.#state === LIFECYCLE_STATES.READY) {
            return this.#resource;
        }

        if (this.#state === LIFECYCLE_STATES.INITIALIZING) {
            return this.#initializePromise;
        }

        if (this.#state !== LIFECYCLE_STATES.NEW) {
            throw new OpenAILifecycleError(
                'Client cannot be initialized in its current state.',
                {
                    code: LIFECYCLE_ERRORS.INVALID_STATE,
                    state: this.#state,
                }
            );
        }

        this.#startedAt = performance.now();

        this.#transition(
            LIFECYCLE_STATES.INITIALIZING,
            'Initialization started'
        );

        this.#initializePromise = (async () => {
            try {
                const resource = await initializer({
                    name: this.name,
                    signal: undefined,
                });

                if (
                    this.#state !== LIFECYCLE_STATES.INITIALIZING
                ) {
                    throw new OpenAILifecycleError(
                        'Initialization was interrupted by shutdown.',
                        {
                            code: LIFECYCLE_ERRORS.INVALID_STATE,
                            state: this.#state,
                        }
                    );
                }

                if (resource !== undefined) {
                    this.#resource = resource;
                }

                this.#initializedAt = performance.now();

                this.#transition(
                    LIFECYCLE_STATES.READY,
                    'Initialization completed'
                );

                return this.#resource;
            } catch (error) {
                this.#failure = error;

                if (
                    this.#state === LIFECYCLE_STATES.INITIALIZING
                ) {
                    this.#transition(
                        LIFECYCLE_STATES.FAILED,
                        'Initialization failed'
                    );
                }

                throw new OpenAILifecycleError(
                    'OpenAI client initialization failed.',
                    {
                        code: LIFECYCLE_ERRORS.INITIALIZATION_FAILED,
                        state: this.#state,
                        elapsedMs: elapsedSince(this.#startedAt),
                        cause: error,
                    }
                );
            }
        })();

        return this.#initializePromise;
    }

    // =========================================================================
    // OPERATION TRACKING
    // =========================================================================

    beginOperation(name = 'operation', options = {}) {
        if (this.#state !== LIFECYCLE_STATES.READY) {
            throw new OpenAILifecycleError(
                'New operations are not accepted unless the client is ready.',
                {
                    code: LIFECYCLE_ERRORS.OPERATION_REJECTED,
                    state: this.#state,
                    operation: name,
                }
            );
        }

        const id = ++this.#operationSequence;

        const controller = new AbortController();

        const startedAt = performance.now();

        const externalSignal = options.signal;

        if (
            externalSignal !== undefined &&
            externalSignal !== null &&
            !(
                typeof AbortSignal !== 'undefined' &&
                externalSignal instanceof AbortSignal
            )
        ) {
            throw new OpenAILifecycleError(
                'Operation signal must be a valid AbortSignal.',
                {
                    code: LIFECYCLE_ERRORS.INVALID_OPTIONS,
                }
            );
        }

        let externalListener;

        const cleanup = () => {
            if (externalSignal && externalListener) {
                externalSignal.removeEventListener(
                    'abort',
                    externalListener
                );
            }
        };

        const abort = (reason) => {
            if (!controller.signal.aborted) {
                controller.abort(reason);
            }
        };

        if (externalSignal) {
            externalListener = () => {
                abort(externalSignal.reason);
            };

            if (externalSignal.aborted) {
                abort(externalSignal.reason);
            } else {
                externalSignal.addEventListener(
                    'abort',
                    externalListener,
                    { once: true }
                );
            }
        }

        const operation = {
            id,
            name,
            startedAt,
            controller,
            signal: controller.signal,

            get elapsedMs() {
                return elapsedSince(startedAt);
            },

            get aborted() {
                return controller.signal.aborted;
            },

            abort,

            finish: () => {
                if (!this.#activeOperations.has(id)) {
                    return false;
                }

                cleanup();

                this.#activeOperations.delete(id);

                this.#notifyDrain();

                return true;
            },
        };

        this.#activeOperations.set(id, operation);

        return Object.freeze(operation);
    }

    async runOperation(name, callback, options = {}) {
        validateFunction(callback, 'operation callback');

        const operation = this.beginOperation(name, options);

        try {
            if (operation.signal.aborted) {
                throw operation.signal.reason ??
                    new Error('Operation aborted.');
            }

            return await callback({
                signal: operation.signal,
                operationId: operation.id,
                name: operation.name,
            });
        } catch (error) {
            throw new OpenAILifecycleError(
                `Lifecycle operation failed: ${name}.`,
                {
                    code: LIFECYCLE_ERRORS.OPERATION_FAILED,
                    state: this.#state,
                    operation: name,
                    elapsedMs: operation.elapsedMs,
                    cause: error,
                }
            );
        } finally {
            operation.finish();
        }
    }

    // =========================================================================
    // OPERATION DRAINING
    // =========================================================================

    #drainWaiters = new Set();

    #notifyDrain() {
        if (this.#activeOperations.size !== 0) {
            return;
        }

        for (const resolve of this.#drainWaiters) {
            resolve();
        }

        this.#drainWaiters.clear();
    }

    async #waitForDrain(timeout) {
        if (this.#activeOperations.size === 0) {
            return true;
        }

        const startedAt = performance.now();

        while (this.#activeOperations.size > 0) {
            const remaining = timeout - elapsedSince(startedAt);

            if (remaining <= 0) {
                return false;
            }

            const drained = await new Promise((resolve) => {
                let settled = false;

                const finish = (value) => {
                    if (settled) return;

                    settled = true;

                    clearTimeout(timer);

                    this.#drainWaiters.delete(onDrain);

                    resolve(value);
                };

                const onDrain = () => finish(true);

                const timer = setTimeout(
                    () => finish(false),
                    Math.min(
                        remaining,
                        LIFECYCLE_DEFAULTS.OPERATION_DRAIN_INTERVAL_MS
                    )
                );

                this.#drainWaiters.add(onDrain);
            });

            if (!drained) {
                return false;
            }
        }

        return true;
    }

    // =========================================================================
    // SHUTDOWN
    // =========================================================================

    async close(options = {}) {
        const timeout = validateTimeout(
            options.timeout ??
                LIFECYCLE_DEFAULTS.SHUTDOWN_TIMEOUT_MS
        );

        if (this.#state === LIFECYCLE_STATES.CLOSED) {
            return;
        }

        if (this.#state === LIFECYCLE_STATES.CLOSING) {
            return this.#closePromise;
        }

        this.#transition(
            LIFECYCLE_STATES.CLOSING,
            'Shutdown requested'
        );

        this.#shutdownController = new AbortController();

        const startedAt = performance.now();

        this.#closePromise = (async () => {
            const errors = [];

            try {
                // Abort all active operations.
                for (const operation of this.#activeOperations.values()) {
                    operation.abort(
                        new OpenAILifecycleError(
                            'Client shutdown requested.',
                            {
                                code: LIFECYCLE_ERRORS.OPERATION_REJECTED,
                                operation: operation.name,
                            }
                        )
                    );
                }

                this.#shutdownController.abort(
                    new OpenAILifecycleError(
                        'OpenAI client is shutting down.',
                        {
                            code: LIFECYCLE_ERRORS.OPERATION_REJECTED,
                        }
                    )
                );

                // Wait for operations to settle.
                const drained = await this.#waitForDrain(timeout);

                if (!drained) {
                    errors.push(
                        new OpenAILifecycleError(
                            'Active operations did not finish before shutdown timeout.',
                            {
                                code: LIFECYCLE_ERRORS.SHUTDOWN_TIMEOUT,
                                state: this.#state,
                                elapsedMs: elapsedSince(startedAt),
                                activeOperations: this.#activeOperations.size,
                            }
                        )
                    );
                }

                // Execute registered cleanup callbacks in reverse order.
                const callbacks = [
                    ...this.#cleanupCallbacks,
                ].reverse();

                for (const callback of callbacks) {
                    try {
                        await callback({
                            resource: this.#resource,
                            state: this.#state,
                            signal: this.#shutdownController.signal,
                        });
                    } catch (error) {
                        errors.push(error);
                    }
                }

                this.#cleanupCallbacks.clear();

                // Close the owned resource only after operations have drained.
                if (this.#resource) {
                    const closeMethod =
                        typeof this.#resource.close === 'function'
                            ? this.#resource.close.bind(this.#resource)
                            : typeof this.#resource.destroy === 'function'
                                ? this.#resource.destroy.bind(this.#resource)
                                : null;

                    if (closeMethod) {
                        try {
                            await closeMethod();
                        } catch (error) {
                            errors.push(error);
                        }
                    }
                }

                this.#closedAt = performance.now();

                if (errors.length > 0) {
                    const aggregate = new AggregateError(
                        errors,
                        'OpenAI client shutdown completed with errors.'
                    );

                    this.#failure = aggregate;

                    this.#transition(
                        LIFECYCLE_STATES.FAILED,
                        'Shutdown completed with errors'
                    );

                    throw new OpenAILifecycleError(
                        'OpenAI client shutdown completed with errors.',
                        {
                            code: LIFECYCLE_ERRORS.SHUTDOWN_FAILED,
                            state: this.#state,
                            elapsedMs: elapsedSince(startedAt),
                            activeOperations: this.#activeOperations.size,
                            cause: aggregate,
                        }
                    );
                }

                this.#transition(
                    LIFECYCLE_STATES.CLOSED,
                    'Shutdown completed'
                );
            } catch (error) {
                if (this.#state === LIFECYCLE_STATES.CLOSING) {
                    this.#failure = error;

                    this.#transition(
                        LIFECYCLE_STATES.FAILED,
                        'Shutdown failed'
                    );
                }

                throw error;
            }
        })();

        return this.#closePromise;
    }

    // =========================================================================
    // DIAGNOSTICS
    // =========================================================================

    getStatus() {
        return Object.freeze({
            name: this.name,

            state: this.#state,

            ready: this.isReady,

            closing: this.isClosing,

            closed: this.isClosed,

            failed: this.isFailed,

            activeOperations: this.#activeOperations.size,

            initialized: this.#initializedAt !== undefined,

            createdAt: this.#transitionHistory[0]?.timestamp,

            initializedElapsedMs:
                this.#initializedAt !== undefined &&
                this.#startedAt !== undefined
                    ? this.#initializedAt - this.#startedAt
                    : undefined,

            uptimeMs:
                this.#initializedAt !== undefined &&
                this.#state === LIFECYCLE_STATES.READY
                    ? elapsedSince(this.#initializedAt)
                    : undefined,

            lastTransitionAt: this.#lastTransitionAt,

            failure: this.#failure
                ? {
                    name: this.#failure.name,
                    code: this.#failure.code,
                    message: this.#failure.message,
                }
                : undefined,
        });
    }

    getHistory() {
        return this.#transitionHistory.map((entry) => ({
            ...entry,
        }));
    }

    getActiveOperations() {
        return [...this.#activeOperations.values()].map(
            (operation) => ({
                id: operation.id,
                name: operation.name,
                elapsedMs: operation.elapsedMs,
                aborted: operation.aborted,
            })
        );
    }
}

// =============================================================================
// FACTORY
// =============================================================================

export function createOpenAILifecycle(options = {}) {
    return new OpenAIClientLifecycle(options);
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

const OpenAILifecycle = Object.freeze({
    version: OPENAI_LIFECYCLE_VERSION,

    LIFECYCLE_STATES,
    LIFECYCLE_ERRORS,
    LIFECYCLE_DEFAULTS,

    OpenAILifecycleError,
    OpenAIClientLifecycle,

    createOpenAILifecycle,
});

export default OpenAILifecycle;

// =============================================================================
// END OF FILE
// =============================================================================
