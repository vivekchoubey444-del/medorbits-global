/**
 * MedOrbits Global
 * OpenAI Client Constants
 *
 * File: /openai/clients/client.constants.js
 * Version: 8.0.0
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * Responsibilities:
 * - Centralize OpenAI client constants and policies.
 * - Define API endpoints and endpoint templates.
 * - Define stable application error codes and types.
 * - Define HTTP status classifications.
 * - Define retry, timeout, and validation limits.
 * - Define client and operation lifecycle states.
 * - Define environment variable names.
 * - Define safe diagnostic and security metadata.
 * - Provide deeply immutable exports.
 *
 * Security:
 * - Never store credentials in this module.
 * - Never expose environment variable values.
 * - Never include API keys in diagnostic constants.
 * - Never perform network or filesystem operations.
 *
 * Architecture:
 * - No OpenAI SDK dependency.
 * - No third-party dependency.
 * - No environment resolution.
 * - No runtime client initialization.
 * - No mutable exported configuration.
 */

export const CLIENT_CONSTANTS_VERSION = '8.0.0';

export const OPENAI_CLIENT_NAME = 'MedOrbitsOpenAI';

export const OPENAI_PROVIDER = 'openai';

export const OPENAI_API_VERSION = 'v1';

export const OPENAI_API_BASE_PATH = '/v1';

/**
 * Default model identifiers.
 *
 * These are configurable defaults, not guarantees of model
 * availability or account entitlement.
 */
export const OPENAI_MODELS = Object.freeze({
  DEFAULT: 'gpt-4.1',

  EMBEDDING: 'text-embedding-3-small',

  MODERATION: 'omni-moderation-latest',
});

/**
 * Default SDK and application configuration.
 *
 * Configuration resolution belongs in client.config.js.
 */
export const CLIENT_DEFAULTS = Object.freeze({
  BASE_URL: 'https://api.openai.com/v1',

  TIMEOUT_MS: 30_000,

  MAX_RETRIES: 2,

  LOG_LEVEL: 'warn',

  MAX_JSON_PAYLOAD_BYTES: 10 * 1024 * 1024,

  MAX_INPUT_LENGTH: 1_000_000,

  MAX_CONCURRENT_OPERATIONS: 100,

  SHUTDOWN_TIMEOUT_MS: 30_000,

  INITIALIZATION_TIMEOUT_MS: 30_000,

  STREAM_IDLE_TIMEOUT_MS: 60_000,

  USER_AGENT: 'MedOrbits-OpenAI-Client/8.0.0',
});

/**
 * API endpoint paths.
 *
 * Paths are relative to the configured API base URL.
 */
export const OPENAI_ENDPOINTS = Object.freeze({
  RESPONSES: '/responses',

  CHAT_COMPLETIONS: '/chat/completions',

  EMBEDDINGS: '/embeddings',

  MODERATIONS: '/moderations',

  FILES: '/files',

  MODELS: '/models',

  BATCHES: '/batches',

  UPLOADS: '/uploads',

  VECTOR_STORES: '/vector_stores',

  VECTOR_STORE_FILES: '/vector_stores/{vector_store_id}/files',

  VECTOR_STORE_FILE: '/vector_stores/{vector_store_id}/files/{file_id}',

  VECTOR_STORE_SEARCH: '/vector_stores/{vector_store_id}/search',

  THREADS: '/threads',

  THREAD_MESSAGES: '/threads/{thread_id}/messages',

  ASSISTANTS: '/assistants',

  AUDIO_SPEECH: '/audio/speech',

  AUDIO_TRANSCRIPTIONS: '/audio/transcriptions',

  AUDIO_TRANSLATIONS: '/audio/translations',

  AUDIO_TRANSLATIONS: '/audio/translations',

  IMAGES_GENERATIONS: '/images/generations',

  IMAGES_EDITS: '/images/edits',

  IMAGES_VARIATIONS: '/images/variations',

  REALTIME_SESSIONS: '/realtime/sessions',

  REALTIME_CALLS: '/realtime/calls',

  ORGANIZATIONS: '/organization',

  PROJECTS: '/organization/projects',

  USAGE: '/organization/usage',

  AUDIT_LOGS: '/organization/audit_logs',
});

/**
 * Endpoint parameter names.
 *
 * Use these names when constructing endpoint templates.
 * Never interpolate unvalidated identifiers into paths.
 */
export const OPENAI_ENDPOINT_PARAMETERS = Object.freeze({
  RESPONSE_ID: 'response_id',

  THREAD_ID: 'thread_id',

  MESSAGE_ID: 'message_id',

  ASSISTANT_ID: 'assistant_id',

  FILE_ID: 'file_id',

  VECTOR_STORE_ID: 'vector_store_id',

  PROJECT_ID: 'project_id',

  ORGANIZATION_ID: 'organization_id',
});

/**
 * Stable application-level error codes.
 *
 * Application error codes must remain independent of provider
 * error message text.
 */
export const OPENAI_ERROR_CODES = Object.freeze({
  UNKNOWN: 'OPENAI_UNKNOWN_ERROR',

  CONFIGURATION: 'OPENAI_CONFIGURATION_ERROR',

  VALIDATION: 'OPENAI_VALIDATION_ERROR',

  AUTHENTICATION: 'OPENAI_AUTHENTICATION_ERROR',

  PERMISSION: 'OPENAI_PERMISSION_ERROR',

  NOT_FOUND: 'OPENAI_NOT_FOUND',

  RATE_LIMIT: 'OPENAI_RATE_LIMIT',

  TIMEOUT: 'OPENAI_TIMEOUT',

  ABORTED: 'OPENAI_ABORTED',

  NETWORK: 'OPENAI_NETWORK_ERROR',

  SERVER: 'OPENAI_SERVER_ERROR',

  API: 'OPENAI_API_ERROR',

  RETRY_EXHAUSTED: 'OPENAI_RETRY_EXHAUSTED',

  LIFECYCLE: 'OPENAI_LIFECYCLE_ERROR',

  INITIALIZATION: 'OPENAI_INITIALIZATION_ERROR',

  SHUTDOWN: 'OPENAI_SHUTDOWN_ERROR',

  STREAM: 'OPENAI_STREAM_ERROR',

  RESPONSE: 'OPENAI_RESPONSE_ERROR',

  EMBEDDING: 'OPENAI_EMBEDDING_ERROR',

  MODERATION: 'OPENAI_MODERATION_ERROR',

  FILE: 'OPENAI_FILE_ERROR',

  PAGINATION: 'OPENAI_PAGINATION_ERROR',

  UPLOAD: 'OPENAI_UPLOAD_ERROR',

  CONTENT_TYPE: 'OPENAI_CONTENT_TYPE_ERROR',

  RESOURCE_LIMIT: 'OPENAI_RESOURCE_LIMIT_ERROR',

  CONCURRENCY: 'OPENAI_CONCURRENCY_ERROR',

  INTERNAL: 'OPENAI_INTERNAL_ERROR',
});

/**
 * Error classification labels.
 */
export const OPENAI_ERROR_TYPES = Object.freeze({
  CONFIGURATION: 'configuration_error',

  VALIDATION: 'validation_error',

  AUTHENTICATION: 'authentication_error',

  PERMISSION: 'permission_error',

  NOT_FOUND: 'not_found_error',

  RATE_LIMIT: 'rate_limit_error',

  TIMEOUT: 'timeout_error',

  ABORTED: 'abort_error',

  NETWORK: 'network_error',

  SERVER: 'server_error',

  API: 'api_error',

  RETRY: 'retry_error',

  LIFECYCLE: 'lifecycle_error',

  STREAM: 'stream_error',

  RESOURCE_LIMIT: 'resource_limit_error',

  INTERNAL: 'internal_error',
});

/**
 * HTTP status codes.
 */
export const HTTP_STATUS = Object.freeze({
  CONTINUE: 100,

  SWITCHING_PROTOCOLS: 101,

  OK: 200,

  CREATED: 201,

  ACCEPTED: 202,

  NON_AUTHORITATIVE_INFORMATION: 203,

  NO_CONTENT: 204,

  RESET_CONTENT: 205,

  PARTIAL_CONTENT: 206,

  MULTIPLE_CHOICES: 300,

  MOVED_PERMANENTLY: 301,

  FOUND: 302,

  NOT_MODIFIED: 304,

  TEMPORARY_REDIRECT: 307,

  PERMANENT_REDIRECT: 308,

  BAD_REQUEST: 400,

  UNAUTHORIZED: 401,

  PAYMENT_REQUIRED: 402,

  FORBIDDEN: 403,

  NOT_FOUND: 404,

  METHOD_NOT_ALLOWED: 405,

  NOT_ACCEPTABLE: 406,

  PROXY_AUTHENTICATION_REQUIRED: 407,

  REQUEST_TIMEOUT: 408,

  CONFLICT: 409,

  GONE: 410,

  LENGTH_REQUIRED: 411,

  PRECONDITION_FAILED: 412,

  PAYLOAD_TOO_LARGE: 413,

  URI_TOO_LONG: 414,

  UNSUPPORTED_MEDIA_TYPE: 415,

  RANGE_NOT_SATISFIABLE: 416,

  EXPECTATION_FAILED: 417,

  MISDIRECTED_REQUEST: 421,

  UNPROCESSABLE_ENTITY: 422,

  LOCKED: 423,

  FAILED_DEPENDENCY: 424,

  TOO_EARLY: 425,

  UPGRADE_REQUIRED: 426,

  PRECONDITION_REQUIRED: 428,

  TOO_MANY_REQUESTS: 429,

  REQUEST_HEADER_FIELDS_TOO_LARGE: 431,

  UNAVAILABLE_FOR_LEGAL_REASONS: 451,

  INTERNAL_SERVER_ERROR: 500,

  NOT_IMPLEMENTED: 501,

  BAD_GATEWAY: 502,

  SERVICE_UNAVAILABLE: 503,

  GATEWAY_TIMEOUT: 504,

  HTTP_VERSION_NOT_SUPPORTED: 505,

  INSUFFICIENT_STORAGE: 507,

  LOOP_DETECTED: 508,

  NETWORK_AUTHENTICATION_REQUIRED: 511,
});

/**
 * HTTP statuses that may be retried when request semantics,
 * idempotency, and retry policy permit it.
 */
export const RETRYABLE_HTTP_STATUSES = Object.freeze([
  HTTP_STATUS.REQUEST_TIMEOUT,

  HTTP_STATUS.CONFLICT,

  HTTP_STATUS.TOO_EARLY,

  HTTP_STATUS.TOO_MANY_REQUESTS,

  HTTP_STATUS.INTERNAL_SERVER_ERROR,

  HTTP_STATUS.BAD_GATEWAY,

  HTTP_STATUS.SERVICE_UNAVAILABLE,

  HTTP_STATUS.GATEWAY_TIMEOUT,
]);

/**
 * HTTP statuses that should not be retried automatically.
 *
 * This list is advisory. Request-specific retry logic must
 * still classify the actual error and operation.
 */
export const NON_RETRYABLE_HTTP_STATUSES = Object.freeze([
  HTTP_STATUS.BAD_REQUEST,

  HTTP_STATUS.UNAUTHORIZED,

  HTTP_STATUS.PAYMENT_REQUIRED,

  HTTP_STATUS.FORBIDDEN,

  HTTP_STATUS.NOT_FOUND,

  HTTP_STATUS.METHOD_NOT_ALLOWED,

  HTTP_STATUS.NOT_ACCEPTABLE,

  HTTP_STATUS.GONE,

  HTTP_STATUS.PAYLOAD_TOO_LARGE,

  HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,

  HTTP_STATUS.UNPROCESSABLE_ENTITY,

  HTTP_STATUS.UNAVAILABLE_FOR_LEGAL_REASONS,
]);

/**
 * Retry policy defaults.
 *
 * Never automatically retry a non-idempotent operation unless
 * the caller explicitly establishes safe idempotency.
 */
export const RETRY_DEFAULTS = Object.freeze({
  MAX_RETRIES: 2,

  INITIAL_DELAY_MS: 500,

  MAX_DELAY_MS: 30_000,

  MAX_RETRY_AFTER_MS: 300_000,

  BACKOFF_MULTIPLIER: 2,

  JITTER: true,

  RETRYABLE_STATUSES: RETRYABLE_HTTP_STATUSES,

  RETRY_NETWORK_ERRORS: true,

  RETRY_TIMEOUT_ERRORS: true,

  RETRY_NON_IDEMPOTENT: false,

  RESPECT_RETRY_AFTER: true,

  REQUIRE_IDEMPOTENCY_FOR_MUTATIONS: true,

  STOP_ON_ABORT: true,

  STOP_ON_VALIDATION_ERROR: true,

  STOP_ON_AUTHENTICATION_ERROR: true,

  STOP_ON_PERMISSION_ERROR: true,
});

/**
 * Timeout policy defaults.
 */
export const TIMEOUT_DEFAULTS = Object.freeze({
  REQUEST_MS: CLIENT_DEFAULTS.TIMEOUT_MS,

  INITIALIZATION_MS: CLIENT_DEFAULTS.INITIALIZATION_TIMEOUT_MS,

  SHUTDOWN_MS: CLIENT_DEFAULTS.SHUTDOWN_TIMEOUT_MS,

  STREAM_IDLE_MS: CLIENT_DEFAULTS.STREAM_IDLE_TIMEOUT_MS,

  MIN_MS: 100,

  MAX_MS: 300_000,

  ENABLE_REQUEST_TIMEOUT: true,

  ENABLE_INITIALIZATION_TIMEOUT: true,

  ENABLE_SHUTDOWN_TIMEOUT: true,

  ENABLE_STREAM_IDLE_TIMEOUT: true,

  ABORT_ON_TIMEOUT: true,
});

/**
 * Validation policy defaults.
 */
export const VALIDATION_DEFAULTS = Object.freeze({
  MAX_JSON_PAYLOAD_BYTES: CLIENT_DEFAULTS.MAX_JSON_PAYLOAD_BYTES,

  MAX_INPUT_LENGTH: CLIENT_DEFAULTS.MAX_INPUT_LENGTH,

  MAX_MODEL_IDENTIFIER_LENGTH: 128,

  MAX_IDENTIFIER_LENGTH: 256,

  MAX_TOOL_COUNT: 64,

  MAX_TOOL_NAME_LENGTH: 64,

  MAX_DESCRIPTION_LENGTH: 10_000,

  MAX_PAGINATION_LIMIT: 1_000,

  DEFAULT_PAGINATION_LIMIT: 20,

  MAX_METADATA_ENTRIES: 100,

  MAX_METADATA_KEY_LENGTH: 64,

  MAX_METADATA_VALUE_LENGTH: 512,

  MAX_SCHEMA_DEPTH: 32,

  MAX_OBJECT_DEPTH: 50,

  MAX_ARRAY_LENGTH: 100_000,

  MAX_STRING_LENGTH: 1_000_000,

  MAX_REQUEST_HEADER_LENGTH: 8_192,

  REJECT_UNKNOWN_OPTIONS: true,

  REJECT_UNSAFE_OBJECTS: true,

  REJECT_CIRCULAR_REFERENCES: true,

  REJECT_UNDEFINED_VALUES: true,

  REJECT_NON_FINITE_NUMBERS: true,

  REJECT_ACCESSOR_PROPERTIES: true,
});

/**
 * Client lifecycle states.
 */
export const CLIENT_LIFECYCLE_STATES = Object.freeze({
  NEW: 'new',

  INITIALIZING: 'initializing',

  READY: 'ready',

  CLOSING: 'closing',

  CLOSED: 'closed',

  FAILED: 'failed',
});

/**
 * Client operation states.
 */
export const CLIENT_OPERATION_STATES = Object.freeze({
  PENDING: 'pending',

  RUNNING: 'running',

  SUCCEEDED: 'succeeded',

  FAILED: 'failed',

  ABORTED: 'aborted',

  TIMED_OUT: 'timed_out',
});

/**
 * Supported log levels.
 */
export const CLIENT_LOG_LEVELS = Object.freeze({
  DEBUG: 'debug',

  INFO: 'info',

  WARN: 'warn',

  ERROR: 'error',

  SILENT: 'silent',
});

/**
 * Environment variable names.
 *
 * Names only. Never resolved environment values.
 */
export const OPENAI_ENVIRONMENT_KEYS = Object.freeze({
  API_KEY: 'OPENAI_API_KEY',

  MODEL: 'OPENAI_MODEL',

  EMBEDDING_MODEL: 'OPENAI_EMBEDDING_MODEL',

  MODERATION_MODEL: 'OPENAI_MODERATION_MODEL',

  BASE_URL: 'OPENAI_BASE_URL',

  ORGANIZATION: 'OPENAI_ORG_ID',

  ORGANIZATION_ALIAS: 'OPENAI_ORGANIZATION',

  PROJECT: 'OPENAI_PROJECT_ID',

  TIMEOUT: 'OPENAI_TIMEOUT_MS',

  MAX_RETRIES: 'OPENAI_MAX_RETRIES',

  LOG_LEVEL: 'OPENAI_LOG_LEVEL',

  MAX_JSON_PAYLOAD_BYTES: 'OPENAI_MAX_JSON_PAYLOAD_BYTES',

  INITIALIZATION_TIMEOUT: 'OPENAI_INITIALIZATION_TIMEOUT_MS',

  SHUTDOWN_TIMEOUT: 'OPENAI_SHUTDOWN_TIMEOUT_MS',
});

/**
 * Sensitive configuration keys.
 *
 * Normalize key names before comparing them against this list.
 */
export const SENSITIVE_CONFIGURATION_KEYS = Object.freeze([
  'api_key',

  'apikey',

  'authorization',

  'access_token',

  'refresh_token',

  'client_secret',

  'secret',

  'password',

  'credential',

  'private_key',

  'token',

  'cookie',

  'set_cookie',

  'session',

  'session_id',

  'client_assertion',

  'webhook_secret',

  'signing_key',
]);

/**
 * Content types.
 */
export const CONTENT_TYPES = Object.freeze({
  JSON: 'application/json',

  JSON_UTF8: 'application/json; charset=utf-8',

  TEXT: 'text/plain',

  MULTIPART: 'multipart/form-data',

  EVENT_STREAM: 'text/event-stream',

  OCTET_STREAM: 'application/octet-stream',
});

/**
 * Default request headers.
 *
 * Authentication headers are deliberately excluded.
 */
export const DEFAULT_REQUEST_HEADERS = Object.freeze({
  ACCEPT: CONTENT_TYPES.JSON,

  CONTENT_TYPE: CONTENT_TYPES.JSON,

  USER_AGENT: CLIENT_DEFAULTS.USER_AGENT,
});

/**
 * SDK operation names.
 *
 * These are descriptive identifiers, not dynamically executed
 * property paths.
 */
export const OPENAI_SDK_METHODS = Object.freeze({
  RESPONSES_CREATE: 'responses.create',

  RESPONSES_RETRIEVE: 'responses.retrieve',

  RESPONSES_DELETE: 'responses.delete',

  CHAT_COMPLETIONS_CREATE: 'chat.completions.create',

  EMBEDDINGS_CREATE: 'embeddings.create',

  MODERATIONS_CREATE: 'moderations.create',

  FILES_LIST: 'files.list',

  FILES_RETRIEVE: 'files.retrieve',

  FILES_DELETE: 'files.delete',

  MODELS_LIST: 'models.list',

  MODELS_RETRIEVE: 'models.retrieve',
});

/**
 * Operation policy defaults.
 */
export const OPERATION_DEFAULTS = Object.freeze({
  IDEMPOTENT: false,

  RETRY_ENABLED: false,

  STREAMING: false,

  VALIDATE_REQUEST: true,

  NORMALIZE_ERRORS: true,

  INCLUDE_REQUEST_ID: true,

  REQUIRE_ABORT_SIGNAL_SUPPORT: false,

  TRACK_OPERATION_LIFETIME: true,
});

/**
 * API compatibility policy.
 */
export const API_COMPATIBILITY = Object.freeze({
  API_VERSION: OPENAI_API_VERSION,

  BASE_PATH: OPENAI_API_BASE_PATH,

  REQUIRE_HTTPS: true,

  ALLOW_LOCAL_HTTP: true,

  ALLOW_CUSTOM_BASE_URL: true,

  ALLOW_URL_CREDENTIALS: false,

  ALLOW_URL_QUERY_PARAMETERS: false,

  ALLOW_URL_FRAGMENTS: false,
});

/**
 * Safe diagnostic fields.
 *
 * These fields are eligible for diagnostics only after their
 * values have been validated and sanitized.
 */
export const SAFE_DIAGNOSTIC_FIELDS = Object.freeze([
  'provider',

  'model',

  'embeddingModel',

  'moderationModel',

  'baseURL',

  'timeout',

  'maxRetries',

  'logLevel',

  'clientVersion',

  'lifecycleState',

  'activeOperations',

  'initializationTimeout',

  'shutdownTimeout',
]);

/**
 * Request identifier header names.
 */
export const REQUEST_ID_HEADERS = Object.freeze([
  'x-request-id',

  'request-id',

  'openai-request-id',
]);

/**
 * Rate-limit response header names.
 */
export const RATE_LIMIT_HEADERS = Object.freeze({
  LIMIT: 'x-ratelimit-limit-requests',

  REMAINING: 'x-ratelimit-remaining-requests',

  RESET: 'x-ratelimit-reset-requests',

  RETRY_AFTER: 'retry-after',
});

/**
 * Common API error fields.
 */
export const API_ERROR_FIELDS = Object.freeze({
  TYPE: 'type',

  CODE: 'code',

  MESSAGE: 'message',

  PARAMETER: 'param',

  STATUS: 'status',

  REQUEST_ID: 'request_id',
});

/**
 * Configuration property names.
 *
 * These are canonical application-facing property names.
 */
export const CLIENT_CONFIG_KEYS = Object.freeze({
  API_KEY: 'apiKey',

  API_KEY_REQUIRED: 'apiKeyRequired',

  BASE_URL: 'baseURL',

  MODEL: 'model',

  EMBEDDING_MODEL: 'embeddingModel',

  MODERATION_MODEL: 'moderationModel',

  ORGANIZATION: 'organization',

  PROJECT: 'project',

  TIMEOUT: 'timeout',

  MAX_RETRIES: 'maxRetries',

  LOG_LEVEL: 'logLevel',

  MAX_JSON_PAYLOAD_BYTES: 'maxJSONPayloadBytes',

  INITIALIZATION_TIMEOUT: 'initializationTimeout',

  SHUTDOWN_TIMEOUT: 'shutdownTimeout',

  ALLOW_CUSTOM_BASE_URL: 'allowCustomBaseURL',

  ALLOW_LOCAL_HTTP: 'allowLocalHTTP',

  REQUIRE_HTTPS: 'requireHTTPS',
});

/**
 * Resource ownership policy.
 */
export const RESOURCE_OWNERSHIP = Object.freeze({
  OWNED: 'owned',

  EXTERNAL: 'external',
});

/**
 * Shutdown policy.
 */
export const SHUTDOWN_POLICY = Object.freeze({
  WAIT_FOR_OPERATIONS: true,

  CLOSE_EXTERNAL_RESOURCES: false,

  RUN_CLEANUP_IN_REVERSE_ORDER: true,

  REJECT_NEW_OPERATIONS_WHILE_CLOSING: true,

  WAIT_FOR_INITIALIZATION: true,
});

/**
 * Constants metadata.
 */
export const CLIENT_CONSTANTS_METADATA = Object.freeze({
  name: OPENAI_CLIENT_NAME,

  provider: OPENAI_PROVIDER,

  version: CLIENT_CONSTANTS_VERSION,

  apiVersion: OPENAI_API_VERSION,

  runtime: 'node',

  moduleSystem: 'esm',

  credentialsIncluded: false,

  networkAccess: false,

  filesystemAccess: false,

  thirdPartyDependencies: false,
});

/**
 * Freeze nested objects and arrays.
 *
 * All exported constant structures are plain data structures.
 * This function intentionally avoids traversing arbitrary
 * application objects.
 *
 * @param {object} value
 * @returns {object}
 */
function deepFreeze(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);

    if (descriptor && 'value' in descriptor) {
      deepFreeze(descriptor.value);
    }
  }

  return Object.freeze(value);
}

/**
 * Default exported constants object.
 *
 * Named exports are the preferred import interface.
 */
const constants = deepFreeze({
  CLIENT_CONSTANTS_VERSION,

  OPENAI_CLIENT_NAME,

  OPENAI_PROVIDER,

  OPENAI_API_VERSION,

  OPENAI_API_BASE_PATH,

  OPENAI_MODELS,

  CLIENT_DEFAULTS,

  OPENAI_ENDPOINTS,

  OPENAI_ENDPOINT_PARAMETERS,

  OPENAI_ERROR_CODES,

  OPENAI_ERROR_TYPES,

  HTTP_STATUS,

  RETRYABLE_HTTP_STATUSES,

  NON_RETRYABLE_HTTP_STATUSES,

  RETRY_DEFAULTS,

  TIMEOUT_DEFAULTS,

  VALIDATION_DEFAULTS,

  CLIENT_LIFECYCLE_STATES,

  CLIENT_OPERATION_STATES,

  CLIENT_LOG_LEVELS,

  OPENAI_ENVIRONMENT_KEYS,

  SENSITIVE_CONFIGURATION_KEYS,

  CONTENT_TYPES,

  DEFAULT_REQUEST_HEADERS,

  OPENAI_SDK_METHODS,

  OPERATION_DEFAULTS,

  API_COMPATIBILITY,

  SAFE_DIAGNOSTIC_FIELDS,

  REQUEST_ID_HEADERS,

  RATE_LIMIT_HEADERS,

  API_ERROR_FIELDS,

  CLIENT_CONFIG_KEYS,

  RESOURCE_OWNERSHIP,

  SHUTDOWN_POLICY,

  CLIENT_CONSTANTS_METADATA,
});

export default constants;
