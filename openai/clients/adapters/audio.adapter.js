/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File          : /openai/clients/adapters/audio.adapter.js
 * Version       : 10.0.0
 * Project       : MedOrbits Global
 * Project Ver   : 3.2.3
 * Module        : ECMAScript Module
 * Runtime       : Node.js >= 22.19.0
 * SDK           : Official OpenAI Node.js SDK
 * Policy        : MO-OPENAI-CLIENTS-001
 * Classification: Internal Engineering Module
 * Status        : Active
 *
 * ============================================================================
 * 1. PURPOSE
 * ============================================================================
 *
 * Centralized adapter for OpenAI audio operations.
 *
 * Supported operations:
 *
 * - Audio transcription.
 * - Audio translation.
 * - Text-to-speech generation.
 * - Streaming speech generation.
 * - Transcription response normalization.
 * - Audio input validation.
 * - Audio output validation.
 * - Bounded file uploads.
 * - Bounded speech downloads.
 * - Private audio persistence.
 * - Atomic file creation.
 * - Abort and timeout propagation.
 * - Dependency injection.
 * - Runtime capability detection.
 *
 * ============================================================================
 * 2. DESIGN PRINCIPLES
 * ============================================================================
 *
 * - Use the official OpenAI SDK.
 * - Support dependency injection.
 * - Never create an application singleton.
 * - Never expose API credentials.
 * - Never log audio payloads or transcripts.
 * - Enforce file, text and output size limits.
 * - Preserve AbortSignal behavior.
 * - Do not automatically retry non-idempotent operations.
 * - Keep SDK-specific behavior inside this adapter.
 * - Do not execute arbitrary remote URLs.
 * - Do not expose generated audio as a public file.
 *
 * ============================================================================
 * 3. SECURITY
 * ============================================================================
 *
 * Audio files can contain sensitive personal information.
 *
 * Callers must:
 * - Obtain appropriate user consent.
 * - Apply authorization before processing.
 * - Apply an approved retention policy.
 * - Avoid logging audio or transcripts.
 * - Use private storage.
 * - Restrict access to generated audio.
 *
 * This adapter:
 * - Rejects path traversal.
 * - Rejects symbolic links by default.
 * - Uses file handles for upload streams.
 * - Checks actual file signatures.
 * - Enforces bounded input and output sizes.
 * - Uses atomic output file creation.
 * - Does not download arbitrary URLs.
 *
 * ============================================================================
 */

import {
  constants as FS_CONSTANTS,
  createWriteStream,
} from 'node:fs';

import {
  open,
  mkdir,
  lstat,
  realpath,
  stat,
  rm,
  link,
  rename,
} from 'node:fs/promises';

import {
  basename,
  dirname,
  extname,
  isAbsolute,
  relative,
  resolve,
  sep,
} from 'node:path';

import {
  randomUUID,
} from 'node:crypto';

import {
  Transform,
} from 'node:stream';

import {
  Readable,
} from 'node:stream';

import {
  pipeline,
} from 'node:stream/promises';

export const AUDIO_ADAPTER_VERSION = '10.0.0';

export const AUDIO_ADAPTER_ERRORS = Object.freeze({
  INVALID_CLIENT: 'AUDIO_INVALID_CLIENT',
  INVALID_REQUEST: 'AUDIO_INVALID_REQUEST',
  INVALID_FILE: 'AUDIO_INVALID_FILE',
  FILE_NOT_FOUND: 'AUDIO_FILE_NOT_FOUND',
  FILE_TOO_LARGE: 'AUDIO_FILE_TOO_LARGE',
  UNSUPPORTED_FORMAT: 'AUDIO_UNSUPPORTED_FORMAT',
  INVALID_TEXT: 'AUDIO_INVALID_TEXT',
  INVALID_MODEL: 'AUDIO_INVALID_MODEL',
  INVALID_VOICE: 'AUDIO_INVALID_VOICE',
  INVALID_RESPONSE: 'AUDIO_INVALID_RESPONSE',
  OPERATION_FAILED: 'AUDIO_OPERATION_FAILED',
  TIMEOUT: 'AUDIO_TIMEOUT',
  ABORTED: 'AUDIO_ABORTED',
  STREAM_FAILED: 'AUDIO_STREAM_FAILED',
  STREAM_CLOSED: 'AUDIO_STREAM_CLOSED',
  OUTPUT_TOO_LARGE: 'AUDIO_OUTPUT_TOO_LARGE',
  INVALID_PATH: 'AUDIO_INVALID_PATH',
  PATH_OUTSIDE_DIRECTORY: 'AUDIO_PATH_OUTSIDE_DIRECTORY',
  SYMLINK_NOT_ALLOWED: 'AUDIO_SYMLINK_NOT_ALLOWED',
  FILE_EXISTS: 'AUDIO_FILE_EXISTS',
  WRITE_FAILED: 'AUDIO_WRITE_FAILED',
  CLOSED: 'AUDIO_ADAPTER_CLOSED',
});

export const AUDIO_ADAPTER_DEFAULTS = Object.freeze({
  transcriptionModel: 'gpt-4o-mini-transcribe',
  translationModel: 'whisper-1',
  speechModel: 'gpt-4o-mini-tts',

  speechVoice: 'alloy',
  speechFormat: 'mp3',

  maxAudioBytes: 25 * 1024 * 1024,
  maxOutputBytes: 50 * 1024 * 1024,

  maxTextCharacters: 100_000,
  maxPromptCharacters: 10_000,

  maxSpeechSpeed: 4,
  minSpeechSpeed: 0.25,

  defaultTimeoutMs: 120_000,
  maxTimeoutMs: 600_000,

  defaultAudioDirectory: 'storage/uploads/audio',
  defaultOutputDirectory: 'storage/generated/audio',

  allowAbsolutePaths: false,
  allowSymlinks: false,
  createDirectories: true,

  overwriteFiles: false,

  allowRemoteAudioURLs: false,

  maxFilenameLength: 180,

  allowedInputExtensions: Object.freeze([
    '.flac',
    '.m4a',
    '.mp3',
    '.mp4',
    '.mpeg',
    '.mpga',
    '.oga',
    '.ogg',
    '.wav',
    '.webm',
  ]),
});

export const SUPPORTED_AUDIO_EXTENSIONS = Object.freeze([
  '.flac',
  '.m4a',
  '.mp3',
  '.mp4',
  '.mpeg',
  '.mpga',
  '.oga',
  '.ogg',
  '.wav',
  '.webm',
]);

export const SUPPORTED_SPEECH_FORMATS = Object.freeze([
  'mp3',
  'opus',
  'aac',
  'flac',
  'wav',
  'pcm',
]);

export const SUPPORTED_SPEECH_VOICES = Object.freeze([
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'fable',
  'onyx',
  'nova',
  'sage',
  'shimmer',
  'marin',
  'cedar',
]);

export const SUPPORTED_TRANSCRIPTION_MODELS = Object.freeze([
  'gpt-4o-transcribe',
  'gpt-4o-mini-transcribe',
  'whisper-1',
]);

export const SUPPORTED_TRANSLATION_MODELS = Object.freeze([
  'whisper-1',
]);

export const SUPPORTED_SPEECH_MODELS = Object.freeze([
  'gpt-4o-mini-tts',
  'tts-1',
  'tts-1-hd',
]);

export const SUPPORTED_TRANSCRIPTION_FORMATS = Object.freeze([
  'json',
  'text',
  'srt',
  'verbose_json',
  'vtt',
]);

export const AUDIO_MIME_TYPES = Object.freeze({
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.mp4': 'audio/mp4',
  '.mpeg': 'audio/mpeg',
  '.mpga': 'audio/mpeg',
  '.oga': 'audio/ogg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.webm': 'audio/webm',
});

const MAX_HARD_AUDIO_BYTES = 100 * 1024 * 1024;

const FORBIDDEN_OPTION_KEYS = new Set([
  'apikey',
  'authorization',
  'accesstoken',
  'client',
  'clientsecret',
  'credentials',
  'headers',
  'organization',
  'organizationid',
  'project',
  'projectid',
  'baseurl',
  'httpagent',
  'httpsagent',
  'fetch',
  'dispatcher',
  'dangerouslyallowbrowser',
]);

const PROVIDER_ERROR_CODES = new Set([
  'invalid_api_key',
  'authentication_error',
  'permission_denied',
  'rate_limit_exceeded',
  'insufficient_quota',
  'invalid_request_error',
  'server_error',
  'api_error',
]);

const INPUT_SIGNATURES = Object.freeze({
  '.flac': [
    Buffer.from('fLaC'),
  ],
  '.mp3': [
    Buffer.from('ID3'),
    Buffer.from([0xff, 0xfb]),
    Buffer.from([0xff, 0xf3]),
    Buffer.from([0xff, 0xf2]),
  ],
  '.wav': [
    Buffer.from('RIFF'),
  ],
  '.ogg': [
    Buffer.from('OggS'),
  ],
  '.oga': [
    Buffer.from('OggS'),
  ],
  '.webm': [
    Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
  ],
  '.m4a': [
    Buffer.from('ftyp'),
  ],
  '.mp4': [
    Buffer.from('ftyp'),
  ],
  '.mpeg': [
    Buffer.from([0x00, 0x00, 0x01]),
  ],
  '.mpga': [
    Buffer.from([0xff, 0xfb]),
    Buffer.from('ID3'),
  ],
});

/**
 * ============================================================================
 * 4. ERROR CLASS
 * ============================================================================
 */

export class AudioAdapterError extends Error {
  constructor(
    message,
    {
      code = AUDIO_ADAPTER_ERRORS.OPERATION_FAILED,
      statusCode = 500,
      operation = null,
      requestId = null,
      cause = undefined,
      retryable = false,
      details = {},
    } = {},
  ) {
    super(
      message,
      cause === undefined ? undefined : { cause },
    );

    this.name = 'AudioAdapterError';
    this.code = code;
    this.statusCode = statusCode;
    this.operation = operation;
    this.requestId = requestId;
    this.retryable = Boolean(retryable);
    this.details = Object.freeze({ ...details });

    Error.captureStackTrace?.(this, AudioAdapterError);
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      statusCode: this.statusCode,
      operation: this.operation,
      requestId: this.requestId,
      retryable: this.retryable,
      details: this.details,
    };
  }
}

/**
 * ============================================================================
 * 5. GENERAL VALIDATION
 * ============================================================================
 */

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

function assertPlainObject(value, label) {
  if (!isPlainObject(value)) {
    throw new AudioAdapterError(
      `${label} must be a plain object.`,
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
        statusCode: 400,
      },
    );
  }
}

function normalizeKey(key) {
  return String(key)
    .replace(/[-_\s]/g, '')
    .toLowerCase();
}

function assertSafeObject(value, path = 'options', seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') {
    return;
  }

  if (seen.has(value)) {
    throw new AudioAdapterError(
      `Circular values are not allowed in ${path}.`,
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
        statusCode: 400,
      },
    );
  }

  seen.add(value);

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      assertSafeObject(
        value[index],
        `${path}[${index}]`,
        seen,
      );
    }

    seen.delete(value);
    return;
  }

  if (!isPlainObject(value)) {
    seen.delete(value);
    return;
  }

  for (const key of Object.keys(value)) {
    if (
      key === '__proto__' ||
      key === 'prototype' ||
      key === 'constructor'
    ) {
      throw new AudioAdapterError(
        `Forbidden property "${key}" in ${path}.`,
        {
          code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
          statusCode: 400,
        },
      );
    }

    assertSafeObject(
      value[key],
      `${path}.${key}`,
      seen,
    );
  }

  seen.delete(value);
}

function validateNonEmptyString(
  value,
  label,
  maxLength = 512,
) {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > maxLength
  ) {
    throw new AudioAdapterError(
      `${label} must be a non-empty string within the permitted length.`,
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
        statusCode: 400,
      },
    );
  }

  return value;
}

function validateInteger(value, label, minimum, maximum) {
  if (
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new AudioAdapterError(
      `${label} must be an integer between ${minimum} and ${maximum}.`,
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
        statusCode: 400,
      },
    );
  }

  return value;
}

function validateModel(model, allowedModels, label) {
  validateNonEmptyString(model, 'Model', 128);

  if (!allowedModels.includes(model)) {
    throw new AudioAdapterError(
      `Unsupported ${label} model.`,
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_MODEL,
        statusCode: 400,
        details: {
          supportedModels: allowedModels,
        },
      },
    );
  }

  return model;
}

function validateAbortSignal(signal) {
  if (signal === undefined || signal === null) {
    return;
  }

  if (
    typeof signal !== 'object' ||
    typeof signal.aborted !== 'boolean' ||
    typeof signal.addEventListener !== 'function'
  ) {
    throw new AudioAdapterError(
      'Invalid AbortSignal.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
        statusCode: 400,
      },
    );
  }
}

function throwIfAborted(signal, operation) {
  if (!signal?.aborted) {
    return;
  }

  const reason = signal.reason;

  if (
    reason instanceof AudioAdapterError &&
    reason.code === AUDIO_ADAPTER_ERRORS.TIMEOUT
  ) {
    throw reason;
  }

  throw new AudioAdapterError(
    'The audio operation was aborted.',
    {
      code: AUDIO_ADAPTER_ERRORS.ABORTED,
      statusCode: 499,
      operation,
      cause: reason,
      retryable: false,
    },
  );
}

function validateTimeout(timeoutMs, defaults) {
  const timeout = timeoutMs ?? defaults.defaultTimeoutMs;

  if (
    !Number.isSafeInteger(timeout) ||
    timeout < 1 ||
    timeout > defaults.maxTimeoutMs
  ) {
    throw new AudioAdapterError(
      'Invalid audio operation timeout.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
        statusCode: 400,
      },
    );
  }

  return timeout;
}

function validateCallback(callback, label) {
  if (
    callback !== undefined &&
    typeof callback !== 'function'
  ) {
    throw new AudioAdapterError(
      `${label} must be a function.`,
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
        statusCode: 400,
      },
    );
  }
}

function sanitizeOptions(options = {}) {
  assertPlainObject(options, 'Operation options');

  assertSafeObject(options);

  for (const key of Object.keys(options)) {
    if (FORBIDDEN_OPTION_KEYS.has(normalizeKey(key))) {
      throw new AudioAdapterError(
        `Option "${key}" cannot be overridden.`,
        {
          code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
          statusCode: 400,
        },
      );
    }
  }

  return { ...options };
}

function normalizeProviderError(error, operation, signal) {
  if (error instanceof AudioAdapterError) {
    return error;
  }

  if (signal?.aborted) {
    const reason = signal.reason;

    if (
      reason instanceof AudioAdapterError &&
      reason.code === AUDIO_ADAPTER_ERRORS.TIMEOUT
    ) {
      return reason;
    }

    return new AudioAdapterError(
      'The audio operation was aborted.',
      {
        code: AUDIO_ADAPTER_ERRORS.ABORTED,
        statusCode: 499,
        operation,
        cause: reason,
        retryable: false,
      },
    );
  }

  const aborted =
    error?.name === 'AbortError' ||
    error?.code === 'ABORT_ERR';

  const timeout =
    error?.name === 'TimeoutError' ||
    error?.code === 'ETIMEDOUT';

  const status =
    Number.isInteger(error?.status)
      ? error.status
      : Number.isInteger(error?.statusCode)
        ? error.statusCode
        : 500;

  const rawCode =
    typeof error?.code === 'string'
      ? error.code
      : typeof error?.error?.code === 'string'
        ? error.error.code
        : undefined;

  const providerCode =
    rawCode && PROVIDER_ERROR_CODES.has(rawCode)
      ? rawCode
      : undefined;

  const requestId =
    typeof error?.request_id === 'string'
      ? error.request_id
      : typeof error?.requestID === 'string'
        ? error.requestID
        : typeof error?.headers?.get === 'function'
          ? error.headers.get('x-request-id')
          : null;

  return new AudioAdapterError(
    aborted
      ? 'The audio operation was aborted.'
      : timeout
        ? 'The audio operation timed out.'
        : 'The audio provider operation failed.',
    {
      code: aborted
        ? AUDIO_ADAPTER_ERRORS.ABORTED
        : timeout
          ? AUDIO_ADAPTER_ERRORS.TIMEOUT
          : AUDIO_ADAPTER_ERRORS.OPERATION_FAILED,

      statusCode: aborted
        ? 499
        : timeout
          ? 504
          : status,

      operation,
      requestId,
      cause: error,

      retryable: !aborted && (
        timeout ||
        status === 429 ||
        (status >= 500 && status <= 599)
      ),

      details: {
        providerCode,
      },
    },
  );
}

/**
 * ============================================================================
 * 6. CONFIGURATION
 * ============================================================================
 */

function resolveDefaults(defaults = {}) {
  assertPlainObject(defaults, 'Audio adapter defaults');
  assertSafeObject(defaults, 'defaults');

  const config = {
    ...AUDIO_ADAPTER_DEFAULTS,
    ...defaults,
  };

  validateInteger(
    config.maxAudioBytes,
    'maxAudioBytes',
    1,
    MAX_HARD_AUDIO_BYTES,
  );

  validateInteger(
    config.maxOutputBytes,
    'maxOutputBytes',
    1,
    MAX_HARD_AUDIO_BYTES,
  );

  validateInteger(
    config.maxTextCharacters,
    'maxTextCharacters',
    1,
    10_000_000,
  );

  validateInteger(
    config.maxPromptCharacters,
    'maxPromptCharacters',
    1,
    1_000_000,
  );

  validateInteger(
    config.maxFilenameLength,
    'maxFilenameLength',
    32,
    255,
  );

  validateInteger(
    config.maxTimeoutMs,
    'maxTimeoutMs',
    1,
    600_000,
  );

  validateInteger(
    config.defaultTimeoutMs,
    'defaultTimeoutMs',
    1,
    config.maxTimeoutMs,
  );

  if (
    typeof config.minSpeechSpeed !== 'number' ||
    typeof config.maxSpeechSpeed !== 'number' ||
    !Number.isFinite(config.minSpeechSpeed) ||
    !Number.isFinite(config.maxSpeechSpeed) ||
    config.minSpeechSpeed <= 0 ||
    config.maxSpeechSpeed < config.minSpeechSpeed ||
    config.maxSpeechSpeed > 4
  ) {
    throw new AudioAdapterError(
      'Invalid speech speed configuration.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
        statusCode: 400,
      },
    );
  }

  for (const key of [
    'allowAbsolutePaths',
    'allowSymlinks',
    'createDirectories',
    'overwriteFiles',
    'allowRemoteAudioURLs',
  ]) {
    if (typeof config[key] !== 'boolean') {
      throw new AudioAdapterError(
        `${key} must be a boolean.`,
        {
          code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
          statusCode: 400,
        },
      );
    }
  }

  if (!Array.isArray(config.allowedInputExtensions)) {
    throw new AudioAdapterError(
      'allowedInputExtensions must be an array.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
        statusCode: 400,
      },
    );
  }

  for (const extension of config.allowedInputExtensions) {
    if (
      typeof extension !== 'string' ||
      !SUPPORTED_AUDIO_EXTENSIONS.includes(extension)
    ) {
      throw new AudioAdapterError(
        'Unsupported extension in allowedInputExtensions.',
        {
          code: AUDIO_ADAPTER_ERRORS.UNSUPPORTED_FORMAT,
          statusCode: 400,
        },
      );
    }
  }

  validateNonEmptyString(
    config.defaultAudioDirectory,
    'defaultAudioDirectory',
    4096,
  );

  validateNonEmptyString(
    config.defaultOutputDirectory,
    'defaultOutputDirectory',
    4096,
  );

  return Object.freeze(config);
}

/**
 * ============================================================================
 * 7. CLIENT RESOLUTION
 * ============================================================================
 */

function resolveAudioClient(client) {
  if (!client || typeof client !== 'object') {
    throw new AudioAdapterError(
      'A valid initialized OpenAI SDK client is required.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_CLIENT,
        statusCode: 500,
      },
    );
  }

  return client;
}

function getAudioOperation(client, resource, method, operation) {
  const target = client?.audio?.[resource];

  if (!target || typeof target[method] !== 'function') {
    throw new AudioAdapterError(
      `The installed SDK does not support audio.${resource}.${method}().`,
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_CLIENT,
        statusCode: 500,
        operation,
      },
    );
  }

  return target[method].bind(target);
}

/**
 * ============================================================================
 * 8. TIMEOUT AND ABORT MANAGEMENT
 * ============================================================================
 */

function createOperationSignal(timeoutMs, externalSignal, operation) {
  validateAbortSignal(externalSignal);

  const controller = new AbortController();

  const abortFromExternal = () => {
    controller.abort(
      new AudioAdapterError(
        'The audio operation was aborted.',
        {
          code: AUDIO_ADAPTER_ERRORS.ABORTED,
          statusCode: 499,
          operation,
          cause: externalSignal?.reason,
        },
      ),
    );
  };

  if (externalSignal?.aborted) {
    abortFromExternal();
  } else if (externalSignal) {
    externalSignal.addEventListener(
      'abort',
      abortFromExternal,
      { once: true },
    );
  }

  const timer = setTimeout(() => {
    controller.abort(
      new AudioAdapterError(
        'The audio operation exceeded its configured timeout.',
        {
          code: AUDIO_ADAPTER_ERRORS.TIMEOUT,
          statusCode: 504,
          operation,
          details: { timeoutMs },
        },
      ),
    );
  }, timeoutMs);

  timer.unref?.();

  return {
    signal: controller.signal,

    cleanup() {
      clearTimeout(timer);

      externalSignal?.removeEventListener(
        'abort',
        abortFromExternal,
      );
    },
  };
}

/**
 * ============================================================================
 * 9. SECURE FILESYSTEM HELPERS
 * ============================================================================
 */

function assertPathInside(root, target) {
  const relativePath = relative(root, target);

  if (
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath)
  ) {
    throw new AudioAdapterError(
      'The requested path is outside the configured directory.',
      {
        code: AUDIO_ADAPTER_ERRORS.PATH_OUTSIDE_DIRECTORY,
        statusCode: 403,
      },
    );
  }

  return target;
}

async function ensurePrivateDirectory(directory, createDirectories) {
  const absoluteDirectory = resolve(directory);

  if (createDirectories) {
    await mkdir(absoluteDirectory, {
      recursive: true,
      mode: 0o700,
    });
  }

  const directoryInfo = await lstat(
    absoluteDirectory,
  ).catch(() => null);

  if (!directoryInfo || !directoryInfo.isDirectory()) {
    throw new AudioAdapterError(
      'The configured audio directory is unavailable.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_PATH,
        statusCode: 500,
      },
    );
  }

  if (directoryInfo.isSymbolicLink()) {
    throw new AudioAdapterError(
      'Symbolic-link storage directories are not permitted.',
      {
        code: AUDIO_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
        statusCode: 403,
      },
    );
  }

  return realpath(absoluteDirectory);
}

async function resolveManagedFile({
  directory,
  requestedPath,
  allowAbsolutePaths,
  allowSymlinks,
  createDirectories,
  mustExist,
}) {
  validateNonEmptyString(
    requestedPath,
    'Audio file path',
    4096,
  );

  if (
    isAbsolute(requestedPath) &&
    !allowAbsolutePaths
  ) {
    throw new AudioAdapterError(
      'Absolute file paths are not permitted.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_PATH,
        statusCode: 403,
      },
    );
  }

  const root = await ensurePrivateDirectory(
    directory,
    createDirectories,
  );

  const candidate = isAbsolute(requestedPath)
    ? resolve(requestedPath)
    : resolve(root, requestedPath);

  assertPathInside(root, candidate);

  const relativePath = relative(root, candidate);

  if (!relativePath || relativePath === '.') {
    throw new AudioAdapterError(
      'A file path is required.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_PATH,
        statusCode: 400,
      },
    );
  }

  const segments = relativePath.split(sep);
  let current = root;

  for (let index = 0; index < segments.length; index += 1) {
    current = resolve(current, segments[index]);

    const item = await lstat(current).catch(() => null);

    if (!item) {
      if (mustExist || index < segments.length - 1) {
        throw new AudioAdapterError(
          'The requested file or parent directory does not exist.',
          {
            code: AUDIO_ADAPTER_ERRORS.FILE_NOT_FOUND,
            statusCode: 404,
          },
        );
      }

      continue;
    }

    if (item.isSymbolicLink() && !allowSymlinks) {
      throw new AudioAdapterError(
        'Symbolic links are not permitted in managed audio paths.',
        {
          code: AUDIO_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
          statusCode: 403,
        },
      );
    }

    if (
      index < segments.length - 1 &&
      !item.isDirectory()
    ) {
      throw new AudioAdapterError(
        'A parent path component is not a directory.',
        {
          code: AUDIO_ADAPTER_ERRORS.INVALID_PATH,
          statusCode: 400,
        },
      );
    }
  }

  if (!mustExist) {
    return {
      root,
      path: candidate,
      stat: null,
    };
  }

  const resolvedPath = await realpath(candidate);

  assertPathInside(root, resolvedPath);

  const fileStat = await stat(resolvedPath);

  if (!fileStat.isFile()) {
    throw new AudioAdapterError(
      'The requested path is not a regular file.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_FILE,
        statusCode: 400,
      },
    );
  }

  return {
    root,
    path: resolvedPath,
    stat: fileStat,
  };
}

function validateAudioExtension(extension, config) {
  if (
    !config.allowedInputExtensions.includes(extension) ||
    !Object.hasOwn(AUDIO_MIME_TYPES, extension)
  ) {
    throw new AudioAdapterError(
      'Unsupported audio file extension.',
      {
        code: AUDIO_ADAPTER_ERRORS.UNSUPPORTED_FORMAT,
        statusCode: 415,
      },
    );
  }
}

async function validateAudioSignature(handle, extension) {
  const signatures = INPUT_SIGNATURES[extension];

  if (!signatures) {
    throw new AudioAdapterError(
      'No signature validator exists for the supplied audio format.',
      {
        code: AUDIO_ADAPTER_ERRORS.UNSUPPORTED_FORMAT,
        statusCode: 415,
      },
    );
  }

  const header = Buffer.alloc(16);

  const { bytesRead } = await handle.read(
    header,
    0,
    header.length,
    0,
  );

  const data = header.subarray(0, bytesRead);

  const valid = signatures.some((signature) => {
    if (extension === '.m4a' || extension === '.mp4') {
      return data.length >= 8 &&
        data.subarray(4, 8).equals(signature);
    }

    if (extension === '.wav') {
      return data.length >= 12 &&
        data.subarray(0, 4).equals(signature) &&
        data.toString('ascii', 8, 12) === 'WAVE';
    }

    if (extension === '.webm') {
      return data.length >= 4 &&
        data.subarray(0, 4).equals(signature);
    }

    return data.subarray(0, signature.length).equals(signature);
  });

  if (!valid) {
    throw new AudioAdapterError(
      'Audio file content does not match its extension.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_FILE,
        statusCode: 415,
      },
    );
  }
}

async function resolveAudioFile(filePath, config, signal) {
  throwIfAborted(signal, 'file_validation');

  const resolved = await resolveManagedFile({
    directory: config.defaultAudioDirectory,
    requestedPath: filePath,
    allowAbsolutePaths: config.allowAbsolutePaths,
    allowSymlinks: config.allowSymlinks,
    createDirectories: false,
    mustExist: true,
  });

  throwIfAborted(signal, 'file_validation');

  if (resolved.stat.size <= 0) {
    throw new AudioAdapterError(
      'Audio file is empty.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_FILE,
        statusCode: 400,
      },
    );
  }

  if (resolved.stat.size > config.maxAudioBytes) {
    throw new AudioAdapterError(
      'Audio file exceeds the configured size limit.',
      {
        code: AUDIO_ADAPTER_ERRORS.FILE_TOO_LARGE,
        statusCode: 413,
        details: {
          actualBytes: resolved.stat.size,
          maximumBytes: config.maxAudioBytes,
        },
      },
    );
  }

  const extension = extname(resolved.path).toLowerCase();

  validateAudioExtension(extension, config);

  const handle = await open(
    resolved.path,
    FS_CONSTANTS.O_RDONLY |
      (FS_CONSTANTS.O_NOFOLLOW ?? 0),
  );

  try {
    const actualStat = await handle.stat();

    if (!actualStat.isFile()) {
      throw new AudioAdapterError(
        'Audio input is not a regular file.',
        {
          code: AUDIO_ADAPTER_ERRORS.INVALID_FILE,
          statusCode: 400,
        },
      );
    }

    if (actualStat.size > config.maxAudioBytes) {
      throw new AudioAdapterError(
        'Audio file exceeds the configured size limit.',
        {
          code: AUDIO_ADAPTER_ERRORS.FILE_TOO_LARGE,
          statusCode: 413,
        },
      );
    }

    await validateAudioSignature(handle, extension);

    throwIfAborted(signal, 'file_validation');
  } finally {
    await handle.close();
  }

  return Object.freeze({
    path: resolved.path,
    name: basename(resolved.path),
    extension,
    size: resolved.stat.size,
    mimeType: AUDIO_MIME_TYPES[extension],
  });
}

async function openAudioInput(filePath, config, signal) {
  const audio = await resolveAudioFile(
    filePath,
    config,
    signal,
  );

  throwIfAborted(signal, 'file_open');

  const handle = await open(
    audio.path,
    FS_CONSTANTS.O_RDONLY |
      (FS_CONSTANTS.O_NOFOLLOW ?? 0),
  );

  try {
    const fileStat = await handle.stat();

    if (
      !fileStat.isFile() ||
      fileStat.size > config.maxAudioBytes
    ) {
      throw new AudioAdapterError(
        'Audio file changed or is no longer valid.',
        {
          code: AUDIO_ADAPTER_ERRORS.INVALID_FILE,
          statusCode: 400,
        },
      );
    }

    await validateAudioSignature(handle, audio.extension);

    throwIfAborted(signal, 'file_open');

    const stream = handle.createReadStream({
      autoClose: false,
    });

    Object.defineProperty(stream, 'name', {
      value: audio.name,
      configurable: true,
    });

    return {
      audio,
      handle,
      stream,
    };
  } catch (error) {
    await handle.close().catch(() => {});
    throw error;
  }
}

/**
 * ============================================================================
 * 10. RESPONSE NORMALIZATION
 * ============================================================================
 */

function normalizeTranscriptionResponse(response, format) {
  if (typeof response === 'string') {
    if (!['text', 'srt', 'vtt'].includes(format)) {
      throw new AudioAdapterError(
        'The provider returned a string for an unexpected response format.',
        {
          code: AUDIO_ADAPTER_ERRORS.INVALID_RESPONSE,
          statusCode: 502,
        },
      );
    }

    return Object.freeze({
      id: randomUUID(),
      text: response,
      language: null,
      duration: null,
      segments: Object.freeze([]),
      format,
    });
  }

  if (!response || typeof response !== 'object') {
    throw new AudioAdapterError(
      'Invalid transcription response.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_RESPONSE,
        statusCode: 502,
      },
    );
  }

  if (typeof response.text !== 'string') {
    throw new AudioAdapterError(
      'Transcription response does not contain text.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_RESPONSE,
        statusCode: 502,
      },
    );
  }

  return Object.freeze({
    id: response.id ?? randomUUID(),
    text: response.text,
    language: response.language ?? null,
    duration: response.duration ?? null,
    segments: Array.isArray(response.segments)
      ? Object.freeze(response.segments)
      : Object.freeze([]),
    words: Array.isArray(response.words)
      ? Object.freeze(response.words)
      : Object.freeze([]),
    task: response.task ?? null,
    format,
  });
}

function normalizeTranslationResponse(response, format) {
  return normalizeTranscriptionResponse(response, format);
}

function normalizeSpeechResponse(response) {
  if (
    !response ||
    typeof response.arrayBuffer !== 'function'
  ) {
    throw new AudioAdapterError(
      'Invalid speech generation response.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_RESPONSE,
        statusCode: 502,
      },
    );
  }

  if (!response.body) {
    throw new AudioAdapterError(
      'Speech response does not contain a readable body.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_RESPONSE,
        statusCode: 502,
      },
    );
  }

  return response;
}

function validateSpeechFormat(format) {
  if (!SUPPORTED_SPEECH_FORMATS.includes(format)) {
    throw new AudioAdapterError(
      'Unsupported speech output format.',
      {
        code: AUDIO_ADAPTER_ERRORS.UNSUPPORTED_FORMAT,
        statusCode: 400,
      },
    );
  }
}

function validateSpeechParameters({
  input,
  model,
  voice,
  format,
  speed,
  instructions,
  config,
}) {
  validateModel(
    model,
    SUPPORTED_SPEECH_MODELS,
    'speech generation',
  );

  validateNonEmptyString(
    input,
    'Speech input',
    config.maxTextCharacters,
  );

  if (!SUPPORTED_SPEECH_VOICES.includes(voice)) {
    throw new AudioAdapterError(
      'Unsupported speech voice.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_VOICE,
        statusCode: 400,
      },
    );
  }

  validateSpeechFormat(format);

  if (
    typeof speed !== 'number' ||
    !Number.isFinite(speed) ||
    speed < config.minSpeechSpeed ||
    speed > config.maxSpeechSpeed
  ) {
    throw new AudioAdapterError(
      'Speech speed is outside the configured range.',
      {
        code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
        statusCode: 400,
      },
    );
  }

  if (instructions !== undefined) {
    validateNonEmptyString(
      instructions,
      'Speech instructions',
      config.maxPromptCharacters,
    );
  }
}

/**
 * ============================================================================
 * 11. STREAM CONVERSION
 * ============================================================================
 */

function toNodeReadable(body) {
  if (body instanceof Readable) {
    return body;
  }

  if (body && typeof body.getReader === 'function') {
    return Readable.fromWeb(body);
  }

  if (body && typeof body[Symbol.asyncIterator] === 'function') {
    return Readable.from(body);
  }

  throw new AudioAdapterError(
    'The speech response body is not a supported readable stream.',
    {
      code: AUDIO_ADAPTER_ERRORS.STREAM_FAILED,
      statusCode: 502,
    },
  );
}

function createByteLimitTransform(maxBytes) {
  let bytes = 0;

  const transform = new Transform({
    transform(chunk, encoding, callback) {
      const buffer = Buffer.isBuffer(chunk)
        ? chunk
        : Buffer.from(chunk, encoding);

      bytes += buffer.length;

      if (bytes > maxBytes) {
        callback(
          new AudioAdapterError(
            'Generated audio exceeds the configured output limit.',
            {
              code: AUDIO_ADAPTER_ERRORS.OUTPUT_TOO_LARGE,
              statusCode: 413,
              details: {
                maximumBytes: maxBytes,
              },
            },
          ),
        );

        return;
      }

      callback(null, buffer);
    },
  });

  return {
    transform,
    getBytes: () => bytes,
  };
}

/**
 * ============================================================================
 * 12. ADAPTER FACTORY
 * ============================================================================
 */

export function createAudioAdapter({
  client,
  defaults = {},
  onRequest,
  onResponse,
  onError,
} = {}) {
  const sdk = resolveAudioClient(client);
  const config = resolveDefaults(defaults);

  validateCallback(onRequest, 'onRequest');
  validateCallback(onResponse, 'onResponse');
  validateCallback(onError, 'onError');

  let closed = false;

  const activeStreams = new Set();

  function assertOpen() {
    if (closed) {
      throw new AudioAdapterError(
        'The audio adapter has been closed.',
        {
          code: AUDIO_ADAPTER_ERRORS.CLOSED,
          statusCode: 503,
        },
      );
    }
  }

  function emitError(metadata) {
    try {
      onError?.(Object.freeze(metadata));
    } catch {
      // Observer errors must never replace operation errors.
    }
  }

  function getOperationOptions(options, operation) {
    const safeOptions = sanitizeOptions(options);

    validateAbortSignal(safeOptions.signal);

    const timeoutMs = validateTimeout(
      safeOptions.timeoutMs,
      config,
    );

    const timeout = createOperationSignal(
      timeoutMs,
      safeOptions.signal,
      operation,
    );

    delete safeOptions.signal;
    delete safeOptions.timeoutMs;

    return {
      safeOptions,
      timeout,
      timeoutMs,
    };
  }

  async function execute(operation, options, callback) {
    assertOpen();

    const {
      safeOptions,
      timeout,
      timeoutMs,
    } = getOperationOptions(options, operation);

    const requestId = randomUUID();

    try {
      throwIfAborted(timeout.signal, operation);

      onRequest?.(
        Object.freeze({
          requestId,
          operation,
        }),
      );

      const result = await callback({
        signal: timeout.signal,
        timeoutMs,
        safeOptions,
        requestId,
      });

      throwIfAborted(timeout.signal, operation);

      onResponse?.(
        Object.freeze({
          requestId,
          operation,
          success: true,
        }),
      );

      return result;
    } catch (error) {
      const normalized = normalizeProviderError(
        error,
        operation,
        timeout.signal,
      );

      emitError({
        requestId,
        operation,
        code: normalized.code,
        message: normalized.message,
        statusCode: normalized.statusCode,
        retryable: normalized.retryable,
      });

      throw normalized;
    } finally {
      timeout.cleanup();
    }
  }

  /**
   * --------------------------------------------------------------------------
   * 12.1 TRANSCRIPTION
   * --------------------------------------------------------------------------
   */

  async function transcribe({
    file,
    model = config.transcriptionModel,
    language,
    prompt,
    timestampGranularities,
    responseFormat = 'json',
    options = {},
  } = {}) {
    return execute(
      'transcription',
      options,
      async ({
        signal,
        timeoutMs,
        safeOptions,
      }) => {
        validateModel(
          model,
          SUPPORTED_TRANSCRIPTION_MODELS,
          'transcription',
        );

        if (language !== undefined) {
          validateNonEmptyString(
            language,
            'Language',
            64,
          );
        }

        if (prompt !== undefined) {
          validateNonEmptyString(
            prompt,
            'Transcription prompt',
            config.maxPromptCharacters,
          );
        }

        if (!SUPPORTED_TRANSCRIPTION_FORMATS.includes(responseFormat)) {
          throw new AudioAdapterError(
            'Unsupported transcription response format.',
            {
              code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
              statusCode: 400,
            },
          );
        }

        if (
          timestampGranularities !== undefined &&
          (
            !Array.isArray(timestampGranularities) ||
            timestampGranularities.length === 0 ||
            timestampGranularities.some(
              item => !['word', 'segment'].includes(item),
            ) ||
            new Set(timestampGranularities).size !==
              timestampGranularities.length
          )
        ) {
          throw new AudioAdapterError(
            'Invalid timestamp granularities.',
            {
              code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
              statusCode: 400,
            },
          );
        }

        if (
          timestampGranularities !== undefined &&
          (
            model !== 'whisper-1' ||
            responseFormat !== 'verbose_json'
          )
        ) {
          throw new AudioAdapterError(
            'Timestamp granularities require whisper-1 with verbose_json.',
            {
              code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
              statusCode: 400,
            },
          );
        }

        const upload = await openAudioInput(
          file,
          config,
          signal,
        );

        const create = getAudioOperation(
          sdk,
          'transcriptions',
          'create',
          'transcription',
        );

        try {
          throwIfAborted(signal, 'transcription');

          const request = {
            file: upload.stream,
            model,
            response_format: responseFormat,
            ...(language ? { language } : {}),
            ...(prompt ? { prompt } : {}),
            ...(timestampGranularities
              ? {
                  timestamp_granularities:
                    timestampGranularities,
                }
              : {}),
          };

          const response = await create(
            request,
            {
              ...safeOptions,
              signal,
              timeout: timeoutMs,
            },
          );

          throwIfAborted(signal, 'transcription');

          return normalizeTranscriptionResponse(
            response,
            responseFormat,
          );
        } finally {
          upload.stream.destroy();

          await upload.handle.close().catch(() => {});
        }
      },
    );
  }

  /**
   * --------------------------------------------------------------------------
   * 12.2 TRANSLATION
   * --------------------------------------------------------------------------
   */

  async function translate({
    file,
    model = config.translationModel,
    prompt,
    responseFormat = 'json',
    options = {},
  } = {}) {
    return execute(
      'translation',
      options,
      async ({
        signal,
        timeoutMs,
        safeOptions,
      }) => {
        validateModel(
          model,
          SUPPORTED_TRANSLATION_MODELS,
          'translation',
        );

        if (prompt !== undefined) {
          validateNonEmptyString(
            prompt,
            'Translation prompt',
            config.maxPromptCharacters,
          );
        }

        if (!SUPPORTED_TRANSCRIPTION_FORMATS.includes(responseFormat)) {
          throw new AudioAdapterError(
            'Unsupported translation response format.',
            {
              code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
              statusCode: 400,
            },
          );
        }

        const upload = await openAudioInput(
          file,
          config,
          signal,
        );

        const create = getAudioOperation(
          sdk,
          'translations',
          'create',
          'translation',
        );

        try {
          throwIfAborted(signal, 'translation');

          const response = await create(
            {
              file: upload.stream,
              model,
              response_format: responseFormat,
              ...(prompt ? { prompt } : {}),
            },
            {
              ...safeOptions,
              signal,
              timeout: timeoutMs,
            },
          );

          throwIfAborted(signal, 'translation');

          return normalizeTranslationResponse(
            response,
            responseFormat,
          );
        } finally {
          upload.stream.destroy();

          await upload.handle.close().catch(() => {});
        }
      },
    );
  }

  /**
   * --------------------------------------------------------------------------
   * 12.3 TEXT TO SPEECH
   * --------------------------------------------------------------------------
   */

  async function synthesize({
    input,
    model = config.speechModel,
    voice = config.speechVoice,
    format = config.speechFormat,
    instructions,
    speed = 1,
    options = {},
  } = {}) {
    return execute(
      'speech_generation',
      options,
      async ({
        signal,
        timeoutMs,
        safeOptions,
      }) => {
        validateSpeechParameters({
          input,
          model,
          voice,
          format,
          speed,
          instructions,
          config,
        });

        const create = getAudioOperation(
          sdk,
          'speech',
          'create',
          'speech_generation',
        );

        throwIfAborted(signal, 'speech_generation');

        const response = await create(
          {
            model,
            input,
            voice,
            response_format: format,
            speed,
            ...(instructions ? { instructions } : {}),
          },
          {
            ...safeOptions,
            signal,
            timeout: timeoutMs,
          },
        );

        throwIfAborted(signal, 'speech_generation');

        return normalizeSpeechResponse(response);
      },
    );
  }

  /**
   * --------------------------------------------------------------------------
   * 12.4 STREAMING TEXT TO SPEECH
   * --------------------------------------------------------------------------
   *
   * Returns an adapter-managed stream.
   *
   * Supported consumption:
   *
   * for await (const chunk of result.stream) {
   *   // Process audio chunk.
   * }
   *
   * Always consume or close the stream.
   */

  async function synthesizeStream({
    input,
    model = config.speechModel,
    voice = config.speechVoice,
    format = config.speechFormat,
    instructions,
    speed = 1,
    options = {},
  } = {}) {
    assertOpen();

    const operation = 'speech_stream';

    const {
      safeOptions,
      timeout,
      timeoutMs,
    } = getOperationOptions(options, operation);

    const requestId = randomUUID();

    let response;

    try {
      validateSpeechParameters({
        input,
        model,
        voice,
        format,
        speed,
        instructions,
        config,
      });

      const create = getAudioOperation(
        sdk,
        'speech',
        'create',
        operation,
      );

      throwIfAborted(timeout.signal, operation);

      onRequest?.(
        Object.freeze({
          requestId,
          operation,
        }),
      );

      response = await create(
        {
          model,
          input,
          voice,
          response_format: format,
          speed,
          ...(instructions ? { instructions } : {}),
        },
        {
          ...safeOptions,
          signal: timeout.signal,
          timeout: timeoutMs,
        },
      );

      normalizeSpeechResponse(response);

      const source = toNodeReadable(response.body);

      let closedStream = false;
      let bytesRead = 0;

      const state = {
        requestId,
        source,
        timeout,
        close: null,
      };

      activeStreams.add(state);

      const close = async (reason) => {
        if (closedStream) {
          return;
        }

        closedStream = true;

        activeStreams.delete(state);
        timeout.cleanup();

        if (reason && !source.destroyed) {
          source.destroy(reason);
        } else if (!source.destroyed) {
          source.destroy();
        }
      };

      state.close = close;

      const limited = new Transform({
        transform(chunk, encoding, callback) {
          try {
            throwIfAborted(timeout.signal, operation);

            const buffer = Buffer.isBuffer(chunk)
              ? chunk
              : Buffer.from(chunk, encoding);

            bytesRead += buffer.length;

            if (bytesRead > config.maxOutputBytes) {
              callback(
                new AudioAdapterError(
                  'Generated speech exceeds the configured output limit.',
                  {
                    code: AUDIO_ADAPTER_ERRORS.OUTPUT_TOO_LARGE,
                    statusCode: 413,
                  },
                ),
              );

              return;
            }

            callback(null, buffer);
          } catch (error) {
            callback(error);
          }
        },
      });

      const stream = source.pipe(limited);

      stream.once('end', () => {
        void close();
      });

      stream.once('error', (error) => {
        void close(error);

        emitError({
          requestId,
          operation,
          code: error?.code ??
            AUDIO_ADAPTER_ERRORS.STREAM_FAILED,
          message: 'The audio stream failed.',
        });
      });

      stream.once('close', () => {
        if (!closedStream) {
          void close();
        }
      });

      return Object.freeze({
        id: requestId,
        requestId,
        model,
        voice,
        format,
        stream,

        get bytesRead() {
          return bytesRead;
        },

        get closed() {
          return closedStream;
        },

        close,
      });
    } catch (error) {
      timeout.cleanup();

      const normalized = normalizeProviderError(
        error,
        operation,
        timeout.signal,
      );

      emitError({
        requestId,
        operation,
        code: normalized.code,
        message: normalized.message,
      });

      throw normalized;
    }
  }

  /**
   * --------------------------------------------------------------------------
   * 12.5 SAVE GENERATED SPEECH
   * --------------------------------------------------------------------------
   *
   * Saves generated audio without buffering the entire response.
   *
   * Uses:
   * - Bounded streaming.
   * - Temporary file.
   * - Atomic destination creation.
   * - No-follow file flags where supported.
   * - Private file permissions.
   */

  async function saveSpeech({
    response,
    outputDirectory = config.defaultOutputDirectory,
    filename,
    format = config.speechFormat,
    overwrite = config.overwriteFiles,
    signal,
  } = {}) {
    return execute(
      'save_speech',
      { signal },
      async ({
        signal: operationSignal,
      }) => {
        validateSpeechFormat(format);
        validateAbortSignal(operationSignal);

        if (typeof overwrite !== 'boolean') {
          throw new AudioAdapterError(
            'overwrite must be a boolean.',
            {
              code: AUDIO_ADAPTER_ERRORS.INVALID_REQUEST,
              statusCode: 400,
            },
          );
        }

        normalizeSpeechResponse(response);

        const safeFilename = filename ??
          `${randomUUID()}.${format}`;

        validateNonEmptyString(
          safeFilename,
          'Output filename',
          config.maxFilenameLength,
        );

        if (
          safeFilename !== basename(safeFilename) ||
          safeFilename.includes('/') ||
          safeFilename.includes('\\') ||
          safeFilename.includes('\0') ||
          safeFilename === '.' ||
          safeFilename === '..' ||
          extname(safeFilename).toLowerCase() !== `.${format}`
        ) {
          throw new AudioAdapterError(
            'Invalid audio output filename.',
            {
              code: AUDIO_ADAPTER_ERRORS.INVALID_PATH,
              statusCode: 400,
            },
          );
        }

        const resolved = await resolveManagedFile({
          directory: outputDirectory,
          requestedPath: safeFilename,
          allowAbsolutePaths: false,
          allowSymlinks: false,
          createDirectories: config.createDirectories,
          mustExist: false,
        });

        const outputPath = resolved.path;
        const directory = dirname(outputPath);

        const directoryStat = await lstat(directory);

        if (
          !directoryStat.isDirectory() ||
          directoryStat.isSymbolicLink()
        ) {
          throw new AudioAdapterError(
            'Audio output directory is not a regular directory.',
            {
              code: AUDIO_ADAPTER_ERRORS.INVALID_PATH,
              statusCode: 403,
            },
          );
        }

        const existing = await lstat(outputPath).catch(() => null);

        if (existing) {
          if (existing.isSymbolicLink()) {
            throw new AudioAdapterError(
              'Audio output cannot overwrite a symbolic link.',
              {
                code: AUDIO_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
                statusCode: 403,
              },
            );
          }

          if (!existing.isFile()) {
            throw new AudioAdapterError(
              'Audio output destination is not a regular file.',
              {
                code: AUDIO_ADAPTER_ERRORS.INVALID_PATH,
                statusCode: 400,
              },
            );
          }

          if (!overwrite) {
            throw new AudioAdapterError(
              'The audio output file already exists.',
              {
                code: AUDIO_ADAPTER_ERRORS.FILE_EXISTS,
                statusCode: 409,
              },
            );
          }
        }

        const temporaryPath = resolve(
          directory,
          `.${safeFilename}.${randomUUID()}.tmp`,
        );

        const source = toNodeReadable(response.body);

        const limit = createByteLimitTransform(
          config.maxOutputBytes,
        );

        const destination = createWriteStream(
          temporaryPath,
          {
            flags:
              FS_CONSTANTS.O_CREAT |
              FS_CONSTANTS.O_EXCL |
              FS_CONSTANTS.O_WRONLY |
              (FS_CONSTANTS.O_NOFOLLOW ?? 0),
            mode: 0o600,
          },
        );

        try {
          throwIfAborted(operationSignal, 'save_speech');

          await pipeline(
            source,
            limit.transform,
            destination,
            {
              signal: operationSignal,
            },
          );

          throwIfAborted(operationSignal, 'save_speech');

          const bytes = limit.getBytes();

          if (bytes <= 0) {
            throw new AudioAdapterError(
              'Generated audio is empty.',
              {
                code: AUDIO_ADAPTER_ERRORS.INVALID_RESPONSE,
                statusCode: 502,
              },
            );
          }

          if (overwrite) {
            const current = await lstat(outputPath).catch(() => null);

            if (current?.isSymbolicLink()) {
              throw new AudioAdapterError(
                'Audio output destination became a symbolic link.',
                {
                  code: AUDIO_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
                  statusCode: 403,
                },
              );
            }

            await rename(temporaryPath, outputPath);
          } else {
            await link(temporaryPath, outputPath);
            await rm(temporaryPath, { force: true });
          }

          return Object.freeze({
            filename: safeFilename,
            path: outputPath,
            size: bytes,
            format,
            mimeType: format === 'mp3'
              ? 'audio/mpeg'
              : format === 'opus'
                ? 'audio/opus'
                : format === 'aac'
                  ? 'audio/aac'
                  : format === 'flac'
                    ? 'audio/flac'
                    : format === 'wav'
                      ? 'audio/wav'
                      : 'audio/pcm',
          });
        } catch (error) {
          source.destroy();
          limit.transform.destroy();

          destination.destroy();

          await rm(
            temporaryPath,
            { force: true },
          ).catch(() => {});

          if (error instanceof AudioAdapterError) {
            throw error;
          }

          if (error?.code === 'EEXIST') {
            throw new AudioAdapterError(
              'The audio output file already exists.',
              {
                code: AUDIO_ADAPTER_ERRORS.FILE_EXISTS,
                statusCode: 409,
                cause: error,
              },
            );
          }

          throw new AudioAdapterError(
            'Generated audio could not be saved.',
            {
              code: AUDIO_ADAPTER_ERRORS.WRITE_FAILED,
              statusCode: 500,
              cause: error,
            },
          );
        }
      },
    );
  }

  /**
   * --------------------------------------------------------------------------
   * 12.6 AUDIO FILE INSPECTION
   * --------------------------------------------------------------------------
   */

  async function inspectFile(file, options = {}) {
    return execute(
      'inspect_file',
      options,
      async ({ signal }) => {
        const audio = await resolveAudioFile(
          file,
          config,
          signal,
        );

        return Object.freeze({
          name: audio.name,
          extension: audio.extension,
          mimeType: audio.mimeType,
          size: audio.size,
          sizeBytes: audio.size,
          sizeMegabytes: Number(
            (audio.size / (1024 * 1024)).toFixed(3),
          ),
        });
      },
    );
  }

  /**
   * --------------------------------------------------------------------------
   * 12.7 ADAPTER STATUS
   * --------------------------------------------------------------------------
   */

  async function inspect() {
    assertOpen();

    return Object.freeze({
      name: 'MedOrbitsAudioAdapter',
      version: AUDIO_ADAPTER_VERSION,
      provider: 'openai',
      closed,
      activeStreams: activeStreams.size,

      models: Object.freeze({
        transcription: SUPPORTED_TRANSCRIPTION_MODELS,
        translation: SUPPORTED_TRANSLATION_MODELS,
        speech: SUPPORTED_SPEECH_MODELS,
      }),

      supportedFormats: Object.freeze({
        input: config.allowedInputExtensions,
        speech: SUPPORTED_SPEECH_FORMATS,
        transcription: SUPPORTED_TRANSCRIPTION_FORMATS,
      }),

      limits: Object.freeze({
        maxAudioBytes: config.maxAudioBytes,
        maxOutputBytes: config.maxOutputBytes,
        maxTextCharacters: config.maxTextCharacters,
        maxPromptCharacters: config.maxPromptCharacters,
        defaultTimeoutMs: config.defaultTimeoutMs,
        maxTimeoutMs: config.maxTimeoutMs,
      }),

      storage: Object.freeze({
        uploadDirectory: config.defaultAudioDirectory,
        outputDirectory: config.defaultOutputDirectory,
        absolutePathsAllowed: config.allowAbsolutePaths,
        symbolicLinksAllowed: config.allowSymlinks,
      }),
    });
  }

  /**
   * --------------------------------------------------------------------------
   * 12.8 ADAPTER SHUTDOWN
   * --------------------------------------------------------------------------
   */

  async function close() {
    if (closed) {
      return Object.freeze({
        closed: true,
        activeStreams: activeStreams.size,
      });
    }

    closed = true;

    const streams = [...activeStreams];

    await Promise.allSettled(
      streams.map((stream) =>
        stream.close(
          new AudioAdapterError(
            'The audio adapter is shutting down.',
            {
              code: AUDIO_ADAPTER_ERRORS.ABORTED,
              statusCode: 499,
            },
          ),
        ),
      ),
    );

    return Object.freeze({
      closed: true,
      activeStreams: activeStreams.size,
    });
  }

  return Object.freeze({
    version: AUDIO_ADAPTER_VERSION,

    transcribe,
    translate,

    synthesize,
    synthesizeStream,
    saveSpeech,

    inspectFile,
    inspect,

    close,
  });
}

/**
 * ============================================================================
 * 13. FACTORY HELPER
 * ============================================================================
 */

export function createAudioAdapterFromClient(
  client,
  defaults = {},
) {
  return createAudioAdapter({
    client,
    defaults,
  });
}

/**
 * ============================================================================
 * 14. ERROR UTILITIES
 * ============================================================================
 */

export function isAudioAdapterError(error) {
  return error instanceof AudioAdapterError;
}

export function getAudioAdapterVersion() {
  return AUDIO_ADAPTER_VERSION;
}

/**
 * ============================================================================
 * 15. MODULE METADATA
 * ============================================================================
 */

export const AUDIO_ADAPTER_METADATA = Object.freeze({
  name: 'MedOrbits OpenAI Audio Adapter',
  version: AUDIO_ADAPTER_VERSION,
  module: 'openai/clients/adapters/audio.adapter.js',

  project: 'MedOrbits Global',
  projectVersion: '3.2.3',

  runtime: 'node',
  minimumNodeVersion: '22.19.0',

  provider: 'openai',

  operations: Object.freeze([
    'transcribe',
    'translate',
    'synthesize',
    'synthesizeStream',
    'saveSpeech',
    'inspectFile',
    'inspect',
    'close',
  ]),

  capabilities: Object.freeze({
    transcription: true,
    translation: true,
    textToSpeech: true,
    speechStreaming: true,
    boundedFileUpload: true,
    boundedFileDownload: true,
    atomicFilePersistence: true,
    fileSignatureValidation: true,
    dependencyInjection: true,
    abortSignal: true,
    timeoutPropagation: true,
    lifecycleManagement: true,
    lazySdkCapabilityDetection: true,
  }),

  security: Object.freeze({
    credentialLogging: false,
    audioPayloadLogging: false,
    transcriptLogging: false,
    boundedFileSize: true,
    restrictedFileExtensions: true,
    fileSignatureValidation: true,
    pathTraversalProtection: true,
    symbolicLinkProtection: true,
    privateFilePermissions: true,
    atomicFileWrites: true,
    arbitraryUrlDownloads: false,
    automaticRetries: false,
  }),
});

/**
 * ============================================================================
 * 16. DEFAULT EXPORT
 * ============================================================================
 */

export default Object.freeze({
  AUDIO_ADAPTER_VERSION,
  AUDIO_ADAPTER_ERRORS,
  AUDIO_ADAPTER_DEFAULTS,

  SUPPORTED_AUDIO_EXTENSIONS,
  SUPPORTED_SPEECH_FORMATS,
  SUPPORTED_SPEECH_VOICES,
  SUPPORTED_TRANSCRIPTION_MODELS,
  SUPPORTED_TRANSLATION_MODELS,
  SUPPORTED_SPEECH_MODELS,
  SUPPORTED_TRANSCRIPTION_FORMATS,

  AUDIO_MIME_TYPES,

  AudioAdapterError,

  createAudioAdapter,
  createAudioAdapterFromClient,

  isAudioAdapterError,
  getAudioAdapterVersion,

  metadata: AUDIO_ADAPTER_METADATA,
});

/**
 * ============================================================================
 * END OF FILE
 * ============================================================================
 */
