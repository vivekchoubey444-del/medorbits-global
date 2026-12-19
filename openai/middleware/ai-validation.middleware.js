'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File       : ai-validation.middleware.js
 * Directory  : /openai/middleware/
 * Version    : 3.2.2
 * Module     : ES Module
 * Runtime    : Node.js 22+
 *
 * PURPOSE
 * - Validate incoming AI API requests.
 * - Validate prompts and messages.
 * - Enforce request size limits.
 * - Validate model identifiers.
 * - Validate token and temperature parameters.
 * - Validate conversation history.
 * - Validate document metadata.
 * - Reject malformed request payloads.
 * - Prevent unsafe input structures.
 *
 * SECURITY
 * - Validation is not authorization.
 * - Prompt injection cannot be reliably prevented by string filtering.
 * - Never trust model-generated tool arguments.
 * - Validate file contents independently of MIME metadata.
 * - Enforce request-body limits at the HTTP server/proxy layer too.
 *
 * ============================================================================
 */

import {
  createHash,
} from 'node:crypto';

/* ============================================================================
 * 1. CONSTANTS
 * ============================================================================
 */

export const AI_VALIDATION_VERSION = '3.2.2';

export const AI_VALIDATION_ERRORS = Object.freeze({
  INVALID_REQUEST: 'AI_INVALID_REQUEST',
  INVALID_CONTENT_TYPE: 'AI_INVALID_CONTENT_TYPE',
  MISSING_PROMPT: 'AI_MISSING_PROMPT',
  INVALID_PROMPT: 'AI_INVALID_PROMPT',
  PROMPT_TOO_LONG: 'AI_PROMPT_TOO_LONG',
  PAYLOAD_TOO_LARGE: 'AI_PAYLOAD_TOO_LARGE',
  INVALID_MESSAGES: 'AI_INVALID_MESSAGES',
  INVALID_MODEL: 'AI_INVALID_MODEL',
  INVALID_TEMPERATURE: 'AI_INVALID_TEMPERATURE',
  INVALID_TOKEN_LIMIT: 'AI_INVALID_TOKEN_LIMIT',
  INVALID_METADATA: 'AI_INVALID_METADATA',
  INVALID_FILE: 'AI_INVALID_FILE',
  UNSUPPORTED_FILE_TYPE: 'AI_UNSUPPORTED_FILE_TYPE',
  INVALID_CONVERSATION: 'AI_INVALID_CONVERSATION',
  INVALID_TOOL_ARGUMENTS: 'AI_INVALID_TOOL_ARGUMENTS',
});

export const AI_VALIDATION_DEFAULTS = Object.freeze({
  maxBodyBytes: 1024 * 1024,

  maxPromptCharacters: 100000,

  maxMessageCount: 100,

  maxMessageCharacters: 50000,

  maxTotalMessageCharacters: 200000,

  maxOutputTokens: 8192,

  minTemperature: 0,

  maxTemperature: 2,

  maxMetadataKeys: 30,

  maxMetadataValueLength: 1000,

  maxFileSizeBytes: 10 * 1024 * 1024,

  allowedFileTypes: Object.freeze([
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'text/plain',
  ]),

  allowedRoles: Object.freeze([
    'system',
    'developer',
    'user',
    'assistant',
  ]),

  allowedResponseFormats: Object.freeze([
    'text',
    'json',
  ]),
});

/* ============================================================================
 * 2. COMMON RESPONSE HELPERS
 * ============================================================================
 */

function sendValidationError(
  res,
  statusCode,
  code,
  message,
  details = undefined,
) {
  const error = {
    code,
    message,
  };

  if (details !== undefined) {
    error.details = details;
  }

  return res.status(statusCode).json({
    success: false,
    error,
  });
}

/* ============================================================================
 * 3. CONFIGURATION VALIDATION
 * ============================================================================
 */

export function validateAIValidationConfig(config = {}) {
  if (
    !config ||
    typeof config !== 'object' ||
    Array.isArray(config)
  ) {
    throw new TypeError(
      'AI validation configuration must be an object.',
    );
  }

  const integerFields = [
    'maxBodyBytes',
    'maxPromptCharacters',
    'maxMessageCount',
    'maxMessageCharacters',
    'maxTotalMessageCharacters',
    'maxOutputTokens',
    'maxMetadataKeys',
    'maxMetadataValueLength',
    'maxFileSizeBytes',
  ];

  for (const field of integerFields) {
    if (
      config[field] !== undefined &&
      (
        !Number.isSafeInteger(config[field]) ||
        config[field] <= 0
      )
    ) {
      throw new RangeError(
        `Invalid AI validation setting: ${field}.`,
      );
    }
  }

  return true;
}

/* ============================================================================
 * 4. SAFE OBJECT VALIDATION
 * ============================================================================
 */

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

function hasUnsafeKeys(value) {
  if (!isPlainObject(value)) {
    return false;
  }

  const unsafeKeys = new Set([
    '__proto__',
    'prototype',
    'constructor',
  ]);

  return Object.keys(value).some(
    (key) => unsafeKeys.has(key),
  );
}

/* ============================================================================
 * 5. CONTENT-TYPE VALIDATION
 * ============================================================================
 */

export function aiRequireJson(req, res, next) {
  const contentType = req.get('content-type') || '';

  const isJson =
    /^application\/json(?:\s*;|$)/i.test(contentType);

  if (!isJson) {
    return sendValidationError(
      res,
      415,
      AI_VALIDATION_ERRORS.INVALID_CONTENT_TYPE,
      'This AI endpoint requires application/json.',
    );
  }

  return next();
}

/* ============================================================================
 * 6. BODY SIZE VALIDATION
 * ============================================================================
 */

export function createAIBodySizeValidator(options = {}) {
  const config = {
    ...AI_VALIDATION_DEFAULTS,
    ...options,
  };

  validateAIValidationConfig(config);

  return function aiBodySizeValidator(req, res, next) {
    const contentLength = req.get('content-length');

    if (contentLength !== undefined) {
      if (!/^\d+$/.test(contentLength)) {
        return sendValidationError(
          res,
          400,
          AI_VALIDATION_ERRORS.INVALID_REQUEST,
          'Invalid Content-Length header.',
        );
      }

      if (Number(contentLength) > config.maxBodyBytes) {
        return sendValidationError(
          res,
          413,
          AI_VALIDATION_ERRORS.PAYLOAD_TOO_LARGE,
          'The AI request exceeds the permitted size.',
        );
      }
    }

    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > config.maxBodyBytes) {
        return sendValidationError(
          res,
          413,
          AI_VALIDATION_ERRORS.PAYLOAD_TOO_LARGE,
          'The AI request exceeds the permitted size.',
        );
      }
    }

    if (
      req.body !== undefined &&
      req.body !== null &&
      typeof req.body === 'object' &&
      !Buffer.isBuffer(req.body)
    ) {
      let serialized;

      try {
        serialized = JSON.stringify(req.body);
      } catch {
        return sendValidationError(
          res,
          400,
          AI_VALIDATION_ERRORS.INVALID_REQUEST,
          'The request body cannot be processed.',
        );
      }

      if (
        Buffer.byteLength(serialized, 'utf8') >
        config.maxBodyBytes
      ) {
        return sendValidationError(
          res,
          413,
          AI_VALIDATION_ERRORS.PAYLOAD_TOO_LARGE,
          'The AI request exceeds the permitted size.',
        );
      }
    }

    return next();
  };
}

/* ============================================================================
 * 7. PROMPT VALIDATION
 * ============================================================================
 */

export function validateAIPrompt(
  prompt,
  options = {},
) {
  const maxCharacters =
    options.maxPromptCharacters ??
    AI_VALIDATION_DEFAULTS.maxPromptCharacters;

  if (typeof prompt !== 'string') {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_PROMPT,
      message: 'Prompt must be a string.',
    };
  }

  const normalized = prompt.normalize('NFC').trim();

  if (!normalized) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.MISSING_PROMPT,
      message: 'A non-empty prompt is required.',
    };
  }

  if (normalized.length > maxCharacters) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.PROMPT_TOO_LONG,
      message: 'The prompt exceeds the permitted length.',
    };
  }

  if (normalized.includes('\u0000')) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_PROMPT,
      message: 'The prompt contains an invalid control character.',
    };
  }

  return {
    valid: true,
    value: normalized,
  };
}

/* ============================================================================
 * 8. PROMPT VALIDATION MIDDLEWARE
 * ============================================================================
 */

export function aiValidatePrompt(options = {}) {
  return function aiPromptValidator(req, res, next) {
    const result = validateAIPrompt(
      req.body?.prompt,
      options,
    );

    if (!result.valid) {
      return sendValidationError(
        res,
        400,
        result.code,
        result.message,
      );
    }

    req.aiValidatedPrompt = result.value;

    return next();
  };
}

/* ============================================================================
 * 9. MESSAGE VALIDATION
 * ============================================================================
 */

export function validateAIMessages(
  messages,
  options = {},
) {
  const maxMessageCount =
    options.maxMessageCount ??
    AI_VALIDATION_DEFAULTS.maxMessageCount;

  const maxMessageCharacters =
    options.maxMessageCharacters ??
    AI_VALIDATION_DEFAULTS.maxMessageCharacters;

  const maxTotalCharacters =
    options.maxTotalMessageCharacters ??
    AI_VALIDATION_DEFAULTS.maxTotalMessageCharacters;

  const allowedRoles =
    options.allowedRoles ??
    AI_VALIDATION_DEFAULTS.allowedRoles;

  if (!Array.isArray(messages)) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_MESSAGES,
      message: 'Messages must be an array.',
    };
  }

  if (
    messages.length === 0 ||
    messages.length > maxMessageCount
  ) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_MESSAGES,
      message: 'Invalid message count.',
    };
  }

  let totalCharacters = 0;

  for (const message of messages) {
    if (
      !isPlainObject(message) ||
      hasUnsafeKeys(message)
    ) {
      return {
        valid: false,
        code: AI_VALIDATION_ERRORS.INVALID_MESSAGES,
        message: 'A message has an invalid structure.',
      };
    }

    if (!allowedRoles.includes(message.role)) {
      return {
        valid: false,
        code: AI_VALIDATION_ERRORS.INVALID_MESSAGES,
        message: 'A message contains an unsupported role.',
      };
    }

    if (typeof message.content !== 'string') {
      return {
        valid: false,
        code: AI_VALIDATION_ERRORS.INVALID_MESSAGES,
        message: 'Message content must be a string.',
      };
    }

    if (
      !message.content.trim() ||
      message.content.length > maxMessageCharacters
    ) {
      return {
        valid: false,
        code: AI_VALIDATION_ERRORS.INVALID_MESSAGES,
        message: 'Message content is empty or too long.',
      };
    }

    if (message.content.includes('\u0000')) {
      return {
        valid: false,
        code: AI_VALIDATION_ERRORS.INVALID_MESSAGES,
        message: 'Message contains an invalid control character.',
      };
    }

    totalCharacters += message.content.length;
  }

  if (totalCharacters > maxTotalCharacters) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_MESSAGES,
      message: 'Total conversation content is too long.',
    };
  }

  return {
    valid: true,
    value: messages.map((message) => ({
      role: message.role,
      content: message.content.normalize('NFC'),
    })),
  };
}

/* ============================================================================
 * 10. MESSAGE VALIDATION MIDDLEWARE
 * ============================================================================
 */

export function aiValidateMessages(options = {}) {
  return function aiMessagesValidator(req, res, next) {
    const result = validateAIMessages(
      req.body?.messages,
      options,
    );

    if (!result.valid) {
      return sendValidationError(
        res,
        400,
        result.code,
        result.message,
      );
    }

    req.aiValidatedMessages = result.value;

    return next();
  };
}

/* ============================================================================
 * 11. MODEL VALIDATION
 * ============================================================================
 */

export function validateAIModel(model, allowedModels = []) {
  if (
    typeof model !== 'string' ||
    !model.trim()
  ) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_MODEL,
      message: 'A valid model identifier is required.',
    };
  }

  if (
    !Array.isArray(allowedModels) ||
    allowedModels.length === 0
  ) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_MODEL,
      message: 'No permitted AI models are configured.',
    };
  }

  if (!allowedModels.includes(model.trim())) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_MODEL,
      message: 'The requested AI model is not permitted.',
    };
  }

  return {
    valid: true,
    value: model.trim(),
  };
}

/* ============================================================================
 * 12. MODEL VALIDATION MIDDLEWARE
 * ============================================================================
 */

export function aiValidateModel(options = {}) {
  const allowedModels = options.allowedModels || [];

  return function aiModelValidator(req, res, next) {
    const result = validateAIModel(
      req.body?.model,
      allowedModels,
    );

    if (!result.valid) {
      return sendValidationError(
        res,
        400,
        result.code,
        result.message,
      );
    }

    req.aiValidatedModel = result.value;

    return next();
  };
}

/* ============================================================================
 * 13. GENERATION PARAMETER VALIDATION
 * ============================================================================
 */

export function validateAIGenerationParameters(
  parameters = {},
  options = {},
) {
  if (!isPlainObject(parameters) || hasUnsafeKeys(parameters)) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_REQUEST,
      message: 'Generation parameters must be a valid object.',
    };
  }

  const minTemperature =
    options.minTemperature ??
    AI_VALIDATION_DEFAULTS.minTemperature;

  const maxTemperature =
    options.maxTemperature ??
    AI_VALIDATION_DEFAULTS.maxTemperature;

  const maxOutputTokens =
    options.maxOutputTokens ??
    AI_VALIDATION_DEFAULTS.maxOutputTokens;

  if (parameters.temperature !== undefined) {
    if (
      typeof parameters.temperature !== 'number' ||
      !Number.isFinite(parameters.temperature) ||
      parameters.temperature < minTemperature ||
      parameters.temperature > maxTemperature
    ) {
      return {
        valid: false,
        code: AI_VALIDATION_ERRORS.INVALID_TEMPERATURE,
        message: 'Temperature is outside the permitted range.',
      };
    }
  }

  if (parameters.maxOutputTokens !== undefined) {
    if (
      !Number.isSafeInteger(parameters.maxOutputTokens) ||
      parameters.maxOutputTokens < 1 ||
      parameters.maxOutputTokens > maxOutputTokens
    ) {
      return {
        valid: false,
        code: AI_VALIDATION_ERRORS.INVALID_TOKEN_LIMIT,
        message: 'The output token limit is invalid.',
      };
    }
  }

  return {
    valid: true,
    value: {
      ...(parameters.temperature !== undefined
        ? { temperature: parameters.temperature }
        : {}),

      ...(parameters.maxOutputTokens !== undefined
        ? { maxOutputTokens: parameters.maxOutputTokens }
        : {}),
    },
  };
}

/* ============================================================================
 * 14. GENERATION PARAMETER MIDDLEWARE
 * ============================================================================
 */

export function aiValidateGenerationParameters(options = {}) {
  return function aiGenerationParameterValidator(req, res, next) {
    const result = validateAIGenerationParameters(
      req.body?.parameters || {},
      options,
    );

    if (!result.valid) {
      return sendValidationError(
        res,
        400,
        result.code,
        result.message,
      );
    }

    req.aiValidatedParameters = result.value;

    return next();
  };
}

/* ============================================================================
 * 15. METADATA VALIDATION
 * ============================================================================
 */

export function validateAIMetadata(
  metadata,
  options = {},
) {
  const maxKeys =
    options.maxMetadataKeys ??
    AI_VALIDATION_DEFAULTS.maxMetadataKeys;

  const maxValueLength =
    options.maxMetadataValueLength ??
    AI_VALIDATION_DEFAULTS.maxMetadataValueLength;

  if (!isPlainObject(metadata) || hasUnsafeKeys(metadata)) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_METADATA,
      message: 'Metadata must be a plain object.',
    };
  }

  const entries = Object.entries(metadata);

  if (entries.length > maxKeys) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_METADATA,
      message: 'Too many metadata fields.',
    };
  }

  const normalized = {};

  for (const [key, value] of entries) {
    if (
      !/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(key)
    ) {
      return {
        valid: false,
        code: AI_VALIDATION_ERRORS.INVALID_METADATA,
        message: 'Metadata contains an invalid key.',
      };
    }

    if (
      typeof value !== 'string' &&
      typeof value !== 'number' &&
      typeof value !== 'boolean'
    ) {
      return {
        valid: false,
        code: AI_VALIDATION_ERRORS.INVALID_METADATA,
        message: 'Metadata values must be scalar values.',
      };
    }

    const normalizedValue = String(value);

    if (normalizedValue.length > maxValueLength) {
      return {
        valid: false,
        code: AI_VALIDATION_ERRORS.INVALID_METADATA,
        message: 'A metadata value exceeds the permitted length.',
      };
    }

    normalized[key] = normalizedValue;
  }

  return {
    valid: true,
    value: normalized,
  };
}

/* ============================================================================
 * 16. FILE METADATA VALIDATION
 * ============================================================================
 */

export function validateAIFileMetadata(
  file,
  options = {},
) {
  if (!isPlainObject(file) || hasUnsafeKeys(file)) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_FILE,
      message: 'Invalid file metadata.',
    };
  }

  const maxFileSize =
    options.maxFileSizeBytes ??
    AI_VALIDATION_DEFAULTS.maxFileSizeBytes;

  const allowedFileTypes =
    options.allowedFileTypes ??
    AI_VALIDATION_DEFAULTS.allowedFileTypes;

  if (
    typeof file.originalname !== 'string' ||
    !file.originalname.trim() ||
    file.originalname.length > 255
  ) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_FILE,
      message: 'Invalid file name.',
    };
  }

  if (
    !Number.isSafeInteger(file.size) ||
    file.size < 1 ||
    file.size > maxFileSize
  ) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_FILE,
      message: 'File size is outside the permitted range.',
    };
  }

  if (
    typeof file.mimetype !== 'string' ||
    !allowedFileTypes.includes(file.mimetype.toLowerCase())
  ) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.UNSUPPORTED_FILE_TYPE,
      message: 'This file type is not supported.',
    };
  }

  return {
    valid: true,
    value: {
      originalname: file.originalname,
      size: file.size,
      mimetype: file.mimetype.toLowerCase(),
    },
  };
}

/* ============================================================================
 * 17. FILE VALIDATION MIDDLEWARE
 * ============================================================================
 */

export function aiValidateFile(options = {}) {
  return function aiFileValidator(req, res, next) {
    const result = validateAIFileMetadata(
      req.file,
      options,
    );

    if (!result.valid) {
      return sendValidationError(
        res,
        400,
        result.code,
        result.message,
      );
    }

    req.aiValidatedFile = result.value;

    return next();
  };
}

/* ============================================================================
 * 18. TOOL ARGUMENT VALIDATION
 * ============================================================================
 *
 * Basic structural validation only.
 * Every tool must additionally validate its own schema and permissions.
 *
 * ============================================================================
 */

export function validateAIToolArguments(
  argumentsValue,
  options = {},
) {
  const maxBytes = options.maxBytes ?? 32 * 1024;

  if (
    !isPlainObject(argumentsValue) ||
    hasUnsafeKeys(argumentsValue)
  ) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_TOOL_ARGUMENTS,
      message: 'Tool arguments must be a plain object.',
    };
  }

  let serialized;

  try {
    serialized = JSON.stringify(argumentsValue);
  } catch {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_TOOL_ARGUMENTS,
      message: 'Tool arguments cannot be serialized.',
    };
  }

  if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_TOOL_ARGUMENTS,
      message: 'Tool arguments exceed the permitted size.',
    };
  }

  return {
    valid: true,
    value: JSON.parse(serialized),
  };
}

/* ============================================================================
 * 19. CONVERSATION ID VALIDATION
 * ============================================================================
 */

export function validateAIConversationId(value) {
  if (
    typeof value !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(value)
  ) {
    return {
      valid: false,
      code: AI_VALIDATION_ERRORS.INVALID_CONVERSATION,
      message: 'Invalid conversation identifier.',
    };
  }

  return {
    valid: true,
    value,
  };
}

/* ============================================================================
 * 20. CONVERSATION VALIDATION MIDDLEWARE
 * ============================================================================
 */

export function aiValidateConversationId({
  source = 'params',
  field = 'conversationId',
} = {}) {
  const allowedSources = ['params', 'body', 'query'];

  if (!allowedSources.includes(source)) {
    throw new TypeError('Invalid conversation ID source.');
  }

  return function aiConversationValidator(req, res, next) {
    const result = validateAIConversationId(
      req[source]?.[field],
    );

    if (!result.valid) {
      return sendValidationError(
        res,
        400,
        result.code,
        result.message,
      );
    }

    req.aiValidatedConversationId = result.value;

    return next();
  };
}

/* ============================================================================
 * 21. REQUEST FINGERPRINT
 * ============================================================================
 *
 * Creates a stable hash for safe correlation.
 * Do not use this as an authentication token or authorization decision.
 *
 * ============================================================================
 */

export function createAIRequestFingerprint(value) {
  if (typeof value !== 'string') {
    throw new TypeError(
      'Request fingerprint input must be a string.',
    );
  }

  return createHash('sha256')
    .update(value, 'utf8')
    .digest('hex');
}

/* ============================================================================
 * 22. GENERAL REQUEST VALIDATION
 * ============================================================================
 */

export function aiValidateRequest(options = {}) {
  const bodySize = createAIBodySizeValidator(options);

  return [
    aiRequireJson,
    bodySize,
    (req, res, next) => {
      if (!isPlainObject(req.body) || hasUnsafeKeys(req.body)) {
        return sendValidationError(
          res,
          400,
          AI_VALIDATION_ERRORS.INVALID_REQUEST,
          'The AI request body must be a valid JSON object.',
        );
      }

      return next();
    },
  ];
}

/* ============================================================================
 * 23. DEFAULT EXPORT
 * ============================================================================
 */

const aiValidationMiddleware = Object.freeze({
  AI_VALIDATION_VERSION,
  AI_VALIDATION_ERRORS,
  AI_VALIDATION_DEFAULTS,

  validateAIValidationConfig,

  aiRequireJson,
  createAIBodySizeValidator,

  validateAIPrompt,
  aiValidatePrompt,

  validateAIMessages,
  aiValidateMessages,

  validateAIModel,
  aiValidateModel,

  validateAIGenerationParameters,
  aiValidateGenerationParameters,

  validateAIMetadata,

  validateAIFileMetadata,
  aiValidateFile,

  validateAIToolArguments,

  validateAIConversationId,
  aiValidateConversationId,

  createAIRequestFingerprint,
  aiValidateRequest,
});

export default aiValidationMiddleware;
