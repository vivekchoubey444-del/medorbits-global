/**
 * MedOrbits -- Centralized Application Logger
 * File: /config/logger.js
 * Version: 3.2.0
 *
 * Requirements:
 *   Node.js >= 22
 *   ESM enabled in package.json
 *
 * Features:
 *   - Structured JSON, pretty, and text logging
 *   - Configurable severity levels
 *   - Child loggers with contextual metadata
 *   - Error serialization with nested causes
 *   - Recursive sensitive-data redaction
 *   - Personal-data redaction
 *   - URL and credential sanitization
 *   - Circular-reference protection
 *   - Safe handling of getters and unreadable objects
 *   - Configurable output streams
 *   - Production-safe stack trace handling
 *   - No third-party dependencies
 */

import { inspect } from "node:util";

/* ============================================================
   1. CONSTANTS
============================================================ */

export const LOG_LEVELS = Object.freeze({
  fatal: 60,
  error: 50,
  warn: 40,
  info: 30,
  debug: 20,
  trace: 10,
  silent: Infinity
});

export const LOG_FORMATS = Object.freeze([
  "json",
  "pretty",
  "text"
]);

const REDACTED = "[REDACTED]";
const MAX_DEPTH_DEFAULT = 12;
const MAX_ARRAY_ITEMS_DEFAULT = 100;
const MAX_OBJECT_KEYS_DEFAULT = 100;
const MAX_STRING_LENGTH_DEFAULT = 20000;

const SECRET_KEY_PATTERN =
  /password|passwd|secret|token|authorization|cookie|credential|api[_-]?key|private[_-]?key|access[_-]?key|refresh[_-]?token|session[_-]?id|database[_-]?url|connection[_-]?string|client[_-]?secret|signing[_-]?key|webhook[_-]?secret/i;

const PERSONAL_DATA_KEY_PATTERN =
  /^(email|phone|mobile|telephone|address|dateofbirth|dob|birthdate|passport|aadhaar|aadhar|pan|studentdocument|studentname|parentname|guardianname|nationalid)$/i;

const SECRET_STRING_PATTERNS = [
  {
    pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
    replacement: "Bearer [REDACTED]"
  },
  {
    pattern: /\b(Basic)\s+[A-Za-z0-9+/=]+/gi,
    replacement: "$1 [REDACTED]"
  },
  {
    pattern:
      /\b(password|passwd|secret|token|api[_-]?key|client[_-]?secret)\s*[:=]\s*["']?[^"'&\s,;]+/gi,
    replacement: "$1=[REDACTED]"
  },
  {
    pattern:
      /\b(authorization|cookie|set-cookie)\s*[:=]\s*["']?[^"'&\r\n]+/gi,
    replacement: "$1=[REDACTED]"
  }
];

const URL_PATTERN =
  /\b(?:https?|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|rediss):\/\/[^\s"'<>]+/gi;

/* ============================================================
   2. NORMALIZATION
============================================================ */

function normalizeLevel(level) {
  const normalized = String(level ?? "info")
    .toLowerCase()
    .trim();

  return Object.hasOwn(LOG_LEVELS, normalized)
    ? normalized
    : "info";
}

function normalizeFormat(format) {
  const normalized = String(format ?? "json")
    .toLowerCase()
    .trim();

  return LOG_FORMATS.includes(normalized)
    ? normalized
    : "json";
}

function safeString(value) {
  try {
    return String(value);
  } catch {
    return "[UNREADABLE]";
  }
}

function getEnvironmentVariable(name, fallback) {
  const value = process.env[name];

  return value === undefined || value === ""
    ? fallback
    : value;
}

function readBoolean(value, fallback) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = String(value).toLowerCase().trim();

  if (["true", "1", "yes", "on"].includes(normalized)) {
    return true;
  }

  if (["false", "0", "no", "off"].includes(normalized)) {
    return false;
  }

  return fallback;
}

function readPositiveInteger(value, fallback, maximum = 1000000) {
  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 1 ||
    parsed > maximum
  ) {
    return fallback;
  }

  return parsed;
}

/* ============================================================
   3. REDACTION
============================================================ */

function isSensitiveKey(key) {
  return SECRET_KEY_PATTERN.test(safeString(key));
}

function isPersonalDataKey(key) {
  return PERSONAL_DATA_KEY_PATTERN.test(safeString(key));
}

function sanitizeUrl(value) {
  try {
    const url = new URL(value);

    if (url.username) {
      url.username = REDACTED;
    }

    if (url.password) {
      url.password = REDACTED;
    }

    for (const key of new Set(url.searchParams.keys())) {
      if (isSensitiveKey(key)) {
        url.searchParams.set(key, REDACTED);
      }
    }

    return url.toString();
  } catch {
    return sanitizeString(value);
  }
}

function sanitizeString(value, options = {}) {
  let result = safeString(value);

  const maxLength = options.maxStringLength ??
    MAX_STRING_LENGTH_DEFAULT;

  if (result.length > maxLength) {
    result = `${result.slice(0, maxLength)}...[TRUNCATED]`;
  }

  for (const rule of SECRET_STRING_PATTERNS) {
    result = result.replace(
      rule.pattern,
      rule.replacement
    );
  }

  result = result.replace(URL_PATTERN, (matchedUrl) => {
    return sanitizeUrl(matchedUrl);
  });

  return result;
}

/* ============================================================
   4. SAFE PROPERTY ACCESS
============================================================ */

function safeGet(object, key) {
  try {
    return object?.[key];
  } catch {
    return "[UNREADABLE]";
  }
}

function safeObjectKeys(object) {
  try {
    return Object.keys(object);
  } catch {
    return [];
  }
}

/* ============================================================
   5. ERROR SERIALIZATION
============================================================ */

function serializeError(error, state, depth) {
  if (state.seen.has(error)) {
    return "[Circular]";
  }

  state.seen.add(error);

  try {
    const output = {
      name: sanitizeString(
        safeGet(error, "name") || "Error",
        state.options
      ),
      message: sanitizeString(
        safeGet(error, "message") || "",
        state.options
      )
    };

    const code = safeGet(error, "code");

    if (code !== undefined) {
      output.code = sanitizeValue(
        code,
        state,
        depth + 1
      );
    }

    const status = safeGet(error, "status");

    if (
      status !== undefined &&
      status !== "[UNREADABLE]"
    ) {
      output.status = status;
    }

    const statusCode = safeGet(error, "statusCode");

    if (
      statusCode !== undefined &&
      statusCode !== "[UNREADABLE]"
    ) {
      output.statusCode = statusCode;
    }

    const stack = safeGet(error, "stack");

    if (
      state.options.includeStackTraces &&
      typeof stack === "string"
    ) {
      output.stack = sanitizeString(
        stack,
        state.options
      );
    }

    const cause = safeGet(error, "cause");

    if (cause instanceof Error) {
      output.cause = serializeError(
        cause,
        state,
        depth + 1
      );
    } else if (cause !== undefined) {
      output.cause = sanitizeValue(
        cause,
        state,
        depth + 1
      );
    }

    return output;
  } finally {
    state.seen.delete(error);
  }
}

/* ============================================================
   6. RECURSIVE VALUE SANITIZATION
============================================================ */

function sanitizeValue(
  value,
  state = {
    seen: new WeakSet(),
    options: {}
  },
  depth = 0
) {
  const options = state.options;

  if (depth > options.maxDepth) {
    return "[MAX_DEPTH_REACHED]";
  }

  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "string") {
    return sanitizeString(value, options);
  }

  if (typeof value === "number") {
    return Number.isFinite(value)
      ? value
      : String(value);
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (typeof value === "function") {
    return "[Function]";
  }

  if (typeof value === "symbol") {
    return safeString(value);
  }

  if (value instanceof Error) {
    return serializeError(value, state, depth);
  }

  if (value instanceof URL) {
    return sanitizeUrl(value.toString());
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? "[Invalid Date]"
      : value.toISOString();
  }

  if (Buffer.isBuffer(value)) {
    return `[Buffer: ${value.length} bytes]`;
  }

  if (ArrayBuffer.isView(value)) {
    return `[Binary data: ${value.byteLength} bytes]`;
  }

  if (value instanceof ArrayBuffer) {
    return `[Binary data: ${value.byteLength} bytes]`;
  }

  if (typeof value !== "object") {
    return sanitizeString(value, options);
  }

  if (state.seen.has(value)) {
    return "[Circular]";
  }

  state.seen.add(value);

  try {
    if (Array.isArray(value)) {
      return value
        .slice(0, options.maxArrayItems)
        .map((item) => sanitizeValue(
          item,
          state,
          depth + 1
        ));
    }

    if (value instanceof Map) {
      const output = {};

      let count = 0;

      for (const [key, item] of value.entries()) {
        if (count >= options.maxObjectKeys) {
          break;
        }

        const normalizedKey = safeString(key);

        if (isSensitiveKey(normalizedKey)) {
          output[normalizedKey] = REDACTED;
        } else if (
          options.redactPersonalData &&
          isPersonalDataKey(normalizedKey)
        ) {
          output[normalizedKey] = REDACTED;
        } else {
          output[normalizedKey] = sanitizeValue(
            item,
            state,
            depth + 1
          );
        }

        count += 1;
      }

      return output;
    }

    if (value instanceof Set) {
      return Array.from(value)
        .slice(0, options.maxArrayItems)
        .map((item) => sanitizeValue(
          item,
          state,
          depth + 1
        ));
    }

    const output = Object.create(null);

    const keys = safeObjectKeys(value)
      .slice(0, options.maxObjectKeys);

    for (const key of keys) {
      if (
        options.redactSecrets &&
        isSensitiveKey(key)
      ) {
        output[key] = REDACTED;
        continue;
      }

      if (
        options.redactPersonalData &&
        isPersonalDataKey(key)
      ) {
        output[key] = REDACTED;
        continue;
      }

      output[key] = sanitizeValue(
        safeGet(value, key),
        state,
        depth + 1
      );
    }

    return output;
  } catch {
    return "[UNSERIALIZABLE_OBJECT]";
  } finally {
    state.seen.delete(value);
  }
}

/* ============================================================
   7. TIMESTAMP
============================================================ */

function getTimestamp() {
  return new Date().toISOString();
}

/* ============================================================
   8. OUTPUT HANDLING
============================================================ */

function writeOutput(format, record, options = {}) {
  const output =
    record.level === "fatal" || record.level === "error"
      ? options.stderr
      : options.stdout;

  if (format === "pretty" || format === "text") {
    const metadata = { ...record };

    const level = String(metadata.level).toUpperCase();
    const timestamp = metadata.time;
    const message = metadata.message || "";

    delete metadata.level;
    delete metadata.time;
    delete metadata.message;

    const details = Object.keys(metadata).length
      ? inspect(metadata, {
          depth: 5,
          colors: Boolean(output.isTTY),
          compact: true,
          breakLength: 100,
          maxArrayLength: 50,
          maxStringLength: 10000
        })
      : "";

    output.write(
      `${timestamp} ${level.padEnd(5)} ${message}` +
      `${details ? ` ${details}` : ""}\n`
    );

    return;
  }

  output.write(`${JSON.stringify(record)}\n`);
}

/* ============================================================
   9. LOGGER CLASS
============================================================ */

export class MedOrbitsLogger {
  constructor(options = {}) {
    const isProduction =
      process.env.NODE_ENV === "production";

    this.level = normalizeLevel(
      options.level ??
      getEnvironmentVariable("LOG_LEVEL", "info")
    );

    this.format = normalizeFormat(
      options.format ??
      getEnvironmentVariable("LOG_FORMAT", "json")
    );

    this.enabled = options.enabled !== false;

    this.redactSecrets = readBoolean(
      options.redactSecrets ??
      process.env.LOG_REDACT_SECRETS,
      true
    );

    this.redactPersonalData = readBoolean(
      options.redactPersonalData ??
      process.env.LOG_REDACT_PERSONAL_DATA,
      true
    );

    this.includeStackTraces = readBoolean(
      options.includeStackTraces ??
      process.env.LOG_INCLUDE_STACK_TRACES,
      !isProduction
    );

    this.maxDepth = readPositiveInteger(
      options.maxDepth,
      MAX_DEPTH_DEFAULT,
      50
    );

    this.maxArrayItems = readPositiveInteger(
      options.maxArrayItems,
      MAX_ARRAY_ITEMS_DEFAULT,
      10000
    );

    this.maxObjectKeys = readPositiveInteger(
      options.maxObjectKeys,
      MAX_OBJECT_KEYS_DEFAULT,
      10000
    );

    this.maxStringLength = readPositiveInteger(
      options.maxStringLength,
      MAX_STRING_LENGTH_DEFAULT,
      1000000
    );

    this.stdout = options.stdout ?? process.stdout;
    this.stderr = options.stderr ?? process.stderr;

    this.context = this.sanitize(options.context ?? {});
  }

  getSanitizationOptions() {
    return {
      redactSecrets: this.redactSecrets,
      redactPersonalData: this.redactPersonalData,
      includeStackTraces: this.includeStackTraces,
      maxDepth: this.maxDepth,
      maxArrayItems: this.maxArrayItems,
      maxObjectKeys: this.maxObjectKeys,
      maxStringLength: this.maxStringLength
    };
  }

  sanitize(value) {
    return sanitizeValue(value, {
      seen: new WeakSet(),
      options: this.getSanitizationOptions()
    });
  }

  shouldLog(level) {
    if (!this.enabled) {
      return false;
    }

    return LOG_LEVELS[level] >= LOG_LEVELS[this.level];
  }

  log(level, message, metadata = {}) {
    if (!Object.hasOwn(LOG_LEVELS, level)) {
      throw new TypeError(
        `Invalid log level: ${level}`
      );
    }

    if (!this.shouldLog(level)) {
      return;
    }

    let normalizedMessage = message;
    let normalizedMetadata = metadata;

    if (message instanceof Error) {
      normalizedMetadata = {
        ...(
          metadata &&
          typeof metadata === "object" &&
          !Array.isArray(metadata)
            ? metadata
            : {}
        ),
        error: message
      };

      normalizedMessage = message.message;
    } else if (
      message &&
      typeof message === "object" &&
      !Array.isArray(message)
    ) {
      normalizedMetadata = message;
      normalizedMessage = metadata;
    }

    const safeMetadata = this.sanitize(
      normalizedMetadata ?? {}
    );

    const safeContext = this.context &&
      typeof this.context === "object"
      ? this.context
      : {};

    const record = {
      ...safeContext,
      ...(
        safeMetadata &&
        typeof safeMetadata === "object" &&
        !Array.isArray(safeMetadata)
          ? safeMetadata
          : { metadata: safeMetadata }
      ),

      // Reserved fields cannot be overridden by metadata.
      time: getTimestamp(),
      level,
      message: sanitizeString(
        normalizedMessage ?? "",
        this.getSanitizationOptions()
      )
    };

    writeOutput(this.format, record, {
      stdout: this.stdout,
      stderr: this.stderr
    });
  }

  fatal(message, metadata = {}) {
    this.log("fatal", message, metadata);
  }

  error(message, metadata = {}) {
    this.log("error", message, metadata);
  }

  warn(message, metadata = {}) {
    this.log("warn", message, metadata);
  }

  info(message, metadata = {}) {
    this.log("info", message, metadata);
  }

  debug(message, metadata = {}) {
    this.log("debug", message, metadata);
  }

  trace(message, metadata = {}) {
    this.log("trace", message, metadata);
  }

  child(context = {}) {
    const childContext = {
      ...(
        this.context &&
        typeof this.context === "object"
          ? this.context
          : {}
      ),
      ...(
        this.sanitize(context) &&
        typeof this.sanitize(context) === "object"
          ? this.sanitize(context)
          : {}
      )
    };

    return new MedOrbitsLogger({
      level: this.level,
      format: this.format,
      enabled: this.enabled,
      redactSecrets: this.redactSecrets,
      redactPersonalData: this.redactPersonalData,
      includeStackTraces: this.includeStackTraces,
      maxDepth: this.maxDepth,
      maxArrayItems: this.maxArrayItems,
      maxObjectKeys: this.maxObjectKeys,
      maxStringLength: this.maxStringLength,
      stdout: this.stdout,
      stderr: this.stderr,
      context: childContext
    });
  }

  setLevel(level) {
    const normalized = String(level)
      .toLowerCase()
      .trim();

    if (!Object.hasOwn(LOG_LEVELS, normalized)) {
      throw new TypeError(
        `Unsupported log level: ${level}`
      );
    }

    this.level = normalized;
  }

  setFormat(format) {
    const normalized = normalizeFormat(format);

    if (!LOG_FORMATS.includes(
      String(format).toLowerCase().trim()
    )) {
      throw new TypeError(
        `Unsupported log format: ${format}`
      );
    }

    this.format = normalized;
  }

  enable() {
    this.enabled = true;
  }

  disable() {
    this.enabled = false;
  }

  isLevelEnabled(level) {
    return (
      Object.hasOwn(LOG_LEVELS, level) &&
      this.shouldLog(level)
    );
  }

  getBindings() {
    return this.sanitize(this.context);
  }
}

/* ============================================================
   10. FACTORY
============================================================ */

export function createLogger(options = {}) {
  return new MedOrbitsLogger(options);
}

/* ============================================================
   11. DEFAULT APPLICATION LOGGER
============================================================ */

export const logger = createLogger();

export default logger;
