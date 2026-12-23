/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File          : /openai/clients/index.js
 * Version       : 9.0.0
 * Project       : MedOrbits Global
 * Project Ver   : 3.2.3
 * Module        : ECMAScript Module
 * Runtime       : Node.js >= 22.19.0
 * SDK           : Official OpenAI Node.js SDK
 * Policy        : MO-OPENAI-CLIENTS-001
 * Classification: Internal Engineering Module
 * Status        : Active
 *
 * ============================================================================
 * 1. PURPOSE
 * ============================================================================
 *
 * Stable public entry point for the MedOrbits OpenAI client architecture.
 *
 * This module is a static ESM export boundary. It owns no client state,
 * configuration resolution, SDK initialization, or request execution.
 *
 * ============================================================================
 * 2. MODULE OWNERSHIP
 * ============================================================================
 *
 * openai.client.js
 *   Canonical SDK client, singleton and convenience methods.
 *
 * client.constants.js
 *   Shared immutable constants and policy definitions.
 *
 * client.config.js
 *   Configuration resolution, validation and diagnostics.
 *
 * client.validation.js
 *   Request, input, schema and configuration validation.
 *
 * client.errors.js
 *   Canonical application error definitions and normalization.
 *
 * Other client modules
 *   Own timeout, retry, lifecycle, factory and orchestration behavior.
 *
 * ============================================================================
 * 3. EXPORT POLICY
 * ============================================================================
 *
 * - Preserve established client exports.
 * - Use explicit named exports for stable public APIs.
 * - Keep implementation ownership in source modules.
 * - Avoid duplicate export names.
 * - Avoid wildcard re-exports.
 * - Expose the error module through a namespace to avoid fragile
 *   assumptions about individual error-class exports.
 * - Do not initialize the SDK during import.
 * - Do not read credentials in this module.
 * - Do not introduce circular dependencies.
 *
 * ============================================================================
 * 4. CANONICAL CLIENT API
 * ============================================================================
 */

export {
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
} from './openai.client.js';

/**
 * ============================================================================
 * 5. SHARED CONSTANTS
 * ============================================================================
 */

export {
  CLIENT_CONSTANTS_VERSION,

  OPENAI_CLIENT_NAME,
  OPENAI_PROVIDER,
  OPENAI_API_VERSION,
  OPENAI_API_BASE_PATH,

  OPENAI_MODELS,
  CLIENT_DEFAULTS,

  OPENAI_ENDPOINTS as CLIENT_ENDPOINTS,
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
} from './client.constants.js';

/**
 * ============================================================================
 * 6. CONFIGURATION API
 * ============================================================================
 *
 * getOpenAIConfig and getOpenAIClientStatus remain owned by
 * openai.client.js and retain their established public names.
 *
 * The configuration module's status function is exported under a
 * distinct name to prevent an ESM duplicate-export conflict.
 * ============================================================================
 */

export {
  CLIENT_CONFIG_VERSION,
  CONFIG_ERRORS,
  CONFIG_DEFAULTS,

  OpenAIConfigError,

  resolveOpenAIConfig,
  validateOpenAIConfig,

  getSafeOpenAIConfig,
  getOpenAIConfigStatus as getResolvedOpenAIConfigStatus,

  isResolvedOpenAIConfig,
  getOpenAIConfigVersion,

  default as clientConfig,
} from './client.config.js';

/**
 * ============================================================================
 * 7. VALIDATION API
 * ============================================================================
 *
 * Validation is not authorization.
 *
 * Application callers remain responsible for authentication,
 * authorization, tenant isolation, business constraints and
 * resource ownership.
 * ============================================================================
 */

export {
  CLIENT_VALIDATION_VERSION,
  VALIDATION_ERRORS,
  VALIDATION_DEFAULTS as REQUEST_VALIDATION_DEFAULTS,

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

  default as clientValidation,
} from './client.validation.js';

/**
 * ============================================================================
 * 8. CANONICAL ERROR API
 * ============================================================================
 *
 * The error module is exposed as a namespace.
 *
 * This prevents fragile named re-exports when error classes are
 * added, renamed or consolidated in their owning module.
 *
 * It also avoids creating duplicate class identities for
 * OpenAIClientError and OpenAIValidationError.
 *
 * Usage:
 *
 *   import { clientErrors } from './index.js';
 *
 *   const normalized = clientErrors.normalizeOpenAIError(error);
 *
 * ============================================================================
 */

export * as clientErrors from './client.errors.js';

/**
 * ============================================================================
 * 9. PUBLIC DEFAULT EXPORT
 * ============================================================================
 *
 * The canonical default export remains owned by openai.client.js.
 * ============================================================================
 */

export {
  default,
} from './openai.client.js';

/**
 * ============================================================================
 * 10. MODULE CONTRACT
 * ============================================================================
 *
 * This module MUST NOT:
 *
 * - Instantiate the OpenAI SDK.
 * - Create an independent singleton.
 * - Read API credentials.
 * - Execute provider requests.
 * - Implement retry or timeout behavior.
 * - Implement request validation.
 * - Implement configuration resolution.
 * - Implement error normalization.
 * - Add authorization logic.
 * - Add logging side effects.
 * - Perform filesystem operations.
 * - Perform network operations.
 * - Use dynamic imports for export resolution.
 *
 * ============================================================================
 * 11. COMPATIBILITY POLICY
 * ============================================================================
 *
 * The following established client exports are preserved:
 *
 * - MedOrbitsOpenAIClient
 * - OpenAIClientError
 * - OPENAI_CLIENT_VERSION
 * - DEFAULT_CONFIG
 * - OPENAI_ENDPOINTS
 * - OPENAI_ERRORS
 * - createOpenAIClient
 * - getOpenAIClient
 * - resetOpenAIClient
 * - getOpenAIConfig
 * - getOpenAIClientStatus
 * - normalizeOpenAIError
 * - createOpenAIResponse
 * - createOpenAIResponseStream
 * - createOpenAIChatCompletion
 * - createOpenAIEmbedding
 * - moderateOpenAIInput
 * - default
 *
 * Additional public exports:
 *
 * - CLIENT_ENDPOINTS
 * - getResolvedOpenAIConfigStatus
 * - clientConfig
 * - clientValidation
 * - clientErrors
 *
 * New public exports must be added deliberately and documented.
 *
 * ============================================================================
 * 12. RELEASE VALIDATION
 * ============================================================================
 *
 * Run these checks from the repository root:
 *
 *   node --check openai/clients/index.js
 *
 *   node --input-type=module -e \
 *     "import('./openai/clients/index.js').then(m => console.log(Object.keys(m)))"
 *
 * Verify:
 *
 * 1. Every named export exists in its source module.
 * 2. No duplicate public export names exist.
 * 3. No circular dependencies exist.
 * 4. No default export conflicts exist.
 * 5. TypeScript declarations match runtime exports.
 * 6. The module resolves under the configured ESM policy.
 * 7. Importing this module performs no network operations.
 * 8. Importing this module does not expose credentials.
 * 9. Error classes have consistent instanceof behavior.
 * 10. Existing application imports remain compatible.
 *
 * ============================================================================
 * 13. CHANGE CONTROL
 * ============================================================================
 *
 * Version 9.0.0
 *
 * - Corrected duplicate configuration status export.
 * - Replaced fragile individual error re-exports with a namespace.
 * - Preserved canonical client exports.
 * - Preserved constants and validation exports.
 * - Preserved the canonical default export.
 * - Clarified error-module ownership.
 * - Avoided duplicate class identities through the barrel.
 * - Maintained static ESM export behavior.
 * - Avoided SDK initialization during import.
 *
 * ============================================================================
 * END OF FILE
 * ============================================================================
 */
