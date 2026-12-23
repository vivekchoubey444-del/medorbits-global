/**
 * =============================================================================
 * MEDORBITS GLOBAL | OPENAI CLIENT TYPE CONTRACT
 * File: /openai/clients/client.types.d.ts
 * Version: 5.0.0
 * Project Version: 3.2.3
 * Policy: MO-OPENAI-TYPES-001
 *
 * PURPOSE
 *   Canonical TypeScript declarations for the MedOrbits OpenAI client layer.
 *
 * RUNTIME
 *   Node.js >= 22.19.0
 *   TypeScript >= 5.5
 *   ESM
 *
 * COMPATIBILITY
 *   Designed for the MedOrbits OpenAI client and validation modules.
 *   Keep declarations synchronized with runtime exports.
 *
 * SECURITY
 *   API credentials must never be exposed in client-side application code,
 *   logs, telemetry, serialized configuration, or public diagnostics.
 *
 * =============================================================================
 */

import type OpenAI from 'openai';

// =============================================================================
// VERSION AND PRIMITIVE TYPES
// =============================================================================

export type OpenAIClientVersion = '5.0.0';

export type LogLevel =
    | 'silent'
    | 'error'
    | 'warn'
    | 'info'
    | 'debug';

export type OpenAIIdentifier = string;

export type OpenAIModelIdentifier = string;

export type OpenAIOrganizationIdentifier = string;

export type OpenAIProjectIdentifier = string;

export type OpenAIRequestId = string;

export type ISODateString = string;

export type UnixTimestamp = number;

export type JsonPrimitive =
    | string
    | number
    | boolean
    | null;

export type JsonValue =
    | JsonPrimitive
    | JsonValue[]
    | { [key: string]: JsonValue };

export type JsonObject = {
    [key: string]: JsonValue;
};

export type MaybePromise<T> = T | Promise<T>;

export type Nullable<T> = T | null;

export type Optional<T> = T | undefined;

// =============================================================================
// CONFIGURATION
// =============================================================================

export interface OpenAIClientConfig {
    apiKey?: string;

    apiKeyRequired?: boolean;

    model?: OpenAIModelIdentifier;

    embeddingModel?: OpenAIModelIdentifier;

    moderationModel?: OpenAIModelIdentifier;

    baseURL?: string;

    organization?: OpenAIOrganizationIdentifier;

    project?: OpenAIProjectIdentifier;

    timeout?: number;

    maxRetries?: number;

    logLevel?: LogLevel;

    [key: string]: unknown;
}

export interface OpenAIEnvironmentConfig {
    OPENAI_API_KEY?: string;

    OPENAI_MODEL?: string;

    OPENAI_EMBEDDING_MODEL?: string;

    OPENAI_MODERATION_MODEL?: string;

    OPENAI_BASE_URL?: string;

    OPENAI_ORG_ID?: string;

    OPENAI_ORGANIZATION?: string;

    OPENAI_PROJECT_ID?: string;

    OPENAI_TIMEOUT_MS?: string | number;

    OPENAI_MAX_RETRIES?: string | number;

    OPENAI_LOG_LEVEL?: LogLevel;
}

export interface OpenAIResolvedConfig {
    apiKey?: string;

    apiKeyRequired: boolean;

    model: OpenAIModelIdentifier;

    embeddingModel: OpenAIModelIdentifier;

    moderationModel: OpenAIModelIdentifier;

    baseURL?: string;

    organization?: OpenAIOrganizationIdentifier;

    project?: OpenAIProjectIdentifier;

    timeout: number;

    maxRetries: number;

    logLevel: LogLevel;
}

export interface OpenAIClientConfigOverrides
    extends Partial<OpenAIResolvedConfig> {
    [key: string]: unknown;
}

// =============================================================================
// REQUEST OPTIONS
// =============================================================================

export interface OpenAIRequestOptions {
    timeout?: number;

    maxRetries?: number;

    signal?: AbortSignal;

    headers?: Record<string, string>;

    query?: Record<string, string | number | boolean>;

    [key: string]: unknown;
}

export interface OpenAIRequestContext {
    requestId?: OpenAIRequestId;

    operation?: string;

    endpoint?: string;

    startedAt?: number;

    signal?: AbortSignal;
}

// =============================================================================
// CLIENT CONSTRUCTION
// =============================================================================

export interface OpenAIClientDependencies {
    client?: OpenAI;

    sdkClient?: OpenAI;

    ownsClient?: boolean;

    config?: OpenAIClientConfigOverrides;
}

export interface OpenAIClientFactoryOptions
    extends OpenAIClientConfigOverrides {
    client?: OpenAI;

    sdkClient?: OpenAI;

    ownsClient?: boolean;
}

// =============================================================================
// ERROR CONTRACTS
// =============================================================================

export type OpenAIErrorCode =
    | 'OPENAI_CONFIGURATION_ERROR'
    | 'OPENAI_VALIDATION_ERROR'
    | 'OPENAI_AUTHENTICATION_ERROR'
    | 'OPENAI_PERMISSION_ERROR'
    | 'OPENAI_NOT_FOUND'
    | 'OPENAI_RATE_LIMIT'
    | 'OPENAI_TIMEOUT'
    | 'OPENAI_ABORTED'
    | 'OPENAI_NETWORK_ERROR'
    | 'OPENAI_API_ERROR'
    | 'OPENAI_CLIENT_CLOSED'
    | 'OPENAI_UNKNOWN_ERROR';

export interface OpenAIErrorDetails {
    code: OpenAIErrorCode | string;

    message: string;

    status?: number;

    requestId?: OpenAIRequestId;

    type?: string;

    param?: string;

    endpoint?: string;

    retryable?: boolean;

    cause?: unknown;

    metadata?: Record<string, unknown>;
}

export declare class OpenAIClientError extends Error {
    readonly name: 'OpenAIClientError';

    readonly code: OpenAIErrorCode | string;

    readonly status?: number;

    readonly requestId?: OpenAIRequestId;

    readonly type?: string;

    readonly param?: string;

    readonly endpoint?: string;

    readonly retryable: boolean;

    readonly metadata?: Readonly<Record<string, unknown>>;

    readonly cause?: unknown;

    constructor(
        message: string,
        details?: Partial<OpenAIErrorDetails>
    );
}

export interface NormalizedOpenAIError {
    name: string;

    message: string;

    code: string;

    status?: number;

    requestId?: OpenAIRequestId;

    type?: string;

    param?: string;

    endpoint?: string;

    retryable: boolean;

    metadata?: Record<string, unknown>;
}

// =============================================================================
// VALIDATION CONTRACTS
// =============================================================================

export type ValidationErrorCode =
    | 'INVALID_TYPE'
    | 'INVALID_VALUE'
    | 'MISSING_FIELD'
    | 'INVALID_IDENTIFIER'
    | 'INVALID_MODEL'
    | 'MODEL_NOT_ALLOWED'
    | 'INVALID_JSON'
    | 'PAYLOAD_TOO_LARGE'
    | 'INVALID_REQUEST'
    | 'INVALID_OPTIONS'
    | 'INVALID_ABORT_SIGNAL'
    | 'INVALID_CONFIGURATION'
    | 'INVALID_PAGINATION'
    | 'INVALID_TOOL'
    | 'INVALID_SCHEMA'
    | 'INVALID_CONTENT_TYPE';

export interface ValidationIssue {
    code: ValidationErrorCode | string;

    message: string;

    path?: string;

    field?: string;

    expected?: string;

    received?: string;
}

export interface ValidationResult<T = unknown> {
    valid: boolean;

    value?: T;

    errors: ValidationIssue[];
}

export interface ValidationOptions {
    required?: boolean;

    allowEmpty?: boolean;

    allowNull?: boolean;

    maxLength?: number;

    minLength?: number;

    maxBytes?: number;

    allowedValues?: readonly string[];

    path?: string;
}

export interface JSONPayloadValidationResult {
    valid: boolean;

    bytes: number;

    maxBytes: number;

    errors: ValidationIssue[];
}

export interface PaginationOptions {
    limit?: number;

    after?: string;

    before?: string;

    order?: 'asc' | 'desc';
}

export interface PaginationValidationResult {
    valid: boolean;

    limit?: number;

    after?: string;

    before?: string;

    errors: ValidationIssue[];
}

// =============================================================================
// REQUEST PAYLOAD TYPES
// =============================================================================

export type OpenAIResponseInput =
    | string
    | OpenAI.Responses.ResponseInput;

export type OpenAIResponseFormat =
    | {
        type: 'text';
    }
    | {
        type: 'json_object';
    }
    | {
        type: 'json_schema';
        name: string;
        description?: string;
        schema: JsonObject;
        strict?: boolean;
    };

export interface OpenAIResponsesRequest {
    model?: OpenAIModelIdentifier;

    input: OpenAIResponseInput;

    instructions?: string;

    temperature?: number;

    top_p?: number;

    max_output_tokens?: number;

    max_tool_calls?: number;

    previous_response_id?: string;

    prompt_cache_key?: string;

    prompt_cache_retention?: 'in_memory' | '24h';

    store?: boolean;

    stream?: boolean;

    background?: boolean;

    truncation?: 'auto' | 'disabled';

    tools?: OpenAIResponseTool[];

    tool_choice?: OpenAIResponseToolChoice;

    parallel_tool_calls?: boolean;

    text?: {
        format?: OpenAIResponseFormat;
        verbosity?: 'low' | 'medium' | 'high';
    };

    metadata?: Record<string, string>;

    user?: string;

    [key: string]: unknown;
}

export interface OpenAIResponseTool {
    type: string;

    name?: string;

    description?: string;

    parameters?: JsonObject;

    strict?: boolean;

    [key: string]: unknown;
}

export type OpenAIResponseToolChoice =
    | 'none'
    | 'auto'
    | 'required'
    | {
        type: string;
        name?: string;
        [key: string]: unknown;
    };

export interface OpenAIChatMessage {
    role:
        | 'system'
        | 'developer'
        | 'user'
        | 'assistant'
        | 'tool';

    content?: string | null | unknown[];

    name?: string;

    tool_call_id?: string;

    [key: string]: unknown;
}

export interface OpenAIChatCompletionRequest {
    model?: OpenAIModelIdentifier;

    messages: OpenAIChatMessage[];

    temperature?: number;

    top_p?: number;

    n?: number;

    stream?: boolean;

    stop?: string | string[] | null;

    max_tokens?: number;

    max_completion_tokens?: number;

    presence_penalty?: number;

    frequency_penalty?: number;

    logit_bias?: Record<string, number>;

    user?: string;

    response_format?: {
        type: 'text' | 'json_object';
        [key: string]: unknown;
    };

    tools?: OpenAIChatTool[];

    tool_choice?: unknown;

    parallel_tool_calls?: boolean;

    seed?: number;

    [key: string]: unknown;
}

export interface OpenAIChatTool {
    type: 'function';

    function: {
        name: string;

        description?: string;

        parameters?: JsonObject;

        strict?: boolean;
    };
}

export interface OpenAIEmbeddingRequest {
    model?: OpenAIModelIdentifier;

    input: string | string[] | number[] | number[][];

    encoding_format?: 'float' | 'base64';

    dimensions?: number;

    user?: string;

    [key: string]: unknown;
}

export interface OpenAIModerationRequest {
    model?: OpenAIModelIdentifier;

    input: string | string[];

    [key: string]: unknown;
}

// =============================================================================
// API RESULT TYPES
// =============================================================================

export type OpenAIResponse =
    OpenAI.Responses.Response;

export type OpenAIChatCompletion =
    OpenAI.Chat.Completions.ChatCompletion;

export type OpenAIEmbedding =
    OpenAI.Embeddings.CreateEmbeddingResponse;

export type OpenAIModeration =
    OpenAI.Moderations.ModerationCreateResponse;

export type OpenAIFile =
    OpenAI.Files.FileObject;

export type OpenAIModel =
    OpenAI.Models.Model;

export type OpenAIResponseStream =
    AsyncIterable<OpenAI.Responses.ResponseStreamEvent>;

export type OpenAIChatCompletionStream =
    AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk>;

// =============================================================================
// FILE AND MODEL OPERATIONS
// =============================================================================

export interface OpenAIFileListOptions {
    purpose?: string;

    limit?: number;

    after?: string;

    order?: 'asc' | 'desc';

    [key: string]: unknown;
}

export interface OpenAIModelListResult {
    data: OpenAIModel[];

    object?: string;

    [key: string]: unknown;
}

// =============================================================================
// CLIENT STATUS AND HEALTH
// =============================================================================

export type OpenAIClientLifecycleState =
    | 'initializing'
    | 'ready'
    | 'closing'
    | 'closed'
    | 'error';

export interface OpenAIClientStatus {
    initialized: boolean;

    configured: boolean;

    apiKeyConfigured: boolean;

    modelConfigured: boolean;

    embeddingModelConfigured: boolean;

    moderationModelConfigured: boolean;

    baseURLConfigured: boolean;

    lifecycleState?: OpenAIClientLifecycleState;

    version?: string;

    timeout?: number;

    maxRetries?: number;

    logLevel?: LogLevel;

    [key: string]: unknown;
}

export interface OpenAIClientDiagnostics {
    status: OpenAIClientStatus;

    timestamp: ISODateString;

    healthy: boolean;

    warnings?: string[];
}

// =============================================================================
// CLIENT CLASS
// =============================================================================

export declare class MedOrbitsOpenAIClient {
    readonly version: string;

    readonly config: Readonly<OpenAIResolvedConfig>;

    readonly isClosed: boolean;

    readonly lifecycleState: OpenAIClientLifecycleState;

    constructor(
        options?: OpenAIClientFactoryOptions
    );

    /**
     * Returns the underlying SDK instance.
     * Direct SDK access bypasses wrapper-level validation.
     */
    getSDKClient(): OpenAI;

    /**
     * Creates a Responses API request.
     */
    createResponse(
        payload: OpenAIResponsesRequest,
        options?: OpenAIRequestOptions
    ): Promise<OpenAIResponse>;

    /**
     * Retrieves a previously created response.
     */
    retrieveResponse(
        responseId: string,
        options?: OpenAIRequestOptions
    ): Promise<OpenAIResponse>;

    /**
     * Deletes a stored response.
     */
    deleteResponse(
        responseId: string,
        options?: OpenAIRequestOptions
    ): Promise<unknown>;

    /**
     * Creates a streaming Responses API request.
     */
    createResponseStream(
        payload: OpenAIResponsesRequest,
        options?: OpenAIRequestOptions
    ): Promise<OpenAIResponseStream>;

    /**
     * Creates a Chat Completions request.
     */
    createChatCompletion(
        payload: OpenAIChatCompletionRequest,
        options?: OpenAIRequestOptions
    ): Promise<OpenAIChatCompletion>;

    /**
     * Creates an embedding request.
     */
    createEmbedding(
        payload: OpenAIEmbeddingRequest,
        options?: OpenAIRequestOptions
    ): Promise<OpenAIEmbedding>;

    /**
     * Creates a moderation request.
     */
    moderate(
        payload: OpenAIModerationRequest,
        options?: OpenAIRequestOptions
    ): Promise<OpenAIModeration>;

    /**
     * Lists uploaded files.
     */
    listFiles(
        options?: OpenAIFileListOptions,
        requestOptions?: OpenAIRequestOptions
    ): Promise<OpenAI.Page<OpenAIFile>>;

    /**
     * Retrieves file metadata.
     */
    retrieveFile(
        fileId: string,
        options?: OpenAIRequestOptions
    ): Promise<OpenAIFile>;

    /**
     * Deletes an uploaded file.
     */
    deleteFile(
        fileId: string,
        options?: OpenAIRequestOptions
    ): Promise<unknown>;

    /**
     * Lists available models.
     */
    listModels(
        options?: OpenAIRequestOptions
    ): Promise<OpenAIModelListResult>;

    /**
     * Retrieves a model.
     */
    retrieveModel(
        modelId: string,
        options?: OpenAIRequestOptions
    ): Promise<OpenAIModel>;

    /**
     * Waits for tracked operations and closes an owned SDK client.
     */
    close(): Promise<void>;
}

// =============================================================================
// VALIDATION MODULE EXPORTS
// =============================================================================

export declare const CLIENT_VALIDATION_VERSION: string;

export declare const VALIDATION_ERRORS: Readonly<
    Record<string, string>
>;

export declare const VALIDATION_DEFAULTS: Readonly<
    Record<string, number | boolean | string>
>;

export declare class OpenAIValidationError extends Error {
    readonly name: 'OpenAIValidationError';

    readonly code: string;

    readonly field?: string;

    readonly path?: string;

    readonly details?: readonly ValidationIssue[];

    constructor(
        message: string,
        options?: {
            code?: string;
            field?: string;
            path?: string;
            details?: ValidationIssue[];
            cause?: unknown;
        }
    );
}

export declare function validateObject<T extends object>(
    value: unknown,
    options?: ValidationOptions
): T;

export declare function validateNonEmptyString(
    value: unknown,
    field?: string,
    options?: ValidationOptions
): string;

export declare function validateIdentifier(
    value: unknown,
    field?: string,
    options?: ValidationOptions
): OpenAIIdentifier;

export declare function validateModelIdentifier(
    value: unknown,
    field?: string
): OpenAIModelIdentifier;

export declare function validateModelAllowlist(
    model: unknown,
    allowedModels: readonly string[],
    field?: string
): OpenAIModelIdentifier;

export declare function validateInput<T = unknown>(
    value: T,
    options?: ValidationOptions
): T;

export declare function validateJSONPayload(
    payload: unknown,
    options?: {
        maxBytes?: number;
        allowNull?: boolean;
    }
): JSONPayloadValidationResult;

export declare function getJSONPayloadSize(
    payload: unknown
): number;

export declare function validateRequestPayload<T = unknown>(
    payload: unknown,
    options?: ValidationOptions
): T;

export declare function validateResponsesRequest(
    payload: unknown
): OpenAIResponsesRequest;

export declare function validateChatCompletionRequest(
    payload: unknown
): OpenAIChatCompletionRequest;

export declare function validateEmbeddingRequest(
    payload: unknown
): OpenAIEmbeddingRequest;

export declare function validateModerationRequest(
    payload: unknown
): OpenAIModerationRequest;

export declare function validateRequestOptions(
    options?: unknown
): OpenAIRequestOptions;

export declare function validateAbortSignal(
    signal: unknown
): AbortSignal | undefined;

export declare function validateClientConfiguration(
    config: unknown
): OpenAIResolvedConfig;

export declare function validatePagination(
    options?: unknown
): PaginationValidationResult;

export declare function validateToolDefinition<T = OpenAIChatTool>(
    tool: unknown
): T;

export declare function validateToolDefinitions<T = OpenAIChatTool>(
    tools: unknown
): T[];

export declare function validateStructuredOutputSchema(
    schema: unknown
): JsonObject;

export declare function validateContentType(
    contentType: unknown,
    allowedTypes?: readonly string[]
): string;

export declare function safeValidate<T>(
    validator: (value: unknown) => T,
    value: unknown
): ValidationResult<T>;

// =============================================================================
// CLIENT MODULE CONSTANTS
// =============================================================================

export declare const OPENAI_CLIENT_VERSION: string;

export declare const DEFAULT_CONFIG: Readonly<
    OpenAIResolvedConfig
>;

export declare const OPENAI_ENDPOINTS: Readonly<
    Record<string, string>
>;

export declare const OPENAI_ERRORS: Readonly<
    Record<string, string>
>;

// =============================================================================
// FACTORY AND SINGLETON FUNCTIONS
// =============================================================================

export declare function createOpenAIClient(
    options?: OpenAIClientFactoryOptions
): MedOrbitsOpenAIClient;

export declare function getOpenAIClient():
    MedOrbitsOpenAIClient;

export declare function resetOpenAIClient(
    options?: {
        close?: boolean;
    }
): Promise<void> | void;

// =============================================================================
// CONFIGURATION AND DIAGNOSTICS
// =============================================================================

export declare function getOpenAIConfig(
    overrides?: OpenAIClientConfigOverrides
): OpenAIResolvedConfig;

export declare function getOpenAIClientStatus():
    OpenAIClientStatus;

export declare function normalizeOpenAIError(
    error: unknown,
    context?: Partial<OpenAIRequestContext>
): OpenAIClientError;

// =============================================================================
// CONVENIENCE API FUNCTIONS
// =============================================================================

export declare function createOpenAIResponse(
    payload: OpenAIResponsesRequest,
    options?: OpenAIRequestOptions
): Promise<OpenAIResponse>;

export declare function createOpenAIResponseStream(
    payload: OpenAIResponsesRequest,
    options?: OpenAIRequestOptions
): Promise<OpenAIResponseStream>;

export declare function createOpenAIChatCompletion(
    payload: OpenAIChatCompletionRequest,
    options?: OpenAIRequestOptions
): Promise<OpenAIChatCompletion>;

export declare function createOpenAIEmbedding(
    payload: OpenAIEmbeddingRequest,
    options?: OpenAIRequestOptions
): Promise<OpenAIEmbedding>;

export declare function moderateOpenAIInput(
    payload: OpenAIModerationRequest,
    options?: OpenAIRequestOptions
): Promise<OpenAIModeration>;

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

declare const OpenAIClientModule: Readonly<{
    version: string;

    MedOrbitsOpenAIClient: typeof MedOrbitsOpenAIClient;

    OpenAIClientError: typeof OpenAIClientError;

    createOpenAIClient: typeof createOpenAIClient;

    getOpenAIClient: typeof getOpenAIClient;

    resetOpenAIClient: typeof resetOpenAIClient;

    getOpenAIConfig: typeof getOpenAIConfig;

    getOpenAIClientStatus: typeof getOpenAIClientStatus;

    normalizeOpenAIError: typeof normalizeOpenAIError;

    createOpenAIResponse: typeof createOpenAIResponse;

    createOpenAIResponseStream: typeof createOpenAIResponseStream;

    createOpenAIChatCompletion: typeof createOpenAIChatCompletion;

    createOpenAIEmbedding: typeof createOpenAIEmbedding;

    moderateOpenAIInput: typeof moderateOpenAIInput;
}>;

export default OpenAIClientModule;

// =============================================================================
// END OF FILE
// =============================================================================
