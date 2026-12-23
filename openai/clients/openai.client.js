/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File          : /openai/clients/openai.client.js
 * Version       : 8.0.0
 * Project       : MedOrbits Global
 * Project Ver   : 3.2.3
 * Runtime       : Node.js >= 22.19.0
 * Module        : ECMAScript Module
 * SDK           : Official OpenAI Node.js SDK
 * Policy        : MO-OPENAI-CLIENTS-001
 * Classification: Internal Engineering Module
 * Status        : Production Candidate
 *
 * ============================================================================
 * 1. PURPOSE
 * ============================================================================
 *
 * Provides the canonical server-side OpenAI client for MedOrbits Global.
 *
 * Core responsibilities:
 *
 * - Centralized SDK initialization.
 * - Configuration resolution and validation.
 * - Request validation and payload-size enforcement.
 * - Dependency injection and resource ownership.
 * - Request cancellation and timeout handling.
 * - SDK-managed network retries.
 * - Application-safe error normalization.
 * - Streaming operation tracking.
 * - Graceful client shutdown.
 * - Process-level singleton management.
 * - Safe operational diagnostics.
 *
 * ============================================================================
 * 2. SECURITY POLICY
 * ============================================================================
 *
 * - Credentials remain server-side.
 * - Credentials are never returned by configuration getters.
 * - Request and response bodies are never logged.
 * - Provider error messages are not exposed as public error messages.
 * - Raw SDK access requires an explicit method call.
 * - Model-generated output is never treated as authorization.
 * - Tool calls are never executed automatically.
 * - Injected SDK instances remain externally owned by default.
 * - Non-idempotent requests are not automatically retried by this module.
 *
 * ============================================================================
 * 3. RETRY POLICY
 * ============================================================================
 *
 * The official OpenAI SDK owns network retries.
 *
 * This module does not implement another retry loop.
 *
 * This avoids retry multiplication and conflicting retry policies.
 *
 * ============================================================================
 * 4. LIFECYCLE POLICY
 * ============================================================================
 *
 * - New operations are rejected after shutdown begins.
 * - Active ordinary requests are allowed to finish.
 * - Active streams are cancelled during shutdown.
 * - SDK disposal occurs only when this module owns the SDK instance.
 * - A timed-out shutdown does not forcibly close an active SDK resource.
 *
 * ============================================================================
 */

import OpenAI from 'openai';

import {
    CLIENT_DEFAULTS,
    OPENAI_MODELS,
} from './client.constants.js';

import {
    getOpenAIConfig as resolveOpenAIConfig,
} from './client.config.js';

/* ============================================================================
 * 5. VERSION AND PUBLIC CONSTANTS
 * ============================================================================
 */

export const OPENAI_CLIENT_VERSION = '8.0.0';

export const DEFAULT_CONFIG = Object.freeze({
    timeout: CLIENT_DEFAULTS.TIMEOUT_MS,
    maxRetries: CLIENT_DEFAULTS.MAX_RETRIES,
    maxRequestBytes: CLIENT_DEFAULTS.MAX_JSON_PAYLOAD_BYTES,
    logLevel: CLIENT_DEFAULTS.LOG_LEVEL,
    maxConcurrentOperations: CLIENT_DEFAULTS.MAX_CONCURRENT_OPERATIONS,
    shutdownTimeout: CLIENT_DEFAULTS.SHUTDOWN_TIMEOUT_MS,
});

export const OPENAI_ENDPOINTS = Object.freeze({
    RESPONSES: 'responses',
    CHAT_COMPLETIONS: 'chat.completions',
    EMBEDDINGS: 'embeddings',
    MODERATIONS: 'moderations',
    FILES: 'files',
    MODELS: 'models',
});

export const OPENAI_ERRORS = Object.freeze({
    CONFIGURATION_ERROR: 'OPENAI_CONFIGURATION_ERROR',
    INVALID_REQUEST: 'OPENAI_INVALID_REQUEST',
    AUTHENTICATION_ERROR: 'OPENAI_AUTHENTICATION_ERROR',
    AUTHORIZATION_ERROR: 'OPENAI_AUTHORIZATION_ERROR',
    NOT_FOUND_ERROR: 'OPENAI_NOT_FOUND_ERROR',
    RATE_LIMIT_ERROR: 'OPENAI_RATE_LIMIT_ERROR',
    TIMEOUT_ERROR: 'OPENAI_TIMEOUT_ERROR',
    NETWORK_ERROR: 'OPENAI_NETWORK_ERROR',
    ABORTED_ERROR: 'OPENAI_ABORTED_ERROR',
    API_ERROR: 'OPENAI_API_ERROR',
    RESPONSE_ERROR: 'OPENAI_RESPONSE_ERROR',
    RESOURCE_LIMIT_ERROR: 'OPENAI_RESOURCE_LIMIT_ERROR',
    LIFECYCLE_ERROR: 'OPENAI_LIFECYCLE_ERROR',
    SHUTDOWN_ERROR: 'OPENAI_SHUTDOWN_ERROR',
    INTERNAL_ERROR: 'OPENAI_INTERNAL_ERROR',
    UNKNOWN_ERROR: 'OPENAI_UNKNOWN_ERROR',
});

const CLIENT_STATES = Object.freeze({
    OPEN: 'open',
    CLOSING: 'closing',
    CLOSED: 'closed',
});

const MIN_TIMEOUT_MS = 100;
const MAX_TIMEOUT_MS = 300_000;

const MIN_REQUEST_BYTES = 1_024;
const MAX_REQUEST_BYTES = 100 * 1024 * 1024;

const MAX_RETRIES = 10;

const MAX_CONCURRENT_OPERATIONS = 1_000;

const LOCAL_HOSTS = new Set([
    'localhost',
    '127.0.0.1',
    '[::1]',
]);

const ALLOWED_REQUEST_OPTIONS = new Set([
    'timeout',
    'maxRetries',
    'signal',
    'headers',
]);

const CONFIGURATION_KEYS = new Set([
    'apiKey',
    'apiKeyRequired',
    'baseURL',
    'model',
    'embeddingModel',
    'moderationModel',
    'organization',
    'project',
    'timeout',
    'maxRetries',
    'maxJSONPayloadBytes',
    'initializationTimeout',
    'shutdownTimeout',
    'allowCustomBaseURL',
    'allowLocalHTTP',
    'requireHTTPS',
    'logLevel',
]);

/* ============================================================================
 * 6. ERROR CLASS
 * ============================================================================
 */

/**
 * Canonical client-facing error class.
 *
 * Kept in this module for backward compatibility.
 *
 * The shared error module may normalize this class, but should not
 * introduce a competing OpenAIClientError constructor.
 */
export class OpenAIClientError extends Error {
    constructor(message, options = {}) {
        super(message, {
            cause: options.cause,
        });

        this.name = 'OpenAIClientError';

        this.code =
            options.code ?? OPENAI_ERRORS.UNKNOWN_ERROR;

        this.status =
            options.status ?? null;

        this.type =
            options.type ?? null;

        this.requestId =
            options.requestId ?? null;

        this.retryable =
            options.retryable === true;

        this.isOperational =
            options.isOperational !== false;

        Error.captureStackTrace?.(
            this,
            OpenAIClientError
        );
    }

    toJSON() {
        return {
            name: this.name,
            message: this.message,
            code: this.code,
            status: this.status,
            type: this.type,
            requestId: this.requestId,
            retryable: this.retryable,
            isOperational: this.isOperational,
        };
    }
}

/* ============================================================================
 * 7. INTERNAL ERROR HELPERS
 * ============================================================================
 */

function createError(message, code, options = {}) {
    return new OpenAIClientError(message, {
        ...options,
        code,
    });
}

function failConfiguration(message, cause) {
    throw createError(
        message,
        OPENAI_ERRORS.CONFIGURATION_ERROR,
        { cause }
    );
}

function failRequest(message) {
    throw createError(
        message,
        OPENAI_ERRORS.INVALID_REQUEST
    );
}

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

function assertObject(value, name) {
    if (!isPlainObject(value)) {
        failRequest(`${name} must be a plain object.`);
    }
}

function assertNonEmptyString(value, name, maxLength = 4096) {
    if (
        typeof value !== 'string' ||
        value.trim().length === 0 ||
        value.trim().length > maxLength
    ) {
        failRequest(
            `${name} must be a non-empty string within the permitted length.`
        );
    }

    if (/[\u0000-\u001F\u007F]/.test(value)) {
        failRequest(`${name} contains invalid control characters.`);
    }

    return value.trim();
}

function readInteger(value, fallback, name, minimum, maximum) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return fallback;
    }

    const parsed = typeof value === 'number'
        ? value
        : Number(value);

    if (
        !Number.isSafeInteger(parsed) ||
        parsed < minimum ||
        parsed > maximum
    ) {
        failConfiguration(
            `${name} must be an integer between ${minimum} and ${maximum}.`
        );
    }

    return parsed;
}

function readBoolean(value, fallback, name) {
    if (value === undefined || value === null) {
        return fallback;
    }

    if (typeof value !== 'boolean') {
        failConfiguration(`${name} must be a boolean.`);
    }

    return value;
}

function readOptionalString(value, name, maxLength = 4096) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return undefined;
    }

    return assertNonEmptyString(value, name, maxLength);
}

function normalizeInput(value) {
    if (
        typeof value === 'string' &&
        value.trim().length > 0
    ) {
        return;
    }

    if (
        Array.isArray(value) &&
        value.length > 0
    ) {
        return;
    }

    failRequest(
        'Input must be a non-empty string or non-empty array.'
    );
}

/* ============================================================================
 * 8. REQUEST PAYLOAD VALIDATION
 * ============================================================================
 */

/**
 * Serialize a JSON-compatible payload and calculate its UTF-8 size.
 *
 * Request bodies are never logged or returned.
 *
 * Note:
 * JSON.stringify can invoke user-defined toJSON methods. Callers should
 * pass plain JSON data structures, not arbitrary application objects.
 */
function estimateJSONSize(value) {
    let serialized;

    try {
        serialized = JSON.stringify(value);
    } catch (error) {
        throw createError(
            'Request payload cannot be serialized as JSON.',
            OPENAI_ERRORS.INVALID_REQUEST,
            { cause: error }
        );
    }

    if (typeof serialized !== 'string') {
        failRequest('Request payload is not JSON serializable.');
    }

    return Buffer.byteLength(serialized, 'utf8');
}

function validateRequestPayload(payload, maximumBytes) {
    if (!isPlainObject(payload)) {
        failRequest('Request payload must be a plain object.');
    }

    const size = estimateJSONSize(payload);

    if (size > maximumBytes) {
        throw createError(
            'Request payload exceeds the configured size limit.',
            OPENAI_ERRORS.RESOURCE_LIMIT_ERROR
        );
    }

    return size;
}

/* ============================================================================
 * 9. REQUEST OPTIONS
 * ============================================================================
 */

function validateRequestOptions(options = {}) {
    assertObject(options, 'Request options');

    for (const key of Object.keys(options)) {
        if (!ALLOWED_REQUEST_OPTIONS.has(key)) {
            failRequest(
                `Unsupported request option: ${key}.`
            );
        }
    }

    if (
        options.timeout !== undefined &&
        (
            !Number.isSafeInteger(options.timeout) ||
            options.timeout < MIN_TIMEOUT_MS ||
            options.timeout > MAX_TIMEOUT_MS
        )
    ) {
        failRequest(
            `Request timeout must be between ${MIN_TIMEOUT_MS} and ${MAX_TIMEOUT_MS} milliseconds.`
        );
    }

    if (
        options.maxRetries !== undefined &&
        (
            !Number.isSafeInteger(options.maxRetries) ||
            options.maxRetries < 0 ||
            options.maxRetries > MAX_RETRIES
        )
    ) {
        failRequest(
            `Request maxRetries must be between 0 and ${MAX_RETRIES}.`
        );
    }

    if (
        options.signal !== undefined &&
        !(
            typeof AbortSignal !== 'undefined' &&
            options.signal instanceof AbortSignal
        )
    ) {
        failRequest('Request signal must be an AbortSignal.');
    }

    if (
        options.headers !== undefined &&
        !isPlainObject(options.headers) &&
        !(options.headers instanceof Headers)
    ) {
        failRequest(
            'Request headers must be a plain object or Headers instance.'
        );
    }

    return options;
}

/* ============================================================================
 * 10. CONFIGURATION
 * ============================================================================
 */

/**
 * Resolves configuration through client.config.js.
 *
 * This wrapper preserves the original public API while ensuring
 * the configuration implementation has a single owner.
 */
export function getOpenAIConfig(overrides = {}) {
    assertObject(overrides, 'OpenAI configuration overrides');

    const injectedClient = overrides.client ?? null;

    const configOverrides = {};

    for (const [key, value] of Object.entries(overrides)) {
        if (CONFIGURATION_KEYS.has(key)) {
            configOverrides[key] = value;
        }
    }

    configOverrides.apiKeyRequired =
        overrides.apiKeyRequired ?? !injectedClient;

    const config = resolveOpenAIConfig(configOverrides);

    return Object.freeze({
        ...config,

        maxRequestBytes:
            config.maxJSONPayloadBytes ??
            CLIENT_DEFAULTS.MAX_JSON_PAYLOAD_BYTES,

        logLevel:
            config.logLevel ??
            DEFAULT_CONFIG.logLevel,

        model:
            config.model ??
            OPENAI_MODELS.DEFAULT,

        embeddingModel:
            config.embeddingModel ??
            OPENAI_MODELS.EMBEDDING,

        moderationModel:
            config.moderationModel ??
            OPENAI_MODELS.MODERATION,

        shutdownTimeout:
            config.shutdownTimeout ??
            DEFAULT_CONFIG.shutdownTimeout,
    });
}

/* ============================================================================
 * 11. ERROR NORMALIZATION
 * ============================================================================
 */

/**
 * Produces safe application-facing errors.
 *
 * Provider messages are deliberately not copied into the public message.
 * The original error is retained as cause for trusted internal handling.
 */
export function normalizeOpenAIError(error) {
    if (error instanceof OpenAIClientError) {
        return error;
    }

    const status = Number.isInteger(error?.status)
        ? error.status
        : null;

    const name =
        typeof error?.name === 'string'
            ? error.name
            : '';

    const causeCode =
        error?.cause?.code ??
        error?.code ??
        null;

    const isAborted =
        name === 'AbortError' ||
        name === 'CanceledError' ||
        causeCode === 'ABORT_ERR';

    const isTimeout =
        name === 'APIConnectionTimeoutError' ||
        name === 'TimeoutError' ||
        causeCode === 'ETIMEDOUT' ||
        causeCode === 'UND_ERR_CONNECT_TIMEOUT';

    const isNetwork =
        name === 'APIConnectionError' ||
        [
            'ECONNRESET',
            'ECONNREFUSED',
            'EAI_AGAIN',
            'ENOTFOUND',
            'ENETUNREACH',
            'EHOSTUNREACH',
        ].includes(causeCode);

    let code = OPENAI_ERRORS.UNKNOWN_ERROR;
    let message = 'OpenAI operation failed.';

    if (isAborted) {
        code = OPENAI_ERRORS.ABORTED_ERROR;
        message = 'OpenAI operation was cancelled.';
    } else if (isTimeout) {
        code = OPENAI_ERRORS.TIMEOUT_ERROR;
        message = 'OpenAI operation timed out.';
    } else if (status === 401) {
        code = OPENAI_ERRORS.AUTHENTICATION_ERROR;
        message = 'OpenAI authentication failed.';
    } else if (status === 403) {
        code = OPENAI_ERRORS.AUTHORIZATION_ERROR;
        message = 'OpenAI access was denied.';
    } else if (status === 404) {
        code = OPENAI_ERRORS.NOT_FOUND_ERROR;
        message = 'The requested OpenAI resource was not found.';
    } else if (status === 429) {
        code = OPENAI_ERRORS.RATE_LIMIT_ERROR;
        message = 'OpenAI rate limit was reached.';
    } else if (status !== null && status >= 400) {
        code = OPENAI_ERRORS.API_ERROR;
        message = 'OpenAI rejected the request.';
    } else if (isNetwork) {
        code = OPENAI_ERRORS.NETWORK_ERROR;
        message = 'OpenAI network communication failed.';
    }

    const requestId =
        error?.requestID ??
        error?.request_id ??
        error?.requestId ??
        error?.headers?.get?.('x-request-id') ??
        null;

    const type =
        error?.type ??
        error?.error?.type ??
        null;

    const retryable =
        status === 408 ||
        status === 409 ||
        status === 429 ||
        (status !== null && status >= 500) ||
        isTimeout ||
        isNetwork;

    return createError(message, code, {
        status,
        type,
        requestId,
        retryable,
        cause: error,
    });
}

/* ============================================================================
 * 12. STREAM LIFECYCLE WRAPPER
 * ============================================================================
 */

/**
 * Wraps an async iterable and tracks its entire consumption lifetime.
 *
 * This prevents close() from disposing an owned SDK while a stream
 * is still being consumed.
 *
 * A stream is single-consumer.
 */
function createTrackedStream(stream, onFinish) {
    if (
        !stream ||
        typeof stream[Symbol.asyncIterator] !== 'function'
    ) {
        onFinish();

        throw createError(
            'OpenAI returned an invalid streaming response.',
            OPENAI_ERRORS.RESPONSE_ERROR
        );
    }

    let consumed = false;
    let finished = false;

    const finish = () => {
        if (!finished) {
            finished = true;
            onFinish();
        }
    };

    return Object.freeze({
        [Symbol.asyncIterator]() {
            if (consumed) {
                throw createError(
                    'This OpenAI stream has already been consumed.',
                    OPENAI_ERRORS.STREAM_ERROR
                );
            }

            consumed = true;

            const iterator = stream[Symbol.asyncIterator]();

            return {
                async next() {
                    try {
                        const result = await iterator.next();

                        if (result.done) {
                            finish();
                        }

                        return result;
                    } catch (error) {
                        finish();
                        throw normalizeOpenAIError(error);
                    }
                },

                async return(value) {
                    try {
                        if (typeof iterator.return === 'function') {
                            return await iterator.return(value);
                        }

                        return {
                            done: true,
                            value,
                        };
                    } finally {
                        finish();
                    }
                },

                async throw(error) {
                    try {
                        if (typeof iterator.throw === 'function') {
                            return await iterator.throw(error);
                        }

                        throw error;
                    } finally {
                        finish();
                    }
                },
            };
        },
    });
}

/* ============================================================================
 * 13. CLIENT CLASS
 * ============================================================================
 */

export class MedOrbitsOpenAIClient {
    #config;

    #client;

    #ownsClient;

    #state = CLIENT_STATES.OPEN;

    #activeOperations = new Set();

    #activeStreams = new Set();

    #closePromise = null;

    #closeController = new AbortController();

    constructor(options = {}) {
        assertObject(options, 'Client options');

        const injectedClient = options.client ?? null;

        if (
            injectedClient !== null &&
            (
                typeof injectedClient !== 'object' ||
                injectedClient === null
            )
        ) {
            failConfiguration(
                'Injected OpenAI client must be an object.'
            );
        }

        this.#config = getOpenAIConfig({
            ...options,
            apiKeyRequired: options.apiKeyRequired ?? !injectedClient,
        });

        this.#ownsClient = injectedClient
            ? options.ownsClient === true
            : true;

        if (injectedClient) {
            this.#client = injectedClient;
        } else {
            const sdkOptions = {
                apiKey: this.#config.apiKey,
                timeout: this.#config.timeout,
                maxRetries: this.#config.maxRetries,
            };

            if (this.#config.baseURL) {
                sdkOptions.baseURL = this.#config.baseURL;
            }

            if (this.#config.organization) {
                sdkOptions.organization = this.#config.organization;
            }

            if (this.#config.project) {
                sdkOptions.project = this.#config.project;
            }

            this.#client = new OpenAI(sdkOptions);
        }

        this.#assertSDKInterface();
    }

    /* ------------------------------------------------------------------------
     * 13.1 Public properties
     * ---------------------------------------------------------------------- */

    get isClosed() {
        return this.#state === CLIENT_STATES.CLOSED;
    }

    get isClosing() {
        return this.#state === CLIENT_STATES.CLOSING;
    }

    get state() {
        return this.#state;
    }

    get ownsClient() {
        return this.#ownsClient;
    }

    get activeOperations() {
        return this.#activeOperations.size;
    }

    get activeStreams() {
        return this.#activeStreams.size;
    }

    get config() {
        const {
            apiKey,
            ...safeConfig
        } = this.#config;

        return Object.freeze({
            ...safeConfig,
            apiKeyConfigured: Boolean(apiKey),
        });
    }

    /* ------------------------------------------------------------------------
     * 13.2 SDK interface validation
     * ---------------------------------------------------------------------- */

    #assertSDKInterface() {
        const required = [
            ['responses', 'create'],
            ['responses', 'retrieve'],
            ['responses', 'delete'],
            ['chat', 'completions', 'create'],
            ['embeddings', 'create'],
            ['moderations', 'create'],
            ['files', 'list'],
            ['files', 'retrieve'],
            ['files', 'delete'],
            ['models', 'list'],
            ['models', 'retrieve'],
        ];

        for (const path of required) {
            let current = this.#client;

            for (const segment of path) {
                current = current?.[segment];
            }

            if (typeof current !== 'function') {
                failConfiguration(
                    `Injected OpenAI SDK is missing the required method: ${path.join('.')}.`
                );
            }
        }
    }

    /* ------------------------------------------------------------------------
     * 13.3 Internal guards
     * ---------------------------------------------------------------------- */

    #assertOpen() {
        if (this.#state !== CLIENT_STATES.OPEN) {
            throw createError(
                'OpenAI client is not accepting new operations.',
                OPENAI_ERRORS.LIFECYCLE_ERROR
            );
        }
    }

    #resolveModel(model, configuredModel, name) {
        const selected = model ?? configuredModel;

        if (
            typeof selected !== 'string' ||
            selected.trim().length === 0
        ) {
            failConfiguration(`${name} is not configured.`);
        }

        return assertNonEmptyString(selected, name, 128);
    }

    #validatePayload(payload) {
        return validateRequestPayload(
            payload,
            this.#config.maxRequestBytes
        );
    }

    #requestOptions(options = {}) {
        return validateRequestOptions(options);
    }

    #assertOperationCapacity() {
        if (
            this.#activeOperations.size >=
            (
                this.#config.maxConcurrentOperations ??
                DEFAULT_CONFIG.maxConcurrentOperations
            )
        ) {
            throw createError(
                'Maximum concurrent OpenAI operations reached.',
                OPENAI_ERRORS.RESOURCE_LIMIT_ERROR
            );
        }
    }

    #registerOperation(task) {
        this.#assertOpen();
        this.#assertOperationCapacity();

        const tracked = Promise.resolve(task);

        this.#activeOperations.add(tracked);

        tracked.finally(() => {
            this.#activeOperations.delete(tracked);
        }).catch(() => {
            // The original operation promise remains responsible
            // for propagating its rejection to the caller.
        });

        return tracked;
    }

    async #execute(operation) {
        this.#assertOpen();
        this.#assertOperationCapacity();

        let task;

        try {
            task = Promise.resolve().then(operation);
        } catch (error) {
            throw normalizeOpenAIError(error);
        }

        return this.#registerOperation(
            task.catch((error) => {
                throw normalizeOpenAIError(error);
            })
        );
    }

    #composeRequestOptions(options, streamController = null) {
        const result = {
            ...options,
        };

        const signals = [];

        if (options.signal) {
            signals.push(options.signal);
        }

        if (streamController) {
            signals.push(streamController.signal);
        }

        if (signals.length === 1) {
            result.signal = signals[0];
        } else if (signals.length > 1) {
            result.signal = AbortSignal.any(signals);
        }

        return result;
    }

    /* ------------------------------------------------------------------------
     * 13.4 Responses API
     * ---------------------------------------------------------------------- */

    async createResponse(params = {}, requestOptions = {}) {
        assertObject(params, 'Responses request');

        if (params.input === undefined || params.input === null) {
            failRequest('Responses API input is required.');
        }

        const payload = {
            ...params,
            model: this.#resolveModel(
                params.model,
                this.#config.model,
                'OpenAI model'
            ),
        };

        this.#validatePayload(payload);

        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.responses.create(
                payload,
                this.#composeRequestOptions(options)
            )
        );
    }

    async retrieveResponse(responseId, requestOptions = {}) {
        assertNonEmptyString(responseId, 'Response ID');

        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.responses.retrieve(
                responseId,
                this.#composeRequestOptions(options)
            )
        );
    }

    async deleteResponse(responseId, requestOptions = {}) {
        assertNonEmptyString(responseId, 'Response ID');

        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.responses.delete(
                responseId,
                this.#composeRequestOptions(options)
            )
        );
    }

    /**
     * Creates a tracked Responses API stream.
     *
     * The returned async iterable must be consumed or explicitly
     * cancelled by the caller.
     *
     * Stream lifetime remains tracked until completion or cancellation.
     */
    async createResponseStream(params = {}, requestOptions = {}) {
        assertObject(params, 'Responses streaming request');

        if (params.input === undefined || params.input === null) {
            failRequest('Responses streaming input is required.');
        }

        const payload = {
            ...params,
            model: this.#resolveModel(
                params.model,
                this.#config.model,
                'OpenAI model'
            ),
            stream: true,
        };

        this.#validatePayload(payload);

        const options = this.#requestOptions(requestOptions);

        this.#assertOpen();
        this.#assertOperationCapacity();

        const streamController = new AbortController();

        this.#activeStreams.add(streamController);

        let finished = false;

        const finish = () => {
            if (!finished) {
                finished = true;
                this.#activeStreams.delete(streamController);
            }
        };

        const task = Promise.resolve().then(() =>
            this.#client.responses.create(
                payload,
                this.#composeRequestOptions(options, streamController)
            )
        );

        const trackedTask = this.#registerOperation(
            task.catch((error) => {
                finish();
                throw normalizeOpenAIError(error);
            })
        );

        try {
            const stream = await trackedTask;

            if (streamController.signal.aborted) {
                finish();

                throw createError(
                    'OpenAI stream was cancelled during initialization.',
                    OPENAI_ERRORS.ABORTED_ERROR
                );
            }

            return createTrackedStream(stream, finish);
        } catch (error) {
            finish();
            throw normalizeOpenAIError(error);
        }
    }

    /* ------------------------------------------------------------------------
     * 13.5 Chat Completions API
     * ---------------------------------------------------------------------- */

    async createChatCompletion(params = {}, requestOptions = {}) {
        assertObject(params, 'Chat completion request');

        if (
            !Array.isArray(params.messages) ||
            params.messages.length === 0
        ) {
            failRequest('Chat completion messages are required.');
        }

        const payload = {
            ...params,
            model: this.#resolveModel(
                params.model,
                this.#config.model,
                'OpenAI model'
            ),
        };

        this.#validatePayload(payload);

        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.chat.completions.create(
                payload,
                this.#composeRequestOptions(options)
            )
        );
    }

    /* ------------------------------------------------------------------------
     * 13.6 Embeddings API
     * ---------------------------------------------------------------------- */

    async createEmbedding(params = {}, requestOptions = {}) {
        assertObject(params, 'Embedding request');

        normalizeInput(params.input);

        const payload = {
            ...params,
            model: this.#resolveModel(
                params.model,
                this.#config.embeddingModel,
                'Embedding model'
            ),
        };

        this.#validatePayload(payload);

        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.embeddings.create(
                payload,
                this.#composeRequestOptions(options)
            )
        );
    }

    /* ------------------------------------------------------------------------
     * 13.7 Moderation API
     * ---------------------------------------------------------------------- */

    async moderate(params = {}, requestOptions = {}) {
        assertObject(params, 'Moderation request');

        normalizeInput(params.input);

        const payload = {
            ...params,
            model: this.#resolveModel(
                params.model,
                this.#config.moderationModel,
                'Moderation model'
            ),
        };

        this.#validatePayload(payload);

        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.moderations.create(
                payload,
                this.#composeRequestOptions(options)
            )
        );
    }

    /* ------------------------------------------------------------------------
     * 13.8 Files API
     * ---------------------------------------------------------------------- */

    async listFiles(params = {}, requestOptions = {}) {
        assertObject(params, 'File listing parameters');

        this.#validatePayload(params);

        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.files.list(
                params,
                this.#composeRequestOptions(options)
            )
        );
    }

    async retrieveFile(fileId, requestOptions = {}) {
        assertNonEmptyString(fileId, 'File ID');

        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.files.retrieve(
                fileId,
                this.#composeRequestOptions(options)
            )
        );
    }

    async deleteFile(fileId, requestOptions = {}) {
        assertNonEmptyString(fileId, 'File ID');

        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.files.delete(
                fileId,
                this.#composeRequestOptions(options)
            )
        );
    }

    /* ------------------------------------------------------------------------
     * 13.9 Models API
     * ---------------------------------------------------------------------- */

    async listModels(requestOptions = {}) {
        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.models.list(
                this.#composeRequestOptions(options)
            )
        );
    }

    async retrieveModel(modelId, requestOptions = {}) {
        assertNonEmptyString(modelId, 'Model ID');

        const options = this.#requestOptions(requestOptions);

        return this.#execute(() =>
            this.#client.models.retrieve(
                modelId,
                this.#composeRequestOptions(options)
            )
        );
    }

    /* ------------------------------------------------------------------------
     * 13.10 Explicit SDK access
     * ---------------------------------------------------------------------- */

    /**
     * Returns the underlying SDK instance.
     *
     * This bypasses application-level request validation,
     * payload-size enforcement, and normalized operation handling.
     *
     * Restrict this method to trusted server-side integrations.
     */
    getSDKClient() {
        this.#assertOpen();

        return this.#client;
    }

    /* ------------------------------------------------------------------------
     * 13.11 Graceful shutdown
     * ---------------------------------------------------------------------- */

    async close(options = {}) {
        assertObject(options, 'Close options');

        if (this.#state === CLIENT_STATES.CLOSED) {
            return;
        }

        if (this.#closePromise) {
            return this.#closePromise;
        }

        const timeout = readInteger(
            options.timeout,
            this.#config.shutdownTimeout,
            'shutdown timeout',
            MIN_TIMEOUT_MS,
            MAX_TIMEOUT_MS
        );

        this.#state = CLIENT_STATES.CLOSING;

        this.#closePromise = (async () => {
            /*
             * Streams are cancelled because their consumers may otherwise
             * keep the SDK alive indefinitely.
             */
            for (const controller of this.#activeStreams) {
                if (!controller.signal.aborted) {
                    controller.abort(
                        new Error('OpenAI client is shutting down.')
                    );
                }
            }

            const deadline = Date.now() + timeout;

            while (this.#activeOperations.size > 0) {
                const remaining = deadline - Date.now();

                if (remaining <= 0) {
                    throw createError(
                        'OpenAI client shutdown timed out while operations remained active. The SDK was not forcibly closed.',
                        OPENAI_ERRORS.SHUTDOWN_ERROR
                    );
                }

                const snapshot = [...this.#activeOperations];

                let timer;

                try {
                    await Promise.race([
                        Promise.allSettled(snapshot),

                        new Promise((_, reject) => {
                            timer = setTimeout(() => {
                                reject(
                                    createError(
                                        'OpenAI client shutdown exceeded its configured timeout.',
                                        OPENAI_ERRORS.SHUTDOWN_ERROR
                                    )
                                );
                            }, remaining);

                            timer.unref?.();
                        }),
                    ]);
                } finally {
                    clearTimeout(timer);
                }
            }

            if (
                this.#ownsClient &&
                typeof this.#client.close === 'function'
            ) {
                try {
                    await this.#client.close();
                } catch (error) {
                    throw normalizeOpenAIError(error);
                }
            }

            this.#state = CLIENT_STATES.CLOSED;
        })();

        try {
            await this.#closePromise;
        } catch (error) {
            /*
             * Do not dispose the SDK if active operations remain.
             * Allow a later close() call to retry the drain.
             */
            this.#closePromise = null;

            if (this.#activeOperations.size === 0) {
                this.#state = CLIENT_STATES.CLOSING;
            }

            throw normalizeOpenAIError(error);
        }
    }
}

/* ============================================================================
 * 14. SINGLETON MANAGEMENT
 * ============================================================================
 */

let singletonInstance = null;

let singletonResetPromise = null;

/**
 * Creates an independently owned client.
 *
 * The caller must close this instance when it is no longer needed.
 */
export function createOpenAIClient(options = {}) {
    return new MedOrbitsOpenAIClient(options);
}

/**
 * Returns the process-level singleton.
 *
 * Options are applied only during first initialization.
 */
export function getOpenAIClient(options = {}) {
    if (singletonResetPromise) {
        throw createError(
            'OpenAI singleton is currently shutting down.',
            OPENAI_ERRORS.LIFECYCLE_ERROR
        );
    }

    if (!singletonInstance) {
        singletonInstance = createOpenAIClient(options);
    }

    if (
        singletonInstance.isClosed ||
        singletonInstance.isClosing
    ) {
        throw createError(
            'OpenAI singleton is not available.',
            OPENAI_ERRORS.LIFECYCLE_ERROR
        );
    }

    return singletonInstance;
}

/**
 * Gracefully disposes the process-level singleton.
 *
 * Concurrent reset requests share the same shutdown operation.
 */
export async function resetOpenAIClient(options = {}) {
    if (singletonResetPromise) {
        return singletonResetPromise;
    }

    const current = singletonInstance;

    if (!current) {
        return;
    }

    singletonInstance = null;

    singletonResetPromise = current.close(options);

    try {
        await singletonResetPromise;
    } catch (error) {
        /*
         * Restore the reference when shutdown fails so callers can
         * retry shutdown instead of losing access to the instance.
         */
        if (!singletonInstance) {
            singletonInstance = current;
        }

        throw error;
    } finally {
        singletonResetPromise = null;
    }
}

/* ============================================================================
 * 15. CONVENIENCE API
 * ============================================================================
 */

export async function createOpenAIResponse(params, requestOptions) {
    return getOpenAIClient().createResponse(
        params,
        requestOptions
    );
}

export async function createOpenAIResponseStream(
    params,
    requestOptions
) {
    return getOpenAIClient().createResponseStream(
        params,
        requestOptions
    );
}

export async function createOpenAIChatCompletion(
    params,
    requestOptions
) {
    return getOpenAIClient().createChatCompletion(
        params,
        requestOptions
    );
}

export async function createOpenAIEmbedding(
    params,
    requestOptions
) {
    return getOpenAIClient().createEmbedding(
        params,
        requestOptions
    );
}

export async function moderateOpenAIInput(
    params,
    requestOptions
) {
    return getOpenAIClient().moderate(
        params,
        requestOptions
    );
}

/* ============================================================================
 * 16. STATUS AND DIAGNOSTICS
 * ============================================================================
 */

/**
 * Returns local configuration and lifecycle diagnostics.
 *
 * This function does not contact OpenAI.
 *
 * It does not verify:
 * - API key validity.
 * - Account permissions.
 * - Model availability.
 * - Provider connectivity.
 * - Current rate limits.
 */
export function getOpenAIClientStatus() {
    const client = singletonInstance;

    const config = client?.config ?? null;

    const environmentKeyConfigured =
        typeof process.env.OPENAI_API_KEY === 'string' &&
        process.env.OPENAI_API_KEY.trim().length > 0;

    return Object.freeze({
        provider: 'openai',

        version: OPENAI_CLIENT_VERSION,

        configured: config
            ? config.apiKeyConfigured
            : environmentKeyConfigured,

        initialized: client !== null,

        state: client?.state ?? 'uninitialized',

        ownsClient: client?.ownsClient ?? false,

        activeOperations: client?.activeOperations ?? 0,

        activeStreams: client?.activeStreams ?? 0,

        modelConfigured: Boolean(
            config?.model ??
            process.env.OPENAI_MODEL
        ),

        embeddingModelConfigured: Boolean(
            config?.embeddingModel ??
            process.env.OPENAI_EMBEDDING_MODEL
        ),

        moderationModelConfigured: Boolean(
            config?.moderationModel ??
            process.env.OPENAI_MODERATION_MODEL ??
            OPENAI_MODELS.MODERATION
        ),

        connectivityVerified: false,
    });
}

/* ============================================================================
 * 17. DEFAULT EXPORT
 * ============================================================================
 */

const OpenAIClient = Object.freeze({
    MedOrbitsOpenAIClient,

    OpenAIClientError,

    OPENAI_CLIENT_VERSION,

    DEFAULT_CONFIG,

    OPENAI_ENDPOINTS,

    OPENAI_ERRORS,

    createOpenAIClient,

    getOpenAIClient,

    resetOpenAIClient,

    getOpenAIConfig,

    getOpenAIClientStatus,

    normalizeOpenAIError,

    createOpenAIResponse,

    createOpenAIResponseStream,

    createOpenAIChatCompletion,

    createOpenAIEmbedding,

    moderateOpenAIInput,
});

export default OpenAIClient;

/* ============================================================================
 * END OF FILE
 * ============================================================================
 */
