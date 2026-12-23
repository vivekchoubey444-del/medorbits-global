/**
 * MedOrbits Global
 * OpenAI Responses API Adapter
 *
 * File: /openai/clients/adapters/responses.adapter.js
 * Version: 10.0.0
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * Responsibilities:
 * - Create Responses API requests.
 * - Retrieve and delete responses.
 * - Support text, image and multimodal input.
 * - Support structured JSON outputs.
 * - Support function and built-in tools.
 * - Support conversation continuity.
 * - Support streaming responses.
 * - Normalize response output and usage.
 * - Validate request payloads and options.
 * - Enforce configurable request size and timeout limits.
 * - Support AbortSignal and lifecycle management.
 *
 * Security:
 * - Never accepts credentials through request options.
 * - Never logs prompts, images, files or tool arguments.
 * - Rejects dangerous object keys and circular structures.
 * - Does not execute model-generated function calls.
 * - Does not automatically approve tool execution.
 * - Does not expose raw provider errors.
 *
 * Important:
 * - Uses an existing OpenAI SDK client.
 * - Does not create or own an SDK client.
 * - Tool execution remains the application's responsibility.
 * - Streaming iterators must be consumed or explicitly closed.
 */

import {
  randomUUID,
} from 'node:crypto';

export const RESPONSES_ADAPTER_VERSION = '10.0.0';

export const RESPONSES_ADAPTER_ERRORS = Object.freeze({
  INVALID_CLIENT: 'RESPONSES_INVALID_CLIENT',
  INVALID_OPTIONS: 'RESPONSES_INVALID_OPTIONS',
  INVALID_INPUT: 'RESPONSES_INVALID_INPUT',
  INVALID_MODEL: 'RESPONSES_INVALID_MODEL',
  INVALID_INSTRUCTIONS: 'RESPONSES_INVALID_INSTRUCTIONS',
  INVALID_TOOLS: 'RESPONSES_INVALID_TOOLS',
  INVALID_SCHEMA: 'RESPONSES_INVALID_SCHEMA',
  INVALID_RESPONSE_ID: 'RESPONSES_INVALID_RESPONSE_ID',
  INVALID_RESPONSE: 'RESPONSES_INVALID_RESPONSE',
  REQUEST_TOO_LARGE: 'RESPONSES_REQUEST_TOO_LARGE',
  OUTPUT_TOO_LARGE: 'RESPONSES_OUTPUT_TOO_LARGE',
  INVALID_STREAM: 'RESPONSES_INVALID_STREAM',
  STREAM_ERROR: 'RESPONSES_STREAM_ERROR',
  ABORTED: 'RESPONSES_ABORTED',
  TIMEOUT: 'RESPONSES_TIMEOUT',
  PROVIDER_ERROR: 'RESPONSES_PROVIDER_ERROR',
  TOOL_EXECUTION_BLOCKED: 'RESPONSES_TOOL_EXECUTION_BLOCKED',
  CLOSED: 'RESPONSES_ADAPTER_CLOSED',
});

export const RESPONSES_ADAPTER_DEFAULTS = Object.freeze({
  model: 'gpt-4.1',

  timeoutMs: 120_000,

  maxInputCharacters: 500_000,
  maxRequestBytes: 10 * 1024 * 1024,
  maxOutputCharacters: 2_000_000,

  maxTools: 64,
  maxToolNameLength: 64,
  maxToolDescriptionLength: 8_000,

  maxConversationItems: 10_000,
  maxMetadataEntries: 16,

  maxOutputTokens: 32_768,

  store: true,
  stream: false,

  include: Object.freeze([]),

  parallelToolCalls: true,
  toolChoice: 'auto',

  truncation: 'disabled',

  defaultTemperature: undefined,
  defaultTopP: undefined,

  allowBuiltInTools: true,
  allowFunctionTools: true,
  allowRawProviderOptions: false,

  includeRawResponse: false,
});

export const SUPPORTED_RESPONSES_MODELS = Object.freeze([
  'gpt-4.1',
  'gpt-4.1-mini',
  'gpt-4.1-nano',
  'gpt-4o',
  'gpt-4o-mini',
  'gpt-5',
  'gpt-5-mini',
  'gpt-5-nano',
  'o3',
  'o3-mini',
  'o4-mini',
]);

export const SUPPORTED_TEXT_VERBOSITY = Object.freeze([
  'low',
  'medium',
  'high',
]);

export const SUPPORTED_REASONING_EFFORT = Object.freeze([
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
]);

const RESPONSE_ID_PATTERN = /^resp_[A-Za-z0-9_-]{1,200}$/;

const FORBIDDEN_KEYS = new Set([
  '__proto__',
  'prototype',
  'constructor',
]);

const FORBIDDEN_OPTION_KEYS = new Set([
  'apikey',
  'api_key',
  'authorization',
  'accesstoken',
  'access_token',
  'client',
  'clientsecret',
  'client_secret',
  'credentials',
  'headers',
  'organization',
  'organizationid',
  'organization_id',
  'project',
  'projectid',
  'project_id',
  'baseurl',
  'base_url',
  'httpagent',
  'httpsagent',
  'fetch',
  'dispatcher',
  'dangerouslyallowbrowser',
]);

const PROVIDER_ERROR_CODES = new Set([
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

const RESPONSE_OUTPUT_TYPES = new Set([
  'message',
  'function_call',
  'reasoning',
  'file_search_call',
  'web_search_call',
  'computer_call',
  'code_interpreter_call',
  'image_generation_call',
  'mcp_call',
  'mcp_list_tools',
]);

const STREAM_TERMINAL_EVENTS = new Set([
  'response.completed',
  'response.failed',
  'response.incomplete',
  'error',
]);

const STREAM_EVENT_TYPES = new Set([
  'response.created',
  'response.queued',
  'response.in_progress',
  'response.completed',
  'response.failed',
  'response.incomplete',
  'response.output_item.added',
  'response.output_item.done',
  'response.content_part.added',
  'response.content_part.done',
  'response.output_text.delta',
  'response.output_text.done',
  'response.refusal.delta',
  'response.refusal.done',
  'response.function_call_arguments.delta',
  'response.function_call_arguments.done',
  'response.reasoning_summary_text.delta',
  'response.reasoning_summary_text.done',
  'response.file_search_call.in_progress',
  'response.file_search_call.searching',
  'response.file_search_call.completed',
  'response.web_search_call.in_progress',
  'response.web_search_call.searching',
  'response.web_search_call.completed',
  'response.code_interpreter_call.in_progress',
  'response.code_interpreter_call.interpreting',
  'response.code_interpreter_call.completed',
  'response.image_generation_call.in_progress',
  'response.image_generation_call.generating',
  'response.image_generation_call.completed',
  'response.mcp_call.in_progress',
  'response.mcp_call.completed',
  'response.mcp_call.failed',
  'error',
]);

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function assertPlainObject(value, name) {
  if (!isPlainObject(value)) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be a plain object.`,
    );
  }
}

function normalizeKey(key) {
  return String(key).replace(/[-_\s]/g, '').toLowerCase();
}

function assertSafeObject(value, path = 'value', seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') {
    return;
  }

  if (seen.has(value)) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_INPUT,
      `Circular values are not allowed in ${path}.`,
    );
  }

  seen.add(value);

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      assertSafeObject(value[index], `${path}[${index}]`, seen);
    }

    seen.delete(value);
    return;
  }

  if (!isPlainObject(value)) {
    seen.delete(value);
    return;
  }

  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_INPUT,
        `Forbidden property "${key}" in ${path}.`,
      );
    }

    assertSafeObject(value[key], `${path}.${key}`, seen);
  }

  seen.delete(value);
}

function assertSafeOptions(options) {
  for (const key of Object.keys(options)) {
    if (FORBIDDEN_OPTION_KEYS.has(normalizeKey(key))) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
        `Sensitive or unsupported option "${key}" is not allowed.`,
      );
    }
  }
}

function validateNonEmptyString(value, name, maximum = 512) {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > maximum
  ) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be a non-empty string of at most ${maximum} characters.`,
    );
  }

  return value;
}

function validateInteger(value, name, minimum, maximum) {
  if (
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be an integer between ${minimum} and ${maximum}.`,
    );
  }

  return value;
}

function validateBoolean(value, name) {
  if (typeof value !== 'boolean') {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be a boolean.`,
    );
  }

  return value;
}

function validateModel(model) {
  validateNonEmptyString(model, 'model', 128);

  if (!SUPPORTED_RESPONSES_MODELS.includes(model)) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_MODEL,
      `Unsupported Responses API model "${model}".`,
      {
        supportedModels: SUPPORTED_RESPONSES_MODELS,
      },
    );
  }

  return model;
}

function validateResponseId(responseId) {
  if (
    typeof responseId !== 'string' ||
    !RESPONSE_ID_PATTERN.test(responseId)
  ) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_RESPONSE_ID,
      'A valid Responses API response ID is required.',
    );
  }

  return responseId;
}

function validateSignal(signal) {
  if (signal === undefined) {
    return;
  }

  if (
    !signal ||
    typeof signal.aborted !== 'boolean' ||
    typeof signal.addEventListener !== 'function'
  ) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
      'signal must be a valid AbortSignal.',
    );
  }
}

function throwIfAborted(signal) {
  if (!signal?.aborted) {
    return;
  }

  const reason = signal.reason;

  if (reason instanceof ResponsesAdapterError) {
    throw reason;
  }

  throw new ResponsesAdapterError(
    RESPONSES_ADAPTER_ERRORS.ABORTED,
    'The Responses API operation was aborted.',
  );
}

function createTimeoutSignal(timeoutMs, externalSignal) {
  validateInteger(timeoutMs, 'timeoutMs', 1, 600_000);
  validateSignal(externalSignal);

  const controller = new AbortController();

  const abortFromExternalSignal = () => {
    controller.abort(
      new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.ABORTED,
        'The Responses API operation was aborted.',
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
      new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.TIMEOUT,
        'The Responses API operation exceeded its timeout.',
        { timeoutMs },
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

function normalizeProviderError(error, signal) {
  if (signal?.aborted) {
    const reason = signal.reason;

    if (
      reason instanceof ResponsesAdapterError &&
      reason.code === RESPONSES_ADAPTER_ERRORS.TIMEOUT
    ) {
      return reason;
    }

    return new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.ABORTED,
      'The Responses API operation was aborted.',
    );
  }

  if (error instanceof ResponsesAdapterError) {
    return error;
  }

  const status = Number.isInteger(error?.status)
    ? error.status
    : undefined;

  const rawCode =
    typeof error?.code === 'string'
      ? error.code
      : typeof error?.error?.code === 'string'
        ? error.error.code
        : undefined;

  const providerCode =
    rawCode && PROVIDER_ERROR_CODES.has(rawCode)
      ? rawCode
      : 'api_error';

  const requestId =
    typeof error?.request_id === 'string'
      ? error.request_id
      : typeof error?.headers?.get === 'function'
        ? error.headers.get('x-request-id')
        : undefined;

  return new ResponsesAdapterError(
    RESPONSES_ADAPTER_ERRORS.PROVIDER_ERROR,
    'The Responses API request failed.',
    {
      status,
      providerCode,
      requestId,
      retryable: status === 429 || (status >= 500 && status <= 599),
    },
    { cause: error },
  );
}

function estimateJSONBytes(value) {
  let serialized;

  try {
    serialized = JSON.stringify(value);
  } catch {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_INPUT,
      'The request cannot be serialized as JSON.',
    );
  }

  if (typeof serialized !== 'string') {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_INPUT,
      'The request is not serializable.',
    );
  }

  return Buffer.byteLength(serialized, 'utf8');
}

function validateInput(input, config) {
  if (
    typeof input !== 'string' &&
    !Array.isArray(input)
  ) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_INPUT,
      'input must be a string or an array of Responses API input items.',
    );
  }

  if (typeof input === 'string') {
    if (input.length === 0) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_INPUT,
        'input cannot be empty.',
      );
    }

    if (input.length > config.maxInputCharacters) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.REQUEST_TOO_LARGE,
        'Input exceeds the configured character limit.',
      );
    }

    return input;
  }

  if (input.length === 0 || input.length > config.maxConversationItems) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_INPUT,
      'Input array is empty or exceeds the configured item limit.',
    );
  }

  assertSafeObject(input, 'input');

  const bytes = estimateJSONBytes(input);

  if (bytes > config.maxRequestBytes) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.REQUEST_TOO_LARGE,
      'Input array exceeds the configured request byte limit.',
      {
        actualBytes: bytes,
        maximumBytes: config.maxRequestBytes,
      },
    );
  }

  return input;
}

function validateInstructions(instructions, config) {
  if (instructions === undefined) {
    return;
  }

  if (
    typeof instructions !== 'string' ||
    instructions.length > config.maxInputCharacters
  ) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_INSTRUCTIONS,
      'instructions must be a string within the configured character limit.',
    );
  }
}

function validateMetadata(metadata, config) {
  if (metadata === undefined) {
    return;
  }

  assertPlainObject(metadata, 'metadata');

  const entries = Object.entries(metadata);

  if (entries.length > config.maxMetadataEntries) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
      'metadata contains too many entries.',
    );
  }

  for (const [key, value] of entries) {
    validateNonEmptyString(key, 'metadata key', 64);

    if (
      typeof value !== 'string' ||
      value.length > 512
    ) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
        `metadata.${key} must be a string of at most 512 characters.`,
      );
    }
  }
}

function validateToolName(name, config) {
  validateNonEmptyString(name, 'tool name', config.maxToolNameLength);

  if (!/^[A-Za-z0-9_-]+$/.test(name)) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
      'Tool names may contain only letters, numbers, underscores and hyphens.',
    );
  }
}

function validateFunctionTool(tool, config) {
  if (!isPlainObject(tool) || tool.type !== 'function') {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
      'Function tools must use the Responses API function tool format.',
    );
  }

  validateToolName(tool.name, config);

  if (tool.description !== undefined) {
    validateNonEmptyString(
      tool.description,
      'tool description',
      config.maxToolDescriptionLength,
    );
  }

  if (tool.parameters !== undefined) {
    assertPlainObject(tool.parameters, 'tool.parameters');

    if (tool.parameters.type !== 'object') {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
        'Function tool parameters must have type "object".',
      );
    }

    assertSafeObject(tool.parameters, 'tool.parameters');
  }

  if (
    tool.strict !== undefined &&
    typeof tool.strict !== 'boolean'
  ) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
      'tool.strict must be a boolean.',
    );
  }
}

function validateTools(tools, config) {
  if (tools === undefined) {
    return;
  }

  if (!Array.isArray(tools) || tools.length > config.maxTools) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
      `tools must be an array containing no more than ${config.maxTools} entries.`,
    );
  }

  const names = new Set();

  for (const tool of tools) {
    if (!isPlainObject(tool)) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
        'Each tool must be a plain object.',
      );
    }

    if (tool.type === 'function') {
      if (!config.allowFunctionTools) {
        throw new ResponsesAdapterError(
          RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
          'Function tools are disabled.',
        );
      }

      validateFunctionTool(tool, config);

      if (names.has(tool.name)) {
        throw new ResponsesAdapterError(
          RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
          `Duplicate tool name "${tool.name}".`,
        );
      }

      names.add(tool.name);
      continue;
    }

    if (!config.allowBuiltInTools) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
        'Built-in tools are disabled.',
      );
    }

    if (
      ![
        'web_search_preview',
        'web_search',
        'file_search',
        'computer',
        'code_interpreter',
        'image_generation',
        'mcp',
      ].includes(tool.type)
    ) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
        `Unsupported tool type "${tool.type}".`,
      );
    }

    assertSafeObject(tool, 'tool');
  }
}

function validateTextFormat(text, config) {
  if (text === undefined) {
    return;
  }

  assertPlainObject(text, 'text');

  if (text.verbosity !== undefined) {
    if (!SUPPORTED_TEXT_VERBOSITY.includes(text.verbosity)) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
        'Unsupported text verbosity.',
      );
    }
  }

  if (text.format !== undefined) {
    assertPlainObject(text.format, 'text.format');

    const format = text.format;

    if (!['text', 'json_object', 'json_schema'].includes(format.type)) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_SCHEMA,
        'Unsupported text output format.',
      );
    }

    if (format.type === 'json_schema') {
      validateNonEmptyString(format.name, 'JSON schema name', 64);

      if (!isPlainObject(format.schema)) {
        throw new ResponsesAdapterError(
          RESPONSES_ADAPTER_ERRORS.INVALID_SCHEMA,
          'A JSON schema object is required.',
        );
      }

      assertSafeObject(format.schema, 'text.format.schema');

      if (
        format.strict !== undefined &&
        typeof format.strict !== 'boolean'
      ) {
        throw new ResponsesAdapterError(
          RESPONSES_ADAPTER_ERRORS.INVALID_SCHEMA,
          'JSON schema strict must be a boolean.',
        );
      }
    }
  }
}

function validateReasoning(reasoning) {
  if (reasoning === undefined) {
    return;
  }

  assertPlainObject(reasoning, 'reasoning');

  if (
    reasoning.effort !== undefined &&
    !SUPPORTED_REASONING_EFFORT.includes(reasoning.effort)
  ) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
      'Unsupported reasoning effort.',
    );
  }

  if (
    reasoning.summary !== undefined &&
    !['auto', 'concise', 'detailed'].includes(reasoning.summary)
  ) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
      'Unsupported reasoning summary setting.',
    );
  }
}

function normalizeUsage(usage) {
  if (!usage || typeof usage !== 'object') {
    return {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      inputTokenDetails: null,
      outputTokenDetails: null,
    };
  }

  return {
    inputTokens: Number.isFinite(usage.input_tokens)
      ? usage.input_tokens
      : 0,

    outputTokens: Number.isFinite(usage.output_tokens)
      ? usage.output_tokens
      : 0,

    totalTokens: Number.isFinite(usage.total_tokens)
      ? usage.total_tokens
      : 0,

    inputTokenDetails: usage.input_tokens_details ?? null,
    outputTokenDetails: usage.output_tokens_details ?? null,
  };
}

function normalizeOutputItem(item) {
  if (!item || typeof item !== 'object') {
    return Object.freeze({
      type: 'unknown',
      data: null,
    });
  }

  const type = item.type;

  if (!RESPONSE_OUTPUT_TYPES.has(type)) {
    return Object.freeze({
      type: type ?? 'unknown',
      id: item.id ?? null,
      status: item.status ?? null,
    });
  }

  if (type === 'message') {
    const content = Array.isArray(item.content)
      ? item.content.map((part) => {
          if (!part || typeof part !== 'object') {
            return null;
          }

          if (part.type === 'output_text') {
            return Object.freeze({
              type: part.type,
              text: part.text ?? '',
              annotations: part.annotations ?? [],
            });
          }

          if (part.type === 'refusal') {
            return Object.freeze({
              type: part.type,
              refusal: part.refusal ?? '',
            });
          }

          return Object.freeze({
            type: part.type ?? 'unknown',
          });
        }).filter(Boolean)
      : [];

    return Object.freeze({
      type,
      id: item.id ?? null,
      role: item.role ?? null,
      status: item.status ?? null,
      content: Object.freeze(content),
    });
  }

  if (type === 'function_call') {
    return Object.freeze({
      type,
      id: item.id ?? null,
      callId: item.call_id ?? null,
      name: item.name ?? null,
      arguments: item.arguments ?? '{}',
      status: item.status ?? null,
    });
  }

  if (type === 'reasoning') {
    return Object.freeze({
      type,
      id: item.id ?? null,
      summary: item.summary ?? [],
      status: item.status ?? null,
    });
  }

  return Object.freeze({
    type,
    id: item.id ?? null,
    status: item.status ?? null,
    callId: item.call_id ?? null,
  });
}

function normalizeResponse(response, requestId, config) {
  if (
    !response ||
    typeof response !== 'object' ||
    typeof response.id !== 'string'
  ) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The provider returned an invalid Responses API response.',
    );
  }

  const output = Array.isArray(response.output)
    ? response.output.map(normalizeOutputItem)
    : [];

  const text = typeof response.output_text === 'string'
    ? response.output_text
    : output
        .filter((item) => item.type === 'message')
        .flatMap((item) => item.content ?? [])
        .filter((part) => part.type === 'output_text')
        .map((part) => part.text)
        .join('');

  if (text.length > config.maxOutputCharacters) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.OUTPUT_TOO_LARGE,
      'The provider output exceeds the configured character limit.',
      {
        actualCharacters: text.length,
        maximumCharacters: config.maxOutputCharacters,
      },
    );
  }

  const result = {
    id: response.id,
    object: response.object ?? 'response',
    model: response.model ?? config.model,
    status: response.status ?? null,
    outputText: text,
    output: Object.freeze(output),
    usage: Object.freeze(normalizeUsage(response.usage)),
    error: response.error ?? null,
    incompleteDetails: response.incomplete_details ?? null,
    previousResponseId: response.previous_response_id ?? null,
    conversation: response.conversation ?? null,
    requestId:
      response._request_id ??
      response.request_id ??
      requestId,
    createdAt: response.created_at ?? null,
  };

  if (config.includeRawResponse) {
    result.raw = response;
  }

  return Object.freeze(result);
}

function buildRequest(input, config, overrides = {}) {
  const request = {
    model: config.model,
    input,
    store: config.store,
    stream: false,
    parallel_tool_calls: config.parallelToolCalls,
    truncation: config.truncation,
  };

  if (config.instructions !== undefined) {
    request.instructions = config.instructions;
  }

  if (config.maxOutputTokens !== undefined) {
    request.max_output_tokens = config.maxOutputTokens;
  }

  if (config.temperature !== undefined) {
    request.temperature = config.temperature;
  }

  if (config.topP !== undefined) {
    request.top_p = config.topP;
  }

  if (config.tools !== undefined) {
    request.tools = config.tools;
  }

  if (config.toolChoice !== undefined) {
    request.tool_choice = config.toolChoice;
  }

  if (config.text !== undefined) {
    request.text = config.text;
  }

  if (config.reasoning !== undefined) {
    request.reasoning = config.reasoning;
  }

  if (config.metadata !== undefined) {
    request.metadata = config.metadata;
  }

  if (config.user !== undefined) {
    request.user = config.user;
  }

  if (config.previousResponseId !== undefined) {
    request.previous_response_id = config.previousResponseId;
  }

  if (config.conversation !== undefined) {
    request.conversation = config.conversation;
  }

  if (config.include.length > 0) {
    request.include = config.include;
  }

  if (config.serviceTier !== undefined) {
    request.service_tier = config.serviceTier;
  }

  if (config.promptCacheKey !== undefined) {
    request.prompt_cache_key = config.promptCacheKey;
  }

  if (config.safetyIdentifier !== undefined) {
    request.safety_identifier = config.safetyIdentifier;
  }

  return {
    ...request,
    ...overrides,
  };
}

function normalizeConfig(defaults, options = {}) {
  assertPlainObject(defaults, 'defaults');
  assertPlainObject(options, 'options');

  assertSafeOptions(options);
  assertSafeObject(options);

  const config = {
    ...RESPONSES_ADAPTER_DEFAULTS,
    ...defaults,
    ...options,
  };

  validateModel(config.model);

  validateInteger(
    config.timeoutMs,
    'timeoutMs',
    1,
    600_000,
  );

  validateInteger(
    config.maxInputCharacters,
    'maxInputCharacters',
    1,
    10_000_000,
  );

  validateInteger(
    config.maxRequestBytes,
    'maxRequestBytes',
    1,
    100 * 1024 * 1024,
  );

  validateInteger(
    config.maxOutputCharacters,
    'maxOutputCharacters',
    1,
    50_000_000,
  );

  validateInteger(
    config.maxTools,
    'maxTools',
    0,
    1_000,
  );

  validateInteger(
    config.maxToolNameLength,
    'maxToolNameLength',
    1,
    256,
  );

  validateInteger(
    config.maxToolDescriptionLength,
    'maxToolDescriptionLength',
    1,
    100_000,
  );

  validateInteger(
    config.maxConversationItems,
    'maxConversationItems',
    1,
    100_000,
  );

  validateInteger(
    config.maxMetadataEntries,
    'maxMetadataEntries',
    0,
    100,
  );

  validateInteger(
    config.maxOutputTokens,
    'maxOutputTokens',
    1,
    1_000_000,
  );

  for (const key of [
    'store',
    'stream',
    'parallelToolCalls',
    'allowBuiltInTools',
    'allowFunctionTools',
    'allowRawProviderOptions',
    'includeRawResponse',
  ]) {
    validateBoolean(config[key], key);
  }

  if (!Array.isArray(config.include)) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
      'include must be an array.',
    );
  }

  if (!['auto', 'none', 'required'].includes(config.toolChoice) &&
      !isPlainObject(config.toolChoice)) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_TOOLS,
      'toolChoice must be auto, none, required, or a valid tool choice object.',
    );
  }

  if (!['disabled', 'auto'].includes(config.truncation)) {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
      'truncation must be "disabled" or "auto".',
    );
  }

  if (config.temperature !== undefined) {
    if (
      typeof config.temperature !== 'number' ||
      !Number.isFinite(config.temperature) ||
      config.temperature < 0 ||
      config.temperature > 2
    ) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
        'temperature must be a number between 0 and 2.',
      );
    }
  }

  if (config.topP !== undefined) {
    if (
      typeof config.topP !== 'number' ||
      !Number.isFinite(config.topP) ||
      config.topP < 0 ||
      config.topP > 1
    ) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
        'topP must be a number between 0 and 1.',
      );
    }
  }

  validateInstructions(config.instructions, config);
  validateTools(config.tools, config);
  validateTextFormat(config.text, config);
  validateReasoning(config.reasoning);
  validateMetadata(config.metadata, config);

  if (config.previousResponseId !== undefined) {
    validateResponseId(config.previousResponseId);
  }

  if (config.user !== undefined) {
    validateNonEmptyString(config.user, 'user', 512);
  }

  if (config.conversation !== undefined) {
    if (
      typeof config.conversation !== 'string' &&
      !isPlainObject(config.conversation)
    ) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
        'conversation must be a string or a conversation object.',
      );
    }
  }

  if (config.signal !== undefined) {
    validateSignal(config.signal);
  }

  return config;
}

function resolveResponsesResource(client) {
  const responses = client?.responses;

  if (!responses || typeof responses !== 'object') {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_CLIENT,
      'A compatible OpenAI SDK client with responses support is required.',
    );
  }

  if (typeof responses.create !== 'function') {
    throw new ResponsesAdapterError(
      RESPONSES_ADAPTER_ERRORS.INVALID_CLIENT,
      'The supplied SDK client does not implement responses.create().',
    );
  }

  return responses;
}

export class ResponsesAdapterError extends Error {
  constructor(code, message, details = {}, options = {}) {
    super(message, options);

    this.name = 'ResponsesAdapterError';
    this.code = code;
    this.details = Object.freeze({ ...details });

    Error.captureStackTrace?.(this, ResponsesAdapterError);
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

export function createResponsesAdapter({
  client,
  defaults = {},
  onRequest,
  onResponse,
  onError,
  onStreamEvent,
} = {}) {
  const responses = resolveResponsesResource(client);

  for (const [name, callback] of Object.entries({
    onRequest,
    onResponse,
    onError,
    onStreamEvent,
  })) {
    if (callback !== undefined && typeof callback !== 'function') {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_OPTIONS,
        `${name} must be a function.`,
      );
    }
  }

  let closed = false;

  const activeStreams = new Set();

  function assertOpen() {
    if (closed) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.CLOSED,
        'The Responses adapter has been closed.',
      );
    }
  }

  function emitError(metadata) {
    try {
      onError?.(Object.freeze(metadata));
    } catch {
      // Observer failures must not replace the operation error.
    }
  }

  async function execute(operationName, options, operation) {
    assertOpen();

    const config = normalizeConfig(defaults, options);
    const requestId = randomUUID();

    const timeout = createTimeoutSignal(
      config.timeoutMs,
      config.signal,
    );

    try {
      throwIfAborted(timeout.signal);

      onRequest?.(
        Object.freeze({
          requestId,
          operation: operationName,
          model: config.model,
        }),
      );

      const result = await operation({
        config,
        signal: timeout.signal,
        requestId,
      });

      throwIfAborted(timeout.signal);

      onResponse?.(
        Object.freeze({
          requestId,
          operation: operationName,
          success: true,
        }),
      );

      return result;
    } catch (error) {
      const normalizedError = normalizeProviderError(
        error,
        timeout.signal,
      );

      emitError({
        requestId,
        operation: operationName,
        code: normalizedError.code,
        message: normalizedError.message,
        details: normalizedError.details,
      });

      throw normalizedError;
    } finally {
      timeout.cleanup();
    }
  }

  async function create(input, options = {}) {
    const config = normalizeConfig(defaults, options);

    validateInput(input, config);

    const request = buildRequest(input, config);

    const bytes = estimateJSONBytes(request);

    if (bytes > config.maxRequestBytes) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.REQUEST_TOO_LARGE,
        'The serialized request exceeds the configured byte limit.',
        {
          actualBytes: bytes,
          maximumBytes: config.maxRequestBytes,
        },
      );
    }

    return execute(
      'create',
      options,
      async ({ config: operationConfig, signal, requestId }) => {
        const response = await responses.create(
          request,
          {
            signal,
            timeout: operationConfig.timeoutMs,
          },
        );

        return normalizeResponse(
          response,
          requestId,
          operationConfig,
        );
      },
    );
  }

  async function retrieve(responseId, options = {}) {
    const safeId = validateResponseId(responseId);

    if (typeof responses.retrieve !== 'function') {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_CLIENT,
        'The installed SDK does not support responses.retrieve().',
      );
    }

    return execute(
      'retrieve',
      options,
      async ({ config, signal, requestId }) => {
        const response = await responses.retrieve(
          safeId,
          {
            signal,
            timeout: config.timeoutMs,
          },
        );

        return normalizeResponse(
          response,
          requestId,
          config,
        );
      },
    );
  }

  async function remove(responseId, options = {}) {
    const safeId = validateResponseId(responseId);

    if (typeof responses.del !== 'function') {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_CLIENT,
        'The installed SDK does not support responses.del().',
      );
    }

    return execute(
      'delete',
      options,
      async ({ config, signal }) => {
        const response = await responses.del(
          safeId,
          {
            signal,
            timeout: config.timeoutMs,
          },
        );

        return Object.freeze({
          id: safeId,
          deleted: Boolean(response?.deleted),
          object: response?.object ?? 'response',
        });
      },
    );
  }

  async function cancel(responseId, options = {}) {
    const safeId = validateResponseId(responseId);

    if (typeof responses.cancel !== 'function') {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_CLIENT,
        'The installed SDK does not support responses.cancel().',
      );
    }

    return execute(
      'cancel',
      options,
      async ({ config, signal }) => {
        const response = await responses.cancel(
          safeId,
          {
            signal,
            timeout: config.timeoutMs,
          },
        );

        return normalizeResponse(
          response,
          randomUUID(),
          config,
        );
      },
    );
  }

  async function createStream(input, options = {}) {
    const config = normalizeConfig(defaults, {
      ...options,
      stream: true,
    });

    validateInput(input, config);

    const request = buildRequest(
      input,
      config,
      { stream: true },
    );

    const bytes = estimateJSONBytes(request);

    if (bytes > config.maxRequestBytes) {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.REQUEST_TOO_LARGE,
        'The serialized streaming request exceeds the configured byte limit.',
      );
    }

    assertOpen();

    const requestId = randomUUID();

    const timeout = createTimeoutSignal(
      config.timeoutMs,
      config.signal,
    );

    let source;

    try {
      throwIfAborted(timeout.signal);

      onRequest?.(
        Object.freeze({
          requestId,
          operation: 'stream',
          model: config.model,
        }),
      );

      source = await responses.create(
        request,
        {
          signal: timeout.signal,
          timeout: config.timeoutMs,
        },
      );

      if (
        !source ||
        typeof source[Symbol.asyncIterator] !== 'function'
      ) {
        throw new ResponsesAdapterError(
          RESPONSES_ADAPTER_ERRORS.INVALID_STREAM,
          'The provider did not return a valid async iterable stream.',
        );
      }
    } catch (error) {
      timeout.cleanup();

      throw normalizeProviderError(
        error,
        timeout.signal,
      );
    }

    const sourceIterator = source[Symbol.asyncIterator]();

    let finished = false;
    let iteratorClaimed = false;

    const streamState = {
      requestId,
      source,
      iterator: null,
      timeout,
      close: null,
    };

    activeStreams.add(streamState);

    async function closeStream(reason) {
      if (finished) {
        return;
      }

      finished = true;

      activeStreams.delete(streamState);
      timeout.cleanup();

      if (reason && !timeout.signal.aborted) {
        // Do not abort the source merely because normal completion occurred.
      }

      if (typeof sourceIterator.return === 'function') {
        await sourceIterator.return().catch?.(() => {});
      }
    }

    streamState.close = closeStream;

    const iterator = {
      async next() {
        if (finished) {
          return {
            done: true,
            value: undefined,
          };
        }

        throwIfAborted(timeout.signal);

        try {
          const result = await sourceIterator.next();

          if (result.done) {
            await closeStream();
            return result;
          }

          const event = result.value;

          if (
            !event ||
            typeof event !== 'object' ||
            typeof event.type !== 'string'
          ) {
            throw new ResponsesAdapterError(
              RESPONSES_ADAPTER_ERRORS.INVALID_STREAM,
              'The provider emitted an invalid stream event.',
            );
          }

          if (
            !STREAM_EVENT_TYPES.has(event.type) &&
            !event.type.startsWith('response.')
          ) {
            throw new ResponsesAdapterError(
              RESPONSES_ADAPTER_ERRORS.INVALID_STREAM,
              'The provider emitted an unsupported stream event.',
              { eventType: event.type },
            );
          }

          onStreamEvent?.(
            Object.freeze({
              requestId,
              type: event.type,
            }),
          );

          if (STREAM_TERMINAL_EVENTS.has(event.type)) {
            await closeStream();
          }

          return {
            done: false,
            value: event,
          };
        } catch (error) {
          await closeStream(error);

          const normalizedError = normalizeProviderError(
            error,
            timeout.signal,
          );

          emitError({
            requestId,
            operation: 'stream',
            code: normalizedError.code,
            message: normalizedError.message,
          });

          throw normalizedError;
        }
      },

      async return(value) {
        await closeStream();

        return {
          done: true,
          value,
        };
      },

      async throw(error) {
        await closeStream(error);
        throw error;
      },

      [Symbol.asyncIterator]() {
        if (iteratorClaimed) {
          throw new ResponsesAdapterError(
            RESPONSES_ADAPTER_ERRORS.INVALID_STREAM,
            'A Responses API stream iterator can only be consumed once.',
          );
        }

        iteratorClaimed = true;

        return this;
      },
    };

    streamState.iterator = iterator;

    return Object.freeze({
      requestId,
      model: config.model,
      stream: iterator,
      close: closeStream,
    });
  }

  async function text(input, options = {}) {
    const response = await create(input, options);

    return Object.freeze({
      text: response.outputText,
      response,
    });
  }

  async function json(input, options = {}) {
    const response = await create(input, {
      ...options,
      text: {
        format: {
          type: 'json_object',
        },
        ...(options.text ?? {}),
      },
    });

    try {
      return Object.freeze({
        data: JSON.parse(response.outputText),
        response,
      });
    } catch {
      throw new ResponsesAdapterError(
        RESPONSES_ADAPTER_ERRORS.INVALID_RESPONSE,
        'The model response could not be parsed as valid JSON.',
      );
    }
  }

  async function functionCalls(input, options = {}) {
    const response = await create(input, options);

    const calls = response.output.filter(
      (item) => item.type === 'function_call',
    );

    return Object.freeze({
      calls: Object.freeze(calls),
      response,
    });
  }

  async function continueResponse(responseId, input, options = {}) {
    const safeId = validateResponseId(responseId);

    return create(input, {
      ...options,
      previousResponseId: safeId,
    });
  }

  async function close() {
    if (closed) {
      return Object.freeze({
        closed: true,
        activeStreams: activeStreams.size,
      });
    }

    closed = true;

    const streams = [...activeStreams];

    await Promise.allSettled(
      streams.map((stream) =>
        stream.close(
          new ResponsesAdapterError(
            RESPONSES_ADAPTER_ERRORS.ABORTED,
            'The adapter is closing.',
          ),
        ),
      ),
    );

    return Object.freeze({
      closed: true,
      activeStreams: activeStreams.size,
    });
  }

  async function inspect() {
    const config = normalizeConfig(defaults);

    return Object.freeze({
      name: 'MedOrbitsResponsesAdapter',
      version: RESPONSES_ADAPTER_VERSION,
      provider: 'openai',
      closed,
      activeStreams: activeStreams.size,
      supportedModels: SUPPORTED_RESPONSES_MODELS,
      supportedReasoningEffort: SUPPORTED_REASONING_EFFORT,
      supportedTextVerbosity: SUPPORTED_TEXT_VERBOSITY,
      limits: Object.freeze({
        maxInputCharacters: config.maxInputCharacters,
        maxRequestBytes: config.maxRequestBytes,
        maxOutputCharacters: config.maxOutputCharacters,
        maxTools: config.maxTools,
        maxOutputTokens: config.maxOutputTokens,
      }),
    });
  }

  return Object.freeze({
    create,
    retrieve,
    remove,
    delete: remove,
    cancel,
    createStream,
    text,
    json,
    functionCalls,
    continueResponse,
    inspect,
    close,
  });
}

export function createResponsesAdapterFromClient(client, options = {}) {
  return createResponsesAdapter({
    ...options,
    client,
  });
}

export function isResponsesAdapterError(error) {
  return error instanceof ResponsesAdapterError;
}

export function getResponsesAdapterVersion() {
  return RESPONSES_ADAPTER_VERSION;
}

export default Object.freeze({
  RESPONSES_ADAPTER_VERSION,
  RESPONSES_ADAPTER_ERRORS,
  RESPONSES_ADAPTER_DEFAULTS,
  SUPPORTED_RESPONSES_MODELS,
  SUPPORTED_TEXT_VERBOSITY,
  SUPPORTED_REASONING_EFFORT,
  ResponsesAdapterError,
  createResponsesAdapter,
  createResponsesAdapterFromClient,
  isResponsesAdapterError,
  getResponsesAdapterVersion,
});
