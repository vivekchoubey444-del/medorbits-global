/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * OpenAI Embeddings Adapter
 *
 * File          : /openai/clients/adapters/embeddings.adapter.js
 * Version       : 10.0.0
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
 * Centralized adapter for OpenAI embedding operations.
 *
 * Supported operations:
 *
 * - Single-text embeddings.
 * - Multiple-text embeddings.
 * - Sequential batch processing.
 * - Configurable embedding dimensions.
 * - Float and Base64 encoding.
 * - Optional vector normalization.
 * - Response validation and normalization.
 * - Usage and request metadata.
 * - AbortSignal propagation.
 * - Request timeout enforcement.
 * - Configurable input and batch limits.
 * - Adapter lifecycle management.
 *
 * ============================================================================
 * 2. DESIGN PRINCIPLES
 * ============================================================================
 *
 * - Use the official OpenAI SDK.
 * - Support dependency injection.
 * - Do not create an independent application singleton.
 * - Never expose API credentials.
 * - Never log input text or embedding vectors.
 * - Never silently truncate input.
 * - Do not automatically retry requests.
 * - Process batches sequentially by default.
 * - Preserve original input ordering.
 * - Validate provider vector dimensions.
 * - Keep provider-specific behavior inside this adapter.
 *
 * ============================================================================
 * 3. SECURITY
 * ============================================================================
 *
 * - Reject dangerous object properties.
 * - Reject circular request structures.
 * - Reject credential-bearing operation options.
 * - Enforce character and batch limits.
 * - Do not expose raw provider errors.
 * - Do not log input text or vectors.
 * - Do not silently change embedding dimensions.
 * - Do not return input text unless explicitly enabled.
 *
 * Token estimation is intentionally excluded.
 * Use a compatible tokenizer in the application layer.
 *
 * ============================================================================
 */

import {
  randomUUID,
} from 'node:crypto';

export const EMBEDDINGS_ADAPTER_VERSION = '10.0.0';

export const EMBEDDINGS_ADAPTER_ERRORS = Object.freeze({
  INVALID_CLIENT: 'EMBEDDINGS_INVALID_CLIENT',
  INVALID_INPUT: 'EMBEDDINGS_INVALID_INPUT',
  INVALID_MODEL: 'EMBEDDINGS_INVALID_MODEL',
  INVALID_DIMENSIONS: 'EMBEDDINGS_INVALID_DIMENSIONS',
  INVALID_OPTIONS: 'EMBEDDINGS_INVALID_OPTIONS',
  INPUT_TOO_LARGE: 'EMBEDDINGS_INPUT_TOO_LARGE',
  BATCH_TOO_LARGE: 'EMBEDDINGS_BATCH_TOO_LARGE',
  ABORTED: 'EMBEDDINGS_ABORTED',
  TIMEOUT: 'EMBEDDINGS_TIMEOUT',
  PROVIDER_ERROR: 'EMBEDDINGS_PROVIDER_ERROR',
  INVALID_RESPONSE: 'EMBEDDINGS_INVALID_RESPONSE',
  INVALID_VECTOR: 'EMBEDDINGS_INVALID_VECTOR',
  INVALID_ENCODING: 'EMBEDDINGS_INVALID_ENCODING',
  CLOSED: 'EMBEDDINGS_ADAPTER_CLOSED',
  OPERATION_IN_PROGRESS: 'EMBEDDINGS_OPERATION_IN_PROGRESS',
});

export const EMBEDDINGS_ADAPTER_DEFAULTS = Object.freeze({
  model: 'text-embedding-3-small',

  dimensions: undefined,
  encodingFormat: 'float',
  user: undefined,

  timeoutMs: 30_000,
  maxTimeoutMs: 600_000,

  maxInputItems: 2_048,
  maxBatchItems: 128,

  maxCharactersPerInput: 100_000,
  maxTotalCharacters: 500_000,

  maxDimensions: 3_072,
  minDimensions: 1,

  normalizeVectors: false,
  includeInputInResult: false,

  allowEmptyWhitespace: false,

  sequentialBatching: true,
  maxBatchCount: 128,

  includeRequestMetadata: true,
});

export const SUPPORTED_EMBEDDING_MODELS = Object.freeze([
  'text-embedding-3-small',
  'text-embedding-3-large',
  'text-embedding-ada-002',
]);

export const SUPPORTED_ENCODING_FORMATS = Object.freeze([
  'float',
  'base64',
]);

export const EMBEDDING_MODEL_DEFAULT_DIMENSIONS = Object.freeze({
  'text-embedding-3-small': 1536,
  'text-embedding-3-large': 3072,
  'text-embedding-ada-002': 1536,
});

const FORBIDDEN_OPTION_KEYS = new Set([
  'apikey',
  'authorization',
  'accesstoken',
  'client',
  'clientsecret',
  'credentials',
  'headers',
  'organization',
  'organizationid',
  'project',
  'projectid',
  'baseurl',
  'httpagent',
  'httpsagent',
  'fetch',
  'dispatcher',
  'dangerouslyallowbrowser',
]);

const SAFE_ERROR_CODES = new Set([
  'invalid_api_key',
  'authentication_error',
  'permission_denied',
  'rate_limit_exceeded',
  'insufficient_quota',
  'context_length_exceeded',
  'invalid_request_error',
  'server_error',
  'api_error',
]);

const PROVIDER_REQUEST_KEYS = Object.freeze([
  'model',
  'input',
  'dimensions',
  'encoding_format',
  'user',
]);

const DEFAULT_MAX_DIMENSIONS = 3_072;
const DEFAULT_MAX_BATCH_ITEMS = 128;
const MAX_HARD_INPUT_ITEMS = 100_000;
const MAX_HARD_CHARACTERS = 100_000_000;
const MAX_HARD_DIMENSIONS = 100_000;

/**
 * ============================================================================
 * 4. ERROR CLASS
 * ============================================================================
 */

export class EmbeddingsAdapterError extends Error {
  constructor(
    code,
    message,
    details = {},
    options = {},
  ) {
    super(
      message,
      options,
    );

    this.name = 'EmbeddingsAdapterError';
    this.code = code;

    this.details = Object.freeze({
      ...details,
    });

    Error.captureStackTrace?.(
      this,
      EmbeddingsAdapterError,
    );
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      details: this.details,
    };
  }
}

/**
 * ============================================================================
 * 5. GENERAL VALIDATION
 * ============================================================================
 */

function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== 'object'
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function assertPlainObject(value, name) {
  if (!isPlainObject(value)) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be a plain object.`,
    );
  }
}

function normalizeKey(key) {
  return String(key)
    .replace(/[-_\s]/g, '')
    .toLowerCase();
}

function assertSafeKeys(
  value,
  path = 'options',
  seen = new WeakSet(),
) {
  if (
    value === null ||
    typeof value !== 'object'
  ) {
    return;
  }

  if (seen.has(value)) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_OPTIONS,
      `Circular values are not allowed in ${path}.`,
    );
  }

  seen.add(value);

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      assertSafeKeys(
        value[index],
        `${path}[${index}]`,
        seen,
      );
    }

    seen.delete(value);
    return;
  }

  if (!isPlainObject(value)) {
    seen.delete(value);
    return;
  }

  for (const key of Object.keys(value)) {
    if (
      key === '__proto__' ||
      key === 'prototype' ||
      key === 'constructor'
    ) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_OPTIONS,
        `Forbidden property "${key}" in ${path}.`,
      );
    }

    if (FORBIDDEN_OPTION_KEYS.has(normalizeKey(key))) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_OPTIONS,
        `Sensitive or unsupported option "${key}" is not allowed.`,
      );
    }

    assertSafeKeys(
      value[key],
      `${path}.${key}`,
      seen,
    );
  }

  seen.delete(value);
}

function validateNonEmptyString(
  value,
  name,
  maxLength = 512,
) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > maxLength
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_INPUT,
      `${name} must be a non-empty string of at most ${maxLength} characters.`,
    );
  }

  return value;
}

function validateInteger(
  value,
  name,
  minimum,
  maximum,
) {
  if (
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be an integer between ${minimum} and ${maximum}.`,
      {
        minimum,
        maximum,
      },
    );
  }

  return value;
}

function validateBoolean(value, name) {
  if (typeof value !== 'boolean') {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be a boolean.`,
    );
  }

  return value;
}

function validateModel(model) {
  validateNonEmptyString(model, 'model', 128);

  if (!SUPPORTED_EMBEDDING_MODELS.includes(model)) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_MODEL,
      `Unsupported embedding model "${model}".`,
      {
        supportedModels: SUPPORTED_EMBEDDING_MODELS,
      },
    );
  }

  return model;
}

function validateSignal(signal) {
  if (signal === undefined || signal === null) {
    return;
  }

  if (
    typeof signal !== 'object' ||
    typeof signal.aborted !== 'boolean' ||
    typeof signal.addEventListener !== 'function'
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_OPTIONS,
      'signal must be a valid AbortSignal.',
    );
  }
}

function throwIfAborted(signal) {
  if (!signal?.aborted) {
    return;
  }

  const reason = signal.reason;

  if (
    reason instanceof EmbeddingsAdapterError &&
    reason.code === EMBEDDINGS_ADAPTER_ERRORS.TIMEOUT
  ) {
    throw reason;
  }

  throw new EmbeddingsAdapterError(
    EMBEDDINGS_ADAPTER_ERRORS.ABORTED,
    'The embedding request was aborted.',
    {
      reason: 'REQUEST_ABORTED',
    },
    {
      cause: reason,
    },
  );
}

/**
 * ============================================================================
 * 6. CONFIGURATION
 * ============================================================================
 */

function resolveConfig(defaults = {}) {
  assertPlainObject(defaults, 'defaults');
  assertSafeKeys(defaults, 'defaults');

  const config = {
    ...EMBEDDINGS_ADAPTER_DEFAULTS,
    ...defaults,
  };

  validateModel(config.model);

  if (
    !SUPPORTED_ENCODING_FORMATS.includes(
      config.encodingFormat,
    )
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_OPTIONS,
      'encodingFormat must be "float" or "base64".',
    );
  }

  if (
    config.dimensions !== undefined
  ) {
    validateInteger(
      config.dimensions,
      'dimensions',
      config.minDimensions,
      config.maxDimensions,
    );
  }

  validateInteger(
    config.timeoutMs,
    'timeoutMs',
    1,
    config.maxTimeoutMs,
  );

  validateInteger(
    config.maxTimeoutMs,
    'maxTimeoutMs',
    1,
    600_000,
  );

  validateInteger(
    config.maxInputItems,
    'maxInputItems',
    1,
    MAX_HARD_INPUT_ITEMS,
  );

  validateInteger(
    config.maxBatchItems,
    'maxBatchItems',
    1,
    config.maxInputItems,
  );

  validateInteger(
    config.maxCharactersPerInput,
    'maxCharactersPerInput',
    1,
    MAX_HARD_CHARACTERS,
  );

  validateInteger(
    config.maxTotalCharacters,
    'maxTotalCharacters',
    1,
    MAX_HARD_CHARACTERS,
  );

  validateInteger(
    config.maxDimensions,
    'maxDimensions',
    1,
    MAX_HARD_DIMENSIONS,
  );

  validateInteger(
    config.minDimensions,
    'minDimensions',
    1,
    config.maxDimensions,
  );

  validateInteger(
    config.maxBatchCount,
    'maxBatchCount',
    1,
    MAX_HARD_INPUT_ITEMS,
  );

  for (const key of [
    'normalizeVectors',
    'includeInputInResult',
    'allowEmptyWhitespace',
    'sequentialBatching',
    'includeRequestMetadata',
  ]) {
    validateBoolean(config[key], key);
  }

  if (config.user !== undefined) {
    validateNonEmptyString(
      config.user,
      'user',
      512,
    );
  }

  if (config.signal !== undefined) {
    validateSignal(config.signal);
  }

  if (
    config.dimensions !== undefined &&
    config.dimensions > config.maxDimensions
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_DIMENSIONS,
      'Requested dimensions exceed the configured maximum.',
    );
  }

  return Object.freeze(config);
}

/**
 * ============================================================================
 * 7. TIMEOUT AND ABORT MANAGEMENT
 * ============================================================================
 */

function createTimeoutSignal(
  timeoutMs,
  externalSignal,
) {
  validateInteger(
    timeoutMs,
    'timeoutMs',
    1,
    600_000,
  );

  validateSignal(externalSignal);

  const controller = new AbortController();

  const abortFromExternalSignal = () => {
    controller.abort(
      new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.ABORTED,
        'The embedding request was aborted.',
        {},
        {
          cause: externalSignal?.reason,
        },
      ),
    );
  };

  if (externalSignal?.aborted) {
    abortFromExternalSignal();
  } else if (externalSignal) {
    externalSignal.addEventListener(
      'abort',
      abortFromExternalSignal,
      { once: true },
    );
  }

  const timer = setTimeout(() => {
    controller.abort(
      new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.TIMEOUT,
        'The embedding request exceeded its timeout.',
        {
          timeoutMs,
        },
      ),
    );
  }, timeoutMs);

  timer.unref?.();

  return {
    signal: controller.signal,

    cleanup() {
      clearTimeout(timer);

      externalSignal?.removeEventListener(
        'abort',
        abortFromExternalSignal,
      );
    },
  };
}

/**
 * ============================================================================
 * 8. PROVIDER ERROR NORMALIZATION
 * ============================================================================
 */

function normalizeProviderError(error, signal) {
  if (signal?.aborted) {
    const reason = signal.reason;

    if (
      reason instanceof EmbeddingsAdapterError &&
      reason.code === EMBEDDINGS_ADAPTER_ERRORS.TIMEOUT
    ) {
      return reason;
    }

    return new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.ABORTED,
      'The embedding request was aborted.',
      {},
      {
        cause: reason,
      },
    );
  }

  if (error instanceof EmbeddingsAdapterError) {
    return error;
  }

  const status = Number.isInteger(error?.status)
    ? error.status
    : Number.isInteger(error?.statusCode)
      ? error.statusCode
      : undefined;

  const rawCode =
    typeof error?.code === 'string'
      ? error.code
      : typeof error?.error?.code === 'string'
        ? error.error.code
        : undefined;

  const safeCode = rawCode && SAFE_ERROR_CODES.has(rawCode)
    ? rawCode
    : 'api_error';

  const requestId =
    typeof error?.request_id === 'string'
      ? error.request_id
      : typeof error?.requestID === 'string'
        ? error.requestID
        : typeof error?.headers?.get === 'function'
          ? error.headers.get('x-request-id')
          : undefined;

  const retryable =
    status === 429 ||
    (status >= 500 && status <= 599);

  return new EmbeddingsAdapterError(
    EMBEDDINGS_ADAPTER_ERRORS.PROVIDER_ERROR,
    'The embedding provider request failed.',
    {
      status,
      providerCode: safeCode,
      requestId,
      retryable,
    },
    {
      cause: error,
    },
  );
}

/**
 * ============================================================================
 * 9. CLIENT RESOLUTION
 * ============================================================================
 */

function resolveEmbeddingsClient(client) {
  if (!client || typeof client !== 'object') {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_CLIENT,
      'A valid initialized OpenAI SDK client is required.',
    );
  }

  const embeddings = client.embeddings;

  if (
    !embeddings ||
    typeof embeddings.create !== 'function'
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_CLIENT,
      'A compatible OpenAI client with embeddings.create() is required.',
    );
  }

  return embeddings.create.bind(embeddings);
}

/**
 * ============================================================================
 * 10. INPUT NORMALIZATION
 * ============================================================================
 */

function normalizeInput(input, config) {
  const inputs = typeof input === 'string'
    ? [input]
    : input;

  if (
    !Array.isArray(inputs) ||
    inputs.length === 0
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_INPUT,
      'input must be a non-empty string or an array of strings.',
    );
  }

  if (inputs.length > config.maxInputItems) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.BATCH_TOO_LARGE,
      `Input contains more than ${config.maxInputItems} items.`,
      {
        actual: inputs.length,
        maximum: config.maxInputItems,
      },
    );
  }

  let totalCharacters = 0;

  const normalized = inputs.map((item, index) => {
    if (
      typeof item !== 'string' ||
      item.length === 0 ||
      (
        !config.allowEmptyWhitespace &&
        item.trim().length === 0
      )
    ) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_INPUT,
        `input[${index}] must be a non-empty string.`,
        {
          index,
        },
      );
    }

    if (item.length > config.maxCharactersPerInput) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INPUT_TOO_LARGE,
        `input[${index}] exceeds the maximum character limit.`,
        {
          index,
          actual: item.length,
          maximum: config.maxCharactersPerInput,
        },
      );
    }

    totalCharacters += item.length;

    return item;
  });

  if (totalCharacters > config.maxTotalCharacters) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INPUT_TOO_LARGE,
      'Combined input exceeds the configured character limit.',
      {
        actual: totalCharacters,
        maximum: config.maxTotalCharacters,
      },
    );
  }

  return {
    inputs: normalized,
    totalCharacters,
  };
}

/**
 * ============================================================================
 * 11. VECTOR VALIDATION AND NORMALIZATION
 * ============================================================================
 */

function normalizeBase64Embedding(value, index) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_ENCODING,
      `Base64 embedding at index ${index} is invalid.`,
      {
        index,
      },
    );
  }

  const buffer = Buffer.from(value, 'base64');

  if (buffer.length === 0 || buffer.length % 4 !== 0) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_ENCODING,
      `Base64 embedding at index ${index} has an invalid binary length.`,
      {
        index,
      },
    );
  }

  if (buffer.toString('base64') !== value) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_ENCODING,
      `Base64 embedding at index ${index} is not canonical.`,
      {
        index,
      },
    );
  }

  return value;
}

function decodeBase64Embedding(value, index, dimensions) {
  const encoded = normalizeBase64Embedding(
    value,
    index,
  );

  const buffer = Buffer.from(encoded, 'base64');

  if (buffer.length !== dimensions * 4) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_VECTOR,
      `Base64 embedding at index ${index} has an unexpected dimension.`,
      {
        index,
        expectedDimensions: dimensions,
        actualDimensions: buffer.length / 4,
      },
    );
  }

  const vector = new Array(dimensions);

  for (let offset = 0; offset < buffer.length; offset += 4) {
    vector[offset / 4] = buffer.readFloatLE(offset);
  }

  if (!vector.every(Number.isFinite)) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_VECTOR,
      `Base64 embedding at index ${index} contains invalid floating-point values.`,
      {
        index,
      },
    );
  }

  return vector;
}

function normalizeVector(
  vector,
  dimensions,
  index,
) {
  if (
    !Array.isArray(vector) &&
    !ArrayBuffer.isView(vector)
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_VECTOR,
      `Embedding at index ${index} is not a numeric vector.`,
      {
        index,
      },
    );
  }

  const result = Array.from(vector);

  if (
    result.length !== dimensions ||
    result.length === 0 ||
    !result.every(Number.isFinite)
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_VECTOR,
      `Embedding at index ${index} has an invalid vector shape.`,
      {
        index,
        expectedDimensions: dimensions,
        actualDimensions: result.length,
      },
    );
  }

  return result;
}

function normalizeVectorMagnitude(vector, index) {
  let squaredMagnitude = 0;

  for (const value of vector) {
    squaredMagnitude += value * value;
  }

  const magnitude = Math.sqrt(squaredMagnitude);

  if (
    !Number.isFinite(magnitude) ||
    magnitude === 0
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_VECTOR,
      `Embedding at index ${index} cannot be normalized.`,
      {
        index,
      },
    );
  }

  return vector.map(
    value => value / magnitude,
  );
}

/**
 * ============================================================================
 * 12. USAGE NORMALIZATION
 * ============================================================================
 */

function normalizeUsage(usage) {
  if (!usage || typeof usage !== 'object') {
    return Object.freeze({
      promptTokens: 0,
      totalTokens: 0,
    });
  }

  return Object.freeze({
    promptTokens: Number.isSafeInteger(usage.prompt_tokens)
      ? usage.prompt_tokens
      : 0,

    totalTokens: Number.isSafeInteger(usage.total_tokens)
      ? usage.total_tokens
      : 0,
  });
}

/**
 * ============================================================================
 * 13. RESPONSE NORMALIZATION
 * ============================================================================
 */

function normalizeResponse(
  response,
  config,
  requestId,
) {
  if (
    !response ||
    !Array.isArray(response.data) ||
    response.data.length === 0
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The embedding provider returned an invalid response.',
    );
  }

  if (response.data.length !== config.inputCount) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The provider returned an unexpected number of embeddings.',
      {
        expected: config.inputCount,
        actual: response.data.length,
      },
    );
  }

  const sorted = [...response.data].sort((a, b) => {
    if (
      !Number.isInteger(a?.index) ||
      !Number.isInteger(b?.index)
    ) {
      return 0;
    }

    return a.index - b.index;
  });

  const seenIndexes = new Set();

  const embeddings = sorted.map((item, index) => {
    if (
      !item ||
      !Number.isSafeInteger(item.index) ||
      item.index < 0 ||
      item.index >= config.inputCount ||
      seenIndexes.has(item.index)
    ) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_RESPONSE,
        'The provider returned invalid or duplicate embedding indexes.',
        {
          index,
        },
      );
    }

    seenIndexes.add(item.index);

    if (item.index !== index) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_RESPONSE,
        'The provider returned missing or non-contiguous embedding indexes.',
        {
          expected: index,
          actual: item.index,
        },
      );
    }

    let embedding;

    if (config.encodingFormat === 'base64') {
      embedding = normalizeBase64Embedding(
        item.embedding,
        index,
      );

      if (config.normalizeVectors) {
        const decoded = decodeBase64Embedding(
          embedding,
          index,
          config.expectedDimensions,
        );

        embedding = Object.freeze(
          normalizeVectorMagnitude(decoded, index),
        );
      }
    } else {
      embedding = normalizeVector(
        item.embedding,
        config.expectedDimensions,
        index,
      );

      if (config.normalizeVectors) {
        embedding = normalizeVectorMagnitude(
          embedding,
          index,
        );
      }

      embedding = Object.freeze(embedding);
    }

    return Object.freeze({
      index,
      embedding,
      object: item.object ?? 'embedding',
    });
  });

  const usage = normalizeUsage(response.usage);

  const result = {
    id: requestId,
    object: 'list',
    model: response.model ?? config.model,
    dimensions: config.expectedDimensions,
    encodingFormat: config.encodingFormat,
    data: Object.freeze(embeddings),
    usage,
    requestId:
      response._request_id ??
      response.request_id ??
      null,
    createdAt: new Date().toISOString(),
  };

  return Object.freeze(result);
}

/**
 * ============================================================================
 * 14. PROVIDER REQUEST CONSTRUCTION
 * ============================================================================
 */

function buildProviderRequest(input, config) {
  const request = {
    model: config.model,
    input,
    encoding_format: config.encodingFormat,
  };

  if (config.dimensions !== undefined) {
    request.dimensions = config.dimensions;
  }

  if (config.user !== undefined) {
    request.user = config.user;
  }

  return request;
}

/**
 * ============================================================================
 * 15. EMBEDDING DIMENSION RESOLUTION
 * ============================================================================
 */

function resolveExpectedDimensions(config) {
  const modelDimensions =
    EMBEDDING_MODEL_DEFAULT_DIMENSIONS[config.model];

  const expected = config.dimensions ?? modelDimensions;

  if (
    !Number.isSafeInteger(expected) ||
    expected < config.minDimensions ||
    expected > config.maxDimensions
  ) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_DIMENSIONS,
      'Expected embedding dimensions are outside the configured limits.',
      {
        expected,
        minimum: config.minDimensions,
        maximum: config.maxDimensions,
      },
    );
  }

  return expected;
}

/**
 * ============================================================================
 * 16. ADAPTER FACTORY
 * ============================================================================
 */

export function createEmbeddingsAdapter({
  client,
  defaults = {},
  onRequest,
  onResponse,
  onError,
} = {}) {
  if (!client) {
    throw new EmbeddingsAdapterError(
      EMBEDDINGS_ADAPTER_ERRORS.INVALID_CLIENT,
      'client is required.',
    );
  }

  const createEmbedding = resolveEmbeddingsClient(client);

  const baseConfig = resolveConfig(defaults);

  for (const [name, callback] of Object.entries({
    onRequest,
    onResponse,
    onError,
  })) {
    if (
      callback !== undefined &&
      typeof callback !== 'function'
    ) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_OPTIONS,
        `${name} must be a function.`,
      );
    }
  }

  let closed = false;
  let activeOperations = 0;

  function assertOpen() {
    if (closed) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.CLOSED,
        'The embeddings adapter has been closed.',
      );
    }
  }

  function emitError(metadata) {
    try {
      onError?.(Object.freeze(metadata));
    } catch {
      // Observer failures must not replace operation failures.
    }
  }

  function normalizeOperationConfig(options = {}) {
    assertPlainObject(options, 'operation options');
    assertSafeKeys(options);

    const config = resolveConfig({
      ...baseConfig,
      ...options,
    });

    const expectedDimensions =
      resolveExpectedDimensions(config);

    return {
      ...config,
      expectedDimensions,
    };
  }

  /**
   * --------------------------------------------------------------------------
   * 16.1 SINGLE PROVIDER REQUEST
   * --------------------------------------------------------------------------
   */

  async function executeSingle(
    inputs,
    config,
    batchMetadata = {},
  ) {
    assertOpen();

    throwIfAborted(config.signal);

    const requestId = randomUUID();

    const timeout = createTimeoutSignal(
      config.timeoutMs,
      config.signal,
    );

    const providerRequest = buildProviderRequest(
      inputs,
      config,
    );

    const requestOptions = {
      signal: timeout.signal,
      timeout: config.timeoutMs,
    };

    const metadata = Object.freeze({
      requestId,
      model: config.model,
      inputCount: inputs.length,
      totalCharacters: inputs.reduce(
        (sum, value) => sum + value.length,
        0,
      ),
      dimensions: config.expectedDimensions,
      encodingFormat: config.encodingFormat,
      ...batchMetadata,
    });

    activeOperations += 1;

    try {
      throwIfAborted(timeout.signal);

      onRequest?.(metadata);

      const response = await createEmbedding(
        providerRequest,
        requestOptions,
      );

      throwIfAborted(timeout.signal);

      const normalized = normalizeResponse(
        response,
        {
          ...config,
          inputCount: inputs.length,
        },
        requestId,
      );

      const result = {
        ...normalized,
      };

      if (config.includeInputInResult) {
        result.input = Object.freeze([...inputs]);
      }

      const finalResult = Object.freeze(result);

      onResponse?.(
        Object.freeze({
          requestId,
          model: finalResult.model,
          inputCount: inputs.length,
          dimensions: finalResult.dimensions,
          usage: finalResult.usage,
          ...batchMetadata,
        }),
      );

      return finalResult;
    } catch (error) {
      const normalizedError = normalizeProviderError(
        error,
        timeout.signal,
      );

      emitError({
        requestId,
        code: normalizedError.code,
        message: normalizedError.message,
        details: normalizedError.details,
        ...batchMetadata,
      });

      throw normalizedError;
    } finally {
      timeout.cleanup();
      activeOperations -= 1;
    }
  }

  /**
   * --------------------------------------------------------------------------
   * 16.2 STANDARD EMBEDDING REQUEST
   * --------------------------------------------------------------------------
   */

  async function embed(input, options = {}) {
    assertOpen();

    const config = normalizeOperationConfig(options);

    const normalized = normalizeInput(
      input,
      config,
    );

    if (normalized.inputs.length > config.maxBatchItems) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.BATCH_TOO_LARGE,
        `A single request cannot exceed ${config.maxBatchItems} items.`,
        {
          actual: normalized.inputs.length,
          maximum: config.maxBatchItems,
        },
      );
    }

    return executeSingle(
      normalized.inputs,
      config,
    );
  }

  /**
   * --------------------------------------------------------------------------
   * 16.3 SINGLE INPUT EMBEDDING
   * --------------------------------------------------------------------------
   */

  async function embedOne(input, options = {}) {
    if (typeof input !== 'string') {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_INPUT,
        'embedOne requires a single string.',
      );
    }

    const result = await embed(
      input,
      options,
    );

    if (result.data.length !== 1) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_RESPONSE,
        'embedOne expected exactly one embedding.',
      );
    }

    return Object.freeze({
      ...result.data[0],
      model: result.model,
      dimensions: result.dimensions,
      encodingFormat: result.encodingFormat,
      usage: result.usage,
      requestId: result.requestId,
      createdAt: result.createdAt,
    });
  }

  /**
   * --------------------------------------------------------------------------
   * 16.4 BATCH PROCESSING
   * --------------------------------------------------------------------------
   *
   * Batches are processed sequentially by default.
   *
   * This avoids unbounded concurrent requests and reduces rate-limit pressure.
   * Results retain original input order.
   */

  async function embedBatch(inputs, options = {}) {
    assertOpen();

    const config = normalizeOperationConfig(options);

    const normalized = normalizeInput(
      inputs,
      config,
    );

    const batchSize = options.batchSize ??
      config.maxBatchItems;

    validateInteger(
      batchSize,
      'batchSize',
      1,
      config.maxBatchItems,
    );

    const batches = [];

    for (
      let index = 0;
      index < normalized.inputs.length;
      index += batchSize
    ) {
      batches.push({
        index: batches.length,
        start: index,
        inputs: normalized.inputs.slice(
          index,
          index + batchSize,
        ),
      });
    }

    if (batches.length > config.maxBatchCount) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.BATCH_TOO_LARGE,
        'The number of batches exceeds the configured maximum.',
        {
          actual: batches.length,
          maximum: config.maxBatchCount,
        },
      );
    }

    if (!config.sequentialBatching && batches.length > 1) {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_OPTIONS,
        'Concurrent batching is not supported by this adapter version. Enable sequentialBatching.',
      );
    }

    const results = [];

    for (const batch of batches) {
      assertOpen();
      throwIfAborted(config.signal);

      const result = await executeSingle(
        batch.inputs,
        config,
        {
          batchIndex: batch.index,
          batchStartIndex: batch.start,
          batchCount: batches.length,
        },
      );

      results.push(result);
    }

    const data = [];

    let promptTokens = 0;
    let totalTokens = 0;

    for (const result of results) {
      for (const item of result.data) {
        data.push(
          Object.freeze({
            ...item,
            index: data.length,
          }),
        );
      }

      promptTokens += result.usage.promptTokens;
      totalTokens += result.usage.totalTokens;
    }

    const combined = {
      id: randomUUID(),
      object: 'list',
      model: results[0]?.model ?? config.model,
      dimensions: results[0]?.dimensions ?? config.expectedDimensions,
      encodingFormat: config.encodingFormat,
      data: Object.freeze(data),

      usage: Object.freeze({
        promptTokens,
        totalTokens,
      }),

      requestId: null,
      batchCount: results.length,
      inputCount: normalized.inputs.length,
      createdAt: new Date().toISOString(),
    };

    if (config.includeInputInResult) {
      combined.input = Object.freeze([
        ...normalized.inputs,
      ]);
    }

    if (config.includeRequestMetadata) {
      combined.requests = Object.freeze(
        results.map((result, index) =>
          Object.freeze({
            batchIndex: index,
            requestId: result.requestId,
            inputCount: result.data.length,
            usage: result.usage,
          }),
        ),
      );
    }

    return Object.freeze(combined);
  }

  /**
   * --------------------------------------------------------------------------
   * 16.5 FLOAT VECTOR SHORTCUT
   * --------------------------------------------------------------------------
   */

  async function embedText(input, options = {}) {
    const result = await embedOne(
      input,
      options,
    );

    if (typeof result.embedding === 'string') {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_ENCODING,
        'embedText requires encodingFormat "float".',
      );
    }

    return result.embedding;
  }

  /**
   * --------------------------------------------------------------------------
   * 16.6 BASE64 VECTOR DECODING
   * --------------------------------------------------------------------------
   */

  async function embedBase64(input, options = {}) {
    const result = await embedOne(
      input,
      {
        ...options,
        encodingFormat: 'base64',
      },
    );

    if (typeof result.embedding !== 'string') {
      throw new EmbeddingsAdapterError(
        EMBEDDINGS_ADAPTER_ERRORS.INVALID_RESPONSE,
        'The provider did not return a Base64 embedding.',
      );
    }

    const vector = decodeBase64Embedding(
      result.embedding,
      result.index,
      result.dimensions,
    );

    return Object.freeze({
      ...result,
      embedding: Object.freeze(vector),
      originalEncoding: 'base64',
    });
  }

  /**
   * --------------------------------------------------------------------------
   * 16.7 STATUS AND CAPABILITIES
   * --------------------------------------------------------------------------
   */

  async function inspect() {
    const config = normalizeOperationConfig();

    return Object.freeze({
      name: 'MedOrbitsEmbeddingsAdapter',
      version: EMBEDDINGS_ADAPTER_VERSION,
      provider: 'openai',
      closed,
      activeOperations,

      supportedModels: SUPPORTED_EMBEDDING_MODELS,
      supportedEncodingFormats: SUPPORTED_ENCODING_FORMATS,

      modelDimensions: EMBEDDING_MODEL_DEFAULT_DIMENSIONS,

      configuration: Object.freeze({
        model: config.model,
        dimensions: config.dimensions ?? null,
        expectedDimensions: config.expectedDimensions,
        encodingFormat: config.encodingFormat,
        timeoutMs: config.timeoutMs,
        maxInputItems: config.maxInputItems,
        maxBatchItems: config.maxBatchItems,
        maxCharactersPerInput: config.maxCharactersPerInput,
        maxTotalCharacters: config.maxTotalCharacters,
        normalizeVectors: config.normalizeVectors,
        sequentialBatching: config.sequentialBatching,
      }),

      security: Object.freeze({
        inputLogging: false,
        vectorLogging: false,
        automaticRetries: false,
        silentTruncation: false,
        credentialsInOperationOptions: false,
      }),
    });
  }

  /**
   * --------------------------------------------------------------------------
   * 16.8 ADAPTER SHUTDOWN
   * --------------------------------------------------------------------------
   *
   * The adapter does not own the injected SDK client.
   * Closing the adapter does not close the application client.
   */

  async function close() {
    if (closed) {
      return Object.freeze({
        closed: true,
        activeOperations,
      });
    }

    closed = true;

    return Object.freeze({
      closed: true,
      activeOperations,
    });
  }

  return Object.freeze({
    embed,
    embedOne,
    embedBatch,
    embedText,
    embedBase64,
    inspect,
    close,
  });
}

/**
 * ============================================================================
 * 17. FACTORY HELPER
 * ============================================================================
 */

export function createEmbeddingsAdapterFromClient(
  client,
  options = {},
) {
  assertPlainObject(options, 'options');

  return createEmbeddingsAdapter({
    ...options,
    client,
  });
}

/**
 * ============================================================================
 * 18. ERROR AND VERSION UTILITIES
 * ============================================================================
 */

export function isEmbeddingsAdapterError(error) {
  return error instanceof EmbeddingsAdapterError;
}

export function getEmbeddingsAdapterVersion() {
  return EMBEDDINGS_ADAPTER_VERSION;
}

/**
 * ============================================================================
 * 19. MODULE METADATA
 * ============================================================================
 */

export const EMBEDDINGS_ADAPTER_METADATA = Object.freeze({
  name: 'MedOrbits OpenAI Embeddings Adapter',
  version: EMBEDDINGS_ADAPTER_VERSION,

  module: 'openai/clients/adapters/embeddings.adapter.js',

  project: 'MedOrbits Global',
  projectVersion: '3.2.3',

  runtime: 'node',
  minimumNodeVersion: '22.19.0',

  provider: 'openai',

  operations: Object.freeze([
    'embed',
    'embedOne',
    'embedBatch',
    'embedText',
    'embedBase64',
    'inspect',
    'close',
  ]),

  capabilities: Object.freeze({
    singleInput: true,
    multipleInputs: true,
    sequentialBatching: true,
    configurableDimensions: true,
    floatEncoding: true,
    base64Encoding: true,
    vectorNormalization: true,
    responseNormalization: true,
    usageMetadata: true,
    requestMetadata: true,
    abortSignal: true,
    timeoutPropagation: true,
    dependencyInjection: true,
    lifecycleManagement: true,
  }),

  security: Object.freeze({
    credentialLogging: false,
    inputLogging: false,
    vectorLogging: false,
    boundedInputItems: true,
    boundedInputCharacters: true,
    boundedBatchCount: true,
    forbiddenOptionValidation: true,
    prototypePollutionProtection: true,
    circularReferenceProtection: true,
    silentTruncation: false,
    automaticRetries: false,
  }),
});

/**
 * ============================================================================
 * 20. DEFAULT EXPORT
 * ============================================================================
 */

export default Object.freeze({
  EMBEDDINGS_ADAPTER_VERSION,
  EMBEDDINGS_ADAPTER_ERRORS,
  EMBEDDINGS_ADAPTER_DEFAULTS,

  SUPPORTED_EMBEDDING_MODELS,
  SUPPORTED_ENCODING_FORMATS,
  EMBEDDING_MODEL_DEFAULT_DIMENSIONS,

  EmbeddingsAdapterError,

  createEmbeddingsAdapter,
  createEmbeddingsAdapterFromClient,

  isEmbeddingsAdapterError,
  getEmbeddingsAdapterVersion,

  metadata: EMBEDDINGS_ADAPTER_METADATA,
});

/**
 * ============================================================================
 * END OF FILE
 * ============================================================================
 */
