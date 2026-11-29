
'use strict';

/**
 * MedOrbits Local Agent -- Ollama Provider Adapter
 * ------------------------------------------------
 * Connects the provider interface to the local Ollama service.
 *
 * Runtime: Node.js 20+
 *
 * Dependencies:
 *   ../services/provider-interface.js
 *   ../services/ollama-services.js
 */

const {
  ProviderInterface,
  ProviderError
} = require('../services/provider-interface');

const {
  OLLAMA_SERVICE_VERSION,
  createOllamaService,
  OllamaServiceError
} = require('../services/ollama-services');

const OLLAMA_PROVIDER_VERSION = '1.1.0';

const REQUIRED_SERVICE_METHODS = [
  'generate',
  'chat',
  'health',
  'listModels',
  'hasModel',
  'ensureModel',
  'streamChat'
];

function validateOptions(options) {
  if (
    options === null ||
    typeof options !== 'object' ||
    Array.isArray(options)
  ) {
    throw new TypeError('Ollama provider options must be an object.');
  }
}

function validateService(service) {
  if (!service || typeof service !== 'object') {
    throw new TypeError('A valid Ollama service instance is required.');
  }

  for (const method of REQUIRED_SERVICE_METHODS) {
    if (typeof service[method] !== 'function') {
      throw new TypeError(
        `Invalid Ollama service: missing ${method}() method.`
      );
    }
  }
}

function normalizeMetadata(result = {}) {
  return {
    totalDuration:
      result.totalDuration ??
      result.total_duration ??
      null,

    promptEvalCount:
      result.promptEvalCount ??
      result.prompt_eval_count ??
      null,

    evalCount:
      result.evalCount ??
      result.eval_count ??
      null
  };
}

function normalizeModel(result, fallback) {
  return typeof result?.model === 'string' && result.model.trim()
    ? result.model
    : fallback;
}

class OllamaProvider extends ProviderInterface {
  constructor(options = {}) {
    validateOptions(options);

    const model =
      options.model ||
      process.env.OLLAMA_MODEL ||
      'llama3.2';

    super({
      ...options,
      name: options.name || 'ollama',
      model
    });

    this.ownsService = !options.service;

    this.service = options.service || createOllamaService({
      host:
        options.host ||
        process.env.OLLAMA_HOST ||
        'http://127.0.0.1:11434',

      model: this.defaultModel,
      timeoutMs: options.timeoutMs,
      connectTimeoutMs: options.connectTimeoutMs,
      keepAlive: options.keepAlive,
      fetch: options.fetch
    });

    validateService(this.service);
  }

  /**
   * Convert service errors into normalized provider errors.
   */
  translateError(error) {
    if (error instanceof ProviderError) {
      return error;
    }

    if (error instanceof OllamaServiceError) {
      return new ProviderError(error.message, {
        provider: this.name,
        code: error.code || 'OLLAMA_ERROR',
        retryable: error.retryable === true,
        status: error.status,
        cause: error
      });
    }

    return new ProviderError(
      'Ollama provider operation failed.',
      {
        provider: this.name,
        code: 'OLLAMA_OPERATION_FAILED',
        retryable: false,
        cause: error
      }
    );
  }

  /**
   * Generate a completion from a prompt.
   */
  async generate({
    model = this.defaultModel,
    prompt,
    system,
    options,
    signal
  } = {}) {
    this.ensureOpen();

    try {
      const result = await this.service.generate({
        model,
        prompt,
        system,
        options,
        signal
      });

      return {
        model: normalizeModel(result, model),
        content:
          typeof result?.response === 'string'
            ? result.response
            : '',
        done: result?.done === true,
        metadata: normalizeMetadata(result)
      };
    } catch (error) {
      throw this.translateError(error);
    }
  }

  /**
   * Generate a chat completion.
   */
  async chat({
    model = this.defaultModel,
    messages,
    options,
    signal
  } = {}) {
    this.ensureOpen();

    try {
      const result = await this.service.chat({
        model,
        messages,
        options,
        signal
      });

      return {
        model: normalizeModel(result, model),
        content:
          typeof result?.message?.content === 'string'
            ? result.message.content
            : '',
        done: result?.done === true,
        metadata: normalizeMetadata(result)
      };
    } catch (error) {
      throw this.translateError(error);
    }
  }

  /**
   * Check Ollama availability.
   */
  async health() {
    this.ensureOpen();

    try {
      const result = await this.service.health();

      return {
        ok: result?.ok === true,
        provider: this.name,
        model: this.defaultModel,
        host: result?.host || null,
        version: result?.version || null,
        ...(result?.error
          ? { error: result.error }
          : {})
      };
    } catch (error) {
      throw this.translateError(error);
    }
  }

  /**
   * Return installed model names.
   */
  async listModels() {
    this.ensureOpen();

    try {
      const models = await this.service.listModels();

      if (!Array.isArray(models)) {
        throw new ProviderError(
          'Ollama returned an invalid model list.',
          {
            provider: this.name,
            code: 'INVALID_MODEL_LIST'
          }
        );
      }

      return models
        .map((model) => {
          if (typeof model === 'string') {
            return model;
          }

          return model?.name;
        })
        .filter(
          (name) =>
            typeof name === 'string' &&
            name.trim().length > 0
        );
    } catch (error) {
      throw this.translateError(error);
    }
  }

  /**
   * Check whether a model is installed.
   */
  async hasModel(model) {
    this.ensureOpen();

    try {
      return await this.service.hasModel(model);
    } catch (error) {
      throw this.translateError(error);
    }
  }

  /**
   * Ensure a model is available.
   */
  async ensureModel(model) {
    this.ensureOpen();

    try {
      return await this.service.ensureModel(model);
    } catch (error) {
      throw this.translateError(error);
    }
  }

  /**
   * Stream chat responses.
   *
   * Each yielded object has a normalized provider response shape.
   */
  async *streamChat(input = {}) {
    this.ensureOpen();

    if (
      input === null ||
      typeof input !== 'object' ||
      Array.isArray(input)
    ) {
      throw new ProviderError(
        'Streaming input must be an object.',
        {
          provider: this.name,
          code: 'INVALID_STREAM_INPUT'
        }
      );
    }

    const model = input.model || this.defaultModel;

    if (!model) {
      throw new ProviderError(
        'An Ollama model must be specified before streaming.',
        {
          provider: this.name,
          code: 'MODEL_REQUIRED'
        }
      );
    }

    try {
      const stream = this.service.streamChat({
        model,
        messages: input.messages,
        options: input.options,
        keepAlive: input.keepAlive,
        timeoutMs: input.timeoutMs,
        signal: input.signal
      });

      for await (const chunk of stream) {
        const content =
          typeof chunk?.message?.content === 'string'
            ? chunk.message.content
            : '';

        yield {
          provider: this.name,
          model: normalizeModel(chunk, model),
          content,
          done: chunk?.done === true,
          metadata: normalizeMetadata(chunk)
        };
      }
    } catch (error) {
      throw this.translateError(error);
    }
  }

  /**
   * Close the provider and its owned service.
   *
   * Injected services are not closed by this adapter.
   */
  async close() {
    if (this.closed) {
      return;
    }

    await super.close();

    if (
      this.ownsService &&
      typeof this.service.close === 'function'
    ) {
      try {
        await this.service.close();
      } catch (error) {
        throw this.translateError(error);
      }
    }
  }

  /**
   * Return safe provider metadata.
   */
  getInfo() {
    return {
      name: this.name,
      version: OLLAMA_PROVIDER_VERSION,
      serviceVersion: OLLAMA_SERVICE_VERSION,
      model: this.defaultModel,
      host: this.service.host || null,
      closed: this.closed
    };
  }
}

/**
 * Factory.
 */
function createOllamaProvider(options = {}) {
  return new OllamaProvider(options);
}

module.exports = {
  OLLAMA_PROVIDER_VERSION,
  OllamaProvider,
  createOllamaProvider
};
