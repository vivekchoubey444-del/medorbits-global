'use strict';

/**
 * MedOrbits Global -- Monitoring Logger
 * File: /monitoring/logger.js
 * Version: 3.2.2
 *
 * Features:
 * - Structured JSON logging.
 * - Severity filtering.
 * - Child loggers with inherited context.
 * - Request/correlation ID support through AsyncLocalStorage.
 * - Sensitive-field redaction.
 * - Safe serialization of Errors, circular references and BigInt.
 * - Configurable output stream and custom log transports.
 * - No external dependencies.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

import { getMonitoringConfig } from './config.js';

export const LOGGER_VERSION = '3.2.2';

export const LOG_LEVELS = Object.freeze({
  TRACE: 'trace',
  DEBUG: 'debug',
  INFO: 'info',
  WARN: 'warn',
  ERROR: 'error',
  FATAL: 'fatal',
  SILENT: 'silent',
});

export const LOG_LEVEL_VALUES = Object.freeze({
  trace: 10,
  debug: 20,
  info: 30,
  warn: 40,
  error: 50,
  fatal: 60,
  silent: 100,
});

export const LOGGER_DEFAULTS = Object.freeze({
  enabled: true,
  level: 'info',
  format: 'json',
  includeTimestamp: true,
  includeHostname: true,
  includePid: true,
  includeEnvironment: true,
  redactSensitiveData: true,
  maxDepth: 8,
  maxArrayLength: 100,
  maxStringLength: 10000,
  redactFields: Object.freeze([
    'password',
    'passwd',
    'secret',
    'token',
    'accessToken',
    'refreshToken',
    'apiKey',
    'authorization',
    'cookie',
    'set-cookie',
    'session',
    'sessionId',
    'clientSecret',
    'privateKey',
    'creditCard',
    'cardNumber',
    'cvv',
    'otp',
  ]),
});

const REDACTED = '[REDACTED]';
const CIRCULAR = '[Circular]';
const MAX_BUFFER_LENGTH = 10000;

const contextStorage = new AsyncLocalStorage();

let loggerInstance = null;

/**
 * Normalize a log level.
 */
function normalizeLevel(level, fallback = 'info') {
  const normalized = String(level || fallback).toLowerCase();

  return Object.hasOwn(LOG_LEVEL_VALUES, normalized)
    ? normalized
    : fallback;
}

/**
 * Safely retrieve monitoring logging configuration.
 */
function getLoggerConfig(overrides = {}) {
  let configured = {};

  try {
    const monitoring = getMonitoringConfig();
    configured = monitoring?.logging || {};
  } catch {
    configured = {};
  }

  return {
    ...LOGGER_DEFAULTS,
    ...configured,
    ...overrides,
    level: normalizeLevel(
      overrides.level ?? configured.level,
      LOGGER_DEFAULTS.level,
    ),
    redactFields: [
      ...new Set([
        ...LOGGER_DEFAULTS.redactFields,
        ...(Array.isArray(configured.redactFields)
          ? configured.redactFields
          : []),
        ...(Array.isArray(overrides.redactFields)
          ? overrides.redactFields
          : []),
      ]),
    ],
  };
}

/**
 * Check whether an object key should be redacted.
 */
function shouldRedact(key, fields) {
  const normalized = String(key).toLowerCase().replace(/[-_\s]/g, '');

  return fields.some((field) => {
    const candidate = String(field).toLowerCase().replace(/[-_\s]/g, '');

    return normalized === candidate ||
      normalized.includes(candidate);
  });
}

/**
 * Convert arbitrary values into JSON-safe data.
 */
function serializeValue(value, options = {}, state = {}) {
  const {
    maxDepth = LOGGER_DEFAULTS.maxDepth,
    maxArrayLength = LOGGER_DEFAULTS.maxArrayLength,
    maxStringLength = LOGGER_DEFAULTS.maxStringLength,
    redactSensitiveData = true,
    redactFields = LOGGER_DEFAULTS.redactFields,
  } = options;

  const depth = state.depth || 0;
  const seen = state.seen || new WeakSet();

  if (value === null || value === undefined) {
    return value ?? null;
  }

  if (typeof value === 'string') {
    return value.length > maxStringLength
      ? `${value.slice(0, maxStringLength)}...[truncated]`
      : value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (typeof value === 'symbol') {
    return value.toString();
  }

  if (typeof value === 'function') {
    return `[Function: ${value.name || 'anonymous'}]`;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? 'Invalid Date'
      : value.toISOString();
  }

  if (value instanceof Error) {
    return serializeError(value, options, state);
  }

  if (Buffer.isBuffer(value)) {
    return {
      type: 'Buffer',
      length: value.length,
    };
  }

  if (depth >= maxDepth) {
    return '[Maximum depth reached]';
  }

  if (seen.has(value)) {
    return CIRCULAR;
  }

  seen.add(value);

  const nextState = {
    seen,
    depth: depth + 1,
  };

  if (Array.isArray(value)) {
    return value
      .slice(0, maxArrayLength)
      .map((item) => serializeValue(item, options, nextState));
  }

  const output = {};

  for (const [key, item] of Object.entries(value)) {
    if (
      redactSensitiveData &&
      shouldRedact(key, redactFields)
    ) {
      output[key] = REDACTED;
      continue;
    }

    try {
      output[key] = serializeValue(item, options, nextState);
    } catch {
      output[key] = '[Serialization error]';
    }
  }

  return output;
}

/**
 * Normalize an Error into a structured object.
 */
function serializeError(error, options = {}, state = {}) {
  const result = {
    name: error.name || 'Error',
    message: error.message || 'Unknown error',
  };

  if (error.code) {
    result.code = error.code;
  }

  if (error.statusCode) {
    result.statusCode = error.statusCode;
  }

  if (error.stack) {
    result.stack = String(error.stack).slice(0, MAX_BUFFER_LENGTH);
  }

  if (error.cause) {
    result.cause = serializeValue(
      error.cause,
      options,
      state,
    );
  }

  return result;
}

/**
 * Build a structured log record.
 */
function createLogRecord(level, message, metadata, context, config) {
  const record = {
    level,
    message: message instanceof Error
      ? message.message
      : String(message ?? ''),
  };

  if (config.includeTimestamp) {
    record.timestamp = new Date().toISOString();
  }

  record.service = config.service || 'medorbits-global';

  if (config.includeEnvironment && config.environment) {
    record.environment = config.environment;
  }

  if (config.includeHostname) {
    record.hostname = process.env.HOSTNAME || undefined;
  }

  if (config.includePid) {
    record.pid = process.pid;
  }

  if (context?.correlationId) {
    record.correlationId = context.correlationId;
  }

  if (context?.requestId) {
    record.requestId = context.requestId;
  }

  if (context?.userId) {
    record.userId = context.userId;
  }

  if (message instanceof Error) {
    record.error = serializeError(message, config);
  }

  if (metadata instanceof Error) {
    record.error = serializeError(metadata, config);
  } else if (
    metadata &&
    typeof metadata === 'object' &&
    !Array.isArray(metadata)
  ) {
    Object.assign(
      record,
      serializeValue(metadata, config),
    );
  } else if (metadata !== undefined) {
    record.data = serializeValue(metadata, config);
  }

  return record;
}

/**
 * Write a record to the configured output stream.
 */
function defaultTransport(record) {
  const line = `${JSON.stringify(record)}\n`;

  const stream =
    LOG_LEVEL_VALUES[record.level] >= LOG_LEVEL_VALUES.error
      ? process.stderr
      : process.stdout;

  try {
    stream.write(line);
  } catch {
    // Logging must not crash the application.
  }
}

/**
 * Logger class.
 */
export class Logger {
  constructor(options = {}) {
    this.config = getLoggerConfig(options);
    this.context = Object.freeze({
      ...(options.context || {}),
    });

    this.transport = options.transport || defaultTransport;
    this.transports = Array.isArray(options.transports)
      ? [...options.transports]
      : [];
  }

  /**
   * Determine whether a level should be emitted.
   */
  isLevelEnabled(level) {
    if (!this.config.enabled) {
      return false;
    }

    const normalized = normalizeLevel(level);

    return (
      LOG_LEVEL_VALUES[normalized] >=
      LOG_LEVEL_VALUES[this.config.level]
    );
  }

  /**
   * Emit a structured log record.
   */
  log(level, message, metadata) {
    const normalized = normalizeLevel(level);

    if (!this.isLevelEnabled(normalized)) {
      return false;
    }

    const activeContext = contextStorage.getStore() || {};

    const context = {
      ...this.context,
      ...activeContext,
    };

    const record = createLogRecord(
      normalized,
      message,
      metadata,
      context,
      this.config,
    );

    try {
      this.transport(record);
    } catch {
      // A failed transport must not interrupt application execution.
    }

    for (const transport of this.transports) {
      try {
        transport(record);
      } catch {
        // Continue with remaining transports.
      }
    }

    return true;
  }

  trace(message, metadata) {
    return this.log(LOG_LEVELS.TRACE, message, metadata);
  }

  debug(message, metadata) {
    return this.log(LOG_LEVELS.DEBUG, message, metadata);
  }

  info(message, metadata) {
    return this.log(LOG_LEVELS.INFO, message, metadata);
  }

  warn(message, metadata) {
    return this.log(LOG_LEVELS.WARN, message, metadata);
  }

  error(message, metadata) {
    return this.log(LOG_LEVELS.ERROR, message, metadata);
  }

  fatal(message, metadata) {
    return this.log(LOG_LEVELS.FATAL, message, metadata);
  }

  /**
   * Create a child logger with inherited context.
   */
  child(context = {}) {
    return new Logger({
      ...this.config,
      context: {
        ...this.context,
        ...context,
      },
      transport: this.transport,
      transports: this.transports,
    });
  }

  /**
   * Execute a callback with request-scoped logging context.
   */
  withContext(context, callback) {
    if (!context || typeof context !== 'object') {
      throw new TypeError('Logging context must be an object.');
    }

    if (typeof callback !== 'function') {
      throw new TypeError('Logging callback must be a function.');
    }

    const current = contextStorage.getStore() || {};

    return contextStorage.run(
      {
        ...current,
        ...context,
      },
      callback,
    );
  }

  /**
   * Run a callback with a generated correlation ID.
   */
  withCorrelationId(callback, correlationId = randomUUID()) {
    return this.withContext(
      { correlationId },
      callback,
    );
  }

  /**
   * Return a safe logger configuration.
   */
  getConfig() {
    return Object.freeze({
      enabled: this.config.enabled,
      level: this.config.level,
      format: this.config.format,
      service: this.config.service,
      environment: this.config.environment,
      redactSensitiveData: this.config.redactSensitiveData,
    });
  }

  /**
   * Add a custom transport.
   */
  addTransport(transport) {
    if (typeof transport !== 'function') {
      throw new TypeError('Transport must be a function.');
    }

    this.transports.push(transport);
    return this;
  }

  /**
   * Remove all custom transports.
   */
  clearTransports() {
    this.transports.length = 0;
    return this;
  }

  /**
   * Update the active logging threshold.
   */
  setLevel(level) {
    const normalized = normalizeLevel(level, '');

    if (!normalized) {
      throw new TypeError(`Invalid log level: ${level}`);
    }

    this.config = {
      ...this.config,
      level: normalized,
    };

    return this;
  }
}

/**
 * Create an independent logger instance.
 */
export function createLogger(options = {}) {
  return new Logger(options);
}

/**
 * Get the application-wide logger singleton.
 */
export function getLogger(options = {}) {
  if (!loggerInstance) {
    loggerInstance = createLogger(options);
  }

  return loggerInstance;
}

/**
 * Replace the application-wide logger.
 */
export function setLogger(logger) {
  if (!(logger instanceof Logger)) {
    throw new TypeError('Expected an instance of Logger.');
  }

  loggerInstance = logger;
  return loggerInstance;
}

/**
 * Execute code inside request-scoped logging context.
 */
export function withLogContext(context, callback) {
  return getLogger().withContext(context, callback);
}

/**
 * Execute code with a correlation ID.
 */
export function withCorrelationId(callback, correlationId) {
  return getLogger().withCorrelationId(
    callback,
    correlationId,
  );
}

/**
 * Convenience logging functions.
 */
export function logTrace(message, metadata) {
  return getLogger().trace(message, metadata);
}

export function logDebug(message, metadata) {
  return getLogger().debug(message, metadata);
}

export function logInfo(message, metadata) {
  return getLogger().info(message, metadata);
}

export function logWarn(message, metadata) {
  return getLogger().warn(message, metadata);
}

export function logError(message, metadata) {
  return getLogger().error(message, metadata);
}

export function logFatal(message, metadata) {
  return getLogger().fatal(message, metadata);
}

/**
 * Reset the singleton.
 * Intended for tests and controlled application reinitialization.
 */
export function resetLogger() {
  loggerInstance = null;
}

/**
 * Create a safe logger status snapshot.
 */
export function getLoggerStatus() {
  const logger = getLogger();

  return Object.freeze({
    version: LOGGER_VERSION,
    enabled: logger.config.enabled,
    level: logger.config.level,
    format: logger.config.format,
    transportCount: logger.transports.length + 1,
  });
}

export default getLogger;
