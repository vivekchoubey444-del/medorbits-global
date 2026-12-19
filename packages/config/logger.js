'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /packages/config/logger.js
 * Version: 1.0.0
 * Runtime: Node.js >= 20
 *
 * PURPOSE
 *   - Centralized application logging.
 *   - Structured JSON logging for production.
 *   - Readable console logging for development.
 *   - Automatic sensitive-data redaction.
 *   - Request correlation and child loggers.
 *   - Error serialization and stack trace support.
 *
 * DEPENDENCIES
 *   Node.js built-in modules only.
 * =============================================================================
 */

import { randomUUID } from 'node:crypto';
import process from 'node:process';

import {
  LOG_LEVELS,
  SUPPORTED_LOG_LEVELS,
  LOG_FORMATS,
  LOGGING_DEFAULTS,
  SENSITIVE_LOG_FIELDS
} from './constants.js';

// =============================================================================
// CONFIGURATION
// =============================================================================

const DEFAULT_LEVEL = String(
  process.env.LOG_LEVEL ||
  LOGGING_DEFAULTS.level ||
  'info'
).toLowerCase();

const DEFAULT_FORMAT = String(
  process.env.LOG_FORMAT ||
  LOGGING_DEFAULTS.format ||
  'json'
).toLowerCase();

const LEVEL_PRIORITY = Object.freeze({
  fatal: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
  trace: 5,
  silent: Infinity
});

const LEVEL_ALIASES = Object.freeze({
  warning: 'warn',
  verbose: 'debug'
});

const REDACTED_VALUE = '[REDACTED]';

const MAX_DEPTH = 10;
const MAX_STRING_LENGTH = 20000;
const MAX_ARRAY_ITEMS = 100;
const MAX_OBJECT_KEYS = 100;

// =============================================================================
// HELPERS
// =============================================================================

function normalizeLevel(level) {
  const normalized = LEVEL_ALIASES[
    String(level || '').toLowerCase()
  ] || String(level || '').toLowerCase();

  if (
    normalized === 'silent' ||
    Object.hasOwn(LEVEL_PRIORITY, normalized)
  ) {
    return normalized;
  }

  throw new TypeError(
    `Invalid log level: ${level}`
  );
}

function normalizeFormat(format) {
  const normalized = String(format || '').toLowerCase();

  if (['json', 'pretty'].includes(normalized)) {
    return normalized;
  }

  throw new TypeError(
    `Invalid log format: ${format}`
  );
}

function normalizeFieldName(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[-\s]/g, '_')
    .toLowerCase();
}

const SENSITIVE_FIELDS = new Set([
  'password',
  'passwd',
  'pwd',
  'secret',
  'client_secret',
  'access_token',
  'refresh_token',
  'token',
  'authorization',
  'cookie',
  'set_cookie',
  'session',
  'session_id',
  'api_key',
  'apikey',
  'private_key',
  'database_url',
  'connection_string',
  'credit_card',
  'card_number',
  'cvv',
  'otp',
  'pin',
  ...(Array.isArray(SENSITIVE_LOG_FIELDS)
    ? SENSITIVE_LOG_FIELDS.map(normalizeFieldName)
    : [])
]);

function isSensitiveField(key) {
  const normalized = normalizeFieldName(key);

  if (SENSITIVE_FIELDS.has(normalized)) {
    return true;
  }

  return /(^|_)(password|passwd|secret|token|api_key|authorization|cookie|private_key|cvv|otp)(_|$)/i
    .test(normalized);
}

function truncateString(value) {
  if (value.length <= MAX_STRING_LENGTH) {
    return value;
  }

  return `${value.slice(0, MAX_STRING_LENGTH)}...[truncated]`;
}

function serializeError(error, seen = new WeakSet()) {
  if (!(error instanceof Error)) {
    return sanitizeValue(error, seen, 0);
  }

  if (seen.has(error)) {
    return '[Circular Error]';
  }

  seen.add(error);

  const result = {
    name: error.name,
    message: error.message
  };

  if (error.code) {
    result.code = error.code;
  }

  if (error.stack) {
    result.stack = error.stack;
  }

  if (error.cause !== undefined) {
    result.cause = serializeError(error.cause, seen);
  }

  for (const key of Object.keys(error)) {
    if (
      ['name', 'message', 'stack', 'cause'].includes(key)
    ) {
      continue;
    }

    result[key] = isSensitiveField(key)
      ? REDACTED_VALUE
      : sanitizeValue(error[key], seen, 1);
  }

  return result;
}

function sanitizeValue(value, seen = new WeakSet(), depth = 0) {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    return truncateString(value);
  }

  if (
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (typeof value === 'function') {
    return `[Function: ${value.name || 'anonymous'}]`;
  }

  if (typeof value === 'symbol') {
    return value.toString();
  }

  if (value instanceof Error) {
    return serializeError(value, seen);
  }

  if (depth >= MAX_DEPTH) {
    return '[Max Depth Reached]';
  }

  if (seen.has(value)) {
    return '[Circular]';
  }

  seen.add(value);

  if (Array.isArray(value)) {
    return value
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item) => sanitizeValue(item, seen, depth + 1));
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value.toISOString();
  }

  if (value instanceof URL) {
    const safeUrl = new URL(value.toString());

    if (safeUrl.username) {
      safeUrl.username = REDACTED_VALUE;
    }

    if (safeUrl.password) {
      safeUrl.password = REDACTED_VALUE;
    }

    for (const key of [...safeUrl.searchParams.keys()]) {
      if (isSensitiveField(key)) {
        safeUrl.searchParams.set(key, REDACTED_VALUE);
      }
    }

    return safeUrl.toString();
  }

  if (value instanceof Map) {
    const result = {};

    for (const [key, item] of value.entries()) {
      const field = String(key);

      result[field] = isSensitiveField(field)
        ? REDACTED_VALUE
        : sanitizeValue(item, seen, depth + 1);
    }

    return result;
  }

  if (value instanceof Set) {
    return [...value].map((item) =>
      sanitizeValue(item, seen, depth + 1)
    );
  }

  const result = {};

  for (
    const key of Object.keys(value).slice(0, MAX_OBJECT_KEYS)
  ) {
    result[key] = isSensitiveField(key)
      ? REDACTED_VALUE
      : sanitizeValue(value[key], seen, depth + 1);
  }

  return result;
}

function normalizeArguments(args) {
  if (args.length === 0) {
    return {
      message: '',
      context: {}
    };
  }

  if (args.length === 1) {
    const value = args[0];

    if (value instanceof Error) {
      return {
        message: value.message,
        context: {
          error: value
        }
      };
    }

    if (value && typeof value === 'object') {
      return {
        message: '',
        context: value
      };
    }

    return {
      message: String(value),
      context: {}
    };
  }

  const [first, second] = args;

  if (first instanceof Error) {
    return {
      message: String(second || first.message),
      context: {
        error: first
      }
    };
  }

  if (first && typeof first === 'object') {
    return {
      message: String(second || ''),
      context: first
    };
  }

  if (second instanceof Error) {
    return {
      message: String(first),
      context: {
        error: second
      }
    };
  }

  if (second && typeof second === 'object') {
    return {
      message: String(first),
      context: second
    };
  }

  return {
    message: String(first),
    context: {
      value: second
    }
  };
}

// =============================================================================
// OUTPUT FORMATTERS
// =============================================================================

function formatJson(entry) {
  return JSON.stringify(entry);
}

function formatPretty(entry) {
  const timestamp = entry.timestamp;
  const level = entry.level.toUpperCase().padEnd(5);
  const scope = entry.scope ? ` [${entry.scope}]` : '';
  const requestId = entry.requestId
    ? ` [request:${entry.requestId}]`
    : '';

  const context = { ...entry };

  delete context.timestamp;
  delete context.level;
  delete context.scope;
  delete context.requestId;
  delete context.message;
  delete context.application;

  const contextText = Object.keys(context).length
    ? ` ${JSON.stringify(context)}`
    : '';

  return `${timestamp} ${level}${scope}${requestId} ${entry.message}${contextText}`;
}

// =============================================================================
// LOGGER FACTORY
// =============================================================================

export function createLogger(options = {}) {
  let currentLevel = normalizeLevel(
    options.level || DEFAULT_LEVEL
  );

  const format = normalizeFormat(
    options.format || DEFAULT_FORMAT
  );

  const scope = options.scope || 'MedOrbits';
  const baseContext = options.context || {};

  const application = options.application ||
    'MedOrbits Global';

  const output = options.output || process.stdout;
  const errorOutput = options.errorOutput || process.stderr;

  const colorize = options.colorize ??
    (format === 'pretty' && process.stdout.isTTY === true);

  const colors = {
    fatal: '\x1b[35m',
    error: '\x1b[31m',
    warn: '\x1b[33m',
    info: '\x1b[32m',
    debug: '\x1b[36m',
    trace: '\x1b[90m',
    reset: '\x1b[0m'
  };

  function write(level, args) {
    if (level === 'silent') {
      return;
    }

    if (
      LEVEL_PRIORITY[level] >
      LEVEL_PRIORITY[currentLevel]
    ) {
      return;
    }

    const { message, context } = normalizeArguments(args);

    const timestamp = new Date().toISOString();

    const safeContext = sanitizeValue({
      ...baseContext,
      ...context
    });

    const entry = {
      timestamp,
      level,
      application,
      scope,
      ...safeContext,
      message
    };

    const line = format === 'json'
      ? formatJson(entry)
      : formatPretty(entry);

    const stream = ['fatal', 'error'].includes(level)
      ? errorOutput
      : output;

    if (format === 'pretty' && colorize) {
      stream.write(
        `${colors[level] || ''}${line}${colors.reset}\n`
      );
    } else {
      stream.write(`${line}\n`);
    }
  }

  function createLevelMethod(level) {
    return (...args) => write(level, args);
  }

  const logger = {
    fatal: createLevelMethod('fatal'),
    error: createLevelMethod('error'),
    warn: createLevelMethod('warn'),
    info: createLevelMethod('info'),
    debug: createLevelMethod('debug'),
    trace: createLevelMethod('trace'),

    /**
     * Create a child logger with inherited context.
     */
    child(childContext = {}, childOptions = {}) {
      return createLogger({
        ...options,
        ...childOptions,
        scope: childOptions.scope || scope,
        level: childOptions.level || currentLevel,
        format: childOptions.format || format,
        context: {
          ...baseContext,
          ...childContext
        },
        output,
        errorOutput
      });
    },

    /**
     * Create a request-scoped logger.
     */
    withRequest(requestId = randomUUID(), context = {}) {
      return this.child({
        requestId,
        ...context
      }, {
        scope: `${scope}:request`
      });
    },

    /**
     * Change the current logger's threshold.
     */
    setLevel(level) {
      currentLevel = normalizeLevel(level);
      return this;
    },

    getLevel() {
      return currentLevel;
    },

    isLevelEnabled(level) {
      const normalized = normalizeLevel(level);

      return (
        normalized !== 'silent' &&
        LEVEL_PRIORITY[normalized] <=
          LEVEL_PRIORITY[currentLevel]
      );
    },

    /**
     * Flush is a no-op for synchronous stream writes.
     */
    async flush() {
      return undefined;
    },

    /**
     * Expose a sanitized context snapshot.
     */
    getContext() {
      return sanitizeValue(baseContext);
    }
  };

  return Object.freeze(logger);
}

// =============================================================================
// APPLICATION LOGGER
// =============================================================================

export const logger = createLogger({
  level: DEFAULT_LEVEL,
  format: DEFAULT_FORMAT,
  scope: 'MedOrbits',
  application: 'MedOrbits Global'
});

// =============================================================================
// NAMED LOGGERS
// =============================================================================

export function createRequestLogger(requestId, context = {}) {
  return logger.withRequest(requestId, context);
}

export function createScopedLogger(scope, context = {}) {
  return logger.child(context, { scope });
}

// =============================================================================
// ENVIRONMENT-SPECIFIC LOGGING
// =============================================================================

export function configureLogger(options = {}) {
  const level = options.level || process.env.LOG_LEVEL;
  const format = options.format || process.env.LOG_FORMAT;

  if (level) {
    logger.setLevel(level);
  }

  return createLogger({
    level: level || logger.getLevel(),
    format: format || DEFAULT_FORMAT,
    scope: options.scope || 'MedOrbits',
    context: options.context || {},
    application: options.application || 'MedOrbits Global'
  });
}

// =============================================================================
// EXPORTS
// =============================================================================

export {
  LOG_LEVELS,
  SUPPORTED_LOG_LEVELS,
  LOG_FORMATS,
  LOGGING_DEFAULTS,
  SENSITIVE_LOG_FIELDS,
  normalizeLevel,
  normalizeFormat,
  sanitizeValue
};

export default logger;
