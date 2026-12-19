'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File       : openai-response.validator.js
 * Directory  : /openai/validators/
 * Version    : 3.2.2
 * Module     : ES Module
 *
 * PURPOSE
 *
 * Validates OpenAI API responses before they enter MedOrbits services.
 *
 * FEATURES
 * - Responses API validation.
 * - Chat Completions validation.
 * - Structured output validation.
 * - Tool-call validation.
 * - Usage metadata validation.
 * - Error response validation.
 * - Safe response normalization.
 * - Configurable validation limits.
 *
 * SECURITY
 * - Never trust external API response data.
 * - Reject malformed response structures.
 * - Avoid exposing internal API errors to clients.
 * - Do not log complete model outputs containing personal data.
 *
 * ============================================================================
 */

export const RESPONSE_LIMITS = Object.freeze({
  MAX_ID_LENGTH: 512,
  MAX_TEXT_LENGTH: 1_000_000,
  MAX_OUTPUT_ITEMS: 10_000,
  MAX_TOOL_CALLS: 1_000,
  MAX_MODEL_LENGTH: 256,
  MAX_ERROR_LENGTH: 2_000,
});

export const RESPONSE_STATUSES = Object.freeze([
  'completed',
  'failed',
  'in_progress',
  'cancelled',
  'queued',
  'incomplete',
]);

export const RESPONSE_ITEM_TYPES = Object.freeze([
  'message',
  'function_call',
  'function_call_output',
  'reasoning',
  'web_search_call',
  'file_search_call',
  'computer_call',
  'code_interpreter_call',
  'image_generation_call',
  'mcp_call',
  'mcp_list_tools',
]);

export const RESPONSE_VALIDATION_ERRORS = Object.freeze({
  INVALID_RESPONSE: 'INVALID_RESPONSE',
  INVALID_ID: 'INVALID_ID',
  INVALID_STATUS: 'INVALID_STATUS',
  INVALID_MODEL: 'INVALID_MODEL',
  INVALID_OUTPUT: 'INVALID_OUTPUT',
  INVALID_CONTENT: 'INVALID_CONTENT',
  INVALID_USAGE: 'INVALID_USAGE',
  INVALID_TOOL_CALL: 'INVALID_TOOL_CALL',
  INVALID_ERROR: 'INVALID_ERROR',
  RESPONSE_TOO_LARGE: 'RESPONSE_TOO_LARGE',
  UNSUPPORTED_TYPE: 'UNSUPPORTED_TYPE',
});

/* ============================================================================
 * 1. VALIDATION RESULT
 * ============================================================================
 */

function success(data) {
  return {
    valid: true,
    data,
    errors: [],
  };
}

function failure(...errors) {
  return {
    valid: false,
    data: null,
    errors,
  };
}

/* ============================================================================
 * 2. BASIC VALIDATORS
 * ============================================================================
 */

function isObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function isNonEmptyString(value, maxLength) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= maxLength
  );
}

function isNonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function hasOwn(object, property) {
  return Object.prototype.hasOwnProperty.call(object, property);
}

function validateString(value, field, maxLength) {
  if (!isNonEmptyString(value, maxLength)) {
    return `${field} must be a non-empty string of at most ${maxLength} characters.`;
  }

  return null;
}

/* ============================================================================
 * 3. USAGE VALIDATION
 * ============================================================================
 */

export function validateResponseUsage(usage) {
  if (!isObject(usage)) {
    return failure('Usage must be an object.');
  }

  const errors = [];

  const counters = [
    'input_tokens',
    'output_tokens',
    'total_tokens',
  ];

  for (const field of counters) {
    if (!isNonNegativeInteger(usage[field])) {
      errors.push(`${field} must be a non-negative integer.`);
    }
  }

  if (
    errors.length === 0 &&
    usage.total_tokens !==
      usage.input_tokens + usage.output_tokens
  ) {
    errors.push('total_tokens does not match input and output tokens.');
  }

  if (usage.input_tokens_details !== undefined) {
    if (!isObject(usage.input_tokens_details)) {
      errors.push('input_tokens_details must be an object.');
    } else {
      for (const field of ['cached_tokens', 'audio_tokens']) {
        const value = usage.input_tokens_details[field];

        if (value !== undefined && !isNonNegativeInteger(value)) {
          errors.push(`input_tokens_details.${field} is invalid.`);
        }
      }
    }
  }

  if (usage.output_tokens_details !== undefined) {
    if (!isObject(usage.output_tokens_details)) {
      errors.push('output_tokens_details must be an object.');
    } else {
      for (const field of [
        'reasoning_tokens',
        'audio_tokens',
        'accepted_prediction_tokens',
        'rejected_prediction_tokens',
      ]) {
        const value = usage.output_tokens_details[field];

        if (value !== undefined && !isNonNegativeInteger(value)) {
          errors.push(`output_tokens_details.${field} is invalid.`);
        }
      }
    }
  }

  return errors.length ? failure(...errors) : success(usage);
}

/* ============================================================================
 * 4. CONTENT VALIDATION
 * ============================================================================
 */

export function validateResponseContent(content) {
  if (!Array.isArray(content)) {
    return failure('Response content must be an array.');
  }

  if (content.length > RESPONSE_LIMITS.MAX_OUTPUT_ITEMS) {
    return failure('Response content exceeds the item limit.');
  }

  const errors = [];

  for (let index = 0; index < content.length; index += 1) {
    const item = content[index];

    if (!isObject(item)) {
      errors.push(`Content item ${index} must be an object.`);
      continue;
    }

    if (!isNonEmptyString(item.type, 100)) {
      errors.push(`Content item ${index} has an invalid type.`);
      continue;
    }

    if (
      item.type === 'output_text' ||
      item.type === 'text'
    ) {
      if (
        typeof item.text !== 'string' ||
        item.text.length > RESPONSE_LIMITS.MAX_TEXT_LENGTH
      ) {
        errors.push(`Content item ${index} has invalid text.`);
      }
    }

    if (
      item.type === 'refusal' &&
      typeof item.refusal !== 'string'
    ) {
      errors.push(`Content item ${index} has invalid refusal text.`);
    }

    if (item.type === 'annotations' && !Array.isArray(item.annotations)) {
      errors.push(`Content item ${index} has invalid annotations.`);
    }
  }

  return errors.length ? failure(...errors) : success(content);
}

/* ============================================================================
 * 5. OUTPUT ITEM VALIDATION
 * ============================================================================
 */

export function validateResponseOutput(output) {
  if (!Array.isArray(output)) {
    return failure('Response output must be an array.');
  }

  if (output.length > RESPONSE_LIMITS.MAX_OUTPUT_ITEMS) {
    return failure('Response output exceeds the item limit.');
  }

  const errors = [];

  let toolCallCount = 0;

  for (let index = 0; index < output.length; index += 1) {
    const item = output[index];

    if (!isObject(item)) {
      errors.push(`Output item ${index} must be an object.`);
      continue;
    }

    if (!RESPONSE_ITEM_TYPES.includes(item.type)) {
      errors.push(`Output item ${index} has an unsupported type.`);
      continue;
    }

    if (item.type === 'message') {
      if (!Array.isArray(item.content)) {
        errors.push(`Message output ${index} requires content.`);
        continue;
      }

      const contentResult = validateResponseContent(item.content);

      if (!contentResult.valid) {
        errors.push(
          ...contentResult.errors.map(
            (error) => `Output ${index}: ${error}`
          )
        );
      }
    }

    if (item.type === 'function_call') {
      toolCallCount += 1;

      if (!isNonEmptyString(item.call_id, RESPONSE_LIMITS.MAX_ID_LENGTH)) {
        errors.push(`Function call ${index} has an invalid call_id.`);
      }

      if (!isNonEmptyString(item.name, 256)) {
        errors.push(`Function call ${index} has an invalid name.`);
      }

      if (typeof item.arguments !== 'string') {
        errors.push(`Function call ${index} arguments must be a string.`);
      } else {
        try {
          const parsed = JSON.parse(item.arguments);

          if (!isObject(parsed)) {
            errors.push(`Function call ${index} arguments must be a JSON object.`);
          }
        } catch {
          errors.push(`Function call ${index} arguments are invalid JSON.`);
        }
      }
    }
  }

  if (toolCallCount > RESPONSE_LIMITS.MAX_TOOL_CALLS) {
    errors.push('Response exceeds the maximum tool-call limit.');
  }

  return errors.length ? failure(...errors) : success(output);
}

/* ============================================================================
 * 6. RESPONSES API VALIDATION
 * ============================================================================
 */

export function validateOpenAIResponse(response, options = {}) {
  if (!isObject(response)) {
    return failure('OpenAI response must be an object.');
  }

  const errors = [];

  const requiredStrings = [
    ['id', RESPONSE_LIMITS.MAX_ID_LENGTH],
    ['object', 100],
    ['model', RESPONSE_LIMITS.MAX_MODEL_LENGTH],
    ['status', 100],
  ];

  for (const [field, maxLength] of requiredStrings) {
    const error = validateString(response[field], field, maxLength);

    if (error) errors.push(error);
  }

  if (
    response.status &&
    !RESPONSE_STATUSES.includes(response.status)
  ) {
    errors.push('Response status is unsupported.');
  }

  if (
    response.object &&
    response.object !== 'response'
  ) {
    errors.push('Response object must be "response".');
  }

  if (response.output !== undefined) {
    const outputResult = validateResponseOutput(response.output);

    if (!outputResult.valid) {
      errors.push(...outputResult.errors);
    }
  } else if (options.requireOutput !== false) {
    errors.push('Response output is required.');
  }

  if (response.usage !== undefined && response.usage !== null) {
    const usageResult = validateResponseUsage(response.usage);

    if (!usageResult.valid) {
      errors.push(...usageResult.errors);
    }
  }

  if (
    response.error !== undefined &&
    response.error !== null &&
    !isObject(response.error)
  ) {
    errors.push('Response error must be an object or null.');
  }

  if (
    response.incomplete_details !== undefined &&
    response.incomplete_details !== null &&
    !isObject(response.incomplete_details)
  ) {
    errors.push('incomplete_details must be an object or null.');
  }

  if (response.created_at !== undefined && !isNonNegativeInteger(response.created_at)) {
    errors.push('created_at must be a non-negative integer.');
  }

  if (errors.length) {
    return failure(...errors);
  }

  return success(response);
}

/* ============================================================================
 * 7. CHAT COMPLETIONS VALIDATION
 * ============================================================================
 */

export function validateChatCompletion(response) {
  if (!isObject(response)) {
    return failure('Chat completion response must be an object.');
  }

  const errors = [];

  for (const field of ['id', 'object', 'model']) {
    const error = validateString(
      response[field],
      field,
      field === 'model'
        ? RESPONSE_LIMITS.MAX_MODEL_LENGTH
        : RESPONSE_LIMITS.MAX_ID_LENGTH
    );

    if (error) errors.push(error);
  }

  if (response.object && response.object !== 'chat.completion') {
    errors.push('Invalid Chat Completion object type.');
  }

  if (!Array.isArray(response.choices) || response.choices.length === 0) {
    errors.push('Chat completion choices are required.');
  } else {
    response.choices.forEach((choice, index) => {
      if (!isObject(choice) || !isObject(choice.message)) {
        errors.push(`Choice ${index} has an invalid message.`);
        return;
      }

      const message = choice.message;

      if (
        message.content !== null &&
        message.content !== undefined &&
        typeof message.content !== 'string' &&
        !Array.isArray(message.content)
      ) {
        errors.push(`Choice ${index} has invalid message content.`);
      }

      if (
        message.tool_calls !== undefined &&
        !Array.isArray(message.tool_calls)
      ) {
        errors.push(`Choice ${index} has invalid tool_calls.`);
      }
    });
  }

  if (response.usage !== undefined) {
    const usage = response.usage;

    if (!isObject(usage)) {
      errors.push('Chat usage must be an object.');
    } else {
      for (const field of [
        'prompt_tokens',
        'completion_tokens',
        'total_tokens',
      ]) {
        if (!isNonNegativeInteger(usage[field])) {
          errors.push(`Chat usage ${field} is invalid.`);
        }
      }
    }
  }

  return errors.length ? failure(...errors) : success(response);
}

/* ============================================================================
 * 8. ERROR RESPONSE VALIDATION
 * ============================================================================
 */

export function validateOpenAIError(error) {
  if (!isObject(error)) {
    return failure('OpenAI error must be an object.');
  }

  const errors = [];

  if (!isNonEmptyString(error.message, RESPONSE_LIMITS.MAX_ERROR_LENGTH)) {
    errors.push('Error message is invalid.');
  }

  if (
    error.type !== undefined &&
    typeof error.type !== 'string'
  ) {
    errors.push('Error type must be a string.');
  }

  if (
    error.code !== undefined &&
    error.code !== null &&
    typeof error.code !== 'string'
  ) {
    errors.push('Error code must be a string or null.');
  }

  return errors.length ? failure(...errors) : success(error);
}

/* ============================================================================
 * 9. RESPONSE TEXT EXTRACTION
 * ============================================================================
 */

export function extractResponseText(response) {
  const validation = validateOpenAIResponse(response);

  if (!validation.valid) {
    throw new TypeError(
      `Invalid OpenAI response: ${validation.errors.join('; ')}`
    );
  }

  const text = [];

  for (const item of response.output) {
    if (item.type !== 'message') continue;

    for (const content of item.content) {
      if (content.type === 'output_text' && typeof content.text === 'string') {
        text.push(content.text);
      }
    }
  }

  return text.join('\n');
}

/* ============================================================================
 * 10. SAFE RESPONSE NORMALIZATION
 * ============================================================================
 */

export function normalizeOpenAIResponse(response) {
  const validation = validateOpenAIResponse(response);

  if (!validation.valid) {
    throw new TypeError(
      `Invalid OpenAI response: ${validation.errors.join('; ')}`
    );
  }

  return Object.freeze({
    id: response.id,
    model: response.model,
    status: response.status,
    text: extractResponseText(response),
    usage: response.usage ?? null,
    createdAt: response.created_at ?? null,
    incompleteDetails: response.incomplete_details ?? null,
  });
}

/* ============================================================================
 * 11. RESPONSE SIZE VALIDATION
 * ============================================================================
 */

export function validateResponseSize(
  response,
  maxBytes = 10 * 1024 * 1024
) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) {
    return failure('Maximum response size must be a positive integer.');
  }

  let size;

  try {
    size = Buffer.byteLength(JSON.stringify(response), 'utf8');
  } catch {
    return failure('Response cannot be serialized.');
  }

  if (size > maxBytes) {
    return failure(
      RESPONSE_VALIDATION_ERRORS.RESPONSE_TOO_LARGE
    );
  }

  return success({
    sizeBytes: size,
    maxBytes,
  });
}

/* ============================================================================
 * 12. VALIDATION DISPATCHER
 * ============================================================================
 */

export function validateOpenAIResult(response, type = 'response') {
  switch (type) {
    case 'response':
      return validateOpenAIResponse(response);

    case 'chat':
      return validateChatCompletion(response);

    case 'usage':
      return validateResponseUsage(response);

    case 'output':
      return validateResponseOutput(response);

    case 'error':
      return validateOpenAIError(response);

    default:
      return failure(
        RESPONSE_VALIDATION_ERRORS.UNSUPPORTED_TYPE
      );
  }
}

/* ============================================================================
 * 13. ASSERTION HELPERS
 * ============================================================================
 */

export function assertValidOpenAIResponse(response, options = {}) {
  const result = validateOpenAIResponse(response, options);

  if (!result.valid) {
    const error = new TypeError(
      `OpenAI response validation failed: ${result.errors.join('; ')}`
    );

    error.code = RESPONSE_VALIDATION_ERRORS.INVALID_RESPONSE;
    error.validationErrors = result.errors;

    throw error;
  }

  return result.data;
}

export function assertValidChatCompletion(response) {
  const result = validateChatCompletion(response);

  if (!result.valid) {
    const error = new TypeError(
      `Chat completion validation failed: ${result.errors.join('; ')}`
    );

    error.code = RESPONSE_VALIDATION_ERRORS.INVALID_RESPONSE;
    error.validationErrors = result.errors;

    throw error;
  }

  return result.data;
}

/* ============================================================================
 * 14. DEFAULT EXPORT
 * ============================================================================
 */

export default Object.freeze({
  RESPONSE_LIMITS,
  RESPONSE_STATUSES,
  RESPONSE_ITEM_TYPES,
  RESPONSE_VALIDATION_ERRORS,

  validateResponseUsage,
  validateResponseContent,
  validateResponseOutput,
  validateOpenAIResponse,
  validateChatCompletion,
  validateOpenAIError,
  validateResponseSize,
  validateOpenAIResult,

  extractResponseText,
  normalizeOpenAIResponse,

  assertValidOpenAIResponse,
  assertValidChatCompletion,
});
