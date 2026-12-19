'use strict';

/**
 * MedOrbits Global
 * Runtime: error-handler.js
 * Version: 3.2.2
 *
 * Centralized runtime error handling.
 */

const SENSITIVE_KEYS = [
  'password',
  'token',
  'secret',
  'authorization',
  'cookie',
  'apiKey',
  'credential',
];

function sanitizeMessage(message) {
  return String(message || 'Internal server error')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 500);
}

function normalizeError(error) {
  if (error instanceof Error) {
    return {
      name: error.name || 'Error',
      message: sanitizeMessage(error.message),
      code: error.code || 'INTERNAL_ERROR',
      statusCode: Number.isInteger(error.statusCode)
        ? error.statusCode
        : 500,
      isOperational: error.isOperational === true,
    };
  }

  return {
    name: 'Error',
    message: 'Internal server error',
    code: 'INTERNAL_ERROR',
    statusCode: 500,
    isOperational: false,
  };
}

function sanitizeMetadata(metadata = {}) {
  if (!metadata || typeof metadata !== 'object') return {};

  return Object.fromEntries(
    Object.entries(metadata).filter(
      ([key]) =>
        !SENSITIVE_KEYS.some((sensitive) =>
          key.toLowerCase().includes(sensitive.toLowerCase())
        )
    )
  );
}

function handleRuntimeError(error, options = {}) {
  const normalized = normalizeError(error);
  const logger = options.logger || console;
  const production = options.production === true;

  const context = sanitizeMetadata(options.context);

  const logPayload = {
    ...context,
    error: normalized.name,
    code: normalized.code,
    message: normalized.message,
  };

  if (normalized.statusCode >= 500) {
    logger.error?.('Runtime error.', logPayload);
  } else {
    logger.warn?.('Runtime warning.', logPayload);
  }

  return {
    success: false,
    statusCode: normalized.statusCode,
    code: normalized.code,
    message:
      production && normalized.statusCode >= 500
        ? 'Internal server error.'
        : normalized.message,
  };
}

function createErrorHandler(options = {}) {
  return function runtimeErrorHandler(error, context = {}) {
    return handleRuntimeError(error, {
      ...options,
      context,
    });
  };
}

module.exports = {
  normalizeError,
  sanitizeMetadata,
  handleRuntimeError,
  createErrorHandler,
};
