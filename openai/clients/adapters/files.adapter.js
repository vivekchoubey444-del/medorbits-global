/**
 * MedOrbits Global
 * OpenAI Files Adapter
 *
 * File: /openai/clients/adapters/files.adapter.js
 * Version: 10.0.0
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * Responsibilities:
 * - Upload files to the OpenAI Files API.
 * - Retrieve file metadata.
 * - List files with safe cursor pagination.
 * - Download file content.
 * - Save downloaded content atomically to disk.
 * - Delete files.
 * - Cancel operations and enforce timeouts.
 * - Validate paths, file sizes, purposes and identifiers.
 * - Normalize provider responses and errors.
 *
 * Security:
 * - Upload paths are restricted to a configured directory.
 * - Download destinations are restricted to a configured directory.
 * - Symlink traversal is rejected for managed file paths.
 * - Upload size is checked before streaming.
 * - Downloads enforce a maximum byte limit.
 * - Temporary files are removed after failed writes.
 * - API credentials and raw provider errors are not returned.
 * - File contents are never logged.
 *
 * Important:
 * - This adapter uses the supplied OpenAI SDK client.
 * - It does not create or own an SDK client.
 * - It does not automatically delete uploaded files.
 * - It does not automatically retry failed operations.
 */

import {
  createReadStream,
} from 'node:fs';

import {
  access,
  lstat,
  mkdir,
  open,
  realpath,
  rename,
  rm,
  stat,
} from 'node:fs/promises';

import {
  constants as FS_CONSTANTS,
} from 'node:fs';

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
  pipeline,
} from 'node:stream/promises';

import {
  Readable,
  Transform,
} from 'node:stream';

export const FILES_ADAPTER_VERSION = '10.0.0';

export const FILES_ADAPTER_ERRORS = Object.freeze({
  INVALID_CLIENT: 'FILES_INVALID_CLIENT',
  INVALID_OPTIONS: 'FILES_INVALID_OPTIONS',
  INVALID_FILE: 'FILES_INVALID_FILE',
  INVALID_FILE_ID: 'FILES_INVALID_FILE_ID',
  INVALID_PURPOSE: 'FILES_INVALID_PURPOSE',
  INVALID_PATH: 'FILES_INVALID_PATH',
  PATH_OUTSIDE_DIRECTORY: 'FILES_PATH_OUTSIDE_DIRECTORY',
  SYMLINK_NOT_ALLOWED: 'FILES_SYMLINK_NOT_ALLOWED',
  FILE_NOT_FOUND: 'FILES_NOT_FOUND',
  FILE_TOO_LARGE: 'FILES_FILE_TOO_LARGE',
  DOWNLOAD_TOO_LARGE: 'FILES_DOWNLOAD_TOO_LARGE',
  INVALID_RESPONSE: 'FILES_INVALID_RESPONSE',
  PROVIDER_ERROR: 'FILES_PROVIDER_ERROR',
  ABORTED: 'FILES_ABORTED',
  TIMEOUT: 'FILES_TIMEOUT',
  STREAM_ERROR: 'FILES_STREAM_ERROR',
  WRITE_ERROR: 'FILES_WRITE_ERROR',
  CLOSED: 'FILES_ADAPTER_CLOSED',
});

export const FILES_ADAPTER_DEFAULTS = Object.freeze({
  uploadDirectory: 'storage/uploads/openai',
  downloadDirectory: 'storage/downloads/openai',

  maxUploadBytes: 512 * 1024 * 1024,
  maxDownloadBytes: 512 * 1024 * 1024,

  timeoutMs: 120_000,

  defaultPurpose: 'assistants',

  defaultPageSize: 100,
  maxPageSize: 100,

  maxPaginationPages: 100,

  overwriteDownloads: false,
  createDirectories: true,

  allowAbsolutePaths: false,
  allowSymlinks: false,

  defaultContentType: 'application/octet-stream',
});

export const SUPPORTED_FILE_PURPOSES = Object.freeze([
  'assistants',
  'batch',
  'fine-tune',
  'vision',
  'user_data',
  'evals',
]);

const FILE_ID_PATTERN = /^file-[A-Za-z0-9_-]{1,200}$/;

const FORBIDDEN_OPTION_KEYS = new Set([
  'apikey',
  'api_key',
  'authorization',
  'accesstoken',
  'access_token',
  'client',
  'clientsecret',
  'client_secret',
  'credentials',
  'headers',
  'organization',
  'organizationid',
  'organization_id',
  'project',
  'projectid',
  'project_id',
  'baseurl',
  'base_url',
  'httpagent',
  'httpsagent',
  'fetch',
  'dispatcher',
  'dangerouslyallowbrowser',
]);

const FILE_METADATA_KEYS = Object.freeze([
  'id',
  'object',
  'bytes',
  'created_at',
  'filename',
  'purpose',
  'status',
  'status_details',
]);

const PROVIDER_ERROR_CODES = new Set([
  'invalid_api_key',
  'authentication_error',
  'permission_denied',
  'rate_limit_exceeded',
  'insufficient_quota',
  'invalid_request_error',
  'file_not_found',
  'server_error',
  'api_error',
]);

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function assertPlainObject(value, name) {
  if (!isPlainObject(value)) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be a plain object.`,
    );
  }
}

function normalizeKey(key) {
  return String(key).replace(/[-_\s]/g, '').toLowerCase();
}

function assertSafeKeys(value, path = 'options', seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') {
    return;
  }

  if (seen.has(value)) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_OPTIONS,
      `Circular values are not allowed in ${path}.`,
    );
  }

  seen.add(value);

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      assertSafeKeys(value[index], `${path}[${index}]`, seen);
    }

    seen.delete(value);
    return;
  }

  if (!isPlainObject(value)) {
    seen.delete(value);
    return;
  }

  for (const key of Object.keys(value)) {
    if (FORBIDDEN_OPTION_KEYS.has(normalizeKey(key))) {
      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.INVALID_OPTIONS,
        `Sensitive or unsupported option "${key}" is not allowed.`,
      );
    }

    assertSafeKeys(value[key], `${path}.${key}`, seen);
  }

  seen.delete(value);
}

function validateNonEmptyString(value, name, maxLength = 512) {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > maxLength
  ) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be a non-empty string of at most ${maxLength} characters.`,
    );
  }

  return value;
}

function validateInteger(value, name, minimum, maximum) {
  if (
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be an integer between ${minimum} and ${maximum}.`,
    );
  }

  return value;
}

function validateFileId(fileId) {
  if (
    typeof fileId !== 'string' ||
    !FILE_ID_PATTERN.test(fileId)
  ) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_FILE_ID,
      'A valid OpenAI file ID is required.',
    );
  }

  return fileId;
}

function validatePurpose(purpose) {
  validateNonEmptyString(purpose, 'purpose', 64);

  if (!SUPPORTED_FILE_PURPOSES.includes(purpose)) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_PURPOSE,
      'The requested file purpose is not supported by this adapter.',
      {
        supportedPurposes: SUPPORTED_FILE_PURPOSES,
      },
    );
  }

  return purpose;
}

function validateSignal(signal) {
  if (signal === undefined) {
    return;
  }

  if (
    !signal ||
    typeof signal.aborted !== 'boolean' ||
    typeof signal.addEventListener !== 'function'
  ) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_OPTIONS,
      'signal must be a valid AbortSignal.',
    );
  }
}

function throwIfAborted(signal) {
  if (!signal?.aborted) {
    return;
  }

  const reason = signal.reason;

  if (reason instanceof FilesAdapterError) {
    throw reason;
  }

  throw new FilesAdapterError(
    FILES_ADAPTER_ERRORS.ABORTED,
    'The file operation was aborted.',
  );
}

function createTimeoutSignal(timeoutMs, externalSignal) {
  validateInteger(timeoutMs, 'timeoutMs', 1, 600_000);
  validateSignal(externalSignal);

  const controller = new AbortController();

  const abortFromExternalSignal = () => {
    controller.abort(
      new FilesAdapterError(
        FILES_ADAPTER_ERRORS.ABORTED,
        'The file operation was aborted.',
      ),
    );
  };

  if (externalSignal?.aborted) {
    abortFromExternalSignal();
  } else if (externalSignal) {
    externalSignal.addEventListener(
      'abort',
      abortFromExternalSignal,
      { once: true },
    );
  }

  const timer = setTimeout(() => {
    controller.abort(
      new FilesAdapterError(
        FILES_ADAPTER_ERRORS.TIMEOUT,
        'The file operation exceeded its timeout.',
        { timeoutMs },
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
        abortFromExternalSignal,
      );
    },
  };
}

function normalizeProviderError(error, signal) {
  if (signal?.aborted) {
    const reason = signal.reason;

    if (
      reason instanceof FilesAdapterError &&
      reason.code === FILES_ADAPTER_ERRORS.TIMEOUT
    ) {
      return reason;
    }

    return new FilesAdapterError(
      FILES_ADAPTER_ERRORS.ABORTED,
      'The file operation was aborted.',
    );
  }

  if (error instanceof FilesAdapterError) {
    return error;
  }

  const status = Number.isInteger(error?.status)
    ? error.status
    : undefined;

  const rawCode =
    typeof error?.code === 'string'
      ? error.code
      : typeof error?.error?.code === 'string'
        ? error.error.code
        : undefined;

  const providerCode =
    rawCode && PROVIDER_ERROR_CODES.has(rawCode)
      ? rawCode
      : 'api_error';

  const requestId =
    typeof error?.request_id === 'string'
      ? error.request_id
      : typeof error?.headers?.get === 'function'
        ? error.headers.get('x-request-id')
        : undefined;

  return new FilesAdapterError(
    FILES_ADAPTER_ERRORS.PROVIDER_ERROR,
    'The file provider request failed.',
    {
      status,
      providerCode,
      requestId,
      retryable: status === 429 || (status >= 500 && status <= 599),
    },
    { cause: error },
  );
}

function normalizeFileMetadata(file) {
  if (!file || typeof file !== 'object') {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The provider returned invalid file metadata.',
    );
  }

  if (
    typeof file.id !== 'string' ||
    !FILE_ID_PATTERN.test(file.id)
  ) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The provider returned an invalid file identifier.',
    );
  }

  const result = {};

  for (const key of FILE_METADATA_KEYS) {
    if (file[key] !== undefined) {
      result[key] = file[key];
    }
  }

  return Object.freeze(result);
}

function normalizeListResponse(response) {
  if (
    !response ||
    !Array.isArray(response.data)
  ) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The provider returned an invalid file list.',
    );
  }

  return Object.freeze({
    object: response.object ?? 'list',
    data: Object.freeze(
      response.data.map(normalizeFileMetadata),
    ),
    hasMore: Boolean(response.has_more),
    firstId: response.first_id ?? null,
    lastId: response.last_id ?? null,
  });
}

function assertPathInside(root, target) {
  const relativePath = relative(root, target);

  if (
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath)
  ) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.PATH_OUTSIDE_DIRECTORY,
      'The requested path is outside the configured directory.',
    );
  }

  return target;
}

async function ensureDirectory(directory, createDirectories) {
  if (createDirectories) {
    await mkdir(directory, {
      recursive: true,
      mode: 0o700,
    });
  }

  const directoryStat = await lstat(directory).catch(() => null);

  if (!directoryStat || !directoryStat.isDirectory()) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_PATH,
      'The configured directory does not exist or is not a directory.',
    );
  }

  if (directoryStat.isSymbolicLink()) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
      'Symbolic-link directories are not allowed.',
    );
  }

  return realpath(directory);
}

async function resolveManagedPath({
  configuredDirectory,
  requestedPath,
  allowAbsolutePaths,
  allowSymlinks,
  createDirectories,
  mustExist,
}) {
  validateNonEmptyString(
    requestedPath,
    'path',
    4_096,
  );

  const root = await ensureDirectory(
    resolve(configuredDirectory),
    createDirectories,
  );

  if (isAbsolute(requestedPath) && !allowAbsolutePaths) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_PATH,
      'Absolute paths are not allowed.',
    );
  }

  const candidate = isAbsolute(requestedPath)
    ? resolve(requestedPath)
    : resolve(root, requestedPath);

  assertPathInside(root, candidate);

  const relativePath = relative(root, candidate);

  if (!relativePath || relativePath === '.') {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_PATH,
      'A file path is required, not the root directory.',
    );
  }

  const segments = relativePath.split(sep);
  let current = root;

  for (let index = 0; index < segments.length; index += 1) {
    current = resolve(current, segments[index]);

    const item = await lstat(current).catch(() => null);

    if (!item) {
      if (mustExist || index < segments.length - 1) {
        throw new FilesAdapterError(
          FILES_ADAPTER_ERRORS.FILE_NOT_FOUND,
          'The requested file or directory does not exist.',
        );
      }

      continue;
    }

    if (item.isSymbolicLink() && !allowSymlinks) {
      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
        'Symbolic links are not allowed in managed file paths.',
      );
    }

    if (index < segments.length - 1 && !item.isDirectory()) {
      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.INVALID_PATH,
        'A parent path component is not a directory.',
      );
    }
  }

  if (mustExist) {
    const resolved = await realpath(candidate);

    assertPathInside(root, resolved);

    const item = await stat(resolved);

    if (!item.isFile()) {
      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.INVALID_FILE,
        'The requested path is not a regular file.',
      );
    }

    return {
      root,
      path: resolved,
      stat: item,
    };
  }

  return {
    root,
    path: candidate,
    stat: null,
  };
}

function validateFilename(filename) {
  validateNonEmptyString(filename, 'filename', 255);

  if (
    filename === '.' ||
    filename === '..' ||
    filename.includes('/') ||
    filename.includes('\\') ||
    filename.includes('\0') ||
    basename(filename) !== filename
  ) {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_FILE,
      'filename must be a simple file name without path components.',
    );
  }

  return filename;
}

function createByteLimitTransform(maxBytes, errorCode) {
  let bytes = 0;

  return new Transform({
    transform(chunk, encoding, callback) {
      bytes += chunk.length;

      if (bytes > maxBytes) {
        callback(
          new FilesAdapterError(
            errorCode,
            'The file exceeded the configured byte limit.',
            {
              maximumBytes: maxBytes,
              receivedBytes: bytes,
            },
          ),
        );

        return;
      }

      callback(null, chunk);
    },
  });
}

function toNodeReadable(content) {
  if (content instanceof Readable) {
    return content;
  }

  if (content && typeof content.getReader === 'function') {
    return Readable.fromWeb(content);
  }

  if (content && typeof content[Symbol.asyncIterator] === 'function') {
    return Readable.from(content);
  }

  if (content instanceof ArrayBuffer) {
    return Readable.from(Buffer.from(content));
  }

  if (ArrayBuffer.isView(content)) {
    return Readable.from(
      Buffer.from(
        content.buffer,
        content.byteOffset,
        content.byteLength,
      ),
    );
  }

  throw new FilesAdapterError(
    FILES_ADAPTER_ERRORS.STREAM_ERROR,
    'The provider returned an unsupported download stream.',
  );
}

function normalizeConfig(defaults, options = {}) {
  assertPlainObject(defaults, 'defaults');
  assertPlainObject(options, 'options');

  assertSafeKeys(options);

  const config = {
    ...FILES_ADAPTER_DEFAULTS,
    ...defaults,
    ...options,
  };

  validateInteger(
    config.maxUploadBytes,
    'maxUploadBytes',
    1,
    20 * 1024 * 1024 * 1024,
  );

  validateInteger(
    config.maxDownloadBytes,
    'maxDownloadBytes',
    1,
    20 * 1024 * 1024 * 1024,
  );

  validateInteger(
    config.timeoutMs,
    'timeoutMs',
    1,
    600_000,
  );

  validateInteger(
    config.defaultPageSize,
    'defaultPageSize',
    1,
    config.maxPageSize,
  );

  validateInteger(
    config.maxPageSize,
    'maxPageSize',
    1,
    100,
  );

  validateInteger(
    config.maxPaginationPages,
    'maxPaginationPages',
    1,
    10_000,
  );

  for (const key of [
    'overwriteDownloads',
    'createDirectories',
    'allowAbsolutePaths',
    'allowSymlinks',
  ]) {
    if (typeof config[key] !== 'boolean') {
      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.INVALID_OPTIONS,
        `${key} must be a boolean.`,
      );
    }
  }

  validateNonEmptyString(
    config.uploadDirectory,
    'uploadDirectory',
    4_096,
  );

  validateNonEmptyString(
    config.downloadDirectory,
    'downloadDirectory',
    4_096,
  );

  validateNonEmptyString(
    config.defaultContentType,
    'defaultContentType',
    255,
  );

  validatePurpose(config.defaultPurpose);

  if (config.signal !== undefined) {
    validateSignal(config.signal);
  }

  return config;
}

function resolveFilesResource(client) {
  const files = client?.files;

  if (!files || typeof files !== 'object') {
    throw new FilesAdapterError(
      FILES_ADAPTER_ERRORS.INVALID_CLIENT,
      'A compatible OpenAI SDK client with files support is required.',
    );
  }

  return files;
}

export class FilesAdapterError extends Error {
  constructor(code, message, details = {}, options = {}) {
    super(message, options);

    this.name = 'FilesAdapterError';
    this.code = code;
    this.details = Object.freeze({ ...details });

    Error.captureStackTrace?.(this, FilesAdapterError);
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

export function createFilesAdapter({
  client,
  defaults = {},
  onRequest,
  onResponse,
  onError,
} = {}) {
  const files = resolveFilesResource(client);

  const requiredMethods = [
    'create',
    'retrieve',
    'list',
    'content',
    'del',
  ];

  for (const method of requiredMethods) {
    if (typeof files[method] !== 'function') {
      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.INVALID_CLIENT,
        `The supplied SDK client does not implement files.${method}().`,
      );
    }
  }

  for (const [name, callback] of Object.entries({
    onRequest,
    onResponse,
    onError,
  })) {
    if (callback !== undefined && typeof callback !== 'function') {
      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.INVALID_OPTIONS,
        `${name} must be a function.`,
      );
    }
  }

  let closed = false;

  function assertOpen() {
    if (closed) {
      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.CLOSED,
        'The files adapter has been closed.',
      );
    }
  }

  function emitRequest(metadata) {
    onRequest?.(Object.freeze(metadata));
  }

  function emitResponse(metadata) {
    onResponse?.(Object.freeze(metadata));
  }

  function emitError(metadata) {
    try {
      onError?.(Object.freeze(metadata));
    } catch {
      // Observer failures must not replace the operation error.
    }
  }

  async function execute(operationName, options, operation) {
    assertOpen();

    const config = normalizeConfig(defaults, options);
    const requestId = randomUUID();

    const timeout = createTimeoutSignal(
      config.timeoutMs,
      config.signal,
    );

    try {
      throwIfAborted(timeout.signal);

      emitRequest({
        requestId,
        operation: operationName,
      });

      const result = await operation({
        config,
        signal: timeout.signal,
        requestId,
      });

      throwIfAborted(timeout.signal);

      emitResponse({
        requestId,
        operation: operationName,
        success: true,
      });

      return result;
    } catch (error) {
      const normalizedError = normalizeProviderError(
        error,
        timeout.signal,
      );

      emitError({
        requestId,
        operation: operationName,
        code: normalizedError.code,
        message: normalizedError.message,
        details: normalizedError.details,
      });

      throw normalizedError;
    } finally {
      timeout.cleanup();
    }
  }

  async function upload({
    path,
    purpose,
    filename,
    options = {},
  } = {}) {
    assertOpen();

    const config = normalizeConfig(defaults, options);

    const resolved = await resolveManagedPath({
      configuredDirectory: config.uploadDirectory,
      requestedPath: path,
      allowAbsolutePaths: config.allowAbsolutePaths,
      allowSymlinks: config.allowSymlinks,
      createDirectories: false,
      mustExist: true,
    });

    if (resolved.stat.size > config.maxUploadBytes) {
      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.FILE_TOO_LARGE,
        'The upload exceeds the configured maximum size.',
        {
          actualBytes: resolved.stat.size,
          maximumBytes: config.maxUploadBytes,
        },
      );
    }

    const safePurpose = validatePurpose(
      purpose ?? config.defaultPurpose,
    );

    const safeFilename = validateFilename(
      filename ?? basename(resolved.path),
    );

    return execute(
      'upload',
      options,
      async ({ config: operationConfig, signal }) => {
        throwIfAborted(signal);

        const fileHandle = await open(
          resolved.path,
          FS_CONSTANTS.O_RDONLY |
            (FS_CONSTANTS.O_NOFOLLOW ?? 0),
        );

        let stream;

        try {
          const currentStat = await fileHandle.stat();

          if (!currentStat.isFile()) {
            throw new FilesAdapterError(
              FILES_ADAPTER_ERRORS.INVALID_FILE,
              'The upload source is not a regular file.',
            );
          }

          if (currentStat.size > operationConfig.maxUploadBytes) {
            throw new FilesAdapterError(
              FILES_ADAPTER_ERRORS.FILE_TOO_LARGE,
              'The upload exceeds the configured maximum size.',
            );
          }

          stream = fileHandle.createReadStream({
            autoClose: false,
          });

          const response = await files.create(
            {
              file: Object.assign(stream, {
                name: safeFilename,
              }),
              purpose: safePurpose,
            },
            {
              signal,
              timeout: operationConfig.timeoutMs,
            },
          );

          throwIfAborted(signal);

          return normalizeFileMetadata(response);
        } finally {
          stream?.destroy();

          await fileHandle.close().catch(() => {});
        }
      },
    );
  }

  async function retrieve(fileId, options = {}) {
    const safeId = validateFileId(fileId);

    return execute(
      'retrieve',
      options,
      async ({ config, signal }) => {
        const response = await files.retrieve(
          safeId,
          {
            signal,
            timeout: config.timeoutMs,
          },
        );

        return normalizeFileMetadata(response);
      },
    );
  }

  async function list(options = {}) {
    const config = normalizeConfig(defaults, options);

    const limit = options.limit ?? config.defaultPageSize;

    validateInteger(
      limit,
      'limit',
      1,
      config.maxPageSize,
    );

    const purpose = options.purpose;

    if (purpose !== undefined) {
      validatePurpose(purpose);
    }

    const page = options.page;
    const after = options.after;

    if (page !== undefined) {
      assertPlainObject(page, 'page');
    }

    if (after !== undefined) {
      validateNonEmptyString(after, 'after', 256);
    }

    return execute(
      'list',
      options,
      async ({ config: operationConfig, signal }) => {
        const request = {
          limit,
        };

        if (purpose !== undefined) {
          request.purpose = purpose;
        }

        if (after !== undefined) {
          request.after = after;
        }

        if (page?.before !== undefined) {
          validateNonEmptyString(page.before, 'page.before', 256);
          request.before = page.before;
        }

        if (page?.after !== undefined) {
          validateNonEmptyString(page.after, 'page.after', 256);
          request.after = page.after;
        }

        const response = await files.list(
          request,
          {
            signal,
            timeout: operationConfig.timeoutMs,
          },
        );

        return normalizeListResponse(response);
      },
    );
  }

  async function listAll(options = {}) {
    const config = normalizeConfig(defaults, options);

    const limit = options.limit ?? config.defaultPageSize;

    validateInteger(
      limit,
      'limit',
      1,
      config.maxPageSize,
    );

    const maxPages = options.maxPages
      ?? config.maxPaginationPages;

    validateInteger(
      maxPages,
      'maxPages',
      1,
      config.maxPaginationPages,
    );

    const results = [];
    const seenIds = new Set();

    let cursor = options.after;
    let pagesFetched = 0;
    let hasMore = true;

    while (hasMore && pagesFetched < maxPages) {
      throwIfAborted(config.signal);

      const page = await list({
        ...options,
        limit,
        after: cursor,
        page: undefined,
        maxPages: undefined,
      });

      pagesFetched += 1;

      for (const item of page.data) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          results.push(item);
        }
      }

      hasMore = page.hasMore;
      cursor = page.lastId;

      if (hasMore && !cursor) {
        throw new FilesAdapterError(
          FILES_ADAPTER_ERRORS.INVALID_RESPONSE,
          'The provider indicated more files without a pagination cursor.',
        );
      }
    }

    return Object.freeze({
      object: 'list',
      data: Object.freeze(results),
      hasMore,
      pagesFetched,
      nextCursor: hasMore ? cursor : null,
      truncated: hasMore,
    });
  }

  async function download(fileId, options = {}) {
    const safeId = validateFileId(fileId);

    return execute(
      'download',
      options,
      async ({ config, signal }) => {
        const response = await files.content(
          safeId,
          {
            signal,
            timeout: config.timeoutMs,
          },
        );

        throwIfAborted(signal);

        const content = response?.body ?? response;

        if (!content) {
          throw new FilesAdapterError(
            FILES_ADAPTER_ERRORS.INVALID_RESPONSE,
            'The provider returned an empty file response.',
          );
        }

        const readable = toNodeReadable(content);
        const limiter = createByteLimitTransform(
          config.maxDownloadBytes,
          FILES_ADAPTER_ERRORS.DOWNLOAD_TOO_LARGE,
        );

        const chunks = [];

        let totalBytes = 0;

        const collector = new Transform({
          transform(chunk, encoding, callback) {
            totalBytes += chunk.length;
            chunks.push(Buffer.from(chunk));
            callback();
          },
        });

        try {
          await pipeline(
            readable,
            limiter,
            collector,
            { signal },
          );
        } catch (error) {
          readable.destroy();

          throw error;
        }

        throwIfAborted(signal);

        return Object.freeze({
          fileId: safeId,
          buffer: Buffer.concat(chunks, totalBytes),
          bytes: totalBytes,
          contentType:
            response?.headers?.get?.('content-type')
            ?? config.defaultContentType,
        });
      },
    );
  }

  async function saveDownload(fileId, options = {}) {
    assertOpen();

    const config = normalizeConfig(defaults, options);

    const filename = validateFilename(
      options.filename ?? `${validateFileId(fileId)}.bin`,
    );

    const target = await resolveManagedPath({
      configuredDirectory: config.downloadDirectory,
      requestedPath: filename,
      allowAbsolutePaths: false,
      allowSymlinks: false,
      createDirectories: config.createDirectories,
      mustExist: false,
    });

    const outputPath = target.path;
    const outputDirectory = dirname(outputPath);

    await mkdir(outputDirectory, {
      recursive: config.createDirectories,
      mode: 0o700,
    });

    const directoryStat = await lstat(outputDirectory);

    if (
      !directoryStat.isDirectory() ||
      directoryStat.isSymbolicLink()
    ) {
      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
        'The download directory must be a regular directory.',
      );
    }

    const existing = await lstat(outputPath).catch(() => null);

    if (existing) {
      if (existing.isSymbolicLink()) {
        throw new FilesAdapterError(
          FILES_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
          'The download destination cannot be a symbolic link.',
        );
      }

      if (!existing.isFile()) {
        throw new FilesAdapterError(
          FILES_ADAPTER_ERRORS.INVALID_PATH,
          'The download destination is not a regular file.',
        );
      }

      if (!config.overwriteDownloads) {
        throw new FilesAdapterError(
          FILES_ADAPTER_ERRORS.INVALID_PATH,
          'The download destination already exists.',
        );
      }
    }

    const downloaded = await download(fileId, options);

    const temporaryPath = resolve(
      outputDirectory,
      `.${filename}.${randomUUID()}.tmp`,
    );

    let temporaryHandle;

    try {
      temporaryHandle = await open(
        temporaryPath,
        FS_CONSTANTS.O_CREAT |
          FS_CONSTANTS.O_EXCL |
          FS_CONSTANTS.O_WRONLY |
          (FS_CONSTANTS.O_NOFOLLOW ?? 0),
        0o600,
      );

      await temporaryHandle.writeFile(downloaded.buffer);
      await temporaryHandle.sync();
      await temporaryHandle.close();

      temporaryHandle = null;

      throwIfAborted(config.signal);

      if (!config.overwriteDownloads) {
        // Hard-link creation provides no-clobber semantics.
        const { link } = await import('node:fs/promises');

        await link(temporaryPath, outputPath);
        await rm(temporaryPath, { force: true });
      } else {
        await rename(temporaryPath, outputPath);
      }

      return Object.freeze({
        fileId: downloaded.fileId,
        filename,
        path: outputPath,
        bytes: downloaded.bytes,
        contentType: downloaded.contentType,
      });
    } catch (error) {
      await temporaryHandle?.close().catch(() => {});
      await rm(temporaryPath, { force: true }).catch(() => {});

      if (error instanceof FilesAdapterError) {
        throw error;
      }

      throw new FilesAdapterError(
        FILES_ADAPTER_ERRORS.WRITE_ERROR,
        'The downloaded file could not be saved.',
        {},
        { cause: error },
      );
    }
  }

  async function remove(fileId, options = {}) {
    const safeId = validateFileId(fileId);

    return execute(
      'delete',
      options,
      async ({ config, signal }) => {
        const response = await files.del(
          safeId,
          {
            signal,
            timeout: config.timeoutMs,
          },
        );

        return Object.freeze({
          id: safeId,
          deleted: Boolean(response?.deleted),
          object: response?.object ?? 'file',
        });
      },
    );
  }

  async function inspectFile(fileId, options = {}) {
    const metadata = await retrieve(fileId, options);

    return Object.freeze({
      ...metadata,
      isReady: metadata.status === 'processed',
      isProcessing: metadata.status === 'uploaded',
      hasError: metadata.status === 'error',
    });
  }

  async function uploadAndInspect(params = {}) {
    const uploaded = await upload(params);

    return Object.freeze({
      uploaded,
      inspection: await inspectFile(
        uploaded.id,
        params.options,
      ),
    });
  }

  async function close() {
    closed = true;

    return Object.freeze({
      closed: true,
      name: 'MedOrbitsFilesAdapter',
    });
  }

  async function inspect() {
    const config = normalizeConfig(defaults);

    return Object.freeze({
      name: 'MedOrbitsFilesAdapter',
      version: FILES_ADAPTER_VERSION,
      provider: 'openai',
      closed,
      supportedPurposes: SUPPORTED_FILE_PURPOSES,
      limits: Object.freeze({
        maxUploadBytes: config.maxUploadBytes,
        maxDownloadBytes: config.maxDownloadBytes,
        maxPageSize: config.maxPageSize,
        maxPaginationPages: config.maxPaginationPages,
      }),
      directories: Object.freeze({
        uploadDirectory: config.uploadDirectory,
        downloadDirectory: config.downloadDirectory,
      }),
    });
  }

  return Object.freeze({
    upload,
    retrieve,
    list,
    listAll,
    download,
    saveDownload,
    remove,
    delete: remove,
    inspectFile,
    uploadAndInspect,
    inspect,
    close,
  });
}

export function createFilesAdapterFromClient(client, options = {}) {
  return createFilesAdapter({
    ...options,
    client,
  });
}

export function isFilesAdapterError(error) {
  return error instanceof FilesAdapterError;
}

export function getFilesAdapterVersion() {
  return FILES_ADAPTER_VERSION;
}

export default Object.freeze({
  FILES_ADAPTER_VERSION,
  FILES_ADAPTER_ERRORS,
  FILES_ADAPTER_DEFAULTS,
  SUPPORTED_FILE_PURPOSES,
  FilesAdapterError,
  createFilesAdapter,
  createFilesAdapterFromClient,
  isFilesAdapterError,
  getFilesAdapterVersion,
});
