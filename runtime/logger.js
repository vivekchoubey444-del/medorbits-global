'use strict';

/**
 * MedOrbits Global
 * Runtime: logger.js
 * Version: 3.2.2
 *
 * Structured application logging.
 */

const LOG_LEVELS = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
});

const SENSITIVE_KEYS = [
  'password',
  'token',
  'secret',
  'authorization',
  'cookie',
  'credential',
  'apikey',
];

function sanitize(value, depth = 0) {
  if (depth > 5) return '[MaxDepth]';

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      code: value.code,
    };
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitize(item, depth + 1));
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        SENSITIVE_KEYS.some((sensitive) =>
          key.toLowerCase().includes(sensitive)
        )
          ? '[REDACTED]'
          : sanitize(item, depth + 1),
      ])
    );
  }

  if (typeof value === 'string') {
    return value.replace(/[\r\n]+/g, ' ').slice(0, 2000);
  }

  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    value === null
  ) {
    return value;
  }

  return String(value);
}

function createLogger(options = {}) {
  const environment = options.environment || process.env.NODE_ENV || 'development';
  const configuredLevel = options.level || process.env.LOG_LEVEL || 'info';
  const threshold = LOG_LEVELS[configuredLevel] ?? LOG_LEVELS.info;

  function write(level, message, metadata = {}) {
    if (LOG_LEVELS[level] < threshold) return;

    const entry = {
      timestamp: new Date().toISOString(),
      level,
      service: options.service || 'medorbits',
      environment,
      message: sanitize(message),
      ...(metadata && typeof metadata === 'object'
        ? sanitize(metadata)
        : {}),
    };

    const output = JSON.stringify(entry);

    if (level === 'error') {
      console.error(output);
    } else if (level === 'warn') {
      console.warn(output);
    } else {
      console.log(output);
    }
  }

  return Object.freeze({
    debug: (message, metadata) => write('debug', message, metadata),
    info: (message, metadata) => write('info', message, metadata),
    warn: (message, metadata) => write('warn', message, metadata),
    error: (message, metadata) => write('error', message, metadata),
  });
}

const logger = createLogger();

module.exports = {
  LOG_LEVELS,
  createLogger,
  sanitize,
  logger,
  ...logger,
};
