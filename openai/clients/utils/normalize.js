/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * General-purpose normalization utilities
 *
 * File          : /openai/clients/utils/normalize.js
 * Version       : 10.0.0
 * Project Ver   : 3.2.3
 * Runtime       : Node.js >= 22.19.0
 * Module        : ECMAScript Module
 *
 * ============================================================================
 * SECURITY POLICY
 * ============================================================================
 *
 * - Never evaluate user-supplied code.
 * - Reject prototype-pollution keys.
 * - Do not invoke arbitrary object getters.
 * - Do not expose credentials in normalized output.
 * - Bound recursive traversal.
 * - Avoid implicit coercion of arbitrary objects.
 * - Avoid mutating caller-owned objects.
 * - Handle circular references safely.
 *
 * ============================================================================
 */

import {
  randomUUID,
} from 'node:crypto';

/**
 * ============================================================================
 * 1. VERSION AND CONSTANTS
 * ============================================================================
 */

export const NORMALIZE_VERSION = '10.0.0';

export const NORMALIZE_ERRORS = Object.freeze({
  INVALID_INPUT: 'NORMALIZE_INVALID_INPUT',
  INVALID_TYPE: 'NORMALIZE_INVALID_TYPE',
  INVALID_OPTIONS: 'NORMALIZE_INVALID_OPTIONS',
  INVALID_IDENTIFIER: 'NORMALIZE_INVALID_IDENTIFIER',
  INVALID_URL: 'NORMALIZE_INVALID_URL',
  INVALID_HEADER: 'NORMALIZE_INVALID_HEADER',
  UNSAFE_KEY: 'NORMALIZE_UNSAFE_KEY',
  MAX_DEPTH_EXCEEDED: 'NORMALIZE_MAX_DEPTH_EXCEEDED',
  MAX_SIZE_EXCEEDED: 'NORMALIZE_MAX_SIZE_EXCEEDED',
  CIRCULAR_REFERENCE: 'NORMALIZE_CIRCULAR_REFERENCE',
  ACCESSOR_NOT_ALLOWED: 'NORMALIZE_ACCESSOR_NOT_ALLOWED',
  UNSUPPORTED_VALUE: 'NORMALIZE_UNSUPPORTED_VALUE',
});

export const NORMALIZE_DEFAULTS = Object.freeze({
  MAX_DEPTH: 12,
  MAX_ARRAY_LENGTH: 1000,
  MAX_OBJECT_KEYS: 1000,
  MAX_STRING_LENGTH: 100000,
  MAX_JSON_BYTES: 1024 * 1024,
  MAX_IDENTIFIER_LENGTH: 128,
  MIN_IDENTIFIER_LENGTH: 8,
  MAX_HEADER_LENGTH: 8192,
  MAX_URL_LENGTH: 4096,
  MAX_ERROR_MESSAGE_LENGTH: 2000,
  MAX_ERROR_STACK_LENGTH: 8000,
  MAX_KEY_LENGTH: 256,
  MAX_TOTAL_ITEMS: 10000,
});

export const NORMALIZE_FORBIDDEN_KEYS = Object.freeze([
  '__proto__',
  'prototype',
  'constructor',
]);

export const NORMALIZE_SENSITIVE_KEYS = Object.freeze([
  'authorization',
  'proxy-authorization',
  'password',
  'passwd',
  'secret',
  'client-secret',
  'api-key',
  'apikey',
  'access-token',
  'refresh-token',
  'id-token',
  'private-key',
  'cookie',
  'set-cookie',
  'session',
  'session-id',
  'credential',
  'credentials',
  'token',
  'openai-api-key',
  'database-url',
  'connection-string',
]);

export const NORMALIZE_HEADERS = Object.freeze({
  CORRELATION_ID: 'x-correlation-id',
  REQUEST_ID: 'x-request-id',
  TRACEPARENT: 'traceparent',
  TRACESTATE: 'tracestate',
  CONTENT_TYPE: 'content-type',
  ACCEPT: 'accept',
});

/**
 * ============================================================================
 * 2. ERROR CLASS
 * ============================================================================
 */

export class NormalizeError extends Error {
  constructor(
    code,
    message,
    details = {},
    options = {},
  ) {
    super(
      String(message || 'Normalization failed.'),
      options,
    );

    this.name = 'NormalizeError';

    this.code = String(
      code || NORMALIZE_ERRORS.INVALID_INPUT,
    );

    this.details = normalizeErrorDetails(details);

    Error.captureStackTrace?.(
      this,
      NormalizeError,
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
  throw new NormalizeError(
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

function isSafeInteger(value) {
  return (
    Number.isSafeInteger(value) &&
    Number.isFinite(value)
  );
}

function normalizeErrorDetails(value) {
  try {
    if (!isPlainObject(value)) {
      return Object.freeze({});
    }

    const result = Object.create(null);

    for (const key of Object.keys(value).slice(0, 30)) {
      if (
        NORMALIZE_FORBIDDEN_KEYS.includes(key) ||
        isSensitiveKey(key)
      ) {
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
        continue;
      }

      const item = descriptor.value;

      if (
        item === null ||
        typeof item === 'string' ||
        typeof item === 'boolean' ||
        (
          typeof item === 'number' &&
          Number.isFinite(item)
        )
      ) {
        result[key] = item;
      }
    }

    return Object.freeze(result);
  } catch {
    return Object.freeze({});
  }
}

function normalizeKey(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/\s+/g, '-');
}

function isSensitiveKey(key) {
  const normalized = normalizeKey(key);

  return NORMALIZE_SENSITIVE_KEYS.some(
    (sensitive) => {
      return (
        normalized === sensitive ||
        normalized.endsWith(`-${sensitive}`) ||
        normalized.startsWith(`${sensitive}-`)
      );
    },
  );
}

function assertSafeKey(key, options = {}) {
  if (typeof key !== 'string') {
    fail(
      NORMALIZE_ERRORS.UNSAFE_KEY,
      'Object keys must be strings.',
    );
  }

  if (
    key.length === 0 ||
    key.length > (
      options.maxKeyLength ??
      NORMALIZE_DEFAULTS.MAX_KEY_LENGTH
    )
  ) {
    fail(
      NORMALIZE_ERRORS.UNSAFE_KEY,
      'Object key length is invalid.',
    );
  }

  if (
    NORMALIZE_FORBIDDEN_KEYS.includes(key) ||
    key.includes('\u0000')
  ) {
    fail(
      NORMALIZE_ERRORS.UNSAFE_KEY,
      'Unsafe object key detected.',
      {
        key: key.slice(0, 80),
      },
    );
  }

  return key;
}

function getDataProperty(
  object,
  key,
) {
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
      NORMALIZE_ERRORS.ACCESSOR_NOT_ALLOWED,
      'Accessor properties are not supported.',
      {
        key,
      },
    );
  }

  return {
    exists: true,
    value: descriptor.value,
  };
}

function normalizeOptions(options = {}) {
  if (!isPlainObject(options)) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Normalization options must be a plain object.',
    );
  }

  return {
    maxDepth: options.maxDepth ??
      NORMALIZE_DEFAULTS.MAX_DEPTH,

    maxArrayLength: options.maxArrayLength ??
      NORMALIZE_DEFAULTS.MAX_ARRAY_LENGTH,

    maxObjectKeys: options.maxObjectKeys ??
      NORMALIZE_DEFAULTS.MAX_OBJECT_KEYS,

    maxStringLength: options.maxStringLength ??
      NORMALIZE_DEFAULTS.MAX_STRING_LENGTH,

    maxJSONBytes: options.maxJSONBytes ??
      NORMALIZE_DEFAULTS.MAX_JSON_BYTES,

    maxKeyLength: options.maxKeyLength ??
      NORMALIZE_DEFAULTS.MAX_KEY_LENGTH,

    maxTotalItems: options.maxTotalItems ??
      NORMALIZE_DEFAULTS.MAX_TOTAL_ITEMS,

    redactSensitive: options.redactSensitive ?? true,

    rejectCircular: options.rejectCircular ?? true,

    rejectUnsupported: options.rejectUnsupported ?? true,

    allowDate: options.allowDate ?? true,

    allowBuffer: options.allowBuffer ?? false,

    allowBigInt: options.allowBigInt ?? false,

    freeze: options.freeze ?? false,

    arrayMode: options.arrayMode ?? 'preserve',

    undefinedMode: options.undefinedMode ?? 'omit',

    circularMode: options.circularMode ?? 'reject',
  };
}

function validateOptions(options) {
  const normalized = normalizeOptions(options);

  const numericOptions = [
    'maxDepth',
    'maxArrayLength',
    'maxObjectKeys',
    'maxStringLength',
    'maxJSONBytes',
    'maxKeyLength',
    'maxTotalItems',
  ];

  for (const key of numericOptions) {
    if (
      !isSafeInteger(normalized[key]) ||
      normalized[key] < 1
    ) {
      fail(
        NORMALIZE_ERRORS.INVALID_OPTIONS,
        `Invalid normalization option: ${key}.`,
      );
    }
  }

  const booleanOptions = [
    'redactSensitive',
    'rejectCircular',
    'rejectUnsupported',
    'allowDate',
    'allowBuffer',
    'allowBigInt',
    'freeze',
  ];

  for (const key of booleanOptions) {
    if (typeof normalized[key] !== 'boolean') {
      fail(
        NORMALIZE_ERRORS.INVALID_OPTIONS,
        `Invalid boolean option: ${key}.`,
      );
    }
  }

  if (
    !['preserve', 'compact'].includes(
      normalized.arrayMode,
    )
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Invalid arrayMode option.',
    );
  }

  if (
    !['omit', 'null', 'reject'].includes(
      normalized.undefinedMode,
    )
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Invalid undefinedMode option.',
    );
  }

  if (
    !['reject', 'marker'].includes(
      normalized.circularMode,
    )
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Invalid circularMode option.',
    );
  }

  if (
    normalized.circularMode === 'marker' &&
    normalized.rejectCircular
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Circular marker mode requires rejectCircular=false.',
    );
  }

  return normalized;
}

function deepFreeze(value, seen = new WeakSet()) {
  if (
    value === null ||
    typeof value !== 'object' ||
    seen.has(value)
  ) {
    return value;
  }

  seen.add(value);

  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(
      value,
      key,
    );

    if (
      descriptor &&
      Object.hasOwn(descriptor, 'value')
    ) {
      deepFreeze(
        descriptor.value,
        seen,
      );
    }
  }

  return Object.freeze(value);
}

/**
 * ============================================================================
 * 4. STRING NORMALIZATION
 * ============================================================================
 */

export function normalizeString(
  value,
  options = {},
) {
  const config = validateOptions(options);

  if (typeof value !== 'string') {
    fail(
      NORMALIZE_ERRORS.INVALID_TYPE,
      'Expected a string.',
    );
  }

  if (value.length > config.maxStringLength) {
    fail(
      NORMALIZE_ERRORS.MAX_SIZE_EXCEEDED,
      'String exceeds the configured maximum length.',
    );
  }

  const {
    trim = true,
    lowercase = false,
    uppercase = false,
    collapseWhitespace = false,
    unicodeNormalization = 'NFC',
    allowEmpty = true,
  } = options;

  if (
    typeof trim !== 'boolean' ||
    typeof lowercase !== 'boolean' ||
    typeof uppercase !== 'boolean' ||
    typeof collapseWhitespace !== 'boolean' ||
    typeof allowEmpty !== 'boolean'
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Invalid string normalization options.',
    );
  }

  if (lowercase && uppercase) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'lowercase and uppercase cannot both be enabled.',
    );
  }

  let result = value;

  if (unicodeNormalization !== false) {
    if (
      !['NFC', 'NFD', 'NFKC', 'NFKD'].includes(
        unicodeNormalization,
      )
    ) {
      fail(
        NORMALIZE_ERRORS.INVALID_OPTIONS,
        'Invalid Unicode normalization form.',
      );
    }

    result = result.normalize(
      unicodeNormalization,
    );
  }

  if (trim) {
    result = result.trim();
  }

  if (collapseWhitespace) {
    result = result.replace(/\s+/gu, ' ');
  }

  if (lowercase) {
    result = result.toLowerCase();
  }

  if (uppercase) {
    result = result.toUpperCase();
  }

  if (!allowEmpty && result.length === 0) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Empty strings are not allowed.',
    );
  }

  return result;
}

export function normalizeOptionalString(
  value,
  options = {},
) {
  if (
    value === undefined ||
    value === null
  ) {
    return null;
  }

  return normalizeString(
    value,
    options,
  );
}

export function normalizeText(
  value,
  options = {},
) {
  return normalizeString(
    value,
    {
      ...options,
      trim: true,
      collapseWhitespace: true,
      unicodeNormalization: 'NFC',
    },
  );
}

/**
 * ============================================================================
 * 5. IDENTIFIER NORMALIZATION
 * ============================================================================
 */

const IDENTIFIER_PATTERN =
  /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;

export function normalizeIdentifier(
  value,
  options = {},
) {
  const config = validateOptions(options);

  const {
    minLength = NORMALIZE_DEFAULTS.MIN_IDENTIFIER_LENGTH,
    maxLength = NORMALIZE_DEFAULTS.MAX_IDENTIFIER_LENGTH,
    lowercase = false,
    pattern = IDENTIFIER_PATTERN,
  } = options;

  if (
    !Number.isSafeInteger(minLength) ||
    !Number.isSafeInteger(maxLength) ||
    minLength < 1 ||
    maxLength < minLength ||
    maxLength > config.maxStringLength
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Invalid identifier length limits.',
    );
  }

  if (typeof value !== 'string') {
    fail(
      NORMALIZE_ERRORS.INVALID_IDENTIFIER,
      'Identifier must be a string.',
    );
  }

  const result = value.trim();

  if (
    result.length < minLength ||
    result.length > maxLength
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_IDENTIFIER,
      'Identifier length is invalid.',
    );
  }

  if (
    !(pattern instanceof RegExp) ||
    pattern.global ||
    pattern.sticky
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Identifier pattern must be a non-global regular expression.',
    );
  }

  if (!pattern.test(result)) {
    fail(
      NORMALIZE_ERRORS.INVALID_IDENTIFIER,
      'Identifier contains unsupported characters.',
    );
  }

  return lowercase
    ? result.toLowerCase()
    : result;
}

export function normalizeRequestId(value) {
  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return randomUUID();
  }

  return normalizeIdentifier(
    value,
    {
      minLength: 8,
      maxLength: 128,
    },
  );
}

export function normalizeCorrelationId(value) {
  return normalizeIdentifier(
    value,
    {
      minLength: 8,
      maxLength: 128,
    },
  );
}

/**
 * ============================================================================
 * 6. EMAIL NORMALIZATION
 * ============================================================================
 */

export function normalizeEmail(
  value,
  options = {},
) {
  const {
    lowercase = true,
    allowInternationalDomain = true,
  } = options;

  if (typeof value !== 'string') {
    fail(
      NORMALIZE_ERRORS.INVALID_TYPE,
      'Email address must be a string.',
    );
  }

  const email = value.trim();

  if (
    email.length === 0 ||
    email.length > 254 ||
    /[\s\u0000-\u001f\u007f]/u.test(email)
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Email address is invalid.',
    );
  }

  const at = email.lastIndexOf('@');

  if (
    at <= 0 ||
    at !== email.indexOf('@') ||
    at === email.length - 1
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Email address is invalid.',
    );
  }

  const local = email.slice(0, at);

  const domain = email.slice(at + 1);

  if (
    local.length > 64 ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..')
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Email local part is invalid.',
    );
  }

  if (
    !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/u.test(local)
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Email local part contains unsupported characters.',
    );
  }

  const asciiDomain = domain
    .toLowerCase();

  if (
    !allowInternationalDomain &&
    /[^\x00-\x7F]/u.test(asciiDomain)
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'International email domains are disabled.',
    );
  }

  const labels = asciiDomain.split('.');

  if (
    labels.length < 2 ||
    labels.some(
      (label) => (
        label.length === 0 ||
        label.length > 63 ||
        !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/u.test(label)
      ),
    )
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Email domain is invalid.',
    );
  }

  const result = `${local}@${asciiDomain}`;

  return lowercase
    ? result.toLowerCase()
    : result;
}

/**
 * ============================================================================
 * 7. URL NORMALIZATION
 * ============================================================================
 */

export function normalizeUrl(
  value,
  options = {},
) {
  const {
    allowedProtocols = ['https:'],
    allowCredentials = false,
    allowLocalhost = false,
    removeHash = false,
    removeTrailingSlash = false,
  } = options;

  if (typeof value !== 'string') {
    fail(
      NORMALIZE_ERRORS.INVALID_URL,
      'URL must be a string.',
    );
  }

  const input = value.trim();

  if (
    input.length === 0 ||
    input.length > NORMALIZE_DEFAULTS.MAX_URL_LENGTH ||
    /[\u0000-\u0020\u007f]/u.test(input)
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_URL,
      'URL is invalid.',
    );
  }

  if (!Array.isArray(allowedProtocols)) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'allowedProtocols must be an array.',
    );
  }

  let url;

  try {
    url = new URL(input);
  } catch (cause) {
    fail(
      NORMALIZE_ERRORS.INVALID_URL,
      'URL could not be parsed.',
      {},
      cause,
    );
  }

  if (!allowedProtocols.includes(url.protocol)) {
    fail(
      NORMALIZE_ERRORS.INVALID_URL,
      'URL protocol is not permitted.',
    );
  }

  if (
    !allowCredentials &&
    (url.username || url.password)
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_URL,
      'URLs containing credentials are not permitted.',
    );
  }

  const hostname = url.hostname.toLowerCase();

  const localHosts = [
    'localhost',
    '127.0.0.1',
    '[::1]',
  ];

  if (
    !allowLocalhost &&
    (
      localHosts.includes(hostname) ||
      hostname.endsWith('.localhost')
    )
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_URL,
      'Localhost URLs are not permitted.',
    );
  }

  if (removeHash) {
    url.hash = '';
  }

  if (
    removeTrailingSlash &&
    url.pathname.length > 1
  ) {
    url.pathname = url.pathname.replace(/\/+$/u, '');
  }

  return url.toString();
}

/**
 * ============================================================================
 * 8. HEADER NORMALIZATION
 * ============================================================================
 */

const HEADER_NAME_PATTERN =
  /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/u;

export function normalizeHeaderName(value) {
  if (typeof value !== 'string') {
    fail(
      NORMALIZE_ERRORS.INVALID_HEADER,
      'Header name must be a string.',
    );
  }

  const name = value.trim().toLowerCase();

  if (
    name.length === 0 ||
    name.length > 256 ||
    !HEADER_NAME_PATTERN.test(name)
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_HEADER,
      'Header name is invalid.',
    );
  }

  return name;
}

export function normalizeHeaderValue(value) {
  if (typeof value !== 'string') {
    fail(
      NORMALIZE_ERRORS.INVALID_HEADER,
      'Header value must be a string.',
    );
  }

  if (
    value.length > NORMALIZE_DEFAULTS.MAX_HEADER_LENGTH ||
    /[\r\n\u0000]/u.test(value)
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_HEADER,
      'Header value is invalid.',
    );
  }

  return value.trim();
}

export function normalizeHeaders(
  headers,
  options = {},
) {
  if (!isPlainObject(headers)) {
    fail(
      NORMALIZE_ERRORS.INVALID_HEADER,
      'Headers must be supplied as a plain object.',
    );
  }

  const {
    redactSensitive = true,
    allowDuplicateNames = false,
  } = options;

  if (typeof redactSensitive !== 'boolean') {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'redactSensitive must be a boolean.',
    );
  }

  if (typeof allowDuplicateNames !== 'boolean') {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'allowDuplicateNames must be a boolean.',
    );
  }

  const result = Object.create(null);

  const normalizedNames = new Set();

  for (const key of Object.keys(headers)) {
    const name = normalizeHeaderName(key);

    if (
      normalizedNames.has(name) &&
      !allowDuplicateNames
    ) {
      fail(
        NORMALIZE_ERRORS.INVALID_HEADER,
        'Duplicate normalized header names detected.',
      );
    }

    normalizedNames.add(name);

    const { value, exists } = getDataProperty(
      headers,
      key,
    );

    if (!exists) {
      continue;
    }

    if (
      redactSensitive &&
      isSensitiveKey(name)
    ) {
      result[name] = '[REDACTED]';
      continue;
    }

    if (Array.isArray(value)) {
      if (
        value.length > 100 ||
        !value.every(
          (item) => typeof item === 'string',
        )
      ) {
        fail(
          NORMALIZE_ERRORS.INVALID_HEADER,
          'Header array contains invalid values.',
        );
      }

      result[name] = value.map(
        normalizeHeaderValue,
      );

      continue;
    }

    result[name] = normalizeHeaderValue(value);
  }

  return Object.freeze(result);
}

/**
 * ============================================================================
 * 9. OBJECT NORMALIZATION
 * ============================================================================
 */

export function normalizeObject(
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
    inArray = false,
  ) {
    state.items += 1;

    if (state.items > config.maxTotalItems) {
      fail(
        NORMALIZE_ERRORS.MAX_SIZE_EXCEEDED,
        'Object exceeds the maximum total item count.',
      );
    }

    if (depth > config.maxDepth) {
      fail(
        NORMALIZE_ERRORS.MAX_DEPTH_EXCEEDED,
        'Object exceeds the maximum normalization depth.',
      );
    }

    if (value === null) {
      return null;
    }

    if (typeof value === 'string') {
      if (value.length > config.maxStringLength) {
        fail(
          NORMALIZE_ERRORS.MAX_SIZE_EXCEEDED,
          'String exceeds the maximum length.',
          {
            path,
          },
        );
      }

      return value;
    }

    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        fail(
          NORMALIZE_ERRORS.UNSUPPORTED_VALUE,
          'Non-finite numbers are not supported.',
          {
            path,
          },
        );
      }

      return value;
    }

    if (typeof value === 'undefined') {
      if (config.undefinedMode === 'null') {
        return null;
      }

      if (config.undefinedMode === 'reject') {
        fail(
          NORMALIZE_ERRORS.UNSUPPORTED_VALUE,
          'Undefined values are not permitted.',
          {
            path,
          },
        );
      }

      return OMIT;
    }

    if (typeof value === 'bigint') {
      if (!config.allowBigInt) {
        fail(
          NORMALIZE_ERRORS.UNSUPPORTED_VALUE,
          'BigInt values are not supported.',
          {
            path,
          },
        );
      }

      return value.toString();
    }

    if (
      typeof value === 'function' ||
      typeof value === 'symbol'
    ) {
      if (config.rejectUnsupported) {
        fail(
          NORMALIZE_ERRORS.UNSUPPORTED_VALUE,
          'Functions and symbols are not supported.',
          {
            path,
          },
        );
      }

      return OMIT;
    }

    if (typeof value !== 'object') {
      return OMIT;
    }

    if (seen.has(value)) {
      if (
        config.rejectCircular ||
        config.circularMode === 'reject'
      ) {
        fail(
          NORMALIZE_ERRORS.CIRCULAR_REFERENCE,
          'Circular reference detected.',
          {
            path,
          },
        );
      }

      return '[Circular]';
    }

    if (Buffer.isBuffer(value)) {
      if (!config.allowBuffer) {
        fail(
          NORMALIZE_ERRORS.UNSUPPORTED_VALUE,
          'Buffer values are not supported.',
          {
            path,
          },
        );
      }

      return value.toString('base64');
    }

    if (value instanceof Date) {
      if (!config.allowDate) {
        fail(
          NORMALIZE_ERRORS.UNSUPPORTED_VALUE,
          'Date values are not supported.',
          {
            path,
          },
        );
      }

      if (!Number.isFinite(value.getTime())) {
        fail(
          NORMALIZE_ERRORS.UNSUPPORTED_VALUE,
          'Invalid Date value.',
          {
            path,
          },
        );
      }

      return value.toISOString();
    }

    if (ArrayBuffer.isView(value)) {
      fail(
        NORMALIZE_ERRORS.UNSUPPORTED_VALUE,
        'Typed arrays are not supported.',
        {
          path,
        },
      );
    }

    if (value instanceof ArrayBuffer) {
      fail(
        NORMALIZE_ERRORS.UNSUPPORTED_VALUE,
        'ArrayBuffer values are not supported.',
        {
          path,
        },
      );
    }

    if (Array.isArray(value)) {
      if (value.length > config.maxArrayLength) {
        fail(
          NORMALIZE_ERRORS.MAX_SIZE_EXCEEDED,
          'Array exceeds the maximum length.',
          {
            path,
          },
        );
      }

      seen.set(value, path);

      const result = [];

      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(
          value,
          String(index),
        );

        if (!descriptor) {
          if (config.arrayMode === 'preserve') {
            result.push(null);
          }

          continue;
        }

        if (!Object.hasOwn(descriptor, 'value')) {
          fail(
            NORMALIZE_ERRORS.ACCESSOR_NOT_ALLOWED,
            'Array accessor properties are not supported.',
            {
              path: `${path}[${index}]`,
            },
          );
        }

        const normalized = visit(
          descriptor.value,
          depth + 1,
          `${path}[${index}]`,
          true,
        );

        if (normalized === OMIT) {
          if (config.arrayMode === 'preserve') {
            result.push(null);
          }

          continue;
        }

        result.push(normalized);
      }

      seen.delete(value);

      return result;
    }

    if (!isPlainObject(value)) {
      if (config.rejectUnsupported) {
        fail(
          NORMALIZE_ERRORS.UNSUPPORTED_VALUE,
          'Only plain objects are supported.',
          {
            path,
          },
        );
      }

      return OMIT;
    }

    const keys = Object.keys(value);

    if (keys.length > config.maxObjectKeys) {
      fail(
        NORMALIZE_ERRORS.MAX_SIZE_EXCEEDED,
        'Object contains too many properties.',
        {
          path,
        },
      );
    }

    seen.set(value, path);

    const result = Object.create(null);

    for (const key of keys) {
      assertSafeKey(
        key,
        config,
      );

      const descriptor = Object.getOwnPropertyDescriptor(
        value,
        key,
      );

      if (
        !descriptor ||
        !Object.hasOwn(descriptor, 'value')
      ) {
        fail(
          NORMALIZE_ERRORS.ACCESSOR_NOT_ALLOWED,
          'Object accessor properties are not supported.',
          {
            path: `${path}.${key}`,
          },
        );
      }

      if (
        config.redactSensitive &&
        isSensitiveKey(key)
      ) {
        result[key] = '[REDACTED]';
        continue;
      }

      const normalized = visit(
        descriptor.value,
        depth + 1,
        `${path}.${key}`,
      );

      if (normalized === OMIT) {
        continue;
      }

      result[key] = normalized;
    }

    seen.delete(value);

    return result;
  }

  const normalized = visit(
    input,
    0,
    '$',
  );

  if (normalized === OMIT) {
    return undefined;
  }

  return config.freeze
    ? deepFreeze(normalized)
    : normalized;
}

const OMIT = Symbol('normalize.omit');

/**
 * ============================================================================
 * 10. JSON NORMALIZATION
 * ============================================================================
 */

export function normalizeJSON(
  input,
  options = {},
) {
  const config = validateOptions(options);

  const normalized = normalizeObject(
    input,
    {
      ...config,
      allowBigInt: false,
      allowBuffer: false,
    },
  );

  let serialized;

  try {
    serialized = JSON.stringify(normalized);
  } catch (cause) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Value could not be serialized as JSON.',
      {},
      cause,
    );
  }

  if (typeof serialized !== 'string') {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Value does not produce valid JSON.',
    );
  }

  const byteLength = Buffer.byteLength(
    serialized,
    'utf8',
  );

  if (byteLength > config.maxJSONBytes) {
    fail(
      NORMALIZE_ERRORS.MAX_SIZE_EXCEEDED,
      'JSON payload exceeds the configured byte limit.',
      {
        byteLength,
        maxJSONBytes: config.maxJSONBytes,
      },
    );
  }

  return {
    value: normalized,
    json: serialized,
    byteLength,
  };
}

export function normalizeJSONString(
  input,
  options = {},
) {
  const {
    value,
    json,
  } = normalizeJSON(
    input,
    options,
  );

  void value;

  return json;
}

export function getNormalizedJSONSize(
  input,
  options = {},
) {
  return normalizeJSON(
    input,
    options,
  ).byteLength;
}

/**
 * ============================================================================
 * 11. ERROR NORMALIZATION
 * ============================================================================
 */

export function normalizeError(error) {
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
    ? error.message
        .slice(0, NORMALIZE_DEFAULTS.MAX_ERROR_MESSAGE_LENGTH)
        .replace(/[\r\n\u0000]/gu, ' ')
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

  return Object.freeze({
    name,
    message,
    code,
    ...(status !== undefined ? { status } : {}),
  });
}

export function normalizeErrorMessage(
  value,
  options = {},
) {
  const {
    fallback = 'An unexpected error occurred.',
    maxLength = NORMALIZE_DEFAULTS.MAX_ERROR_MESSAGE_LENGTH,
  } = options;

  if (
    !Number.isSafeInteger(maxLength) ||
    maxLength < 1
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Invalid error message length.',
    );
  }

  if (typeof value !== 'string') {
    return fallback;
  }

  return value
    .replace(/[\r\n\u0000]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, maxLength) || fallback;
}

/**
 * ============================================================================
 * 12. NUMERIC NORMALIZATION
 * ============================================================================
 */

export function normalizeNumber(
  value,
  options = {},
) {
  const {
    min = Number.MIN_SAFE_INTEGER,
    max = Number.MAX_SAFE_INTEGER,
    integer = false,
    fallback,
  } = options;

  let number = value;

  if (
    typeof number === 'string' &&
    number.trim() !== ''
  ) {
    number = Number(number.trim());
  }

  if (
    typeof number !== 'number' ||
    !Number.isFinite(number)
  ) {
    if (fallback !== undefined) {
      return fallback;
    }

    fail(
      NORMALIZE_ERRORS.INVALID_TYPE,
      'Expected a finite number.',
    );
  }

  if (
    number < min ||
    number > max ||
    (integer && !Number.isSafeInteger(number))
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Number is outside the permitted range.',
    );
  }

  return number;
}

export function normalizeBoolean(
  value,
  options = {},
) {
  const {
    fallback,
  } = options;

  if (typeof value === 'boolean') {
    return value;
  }

  if (value === 1 || value === '1' || value === 'true') {
    return true;
  }

  if (value === 0 || value === '0' || value === 'false') {
    return false;
  }

  if (fallback !== undefined) {
    if (typeof fallback !== 'boolean') {
      fail(
        NORMALIZE_ERRORS.INVALID_OPTIONS,
        'Boolean fallback must be a boolean.',
      );
    }

    return fallback;
  }

  fail(
    NORMALIZE_ERRORS.INVALID_TYPE,
    'Expected a boolean value.',
  );
}

/**
 * ============================================================================
 * 13. ENUM AND ARRAY NORMALIZATION
 * ============================================================================
 */

export function normalizeEnum(
  value,
  allowedValues,
  options = {},
) {
  if (
    !Array.isArray(allowedValues) ||
    allowedValues.length === 0
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Enum values must be a non-empty array.',
    );
  }

  const normalized = options.caseInsensitive &&
    typeof value === 'string'
    ? value.toLowerCase()
    : value;

  const match = allowedValues.find(
    (candidate) => {
      const comparable = (
        options.caseInsensitive &&
        typeof candidate === 'string'
      )
        ? candidate.toLowerCase()
        : candidate;

      return Object.is(
        comparable,
        normalized,
      );
    },
  );

  if (match === undefined) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Value is not part of the allowed enumeration.',
    );
  }

  return match;
}

export function normalizeArray(
  value,
  options = {},
) {
  if (!Array.isArray(value)) {
    fail(
      NORMALIZE_ERRORS.INVALID_TYPE,
      'Expected an array.',
    );
  }

  const {
    maxLength = NORMALIZE_DEFAULTS.MAX_ARRAY_LENGTH,
    unique = false,
    compact = false,
    normalizeItem,
  } = options;

  if (
    !Number.isSafeInteger(maxLength) ||
    maxLength < 1
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Invalid array maximum length.',
    );
  }

  if (value.length > maxLength) {
    fail(
      NORMALIZE_ERRORS.MAX_SIZE_EXCEEDED,
      'Array exceeds the maximum length.',
    );
  }

  if (
    normalizeItem !== undefined &&
    typeof normalizeItem !== 'function'
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'normalizeItem must be a function.',
    );
  }

  const result = [];

  for (let index = 0; index < value.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(
      value,
      String(index),
    );

    if (!descriptor) {
      if (!compact) {
        result.push(null);
      }

      continue;
    }

    if (!Object.hasOwn(descriptor, 'value')) {
      fail(
        NORMALIZE_ERRORS.ACCESSOR_NOT_ALLOWED,
        'Array accessors are not supported.',
      );
    }

    const item = normalizeItem
      ? normalizeItem(descriptor.value, index)
      : descriptor.value;

    if (item === undefined && compact) {
      continue;
    }

    result.push(item);
  }

  if (unique) {
    const seen = new Set();

    for (const item of result) {
      if (seen.has(item)) {
        fail(
          NORMALIZE_ERRORS.INVALID_INPUT,
          'Duplicate array values are not permitted.',
        );
      }

      seen.add(item);
    }
  }

  return result;
}

/**
 * ============================================================================
 * 14. SAFE CONFIGURATION NORMALIZATION
 * ============================================================================
 */

export function normalizeConfiguration(
  configuration,
  options = {},
) {
  if (!isPlainObject(configuration)) {
    fail(
      NORMALIZE_ERRORS.INVALID_TYPE,
      'Configuration must be a plain object.',
    );
  }

  const {
    allowedKeys,
    requiredKeys = [],
    defaults = {},
    rejectUnknown = true,
    redactSensitive = true,
  } = options;

  if (
    allowedKeys !== undefined &&
    (
      !Array.isArray(allowedKeys) ||
      !allowedKeys.every(
        (key) => typeof key === 'string',
      )
    )
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'allowedKeys must be an array of strings.',
    );
  }

  if (
    !Array.isArray(requiredKeys) ||
    !requiredKeys.every(
      (key) => typeof key === 'string',
    )
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'requiredKeys must be an array of strings.',
    );
  }

  if (
    typeof rejectUnknown !== 'boolean' ||
    typeof redactSensitive !== 'boolean'
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Configuration options must be boolean.',
    );
  }

  if (!isPlainObject(defaults)) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Configuration defaults must be a plain object.',
    );
  }

  const result = Object.create(null);

  for (const key of Object.keys(defaults)) {
    assertSafeKey(key);

    const descriptor = Object.getOwnPropertyDescriptor(
      defaults,
      key,
    );

    if (
      !descriptor ||
      !Object.hasOwn(descriptor, 'value')
    ) {
      fail(
        NORMALIZE_ERRORS.ACCESSOR_NOT_ALLOWED,
        'Configuration default accessors are not supported.',
      );
    }

    result[key] = descriptor.value;
  }

  for (const key of Object.keys(configuration)) {
    assertSafeKey(key);

    if (
      allowedKeys &&
      !allowedKeys.includes(key)
    ) {
      if (rejectUnknown) {
        fail(
          NORMALIZE_ERRORS.INVALID_INPUT,
          'Unknown configuration property.',
          {
            key,
          },
        );
      }

      continue;
    }

    const descriptor = Object.getOwnPropertyDescriptor(
      configuration,
      key,
    );

    if (
      !descriptor ||
      !Object.hasOwn(descriptor, 'value')
    ) {
      fail(
        NORMALIZE_ERRORS.ACCESSOR_NOT_ALLOWED,
        'Configuration accessor properties are not supported.',
        {
          key,
        },
      );
    }

    if (
      redactSensitive &&
      isSensitiveKey(key)
    ) {
      result[key] = '[REDACTED]';
      continue;
    }

    result[key] = descriptor.value;
  }

  for (const key of requiredKeys) {
    if (
      !Object.hasOwn(result, key) ||
      result[key] === undefined ||
      result[key] === null
    ) {
      fail(
        NORMALIZE_ERRORS.INVALID_INPUT,
        'Required configuration property is missing.',
        {
          key,
        },
      );
    }
  }

  return normalizeObject(
    result,
    {
      redactSensitive,
      freeze: true,
    },
  );
}

/**
 * ============================================================================
 * 15. DIAGNOSTIC AND STATUS HELPERS
 * ============================================================================
 */

export function normalizeStatus(
  value,
  options = {},
) {
  const allowedStatuses = options.allowedStatuses ?? [
    'healthy',
    'degraded',
    'unhealthy',
    'unknown',
    'initializing',
    'ready',
    'closing',
    'closed',
    'error',
  ];

  return normalizeEnum(
    typeof value === 'string'
      ? value.toLowerCase().trim()
      : value,
    allowedStatuses,
    {
      caseInsensitive: true,
    },
  );
}

export function normalizeLogLevel(value) {
  return normalizeEnum(
    typeof value === 'string'
      ? value.toLowerCase().trim()
      : value,
    [
      'trace',
      'debug',
      'info',
      'warn',
      'error',
      'fatal',
      'silent',
    ],
  );
}

export function normalizeTimestamp(value) {
  const date = value instanceof Date
    ? new Date(value.getTime())
    : new Date(value);

  if (!Number.isFinite(date.getTime())) {
    fail(
      NORMALIZE_ERRORS.INVALID_INPUT,
      'Timestamp is invalid.',
    );
  }

  return date.toISOString();
}

/**
 * ============================================================================
 * 16. VALIDATION AND TYPE HELPERS
 * ============================================================================
 */

export function isPlainObjectValue(value) {
  return isPlainObject(value);
}

export function isEmptyValue(value) {
  return (
    value === null ||
    value === undefined ||
    (
      typeof value === 'string' &&
      value.trim().length === 0
    ) ||
    (
      Array.isArray(value) &&
      value.length === 0
    ) ||
    (
      isPlainObject(value) &&
      Object.keys(value).length === 0
    )
  );
}

export function hasOwnDataProperty(
  object,
  property,
) {
  if (
    object === null ||
    typeof object !== 'object' ||
    typeof property !== 'string'
  ) {
    return false;
  }

  const descriptor = Object.getOwnPropertyDescriptor(
    object,
    property,
  );

  return Boolean(
    descriptor &&
    Object.hasOwn(descriptor, 'value'),
  );
}

export function pickSafeProperties(
  object,
  allowedKeys,
  options = {},
) {
  if (!isPlainObject(object)) {
    fail(
      NORMALIZE_ERRORS.INVALID_TYPE,
      'Expected a plain object.',
    );
  }

  if (
    !Array.isArray(allowedKeys) ||
    !allowedKeys.every(
      (key) => typeof key === 'string',
    )
  ) {
    fail(
      NORMALIZE_ERRORS.INVALID_OPTIONS,
      'Allowed property names must be strings.',
    );
  }

  const result = Object.create(null);

  for (const key of allowedKeys) {
    assertSafeKey(key);

    const descriptor = Object.getOwnPropertyDescriptor(
      object,
      key,
    );

    if (!descriptor) {
      continue;
    }

    if (!Object.hasOwn(descriptor, 'value')) {
      fail(
        NORMALIZE_ERRORS.ACCESSOR_NOT_ALLOWED,
        'Accessor properties are not supported.',
        {
          key,
        },
      );
    }

    if (
      options.redactSensitive !== false &&
      isSensitiveKey(key)
    ) {
      result[key] = '[REDACTED]';
      continue;
    }

    result[key] = descriptor.value;
  }

  return normalizeObject(
    result,
    {
      redactSensitive:
        options.redactSensitive !== false,
      freeze: options.freeze ?? false,
    },
  );
}

/**
 * ============================================================================
 * 17. PUBLIC METADATA
 * ============================================================================
 */

export function getNormalizeVersion() {
  return NORMALIZE_VERSION;
}

export function getNormalizeStatus() {
  return Object.freeze({
    name: 'MedOrbits Normalization Utilities',
    version: NORMALIZE_VERSION,
    available: true,
    runtime: 'node',
    module: 'esm',
    security: Object.freeze({
      prototypePollutionProtection: true,
      accessorProtection: true,
      sensitiveFieldRedaction: true,
      circularReferenceDetection: true,
      boundedTraversal: true,
      inputMutation: false,
    }),
  });
}

/**
 * ============================================================================
 * 18. DEFAULT EXPORT
 * ============================================================================
 */

const normalize = Object.freeze({
  NORMALIZE_VERSION,
  NORMALIZE_ERRORS,
  NORMALIZE_DEFAULTS,
  NORMALIZE_FORBIDDEN_KEYS,
  NORMALIZE_SENSITIVE_KEYS,
  NORMALIZE_HEADERS,

  NormalizeError,

  normalizeString,
  normalizeOptionalString,
  normalizeText,

  normalizeIdentifier,
  normalizeRequestId,
  normalizeCorrelationId,

  normalizeEmail,
  normalizeUrl,

  normalizeHeaderName,
  normalizeHeaderValue,
  normalizeHeaders,

  normalizeObject,
  normalizeJSON,
  normalizeJSONString,
  getNormalizedJSONSize,

  normalizeError,
  normalizeErrorMessage,

  normalizeNumber,
  normalizeBoolean,

  normalizeEnum,
  normalizeArray,

  normalizeConfiguration,

  normalizeStatus,
  normalizeLogLevel,
  normalizeTimestamp,

  isPlainObjectValue,
  isEmptyValue,
  hasOwnDataProperty,
  pickSafeProperties,

  getNormalizeVersion,
  getNormalizeStatus,
});

export default normalize;
