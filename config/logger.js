
/**
 * MedOrbits -- Centralized Application Logger
 * File: /config/logger.js
 * Version: 3.0.1
 *
 * Requirements:
 *   Node.js >= 22
 *   ESM enabled in package.json
 *
 * Features:
 *   - Structured JSON logging
 *   - Pretty console logging
 *   - Configurable log levels
 *   - Child loggers with contextual metadata
 *   - Error serialization
 *   - Sensitive-data redaction
 *   - Safe handling of circular objects
 *   - No third-party dependencies
 */

import { inspect } from "node:util";

const LEVELS = Object.freeze({
  fatal: 60,
  error: 50,
  warn: 40,
  info: 30,
  debug: 20,
  trace: 10,
  silent: Infinity,
});

const LEVEL_NAMES = Object.freeze(
  Object.fromEntries(
    Object.entries(LEVELS).map(([name, value]) => [value, name]),
  ),
);

const SENSITIVE_KEY_PATTERN =
  /password|passwd|secret|token|authorization|cookie|credential|api[_-]?key|private[_-]?key|access[_-]?key|refresh[_-]?token|session[_-]?id|database[_-]?url/i;

const REDACTED = "[REDACTED]";
const MAX_DEPTH = 12;
const MAX_ARRAY_ITEMS = 100;
const MAX_OBJECT_KEYS = 100;

function normalizeLevel(level) {
  const normalized = String(level ?? "info").toLowerCase().trim();

  return Object.hasOwn(LEVELS, normalized)
    ? normalized
    : "info";
}

function normalizeFormat(format) {
  const normalized = String(format ?? "json").toLowerCase().trim();

  return ["json", "pretty", "text"].includes(normalized)
    ? normalized
    : "json";
}

function isSensitiveKey(key) {
  return SENSITIVE_KEY_PATTERN.test(String(key));
}

function sanitizeString(value) {
  return String(value)
    .replace(
      /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
      "Bearer [REDACTED]",
    )
    .replace(
      /\b(password|passwd|secret|token|api[_-]?key)\s*[:=]\s*["']?[^"'&\s,;]+/gi,
      "$1=[REDACTED]",
    );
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

    for (const key of url.searchParams.keys()) {
      if (isSensitiveKey(key)) {
        url.searchParams.set(key, REDACTED);
      }
    }

    return url.toString();
  } catch {
    return sanitizeString(value);
  }
}

function serializeError(error, seen, depth) {
  const output = {
    name: error.name || "Error",
    message: sanitizeString(error.message || ""),
  };

  if (error.code !== undefined) {
    output.code = sanitizeValue(error.code, seen, depth + 1);
  }

  if (error.status !== undefined) {
    output.status = error.status;
  }

  if (error.statusCode !== undefined) {
    output.statusCode = error.statusCode;
  }

  if (error.stack && process.env.NODE_ENV !== "production") {
    output.stack = sanitizeString(error.stack);
  }

  if (error.cause instanceof Error) {
    output.cause = serializeError(error.cause, seen, depth + 1);
  }

  return output;
}

function sanitizeValue(value, seen = new WeakSet(), depth = 0) {
  if (depth > MAX_DEPTH) {
    return "[MAX_DEPTH_REACHED]";
  }

  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "string") {
    return sanitizeString(value);
  }

  if (
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (typeof value === "function") {
    return "[Function]";
  }

  if (typeof value === "symbol") {
    return value.toString();
  }

  if (value instanceof Error) {
    if (seen.has(value)) {
      return "[Circular]";
    }

    seen.add(value);

    return serializeError(value, seen, depth);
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

  if (Array.isArray(value)) {
    if (seen.has(value)) {
      return "[Circular]";
    }

    seen.add(value);

    return value
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item) => sanitizeValue(item, seen, depth + 1));
  }

  if (typeof value === "object") {
    if (seen.has(value)) {
      return "[Circular]";
    }

    seen.add(value);

    const output = {};

    for (
      const key of Object.keys(value).slice(0, MAX_OBJECT_KEYS)
    ) {
      if (isSensitiveKey(key)) {
        output[key] = REDACTED;
        continue;
      }

      try {
        output[key] = sanitizeValue(
          value[key],
          seen,
          depth + 1,
        );
      } catch {
        output[key] = "[UNREADABLE]";
      }
    }

    return output;
  }

  return String(value);
}

function getTimestamp() {
  return new Date().toISOString();
}

function writeOutput(format, record) {
  const output =
    record.level === "fatal" || record.level === "error"
      ? process.stderr
      : process.stdout;

  if (format === "pretty" || format === "text") {
    const metadata = { ...record };
    const level = String(metadata.level).toUpperCase();
    const timestamp = metadata.time;

    delete metadata.level;
    delete metadata.time;
    delete metadata.message;

    const message = record.message || "";

    const details = Object.keys(metadata).length
      ? inspect(metadata, {
          depth: 5,
          colors: process.stderr.isTTY || process.stdout.isTTY,
          compact: true,
          breakLength: 100,
        })
      : "";

    output.write(
      `${timestamp} ${level.padEnd(5)} ${message}` +
      `${details ? ` ${details}` : ""}\n`,
    );

    return;
  }

  output.write(`${JSON.stringify(record)}\n`);
}

export class MedOrbitsLogger {
  constructor(options = {}) {
    this.level = normalizeLevel(
      options.level ?? process.env.LOG_LEVEL,
    );

    this.format = normalizeFormat(
      options.format ?? process.env.LOG_FORMAT,
    );

    this.context = sanitizeValue(options.context ?? {});

    this.enabled = options.enabled !== false;
  }

  shouldLog(level) {
    if (!this.enabled) {
      return false;
    }

    return LEVELS[level] >= LEVELS[this.level];
  }

  log(level, message, metadata = {}) {
    if (!Object.hasOwn(LEVELS, level)) {
      throw new TypeError(`Invalid log level: ${level}`);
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
        error: message,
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

    const record = {
      time: getTimestamp(),
      level,
      ...this.context,
      ...sanitizeValue(normalizedMetadata ?? {}),
      message: sanitizeString(
        normalizedMessage ?? "",
      ),
    };

    writeOutput(this.format, record);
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
    return new MedOrbitsLogger({
      level: this.level,
      format: this.format,
      enabled: this.enabled,
      context: {
        ...this.context,
        ...sanitizeValue(context),
      },
    });
  }

  setLevel(level) {
    if (!Object.hasOwn(LEVELS, String(level).toLowerCase())) {
      throw new TypeError(`Unsupported log level: ${level}`);
    }

    this.level = normalizeLevel(level);
  }

  isLevelEnabled(level) {
    return (
      Object.hasOwn(LEVELS, level) &&
      this.shouldLog(level)
    );
  }
}

export function createLogger(options = {}) {
  return new MedOrbitsLogger(options);
}

export const logger = createLogger();

export default logger;
