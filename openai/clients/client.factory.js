/**
 * =============================================================================
 * MEDORBITS GLOBAL | OPENAI CLIENT FACTORY
 * File: /openai/clients/client.factory.js
 * Version: 6.0.0
 * Project Version: 3.2.3
 * Policy: MO-OPENAI-FACTORY-001
 *
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * RESPONSIBILITIES
 *   - Canonical OpenAI client construction
 *   - Environment-based configuration
 *   - Configuration validation
 *   - Dependency injection
 *   - SDK ownership management
 *   - Managed client construction
 *   - Singleton lifecycle
 *   - Factory diagnostics
 *
 * SECURITY
 *   - Never expose API keys in diagnostics.
 *   - Never log secret configuration.
 *   - Never create clients with invalid configuration.
 *   - Never close externally owned SDK instances.
 *
 * =============================================================================
 */

import OpenAI from 'openai';

import {
    MedOrbitsOpenAIClient,
    OpenAIClientError,
    createOpenAIClient,
    getOpenAIConfig,
    getOpenAIClientStatus,
    resetOpenAIClient,
} from './openai.client.js';

import {
    MedOrbitsOpenAI,
    createManagedOpenAIClient,
} from './client.js';

import {
    validateClientConfiguration,
} from './client.validation.js';

// =============================================================================
// VERSION
// =============================================================================

export const OPENAI_FACTORY_VERSION = '6.0.0';

// =============================================================================
// CONSTANTS
// =============================================================================

export const FACTORY_ERRORS = Object.freeze({
    INVALID_OPTIONS: 'OPENAI_FACTORY_INVALID_OPTIONS',
    INVALID_CONFIGURATION: 'OPENAI_FACTORY_INVALID_CONFIGURATION',
    MISSING_API_KEY: 'OPENAI_FACTORY_MISSING_API_KEY',
    INVALID_SDK: 'OPENAI_FACTORY_INVALID_SDK',
    INITIALIZATION_FAILED: 'OPENAI_FACTORY_INITIALIZATION_FAILED',
    CLIENT_NOT_FOUND: 'OPENAI_FACTORY_CLIENT_NOT_FOUND',
    FACTORY_CLOSED: 'OPENAI_FACTORY_CLOSED',
});

export const FACTORY_DEFAULTS = Object.freeze({
    MODEL: 'gpt-5.4',
    EMBEDDING_MODEL: 'text-embedding-3-small',
    MODERATION_MODEL: 'omni-moderation-latest',
    TIMEOUT_MS: 30_000,
    MAX_RETRIES: 0,
    SHUTDOWN_TIMEOUT_MS: 30_000,
    MAX_CLIENTS: 100,
});

export const FACTORY_ENVIRONMENT_KEYS = Object.freeze([
    'OPENAI_API_KEY',
    'OPENAI_MODEL',
    'OPENAI_EMBEDDING_MODEL',
    'OPENAI_MODERATION_MODEL',
    'OPENAI_BASE_URL',
    'OPENAI_ORG_ID',
    'OPENAI_ORGANIZATION',
    'OPENAI_PROJECT_ID',
    'OPENAI_TIMEOUT_MS',
    'OPENAI_MAX_RETRIES',
    'OPENAI_LOG_LEVEL',
]);

// =============================================================================
// INTERNAL HELPERS
// =============================================================================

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

function validateOptions(options, name = 'options') {
    if (!isPlainObject(options)) {
        throw new OpenAIFactoryError(
            `${name} must be a plain object.`,
            {
                code: FACTORY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return options;
}

function validateString(value, name) {
    if (
        typeof value !== 'string' ||
        value.trim().length === 0
    ) {
        throw new OpenAIFactoryError(
            `${name} must be a non-empty string.`,
            {
                code: FACTORY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return value.trim();
}

function validateInteger(value, name, min, max) {
    if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value < min ||
        value > max
    ) {
        throw new OpenAIFactoryError(
            `${name} must be between ${min} and ${max}.`,
            {
                code: FACTORY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return value;
}

function validateBoolean(value, name) {
    if (typeof value !== 'boolean') {
        throw new OpenAIFactoryError(
            `${name} must be a boolean.`,
            {
                code: FACTORY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    return value;
}

function getEnvironment() {
    return typeof process !== 'undefined' &&
        process.env
        ? process.env
        : {};
}

function parseEnvironmentInteger(value, fallback, name, min, max) {
    if (value === undefined || value === '') {
        return fallback;
    }

    const parsed = Number(value);

    return validateInteger(parsed, name, min, max);
}

function getEnvironmentConfig(env) {
    return {
        apiKey: env.OPENAI_API_KEY,

        model: env.OPENAI_MODEL ??
            FACTORY_DEFAULTS.MODEL,

        embeddingModel: env.OPENAI_EMBEDDING_MODEL ??
            FACTORY_DEFAULTS.EMBEDDING_MODEL,

        moderationModel: env.OPENAI_MODERATION_MODEL ??
            FACTORY_DEFAULTS.MODERATION_MODEL,

        baseURL: env.OPENAI_BASE_URL,

        organization:
            env.OPENAI_ORG_ID ??
            env.OPENAI_ORGANIZATION,

        project: env.OPENAI_PROJECT_ID,

        timeout: parseEnvironmentInteger(
            env.OPENAI_TIMEOUT_MS,
            FACTORY_DEFAULTS.TIMEOUT_MS,
            'OPENAI_TIMEOUT_MS',
            1,
            300_000
        ),

        maxRetries: parseEnvironmentInteger(
            env.OPENAI_MAX_RETRIES,
            FACTORY_DEFAULTS.MAX_RETRIES,
            'OPENAI_MAX_RETRIES',
            0,
            10
        ),

        logLevel: env.OPENAI_LOG_LEVEL ?? 'error',
    };
}

function validateSDKClient(client) {
    if (
        !client ||
        typeof client !== 'object' ||
        typeof client.responses?.create !== 'function' ||
        typeof client.embeddings?.create !== 'function' ||
        typeof client.moderations?.create !== 'function'
    ) {
        throw new OpenAIFactoryError(
            'Injected SDK client does not satisfy the required OpenAI interface.',
            {
                code: FACTORY_ERRORS.INVALID_SDK,
            }
        );
    }

    return client;
}

function sanitizeConfig(config) {
    const {
        apiKey,
        ...safeConfig
    } = config;

    return Object.freeze({
        ...safeConfig,
        apiKeyConfigured: Boolean(apiKey),
    });
}

// =============================================================================
// ERROR CLASS
// =============================================================================

export class OpenAIFactoryError extends Error {
    constructor(message, options = {}) {
        super(
            message,
            options.cause !== undefined
                ? { cause: options.cause }
                : undefined
        );

        this.name = 'OpenAIFactoryError';

        this.code = options.code ??
            FACTORY_ERRORS.INVALID_OPTIONS;

        this.timestamp = new Date().toISOString();

        Error.captureStackTrace?.(
            this,
            OpenAIFactoryError
        );
    }

    toJSON() {
        return {
            name: this.name,
            message: this.message,
            code: this.code,
            timestamp: this.timestamp,
        };
    }
}

// =============================================================================
// CONFIGURATION RESOLUTION
// =============================================================================

export function resolveFactoryConfig(options = {}) {
    validateOptions(options);

    const env = options.env ?? getEnvironment();

    validateOptions(env, 'environment');

    const environmentConfig = getEnvironmentConfig(env);

    const {
        env: ignoredEnvironment,
        apiKeyRequired = true,
        ...overrides
    } = options;

    if (typeof apiKeyRequired !== 'boolean') {
        throw new OpenAIFactoryError(
            'apiKeyRequired must be a boolean.',
            {
                code: FACTORY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    const config = {
        ...environmentConfig,
        ...overrides,
        apiKeyRequired,
    };

    if (
        apiKeyRequired &&
        (
            typeof config.apiKey !== 'string' ||
            config.apiKey.trim().length === 0
        )
    ) {
        throw new OpenAIFactoryError(
            'OPENAI_API_KEY is required.',
            {
                code: FACTORY_ERRORS.MISSING_API_KEY,
            }
        );
    }

    if (config.apiKey !== undefined) {
        config.apiKey = validateString(
            config.apiKey,
            'apiKey'
        );
    }

    for (const key of [
        'model',
        'embeddingModel',
        'moderationModel',
    ]) {
        config[key] = validateString(config[key], key);
    }

    config.timeout = validateInteger(
        config.timeout,
        'timeout',
        1,
        300_000
    );

    config.maxRetries = validateInteger(
        config.maxRetries,
        'maxRetries',
        0,
        10
    );

    config.logLevel = validateString(
        config.logLevel,
        'logLevel'
    );

    if (
        !['silent', 'error', 'warn', 'info', 'debug']
            .includes(config.logLevel)
    ) {
        throw new OpenAIFactoryError(
            'Invalid logLevel.',
            {
                code: FACTORY_ERRORS.INVALID_CONFIGURATION,
            }
        );
    }

    if (config.baseURL !== undefined) {
        config.baseURL = validateString(
            config.baseURL,
            'baseURL'
        );

        let parsed;

        try {
            parsed = new URL(config.baseURL);
        } catch (error) {
            throw new OpenAIFactoryError(
                'baseURL must be a valid URL.',
                {
                    code: FACTORY_ERRORS.INVALID_CONFIGURATION,
                    cause: error,
                }
            );
        }

        const isLocalHttp =
            parsed.protocol === 'http:' &&
            (
                parsed.hostname === 'localhost' ||
                parsed.hostname === '127.0.0.1' ||
                parsed.hostname === '[::1]'
            );

        if (
            parsed.protocol !== 'https:' &&
            !isLocalHttp
        ) {
            throw new OpenAIFactoryError(
                'baseURL must use HTTPS except for localhost development.',
                {
                    code: FACTORY_ERRORS.INVALID_CONFIGURATION,
                }
            );
        }
    }

    for (const key of ['organization', 'project']) {
        if (config[key] !== undefined) {
            config[key] = validateString(config[key], key);
        }
    }

    try {
        validateClientConfiguration(config);
    } catch (error) {
        throw new OpenAIFactoryError(
            'OpenAI configuration validation failed.',
            {
                code: FACTORY_ERRORS.INVALID_CONFIGURATION,
                cause: error,
            }
        );
    }

    return Object.freeze(config);
}

// =============================================================================
// LOW-LEVEL CLIENT FACTORY
// =============================================================================

export function createFactoryClient(options = {}) {
    validateOptions(options);

    const {
        sdkClient,
        ownsClient,
        config: suppliedConfig = {},
    } = options;

    validateOptions(suppliedConfig, 'config');

    if (sdkClient !== undefined) {
        validateSDKClient(sdkClient);
    }

    if (
        ownsClient !== undefined &&
        typeof ownsClient !== 'boolean'
    ) {
        throw new OpenAIFactoryError(
            'ownsClient must be a boolean.',
            {
                code: FACTORY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    const config = resolveFactoryConfig({
        ...suppliedConfig,
        apiKeyRequired: sdkClient ? false : true,
    });

    const clientOptions = {
        ...config,
        ...(sdkClient ? {
            client: sdkClient,
            ownsClient: ownsClient ?? false,
        } : {}),
    };

    try {
        return createOpenAIClient(clientOptions);
    } catch (error) {
        throw new OpenAIFactoryError(
            'Failed to construct OpenAI SDK client.',
            {
                code: FACTORY_ERRORS.INITIALIZATION_FAILED,
                cause: error,
            }
        );
    }
}

// =============================================================================
// MANAGED CLIENT FACTORY
// =============================================================================

export function createFactoryManagedClient(options = {}) {
    validateOptions(options);

    const {
        client,
        sdkClient,
        ownsClient,
        config: suppliedConfig = {},
        timeout,
        maxRetries,
        shutdownTimeout,
        name,
    } = options;

    validateOptions(suppliedConfig, 'config');

    let canonicalClient = client;

    if (canonicalClient !== undefined) {
        if (!(canonicalClient instanceof MedOrbitsOpenAIClient)) {
            throw new OpenAIFactoryError(
                'client must be a MedOrbitsOpenAIClient instance.',
                {
                    code: FACTORY_ERRORS.INVALID_SDK,
                }
            );
        }
    } else {
        const config = resolveFactoryConfig({
            ...suppliedConfig,
            apiKeyRequired: sdkClient ? false : true,
        });

        canonicalClient = createFactoryClient({
            config,
            sdkClient,
            ownsClient,
        });
    }

    try {
        return createManagedOpenAIClient({
            client: canonicalClient,
            ownsClient: false,
            timeout: timeout ?? canonicalClient.config.timeout,
            maxRetries: maxRetries ?? 0,
            shutdownTimeout: shutdownTimeout ??
                FACTORY_DEFAULTS.SHUTDOWN_TIMEOUT_MS,
            name,
        });
    } catch (error) {
        throw new OpenAIFactoryError(
            'Failed to construct managed OpenAI client.',
            {
                code: FACTORY_ERRORS.INITIALIZATION_FAILED,
                cause: error,
            }
        );
    }
}

// =============================================================================
// FACTORY REGISTRY
// =============================================================================

const registry = new Map();

let factoryClosed = false;

function registerClient(name, client) {
    if (factoryClosed) {
        throw new OpenAIFactoryError(
            'Client factory has been closed.',
            {
                code: FACTORY_ERRORS.FACTORY_CLOSED,
            }
        );
    }

    if (registry.size >= FACTORY_DEFAULTS.MAX_CLIENTS) {
        throw new OpenAIFactoryError(
            'Maximum registered client count reached.',
            {
                code: FACTORY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    if (registry.has(name)) {
        throw new OpenAIFactoryError(
            `A client named "${name}" is already registered.`,
            {
                code: FACTORY_ERRORS.INVALID_OPTIONS,
            }
        );
    }

    registry.set(name, client);

    return client;
}

export function createNamedClient(name, options = {}) {
    validateString(name, 'name');

    const client = createFactoryManagedClient({
        ...options,
        name,
    });

    return registerClient(name, client);
}

export function getNamedClient(name) {
    const client = registry.get(name);

    if (!client) {
        throw new OpenAIFactoryError(
            `No registered client exists with name "${name}".`,
            {
                code: FACTORY_ERRORS.CLIENT_NOT_FOUND,
            }
        );
    }

    return client;
}

export function hasNamedClient(name) {
    return registry.has(name);
}

export function removeNamedClient(name) {
    return registry.delete(name);
}

export function listNamedClients() {
    return [...registry.keys()];
}

// =============================================================================
// SINGLETON FACTORY
// =============================================================================

let singleton;

export function getOrCreateFactoryClient(options = {}) {
    if (factoryClosed) {
        throw new OpenAIFactoryError(
            'Client factory has been closed.',
            {
                code: FACTORY_ERRORS.FACTORY_CLOSED,
            }
        );
    }

    if (singleton) {
        return singleton;
    }

    singleton = createFactoryManagedClient(options);

    return singleton;
}

export function resetFactorySingleton() {
    const previous = singleton;

    singleton = undefined;

    return previous;
}

// =============================================================================
// FACTORY SHUTDOWN
// =============================================================================

export async function closeFactory(options = {}) {
    validateOptions(options);

    if (factoryClosed) {
        return;
    }

    factoryClosed = true;

    const clients = [
        ...new Set([
            ...registry.values(),
            ...(singleton ? [singleton] : []),
        ]),
    ];

    const results = await Promise.allSettled(
        clients.map((client) => client.close({
            timeout: options.timeout ??
                FACTORY_DEFAULTS.SHUTDOWN_TIMEOUT_MS,
        }))
    );

    registry.clear();

    singleton = undefined;

    const failures = results
        .filter((result) => result.status === 'rejected')
        .map((result) => result.reason);

    if (failures.length > 0) {
        throw new AggregateError(
            failures,
            'One or more managed OpenAI clients failed to close.'
        );
    }
}

export function reopenFactory() {
    if (registry.size > 0 || singleton) {
        throw new OpenAIFactoryError(
            'Cannot reopen factory while clients remain registered.',
            {
                code: FACTORY_ERRORS.INVALID_STATE,
            }
        );
    }

    factoryClosed = false;
}

// =============================================================================
// DIAGNOSTICS
// =============================================================================

export function getFactoryStatus() {
    return Object.freeze({
        version: OPENAI_FACTORY_VERSION,

        closed: factoryClosed,

        singletonExists: Boolean(singleton),

        registeredClients: registry.size,

        maximumClients: FACTORY_DEFAULTS.MAX_CLIENTS,

        clientNames: Object.freeze([...registry.keys()]),
    });
}

export function getFactoryClientDiagnostics() {
    return [...registry.entries()].map(([name, client]) => ({
        name,
        status: client.getStatus(),
    }));
}

export function getFactoryEnvironmentStatus(env = getEnvironment()) {
    return Object.freeze({
        apiKeyConfigured: Boolean(env.OPENAI_API_KEY),

        modelConfigured: Boolean(env.OPENAI_MODEL),

        embeddingModelConfigured: Boolean(
            env.OPENAI_EMBEDDING_MODEL
        ),

        moderationModelConfigured: Boolean(
            env.OPENAI_MODERATION_MODEL
        ),

        baseURLConfigured: Boolean(env.OPENAI_BASE_URL),

        organizationConfigured: Boolean(
            env.OPENAI_ORG_ID || env.OPENAI_ORGANIZATION
        ),

        projectConfigured: Boolean(env.OPENAI_PROJECT_ID),
    });
}

// =============================================================================
// SDK ACCESS
// =============================================================================

export function createRawSDKClient(options = {}) {
    validateOptions(options);

    const config = resolveFactoryConfig(options);

    if (!config.apiKey) {
        throw new OpenAIFactoryError(
            'An API key is required to create a raw SDK client.',
            {
                code: FACTORY_ERRORS.MISSING_API_KEY,
            }
        );
    }

    return new OpenAI({
        apiKey: config.apiKey,
        baseURL: config.baseURL,
        organization: config.organization,
        project: config.project,
        timeout: config.timeout,
        maxRetries: config.maxRetries,
    });
}

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

const OpenAIClientFactory = Object.freeze({
    version: OPENAI_FACTORY_VERSION,

    FACTORY_ERRORS,
    FACTORY_DEFAULTS,
    FACTORY_ENVIRONMENT_KEYS,

    OpenAIFactoryError,

    resolveFactoryConfig,

    createFactoryClient,
    createFactoryManagedClient,

    createNamedClient,
    getNamedClient,
    hasNamedClient,
    removeNamedClient,
    listNamedClients,

    getOrCreateFactoryClient,
    resetFactorySingleton,

    closeFactory,
    reopenFactory,

    getFactoryStatus,
    getFactoryClientDiagnostics,
    getFactoryEnvironmentStatus,

    createRawSDKClient,
});

export default OpenAIClientFactory;

// =============================================================================
// END OF FILE
// =============================================================================
