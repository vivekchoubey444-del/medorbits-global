/**
 * =============================================================================
 * MEDORBITS GLOBAL | OPENAI CLIENT ORCHESTRATOR
 * File: /openai/clients/client.js
 * Version: 6.0.0
 * Project Version: 3.2.3
 * Policy: MO-OPENAI-CLIENT-001
 *
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * ARCHITECTURE
 *   openai.client.js      Canonical SDK integration
 *   client.timeout.js     Timeout and cancellation
 *   client.retry.js       Retry orchestration
 *   client.lifecycle.js   Initialization and shutdown
 *
 * RESPONSIBILITIES
 *   - Unified OpenAI client interface
 *   - Lifecycle-aware API operations
 *   - Timeout enforcement
 *   - Explicit retry policies
 *   - Streaming operation tracking
 *   - Error normalization
 *   - Graceful resource management
 *
 * SECURITY
 *   - Never expose API credentials.
 *   - Never automatically retry non-idempotent operations.
 *   - Respect external cancellation.
 *   - Do not close externally owned SDK resources.
 *   - Reject new operations after shutdown begins.
 *
 * =============================================================================
 */

import {
    MedOrbitsOpenAIClient,
    OpenAIClientError,
    createOpenAIClient,
    getOpenAIConfig,
    normalizeOpenAIError,
} from './openai.client.js';

import {
    withTimeout,
    OpenAITimeoutError,
    TIMEOUT_DEFAULTS,
} from './client.timeout.js';

import {
    withRetry,
    OpenAIRetryError,
    RETRY_DEFAULTS,
} from './client.retry.js';

import {
    OpenAIClientLifecycle,
    OpenAILifecycleError,
    LIFECYCLE_STATES,
    createOpenAILifecycle,
} from './client.lifecycle.js';

// =============================================================================
// VERSION
// =============================================================================

export const OPENAI_ORCHESTRATOR_VERSION = '6.0.0';

// =============================================================================
// CONSTANTS
// =============================================================================

export const CLIENT_ERRORS = Object.freeze({
    INVALID_OPTIONS: 'OPENAI_CLIENT_INVALID_OPTIONS',
    INITIALIZATION_FAILED: 'OPENAI_CLIENT_INITIALIZATION_FAILED',
    NOT_READY: 'OPENAI_CLIENT_NOT_READY',
    CLOSED: 'OPENAI_CLIENT_CLOSED',
    OPERATION_FAILED: 'OPENAI_CLIENT_OPERATION_FAILED',
    STREAM_FAILED: 'OPENAI_CLIENT_STREAM_FAILED',
});

export const CLIENT_DEFAULTS = Object.freeze({
    TIMEOUT_MS: TIMEOUT_DEFAULTS.DEFAULT_TIMEOUT_MS,
    MAX_RETRIES: 0,
    STREAM_TIMEOUT_MS: 120_000,
    SHUTDOWN_TIMEOUT_MS: 30_000,
});

// =============================================================================
// ERROR CLASS
// =============================================================================

export class OpenAIOrchestratorError extends Error {
    constructor(message, options = {}) {
        super(
            message,
            options.cause !== undefined
                ? { cause: options.cause }
                : undefined
        );

        this.name = 'OpenAIOrchestratorError';

        this.code = options.code ?? CLIENT_ERRORS.OPERATION_FAILED;

        this.operation = options.operation;

        this.status = options.status;

        this.requestId = options.requestId;

        this.retryable = options.retryable ?? false;

        this.timestamp = new Date().toISOString();

        Error.captureStackTrace?.(
            this,
            OpenAIOrchestratorError
        );
    }

    toJSON() {
        return {
            name: this.name,
            message: this.message,
            code: this.code,
            operation: this.operation,
            status: this.status,
            requestId: this.requestId,
            retryable: this.retryable,
            timestamp: this.timestamp,
        };
    }
}

// =============================================================================
// VALIDATION
// =============================================================================

function validateObject(value, name) {
    if (
        value === null ||
        typeof value !== 'object' ||
        Array.isArray(value)
    ) {
        throw new OpenAIOrchestratorError(
            `${name} must be an object.`,
            {
                code: CLIENT_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return value;
}

function validateFunction(value, name) {
    if (typeof value !== 'function') {
        throw new OpenAIOrchestratorError(
            `${name} must be a function.`,
            {
                code: CLIENT_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return value;
}

function validateTimeout(timeout) {
    if (
        typeof timeout !== 'number' ||
        !Number.isSafeInteger(timeout) ||
        timeout < 1 ||
        timeout > 300_000
    ) {
        throw new OpenAIOrchestratorError(
            'Invalid operation timeout.',
            {
                code: CLIENT_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return timeout;
}

function validateSignal(signal) {
    if (
        signal !== undefined &&
        signal !== null &&
        !(
            typeof AbortSignal !== 'undefined' &&
            signal instanceof AbortSignal
        )
    ) {
        throw new OpenAIOrchestratorError(
            'signal must be a valid AbortSignal.',
            {
                code: CLIENT_ERRORS.INVALID_OPTIONS,
            }
        );
    }
}

// =============================================================================
// ERROR NORMALIZATION
// =============================================================================

export function normalizeClientError(error, operation) {
    if (
        error instanceof OpenAIOrchestratorError ||
        error instanceof OpenAITimeoutError ||
        error instanceof OpenAIRetryError ||
        error instanceof OpenAILifecycleError ||
        error instanceof OpenAIClientError
    ) {
        return error;
    }

    try {
        return normalizeOpenAIError(error, {
            operation,
        });
    } catch {
        return new OpenAIOrchestratorError(
            error instanceof Error
                ? error.message
                : 'OpenAI operation failed.',
            {
                operation,
                cause: error,
            }
        );
    }
}

// =============================================================================
// STREAM WRAPPER
// =============================================================================

async function* managedStream(stream, operation, signal) {
    if (
        !stream ||
        typeof stream[Symbol.asyncIterator] !== 'function'
    ) {
        throw new OpenAIOrchestratorError(
            'The OpenAI SDK did not return an async iterable stream.',
            {
                code: CLIENT_ERRORS.STREAM_FAILED,
                operation,
            }
        );
    }

    const iterator = stream[Symbol.asyncIterator]();

    let completed = false;

    try {
        while (true) {
            if (signal?.aborted) {
                throw signal.reason ??
                    new Error('Stream operation aborted.');
            }

            const result = await iterator.next();

            if (result.done) {
                completed = true;
                return;
            }

            yield result.value;
        }
    } finally {
        if (!completed && typeof iterator.return === 'function') {
            await iterator.return();
        }
    }
}

// =============================================================================
// MAIN CLIENT
// =============================================================================

export class MedOrbitsOpenAI {
    #client;

    #lifecycle;

    #initialized = false;

    #initializationPromise;

    #ownsClient;

    #defaultTimeout;

    #defaultRetries;

    #shutdownTimeout;

    #closed = false;

    constructor(options = {}) {
        validateObject(options, 'Client options');

        const {
            client,
            ownsClient,
            config = {},
            timeout = CLIENT_DEFAULTS.TIMEOUT_MS,
            maxRetries = CLIENT_DEFAULTS.MAX_RETRIES,
            shutdownTimeout = CLIENT_DEFAULTS.SHUTDOWN_TIMEOUT_MS,
            name = 'medorbits-openai',
        } = options;

        validateTimeout(timeout);
        validateTimeout(shutdownTimeout);

        if (
            !Number.isSafeInteger(maxRetries) ||
            maxRetries < 0 ||
            maxRetries > RETRY_DEFAULTS.MAX_ALLOWED_RETRIES
        ) {
            throw new OpenAIOrchestratorError(
                'maxRetries must be an integer between 0 and 10.',
                {
                    code: CLIENT_ERRORS.INVALID_OPTIONS,
                }
            );
        }

        if (
            client !== undefined &&
            !(client instanceof MedOrbitsOpenAIClient)
        ) {
            throw new OpenAIOrchestratorError(
                'client must be a MedOrbitsOpenAIClient instance.',
                {
                    code: CLIENT_ERRORS.INVALID_OPTIONS,
                }
            );
        }

        this.#ownsClient = ownsClient ?? !client;

        this.#defaultTimeout = timeout;

        this.#defaultRetries = maxRetries;

        this.#shutdownTimeout = shutdownTimeout;

        this.#client = client ?? createOpenAIClient(config);

        this.#lifecycle = createOpenAILifecycle({
            name,
        });
    }

    // =========================================================================
    // STATE
    // =========================================================================

    get version() {
        return OPENAI_ORCHESTRATOR_VERSION;
    }

    get client() {
        return this.#client;
    }

    get lifecycle() {
        return this.#lifecycle;
    }

    get state() {
        return this.#lifecycle.state;
    }

    get isReady() {
        return this.#initialized && this.#lifecycle.isReady;
    }

    get isClosed() {
        return this.#closed;
    }

    get config() {
        return this.#client.config;
    }

    // =========================================================================
    // INITIALIZATION
    // =========================================================================

    async initialize() {
        if (this.#closed) {
            throw new OpenAIOrchestratorError(
                'Cannot initialize a closed client.',
                {
                    code: CLIENT_ERRORS.CLOSED,
                }
            );
        }

        if (this.isReady) {
            return this;
        }

        if (this.#initializationPromise) {
            await this.#initializationPromise;
            return this;
        }

        this.#initializationPromise = (async () => {
            try {
                await this.#lifecycle.initialize(
                    async () => this.#client
                );

                this.#initialized = true;

                return this;
            } catch (error) {
                throw new OpenAIOrchestratorError(
                    'OpenAI orchestrator initialization failed.',
                    {
                        code: CLIENT_ERRORS.INITIALIZATION_FAILED,
                        cause: error,
                    }
                );
            }
        })();

        try {
            await this.#initializationPromise;
            return this;
        } finally {
            this.#initializationPromise = undefined;
        }
    }

    // =========================================================================
    // OPERATION EXECUTION
    // =========================================================================

    async execute(
        operation,
        callback,
        options = {}
    ) {
        if (typeof operation !== 'string' || !operation.trim()) {
            throw new OpenAIOrchestratorError(
                'Operation name is required.',
                {
                    code: CLIENT_ERRORS.INVALID_OPTIONS,
                }
            );
        }

        validateFunction(callback, 'Operation callback');
        validateObject(options, 'Operation options');

        if (!this.isReady) {
            throw new OpenAIOrchestratorError(
                'OpenAI client is not ready.',
                {
                    code: CLIENT_ERRORS.NOT_READY,
                    operation,
                }
            );
        }

        const timeout = validateTimeout(
            options.timeout ?? this.#defaultTimeout
        );

        validateSignal(options.signal);

        const retryEnabled = options.retry === true;

        const idempotent = options.idempotent === true;

        if (retryEnabled && !idempotent) {
            throw new OpenAIOrchestratorError(
                'Retries require explicit idempotent: true.',
                {
                    code: CLIENT_ERRORS.INVALID_OPTIONS,
                    operation,
                }
            );
        }

        return this.#lifecycle.runOperation(
            operation,
            async ({ signal }) => {
                const combinedSignal = signal;

                const run = () => withTimeout(
                    ({ signal: timeoutSignal }) => callback({
                        client: this.#client,
                        signal: timeoutSignal,
                        operation,
                    }),
                    timeout,
                    {
                        signal: combinedSignal,
                        operation,
                    }
                );

                try {
                    if (!retryEnabled) {
                        return await run();
                    }

                    return await withRetry(
                        async ({ signal: retrySignal }) => {
                            if (retrySignal?.aborted) {
                                throw retrySignal.reason ??
                                    new Error('Operation aborted.');
                            }

                            return run();
                        },
                        {
                            maxRetries: options.maxRetries ??
                                this.#defaultRetries,

                            baseDelayMs: options.baseDelayMs,

                            maxDelayMs: options.maxDelayMs,

                            multiplier: options.multiplier,

                            jitter: options.jitter,

                            signal: combinedSignal,

                            idempotent: true,

                            operation,
                        }
                    );
                } catch (error) {
                    throw normalizeClientError(error, operation);
                }
            },
            {
                signal: options.signal,
            }
        );
    }

    // =========================================================================
    // RESPONSES API
    // =========================================================================

    async createResponse(payload, options = {}) {
        return this.execute(
            'responses.create',
            ({ client, signal }) => client.createResponse(
                payload,
                {
                    ...options.requestOptions,
                    signal,
                }
            ),
            options
        );
    }

    async retrieveResponse(responseId, options = {}) {
        return this.execute(
            'responses.retrieve',
            ({ client, signal }) => client.retrieveResponse(
                responseId,
                {
                    ...options.requestOptions,
                    signal,
                }
            ),
            options
        );
    }

    async deleteResponse(responseId, options = {}) {
        return this.execute(
            'responses.delete',
            ({ client, signal }) => client.deleteResponse(
                responseId,
                {
                    ...options.requestOptions,
                    signal,
                }
            ),
            options
        );
    }

    // =========================================================================
    // CHAT COMPLETIONS
    // =========================================================================

    async createChatCompletion(payload, options = {}) {
        return this.execute(
            'chat.completions.create',
            ({ client, signal }) => client.createChatCompletion(
                payload,
                {
                    ...options.requestOptions,
                    signal,
                }
            ),
            options
        );
    }

    // =========================================================================
    // EMBEDDINGS
    // =========================================================================

    async createEmbedding(payload, options = {}) {
        return this.execute(
            'embeddings.create',
            ({ client, signal }) => client.createEmbedding(
                payload,
                {
                    ...options.requestOptions,
                    signal,
                }
            ),
            options
        );
    }

    // =========================================================================
    // MODERATION
    // =========================================================================

    async moderate(payload, options = {}) {
        return this.execute(
            'moderations.create',
            ({ client, signal }) => client.moderate(
                payload,
                {
                    ...options.requestOptions,
                    signal,
                }
            ),
            options
        );
    }

    // =========================================================================
    // FILES
    // =========================================================================

    async listFiles(query = {}, options = {}) {
        return this.execute(
            'files.list',
            ({ client, signal }) => client.listFiles(
                query,
                {
                    ...options.requestOptions,
                    signal,
                }
            ),
            options
        );
    }

    async retrieveFile(fileId, options = {}) {
        return this.execute(
            'files.retrieve',
            ({ client, signal }) => client.retrieveFile(
                fileId,
                {
                    ...options.requestOptions,
                    signal,
                }
            ),
            options
        );
    }

    async deleteFile(fileId, options = {}) {
        return this.execute(
            'files.delete',
            ({ client, signal }) => client.deleteFile(
                fileId,
                {
                    ...options.requestOptions,
                    signal,
                }
            ),
            options
        );
    }

    // =========================================================================
    // MODELS
    // =========================================================================

    async listModels(options = {}) {
        return this.execute(
            'models.list',
            ({ client, signal }) => client.listModels({
                ...options.requestOptions,
                signal,
            }),
            options
        );
    }

    async retrieveModel(modelId, options = {}) {
        return this.execute(
            'models.retrieve',
            ({ client, signal }) => client.retrieveModel(
                modelId,
                {
                    ...options.requestOptions,
                    signal,
                }
            ),
            options
        );
    }

    // =========================================================================
    // RESPONSES STREAMING
    // =========================================================================

    async createResponseStream(payload, options = {}) {
        if (!this.isReady) {
            throw new OpenAIOrchestratorError(
                'OpenAI client is not ready.',
                {
                    code: CLIENT_ERRORS.NOT_READY,
                    operation: 'responses.stream',
                }
            );
        }

        validateObject(options, 'Stream options');
        validateSignal(options.signal);

        const operation = this.#lifecycle.beginOperation(
            'responses.stream',
            {
                signal: options.signal,
            }
        );

        let stream;

        try {
            stream = await withTimeout(
                ({ signal }) => this.#client.createResponseStream(
                    payload,
                    {
                        ...options.requestOptions,
                        signal,
                    }
                ),
                options.timeout ?? CLIENT_DEFAULTS.STREAM_TIMEOUT_MS,
                {
                    signal: operation.signal,
                    operation: 'responses.stream',
                }
            );
        } catch (error) {
            operation.finish();

            throw normalizeClientError(
                error,
                'responses.stream'
            );
        }

        const source = managedStream(
            stream,
            'responses.stream',
            operation.signal
        );

        const self = this;

        async function* trackedStream() {
            try {
                yield* source;
            } catch (error) {
                throw normalizeClientError(
                    error,
                    'responses.stream'
                );
            } finally {
                operation.finish();
            }
        }

        return trackedStream();
    }

    // =========================================================================
    // HEALTH AND DIAGNOSTICS
    // =========================================================================

    getStatus() {
        return Object.freeze({
            version: this.version,

            initialized: this.#initialized,

            ready: this.isReady,

            closed: this.#closed,

            state: this.state,

            ownsClient: this.#ownsClient,

            lifecycle: this.#lifecycle.getStatus(),

            config: {
                model: this.#client.config?.model,
                embeddingModel: this.#client.config?.embeddingModel,
                moderationModel: this.#client.config?.moderationModel,
                timeout: this.#defaultTimeout,
                maxRetries: this.#defaultRetries,
            },
        });
    }

    getActiveOperations() {
        return this.#lifecycle.getActiveOperations();
    }

    getLifecycleHistory() {
        return this.#lifecycle.getHistory();
    }

    // =========================================================================
    // SHUTDOWN
    // =========================================================================

    async close(options = {}) {
        if (this.#closed) {
            return;
        }

        if (this.#initializationPromise) {
            try {
                await this.#initializationPromise;
            } catch {
                // Continue cleanup after failed initialization.
            }
        }

        try {
            await this.#lifecycle.close({
                timeout: options.timeout ?? this.#shutdownTimeout,
            });
        } finally {
            this.#closed = true;
        }
    }
}

// =============================================================================
// FACTORY
// =============================================================================

export function createManagedOpenAIClient(options = {}) {
    return new MedOrbitsOpenAI(options);
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

const OpenAIClient = Object.freeze({
    version: OPENAI_ORCHESTRATOR_VERSION,

    CLIENT_ERRORS,
    CLIENT_DEFAULTS,

    OpenAIOrchestratorError,

    MedOrbitsOpenAI,

    createManagedOpenAIClient,

    normalizeClientError,
});

export default OpenAIClient;

// =============================================================================
// END OF FILE
// =============================================================================
