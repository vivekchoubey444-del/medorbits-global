
'use strict';

/**
 * MedOrbits Local Agent -- Structured Logger
 * File: /local-agent/src/utils/logger.js
 * Version: 1.1.0
 * Runtime: Node.js 20+
 *
 * Features:
 * - Structured JSON and text logging.
 * - Configurable severity levels.
 * - Recursive secret redaction.
 * - Safe Error serialization.
 * - Child loggers sharing one file writer.
 * - Serialized file writes and rotation.
 * - Symlink-safe log destination checks.
 * - Circular-reference and oversized-field protection.
 * - No external dependencies.
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const LOGGER_VERSION = '1.1.0';

const LEVELS = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  fatal: 50,
  silent: Infinity
});

const DEFAULTS = Object.freeze({
  service: 'medorbits-local-agent',
  level: process.env.MEDORBITS_AGENT_LOG_LEVEL || 'info',
  format: 'json',
  destination: 'console',
  filePath: null,
  maxFileBytes: 5 * 1024 * 1024,
  maxFiles: 5,
  maxDepth: 6,
  maxArrayItems: 50,
  maxStringLength: 4000,
  maxMetadataKeys: 100,
  includeHostname: false,
  includePid: true,
  timestamp: true
});

const SECRET_KEY_PATTERN =
  /(?:password|passwd|secret|token|authorization|cookie|credential|private.?key|api.?key|access.?key|client.?secret|refresh.?token)/i;

const ENV_SECRET_PATTERN =
  /(?:^|[_-])(?:API_KEY|TOKEN|SECRET|PASSWORD|PASSWD|PRIVATE_KEY|CREDENTIALS?)(?:$|[_-])/i;

const SECRET_VALUE_PATTERNS = [
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /\b(?:sk|pk|rk|ghp|github_pat|xox[baprs])_[A-Za-z0-9_-]{12,}\b/gi,
  /\b[A-Za-z0-9_-]{24,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/g
];

const REDACTED = '[REDACTED]';
const OMITTED = '[OMITTED]';

const RESERVED_FIELDS = new Set([
  'timestamp',
  'level',
  'service',
  'message',
  'pid',
  'hostname'
]);

function normalizeLevel(level) {
  const normalized = String(level || 'info').toLowerCase();

  if (!Object.hasOwn(LEVELS, normalized)) {
    throw new TypeError(`Unsupported log level: ${normalized}`);
  }

  return normalized;
}

function sanitizeString(value, maxLength = DEFAULTS.maxStringLength) {
  let result;

  try {
    result = String(value);
  } catch {
    result = '[Unprintable Value]';
  }

  for (const pattern of SECRET_VALUE_PATTERNS) {
    result = result.replace(pattern, REDACTED);
  }

  // Prevent forged multiline log records.
  result = result
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  if (result.length > maxLength) {
    result = `${result.slice(0, maxLength)}…[TRUNCATED]`;
  }

  return result;
}

function isSensitiveKey(key) {
  const name = String(key);

  return SECRET_KEY_PATTERN.test(name) ||
    ENV_SECRET_PATTERN.test(name);
}

function safeGet(object, key) {
  try {
    return object[key];
  } catch {
    return '[Uninspectable Property]';
  }
}

function safeError(error, options, depth, seen) {
  if (!(error instanceof Error)) {
    return sanitizeValue(error, options, depth, seen);
  }

  if (seen.has(error)) {
    return '[Circular Error]';
  }

  seen.add(error);

  const result = {
    name: sanitizeString(safeGet(error, 'name') || 'Error', 200),
    message: sanitizeString(
      safeGet(error, 'message') || 'Unknown error',
      options.maxStringLength
    )
  };

  const code = safeGet(error, 'code');

  if (code !== undefined) {
    result.code = sanitizeValue(code, options, depth + 1, seen);
  }

  const stack = safeGet(error, 'stack');

  if (typeof stack === 'string') {
    result.stack = sanitizeString(
      stack,
      options.maxStringLength * 2
    );
  }

  const cause = safeGet(error, 'cause');

  if (cause !== undefined && depth < options.maxDepth) {
    result.cause = sanitizeValue(
      cause,
      options,
      depth + 1,
      seen
    );
  }

  seen.delete(error);
  return result;
}

function sanitizeValue(
  value,
  options = DEFAULTS,
  depth = 0,
  seen = new WeakSet()
) {
  if (value === null || value === undefined) {
    return value === undefined ? null : value;
  }

  if (typeof value === 'string') {
    return sanitizeString(value, options.maxStringLength);
  }

  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : String(value);
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (typeof value === 'function') {
    return '[Function]';
  }

  if (typeof value === 'symbol') {
    return value.toString();
  }

  if (value instanceof Error) {
    return safeError(value, options, depth, seen);
  }

  if (typeof value !== 'object') {
    return OMITTED;
  }

  if (depth >= options.maxDepth) {
    return '[MAX_DEPTH]';
  }

  if (seen.has(value)) {
    return '[Circular]';
  }

  seen.add(value);

  let result;

  try {
    if (value instanceof Date) {
      result = Number.isNaN(value.getTime())
        ? '[Invalid Date]'
        : value.toISOString();
    } else if (Buffer.isBuffer(value)) {
      result = `[Buffer ${value.length} bytes]`;
    } else if (Array.isArray(value)) {
      result = value
        .slice(0, options.maxArrayItems)
        .map((item) =>
          sanitizeValue(item, options, depth + 1, seen)
        );

      if (value.length > options.maxArrayItems) {
        result.push(
          `[${value.length - options.maxArrayItems} items omitted]`
        );
      }
    } else {
      result = {};

      let keys;

      try {
        keys = Object.keys(value);
      } catch {
        return '[Uninspectable Object]';
      }

      const selectedKeys = keys.slice(0, options.maxMetadataKeys);

      for (const key of selectedKeys) {
        if (isSensitiveKey(key)) {
          result[key] = REDACTED;
          continue;
        }

        const item = safeGet(value, key);

        result[key] = sanitizeValue(
          item,
          options,
          depth + 1,
          seen
        );
      }

      if (keys.length > options.maxMetadataKeys) {
        result._omittedKeys = true;
      }
    }
  } catch {
    result = '[Uninspectable Object]';
  }

  seen.delete(value);
  return result;
}

function normalizeMetadata(metadata, options) {
  if (metadata === null || metadata === undefined) {
    return {};
  }

  if (metadata instanceof Error) {
    return {
      error: safeError(metadata, options, 0, new WeakSet())
    };
  }

  if (typeof metadata !== 'object' || Array.isArray(metadata)) {
    return {
      value: sanitizeValue(metadata, options)
    };
  }

  const result = {};
  let keys;

  try {
    keys = Object.keys(metadata);
  } catch {
    return {
      metadata: '[Uninspectable Object]'
    };
  }

  let count = 0;

  for (const key of keys) {
    if (count >= options.maxMetadataKeys) {
      result._omittedKeys = true;
      break;
    }

    if (RESERVED_FIELDS.has(key)) {
      result[`metadata_${key}`] = isSensitiveKey(key)
        ? REDACTED
        : sanitizeValue(safeGet(metadata, key), options);
    } else {
      result[key] = isSensitiveKey(key)
        ? REDACTED
        : sanitizeValue(safeGet(metadata, key), options);
    }

    count += 1;
  }

  return result;
}

function normalizeOptions(input = {}) {
  if (
    input === null ||
    typeof input !== 'object' ||
    Array.isArray(input)
  ) {
    throw new TypeError('Logger options must be an object.');
  }

  const options = {
    ...DEFAULTS,
    ...input
  };

  options.level = normalizeLevel(options.level);

  if (
    typeof options.service !== 'string' ||
    !options.service.trim()
  ) {
    throw new TypeError('Logger service must be a non-empty string.');
  }

  if (!['json', 'text'].includes(options.format)) {
    throw new TypeError('Logger format must be "json" or "text".');
  }

  if (!['console', 'file', 'both'].includes(options.destination)) {
    throw new TypeError(
      'Logger destination must be "console", "file", or "both".'
    );
  }

  for (const name of [
    'maxFileBytes',
    'maxFiles',
    'maxDepth',
    'maxArrayItems',
    'maxStringLength',
    'maxMetadataKeys'
  ]) {
    if (!Number.isSafeInteger(options[name]) || options[name] < 1) {
      throw new TypeError(`${name} must be a positive integer.`);
    }
  }

  for (const name of [
    'includeHostname',
    'includePid',
    'timestamp'
  ]) {
    if (typeof options[name] !== 'boolean') {
      throw new TypeError(`${name} must be a boolean.`);
    }
  }

  if (
    ['file', 'both'].includes(options.destination) &&
    (!options.filePath || typeof options.filePath !== 'string')
  ) {
    throw new TypeError(
      'filePath is required when file logging is enabled.'
    );
  }

  return Object.freeze(options);
}

function formatText(entry) {
  const {
    timestamp,
    level,
    service,
    message,
    ...metadata
  } = entry;

  const prefix = [
    timestamp,
    level.toUpperCase(),
    `[${service}]`
  ].filter(Boolean).join(' ');

  const details = Object.keys(metadata).length
    ? ` ${JSON.stringify(metadata)}`
    : '';

  return `${prefix} ${message}${details}`;
}

function ensureSafeLogFile(filePath) {
  const absolutePath = path.resolve(filePath);
  const directory = path.dirname(absolutePath);

  fs.mkdirSync(directory, {
    recursive: true,
    mode: 0o700
  });

  const directoryStat = fs.lstatSync(directory);

  if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
    throw new TypeError('Log directory must be a real directory.');
  }

  try {
    const stat = fs.lstatSync(absolutePath);

    if (stat.isSymbolicLink()) {
      throw new TypeError('Symbolic-link log destinations are not allowed.');
    }

    if (!stat.isFile()) {
      throw new TypeError('Log destination must be a regular file.');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }

  return absolutePath;
}

function createFileWriter(options) {
  const filePath = ensureSafeLogFile(options.filePath);

  let currentSize = 0;
  let closed = false;
  let queue = Promise.resolve();

  try {
    currentSize = fs.statSync(filePath).size;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }

  function reportFailure(error) {
    try {
      process.stderr.write(
        `[medorbits-logger] ${sanitizeString(error.message, 300)}\n`
      );
    } catch {
      // Logger failure reporting must never crash the application.
    }
  }

  function rotate() {
    // All writes and rotations are serialized through the same queue.
    try {
      for (let index = options.maxFiles; index >= 1; index -= 1) {
        const source = index === 1
          ? filePath
          : `${filePath}.${index - 1}`;

        const destination = `${filePath}.${index}`;

        if (index === options.maxFiles) {
          try {
            fs.unlinkSync(destination);
          } catch (error) {
            if (error.code !== 'ENOENT') throw error;
          }
        }

        try {
          fs.renameSync(source, destination);
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }

      currentSize = 0;
    } catch (error) {
      reportFailure(error);
      throw error;
    }
  }

  async function append(line) {
    if (closed) return false;

    const data = `${line}\n`;
    const bytes = Buffer.byteLength(data);

    if (currentSize > 0 && currentSize + bytes > options.maxFileBytes) {
      rotate();
    }

    const flags = fs.constants.O_WRONLY |
      fs.constants.O_CREAT |
      fs.constants.O_APPEND |
      (fs.constants.O_NOFOLLOW || 0);

    let descriptor;

    try {
      descriptor = fs.openSync(filePath, flags, 0o600);

      const stat = fs.fstatSync(descriptor);

      if (!stat.isFile()) {
        throw new TypeError('Log destination is not a regular file.');
      }

      fs.writeSync(descriptor, data, null, 'utf8');
      currentSize = stat.size + bytes;

      return true;
    } finally {
      if (descriptor !== undefined) {
        fs.closeSync(descriptor);
      }
    }
  }

  return {
    write(line) {
      if (closed) return false;

      queue = queue
        .then(() => append(line))
        .catch((error) => {
          reportFailure(error);
          return false;
        });

      return true;
    },

    async close() {
      if (closed) {
        await queue;
        return;
      }

      closed = true;
      await queue;
    }
  };
}

function createLogger(inputOptions = {}, parentContext = {}, shared = null) {
  const options = shared
    ? shared.options
    : normalizeOptions(inputOptions);

  const context = normalizeMetadata(parentContext, options);

  const fileWriter = shared
    ? shared.fileWriter
    : ['file', 'both'].includes(options.destination)
      ? createFileWriter(options)
      : null;

  const sharedState = shared || {
    options,
    fileWriter
  };

  function emit(level, message, metadata) {
    if (LEVELS[level] < LEVELS[options.level]) {
      return false;
    }

    const safeMessage = sanitizeString(
      message instanceof Error
        ? message.message
        : message,
      options.maxStringLength
    );

    const entry = {};

    if (options.timestamp) {
      entry.timestamp = new Date().toISOString();
    }

    entry.level = level;
    entry.service = options.service;

    if (options.includePid) {
      entry.pid = process.pid;
    }

    if (options.includeHostname) {
      entry.hostname = sanitizeString(os.hostname(), 255);
    }

    entry.message = safeMessage;

    // Context is applied first; per-call metadata cannot overwrite
    // reserved log-record fields.
    Object.assign(entry, context);

    const safeMetadata = normalizeMetadata(metadata, options);
    Object.assign(entry, safeMetadata);

    let output;

    try {
      output = options.format === 'json'
        ? JSON.stringify(entry)
        : formatText(entry);
    } catch {
      output = JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        service: options.service,
        message: 'Failed to serialize log record.'
      });
    }

    if (['console', 'both'].includes(options.destination)) {
      const target = level === 'error' || level === 'fatal'
        ? process.stderr
        : process.stdout;

      try {
        target.write(`${output}\n`);
      } catch {
        // Console output failures must not crash the application.
      }
    }

    if (fileWriter) {
      fileWriter.write(output);
    }

    return true;
  }

  const logger = {
    debug(message, metadata) {
      return emit('debug', message, metadata);
    },

    info(message, metadata) {
      return emit('info', message, metadata);
    },

    warn(message, metadata) {
      return emit('warn', message, metadata);
    },

    error(message, metadata) {
      return emit('error', message, metadata);
    },

    fatal(message, metadata) {
      return emit('fatal', message, metadata);
    },

    child(additionalContext = {}) {
      const childContext = normalizeMetadata(
        additionalContext,
        options
      );

      const mergedContext = {
        ...context,
        ...childContext
      };

      return createLogger(
        inputOptions,
        mergedContext,
        sharedState
      );
    },

    isLevelEnabled(level) {
      const normalized = normalizeLevel(level);

      return normalized !== 'silent' &&
        LEVELS[normalized] >= LEVELS[options.level];
    },

    async close() {
      // Child loggers share the writer. Closing any logger closes
      // the shared writer, so close it once during application shutdown.
      if (fileWriter) {
        await fileWriter.close();
      }
    },

    get level() {
      return options.level;
    },

    get service() {
      return options.service;
    }
  };

  return Object.freeze(logger);
}

function createRequestId() {
  return crypto.randomUUID();
}

module.exports = {
  LOGGER_VERSION,
  LEVELS,
  AgentLogger: createLogger,
  createLogger,
  createRequestId,
  sanitizeString,
  sanitizeValue,
  isSensitiveKey
};
