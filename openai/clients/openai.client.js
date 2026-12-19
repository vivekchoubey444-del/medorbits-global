'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File        : openai.client.js
 * Directory   : /openai/clients/
 * Version     : 3.2.2
 * Module      : ES Module
 * Runtime     : Node.js 22+
 * SDK         : Official OpenAI Node.js SDK
 *
 * PURPOSE
 *
 * Centralized OpenAI API client for the MedOrbits platform.
 *
 * RESPONSIBILITIES
 *
 * 1. OpenAI SDK initialization.
 * 2. Secure environment configuration.
 * 3. Lazy singleton client management.
 * 4. Responses API integration.
 * 5. Chat Completions API integration.
 * 6. Embeddings API integration.
 * 7. Moderation API integration.
 * 8. Request validation.
 * 9. Timeout and retry configuration.
 * 10. Structured API error normalization.
 * 11. Dependency injection for testing.
 * 12. Centralized client lifecycle management.
 *
 * SECURITY
 *
 * - API keys remain server-side.
 * - Never expose credentials to frontend applications.
 * - Never log API keys or authorization headers.
 * - Do not store sensitive student information in logs.
 * - Validate model and request configuration.
 *
 * ============================================================================
 */

import OpenAI from 'openai';

/* ============================================================================
 * 1. CONSTANTS
 * ============================================================================
 */

export const OPENAI_CLIENT_VERSION = '3.2.2';

export const DEFAULT_CONFIG = Object.freeze({
  timeout: 30_000,
  maxRetries: 2,
  maxRequestBytes: 10 * 1024 * 1024,
  logRequests: false,
});

export const OPENAI_ENDPOINTS = Object.freeze({
  RESPONSES: 'responses',
  CHAT_COMPLETIONS: 'chat.completions',
  EMBEDDINGS: 'embeddings',
  MODERATIONS: 'moderations',
});

export const OPENAI_ERRORS = Object.freeze({
  CONFIGURATION_ERROR: 'OPENAI_CONFIGURATION_ERROR',
  INVALID_REQUEST: 'OPENAI_INVALID_REQUEST',
  AUTHENTICATION_ERROR: 'OPENAI_AUTHENTICATION_ERROR',
  RATE_LIMIT_ERROR: 'OPENAI_RATE_LIMIT_ERROR',
  API_ERROR: 'OPENAI_API_ERROR',
  NETWORK_ERROR: 'OPENAI_NETWORK_ERROR',
  TIMEOUT_ERROR: 'OPENAI_TIMEOUT_ERROR',
  UNKNOWN_ERROR: 'OPENAI_UNKNOWN_ERROR',
});

/* ============================================================================
 * 2. CUSTOM ERROR CLASS
 * ============================================================================
 */

export class OpenAIClientError extends Error {
  constructor(message, options = {}) {
    super(message, {
      cause: options.cause,
    });

    this.name = 'OpenAIClientError';

    this.code = options.code || OPENAI_ERRORS.UNKNOWN_ERROR;

    this.status = options.status ?? null;

    this.type = options.type ?? null;

    this.requestId = options.requestId ?? null;

    this.retryable = options.retryable === true;

    this.isOperational = options.isOperational !== false;

    Error.captureStackTrace?.(this, OpenAIClientError);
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
    };
  }
}

/* ============================================================================
 * 3. ENVIRONMENT CONFIGURATION
 * ============================================================================
 */

function readInteger(value, fallback, name, minimum, maximum) {
  if (value === undefined || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < minimum ||
    parsed > maximum
  ) {
    throw new OpenAIClientError(
      `Invalid ${name} configuration.`,
      {
        code: OPENAI_ERRORS.CONFIGURATION_ERROR,
      }
    );
  }

  return parsed;
}

function normalizeBaseURL(value) {
  if (!value) {
    return undefined;
  }

  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    throw new OpenAIClientError(
      'OPENAI_BASE_URL must be a valid URL.',
      {
        code: OPENAI_ERRORS.CONFIGURATION_ERROR,
      }
    );
  }

  if (
    !['https:', 'http:'].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw new OpenAIClientError(
      'OPENAI_BASE_URL contains an unsupported URL configuration.',
      {
        code: OPENAI_ERRORS.CONFIGURATION_ERROR,
      }
    );
  }

  if (
    parsed.protocol === 'http:' &&
    !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
  ) {
    throw new OpenAIClientError(
      'HTTP is only permitted for local OpenAI-compatible development endpoints.',
      {
        code: OPENAI_ERRORS.CONFIGURATION_ERROR,
      }
    );
  }

  return parsed.toString().replace(/\/$/, '');
}

export function getOpenAIConfig(overrides = {}) {
  const environment = process.env;

  const apiKey = overrides.apiKey ?? environment.OPENAI_API_KEY;

  const model = overrides.model ?? environment.OPENAI_MODEL;

  const embeddingModel =
    overrides.embeddingModel ??
    environment.OPENAI_EMBEDDING_MODEL;

  const moderationModel =
    overrides.moderationModel ??
    environment.OPENAI_MODERATION_MODEL;

  if (
    apiKey !== undefined &&
    (typeof apiKey !== 'string' || !apiKey.trim())
  ) {
    throw new OpenAIClientError(
      'OPENAI_API_KEY must be a non-empty string.',
      {
        code: OPENAI_ERRORS.CONFIGURATION_ERROR,
      }
    );
  }

  const baseURL = normalizeBaseURL(
    overrides.baseURL ?? environment.OPENAI_BASE_URL
  );

  const timeout = readInteger(
    overrides.timeout ?? environment.OPENAI_TIMEOUT_MS,
    DEFAULT_CONFIG.timeout,
    'OPENAI_TIMEOUT_MS',
    1000,
    300000
  );

  const maxRetries = readInteger(
    overrides.maxRetries ?? environment.OPENAI_MAX_RETRIES,
    DEFAULT_CONFIG.maxRetries,
    'OPENAI_MAX_RETRIES',
    0,
    10
  );

  const maxRequestBytes = readInteger(
    overrides.maxRequestBytes,
    DEFAULT_CONFIG.maxRequestBytes,
    'maxRequestBytes',
    1024,
    100 * 1024 * 1024
  );

  return Object.freeze({
    apiKey: apiKey?.trim() || undefined,

    model: model?.trim() || undefined,

    embeddingModel: embeddingModel?.trim() || undefined,

    moderationModel: moderationModel?.trim() || undefined,

    baseURL,

    organization:
      overrides.organization ??
      environment.OPENAI_ORGANIZATION ??
      undefined,

    project:
      overrides.project ??
      environment.OPENAI_PROJECT ??
      undefined,

    webhookSecret:
      overrides.webhookSecret ??
      environment.OPENAI_WEBHOOK_SECRET ??
      undefined,

    timeout,

    maxRetries,

    maxRequestBytes,

    logRequests:
      overrides.logRequests ??
      environment.OPENAI_LOG_REQUESTS === 'true',
  });
}

/* ============================================================================
 * 4. INPUT VALIDATION
 * ============================================================================
 */

function assertNonEmptyString(value, name) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new OpenAIClientError(
      `${name} must be a non-empty string.`,
      {
        code: OPENAI_ERRORS.INVALID_REQUEST,
      }
    );
  }
}

function assertObject(value, name) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    throw new OpenAIClientError(
      `${name} must be an object.`,
      {
        code: OPENAI_ERRORS.INVALID_REQUEST,
      }
    );
  }
}

function assertInput(value) {
  if (
    typeof value !== 'string' &&
    !Array.isArray(value)
  ) {
    throw new OpenAIClientError(
      'Input must be a string or an array.',
      {
        code: OPENAI_ERRORS.INVALID_REQUEST,
      }
    );
  }

  if (typeof value === 'string' && !value.trim()) {
    throw new OpenAIClientError(
      'Input cannot be empty.',
      {
        code: OPENAI_ERRORS.INVALID_REQUEST,
      }
    );
  }

  if (Array.isArray(value) && value.length === 0) {
    throw new OpenAIClientError(
      'Input array cannot be empty.',
      {
        code: OPENAI_ERRORS.INVALID_REQUEST,
      }
    );
  }
}

function estimateRequestSize(value) {
  try {
    return Buffer.byteLength(JSON.stringify(value), 'utf8');
  } catch {
    throw new OpenAIClientError(
      'Request payload cannot be serialized.',
      {
        code: OPENAI_ERRORS.INVALID_REQUEST,
      }
    );
  }
}

/* ============================================================================
 * 5. ERROR NORMALIZATION
 * ============================================================================
 */

export function normalizeOpenAIError(error) {
  if (error instanceof OpenAIClientError) {
    return error;
  }

  const status = Number.isInteger(error?.status)
    ? error.status
    : null;

  const message =
    typeof error?.message === 'string'
      ? error.message.slice(0, 1000)
      : 'OpenAI request failed.';

  let code = OPENAI_ERRORS.UNKNOWN_ERROR;

  if (status === 401 || status === 403) {
    code = OPENAI_ERRORS.AUTHENTICATION_ERROR;
  } else if (status === 429) {
    code = OPENAI_ERRORS.RATE_LIMIT_ERROR;
  } else if (status !== null && status >= 400) {
    code = OPENAI_ERRORS.API_ERROR;
  } else if (
    error?.name === 'APIConnectionTimeoutError' ||
    error?.name === 'TimeoutError'
  ) {
    code = OPENAI_ERRORS.TIMEOUT_ERROR;
  } else if (
    error?.name === 'APIConnectionError' ||
    error?.cause?.code === 'ECONNRESET' ||
    error?.cause?.code === 'ECONNREFUSED' ||
    error?.cause?.code === 'ETIMEDOUT'
  ) {
    code = OPENAI_ERRORS.NETWORK_ERROR;
  }

  const retryable =
    status === 408 ||
    status === 409 ||
    status === 429 ||
    (status !== null && status >= 500) ||
    code === OPENAI_ERRORS.NETWORK_ERROR ||
    code === OPENAI_ERRORS.TIMEOUT_ERROR;

  return new OpenAIClientError(message, {
    code,
    status,
    type: error?.type ?? error?.error?.type ?? null,
    requestId:
      error?.request_id ??
      error?.requestId ??
      error?.headers?.get?.('x-request-id') ??
      null,
    retryable,
    cause: error,
  });
}

/* ============================================================================
 * 6. OPENAI CLIENT CLASS
 * ============================================================================
 */

export class MedOrbitsOpenAIClient {
  #config;

  #client;

  #closed = false;

  constructor(options = {}) {
    this.#config = getOpenAIConfig(options);

    if (!this.#config.apiKey && !options.client) {
      throw new OpenAIClientError(
        'OPENAI_API_KEY is required to initialize the OpenAI client.',
        {
          code: OPENAI_ERRORS.CONFIGURATION_ERROR,
        }
      );
    }

    this.#client =
      options.client ||
      new OpenAI({
        apiKey: this.#config.apiKey,
        baseURL: this.#config.baseURL,
        organization: this.#config.organization,
        project: this.#config.project,
        timeout: this.#config.timeout,
        maxRetries: this.#config.maxRetries,
      });
  }

  /* ------------------------------------------------------------------------
   * Client access
   * ---------------------------------------------------------------------- */

  get sdk() {
    this.#assertOpen();
    return this.#client;
  }

  get config() {
    const {
      apiKey,
      webhookSecret,
      ...safeConfig
    } = this.#config;

    return Object.freeze(safeConfig);
  }

  get isClosed() {
    return this.#closed;
  }

  #assertOpen() {
    if (this.#closed) {
      throw new OpenAIClientError(
        'OpenAI client has been closed.',
        {
          code: OPENAI_ERRORS.CONFIGURATION_ERROR,
        }
      );
    }
  }

  #resolveModel(model, configuredModel, name) {
    const selected = model || configuredModel;

    assertNonEmptyString(selected, name);

    return selected;
  }

  #validatePayload(payload) {
    assertObject(payload, 'Request payload');

    const size = estimateRequestSize(payload);

    if (size > this.#config.maxRequestBytes) {
      throw new OpenAIClientError(
        'Request payload exceeds the configured size limit.',
        {
          code: OPENAI_ERRORS.INVALID_REQUEST,
        }
      );
    }
  }

  async #execute(operation) {
    this.#assertOpen();

    try {
      return await operation();
    } catch (error) {
      throw normalizeOpenAIError(error);
    }
  }

  /* ------------------------------------------------------------------------
   * Responses API
   * ---------------------------------------------------------------------- */

  async createResponse(params = {}, requestOptions = {}) {
    assertObject(params, 'Responses request');

    const model = this.#resolveModel(
      params.model,
      this.#config.model,
      'OpenAI model'
    );

    if (
      params.input === undefined ||
      params.input === null
    ) {
      throw new OpenAIClientError(
        'Responses API input is required.',
        {
          code: OPENAI_ERRORS.INVALID_REQUEST,
        }
      );
    }

    const payload = {
      ...params,
      model,
    };

    this.#validatePayload(payload);

    return this.#execute(() =>
      this.#client.responses.create(
        payload,
        requestOptions
      )
    );
  }

  async retrieveResponse(responseId, requestOptions = {}) {
    assertNonEmptyString(responseId, 'Response ID');

    return this.#execute(() =>
      this.#client.responses.retrieve(
        responseId,
        requestOptions
      )
    );
  }

  async deleteResponse(responseId, requestOptions = {}) {
    assertNonEmptyString(responseId, 'Response ID');

    return this.#execute(() =>
      this.#client.responses.delete(
        responseId,
        requestOptions
      )
    );
  }

  /* ------------------------------------------------------------------------
   * Chat Completions API
   * ---------------------------------------------------------------------- */

  async createChatCompletion(
    params = {},
    requestOptions = {}
  ) {
    assertObject(params, 'Chat completion request');

    const model = this.#resolveModel(
      params.model,
      this.#config.model,
      'OpenAI model'
    );

    if (
      !Array.isArray(params.messages) ||
      params.messages.length === 0
    ) {
      throw new OpenAIClientError(
        'Chat messages are required.',
        {
          code: OPENAI_ERRORS.INVALID_REQUEST,
        }
      );
    }

    const payload = {
      ...params,
      model,
    };

    this.#validatePayload(payload);

    return this.#execute(() =>
      this.#client.chat.completions.create(
        payload,
        requestOptions
      )
    );
  }

  /* ------------------------------------------------------------------------
   * Embeddings API
   * ---------------------------------------------------------------------- */

  async createEmbedding(
    params = {},
    requestOptions = {}
  ) {
    assertObject(params, 'Embedding request');

    assertInput(params.input);

    const model = this.#resolveModel(
      params.model,
      this.#config.embeddingModel,
      'Embedding model'
    );

    const payload = {
      ...params,
      model,
    };

    this.#validatePayload(payload);

    return this.#execute(() =>
      this.#client.embeddings.create(
        payload,
        requestOptions
      )
    );
  }

  /* ------------------------------------------------------------------------
   * Moderation API
   * ---------------------------------------------------------------------- */

  async moderate(
    params = {},
    requestOptions = {}
  ) {
    assertObject(params, 'Moderation request');

    assertInput(params.input);

    const model = this.#resolveModel(
      params.model,
      this.#config.moderationModel || 'omni-moderation-latest',
      'Moderation model'
    );

    const payload = {
      ...params,
      model,
    };

    this.#validatePayload(payload);

    return this.#execute(() =>
      this.#client.moderations.create(
        payload,
        requestOptions
      )
    );
  }

  /* ------------------------------------------------------------------------
   * Files API
   * ---------------------------------------------------------------------- */

  async listFiles(params = {}, requestOptions = {}) {
    assertObject(params, 'File listing parameters');

    return this.#execute(() =>
      this.#client.files.list(
        params,
        requestOptions
      )
    );
  }

  async retrieveFile(fileId, requestOptions = {}) {
    assertNonEmptyString(fileId, 'File ID');

    return this.#execute(() =>
      this.#client.files.retrieve(
        fileId,
        requestOptions
      )
    );
  }

  async deleteFile(fileId, requestOptions = {}) {
    assertNonEmptyString(fileId, 'File ID');

    return this.#execute(() =>
      this.#client.files.delete(
        fileId,
        requestOptions
      )
    );
  }

  /* ------------------------------------------------------------------------
   * Models API
   * ---------------------------------------------------------------------- */

  async listModels(requestOptions = {}) {
    return this.#execute(() =>
      this.#client.models.list(requestOptions)
    );
  }

  async retrieveModel(modelId, requestOptions = {}) {
    assertNonEmptyString(modelId, 'Model ID');

    return this.#execute(() =>
      this.#client.models.retrieve(
        modelId,
        requestOptions
      )
    );
  }

  /* ------------------------------------------------------------------------
   * Raw SDK access
   * ---------------------------------------------------------------------- */

  getSDKClient() {
    this.#assertOpen();
    return this.#client;
  }

  /* ------------------------------------------------------------------------
   * Lifecycle
   * ---------------------------------------------------------------------- */

  async close() {
    if (this.#closed) return;

    this.#closed = true;

    if (typeof this.#client.close === 'function') {
      await this.#client.close();
    }
  }
}

/* ============================================================================
 * 7. SINGLETON MANAGEMENT
 * ============================================================================
 */

let singletonInstance = null;

export function createOpenAIClient(options = {}) {
  return new MedOrbitsOpenAIClient(options);
}

export function getOpenAIClient(options = {}) {
  if (!singletonInstance) {
    singletonInstance = createOpenAIClient(options);
  }

  return singletonInstance;
}

export async function resetOpenAIClient() {
  const current = singletonInstance;

  singletonInstance = null;

  if (current) {
    await current.close();
  }
}

/* ============================================================================
 * 8. CONVENIENCE FUNCTIONS
 * ============================================================================
 */

export async function createOpenAIResponse(
  params,
  requestOptions
) {
  return getOpenAIClient().createResponse(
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

export async function createOpenAIChatCompletion(
  params,
  requestOptions
) {
  return getOpenAIClient().createChatCompletion(
    params,
    requestOptions
  );
}

/* ============================================================================
 * 9. HEALTH / CONFIGURATION DIAGNOSTICS
 * ============================================================================
 */

export function getOpenAIClientStatus() {
  return Object.freeze({
    configured: Boolean(process.env.OPENAI_API_KEY),
    modelConfigured: Boolean(process.env.OPENAI_MODEL),
    embeddingModelConfigured: Boolean(
      process.env.OPENAI_EMBEDDING_MODEL
    ),
    moderationModelConfigured: true,
    initialized: singletonInstance !== null,
    closed: singletonInstance?.isClosed ?? false,
    version: OPENAI_CLIENT_VERSION,
  });
}

/* ============================================================================
 * 10. DEFAULT EXPORT
 * ============================================================================
 */

export default Object.freeze({
  createOpenAIClient,
  getOpenAIClient,
  resetOpenAIClient,
  getOpenAIConfig,
  getOpenAIClientStatus,
  normalizeOpenAIError,
  createOpenAIResponse,
  createOpenAIEmbedding,
  createOpenAIChatCompletion,
  moderateOpenAIInput,
  MedOrbitsOpenAIClient,
  OpenAIClientError,
});
