/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * Centralized Security Redaction Utilities
 *
 * File          : /openai/clients/utils/redact.js
 * Version       : 10.0.0
 * Project Ver   : 3.2.3
 * Runtime       : Node.js >= 22.19.0
 * Module        : ECMAScript Module
 *
 * ============================================================================
 * SECURITY POLICY
 * ============================================================================
 *
 * - Never expose API keys, passwords, tokens or credentials.
 * - Redact secrets recursively in objects and arrays.
 * - Prevent prototype pollution.
 * - Never invoke arbitrary getters.
 * - Protect against circular references.
 * - Bound traversal depth, object size and string length.
 * - Sanitize URLs, headers, errors and serialized JSON.
 * - Never mutate caller-owned data.
 * - Never log raw authentication headers.
 *
 * ============================================================================
 */

import {
  timingSafeEqual,
} from 'node:crypto';

/**
 * ============================================================================
 * 1. VERSION AND CONSTANTS
 * ============================================================================
 */

export const REDACT_VERSION = '10.0.0';

export const REDACT_ERRORS = Object.freeze({
  INVALID_INPUT: 'REDACT_INVALID_INPUT',
  INVALID_OPTIONS: 'REDACT_INVALID_OPTIONS',
  INVALID_PATTERN: 'REDACT_INVALID_PATTERN',
  INVALID_URL: 'REDACT_INVALID_URL',
  INVALID_HEADER: 'REDACT_INVALID_HEADER',
  MAX_DEPTH: 'REDACT_MAX_DEPTH',
  MAX_SIZE: 'REDACT_MAX_SIZE',
  CIRCULAR_REFERENCE: 'REDACT_CIRCULAR_REFERENCE',
  ACCESSOR_PROPERTY: 'REDACT_ACCESSOR_PROPERTY',
  UNSUPPORTED_VALUE: 'REDACT_UNSUPPORTED_VALUE',
});

export const REDACT_DEFAULTS = Object.freeze({
  REDACTION_MARKER: '[REDACTED]',
  CIRCULAR_MARKER: '[CIRCULAR]',
  OMITTED_MARKER: '[OMITTED]',
  MAX_DEPTH: 12,
  MAX_OBJECT_KEYS: 1000,
  MAX_ARRAY_LENGTH: 1000,
  MAX_STRING_LENGTH: 100000,
  MAX_TOTAL_ITEMS: 10000,
  MAX_URL_LENGTH: 4096,
  MAX_HEADER_LENGTH: 8192,
  MAX_JSON_BYTES: 1024 * 1024,
  MAX_PATTERN_COUNT: 100,
  MAX_SECRET_LENGTH: 4096,
  MAX_ERROR_MESSAGE_LENGTH: 2000,
});

export const REDACT_SENSITIVE_KEYS = Object.freeze([
  'authorization',
  'proxy-authorization',
  'www-authenticate',
  'password',
  'passwd',
  'passphrase',
  'secret',
  'client-secret',
  'clientsecret',
  'api-key',
  'apikey',
  'openai-api-key',
  'access-token',
  'refresh-token',
  'id-token',
  'token',
  'private-key',
  'privatekey',
  'public-key-private',
  'credential',
  'credentials',
  'cookie',
  'set-cookie',
  'session',
  'session-id',
  'sessionid',
  'csrf-token',
  'xsrf-token',
  'database-url',
  'connection-string',
  'connection-uri',
  'webhook-secret',
  'signing-secret',
  'encryption-key',
  'encryption-secret',
  'ssh-private-key',
  'certificate-private-key',
  'service-account-key',
  'access-key',
  'secret-key',
  'refresh-token',
  'bearer-token',
  'oauth-token',
  'oauth-secret',
]);

export const REDACT_SENSITIVE_HEADERS = Object.freeze([
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'api-key',
  'x-auth-token',
  'x-access-token',
  'x-refresh-token',
  'x-csrf-token',
  'x-xsrf-token',
]);

export const REDACT_FORBIDDEN_KEYS = Object.freeze([
  '__proto__',
  'prototype',
  'constructor',
]);

export const REDACT_PATTERNS = Object.freeze({
  OPENAI_API_KEY: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{16,}\b/gu,
  BEARER_TOKEN: /\bBearer\s+[A-Za-z0-9._~+/-]+=*/giu,
  BASIC_AUTH: /\bBasic\s+[A-Za-z0-9+/]+=*/giu,
  JWT: /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/gu,
  AWS_ACCESS_KEY: /\bAKIA[0-9A-Z]{16}\b/gu,
  GITHUB_TOKEN: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/gu,
  GITHUB_FINE_GRAINED_TOKEN: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/gu,
  SLACK_TOKEN: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/gu,
  GOOGLE_API_KEY: /\bAIza[0-9A-Za-z_-]{30,}\b/gu,
  PRIVATE_KEY_BLOCK: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/gu,
  URL_PASSWORD: /:\/\/([^:/@\s]+):([^@\s]+)@/gu,
  EMAIL_CREDENTIAL_QUERY: /([?&](?:password|passwd|token|secret|api[_-]?key|access[_-]?token|refresh[_-]?token)=)[^&#\s]*/giu,
});

/**
 * ============================================================================
 * 2. ERROR CLASS
 * ============================================================================
 */

export class RedactError extends Error {
  constructor(
    code,
    message,
    details = {},
    options = {},
  ) {
    super(
      String(message || 'Redaction failed.'),
      options,
    );

    this.name = 'RedactError';

    this.code = String(
      code || REDACT_ERRORS.INVALID_INPUT,
    );

    this.details = sanitizeErrorDetails(details);

    Error.captureStackTrace?.(
      this,
      RedactError,
    );
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      details: this.details,
    };
  }
}

/**
 * ============================================================================
 * 3. INTERNAL HELPERS
 * ============================================================================
 */

function fail(
  code,
  message,
  details = {},
  cause,
) {
  throw new RedactError(
    code,
    message,
    details,
    cause ? { cause } : {},
  );
}

function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== 'object'
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function normalizeKey(key) {
  return String(key)
    .trim()
    .toLowerCase()
    .replace(/([a-z0-9])([A-Z])/gu, '$1-$2')
    .replace(/[_\s]+/gu, '-')
    .replace(/-+/gu, '-');
}

function isSensitiveKey(
  key,
  extraKeys = [],
) {
  const normalized = normalizeKey(key);

  if (
    REDACT_SENSITIVE_KEYS.includes(normalized) ||
    REDACT_SENSITIVE_HEADERS.includes(normalized)
  ) {
    return true;
  }

  if (
    /(?:^|[-_])(?:password|passwd|secret|token|credential|api[-_]?key|private[-_]?key|access[-_]?key)(?:$|[-_])/iu.test(normalized)
  ) {
    return true;
  }

  return extraKeys.some(
    (item) => normalizeKey(item) === normalized,
  );
}

function getOwnDataProperty(object, key) {
  const descriptor = Object.getOwnPropertyDescriptor(
    object,
    key,
  );

  if (!descriptor) {
    return {
      exists: false,
      value: undefined,
    };
  }

  if (!Object.hasOwn(descriptor, 'value')) {
    fail(
      REDACT_ERRORS.ACCESSOR_PROPERTY,
      'Accessor properties are not supported.',
    );
  }

  return {
    exists: true,
    value: descriptor.value,
  };
}

function sanitizeErrorDetails(details) {
  try {
    if (!isPlainObject(details)) {
      return Object.freeze({});
    }

    const output = Object.create(null);

    for (const key of Object.keys(details).slice(0, 20)) {
      if (
        REDACT_FORBIDDEN_KEYS.includes(key) ||
        isSensitiveKey(key)
      ) {
        continue;
      }

      const descriptor = Object.getOwnPropertyDescriptor(
        details,
        key,
      );

      if (
        !descriptor ||
        !Object.hasOwn(descriptor, 'value')
      ) {
        continue;
      }

      const value = descriptor.value;

      if (
        value === null ||
        typeof value === 'boolean' ||
        (
          typeof value === 'number' &&
          Number.isFinite(value)
        )
      ) {
        output[key] = value;
      } else if (typeof value === 'string') {
        output[key] = redactString(value).slice(0, 500);
      }
    }

    return Object.freeze(output);
  } catch {
    return Object.freeze({});
  }
}

function validateOptions(options = {}) {
  if (!isPlainObject(options)) {
    fail(
      REDACT_ERRORS.INVALID_OPTIONS,
      'Redaction options must be a plain object.',
    );
  }

  const config = {
    marker: options.marker ?? REDACT_DEFAULTS.REDACTION_MARKER,
    circularMarker: options.circularMarker ?? REDACT_DEFAULTS.CIRCULAR_MARKER,
    maxDepth: options.maxDepth ?? REDACT_DEFAULTS.MAX_DEPTH,
    maxObjectKeys: options.maxObjectKeys ?? REDACT_DEFAULTS.MAX_OBJECT_KEYS,
    maxArrayLength: options.maxArrayLength ?? REDACT_DEFAULTS.MAX_ARRAY_LENGTH,
    maxStringLength: options.maxStringLength ?? REDACT_DEFAULTS.MAX_STRING_LENGTH,
    maxTotalItems: options.maxTotalItems ?? REDACT_DEFAULTS.MAX_TOTAL_ITEMS,
    maxJSONBytes: options.maxJSONBytes ?? REDACT_DEFAULTS.MAX_JSON_BYTES,
    extraSensitiveKeys: options.extraSensitiveKeys ?? [],
    patterns: options.patterns ?? [],
    includeStack: options.includeStack ?? false,
    redactSensitive: options.redactSensitive ?? true,
    rejectCircular: options.rejectCircular ?? false,
    rejectUnsupported: options.rejectUnsupported ?? false,
    freeze: options.freeze ?? false,
  };

  for (const key of [
    'maxDepth',
    'maxObjectKeys',
    'maxArrayLength',
    'maxStringLength',
    'maxTotalItems',
    'maxJSONBytes',
  ]) {
    if (
      !Number.isSafeInteger(config[key]) ||
      config[key] < 1
    ) {
      fail(
        REDACT_ERRORS.INVALID_OPTIONS,
        `Invalid redaction option: ${key}.`,
      );
    }
  }

  for (const key of [
    'includeStack',
    'redactSensitive',
    'rejectCircular',
    'rejectUnsupported',
    'freeze',
  ]) {
    if (typeof config[key] !== 'boolean') {
      fail(
        REDACT_ERRORS.INVALID_OPTIONS,
        `${key} must be a boolean.`,
      );
    }
  }

  if (
    typeof config.marker !== 'string' ||
    config.marker.length === 0 ||
    config.marker.length > 100
  ) {
    fail(
      REDACT_ERRORS.INVALID_OPTIONS,
      'Invalid redaction marker.',
    );
  }

  if (
    typeof config.circularMarker !== 'string' ||
    config.circularMarker.length === 0 ||
    config.circularMarker.length > 100
  ) {
    fail(
      REDACT_ERRORS.INVALID_OPTIONS,
      'Invalid circular marker.',
    );
  }

  if (
    !Array.isArray(config.extraSensitiveKeys) ||
    !config.extraSensitiveKeys.every(
      (item) => typeof item === 'string',
    )
  ) {
    fail(
      REDACT_ERRORS.INVALID_OPTIONS,
      'extraSensitiveKeys must contain strings.',
    );
  }

  if (
    !Array.isArray(config.patterns) ||
    config.patterns.length > REDACT_DEFAULTS.MAX_PATTERN_COUNT
  ) {
    fail(
      REDACT_ERRORS.INVALID_OPTIONS,
      'Invalid custom redaction patterns.',
    );
  }

  for (const pattern of config.patterns) {
    if (
      !(pattern instanceof RegExp) ||
      pattern.source.length > 500
    ) {
      fail(
        REDACT_ERRORS.INVALID_PATTERN,
        'Custom redaction patterns must be regular expressions of bounded size.',
      );
    }
  }

  return config;
}

function escapeRegExp(value) {
  return value.replace(
    /[.*+?^${}()|[\]\\]/gu,
    '\\$&',
  );
}

function replacePattern(
  value,
  pattern,
  marker,
) {
  const safePattern = new RegExp(
    pattern.source,
    pattern.flags.replace(/[gy]/gu, ''),
  );

  return value.replace(
    safePattern,
    marker,
  );
}

function applySecretPatterns(
  value,
  config,
) {
  let result = value;

  for (const pattern of Object.values(REDACT_PATTERNS)) {
    result = replacePattern(
      result,
      pattern,
      config.marker,
    );
  }

  for (const pattern of config.patterns) {
    result = replacePattern(
      result,
      pattern,
      config.marker,
    );
  }

  return result;
}

/**
 * ============================================================================
 * 4. STRING REDACTION
 * ============================================================================
 */

export function redactString(
  value,
  options = {},
) {
  if (typeof value !== 'string') {
    fail(
      REDACT_ERRORS.INVALID_INPUT,
      'redactString expects a string.',
    );
  }

  const config = validateOptions(options);

  if (value.length > config.maxStringLength) {
    fail(
      REDACT_ERRORS.MAX_SIZE,
      'String exceeds the configured maximum length.',
    );
  }

  let result = value;

  result = applySecretPatterns(
    result,
    config,
  );

  return result;
}

export function redactText(
  value,
  options = {},
) {
  return redactString(
    value,
    options,
  ).replace(
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/gu,
    ' ',
  );
}

/**
 * ============================================================================
 * 5. SECRET VALUE REDACTION
 * ============================================================================
 */

export function redactSecret(
  value,
  options = {},
) {
  const config = validateOptions(options);

  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return value;
  }

  if (typeof value === 'string') {
    return config.marker;
  }

  if (
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return config.marker;
  }

  return config.marker;
}

export function redactCredential(
  value,
  options = {},
) {
  return redactSecret(
    value,
    options,
  );
}

export function isSensitiveField(key, options = {}) {
  const config = validateOptions(options);

  return isSensitiveKey(
    key,
    config.extraSensitiveKeys,
  );
}

/**
 * ============================================================================
 * 6. URL REDACTION
 * ============================================================================
 */

export function redactUrl(
  value,
  options = {},
) {
  const config = validateOptions(options);

  if (typeof value !== 'string') {
    fail(
      REDACT_ERRORS.INVALID_URL,
      'URL must be a string.',
    );
  }

  if (
    value.length === 0 ||
    value.length > REDACT_DEFAULTS.MAX_URL_LENGTH
  ) {
    fail(
      REDACT_ERRORS.INVALID_URL,
      'URL length is invalid.',
    );
  }

  let result;

  try {
    const url = new URL(value);

    if (url.username) {
      url.username = config.marker;
    }

    if (url.password) {
      url.password = config.marker;
    }

    const sensitiveQueryNames = [
      ...REDACT_SENSITIVE_KEYS,
      ...config.extraSensitiveKeys,
    ].map(normalizeKey);

    for (const key of [...url.searchParams.keys()]) {
      if (isSensitiveKey(key, config.extraSensitiveKeys)) {
        url.searchParams.set(
          key,
          config.marker,
        );
      }
    }

    // Remove fragments because they can contain session or access data.
    url.hash = '';

    result = url.toString();

    // Apply known token patterns to non-query URL components too.
    result = applySecretPatterns(
      result,
      config,
    );

    void sensitiveQueryNames;
  } catch (error) {
    if (error instanceof RedactError) {
      throw error;
    }

    // Do not return an unparsed URL after URL parsing fails.
    result = applySecretPatterns(
      value,
      config,
    );

    result = result.replace(
      /:\/\/([^:/@\s]+):([^@\s]+)@/gu,
      `://${config.marker}:${config.marker}@`,
    );

    result = result.replace(
      /([?&](?:password|passwd|token|secret|api[_-]?key|access[_-]?token|refresh[_-]?token)=)[^&#\s]*/giu,
      `$1${encodeURIComponent(config.marker)}`,
    );
  }

  return result;
}

/**
 * ============================================================================
 * 7. HEADER REDACTION
 * ============================================================================
 */

export function redactHeaderName(value) {
  if (typeof value !== 'string') {
    fail(
      REDACT_ERRORS.INVALID_HEADER,
      'Header name must be a string.',
    );
  }

  const name = value.trim().toLowerCase();

  if (
    !/^[!#$%&'*+.^_`|~0-9a-z-]+$/u.test(name)
  ) {
    fail(
      REDACT_ERRORS.INVALID_HEADER,
      'Header name is invalid.',
    );
  }

  return name;
}

export function redactHeaderValue(
  name,
  value,
  options = {},
) {
  const config = validateOptions(options);

  const normalizedName = redactHeaderName(name);

  if (isSensitiveKey(
    normalizedName,
    config.extraSensitiveKeys,
  )) {
    return config.marker;
  }

  if (typeof value !== 'string') {
    fail(
      REDACT_ERRORS.INVALID_HEADER,
      'Header value must be a string.',
    );
  }

  if (
    value.length > REDACT_DEFAULTS.MAX_HEADER_LENGTH ||
    /[\r\n\u0000]/u.test(value)
  ) {
    fail(
      REDACT_ERRORS.INVALID_HEADER,
      'Header value is invalid.',
    );
  }

  return redactString(
    value,
    {
      ...options,
      maxStringLength: Math.min(
        config.maxStringLength,
        REDACT_DEFAULTS.MAX_HEADER_LENGTH,
      ),
    },
  );
}

export function redactHeaders(
  headers,
  options = {},
) {
  const config = validateOptions(options);

  if (!isPlainObject(headers)) {
    fail(
      REDACT_ERRORS.INVALID_HEADER,
      'Headers must be a plain object.',
    );
  }

  const keys = Object.keys(headers);

  if (keys.length > config.maxObjectKeys) {
    fail(
      REDACT_ERRORS.MAX_SIZE,
      'Too many headers.',
    );
  }

  const result = Object.create(null);

  for (const key of keys) {
    const name = redactHeaderName(key);

    if (Object.hasOwn(result, name)) {
      fail(
        REDACT_ERRORS.INVALID_HEADER,
        'Duplicate normalized header names detected.',
      );
    }

    const { value } = getOwnDataProperty(
      headers,
      key,
    );

    result[name] = redactHeaderValue(
      name,
      value,
      options,
    );
  }

  return Object.freeze(result);
}

/**
 * ============================================================================
 * 8. RECURSIVE OBJECT REDACTION
 * ============================================================================
 */

export function redactObject(
  input,
  options = {},
) {
  const config = validateOptions(options);

  const seen = new WeakMap();

  const state = {
    items: 0,
  };

  function visit(
    value,
    depth,
    path,
  ) {
    state.items += 1;

    if (state.items > config.maxTotalItems) {
      fail(
        REDACT_ERRORS.MAX_SIZE,
        'Object exceeds the maximum total item count.',
        {
          path,
        },
      );
    }

    if (depth > config.maxDepth) {
      fail(
        REDACT_ERRORS.MAX_DEPTH,
        'Object exceeds the maximum redaction depth.',
        {
          path,
        },
      );
    }

    if (
      value === null ||
      typeof value === 'boolean'
    ) {
      return value;
    }

    if (typeof value === 'string') {
      if (value.length > config.maxStringLength) {
        fail(
          REDACT_ERRORS.MAX_SIZE,
          'String exceeds the maximum redaction length.',
          {
            path,
          },
        );
      }

      return redactString(
        value,
        {
          ...options,
          maxStringLength: config.maxStringLength,
        },
      );
    }

    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        return null;
      }

      return value;
    }

    if (
      typeof value === 'undefined' ||
      typeof value === 'function' ||
      typeof value === 'symbol' ||
      typeof value === 'bigint'
    ) {
      if (config.rejectUnsupported) {
        fail(
          REDACT_ERRORS.UNSUPPORTED_VALUE,
          'Unsupported value encountered during redaction.',
          {
            path,
          },
        );
      }

      return REDACT_DEFAULTS.OMITTED_MARKER;
    }

    if (typeof value !== 'object') {
      return REDACT_DEFAULTS.OMITTED_MARKER;
    }

    if (seen.has(value)) {
      if (config.rejectCircular) {
        fail(
          REDACT_ERRORS.CIRCULAR_REFERENCE,
          'Circular reference detected.',
          {
            path,
          },
        );
      }

      return config.circularMarker;
    }

    if (value instanceof Date) {
      return Number.isFinite(value.getTime())
        ? value.toISOString()
        : null;
    }

    if (Buffer.isBuffer(value)) {
      return '[BUFFER OMITTED]';
    }

    if (
      value instanceof ArrayBuffer ||
      ArrayBuffer.isView(value)
    ) {
      return '[BINARY DATA OMITTED]';
    }

    if (Array.isArray(value)) {
      if (value.length > config.maxArrayLength) {
        fail(
          REDACT_ERRORS.MAX_SIZE,
          'Array exceeds the maximum redaction length.',
          {
            path,
          },
        );
      }

      seen.set(value, path);

      const output = [];

      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(
          value,
          String(index),
        );

        if (!descriptor) {
          output.push(null);
          continue;
        }

        if (!Object.hasOwn(descriptor, 'value')) {
          fail(
            REDACT_ERRORS.ACCESSOR_PROPERTY,
            'Array accessors are not supported.',
            {
              path: `${path}[${index}]`,
            },
          );
        }

        output.push(
          visit(
            descriptor.value,
            depth + 1,
            `${path}[${index}]`,
          ),
        );
      }

      seen.delete(value);

      return output;
    }

    if (!isPlainObject(value)) {
      if (config.rejectUnsupported) {
        fail(
          REDACT_ERRORS.UNSUPPORTED_VALUE,
          'Only plain objects are supported.',
          {
            path,
          },
        );
      }

      return '[OBJECT OMITTED]';
    }

    const keys = Object.keys(value);

    if (keys.length > config.maxObjectKeys) {
      fail(
        REDACT_ERRORS.MAX_SIZE,
        'Object contains too many properties.',
        {
          path,
        },
      );
    }

    seen.set(value, path);

    const output = Object.create(null);

    for (const key of keys) {
      if (REDACT_FORBIDDEN_KEYS.includes(key)) {
        continue;
      }

      const descriptor = Object.getOwnPropertyDescriptor(
        value,
        key,
      );

      if (
        !descriptor ||
        !Object.hasOwn(descriptor, 'value')
      ) {
        fail(
          REDACT_ERRORS.ACCESSOR_PROPERTY,
          'Object accessor properties are not supported.',
          {
            path: `${path}.${key}`,
          },
        );
      }

      if (
        config.redactSensitive &&
        isSensitiveKey(
          key,
          config.extraSensitiveKeys,
        )
      ) {
        output[key] = config.marker;
        continue;
      }

      output[key] = visit(
        descriptor.value,
        depth + 1,
        `${path}.${key}`,
      );
    }

    seen.delete(value);

    return output;
  }

  const result = visit(
    input,
    0,
    '$',
  );

  return config.freeze
    ? deepFreeze(result)
    : result;
}

/**
 * ============================================================================
 * 9. JSON REDACTION
 * ============================================================================
 */

export function redactJSON(
  input,
  options = {},
) {
  const config = validateOptions(options);

  const redacted = redactObject(
    input,
    options,
  );

  let json;

  try {
    json = JSON.stringify(redacted);
  } catch (cause) {
    fail(
      REDACT_ERRORS.INVALID_INPUT,
      'Redacted object could not be serialized.',
      {},
      cause,
    );
  }

  if (typeof json !== 'string') {
    fail(
      REDACT_ERRORS.INVALID_INPUT,
      'Redacted object did not produce JSON.',
    );
  }

  const byteLength = Buffer.byteLength(
    json,
    'utf8',
  );

  if (byteLength > config.maxJSONBytes) {
    fail(
      REDACT_ERRORS.MAX_SIZE,
      'Redacted JSON exceeds the configured size limit.',
      {
        byteLength,
        maxJSONBytes: config.maxJSONBytes,
      },
    );
  }

  return {
    value: redacted,
    json,
    byteLength,
  };
}

export function redactJSONString(
  input,
  options = {},
) {
  return redactJSON(
    input,
    options,
  ).json;
}

/**
 * ============================================================================
 * 10. ERROR REDACTION
 * ============================================================================
 */

export function redactError(
  error,
  options = {},
) {
  const config = validateOptions(options);

  if (
    error === null ||
    typeof error !== 'object'
  ) {
    return Object.freeze({
      name: 'Error',
      message: 'An unexpected error occurred.',
      code: 'INTERNAL_ERROR',
    });
  }

  const name = (
    typeof error.name === 'string' &&
    /^[A-Za-z][A-Za-z0-9]*Error$/u.test(error.name)
  )
    ? error.name
    : 'Error';

  const message = (
    typeof error.message === 'string'
  )
    ? redactString(
        error.message.slice(
          0,
          REDACT_DEFAULTS.MAX_ERROR_MESSAGE_LENGTH,
        ),
        options,
      ).replace(/[\r\n\u0000]/gu, ' ')
    : 'An unexpected error occurred.';

  const code = (
    typeof error.code === 'string' &&
    /^[A-Z0-9_-]{1,100}$/u.test(error.code)
  )
    ? error.code
    : 'INTERNAL_ERROR';

  const status = (
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status <= 599
  )
    ? error.status
    : undefined;

  const result = {
    name,
    message,
    code,
    ...(status !== undefined ? { status } : {}),
  };

  if (config.includeStack && typeof error.stack === 'string') {
    result.stack = redactString(
      error.stack.slice(
        0,
        REDACT_DEFAULTS.MAX_ERROR_MESSAGE_LENGTH * 4,
      ),
      options,
    );
  }

  return Object.freeze(result);
}

/**
 * ============================================================================
 * 11. CONFIGURATION REDACTION
 * ============================================================================
 */

export function redactConfiguration(
  configuration,
  options = {},
) {
  if (!isPlainObject(configuration)) {
    fail(
      REDACT_ERRORS.INVALID_INPUT,
      'Configuration must be a plain object.',
    );
  }

  return redactObject(
    configuration,
    {
      ...options,
      redactSensitive: true,
      freeze: options.freeze ?? true,
    },
  );
}

/**
 * ============================================================================
 * 12. LOG METADATA REDACTION
 * ============================================================================
 */

export function redactLogMetadata(
  metadata,
  options = {},
) {
  if (
    metadata === null ||
    metadata === undefined
  ) {
    return Object.freeze({});
  }

  if (!isPlainObject(metadata)) {
    fail(
      REDACT_ERRORS.INVALID_INPUT,
      'Log metadata must be a plain object.',
    );
  }

  const result = redactObject(
    metadata,
    {
      ...options,
      redactSensitive: true,
      freeze: true,
    },
  );

  return result;
}

/**
 * ============================================================================
 * 13. AUTHENTICATION AND TOKEN HELPERS
 * ============================================================================
 */

export function redactAuthorization(
  value,
  options = {},
) {
  const config = validateOptions(options);

  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return value;
  }

  if (typeof value !== 'string') {
    return config.marker;
  }

  const input = value.trim();

  if (
    /^(?:Bearer|Basic)\s+/iu.test(input) ||
    input.length > 0
  ) {
    return config.marker;
  }

  return value;
}

export function redactToken(
  value,
  options = {},
) {
  return redactSecret(
    value,
    options,
  );
}

export function redactApiKey(
  value,
  options = {},
) {
  return redactSecret(
    value,
    options,
  );
}

/**
 * ============================================================================
 * 14. CONSTANT-TIME SECRET COMPARISON
 * ============================================================================
 *
 * This helper compares two non-empty strings without an early character
 * mismatch return. It does not validate credentials or authenticate users.
 */

export function safeSecretEquals(
  left,
  right,
) {
  if (
    typeof left !== 'string' ||
    typeof right !== 'string'
  ) {
    return false;
  }

  const leftBuffer = Buffer.from(left, 'utf8');

  const rightBuffer = Buffer.from(right, 'utf8');

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(
    leftBuffer,
    rightBuffer,
  );
}

/**
 * ============================================================================
 * 15. PUBLIC HELPERS
 * ============================================================================
 */

export function getRedactVersion() {
  return REDACT_VERSION;
}

export function getRedactStatus() {
  return Object.freeze({
    name: 'MedOrbits Redaction Utilities',
    version: REDACT_VERSION,
    available: true,
    runtime: 'node',
    module: 'esm',
    protections: Object.freeze({
      apiKeyRedaction: true,
      tokenRedaction: true,
      passwordRedaction: true,
      authorizationRedaction: true,
      urlCredentialRedaction: true,
      recursiveRedaction: true,
      circularReferenceHandling: true,
      accessorProtection: true,
      prototypePollutionProtection: true,
      boundedTraversal: true,
      inputMutation: false,
    }),
  });
}

/**
 * ============================================================================
 * 16. DEFAULT EXPORT
 * ============================================================================
 */

const redact = Object.freeze({
  REDACT_VERSION,
  REDACT_ERRORS,
  REDACT_DEFAULTS,
  REDACT_SENSITIVE_KEYS,
  REDACT_SENSITIVE_HEADERS,
  REDACT_FORBIDDEN_KEYS,
  REDACT_PATTERNS,

  RedactError,

  redactString,
  redactText,
  redactSecret,
  redactCredential,
  isSensitiveField,

  redactUrl,

  redactHeaderName,
  redactHeaderValue,
  redactHeaders,

  redactObject,
  redactJSON,
  redactJSONString,

  redactError,
  redactConfiguration,
  redactLogMetadata,

  redactAuthorization,
  redactToken,
  redactApiKey,

  safeSecretEquals,

  getRedactVersion,
  getRedactStatus,
});

export default redact;
