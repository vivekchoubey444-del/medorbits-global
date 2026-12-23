/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File        : client.validation.js
 * Directory   : /openai/clients/
 * Version     : 5.0.0
 * Project     : MedOrbits Global
 * Project Ver : 3.2.3
 * Module      : ECMAScript Module
 * Runtime     : Node.js >=22.19.0
 * Policy      : MO-OPENAI-CLIENTS-001
 * Classification: Internal Engineering Module
 *
 * PURPOSE
 *
 * Centralized validation utilities for the MedOrbits OpenAI client layer.
 *
 * RESPONSIBILITIES
 *
 * 1. Validate configuration objects.
 * 2. Validate request payloads.
 * 3. Validate input values.
 * 4. Validate model identifiers.
 * 5. Validate request options.
 * 6. Validate AbortSignal-compatible values.
 * 7. Validate JSON-serializable payloads.
 * 8. Enforce configurable payload-size limits.
 * 9. Validate pagination and numeric limits.
 * 10. Validate structured tool definitions.
 * 11. Provide consistent validation errors.
 * 12. Prevent unsafe assumptions about external input.
 *
 * SECURITY
 *
 * - No credentials are read.
 * - No network operations are performed.
 * - No SDK client is initialized.
 * - No request data is logged.
 * - No input is executed.
 * - No model-generated content is trusted as authorization.
 *
 * IMPORTANT
 *
 * This module validates request structure. It does not replace application
 * authentication, authorization, tenant isolation, business validation,
 * or provider-side validation.
 *
 * ============================================================================
 */

/* ============================================================================
 * 1. CONSTANTS
 * ============================================================================
 */

export const CLIENT_VALIDATION_VERSION = '5.0.0';

export const VALIDATION_ERRORS = Object.freeze({
    INVALID_TYPE: 'OPENAI_INVALID_TYPE',
    INVALID_VALUE: 'OPENAI_INVALID_VALUE',
    INVALID_CONFIGURATION: 'OPENAI_INVALID_CONFIGURATION',
    INVALID_REQUEST: 'OPENAI_INVALID_REQUEST',
    INVALID_INPUT: 'OPENAI_INVALID_INPUT',
    INVALID_MODEL: 'OPENAI_INVALID_MODEL',
    INVALID_SIGNAL: 'OPENAI_INVALID_SIGNAL',
    INVALID_SCHEMA: 'OPENAI_INVALID_SCHEMA',
    INVALID_TOOL: 'OPENAI_INVALID_TOOL',
    PAYLOAD_TOO_LARGE: 'OPENAI_PAYLOAD_TOO_LARGE',
    PAYLOAD_NOT_SERIALIZABLE: 'OPENAI_PAYLOAD_NOT_SERIALIZABLE',
    UNSUPPORTED_VALUE: 'OPENAI_UNSUPPORTED_VALUE',
});

export const VALIDATION_DEFAULTS = Object.freeze({
    minTimeoutMs: 1_000,
    maxTimeoutMs: 300_000,
    minRetries: 0,
    maxRetries: 10,
    minPayloadBytes: 1_024,
    maxPayloadBytes: 10 * 1024 * 1024,
    maxModelLength: 256,
    maxInputStringLength: 1_000_000,
    maxArrayItems: 100_000,
    maxToolCount: 64,
    maxToolNameLength: 64,
    maxIdentifierLength: 512,
    maxPaginationLimit: 1_000,
});

const FORBIDDEN_KEYS = new Set([
    '__proto__',
    'prototype',
    'constructor',
]);

const VALID_TOOL_NAME = /^[a-zA-Z0-9_-]+$/;

const VALID_MODEL_IDENTIFIER = /^[^\s\u0000-\u001F\u007F]+$/;

/* ============================================================================
 * 2. CUSTOM VALIDATION ERROR
 * ============================================================================
 */

export class OpenAIValidationError extends TypeError {
    constructor(message, options = {}) {
        super(message, {
            cause: options.cause,
        });

        this.name = 'OpenAIValidationError';

        this.code =
            options.code || VALIDATION_ERRORS.INVALID_REQUEST;

        this.field =
            options.field ?? null;

        this.isOperational = true;

        Error.captureStackTrace?.(
            this,
            OpenAIValidationError
        );
    }

    toJSON() {
        return {
            name: this.name,
            message: this.message,
            code: this.code,
            field: this.field,
            isOperational: this.isOperational,
        };
    }
}

/* ============================================================================
 * 3. INTERNAL VALIDATION HELPERS
 * ============================================================================
 */

function fail(
    message,
    code = VALIDATION_ERRORS.INVALID_REQUEST,
    field = null,
    cause = undefined
) {
    throw new OpenAIValidationError(message, {
        code,
        field,
        cause,
    });
}

function hasOwn(object, property) {
    return Object.prototype.hasOwnProperty.call(
        object,
        property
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

function assertPlainObject(value, name = 'Value') {
    if (!isPlainObject(value)) {
        fail(
            `${name} must be a plain object.`,
            VALIDATION_ERRORS.INVALID_TYPE,
            name
        );
    }

    return value;
}

function assertArray(value, name = 'Value') {
    if (!Array.isArray(value)) {
        fail(
            `${name} must be an array.`,
            VALIDATION_ERRORS.INVALID_TYPE,
            name
        );
    }

    return value;
}

function assertSafeInteger(
    value,
    name,
    minimum,
    maximum
) {
    if (
        !Number.isSafeInteger(value) ||
        value < minimum ||
        value > maximum
    ) {
        fail(
            `${name} must be an integer between ${minimum} and ${maximum}.`,
            VALIDATION_ERRORS.INVALID_VALUE,
            name
        );
    }

    return value;
}

function assertFiniteNumber(value, name) {
    if (
        typeof value !== 'number' ||
        !Number.isFinite(value)
    ) {
        fail(
            `${name} must be a finite number.`,
            VALIDATION_ERRORS.INVALID_TYPE,
            name
        );
    }

    return value;
}

function assertString(
    value,
    name,
    options = {}
) {
    const {
        minLength = 1,
        maxLength = Infinity,
        trim = true,
        allowEmpty = false,
    } = options;

    if (typeof value !== 'string') {
        fail(
            `${name} must be a string.`,
            VALIDATION_ERRORS.INVALID_TYPE,
            name
        );
    }

    const normalized = trim
        ? value.trim()
        : value;

    if (!allowEmpty && normalized.length === 0) {
        fail(
            `${name} cannot be empty.`,
            VALIDATION_ERRORS.INVALID_VALUE,
            name
        );
    }

    if (normalized.length < minLength) {
        fail(
            `${name} is shorter than the permitted length.`,
            VALIDATION_ERRORS.INVALID_VALUE,
            name
        );
    }

    if (normalized.length > maxLength) {
        fail(
            `${name} exceeds the maximum permitted length.`,
            VALIDATION_ERRORS.INVALID_VALUE,
            name
        );
    }

    return normalized;
}

function assertNoForbiddenKeys(value, path = 'payload') {
    if (Array.isArray(value)) {
        for (let index = 0; index < value.length; index += 1) {
            assertNoForbiddenKeys(
                value[index],
                `${path}[${index}]`
            );
        }

        return;
    }

    if (!isPlainObject(value)) {
        return;
    }

    for (const key of Object.keys(value)) {
        if (FORBIDDEN_KEYS.has(key)) {
            fail(
                `Forbidden property detected at ${path}.${key}.`,
                VALIDATION_ERRORS.INVALID_VALUE,
                `${path}.${key}`
            );
        }

        assertNoForbiddenKeys(
            value[key],
            `${path}.${key}`
        );
    }
}

/* ============================================================================
 * 4. OBJECT VALIDATION
 * ============================================================================
 */

/**
 * Validates a plain object and optionally rejects unknown properties.
 *
 * This helper does not mutate the input.
 */
export function validateObject(
    value,
    options = {}
) {
    const {
        name = 'Object',
        allowedKeys,
        requiredKeys = [],
        rejectUnknown = false,
        rejectForbidden = true,
    } = options;

    assertPlainObject(value, name);

    if (rejectForbidden) {
        assertNoForbiddenKeys(value, name);
    }

    if (allowedKeys !== undefined) {
        assertArray(allowedKeys, 'allowedKeys');

        const allowed = new Set(allowedKeys);

        for (const key of requiredKeys) {
            if (!allowed.has(key)) {
                fail(
                    `Required key "${key}" is not in the allowed key list.`,
                    VALIDATION_ERRORS.INVALID_CONFIGURATION,
                    key
                );
            }
        }

        for (const key of requiredKeys) {
            if (!hasOwn(value, key)) {
                fail(
                    `${name} is missing required property "${key}".`,
                    VALIDATION_ERRORS.INVALID_VALUE,
                    key
                );
            }
        }

        if (rejectUnknown) {
            for (const key of Object.keys(value)) {
                if (!allowed.has(key)) {
                    fail(
                        `${name} contains unsupported property "${key}".`,
                        VALIDATION_ERRORS.INVALID_VALUE,
                        key
                    );
                }
            }
        }
    } else if (requiredKeys.length > 0) {
        for (const key of requiredKeys) {
            if (!hasOwn(value, key)) {
                fail(
                    `${name} is missing required property "${key}".`,
                    VALIDATION_ERRORS.INVALID_VALUE,
                    key
                );
            }
        }
    }

    return value;
}

/* ============================================================================
 * 5. STRING AND IDENTIFIER VALIDATION
 * ============================================================================
 */

export function validateNonEmptyString(
    value,
    name = 'Value',
    options = {}
) {
    return assertString(value, name, options);
}

export function validateIdentifier(
    value,
    name = 'Identifier'
) {
    return assertString(value, name, {
        minLength: 1,
        maxLength: VALIDATION_DEFAULTS.maxIdentifierLength,
        trim: true,
    });
}

export function validateModelIdentifier(value) {
    const model = assertString(value, 'Model identifier', {
        minLength: 1,
        maxLength: VALIDATION_DEFAULTS.maxModelLength,
        trim: true,
    });

    if (!VALID_MODEL_IDENTIFIER.test(model)) {
        fail(
            'Model identifier contains unsupported characters.',
            VALIDATION_ERRORS.INVALID_MODEL,
            'model'
        );
    }

    return model;
}

/**
 * Validates an application-defined model allowlist.
 *
 * An allowlist is optional. The module does not invent or assume
 * a list of currently available provider models.
 */
export function validateModelAllowlist(
    model,
    allowedModels
) {
    const normalized = validateModelIdentifier(model);

    assertArray(allowedModels, 'allowedModels');

    const normalizedModels = allowedModels.map(
        (item) => validateModelIdentifier(item)
    );

    if (!normalizedModels.includes(normalized)) {
        fail(
            'Requested model is not permitted by the application allowlist.',
            VALIDATION_ERRORS.INVALID_MODEL,
            'model'
        );
    }

    return normalized;
}

/* ============================================================================
 * 6. INPUT VALIDATION
 * ============================================================================
 */

export function validateInput(
    input,
    options = {}
) {
    const {
        maxStringLength =
            VALIDATION_DEFAULTS.maxInputStringLength,
        maxArrayItems =
            VALIDATION_DEFAULTS.maxArrayItems,
        allowEmpty = false,
    } = options;

    if (typeof input === 'string') {
        const normalized = allowEmpty
            ? input
            : input.trim();

        if (!allowEmpty && normalized.length === 0) {
            fail(
                'Input cannot be empty.',
                VALIDATION_ERRORS.INVALID_INPUT,
                'input'
            );
        }

        if (normalized.length > maxStringLength) {
            fail(
                'Input exceeds the maximum permitted string length.',
                VALIDATION_ERRORS.INVALID_INPUT,
                'input'
            );
        }

        return input;
    }

    if (Array.isArray(input)) {
        if (!allowEmpty && input.length === 0) {
            fail(
                'Input array cannot be empty.',
                VALIDATION_ERRORS.INVALID_INPUT,
                'input'
            );
        }

        if (input.length > maxArrayItems) {
            fail(
                'Input array exceeds the maximum permitted item count.',
                VALIDATION_ERRORS.INVALID_INPUT,
                'input'
            );
        }

        assertNoForbiddenKeys(input, 'input');

        return input;
    }

    fail(
        'Input must be a string or array.',
        VALIDATION_ERRORS.INVALID_INPUT,
        'input'
    );
}

/* ============================================================================
 * 7. JSON PAYLOAD VALIDATION
 * ============================================================================
 */

/**
 * Validates JSON-compatible data and calculates its UTF-8 serialized size.
 *
 * This is intended for ordinary JSON API payloads.
 *
 * It is not intended for:
 * - File streams.
 * - Multipart upload bodies.
 * - Readable streams.
 * - FormData.
 * - Binary file content.
 *
 * Those require transport-specific size limits.
 */
export function validateJSONPayload(
    payload,
    options = {}
) {
    const {
        maxBytes = VALIDATION_DEFAULTS.maxPayloadBytes,
        name = 'Request payload',
        rejectForbidden = true,
    } = options;

    assertPlainObject(payload, name);

    assertSafeInteger(
        maxBytes,
        'maxBytes',
        1,
        MAX_SAFE_PAYLOAD_LIMIT
    );

    if (rejectForbidden) {
        assertNoForbiddenKeys(payload, name);
    }

    let serialized;

    try {
        serialized = JSON.stringify(payload);
    } catch (error) {
        fail(
            'Request payload cannot be serialized as JSON.',
            VALIDATION_ERRORS.PAYLOAD_NOT_SERIALIZABLE,
            name,
            error
        );
    }

    if (typeof serialized !== 'string') {
        fail(
            'Request payload did not produce a JSON string.',
            VALIDATION_ERRORS.PAYLOAD_NOT_SERIALIZABLE,
            name
        );
    }

    const bytes = Buffer.byteLength(serialized, 'utf8');

    if (bytes > maxBytes) {
        fail(
            `Request payload exceeds the ${maxBytes}-byte limit.`,
            VALIDATION_ERRORS.PAYLOAD_TOO_LARGE,
            name
        );
    }

    return Object.freeze({
        valid: true,
        bytes,
        maxBytes,
        serialized,
    });
}

const MAX_SAFE_PAYLOAD_LIMIT = 100 * 1024 * 1024;

/**
 * Returns the serialized byte size of a JSON-compatible payload.
 */
export function getJSONPayloadSize(payload) {
    const result = validateJSONPayload(payload, {
        maxBytes: MAX_SAFE_PAYLOAD_LIMIT,
    });

    return result.bytes;
}

/* ============================================================================
 * 8. REQUEST PAYLOAD VALIDATION
 * ============================================================================
 */

export function validateRequestPayload(
    payload,
    options = {}
) {
    const {
        name = 'Request payload',
        maxBytes = VALIDATION_DEFAULTS.maxPayloadBytes,
        requiredKeys = [],
        allowedKeys,
        rejectUnknown = false,
    } = options;

    validateObject(payload, {
        name,
        requiredKeys,
        allowedKeys,
        rejectUnknown,
    });

    const size = validateJSONPayload(payload, {
        maxBytes,
        name,
    });

    return Object.freeze({
        valid: true,
        bytes: size.bytes,
        maxBytes: size.maxBytes,
    });
}

/**
 * Responses API payload validation.
 *
 * This validates the general request envelope. Provider-specific
 * parameters and model capabilities remain subject to SDK/API validation.
 */
export function validateResponsesRequest(
    payload,
    options = {}
) {
    validateRequestPayload(payload, {
        ...options,
        name: 'Responses API request',
        requiredKeys: ['input'],
    });

    if (
        payload.input === undefined ||
        payload.input === null
    ) {
        fail(
            'Responses API input is required.',
            VALIDATION_ERRORS.INVALID_INPUT,
            'input'
        );
    }

    if (payload.model !== undefined) {
        validateModelIdentifier(payload.model);
    }

    return payload;
}

/**
 * Chat Completions request validation.
 */
export function validateChatCompletionRequest(
    payload,
    options = {}
) {
    validateRequestPayload(payload, {
        ...options,
        name: 'Chat Completions request',
        requiredKeys: ['messages'],
    });

    if (
        !Array.isArray(payload.messages) ||
        payload.messages.length === 0
    ) {
        fail(
            'Chat Completions requires a non-empty messages array.',
            VALIDATION_ERRORS.INVALID_INPUT,
            'messages'
        );
    }

    if (payload.model !== undefined) {
        validateModelIdentifier(payload.model);
    }

    return payload;
}

/**
 * Embeddings request validation.
 */
export function validateEmbeddingRequest(
    payload,
    options = {}
) {
    validateRequestPayload(payload, {
        ...options,
        name: 'Embeddings request',
        requiredKeys: ['input'],
    });

    validateInput(payload.input);

    if (payload.model !== undefined) {
        validateModelIdentifier(payload.model);
    }

    return payload;
}

/**
 * Moderation request validation.
 */
export function validateModerationRequest(
    payload,
    options = {}
) {
    validateRequestPayload(payload, {
        ...options,
        name: 'Moderation request',
        requiredKeys: ['input'],
    });

    validateInput(payload.input);

    if (payload.model !== undefined) {
        validateModelIdentifier(payload.model);
    }

    return payload;
}

/* ============================================================================
 * 9. REQUEST OPTIONS VALIDATION
 * ============================================================================
 */

export function validateRequestOptions(
    options = {},
    limits = {}
) {
    assertPlainObject(options, 'Request options');

    const {
        minTimeoutMs = VALIDATION_DEFAULTS.minTimeoutMs,
        maxTimeoutMs = VALIDATION_DEFAULTS.maxTimeoutMs,
        maxRetries = VALIDATION_DEFAULTS.maxRetries,
    } = limits;

    if (options.timeout !== undefined) {
        assertSafeInteger(
            options.timeout,
            'timeout',
            minTimeoutMs,
            maxTimeoutMs
        );
    }

    if (options.maxRetries !== undefined) {
        assertSafeInteger(
            options.maxRetries,
            'maxRetries',
            VALIDATION_DEFAULTS.minRetries,
            maxRetries
        );
    }

    if (options.signal !== undefined) {
        validateAbortSignal(options.signal);
    }

    return options;
}

/* ============================================================================
 * 10. ABORT SIGNAL VALIDATION
 * ============================================================================
 */

/**
 * Validates AbortSignal-compatible behavior.
 *
 * Uses a structural check instead of relying exclusively on instanceof,
 * which can fail across different JavaScript realms.
 */
export function validateAbortSignal(signal) {
    if (
        signal === null ||
        typeof signal !== 'object' ||
        typeof signal.aborted !== 'boolean' ||
        typeof signal.addEventListener !== 'function' ||
        typeof signal.removeEventListener !== 'function'
    ) {
        fail(
            'signal must be an AbortSignal-compatible object.',
            VALIDATION_ERRORS.INVALID_SIGNAL,
            'signal'
        );
    }

    return signal;
}

/* ============================================================================
 * 11. CONFIGURATION VALIDATION
 * ============================================================================
 */

export function validateClientConfiguration(
    config,
    options = {}
) {
    const {
        requireApiKey = true,
        allowUnknownProperties = true,
    } = options;

    assertPlainObject(config, 'Client configuration');

    const allowedKeys = [
        'apiKey',
        'model',
        'embeddingModel',
        'moderationModel',
        'baseURL',
        'organization',
        'project',
        'timeout',
        'maxRetries',
        'maxRequestBytes',
        'logLevel',
        'apiKeyRequired',
    ];

    if (!allowUnknownProperties) {
        for (const key of Object.keys(config)) {
            if (!allowedKeys.includes(key)) {
                fail(
                    `Unsupported configuration property "${key}".`,
                    VALIDATION_ERRORS.INVALID_CONFIGURATION,
                    key
                );
            }
        }
    }

    if (requireApiKey) {
        assertString(config.apiKey, 'apiKey', {
            minLength: 1,
            maxLength: 4096,
        });
    } else if (config.apiKey !== undefined) {
        assertString(config.apiKey, 'apiKey', {
            minLength: 1,
            maxLength: 4096,
        });
    }

    for (const key of [
        'model',
        'embeddingModel',
        'moderationModel',
    ]) {
        if (config[key] !== undefined) {
            validateModelIdentifier(config[key]);
        }
    }

    if (config.timeout !== undefined) {
        assertSafeInteger(
            config.timeout,
            'timeout',
            VALIDATION_DEFAULTS.minTimeoutMs,
            VALIDATION_DEFAULTS.maxTimeoutMs
        );
    }

    if (config.maxRetries !== undefined) {
        assertSafeInteger(
            config.maxRetries,
            'maxRetries',
            VALIDATION_DEFAULTS.minRetries,
            VALIDATION_DEFAULTS.maxRetries
        );
    }

    if (config.maxRequestBytes !== undefined) {
        assertSafeInteger(
            config.maxRequestBytes,
            'maxRequestBytes',
            VALIDATION_DEFAULTS.minPayloadBytes,
            MAX_SAFE_PAYLOAD_LIMIT
        );
    }

    if (config.baseURL !== undefined) {
        assertString(config.baseURL, 'baseURL', {
            minLength: 1,
            maxLength: 2048,
        });
    }

    for (const key of ['organization', 'project']) {
        if (config[key] !== undefined) {
            assertString(config[key], key, {
                minLength: 1,
                maxLength: 512,
            });
        }
    }

    if (config.logLevel !== undefined) {
        const levels = [
            'debug',
            'info',
            'warn',
            'error',
            'off',
        ];

        if (!levels.includes(config.logLevel)) {
            fail(
                'logLevel must be debug, info, warn, error, or off.',
                VALIDATION_ERRORS.INVALID_CONFIGURATION,
                'logLevel'
            );
        }
    }

    return Object.freeze({
        valid: true,
        apiKeyConfigured: Boolean(config.apiKey),
        modelConfigured: Boolean(config.model),
    });
}

/* ============================================================================
 * 12. PAGINATION VALIDATION
 * ============================================================================
 */

export function validatePagination(
    options = {},
    limits = {}
) {
    assertPlainObject(options, 'Pagination options');

    const {
        defaultLimit = 100,
        maxLimit = VALIDATION_DEFAULTS.maxPaginationLimit,
    } = limits;

    const limit = options.limit === undefined
        ? defaultLimit
        : assertSafeInteger(
            options.limit,
            'limit',
            1,
            maxLimit
        );

    if (
        options.after !== undefined &&
        options.after !== null
    ) {
        assertString(options.after, 'after', {
            minLength: 1,
            maxLength: VALIDATION_DEFAULTS.maxIdentifierLength,
        });
    }

    if (
        options.before !== undefined &&
        options.before !== null
    ) {
        assertString(options.before, 'before', {
            minLength: 1,
            maxLength: VALIDATION_DEFAULTS.maxIdentifierLength,
        });
    }

    if (
        options.after !== undefined &&
        options.before !== undefined
    ) {
        fail(
            'Pagination cannot specify both after and before.',
            VALIDATION_ERRORS.INVALID_VALUE,
            'pagination'
        );
    }

    return Object.freeze({
        limit,
        ...(options.after !== undefined
            ? { after: options.after }
            : {}),
        ...(options.before !== undefined
            ? { before: options.before }
            : {}),
    });
}

/* ============================================================================
 * 13. TOOL DEFINITION VALIDATION
 * ============================================================================
 */

/**
 * Validates function-tool definitions using the common OpenAI function
 * tool shape. It does not execute tools or authorize tool operations.
 */
export function validateToolDefinition(tool) {
    assertPlainObject(tool, 'Tool definition');

    if (tool.type !== 'function') {
        fail(
            'Only function tool definitions are supported by this validator.',
            VALIDATION_ERRORS.INVALID_TOOL,
            'type'
        );
    }

    const fn = tool.function;

    assertPlainObject(fn, 'Tool function');

    const name = assertString(fn.name, 'Tool function name', {
        minLength: 1,
        maxLength: VALIDATION_DEFAULTS.maxToolNameLength,
    });

    if (!VALID_TOOL_NAME.test(name)) {
        fail(
            'Tool function name contains unsupported characters.',
            VALIDATION_ERRORS.INVALID_TOOL,
            'function.name'
        );
    }

    assertString(
        fn.description,
        'Tool function description',
        {
            minLength: 1,
            maxLength: 4096,
        }
    );

    assertPlainObject(
        fn.parameters,
        'Tool function parameters'
    );

    if (fn.parameters.type !== 'object') {
        fail(
            'Tool function parameters must use an object schema.',
            VALIDATION_ERRORS.INVALID_SCHEMA,
            'function.parameters.type'
        );
    }

    if (
        fn.strict !== undefined &&
        typeof fn.strict !== 'boolean'
    ) {
        fail(
            'Tool strict must be a boolean.',
            VALIDATION_ERRORS.INVALID_TYPE,
            'function.strict'
        );
    }

    return tool;
}

export function validateToolDefinitions(tools) {
    assertArray(tools, 'Tools');

    if (
        tools.length >
        VALIDATION_DEFAULTS.maxToolCount
    ) {
        fail(
            'Tool count exceeds the configured maximum.',
            VALIDATION_ERRORS.INVALID_TOOL,
            'tools'
        );
    }

    const names = new Set();

    for (const tool of tools) {
        validateToolDefinition(tool);

        const name = tool.function.name;

        if (names.has(name)) {
            fail(
                `Duplicate tool name "${name}".`,
                VALIDATION_ERRORS.INVALID_TOOL,
                'tools'
            );
        }

        names.add(name);
    }

    return tools;
}

/* ============================================================================
 * 14. STRUCTURED OUTPUT SCHEMA VALIDATION
 * ============================================================================
 */

/**
 * Performs basic structural checks for a JSON Schema object.
 *
 * Full JSON Schema dialect and provider-specific Structured Outputs
 * compatibility must be checked using the application's schema validator
 * and the current provider documentation.
 */
export function validateStructuredOutputSchema(schema) {
    assertPlainObject(schema, 'Structured output schema');

    if (schema.type !== 'object') {
        fail(
            'Structured output root schema must have type "object".',
            VALIDATION_ERRORS.INVALID_SCHEMA,
            'schema.type'
        );
    }

    if (
        schema.properties !== undefined &&
        !isPlainObject(schema.properties)
    ) {
        fail(
            'Structured output properties must be an object.',
            VALIDATION_ERRORS.INVALID_SCHEMA,
            'schema.properties'
        );
    }

    if (
        schema.required !== undefined &&
        !Array.isArray(schema.required)
    ) {
        fail(
            'Structured output required must be an array.',
            VALIDATION_ERRORS.INVALID_SCHEMA,
            'schema.required'
        );
    }

    if (
        schema.required &&
        schema.properties
    ) {
        for (const property of schema.required) {
            if (
                typeof property !== 'string' ||
                !hasOwn(schema.properties, property)
            ) {
                fail(
                    'Structured output required contains an undefined property.',
                    VALIDATION_ERRORS.INVALID_SCHEMA,
                    'schema.required'
                );
            }
        }
    }

    return schema;
}

/* ============================================================================
 * 15. CONTENT-TYPE VALIDATION
 * ============================================================================
 */

export function validateContentType(
    value,
    allowedTypes
) {
    const contentType = assertString(
        value,
        'Content type',
        {
            minLength: 1,
            maxLength: 256,
        }
    ).toLowerCase();

    assertArray(allowedTypes, 'allowedTypes');

    const normalizedTypes = allowedTypes.map(
        (type) => assertString(
            type,
            'Allowed content type',
            {
                minLength: 1,
                maxLength: 256,
            }
        ).toLowerCase()
    );

    if (!normalizedTypes.includes(contentType)) {
        fail(
            'Content type is not permitted.',
            VALIDATION_ERRORS.INVALID_VALUE,
            'contentType'
        );
    }

    return contentType;
}

/* ============================================================================
 * 16. VALIDATION RESULT UTILITIES
 * ============================================================================
 */

/**
 * Runs a validation callback and returns a safe result.
 *
 * The original exception is intentionally not included in the returned
 * object because it may contain internal implementation information.
 */
export function safeValidate(callback) {
    if (typeof callback !== 'function') {
        fail(
            'Validation callback must be a function.',
            VALIDATION_ERRORS.INVALID_TYPE,
            'callback'
        );
    }

    try {
        const value = callback();

        return Object.freeze({
            valid: true,
            value,
            error: null,
        });
    } catch (error) {
        if (error instanceof OpenAIValidationError) {
            return Object.freeze({
                valid: false,
                value: null,
                error: Object.freeze({
                    name: error.name,
                    code: error.code,
                    message: error.message,
                    field: error.field,
                }),
            });
        }

        return Object.freeze({
            valid: false,
            value: null,
            error: Object.freeze({
                name: 'ValidationExecutionError',
                code: VALIDATION_ERRORS.INVALID_REQUEST,
                message: 'Validation could not be completed.',
                field: null,
            }),
        });
    }
}

/* ============================================================================
 * 17. DEFAULT EXPORT
 * ============================================================================
 */

const ClientValidation = Object.freeze({
    CLIENT_VALIDATION_VERSION,
    VALIDATION_ERRORS,
    VALIDATION_DEFAULTS,

    OpenAIValidationError,

    validateObject,
    validateNonEmptyString,
    validateIdentifier,
    validateModelIdentifier,
    validateModelAllowlist,
    validateInput,

    validateJSONPayload,
    getJSONPayloadSize,
    validateRequestPayload,

    validateResponsesRequest,
    validateChatCompletionRequest,
    validateEmbeddingRequest,
    validateModerationRequest,

    validateRequestOptions,
    validateAbortSignal,
    validateClientConfiguration,

    validatePagination,
    validateToolDefinition,
    validateToolDefinitions,
    validateStructuredOutputSchema,
    validateContentType,

    safeValidate,
});

export default ClientValidation;

/* ============================================================================
 * END OF FILE
 * ============================================================================
 */
