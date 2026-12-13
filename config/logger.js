#!/usr/bin/env node
"use strict";

/**
 * MedOrbits -- Centralized Application Logger
 *
 * File: /config/logger.js
 * Version: 4.0.0
 * Policy: MO-LOGGING-001
 *
 * Requirements:
 *   Node.js >= 22.13.0
 *   Root package configured for ESM.
 *
 * Features:
 *   - Structured JSON, pretty, and text logging.
 *   - Configurable severity levels.
 *   - Child loggers with contextual metadata.
 *   - Error serialization with nested causes.
 *   - Recursive sensitive-data redaction.
 *   - Personal-data redaction.
 *   - URL and credential sanitization.
 *   - Circular-reference protection.
 *   - Safe handling of getters and unreadable objects.
 *   - Configurable output streams.
 *   - Production-safe stack trace handling.
 *   - Bounded object, array, string, and recursion sizes.
 *   - No third-party dependencies.
 *
 * IMPORTANT:
 *   Redaction is a defensive logging control, not a guarantee
 *   that every possible secret or personal-data format can
 *   be identified. Avoid logging sensitive payloads.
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

export const LOGGER_VERSION = "4.0.0";

const REDACTED = "[REDACTED]";
const UNREADABLE = "[UNREADABLE]";

const DEFAULTS = Object.freeze({
  level: "info",
  format: "json",
  enabled: true,
  redactSecrets: true,
  redactPersonalData: true,
  includeStackTraces: false,
  maxDepth: 12,
  maxArrayItems: 100,
  maxObjectKeys: 100,
  maxStringLength: 20000
});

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
      /\b(authorization|cookie|set-cookie)\s*[:=]\s*["']?[^"'\r\n]+/gi,
    replacement: "$1=[REDACTED]"
  }
];

const URL_PATTERN =
  /\b(?:https?|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|rediss):\/\/[^\s"'<>]+/gi;

/* ============================================================
   2. NORMALIZATION
============================================================ */

function safeString(value) {
  try {
    return String(value);
  } catch {
    return UNREADABLE;
  }
}

function normalizeLevel(level) {
  const normalized = safeString(level ?? DEFAULTS.level)
    .toLowerCase()
    .trim();

  if (!Object.hasOwn(LOG_LEVELS, normalized)) {
    throw new TypeError(`Unsupported log level: ${normalized}`);
  }

  return normalized;
}

function normalizeFormat(format) {
  const normalized = safeString(format ?? DEFAULTS.format)
    .toLowerCase()
    .trim();

  if (!LOG_FORMATS.includes(normalized)) {
    throw new TypeError(`Unsupported log format: ${normalized}`);
  }

  return normalized;
}

function readBoolean(value, fallback) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = safeString(value).toLowerCase().trim();

  if (["true", "1", "yes", "on"].includes(normalized)) {
    return true;
  }

  if (["false", "0", "no", "off"].includes(normalized)) {
    return false;
  }

  return fallback;
}

function readPositiveInteger(value, fallback, maximum = 1000000) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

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

function getEnvironmentVariable(name, fallback) {
  const value = process.env[name];

  return value === undefined || value === ""
    ? fallback
    : value;
}

function validateStream(stream, name) {
  if (!stream || typeof stream.write !== "function") {
    throw new TypeError(
      `Logger ${name} must expose a write() method.`
    );
  }

  return stream;
}

/* ============================================================
   3. SENSITIVE-DATA DETECTION
============================================================ */

function isSensitiveKey(key) {
  return SECRET_KEY_PATTERN.test(safeString(key));
}

function isPersonalDataKey(key) {
  return PERSONAL_DATA_KEY_PATTERN.test(safeString(key));
}

function shouldRedactKey(key, options) {
  if (options.redactSecrets && isSensitiveKey(key)) {
    return true;
  }

  if (
    options.redactPersonalData &&
    isPersonalDataKey(key)
  ) {
    return true;
  }

  return false;
}

/* ============================================================
   4. STRING SANITIZATION
============================================================ */

function sanitizePlainString(value, options = {}) {
  let result = safeString(value);

  const maxLength =
    options.maxStringLength ?? DEFAULTS.maxStringLength;

  if (result.length > maxLength) {
    result = `${result.slice(0, maxLength)}...[TRUNCATED]`;
  }

  if (options.redactSecrets !== false) {
    for (const rule of SECRET_STRING_PATTERNS) {
      result = result.replace(
        rule.pattern,
        rule.replacement
      );
    }
  }

  return result;
}

/**
 * Sanitize URLs without recursively calling sanitizeString().
 *
 * This prevents infinite recursion when URL parsing fails.
 */
function sanitizeUrl(value, options = {}) {
  const input = safeString(value);

  try {
    const url = new URL(input);

    if (options.redactSecrets !== false) {
      if (url.username) {
        url.username = REDACTED;
      }

      if (url.password) {
        url.password = REDACTED;
      }
    }

    if (
      options.redactSecrets !== false ||
      options.redactPersonalData !== false
    ) {
      for (const key of new Set(url.searchParams.keys())) {
        if (shouldRedactKey(key, options)) {
          url.searchParams.set(key, REDACTED);
        }
      }
    }

    return url.toString();
  } catch {
    // Conservative fallback for malformed URLs.
    // This path deliberately does not invoke URL_PATTERN again.
    let fallback = sanitizePlainString(input, options);

    if (options.redactSecrets !== false) {
      fallback = fallback.replace(
        /\/\/[^/@\s]+@/g,
        `//${REDACTED}@`
      );
    }

    return fallback;
  }
}

function sanitizeString(value, options = {}) {
  let result = sanitizePlainString(value, options);

  return result.replace(URL_PATTERN, (matchedUrl) =>
    sanitizeUrl(matchedUrl, options)
  );
}

/* ============================================================
   5. SAFE PROPERTY ACCESS
============================================================ */

function safeGet(object, key) {
  try {
    return object?.[key];
  } catch {
    return UNREADABLE;
  }
}

function safeObjectKeys(object) {
  try {
    return Object.keys(object);
  } catch {
    return [];
  }
}

function safeGetOwnProperty(object, key) {
  try {
    return Object.getOwnPropertyDescriptor(object, key);
  } catch {
    return null;
  }
}

/**
 * Read ordinary data properties without invoking getters.
 */
function safeReadProperty(object, key) {
  const descriptor = safeGetOwnProperty(object, key);

  if (!descriptor) {
    return UNREADABLE;
  }

  if (!Object.hasOwn(descriptor, "value")) {
    return "[ACCESSOR_NOT_EVALUATED]";
  }

  return descriptor.value;
}

/* ============================================================
   6. ERROR SERIALIZATION
============================================================ */

function serializeError(error, state, depth) {
  if (state.seen.has(error)) {
    return "[Circular]";
  }

  state.seen.add(error);

  try {
    const name = safeGet(error, "name");
    const message = safeGet(error, "message");

    const output = {
      name: sanitizeString(
        name === UNREADABLE ? "Error" : name || "Error",
        state.options
      ),
      message: sanitizeString(
        message === UNREADABLE ? "" : message || "",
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
      status !== UNREADABLE
    ) {
      output.status = sanitizeValue(
        status,
        state,
        depth + 1
      );
    }

    const statusCode = safeGet(error, "statusCode");

    if (
      statusCode !== undefined &&
      statusCode !== UNREADABLE
    ) {
      output.statusCode = sanitizeValue(
        statusCode,
        state,
        depth + 1
      );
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

    if (cause !== undefined) {
      output.cause = sanitizeValue(
        cause,
        state,
        depth + 1
      );
    }

    // Include additional enumerable error properties.
    // This preserves useful diagnostics while applying
    // the same recursive redaction rules.
    for (const key of safeObjectKeys(error).slice(
      0,
      state.options.maxObjectKeys
    )) {
      if (Object.hasOwn(output, key)) {
        continue;
      }

      if (shouldRedactKey(key, state.options)) {
        output[key] = REDACTED;
        continue;
      }

      output[key] = sanitizeValue(
        safeReadProperty(error, key),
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
   7. RECURSIVE VALUE SANITIZATION
============================================================ */

function sanitizeValue(value, state, depth = 0) {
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
    return sanitizeUrl(value.toString(), options);
  }

  if (value instanceof Date) {
    try {
      return Number.isNaN(value.getTime())
        ? "[Invalid Date]"
        : value.toISOString();
    } catch {
      return "[Invalid Date]";
    }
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
      const length = Math.min(
        value.length,
        options.maxArrayItems
      );

      const output = [];

      for (let index = 0; index < length; index++) {
        output.push(
          sanitizeValue(value[index], state, depth + 1)
        );
      }

      if (value.length > length) {
        output.push("[ARRAY_ITEMS_TRUNCATED]");
      }

      return output;
    }

    if (value instanceof Map) {
      const output = Object.create(null);
      let count = 0;

      for (const [key, item] of value.entries()) {
        if (count >= options.maxObjectKeys) {
          output["[TRUNCATED]"] = true;
          break;
        }

        const normalizedKey = safeString(key);

        if (shouldRedactKey(normalizedKey, options)) {
          output[normalizedKey] = REDACTED;
        } else {
          output[normalizedKey] = sanitizeValue(
            item,
            state,
            depth + 1
          );
        }

        count++;
      }

      return output;
    }

    if (value instanceof Set) {
      const output = [];
      let count = 0;

      for (const item of value.values()) {
        if (count >= options.maxArrayItems) {
          output.push("[SET_ITEMS_TRUNCATED]");
          break;
        }

        output.push(
          sanitizeValue(item, state, depth + 1)
        );

        count++;
      }

      return output;
    }

    const output = Object.create(null);

    const keys = safeObjectKeys(value);
    const limitedKeys = keys.slice(0, options.maxObjectKeys);

    for (const key of limitedKeys) {
      if (shouldRedactKey(key, options)) {
        output[key] = REDACTED;
        continue;
      }

      output[key] = sanitizeValue(
        safeReadProperty(value, key),
        state,
        depth + 1
      );
    }

    if (keys.length > limitedKeys.length) {
      output["[TRUNCATED]"] = true;
    }

    return output;
  } catch {
    return "[UNSERIALIZABLE_OBJECT]";
  } finally {
    state.seen.delete(value);
  }
}

/* ============================================================
   8. TIMESTAMP
============================================================ */

function getTimestamp() {
  return new Date().toISOString();
}

/* ============================================================
   9. OUTPUT HANDLING
============================================================ */

function writeOutput(format, record, options = {}) {
  const stream =
    record.level === "fatal" ||
    record.level === "error"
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
          colors: Boolean(stream.isTTY),
          compact: true,
          breakLength: 100,
          maxArrayLength: 50,
          maxStringLength: 10000,
          getters: false
        })
      : "";

    stream.write(
      `${timestamp} ${level.padEnd(5)} ${message}` +
      `${details ? ` ${details}` : ""}\n`
    );

    return;
  }

  stream.write(`${JSON.stringify(record)}\n`);
}

/* ============================================================
   10. LOGGER CLASS
============================================================ */

export class MedOrbitsLogger {
  constructor(options = {}) {
    const production =
      process.env.NODE_ENV === "production";

    this.level = normalizeLevel(
      options.level ??
      getEnvironmentVariable("LOG_LEVEL", DEFAULTS.level)
    );

    this.format = normalizeFormat(
      options.format ??
      getEnvironmentVariable("LOG_FORMAT", DEFAULTS.format)
    );

    this.enabled = readBoolean(
      options.enabled,
      DEFAULTS.enabled
    );

    this.redactSecrets = readBoolean(
      options.redactSecrets ??
      process.env.LOG_REDACT_SECRETS,
      DEFAULTS.redactSecrets
    );

    this.redactPersonalData = readBoolean(
      options.redactPersonalData ??
      process.env.LOG_REDACT_PERSONAL_DATA,
      DEFAULTS.redactPersonalData
    );

    this.includeStackTraces = readBoolean(
      options.includeStackTraces ??
      process.env.LOG_INCLUDE_STACK_TRACES,
      production
        ? false
        : DEFAULTS.includeStackTraces
    );

    // Production cannot enable stack traces through the
    // environment variable or ordinary constructor options.
    if (production) {
      this.includeStackTraces = false;
    }

    this.maxDepth = readPositiveInteger(
      options.maxDepth,
      DEFAULTS.maxDepth,
      50
    );

    this.maxArrayItems = readPositiveInteger(
      options.maxArrayItems,
      DEFAULTS.maxArrayItems,
      10000
    );

    this.maxObjectKeys = readPositiveInteger(
      options.maxObjectKeys,
      DEFAULTS.maxObjectKeys,
      10000
    );

    this.maxStringLength = readPositiveInteger(
      options.maxStringLength,
      DEFAULTS.maxStringLength,
      1000000
    );

    this.stdout = validateStream(
      options.stdout ?? process.stdout,
      "stdout"
    );

    this.stderr = validateStream(
      options.stderr ?? process.stderr,
      "stderr"
    );

    this.context = this.sanitize(
      options.context ?? {}
    );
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
    return sanitizeValue(
      value,
      {
        seen: new WeakSet(),
        options: this.getSanitizationOptions()
      },
      0
    );
  }

  shouldLog(level) {
    if (!this.enabled) {
      return false;
    }

    return LOG_LEVELS[level] >= LOG_LEVELS[this.level];
  }

  log(level, message, metadata = {}) {
    if (!Object.hasOwn(LOG_LEVELS, level)) {
      throw new TypeError(`Invalid log level: ${level}`);
    }

    if (!this.shouldLog(level)) {
      return;
    }

    let normalizedMessage = message;
    let normalizedMetadata = metadata;

    if (message instanceof Error) {
      normalizedMetadata = {
        ...(metadata && typeof metadata === "object"
          ? metadata
          : {}),
        error: message
      };

      normalizedMessage = message.message;
    } else if (
      message !== null &&
      typeof message === "object" &&
      !Array.isArray(message)
    ) {
      // Supports:
      // logger.info({ requestId: "123" }, "Request completed")
      normalizedMetadata = message;

      normalizedMessage =
        typeof metadata === "string"
          ? metadata
          : "";
    }

    const safeMetadata = this.sanitize(
      normalizedMetadata ?? {}
    );

    const safeContext = this.context &&
      typeof this.context === "object" &&
      !Array.isArray(this.context)
      ? this.context
      : {};

    const metadataRecord =
      safeMetadata &&
      typeof safeMetadata === "object" &&
      !Array.isArray(safeMetadata)
        ? safeMetadata
        : { metadata: safeMetadata };

    const record = {
      ...safeContext,
      ...metadataRecord,

      // Reserved fields cannot be overridden by metadata.
      time: getTimestamp(),
      level,
      message: sanitizeString(
        normalizedMessage ?? "",
        this.getSanitizationOptions()
      )
    };

    try {
      writeOutput(this.format, record, {
        stdout: this.stdout,
        stderr: this.stderr
      });
    } catch {
      // Avoid logging the original record or exception here:
      // either could contain sensitive information.
      try {
        process.stderr.write(
          "[MedOrbits Logger] Output stream failure.\n"
        );
      } catch {
        // No further action is safe or useful.
      }
    }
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
    const sanitizedContext = this.sanitize(context);

    const childContext = {
      ...(
        this.context &&
        typeof this.context === "object" &&
        !Array.isArray(this.context)
          ? this.context
          : {}
      ),
      ...(
        sanitizedContext &&
        typeof sanitizedContext === "object" &&
        !Array.isArray(sanitizedContext)
          ? sanitizedContext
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
    this.level = normalizeLevel(level);
  }

  setFormat(format) {
    this.format = normalizeFormat(format);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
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
   11. FACTORY
============================================================ */

export function createLogger(options = {}) {
  return new MedOrbitsLogger(options);
}

/* ============================================================
   12. DEFAULT APPLICATION LOGGER
============================================================ */

export const logger = createLogger();

export default logger;
