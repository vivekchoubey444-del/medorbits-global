/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/config/logger.config.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - Centralized application logging.
 *   - Environment-aware log levels.
 *   - Structured log formatting.
 *   - Sensitive-data redaction.
 *   - Optional remote error reporting.
 *
 * SECURITY
 *   - Never log passwords, tokens, cookies or personal documents.
 *   - Never expose backend secrets.
 *   - Client-side logs are diagnostic, not security audit records.
 * =============================================================================
 */

import {
  IS_DEVELOPMENT,
  IS_TEST,
  IS_PRODUCTION,
} from './environment.config.js';

/* ---------------------------------------------------------------------------
 * Logger identity
 * ------------------------------------------------------------------------- */

export const LOGGER_IDENTITY = Object.freeze({
  name: 'MedOrbits Global Logger',
  version: '3.2.2',
  platform: 'browser',
  service: 'frontend',
});

/* ---------------------------------------------------------------------------
 * Log levels
 * ------------------------------------------------------------------------- */

export const LOG_LEVELS = Object.freeze({
  TRACE: 0,
  DEBUG: 1,
  INFO: 2,
  WARN: 3,
  ERROR: 4,
  FATAL: 5,
  SILENT: 6,
});

export const LOG_LEVEL_NAMES = Object.freeze(
  Object.fromEntries(
    Object.entries(LOG_LEVELS).map(([name, value]) => [
      value,
      name,
    ])
  )
);

/* ---------------------------------------------------------------------------
 * Environment-specific logging policy
 * ------------------------------------------------------------------------- */

const DEFAULT_LOG_LEVEL = IS_TEST
  ? LOG_LEVELS.ERROR
  : IS_PRODUCTION
    ? LOG_LEVELS.WARN
    : LOG_LEVELS.DEBUG;

const configuredLevel = String(
  import.meta.env?.VITE_LOG_LEVEL ?? ''
).trim().toUpperCase();

export const ACTIVE_LOG_LEVEL = Object.hasOwn(
  LOG_LEVELS,
  configuredLevel
)
  ? LOG_LEVELS[configuredLevel]
  : DEFAULT_LOG_LEVEL;

export const LOGGER_ENVIRONMENT_CONFIG = Object.freeze({
  development: Object.freeze({
    enabled: true,
    level: LOG_LEVELS.DEBUG,
    consoleOutput: true,
    remoteReporting: false,
  }),

  test: Object.freeze({
    enabled: true,
    level: LOG_LEVELS.ERROR,
    consoleOutput: false,
    remoteReporting: false,
  }),

  staging: Object.freeze({
    enabled: true,
    level: LOG_LEVELS.INFO,
    consoleOutput: true,
    remoteReporting: true,
  }),

  production: Object.freeze({
    enabled: true,
    level: LOG_LEVELS.WARN,
    consoleOutput: false,
    remoteReporting: true,
  }),
});

export const ACTIVE_LOGGER_PROFILE = IS_DEVELOPMENT
  ? LOGGER_ENVIRONMENT_CONFIG.development
  : IS_TEST
    ? LOGGER_ENVIRONMENT_CONFIG.test
    : IS_PRODUCTION
      ? LOGGER_ENVIRONMENT_CONFIG.production
      : LOGGER_ENVIRONMENT_CONFIG.staging;

/* ---------------------------------------------------------------------------
 * Logger runtime settings
 * ------------------------------------------------------------------------- */

export const LOGGER_CONFIG = Object.freeze({
  enabled: ACTIVE_LOGGER_PROFILE.enabled,

  level: ACTIVE_LOG_LEVEL,

  consoleOutput: ACTIVE_LOGGER_PROFILE.consoleOutput,

  remoteReporting: ACTIVE_LOGGER_PROFILE.remoteReporting,

  includeTimestamp: true,
  includeEnvironment: true,
  includeApplicationName: true,

  useStructuredOutput: true,

  captureUnhandledErrors: true,
  captureUnhandledRejections: true,

  maxMessageLength: 10000,
  maxContextDepth: 5,
  maxArrayLength: 50,

  bufferSize: 100,
  flushInterval: 10000,

  remoteEndpoint:
    import.meta.env?.VITE_LOGGING_ENDPOINT || '/api/logs',
});

/* ---------------------------------------------------------------------------
 * Sensitive-data redaction
 * ------------------------------------------------------------------------- */

export const LOGGER_REDACTED_KEYS = Object.freeze([
  'password',
  'passwd',
  'secret',
  'token',
  'access_token',
  'refresh_token',
  'authorization',
  'cookie',
  'set-cookie',
  'api_key',
  'apikey',
  'client_secret',
  'private_key',
  'database_url',
  'connection_string',
  'credit_card',
  'card_number',
  'cvv',
  'otp',
  'verification_code',
]);

const REDACTED_VALUE = '[REDACTED]';

const normalizeKey = (key) =>
  String(key).replace(/[-\s]/g, '_').toLowerCase();

const isSensitiveKey = (key) => {
  const normalized = normalizeKey(key);

  return LOGGER_REDACTED_KEYS.some((sensitiveKey) => {
    const target = normalizeKey(sensitiveKey);

    return (
      normalized === target ||
      normalized.endsWith(`_${target}`)
    );
  });
};

const redactString = (value) =>
  value
    .replace(
      /\b(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi,
      `$1${REDACTED_VALUE}`
    )
    .replace(
      /\b(password|passwd|access_token|refresh_token|api_key|client_secret|authorization)\s*[:=]\s*["']?[^"',\s}]+/gi,
      `$1=${REDACTED_VALUE}`
    );

export const redactSensitiveData = (
  value,
  depth = 0,
  seen = new WeakSet()
) => {
  if (depth > LOGGER_CONFIG.maxContextDepth) {
    return '[MAX_DEPTH]';
  }

  if (typeof value === 'string') {
    return redactString(
      value.slice(0, LOGGER_CONFIG.maxMessageLength)
    );
  }

  if (
    value === null ||
    typeof value !== 'object'
  ) {
    return value;
  }

  if (seen.has(value)) {
    return '[CIRCULAR]';
  }

  seen.add(value);

  if (Array.isArray(value)) {
    return value
      .slice(0, LOGGER_CONFIG.maxArrayLength)
      .map((item) =>
        redactSensitiveData(item, depth + 1, seen)
      );
  }

  const sanitized = {};

  for (const [key, item] of Object.entries(value)) {
    if (isSensitiveKey(key)) {
      sanitized[key] = REDACTED_VALUE;
      continue;
    }

    sanitized[key] = redactSensitiveData(
      item,
      depth + 1,
      seen
    );
  }

  return sanitized;
};

/* ---------------------------------------------------------------------------
 * Log formatting
 * ------------------------------------------------------------------------- */

export const createLogEntry = (
  level,
  message,
  context = {}
) => {
  const numericLevel =
    typeof level === 'number'
      ? level
      : LOG_LEVELS[String(level).toUpperCase()];

  if (
    !Number.isInteger(numericLevel) ||
    numericLevel < LOG_LEVELS.TRACE ||
    numericLevel > LOG_LEVELS.FATAL
  ) {
    throw new TypeError(`Invalid log level: ${level}`);
  }

  const safeMessage = redactSensitiveData(
    typeof message === 'string'
      ? message
      : String(message ?? '')
  );

  return Object.freeze({
    timestamp: new Date().toISOString(),
    application: LOGGER_IDENTITY.name,
    version: LOGGER_IDENTITY.version,
    environment: import.meta.env?.MODE ?? 'production',
    level: LOG_LEVEL_NAMES[numericLevel],
    message: safeMessage,
    context: redactSensitiveData(context),
  });
};

/* ---------------------------------------------------------------------------
 * Console output
 * ------------------------------------------------------------------------- */

const CONSOLE_METHODS = Object.freeze({
  [LOG_LEVELS.TRACE]: 'debug',
  [LOG_LEVELS.DEBUG]: 'debug',
  [LOG_LEVELS.INFO]: 'info',
  [LOG_LEVELS.WARN]: 'warn',
  [LOG_LEVELS.ERROR]: 'error',
  [LOG_LEVELS.FATAL]: 'error',
});

const writeConsole = (entry, numericLevel) => {
  if (!LOGGER_CONFIG.consoleOutput) return;

  const method = CONSOLE_METHODS[numericLevel] || 'log';

  const output = console[method] || console.log;

  output.call(
    console,
    `[${entry.level}] ${entry.timestamp} ${entry.message}`,
    entry.context
  );
};

/* ---------------------------------------------------------------------------
 * In-memory log buffer
 * ------------------------------------------------------------------------- */

const logBuffer = [];

export const getLogBuffer = () =>
  logBuffer.map((entry) => ({ ...entry }));

export const clearLogBuffer = () => {
  logBuffer.length = 0;
};

const storeLogEntry = (entry) => {
  if (LOGGER_CONFIG.bufferSize <= 0) return;

  logBuffer.push(entry);

  while (logBuffer.length > LOGGER_CONFIG.bufferSize) {
    logBuffer.shift();
  }
};

/* ---------------------------------------------------------------------------
 * Remote error reporting
 *
 * No automatic network request is made here.
 * Use flushLogs() explicitly when remote reporting is configured.
 * ------------------------------------------------------------------------- */

let flushInProgress = false;

export const flushLogs = async () => {
  if (
    !LOGGER_CONFIG.remoteReporting ||
    !LOGGER_CONFIG.remoteEndpoint ||
    logBuffer.length === 0 ||
    flushInProgress
  ) {
    return {
      success: false,
      reason: 'Remote logging unavailable or buffer empty.',
    };
  }

  flushInProgress = true;

  const batch = logBuffer.filter(
    (entry) =>
      entry.level === 'ERROR' ||
      entry.level === 'FATAL'
  );

  if (batch.length === 0) {
    flushInProgress = false;

    return {
      success: true,
      sent: 0,
    };
  }

  try {
    const response = await fetch(
      LOGGER_CONFIG.remoteEndpoint,
      {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          source: 'frontend',
          application: LOGGER_IDENTITY.name,
          version: LOGGER_IDENTITY.version,
          entries: batch,
        }),
      }
    );

    if (!response.ok) {
      throw new Error(
        `Log reporting failed with HTTP ${response.status}`
      );
    }

    const sentEntries = new Set(batch);

    for (let index = logBuffer.length - 1; index >= 0; index--) {
      if (sentEntries.has(logBuffer[index])) {
        logBuffer.splice(index, 1);
      }
    }

    return {
      success: true,
      sent: batch.length,
    };
  } catch {
    return {
      success: false,
      reason: 'Remote log reporting failed.',
    };
  } finally {
    flushInProgress = false;
  }
};

/* ---------------------------------------------------------------------------
 * Core logger
 * ------------------------------------------------------------------------- */

const writeLog = (level, message, context = {}) => {
  if (!LOGGER_CONFIG.enabled) return null;

  const numericLevel =
    typeof level === 'number'
      ? level
      : LOG_LEVELS[String(level).toUpperCase()];

  if (
    !Number.isInteger(numericLevel) ||
    numericLevel < ACTIVE_LOG_LEVEL ||
    numericLevel >= LOG_LEVELS.SILENT
  ) {
    return null;
  }

  const entry = createLogEntry(
    numericLevel,
    message,
    context
  );

  storeLogEntry(entry);
  writeConsole(entry, numericLevel);

  return entry;
};

export const logger = Object.freeze({
  trace: (message, context) =>
    writeLog(LOG_LEVELS.TRACE, message, context),

  debug: (message, context) =>
    writeLog(LOG_LEVELS.DEBUG, message, context),

  info: (message, context) =>
    writeLog(LOG_LEVELS.INFO, message, context),

  warn: (message, context) =>
    writeLog(LOG_LEVELS.WARN, message, context),

  error: (message, context) =>
    writeLog(LOG_LEVELS.ERROR, message, context),

  fatal: (message, context) =>
    writeLog(LOG_LEVELS.FATAL, message, context),

  log: writeLog,

  getBuffer: getLogBuffer,
  clearBuffer: clearLogBuffer,
  flush: flushLogs,
});

/* ---------------------------------------------------------------------------
 * Global error handling
 * ------------------------------------------------------------------------- */

export const captureGlobalErrors = () => {
  if (
    typeof window === 'undefined' ||
    !LOGGER_CONFIG.captureUnhandledErrors
  ) {
    return () => {};
  }

  const handleError = (event) => {
    logger.error('Unhandled frontend error', {
      message: event.message,
      filename: event.filename,
      line: event.lineno,
      column: event.colno,
    });
  };

  const handleRejection = (event) => {
    logger.error('Unhandled promise rejection', {
      reason:
        event.reason instanceof Error
          ? {
              name: event.reason.name,
              message: event.reason.message,
            }
          : redactSensitiveData(event.reason),
    });
  };

  window.addEventListener('error', handleError);

  if (LOGGER_CONFIG.captureUnhandledRejections) {
    window.addEventListener(
      'unhandledrejection',
      handleRejection
    );
  }

  return () => {
    window.removeEventListener('error', handleError);

    window.removeEventListener(
      'unhandledrejection',
      handleRejection
    );
  };
};

/* ---------------------------------------------------------------------------
 * Logger validation
 * ------------------------------------------------------------------------- */

export const validateLoggerConfig = () => {
  const errors = [];
  const warnings = [];

  if (
    LOGGER_CONFIG.level < LOG_LEVELS.TRACE ||
    LOGGER_CONFIG.level > LOG_LEVELS.SILENT
  ) {
    errors.push('Invalid logger level.');
  }

  if (LOGGER_CONFIG.bufferSize < 0) {
    errors.push('Logger buffer size cannot be negative.');
  }

  if (
    IS_PRODUCTION &&
    LOGGER_CONFIG.consoleOutput
  ) {
    warnings.push(
      'Console logging is enabled in production.'
    );
  }

  if (
    LOGGER_CONFIG.remoteReporting &&
    !LOGGER_CONFIG.remoteEndpoint
  ) {
    warnings.push(
      'Remote reporting is enabled without an endpoint.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
    warnings: Object.freeze(warnings),
  });
};

/* ---------------------------------------------------------------------------
 * Central logger configuration
 * ------------------------------------------------------------------------- */

export const LOGGER_SETTINGS = Object.freeze({
  identity: LOGGER_IDENTITY,
  levels: LOG_LEVELS,
  levelNames: LOG_LEVEL_NAMES,

  environment: LOGGER_ENVIRONMENT_CONFIG,
  activeProfile: ACTIVE_LOGGER_PROFILE,

  config: LOGGER_CONFIG,
  redactedKeys: LOGGER_REDACTED_KEYS,

  logger,
  createLogEntry,
  redactSensitiveData,

  getLogBuffer,
  clearLogBuffer,
  flushLogs,
  captureGlobalErrors,

  validate: validateLoggerConfig,
});

export default LOGGER_SETTINGS;
