
'use strict';

/**
 * MedOrbits Local Agent -- Ollama Service
 * --------------------------------------
 * Node.js 20+
 *
 * Features:
 * - Ollama health and model discovery
 * - Chat and text generation
 * - Streaming chat responses
 * - Request timeouts and cancellation through body consumption
 * - Response-size and stream-line limits
 * - Structured errors
 * - Local-first HTTP security
 *
 * No external npm dependencies.
 */

const OLLAMA_SERVICE_VERSION = '1.1.0';

const DEFAULT_HOST = 'http://127.0.0.1:11434';
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_CONNECT_TIMEOUT_MS = 5_000;
const DEFAULT_KEEP_ALIVE = '5m';

const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
const MAX_PROMPT_LENGTH = 1_000_000;
const MAX_MODEL_NAME_LENGTH = 200;
const MAX_STREAM_LINE_BYTES = 1024 * 1024;

const RESPONSE_LIFECYCLE = Symbol('ollamaResponseLifecycle');

class OllamaServiceError extends Error {
  constructor(message, options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'OllamaServiceError';
    this.code = options.code || 'OLLAMA_ERROR';
    this.status = options.status ?? null;
    this.retryable = Boolean(options.retryable);
  }
}

function positiveInteger(value, fallback, name) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const number = Number(value);

  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new TypeError(`${name} must be a positive integer.`);
  }

  return number;
}

function normalizeHost(value = DEFAULT_HOST) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError('Ollama host must be a non-empty string.');
  }

  let parsed;

  try {
    parsed = new URL(value.trim());
  } catch {
    throw new TypeError('Ollama host must be a valid URL.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new TypeError('Ollama host must use HTTP or HTTPS.');
  }

  if (parsed.username || parsed.password) {
    throw new TypeError('Credentials must not be embedded in the Ollama URL.');
  }

  if (parsed.search || parsed.hash) {
    throw new TypeError('Ollama host must not contain a query or fragment.');
  }

  if (parsed.pathname !== '/' && parsed.pathname !== '') {
    throw new TypeError('Ollama host must contain only the origin.');
  }

  const hostname = parsed.hostname.toLowerCase();

  const isLocalHost = [
    'localhost',
    '127.0.0.1',
    '::1',
    '[::1]'
  ].includes(hostname);

  if (parsed.protocol === 'http:' && !isLocalHost) {
    throw new TypeError(
      'Plain HTTP is permitted only for loopback hosts. Use HTTPS for remote hosts.'
    );
  }

  return parsed.origin;
}

function validateModelName(model) {
  if (typeof model !== 'string') {
    throw new TypeError('Model name must be a string.');
  }

  const value = model.trim();

  if (
    !value ||
    value.length > MAX_MODEL_NAME_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    throw new TypeError(
      'Model name is empty, too long, or contains control characters.'
    );
  }

  return value;
}

function validatePrompt(prompt, name = 'prompt') {
  if (typeof prompt !== 'string') {
    throw new TypeError(`${name} must be a string.`);
  }

  if (!prompt.trim()) {
    throw new TypeError(`${name} must not be empty.`);
  }

  if (prompt.length > MAX_PROMPT_LENGTH) {
    throw new TypeError(`${name} exceeds the maximum allowed length.`);
  }

  return prompt;
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new TypeError('messages must be a non-empty array.');
  }

  const allowedRoles = new Set([
    'system',
    'user',
    'assistant'
  ]);

  return messages.map((message, index) => {
    if (
      !message ||
      typeof message !== 'object' ||
      Array.isArray(message)
    ) {
      throw new TypeError(`messages[${index}] must be an object.`);
    }

    if (!allowedRoles.has(message.role)) {
      throw new TypeError(`messages[${index}].role is invalid.`);
    }

    return {
      role: message.role,
      content: validatePrompt(
        message.content,
        `messages[${index}].content`
      )
    };
  });
}

function validateOptionsObject(value, name) {
  if (
    value === undefined ||
    value === null
  ) {
    return undefined;
  }

  if (
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    throw new TypeError(`${name} must be an object.`);
  }

  const prototype = Object.getPrototypeOf(value);

  if (
    prototype !== Object.prototype &&
    prototype !== null
  ) {
    throw new TypeError(`${name} must be a plain object.`);
  }

  return value;
}

function validateKeepAlive(value, fallback = DEFAULT_KEEP_ALIVE) {
  const result = value === undefined || value === null
    ? fallback
    : value;

  if (
    typeof result !== 'string' ||
    !result.trim() ||
    result.length > 100 ||
    /[\u0000-\u001f\u007f]/.test(result)
  ) {
    throw new TypeError('keepAlive must be a valid non-empty string.');
  }

  return result.trim();
}

function sanitizeErrorMessage(message) {
  return String(message || 'Unknown Ollama error')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 1000);
}

function getErrorCode(error) {
  return error && typeof error.code === 'string'
    ? error.code
    : 'OLLAMA_ERROR';
}

function createLifecycle(timeoutMs, externalSignal) {
  const controller = new AbortController();

  let finished = false;
  let timedOut = false;

  const cleanup = () => {
    if (finished) return;

    finished = true;
    clearTimeout(timeout);

    if (externalSignal) {
      externalSignal.removeEventListener('abort', onAbort);
    }
  };

  const onAbort = () => {
    if (!controller.signal.aborted) {
      controller.abort(
        new OllamaServiceError('Ollama request was cancelled.', {
          code: 'REQUEST_ABORTED'
        })
      );
    }
  };

  const timeout = setTimeout(() => {
    timedOut = true;

    if (!controller.signal.aborted) {
      controller.abort(
        new OllamaServiceError('Ollama request timed out.', {
          code: 'REQUEST_TIMEOUT',
          retryable: true
        })
      );
    }
  }, timeoutMs);

  timeout.unref?.();

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeout);

      throw new OllamaServiceError(
        'Ollama request was cancelled.',
        { code: 'REQUEST_ABORTED' }
      );
    }

    externalSignal.addEventListener('abort', onAbort, {
      once: true
    });
  }

  return {
    signal: controller.signal,
    controller,
    cleanup,

    get timedOut() {
      return timedOut;
    },

    get finished() {
      return finished;
    }
  };
}

function lifecycleError(lifecycle) {
  if (lifecycle.timedOut) {
    return new OllamaServiceError(
      'Ollama request timed out.',
      {
        code: 'REQUEST_TIMEOUT',
        retryable: true
      }
    );
  }

  return new OllamaServiceError(
    'Ollama request was cancelled.',
    { code: 'REQUEST_ABORTED' }
  );
}

class OllamaService {
  constructor(options = {}) {
    validateOptionsObject(options, 'options');

    this.host = normalizeHost(
      options.host ||
      process.env.OLLAMA_HOST ||
      DEFAULT_HOST
    );

    this.timeoutMs = positiveInteger(
      options.timeoutMs,
      DEFAULT_TIMEOUT_MS,
      'timeoutMs'
    );

    this.connectTimeoutMs = positiveInteger(
      options.connectTimeoutMs,
      DEFAULT_CONNECT_TIMEOUT_MS,
      'connectTimeoutMs'
    );

    this.keepAlive = validateKeepAlive(
      options.keepAlive,
      DEFAULT_KEEP_ALIVE
    );

    this.fetch = options.fetch || globalThis.fetch;

    if (typeof this.fetch !== 'function') {
      throw new Error(
        'A Fetch API implementation is required. Use Node.js 20 or newer.'
      );
    }

    this.defaultModel = options.model
      ? validateModelName(options.model)
      : process.env.OLLAMA_MODEL
        ? validateModelName(process.env.OLLAMA_MODEL)
        : null;

    this.closed = false;
  }

  ensureOpen() {
    if (this.closed) {
      throw new OllamaServiceError(
        'Ollama service is closed.',
        { code: 'SERVICE_CLOSED' }
      );
    }
  }

  buildUrl(endpoint) {
    if (
      typeof endpoint !== 'string' ||
      !endpoint.trim() ||
      endpoint.includes('..') ||
      endpoint.includes('\\') ||
      endpoint.includes('?') ||
      endpoint.includes('#')
    ) {
      throw new TypeError('Invalid Ollama endpoint.');
    }

    const normalized = endpoint.replace(/^\/+/, '');

    if (!/^[A-Za-z0-9/_-]+$/.test(normalized)) {
      throw new TypeError('Invalid Ollama endpoint.');
    }

    return new URL(
      normalized,
      `${this.host}/`
    ).toString();
  }

  async request(endpoint, options = {}) {
    this.ensureOpen();
    validateOptionsObject(options, 'request options');

    const timeoutMs = positiveInteger(
      options.timeoutMs,
      this.timeoutMs,
      'timeoutMs'
    );

    const lifecycle = createLifecycle(
      timeoutMs,
      options.signal
    );

    const method = options.method || 'GET';

    if (!['GET', 'POST'].includes(method)) {
      lifecycle.cleanup();
      throw new TypeError('Unsupported HTTP method.');
    }

    const headers = {
      Accept: options.stream
        ? 'application/x-ndjson'
        : 'application/json'
    };

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (options.headers !== undefined) {
      const suppliedHeaders = options.headers;

      if (
        !suppliedHeaders ||
        typeof suppliedHeaders !== 'object' ||
        Array.isArray(suppliedHeaders)
      ) {
        lifecycle.cleanup();
        throw new TypeError('headers must be an object.');
      }

      for (const [key, value] of Object.entries(suppliedHeaders)) {
        if (
          typeof value !== 'string' ||
          /[\r\n]/.test(value)
        ) {
          lifecycle.cleanup();
          throw new TypeError(`Invalid header value: ${key}`);
        }

        headers[key] = value;
      }
    }

    let body;

    try {
      body = options.body === undefined
        ? undefined
        : JSON.stringify(options.body);
    } catch (error) {
      lifecycle.cleanup();

      throw new OllamaServiceError(
        'Unable to serialize Ollama request.',
        {
          code: 'INVALID_REQUEST',
          cause: error
        }
      );
    }

    try {
      const response = await this.fetch(
        this.buildUrl(endpoint),
        {
          method,
          headers,
          body,
          signal: lifecycle.signal,
          redirect: 'error'
        }
      );

      if (!response || typeof response.ok !== 'boolean') {
        throw new OllamaServiceError(
          'Ollama returned an invalid HTTP response.',
          { code: 'INVALID_RESPONSE' }
        );
      }

      if (!response.ok) {
        let detail = `HTTP ${response.status}`;

        try {
          const errorText = await response.text();

          if (
            Buffer.byteLength(errorText, 'utf8') >
            MAX_RESPONSE_BYTES
          ) {
            detail = `HTTP ${response.status}`;
          } else {
            detail = sanitizeErrorMessage(errorText || detail);
          }
        } catch {
          if (lifecycle.signal.aborted) {
            throw lifecycleError(lifecycle);
          }
        }

        throw new OllamaServiceError(
          `Ollama request failed: ${detail}`,
          {
            code: 'HTTP_ERROR',
            status: response.status,
            retryable:
              response.status === 429 ||
              response.status >= 500
          }
        );
      }

      Object.defineProperty(response, RESPONSE_LIFECYCLE, {
        value: lifecycle,
        enumerable: false,
        configurable: false
      });

      return response;
    } catch (error) {
      lifecycle.cleanup();

      if (error instanceof OllamaServiceError) {
        throw error;
      }

      if (lifecycle.signal.aborted) {
        throw lifecycleError(lifecycle);
      }

      throw new OllamaServiceError(
        'Unable to reach the Ollama service.',
        {
          code: 'CONNECTION_ERROR',
          retryable: true,
          cause: error
        }
      );
    }
  }

  async readJson(response) {
    const lifecycle = response[RESPONSE_LIFECYCLE];

    try {
      const contentLength = Number(
        response.headers.get('content-length') || 0
      );

      if (
        Number.isFinite(contentLength) &&
        contentLength > MAX_RESPONSE_BYTES
      ) {
        throw new OllamaServiceError(
          'Ollama response exceeds the size limit.',
          { code: 'RESPONSE_TOO_LARGE' }
        );
      }

      const text = await response.text();

      if (
        Buffer.byteLength(text, 'utf8') >
        MAX_RESPONSE_BYTES
      ) {
        throw new OllamaServiceError(
          'Ollama response exceeds the size limit.',
          { code: 'RESPONSE_TOO_LARGE' }
        );
      }

      try {
        return JSON.parse(text);
      } catch (error) {
        throw new OllamaServiceError(
          'Ollama returned invalid JSON.',
          {
            code: 'INVALID_RESPONSE',
            cause: error
          }
        );
      }
    } catch (error) {
      if (lifecycle && lifecycle.signal.aborted) {
        throw lifecycleError(lifecycle);
      }

      if (error instanceof OllamaServiceError) {
        throw error;
      }

      throw new OllamaServiceError(
        'Unable to read Ollama response.',
        {
          code: 'RESPONSE_READ_ERROR',
          retryable: true,
          cause: error
        }
      );
    } finally {
      lifecycle?.cleanup();
    }
  }

  resolveModel(model) {
    return validateModelName(
      model || this.defaultModel || ''
    );
  }

  async health(options = {}) {
    try {
      const response = await this.request('api/version', {
        timeoutMs: options.timeoutMs || this.connectTimeoutMs,
        signal: options.signal
      });

      const data = await this.readJson(response);

      return {
        ok: true,
        service: 'ollama',
        host: this.host,
        version:
          typeof data.version === 'string'
            ? data.version
            : null
      };
    } catch (error) {
      return {
        ok: false,
        service: 'ollama',
        host: this.host,
        error: {
          code: getErrorCode(error),
          message: sanitizeErrorMessage(error.message)
        }
      };
    }
  }

  async listModels(options = {}) {
    const response = await this.request('api/tags', {
      signal: options.signal,
      timeoutMs: options.timeoutMs
    });

    const data = await this.readJson(response);

    if (
      !data ||
      typeof data !== 'object' ||
      !Array.isArray(data.models)
    ) {
      throw new OllamaServiceError(
        'Ollama returned an invalid model list.',
        { code: 'INVALID_RESPONSE' }
      );
    }

    return data.models.map((model, index) => {
      if (
        !model ||
        typeof model !== 'object' ||
        Array.isArray(model)
      ) {
        throw new OllamaServiceError(
          `Ollama returned an invalid model entry at index ${index}.`,
          { code: 'INVALID_RESPONSE' }
        );
      }

      const name = typeof model.name === 'string'
        ? model.name
        : '';

      const modelName = typeof model.model === 'string'
        ? model.model
        : name;

      return {
        name,
        model: modelName,
        size: Number.isFinite(model.size)
          ? model.size
          : null,
        digest: typeof model.digest === 'string'
          ? model.digest
          : null,
        modifiedAt: typeof model.modified_at === 'string'
          ? model.modified_at
          : null
      };
    });
  }

  async hasModel(model, options = {}) {
    const expected = validateModelName(model);
    const models = await this.listModels(options);

    return models.some(
      (item) =>
        item.name === expected ||
        item.model === expected
    );
  }

  async ensureModel(model, options = {}) {
    const expected = validateModelName(model);
    const available = await this.hasModel(expected, options);

    if (!available) {
      throw new OllamaServiceError(
        `Required Ollama model is not installed: ${expected}`,
        { code: 'MODEL_NOT_FOUND' }
      );
    }

    return expected;
  }

  async chat(options = {}) {
    validateOptionsObject(options, 'chat options');

    const model = this.resolveModel(options.model);
    const messages = validateMessages(options.messages);

    const requestOptions = validateOptionsObject(
      options.options,
      'options'
    );

    const response = await this.request('api/chat', {
      method: 'POST',
      signal: options.signal,
      timeoutMs: options.timeoutMs,
      body: {
        model,
        messages,
        stream: false,
        keep_alive: validateKeepAlive(
          options.keepAlive,
          this.keepAlive
        ),
        ...(options.format !== undefined
          ? { format: options.format }
          : {}),
        ...(requestOptions
          ? { options: requestOptions }
          : {})
      }
    });

    const data = await this.readJson(response);

    if (
      !data ||
      !data.message ||
      typeof data.message.content !== 'string'
    ) {
      throw new OllamaServiceError(
        'Ollama returned an invalid chat response.',
        { code: 'INVALID_RESPONSE' }
      );
    }

    return {
      model: typeof data.model === 'string'
        ? data.model
        : model,
      message: {
        role: typeof data.message.role === 'string'
          ? data.message.role
          : 'assistant',
        content: data.message.content
      },
      done: data.done === true,
      totalDuration: data.total_duration ?? null,
      promptEvalCount: data.prompt_eval_count ?? null,
      evalCount: data.eval_count ?? null
    };
  }

  async generate(options = {}) {
    validateOptionsObject(options, 'generate options');

    const model = this.resolveModel(options.model);
    const prompt = validatePrompt(options.prompt);

    const requestOptions = validateOptionsObject(
      options.options,
      'options'
    );

    const body = {
      model,
      prompt,
      stream: false,
      keep_alive: validateKeepAlive(
        options.keepAlive,
        this.keepAlive
      )
    };

    if (options.system !== undefined) {
      body.system = validatePrompt(options.system, 'system');
    }

    if (options.format !== undefined) {
      body.format = options.format;
    }

    if (requestOptions) {
      body.options = requestOptions;
    }

    const response = await this.request('api/generate', {
      method: 'POST',
      signal: options.signal,
      timeoutMs: options.timeoutMs,
      body
    });

    const data = await this.readJson(response);

    if (
      !data ||
      typeof data.response !== 'string'
    ) {
      throw new OllamaServiceError(
        'Ollama returned an invalid generation response.',
        { code: 'INVALID_RESPONSE' }
      );
    }

    return {
      model: typeof data.model === 'string'
        ? data.model
        : model,
      response: data.response,
      done: data.done === true,
      totalDuration: data.total_duration ?? null,
      promptEvalCount: data.prompt_eval_count ?? null,
      evalCount: data.eval_count ?? null
    };
  }

  async *streamChat(options = {}) {
    validateOptionsObject(options, 'stream options');

    const model = this.resolveModel(options.model);
    const messages = validateMessages(options.messages);

    const requestOptions = validateOptionsObject(
      options.options,
      'options'
    );

    const response = await this.request('api/chat', {
      method: 'POST',
      signal: options.signal,
      timeoutMs: options.timeoutMs,
      stream: true,
      body: {
        model,
        messages,
        stream: true,
        keep_alive: validateKeepAlive(
          options.keepAlive,
          this.keepAlive
        ),
        ...(requestOptions
          ? { options: requestOptions }
          : {})
      }
    });

    const lifecycle = response[RESPONSE_LIFECYCLE];

    if (!response.body) {
      lifecycle?.cleanup();

      throw new OllamaServiceError(
        'Ollama response has no readable body.',
        { code: 'INVALID_RESPONSE' }
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = '';
    let totalBytes = 0;
    let completed = false;

    const parseLine = (line) => {
      if (!line.trim()) return null;

      let item;

      try {
        item = JSON.parse(line);
      } catch (error) {
        throw new OllamaServiceError(
          'Ollama stream returned invalid JSON.',
          {
            code: 'INVALID_RESPONSE',
            cause: error
          }
        );
      }

      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item)
      ) {
        throw new OllamaServiceError(
          'Ollama stream returned an invalid event.',
          { code: 'INVALID_RESPONSE' }
        );
      }

      if (item.error) {
        throw new OllamaServiceError(
          sanitizeErrorMessage(item.error),
          { code: 'OLLAMA_STREAM_ERROR' }
        );
      }

      return item;
    };

    try {
      while (true) {
        const result = await reader.read();

        if (result.done) {
          completed = true;
          break;
        }

        totalBytes += result.value.byteLength;

        if (totalBytes > MAX_RESPONSE_BYTES) {
          throw new OllamaServiceError(
            'Ollama stream exceeds the size limit.',
            { code: 'RESPONSE_TOO_LARGE' }
          );
        }

        buffer += decoder.decode(result.value, {
          stream: true
        });

        let newlineIndex;

        while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, newlineIndex);

          buffer = buffer.slice(newlineIndex + 1);

          if (
            Buffer.byteLength(line, 'utf8') >
            MAX_STREAM_LINE_BYTES
          ) {
            throw new OllamaServiceError(
              'Ollama stream line exceeds the size limit.',
              { code: 'RESPONSE_TOO_LARGE' }
            );
          }

          const item = parseLine(line);

          if (!item) continue;

          yield item;

          if (item.done === true) {
            return;
          }
        }

        if (
          Buffer.byteLength(buffer, 'utf8') >
          MAX_STREAM_LINE_BYTES
        ) {
          throw new OllamaServiceError(
            'Ollama stream line exceeds the size limit.',
            { code: 'RESPONSE_TOO_LARGE' }
          );
        }
      }

      buffer += decoder.decode();

      if (buffer.trim()) {
        if (
          Buffer.byteLength(buffer, 'utf8') >
          MAX_STREAM_LINE_BYTES
        ) {
          throw new OllamaServiceError(
            'Ollama stream line exceeds the size limit.',
            { code: 'RESPONSE_TOO_LARGE' }
          );
        }

        const item = parseLine(buffer);

        if (item) {
          yield item;
        }
      }
    } catch (error) {
      if (lifecycle && lifecycle.signal.aborted) {
        throw lifecycleError(lifecycle);
      }

      if (error instanceof OllamaServiceError) {
        throw error;
      }

      throw new OllamaServiceError(
        'Unable to read Ollama stream.',
        {
          code: 'STREAM_READ_ERROR',
          retryable: true,
          cause: error
        }
      );
    } finally {
      if (!completed) {
        try {
          await reader.cancel();
        } catch {
          // The stream may already be cancelled or closed.
        }
      }

      try {
        reader.releaseLock();
      } catch {
        // Ignore release errors during shutdown.
      }

      lifecycle?.cleanup();
    }
  }

  close() {
    this.closed = true;
  }
}

function createOllamaService(options = {}) {
  return new OllamaService(options);
}

module.exports = {
  OLLAMA_SERVICE_VERSION,
  OllamaService,
  OllamaServiceError,
  createOllamaService,
  normalizeHost,
  validateModelName,
  validatePrompt,
  validateMessages
};
