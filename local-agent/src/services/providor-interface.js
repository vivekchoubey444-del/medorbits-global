
'use strict';

/**
 * MedOrbits Local Agent -- Provider Interface
 * ------------------------------------------
 * Node.js 20+
 *
 * Common contract for AI providers:
 * - Ollama
 * - Remote API providers
 * - Custom local AI providers
 *
 * Features:
 * - Input validation
 * - Timeouts and cancellation
 * - Normalized responses
 * - Provider registry
 * - Safe cleanup
 *
 * Dependencies: Node.js built-ins only.
 */

const PROVIDER_INTERFACE_VERSION = '1.1.0';

const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_PROMPT_LENGTH = 1_000_000;
const MAX_MESSAGES = 500;
const MAX_MODEL_LENGTH = 200;
const MAX_PROVIDER_NAME_LENGTH = 100;

class ProviderError extends Error {
  constructor(message, options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'ProviderError';
    this.code = options.code || 'PROVIDER_ERROR';
    this.provider = options.provider || 'unknown';
    this.retryable = Boolean(options.retryable);
    this.status = options.status ?? null;
  }
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                 */
/* -------------------------------------------------------------------------- */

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

function validateOptionsObject(value, name = 'options') {
  if (value === undefined || value === null) {
    return {};
  }

  if (!isPlainObject(value)) {
    throw new TypeError(`${name} must be a plain object.`);
  }

  return value;
}

function validateString(
  value,
  name,
  maxLength = MAX_PROMPT_LENGTH
) {
  if (typeof value !== 'string') {
    throw new TypeError(`${name} must be a string.`);
  }

  if (!value.trim()) {
    throw new TypeError(`${name} must not be empty.`);
  }

  if (value.length > maxLength) {
    throw new TypeError(`${name} exceeds the maximum length.`);
  }

  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
    throw new TypeError(`${name} contains invalid control characters.`);
  }

  return value;
}

function validateModel(model) {
  return validateString(
    model,
    'model',
    MAX_MODEL_LENGTH
  ).trim();
}

function validateProviderName(name) {
  return validateString(
    name,
    'provider name',
    MAX_PROVIDER_NAME_LENGTH
  ).trim();
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new TypeError('messages must be a non-empty array.');
  }

  if (messages.length > MAX_MESSAGES) {
    throw new TypeError(
      `messages cannot exceed ${MAX_MESSAGES} items.`
    );
  }

  const allowedRoles = new Set([
    'system',
    'user',
    'assistant'
  ]);

  return messages.map((message, index) => {
    if (!isPlainObject(message)) {
      throw new TypeError(
        `messages[${index}] must be a plain object.`
      );
    }

    if (!allowedRoles.has(message.role)) {
      throw new TypeError(
        `messages[${index}].role is invalid.`
      );
    }

    return Object.freeze({
      role: message.role,
      content: validateString(
        message.content,
        `messages[${index}].content`
      )
    });
  });
}

function validateTimeout(timeoutMs) {
  const value = timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (
    !Number.isSafeInteger(value) ||
    value <= 0
  ) {
    throw new TypeError(
      'timeoutMs must be a positive safe integer.'
    );
  }

  return value;
}

function validateAbortSignal(signal) {
  if (signal === undefined || signal === null) {
    return null;
  }

  if (
    typeof signal !== 'object' ||
    typeof signal.aborted !== 'boolean' ||
    typeof signal.addEventListener !== 'function' ||
    typeof signal.removeEventListener !== 'function'
  ) {
    throw new TypeError('signal must be an AbortSignal.');
  }

  return signal;
}

/* -------------------------------------------------------------------------- */
/* Safe response snapshots                                                   */
/* -------------------------------------------------------------------------- */

function deepFreeze(value, seen = new WeakSet()) {
  if (
    value === null ||
    typeof value !== 'object' ||
    seen.has(value)
  ) {
    return value;
  }

  seen.add(value);

  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);

    if (descriptor && 'value' in descriptor) {
      deepFreeze(descriptor.value, seen);
    }
  }

  return Object.freeze(value);
}

function cloneResponseValue(value, name) {
  if (
    value === null ||
    typeof value !== 'object'
  ) {
    return null;
  }

  try {
    if (typeof structuredClone !== 'function') {
      throw new Error('structuredClone is unavailable.');
    }

    return deepFreeze(structuredClone(value));
  } catch (error) {
    throw new ProviderError(
      `Provider returned invalid ${name} data.`,
      {
        code: 'INVALID_PROVIDER_RESPONSE',
        cause: error
      }
    );
  }
}

function normalizeProviderResult(provider, result) {
  if (!isPlainObject(result)) {
    throw new ProviderError(
      'Provider returned an invalid response.',
      {
        provider,
        code: 'INVALID_PROVIDER_RESPONSE'
      }
    );
  }

  const content =
    typeof result.content === 'string'
      ? result.content
      : typeof result.response === 'string'
        ? result.response
        : typeof result.message?.content === 'string'
          ? result.message.content
          : null;

  if (content === null) {
    throw new ProviderError(
      'Provider response has no text content.',
      {
        provider,
        code: 'INVALID_PROVIDER_RESPONSE'
      }
    );
  }

  const usage = result.usage === undefined
    ? null
    : cloneResponseValue(result.usage, 'usage');

  const metadata = result.metadata === undefined
    ? null
    : cloneResponseValue(result.metadata, 'metadata');

  return Object.freeze({
    provider,
    model: typeof result.model === 'string'
      ? result.model
      : null,
    content,
    done: result.done !== false,
    usage,
    metadata
  });
}

/* -------------------------------------------------------------------------- */
/* Provider base class                                                        */
/* -------------------------------------------------------------------------- */

class ProviderInterface {
  constructor(options = {}) {
    if (new.target === ProviderInterface) {
      throw new TypeError(
        'ProviderInterface is abstract and cannot be instantiated directly.'
      );
    }

    validateOptionsObject(options);

    this.name = validateProviderName(
      options.name ||
      this.constructor.providerName ||
      this.constructor.name
    );

    this.defaultModel = options.model
      ? validateModel(options.model)
      : null;

    this.timeoutMs = validateTimeout(options.timeoutMs);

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

  /**
   * Required implementation:
   * async generate({ model, prompt, system, options, signal })
   */
  async generate() {
    throw new ProviderError(
      'Provider must implement generate().',
      {
        provider: this.name,
        code: 'NOT_IMPLEMENTED'
      }
    );
  }

  /**
   * Required implementation:
   * async chat({ model, messages, options, signal })
   */
  async chat() {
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

  /**
   * Standardized generation wrapper.
   */
  async runGenerate(input = {}) {
    this.ensureOpen();
    validateOptionsObject(input, 'generate input');

    const prompt = validateString(
      input.prompt,
      'prompt'
    );

    const model = validateModel(
      input.model || this.defaultModel || ''
    );

    const timeoutMs = validateTimeout(
      input.timeoutMs ?? this.timeoutMs
    );

    const options = validateOptionsObject(
      input.options,
      'options'
    );

    const system = input.system === undefined
      ? undefined
      : validateString(input.system, 'system');

    const result = await executeWithTimeout(
      (signal) => this.generate({
        model,
        prompt,
        system,
        options,
        signal
      }),
      {
        timeoutMs,
        signal: input.signal,
        provider: this.name
      }
    );

    return normalizeProviderResult(
      this.name,
      result
    );
  }

  /**
   * Standardized chat wrapper.
   */
  async runChat(input = {}) {
    this.ensureOpen();
    validateOptionsObject(input, 'chat input');

    const model = validateModel(
      input.model || this.defaultModel || ''
    );

    const messages = validateMessages(input.messages);

    const timeoutMs = validateTimeout(
      input.timeoutMs ?? this.timeoutMs
    );

    const options = validateOptionsObject(
      input.options,
      'options'
    );

    const result = await executeWithTimeout(
      (signal) => this.chat({
        model,
        messages,
        options,
        signal
      }),
      {
        timeoutMs,
        signal: input.signal,
        provider: this.name
      }
    );

    return normalizeProviderResult(
      this.name,
      result
    );
  }

  async close() {
    this.closed = true;
  }
}

/* -------------------------------------------------------------------------- */
/* Timeout and cancellation                                                   */
/* -------------------------------------------------------------------------- */

async function executeWithTimeout(operation, options = {}) {
  if (typeof operation !== 'function') {
    throw new TypeError('operation must be a function.');
  }

  validateOptionsObject(options, 'execution options');

  const timeoutMs = validateTimeout(options.timeoutMs);
  const provider = options.provider || 'unknown';

  const externalSignal = validateAbortSignal(
    options.signal
  );

  if (externalSignal?.aborted) {
    throw new ProviderError(
      'Provider request was cancelled.',
      {
        provider,
        code: 'REQUEST_ABORTED'
      }
    );
  }

  const controller = new AbortController();

  let timer;
  let abortHandler;
  let settled = false;

  let rejectCancellation;

  const cancellationPromise = new Promise((_, reject) => {
    rejectCancellation = reject;
  });

  const cleanup = () => {
    clearTimeout(timer);

    if (externalSignal && abortHandler) {
      externalSignal.removeEventListener(
        'abort',
        abortHandler
      );
    }
  };

  const abort = (error) => {
    if (settled) return;

    settled = true;

    if (!controller.signal.aborted) {
      controller.abort(error);
    }

    rejectCancellation(error);
  };

  timer = setTimeout(() => {
    abort(
      new ProviderError(
        'Provider request timed out.',
        {
          provider,
          code: 'REQUEST_TIMEOUT',
          retryable: true
        }
      )
    );
  }, timeoutMs);

  timer.unref?.();

  if (externalSignal) {
    abortHandler = () => {
      abort(
        new ProviderError(
          'Provider request was cancelled.',
          {
            provider,
            code: 'REQUEST_ABORTED'
          }
        )
      );
    };

    externalSignal.addEventListener(
      'abort',
      abortHandler,
      { once: true }
    );

    // Protect against cancellation between the initial check
    // and listener registration.
    if (externalSignal.aborted) {
      abortHandler();
    }
  }

  try {
    if (settled) {
      throw new ProviderError(
        'Provider request was cancelled.',
        {
          provider,
          code: 'REQUEST_ABORTED'
        }
      );
    }

    const operationPromise = Promise.resolve().then(() => {
      if (controller.signal.aborted) {
        throw controller.signal.reason;
      }

      return operation(controller.signal);
    });

    // Promise.race attaches rejection handlers to every promise.
    // A provider that ignores cancellation may continue executing,
    // but its eventual rejection will not become unhandled here.
    return await Promise.race([
      operationPromise,
      cancellationPromise
    ]);
  } catch (error) {
    if (error instanceof ProviderError) {
      throw error;
    }

    if (controller.signal.aborted) {
      const reason = controller.signal.reason;

      if (reason instanceof ProviderError) {
        throw reason;
      }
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
    settled = true;
    cleanup();
  }
}

/* -------------------------------------------------------------------------- */
/* Provider registry                                                          */
/* -------------------------------------------------------------------------- */

class ProviderRegistry {
  constructor() {
    this.providers = new Map();
  }

  normalizeName(name) {
    return validateProviderName(name).toLowerCase();
  }

  register(name, provider, options = {}) {
    validateOptionsObject(options, 'registry options');

    const normalizedName = this.normalizeName(name);

    if (
      !provider ||
      typeof provider !== 'object' ||
      typeof provider.generate !== 'function' ||
      typeof provider.chat !== 'function'
    ) {
      throw new TypeError(
        'Provider must implement generate() and chat().'
      );
    }

    if (provider.closed === true) {
      throw new ProviderError(
        'A closed provider cannot be registered.',
        {
          provider: normalizedName,
          code: 'PROVIDER_CLOSED'
        }
      );
    }

    if (
      options.replace !== undefined &&
      typeof options.replace !== 'boolean'
    ) {
      throw new TypeError('replace must be a boolean.');
    }

    if (
      this.providers.has(normalizedName) &&
      options.replace !== true
    ) {
      throw new ProviderError(
        `Provider "${normalizedName}" is already registered.`,
        {
          provider: normalizedName,
          code: 'PROVIDER_ALREADY_REGISTERED'
        }
      );
    }

    this.providers.set(normalizedName, provider);

    return provider;
  }

  get(name) {
    const normalizedName = this.normalizeName(name);

    const provider = this.providers.get(normalizedName);

    if (!provider) {
      throw new ProviderError(
        `Provider "${normalizedName}" is not registered.`,
        {
          provider: normalizedName,
          code: 'PROVIDER_NOT_FOUND'
        }
      );
    }

    if (provider.closed === true) {
      throw new ProviderError(
        `Provider "${normalizedName}" is closed.`,
        {
          provider: normalizedName,
          code: 'PROVIDER_CLOSED'
        }
      );
    }

    return provider;
  }

  has(name) {
    if (
      typeof name !== 'string' ||
      !name.trim()
    ) {
      return false;
    }

    return this.providers.has(
      name.trim().toLowerCase()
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
    const entries = [...this.providers.entries()];

    return Promise.all(
      entries.map(async ([name, provider]) => {
        try {
          if (provider.closed === true) {
            return {
              name,
              ok: false,
              error: {
                code: 'PROVIDER_CLOSED',
                message: 'Provider is closed.'
              }
            };
          }

          if (typeof provider.health !== 'function') {
            return {
              name,
              ok: false,
              error: {
                code: 'HEALTH_NOT_SUPPORTED',
                message: 'Provider does not implement health().'
              }
            };
          }

          const result = await provider.health();

          if (!isPlainObject(result)) {
            throw new Error('Provider returned an invalid health result.');
          }

          return {
            name,
            ...result
          };
        } catch (error) {
          return {
            name,
            ok: false,
            error: {
              code: error.code || 'PROVIDER_ERROR',
              message: String(
                error.message || 'Health check failed.'
              ).slice(0, 1000)
            }
          };
        }
      })
    );
  }

  async closeAll() {
    const entries = [...this.providers.entries()];

    const results = await Promise.allSettled(
      entries.map(async ([, provider]) => {
        if (typeof provider.close === 'function') {
          await provider.close();
        }
      })
    );

    return results.map((result, index) => ({
      provider: entries[index][0],
      status: result.status,
      ...(result.status === 'rejected'
        ? {
            error: String(
              result.reason?.message || 'Cleanup failed.'
            ).slice(0, 1000)
          }
        : {})
    }));
  }

  unregister(name, options = {}) {
    validateOptionsObject(options, 'unregister options');

    const normalizedName = this.normalizeName(name);
    const provider = this.providers.get(normalizedName);

    if (!provider) {
      return false;
    }

    this.providers.delete(normalizedName);

    if (
      options.close === true &&
      typeof provider.close === 'function'
    ) {
      // Caller can await close directly through unregisterAsync().
      Promise.resolve(provider.close()).catch(() => {});
    }

    return true;
  }

  async unregisterAsync(name, options = {}) {
    validateOptionsObject(options, 'unregister options');

    const normalizedName = this.normalizeName(name);
    const provider = this.providers.get(normalizedName);

    if (!provider) {
      return false;
    }

    this.providers.delete(normalizedName);

    if (
      options.close === true &&
      typeof provider.close === 'function'
    ) {
      await provider.close();
    }

    return true;
  }
}

/* -------------------------------------------------------------------------- */
/* Factory                                                                    */
/* -------------------------------------------------------------------------- */

function createProviderRegistry() {
  return new ProviderRegistry();
}

/* -------------------------------------------------------------------------- */
/* Exports                                                                    */
/* -------------------------------------------------------------------------- */

module.exports = {
  PROVIDER_INTERFACE_VERSION,
  ProviderError,
  ProviderInterface,
  ProviderRegistry,
  createProviderRegistry,
  executeWithTimeout,
  normalizeProviderResult,
  validateModel,
  validateMessages,
  validateTimeout,
  validateProviderName,
  validateString,
  deepFreeze
};
