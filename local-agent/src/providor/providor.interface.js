
'use strict';

/**
 * MedOrbits Local Agent -- Provider Interface
 * -------------------------------------------
 * Defines a consistent contract for local and remote AI providers.
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-ins only.
 */

const PROVIDER_INTERFACE_VERSION = '1.1.0';

const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_MODEL_LENGTH = 200;
const MAX_PROMPT_LENGTH = 1_000_000;
const MAX_MESSAGES = 500;
const MAX_METADATA_DEPTH = 10;

const VALID_ROLES = new Set([
  'system',
  'user',
  'assistant'
]);

class ProviderError extends Error {
  constructor(message, options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'ProviderError';
    this.code = options.code || 'PROVIDER_ERROR';
    this.provider = options.provider || options.providor || 'unknown';
    this.retryable = options.retryable === true;
    this.status = options.status ?? null;
  }

  // Backward-compatible spelling.
  get providor() {
    return this.provider;
  }
}

function validateNonEmptyString(value, name, maxLength) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(`${name} must be a non-empty string.`);
  }

  if (value.length > maxLength) {
    throw new TypeError(
      `${name} exceeds ${maxLength} characters.`
    );
  }

  if (/[\u0000-\u001F\u007F]/.test(value)) {
    throw new TypeError(
      `${name} contains invalid control characters.`
    );
  }

  return value.trim();
}

function validateModel(model) {
  return validateNonEmptyString(
    model,
    'model',
    MAX_MODEL_LENGTH
  );
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new TypeError(
      'messages must be a non-empty array.'
    );
  }

  if (messages.length > MAX_MESSAGES) {
    throw new TypeError(
      `messages cannot exceed ${MAX_MESSAGES} items.`
    );
  }

  return messages.map((message, index) => {
    if (
      !message ||
      typeof message !== 'object' ||
      Array.isArray(message)
    ) {
      throw new TypeError(
        `messages[${index}] must be an object.`
      );
    }

    if (!VALID_ROLES.has(message.role)) {
      throw new TypeError(
        `messages[${index}].role is invalid.`
      );
    }

    if (
      typeof message.content !== 'string' ||
      !message.content.trim()
    ) {
      throw new TypeError(
        `messages[${index}].content must be a non-empty string.`
      );
    }

    if (message.content.length > MAX_PROMPT_LENGTH) {
      throw new TypeError(
        `messages[${index}].content exceeds the size limit.`
      );
    }

    return Object.freeze({
      role: message.role,
      content: message.content
    });
  });
}

function validateTimeout(
  timeoutMs,
  fallback = DEFAULT_TIMEOUT_MS
) {
  const value = timeoutMs ?? fallback;

  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      'timeoutMs must be a positive safe integer.'
    );
  }

  return value;
}

/**
 * Safely clone metadata without returning provider-owned objects.
 */
function sanitizeMetadata(value, depth = 0, seen = new WeakSet()) {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    typeof value === 'number'
  ) {
    return value;
  }

  if (
    value === undefined ||
    typeof value === 'function' ||
    typeof value === 'symbol' ||
    typeof value === 'bigint'
  ) {
    return null;
  }

  if (typeof value !== 'object') {
    return null;
  }

  if (depth >= MAX_METADATA_DEPTH || seen.has(value)) {
    return null;
  }

  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) =>
      sanitizeMetadata(item, depth + 1, seen)
    );
  }

  const output = {};

  for (const [key, item] of Object.entries(value)) {
    if (
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype'
    ) {
      continue;
    }

    output[key] = sanitizeMetadata(
      item,
      depth + 1,
      seen
    );
  }

  return output;
}

/**
 * Normalize provider-specific output into a shared response shape.
 */
function normalizeResult(provider, result) {
  if (
    !result ||
    typeof result !== 'object' ||
    Array.isArray(result)
  ) {
    throw new ProviderError(
      'Provider returned an invalid response.',
      {
        provider,
        code: 'INVALID_RESPONSE'
      }
    );
  }

  let content = null;

  if (typeof result.content === 'string') {
    content = result.content;
  } else if (typeof result.response === 'string') {
    content = result.response;
  } else if (
    typeof result.message?.content === 'string'
  ) {
    content = result.message.content;
  }

  if (content === null) {
    throw new ProviderError(
      'Provider response has no text content.',
      {
        provider,
        code: 'INVALID_RESPONSE'
      }
    );
  }

  return {
    provider,
    model:
      typeof result.model === 'string'
        ? result.model
        : null,
    content,
    done: result.done !== false,
    usage: sanitizeMetadata(result.usage),
    metadata: sanitizeMetadata(result.metadata)
  };
}

function createAbortError(
  provider,
  code,
  message,
  retryable = false
) {
  return new ProviderError(message, {
    provider,
    code,
    retryable
  });
}

/**
 * Execute an operation with timeout and optional cancellation.
 *
 * Providers should honour the supplied AbortSignal.
 * JavaScript cannot forcibly stop a provider that ignores it.
 */
async function executeWithTimeout(operation, options = {}) {
  if (typeof operation !== 'function') {
    throw new TypeError(
      'operation must be a function.'
    );
  }

  const provider = options.provider || options.providor || 'unknown';
  const timeoutMs = validateTimeout(options.timeoutMs);
  const externalSignal = options.signal;

  if (
    externalSignal !== undefined &&
    (
      !externalSignal ||
      typeof externalSignal.addEventListener !== 'function' ||
      typeof externalSignal.aborted !== 'boolean'
    )
  ) {
    throw new TypeError(
      'signal must be a valid AbortSignal.'
    );
  }

  if (externalSignal?.aborted) {
    throw createAbortError(
      provider,
      'REQUEST_ABORTED',
      'Provider request was cancelled.'
    );
  }

  const controller = new AbortController();

  let timer;
  let abortHandler;

  let rejectInterruption;

  const interruptionPromise = new Promise((_, reject) => {
    rejectInterruption = reject;
  });

  timer = setTimeout(() => {
    controller.abort();

    rejectInterruption(
      createAbortError(
        provider,
        'REQUEST_TIMEOUT',
        'Provider request timed out.',
        true
      )
    );
  }, timeoutMs);

  if (externalSignal) {
    abortHandler = () => {
      controller.abort(externalSignal.reason);

      rejectInterruption(
        createAbortError(
          provider,
          'REQUEST_ABORTED',
          'Provider request was cancelled.'
        )
      );
    };

    externalSignal.addEventListener(
      'abort',
      abortHandler,
      { once: true }
    );

    // Handle cancellation occurring during listener registration.
    if (externalSignal.aborted) {
      abortHandler();
    }
  }

  try {
    const operationPromise = Promise.resolve().then(() => {
      if (controller.signal.aborted) {
        throw createAbortError(
          provider,
          'REQUEST_ABORTED',
          'Provider request was cancelled.'
        );
      }

      return operation(controller.signal);
    });

    return await Promise.race([
      operationPromise,
      interruptionPromise
    ]);
  } catch (error) {
    if (error instanceof ProviderError) {
      throw error;
    }

    if (controller.signal.aborted) {
      throw createAbortError(
        provider,
        'REQUEST_ABORTED',
        'Provider request was cancelled.'
      );
    }

    throw new ProviderError(
      'Provider operation failed.',
      {
        provider,
        code: 'PROVIDER_OPERATION_FAILED',
        cause: error
      }
    );
  } finally {
    clearTimeout(timer);

    if (externalSignal && abortHandler) {
      externalSignal.removeEventListener(
        'abort',
        abortHandler
      );
    }
  }
}

class ProviderInterface {
  constructor(options = {}) {
    if (new.target === ProviderInterface) {
      throw new TypeError(
        'ProviderInterface is abstract and cannot be instantiated directly.'
      );
    }

    if (
      !options ||
      typeof options !== 'object' ||
      Array.isArray(options)
    ) {
      throw new TypeError(
        'Provider options must be an object.'
      );
    }

    this.name = validateNonEmptyString(
      options.name ||
        this.constructor.providerName ||
        this.constructor.name,
      'provider name',
      100
    );

    this.defaultModel = options.model
      ? validateModel(options.model)
      : null;

    this.timeoutMs = validateTimeout(
      options.timeoutMs,
      DEFAULT_TIMEOUT_MS
    );

    this.closed = false;
  }

  ensureOpen() {
    if (this.closed) {
      throw new ProviderError(
        'Provider is closed.',
        {
          provider: this.name,
          code: 'PROVIDER_CLOSED'
        }
      );
    }
  }

  async generate(_input) {
    throw new ProviderError(
      'Provider must implement generate().',
      {
        provider: this.name,
        code: 'NOT_IMPLEMENTED'
      }
    );
  }

  async chat(_input) {
    throw new ProviderError(
      'Provider must implement chat().',
      {
        provider: this.name,
        code: 'NOT_IMPLEMENTED'
      }
    );
  }

  async health() {
    this.ensureOpen();

    return {
      ok: true,
      provider: this.name,
      model: this.defaultModel
    };
  }

  async listModels() {
    this.ensureOpen();

    return this.defaultModel
      ? [this.defaultModel]
      : [];
  }

  async runGenerate(input = {}) {
    this.ensureOpen();

    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input)
    ) {
      throw new TypeError(
        'Generate input must be an object.'
      );
    }

    const prompt = validateNonEmptyString(
      input.prompt,
      'prompt',
      MAX_PROMPT_LENGTH
    );

    const model = validateModel(
      input.model || this.defaultModel || ''
    );

    const timeoutMs = validateTimeout(
      input.timeoutMs,
      this.timeoutMs
    );

    const result = await executeWithTimeout(
      (signal) =>
        this.generate({
          model,
          prompt,
          system: input.system,
          options: input.options,
          signal
        }),
      {
        provider: this.name,
        timeoutMs,
        signal: input.signal
      }
    );

    return normalizeResult(this.name, result);
  }

  async runChat(input = {}) {
    this.ensureOpen();

    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input)
    ) {
      throw new TypeError(
        'Chat input must be an object.'
      );
    }

    const model = validateModel(
      input.model || this.defaultModel || ''
    );

    const messages = validateMessages(input.messages);

    const timeoutMs = validateTimeout(
      input.timeoutMs,
      this.timeoutMs
    );

    const result = await executeWithTimeout(
      (signal) =>
        this.chat({
          model,
          messages,
          options: input.options,
          signal
        }),
      {
        provider: this.name,
        timeoutMs,
        signal: input.signal
      }
    );

    return normalizeResult(this.name, result);
  }

  async close() {
    this.closed = true;
  }
}

class ProviderRegistry {
  constructor() {
    this.providers = new Map();
  }

  register(name, provider, options = {}) {
    const key = validateNonEmptyString(
      name,
      'provider name',
      100
    ).toLowerCase();

    if (
      !provider ||
      typeof provider.generate !== 'function' ||
      typeof provider.chat !== 'function'
    ) {
      throw new TypeError(
        'Provider must implement generate() and chat().'
      );
    }

    if (
      this.providers.has(key) &&
      options.replace !== true
    ) {
      throw new ProviderError(
        `Provider "${key}" is already registered.`,
        {
          provider: key,
          code: 'PROVIDER_ALREADY_REGISTERED'
        }
      );
    }

    this.providers.set(key, provider);

    return provider;
  }

  get(name) {
    const key = validateNonEmptyString(
      name,
      'provider name',
      100
    ).toLowerCase();

    const provider = this.providers.get(key);

    if (!provider) {
      throw new ProviderError(
        `Provider "${key}" is not registered.`,
        {
          provider: key,
          code: 'PROVIDER_NOT_FOUND'
        }
      );
    }

    return provider;
  }

  has(name) {
    return (
      typeof name === 'string' &&
      name.trim().length > 0 &&
      this.providers.has(name.trim().toLowerCase())
    );
  }

  list() {
    return [...this.providers.entries()].map(
      ([name, provider]) => ({
        name,
        model: provider.defaultModel || null,
        closed: provider.closed === true
      })
    );
  }

  async healthAll() {
    return Promise.all(
      [...this.providers.entries()].map(
        async ([name, provider]) => {
          try {
            return {
              name,
              ...(await provider.health())
            };
          } catch (error) {
            return {
              name,
              ok: false,
              error: {
                code: error.code || 'PROVIDER_ERROR',
                message: error.message
              }
            };
          }
        }
      )
    );
  }

  async closeAll() {
    const entries = [...this.providers.entries()];

    return Promise.all(
      entries.map(async ([name, provider]) => {
        try {
          if (typeof provider.close === 'function') {
            await provider.close();
          }

          return {
            name,
            status: 'fulfilled'
          };
        } catch (error) {
          return {
            name,
            status: 'rejected',
            error: error.message
          };
        }
      })
    );
  }

  async unregister(name, options = {}) {
    const key = validateNonEmptyString(
      name,
      'provider name',
      100
    ).toLowerCase();

    const provider = this.providers.get(key);

    if (!provider) {
      return false;
    }

    if (options.close === true &&
        typeof provider.close === 'function') {
      await provider.close();
    }

    this.providers.delete(key);
    return true;
  }
}

function createProviderRegistry() {
  return new ProviderRegistry();
}

/*
 * Backward-compatible aliases for the old "Providor" spelling.
 */
const PROVIDOR_INTERFACE_VERSION = PROVIDER_INTERFACE_VERSION;
const ProvidorError = ProviderError;
const ProvidorInterface = ProviderInterface;
const ProvidorRegistry = ProviderRegistry;
const createProvidorRegistry = createProviderRegistry;

module.exports = {
  PROVIDER_INTERFACE_VERSION,
  PROVIDOR_INTERFACE_VERSION,

  ProviderError,
  ProviderInterface,
  ProviderRegistry,
  createProviderRegistry,

  // Legacy exports:
  ProvidorError,
  ProvidorInterface,
  ProvidorRegistry,
  createProvidorRegistry,

  executeWithTimeout,
  normalizeResult,
  sanitizeMetadata,
  validateModel,
  validateMessages,
  validateTimeout
};
