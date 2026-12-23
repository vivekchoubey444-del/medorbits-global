/**
 * MedOrbits Global
 * OpenAI Images Adapter
 *
 * File: /openai/clients/adapters/image.adapter.js
 * Version: 10.0.0
 * Runtime: Node.js >= 22.19.0
 * Module: ESM
 *
 * Responsibilities:
 * - Generate images through the OpenAI Images API.
 * - Edit images using supported image inputs.
 * - Create image variations where supported.
 * - Support URL and Base64 response formats.
 * - Validate prompts, models, sizes, quality and output formats.
 * - Validate image input files and byte limits.
 * - Save generated image data safely to private storage.
 * - Normalize provider responses and errors.
 * - Support AbortSignal and request timeouts.
 * - Support dependency injection and lifecycle management.
 *
 * Security:
 * - Never accepts API credentials through operation options.
 * - Never logs prompts, image contents or Base64 payloads.
 * - Restricts managed file paths to configured directories.
 * - Rejects symbolic links for managed image paths.
 * - Enforces upload and output byte limits.
 * - Uses atomic file writes for saved image data.
 *
 * Notes:
 * - This adapter does not create an SDK client.
 * - It does not automatically retry provider requests.
 * - It does not automatically delete generated files.
 * - Model capabilities vary. Validate the selected model and
 *   parameters against the installed OpenAI SDK/API version.
 */

import {
  constants as FS_CONSTANTS,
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
  link,
} from 'node:fs/promises';

import {
  basename,
  dirname,
  isAbsolute,
  relative,
  resolve,
  sep,
  extname,
} from 'node:path';

import {
  randomUUID,
} from 'node:crypto';

import {
  Readable,
} from 'node:stream';

import {
  pipeline,
} from 'node:stream/promises';

export const IMAGE_ADAPTER_VERSION = '10.0.0';

export const IMAGE_ADAPTER_ERRORS = Object.freeze({
  INVALID_CLIENT: 'IMAGE_INVALID_CLIENT',
  INVALID_OPTIONS: 'IMAGE_INVALID_OPTIONS',
  INVALID_PROMPT: 'IMAGE_INVALID_PROMPT',
  INVALID_MODEL: 'IMAGE_INVALID_MODEL',
  INVALID_SIZE: 'IMAGE_INVALID_SIZE',
  INVALID_QUALITY: 'IMAGE_INVALID_QUALITY',
  INVALID_FORMAT: 'IMAGE_INVALID_FORMAT',
  INVALID_BACKGROUND: 'IMAGE_INVALID_BACKGROUND',
  INVALID_MODERATION: 'IMAGE_INVALID_MODERATION',
  INVALID_INPUT: 'IMAGE_INVALID_INPUT',
  INVALID_IMAGE: 'IMAGE_INVALID_IMAGE',
  INVALID_PATH: 'IMAGE_INVALID_PATH',
  PATH_OUTSIDE_DIRECTORY: 'IMAGE_PATH_OUTSIDE_DIRECTORY',
  SYMLINK_NOT_ALLOWED: 'IMAGE_SYMLINK_NOT_ALLOWED',
  FILE_NOT_FOUND: 'IMAGE_FILE_NOT_FOUND',
  FILE_TOO_LARGE: 'IMAGE_FILE_TOO_LARGE',
  OUTPUT_TOO_LARGE: 'IMAGE_OUTPUT_TOO_LARGE',
  INVALID_RESPONSE: 'IMAGE_INVALID_RESPONSE',
  PROVIDER_ERROR: 'IMAGE_PROVIDER_ERROR',
  ABORTED: 'IMAGE_ABORTED',
  TIMEOUT: 'IMAGE_TIMEOUT',
  WRITE_ERROR: 'IMAGE_WRITE_ERROR',
  CLOSED: 'IMAGE_ADAPTER_CLOSED',
  UNSUPPORTED_OPERATION: 'IMAGE_UNSUPPORTED_OPERATION',
});

export const IMAGE_ADAPTER_DEFAULTS = Object.freeze({
  model: 'gpt-image-1',
  size: '1024x1024',
  quality: 'auto',
  outputFormat: 'png',
  outputCompression: undefined,
  background: 'auto',
  moderation: 'auto',
  n: 1,

  timeoutMs: 120_000,

  maxPromptCharacters: 20_000,
  maxInputImageBytes: 50 * 1024 * 1024,
  maxOutputImageBytes: 50 * 1024 * 1024,

  maxImagesPerRequest: 4,
  maxSavedFilenameLength: 180,

  uploadDirectory: 'storage/uploads/images',
  outputDirectory: 'storage/generated/images',

  createDirectories: true,
  overwriteFiles: false,
  allowAbsolutePaths: false,
  allowSymlinks: false,

  includeBase64: true,
});

export const SUPPORTED_IMAGE_MODELS = Object.freeze([
  'gpt-image-1',
  'gpt-image-1-mini',
  'dall-e-2',
  'dall-e-3',
]);

export const SUPPORTED_IMAGE_SIZES = Object.freeze([
  'auto',
  '256x256',
  '512x512',
  '1024x1024',
  '1024x1536',
  '1536x1024',
]);

export const SUPPORTED_IMAGE_QUALITIES = Object.freeze([
  'auto',
  'low',
  'medium',
  'high',
  'standard',
  'hd',
]);

export const SUPPORTED_IMAGE_FORMATS = Object.freeze([
  'png',
  'jpeg',
  'webp',
]);

export const SUPPORTED_IMAGE_BACKGROUNDS = Object.freeze([
  'auto',
  'transparent',
  'opaque',
]);

export const SUPPORTED_IMAGE_MODERATION = Object.freeze([
  'auto',
  'low',
]);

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

const IMAGE_MIME_TYPES = Object.freeze({
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
});

const IMAGE_SIGNATURES = Object.freeze({
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpeg: Buffer.from([0xff, 0xd8, 0xff]),
  webp: Buffer.from('RIFF'),
});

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

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function assertPlainObject(value, name) {
  if (!isPlainObject(value)) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_OPTIONS,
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
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_OPTIONS,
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
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_OPTIONS,
        `Sensitive or unsupported option "${key}" is not allowed.`,
      );
    }

    assertSafeKeys(value[key], `${path}.${key}`, seen);
  }

  seen.delete(value);
}

function validateNonEmptyString(value, name, maximum = 512) {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > maximum
  ) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be a non-empty string of at most ${maximum} characters.`,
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
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_OPTIONS,
      `${name} must be an integer between ${minimum} and ${maximum}.`,
    );
  }

  return value;
}

function validatePrompt(prompt, config) {
  validateNonEmptyString(
    prompt,
    'prompt',
    config.maxPromptCharacters,
  );

  return prompt;
}

function validateModel(model) {
  validateNonEmptyString(model, 'model', 128);

  if (!SUPPORTED_IMAGE_MODELS.includes(model)) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_MODEL,
      `Unsupported image model "${model}".`,
      {
        supportedModels: SUPPORTED_IMAGE_MODELS,
      },
    );
  }

  return model;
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
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_OPTIONS,
      'signal must be a valid AbortSignal.',
    );
  }
}

function throwIfAborted(signal) {
  if (!signal?.aborted) {
    return;
  }

  const reason = signal.reason;

  if (reason instanceof ImageAdapterError) {
    throw reason;
  }

  throw new ImageAdapterError(
    IMAGE_ADAPTER_ERRORS.ABORTED,
    'The image operation was aborted.',
  );
}

function createTimeoutSignal(timeoutMs, externalSignal) {
  validateInteger(timeoutMs, 'timeoutMs', 1, 600_000);
  validateSignal(externalSignal);

  const controller = new AbortController();

  const abortFromExternalSignal = () => {
    controller.abort(
      new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.ABORTED,
        'The image operation was aborted.',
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
      new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.TIMEOUT,
        'The image operation exceeded its timeout.',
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
      reason instanceof ImageAdapterError &&
      reason.code === IMAGE_ADAPTER_ERRORS.TIMEOUT
    ) {
      return reason;
    }

    return new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.ABORTED,
      'The image operation was aborted.',
    );
  }

  if (error instanceof ImageAdapterError) {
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

  return new ImageAdapterError(
    IMAGE_ADAPTER_ERRORS.PROVIDER_ERROR,
    'The image provider request failed.',
    {
      status,
      providerCode,
      requestId,
      retryable: status === 429 || (status >= 500 && status <= 599),
    },
    { cause: error },
  );
}

function validateImageParameters(config) {
  validateModel(config.model);

  if (!SUPPORTED_IMAGE_SIZES.includes(config.size)) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_SIZE,
      'Unsupported image size.',
      { supportedSizes: SUPPORTED_IMAGE_SIZES },
    );
  }

  if (!SUPPORTED_IMAGE_QUALITIES.includes(config.quality)) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_QUALITY,
      'Unsupported image quality.',
      { supportedQualities: SUPPORTED_IMAGE_QUALITIES },
    );
  }

  if (!SUPPORTED_IMAGE_FORMATS.includes(config.outputFormat)) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_FORMAT,
      'Unsupported image output format.',
      { supportedFormats: SUPPORTED_IMAGE_FORMATS },
    );
  }

  if (!SUPPORTED_IMAGE_BACKGROUNDS.includes(config.background)) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_BACKGROUND,
      'Unsupported image background setting.',
    );
  }

  if (!SUPPORTED_IMAGE_MODERATION.includes(config.moderation)) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_MODERATION,
      'Unsupported image moderation setting.',
    );
  }

  validateInteger(
    config.n,
    'n',
    1,
    config.maxImagesPerRequest,
  );

  if (config.outputCompression !== undefined) {
    validateInteger(
      config.outputCompression,
      'outputCompression',
      0,
      100,
    );
  }

  if (config.model === 'dall-e-3' && config.n > 1) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_OPTIONS,
      'DALL-E 3 supports one generated image per request.',
    );
  }

  if (
    config.model.startsWith('dall-e-') &&
    config.outputFormat !== 'png'
  ) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_FORMAT,
      'Legacy DALL-E models use PNG output in this adapter.',
    );
  }

  if (
    config.background === 'transparent' &&
    config.outputFormat === 'jpeg'
  ) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_BACKGROUND,
      'Transparent backgrounds cannot be represented in JPEG.',
    );
  }
}

function normalizeConfig(defaults, options = {}) {
  assertPlainObject(defaults, 'defaults');
  assertPlainObject(options, 'options');

  assertSafeKeys(options);

  const config = {
    ...IMAGE_ADAPTER_DEFAULTS,
    ...defaults,
    ...options,
  };

  validateInteger(
    config.maxPromptCharacters,
    'maxPromptCharacters',
    1,
    1_000_000,
  );

  validateInteger(
    config.maxInputImageBytes,
    'maxInputImageBytes',
    1,
    2 * 1024 * 1024 * 1024,
  );

  validateInteger(
    config.maxOutputImageBytes,
    'maxOutputImageBytes',
    1,
    2 * 1024 * 1024 * 1024,
  );

  validateInteger(
    config.maxImagesPerRequest,
    'maxImagesPerRequest',
    1,
    20,
  );

  validateInteger(
    config.maxSavedFilenameLength,
    'maxSavedFilenameLength',
    32,
    255,
  );

  validateInteger(
    config.timeoutMs,
    'timeoutMs',
    1,
    600_000,
  );

  for (const key of [
    'createDirectories',
    'overwriteFiles',
    'allowAbsolutePaths',
    'allowSymlinks',
    'includeBase64',
  ]) {
    if (typeof config[key] !== 'boolean') {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_OPTIONS,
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
    config.outputDirectory,
    'outputDirectory',
    4_096,
  );

  if (config.signal !== undefined) {
    validateSignal(config.signal);
  }

  validateImageParameters(config);

  return config;
}

function resolveImageResources(client) {
  const images = client?.images;

  if (!images || typeof images !== 'object') {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_CLIENT,
      'A compatible OpenAI client with images support is required.',
    );
  }

  return images;
}

function assertPathInside(root, target) {
  const relativePath = relative(root, target);

  if (
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath)
  ) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.PATH_OUTSIDE_DIRECTORY,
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

  const item = await lstat(directory).catch(() => null);

  if (!item || !item.isDirectory()) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_PATH,
      'The configured directory does not exist or is not a directory.',
    );
  }

  if (item.isSymbolicLink()) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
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
  validateNonEmptyString(requestedPath, 'path', 4_096);

  const root = await ensureDirectory(
    resolve(configuredDirectory),
    createDirectories,
  );

  if (isAbsolute(requestedPath) && !allowAbsolutePaths) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_PATH,
      'Absolute paths are not allowed.',
    );
  }

  const candidate = isAbsolute(requestedPath)
    ? resolve(requestedPath)
    : resolve(root, requestedPath);

  assertPathInside(root, candidate);

  const relativePath = relative(root, candidate);

  if (!relativePath || relativePath === '.') {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_PATH,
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
        throw new ImageAdapterError(
          IMAGE_ADAPTER_ERRORS.FILE_NOT_FOUND,
          'The requested image file or directory does not exist.',
        );
      }

      continue;
    }

    if (item.isSymbolicLink() && !allowSymlinks) {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
        'Symbolic links are not allowed in managed image paths.',
      );
    }

    if (index < segments.length - 1 && !item.isDirectory()) {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_PATH,
        'A parent path component is not a directory.',
      );
    }
  }

  if (mustExist) {
    const resolved = await realpath(candidate);

    assertPathInside(root, resolved);

    const item = await stat(resolved);

    if (!item.isFile()) {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_IMAGE,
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

function validateFilename(filename, maximum) {
  validateNonEmptyString(filename, 'filename', maximum);

  if (
    filename === '.' ||
    filename === '..' ||
    filename.includes('/') ||
    filename.includes('\\') ||
    filename.includes('\0') ||
    basename(filename) !== filename
  ) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_PATH,
      'filename must not contain path components.',
    );
  }

  return filename;
}

function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_IMAGE,
      'The image data is too small or invalid.',
    );
  }

  if (
    buffer.subarray(0, 8).equals(IMAGE_SIGNATURES.png)
  ) {
    return 'png';
  }

  if (
    buffer.subarray(0, 3).equals(IMAGE_SIGNATURES.jpeg)
  ) {
    return 'jpeg';
  }

  if (
    buffer.subarray(0, 4).equals(IMAGE_SIGNATURES.webp) &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }

  throw new ImageAdapterError(
    IMAGE_ADAPTER_ERRORS.INVALID_IMAGE,
    'The data does not match a supported image format.',
  );
}

function decodeBase64Image(value, maxBytes) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The provider returned invalid Base64 image data.',
    );
  }

  // Reject malformed Base64 rather than silently accepting invalid input.
  const normalized = value.replace(/\s/g, '');

  if (
    normalized.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(normalized)
  ) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The provider returned malformed Base64 image data.',
    );
  }

  const estimatedBytes = Math.floor(
    (normalized.length * 3) / 4,
  );

  if (estimatedBytes > maxBytes) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.OUTPUT_TOO_LARGE,
      'The generated image exceeds the configured output limit.',
      {
        estimatedBytes,
        maximumBytes: maxBytes,
      },
    );
  }

  const buffer = Buffer.from(normalized, 'base64');

  if (buffer.toString('base64') !== normalized) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The provider returned invalid Base64 image data.',
    );
  }

  if (buffer.length > maxBytes) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.OUTPUT_TOO_LARGE,
      'The generated image exceeds the configured output limit.',
    );
  }

  return buffer;
}

function normalizeImageResult(item, index, config) {
  if (!item || typeof item !== 'object') {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
      `Image result ${index} is invalid.`,
    );
  }

  const result = {
    index,
    revisedPrompt: item.revised_prompt ?? null,
  };

  if (item.b64_json !== undefined) {
    const buffer = decodeBase64Image(
      item.b64_json,
      config.maxOutputImageBytes,
    );

    const format = detectImageFormat(buffer);

    result.format = format;
    result.mimeType = IMAGE_MIME_TYPES[format];

    if (config.includeBase64) {
      result.base64 = item.b64_json;
    }

    result.bytes = buffer.length;
  }

  if (item.url !== undefined) {
    if (typeof item.url !== 'string') {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
        `Image result ${index} has an invalid URL.`,
      );
    }

    let parsedUrl;

    try {
      parsedUrl = new URL(item.url);
    } catch {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
        `Image result ${index} has an invalid URL.`,
      );
    }

    if (parsedUrl.protocol !== 'https:') {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
        'Image URLs must use HTTPS.',
      );
    }

    result.url = parsedUrl.toString();
  }

  if (!result.base64 && !result.url && item.b64_json === undefined) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
      `Image result ${index} contains neither URL nor Base64 data.`,
    );
  }

  return Object.freeze(result);
}

function normalizeImageResponse(response, config, requestId) {
  if (
    !response ||
    !Array.isArray(response.data) ||
    response.data.length === 0
  ) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The image provider returned an invalid response.',
    );
  }

  if (response.data.length > config.n) {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
      'The provider returned more images than requested.',
    );
  }

  return Object.freeze({
    id: requestId,
    created: response.created ?? null,
    model: config.model,
    size: config.size,
    quality: config.quality,
    outputFormat: config.outputFormat,
    background: config.background,
    data: Object.freeze(
      response.data.map((item, index) =>
        normalizeImageResult(item, index, config),
      ),
    ),
    requestId:
      response._request_id ??
      response.request_id ??
      null,
  });
}

function buildGenerationRequest(prompt, config) {
  const request = {
    model: config.model,
    prompt,
    n: config.n,
    size: config.size,
    quality: config.quality,
    output_format: config.outputFormat,
    background: config.background,
    moderation: config.moderation,
  };

  if (config.outputCompression !== undefined) {
    request.output_compression = config.outputCompression;
  }

  return request;
}

function validateImageResource(images, method) {
  if (typeof images[method] !== 'function') {
    throw new ImageAdapterError(
      IMAGE_ADAPTER_ERRORS.UNSUPPORTED_OPERATION,
      `The installed SDK does not support images.${method}().`,
    );
  }

  return images[method].bind(images);
}

function createImageInputStream(path, handle, filename) {
  const stream = handle.createReadStream({
    autoClose: false,
  });

  Object.defineProperty(stream, 'name', {
    value: filename,
    configurable: true,
  });

  return stream;
}

export class ImageAdapterError extends Error {
  constructor(code, message, details = {}, options = {}) {
    super(message, options);

    this.name = 'ImageAdapterError';
    this.code = code;
    this.details = Object.freeze({ ...details });

    Error.captureStackTrace?.(this, ImageAdapterError);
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

export function createImageAdapter({
  client,
  defaults = {},
  onRequest,
  onResponse,
  onError,
} = {}) {
  const images = resolveImageResources(client);

  const generateImage = validateImageResource(
    images,
    'generate',
  );

  for (const [name, callback] of Object.entries({
    onRequest,
    onResponse,
    onError,
  })) {
    if (callback !== undefined && typeof callback !== 'function') {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_OPTIONS,
        `${name} must be a function.`,
      );
    }
  }

  let closed = false;

  function assertOpen() {
    if (closed) {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.CLOSED,
        'The image adapter has been closed.',
      );
    }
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

      onRequest?.(
        Object.freeze({
          requestId,
          operation: operationName,
          model: config.model,
        }),
      );

      const response = await operation({
        config,
        signal: timeout.signal,
        requestId,
      });

      throwIfAborted(timeout.signal);

      onResponse?.(
        Object.freeze({
          requestId,
          operation: operationName,
          success: true,
        }),
      );

      return response;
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

  async function generate(prompt, options = {}) {
    const config = normalizeConfig(defaults, options);

    validatePrompt(prompt, config);

    return execute(
      'generate',
      options,
      async ({ config: operationConfig, signal }) => {
        const request = buildGenerationRequest(
          prompt,
          operationConfig,
        );

        const response = await generateImage(
          request,
          {
            signal,
            timeout: operationConfig.timeoutMs,
          },
        );

        return normalizeImageResponse(
          response,
          operationConfig,
          randomUUID(),
        );
      },
    );
  }

  async function edit({
    prompt,
    image,
    mask,
    options = {},
  } = {}) {
    const config = normalizeConfig(defaults, options);

    validatePrompt(prompt, config);

    const editImage = validateImageResource(
      images,
      'edit',
    );

    const imageFile = await resolveInputImage(
      image,
      config,
    );

    let maskFile;

    if (mask !== undefined) {
      maskFile = await resolveInputImage(
        mask,
        config,
      );
    }

    return execute(
      'edit',
      options,
      async ({ config: operationConfig, signal }) => {
        throwIfAborted(signal);

        const imageHandle = await open(
          imageFile.path,
          FS_CONSTANTS.O_RDONLY |
            (FS_CONSTANTS.O_NOFOLLOW ?? 0),
        );

        let maskHandle;
        let imageStream;
        let maskStream;

        try {
          const imageStat = await imageHandle.stat();

          if (!imageStat.isFile()) {
            throw new ImageAdapterError(
              IMAGE_ADAPTER_ERRORS.INVALID_IMAGE,
              'The input image is not a regular file.',
            );
          }

          imageStream = createImageInputStream(
            imageFile.path,
            imageHandle,
            basename(imageFile.path),
          );

          const request = {
            model: operationConfig.model,
            prompt,
            image: imageStream,
            size: operationConfig.size,
            quality: operationConfig.quality,
            output_format: operationConfig.outputFormat,
            background: operationConfig.background,
            moderation: operationConfig.moderation,
            n: operationConfig.n,
          };

          if (maskFile) {
            maskHandle = await open(
              maskFile.path,
              FS_CONSTANTS.O_RDONLY |
                (FS_CONSTANTS.O_NOFOLLOW ?? 0),
            );

            maskStream = createImageInputStream(
              maskFile.path,
              maskHandle,
              basename(maskFile.path),
            );

            request.mask = maskStream;
          }

          if (operationConfig.outputCompression !== undefined) {
            request.output_compression =
              operationConfig.outputCompression;
          }

          const response = await editImage(
            request,
            {
              signal,
              timeout: operationConfig.timeoutMs,
            },
          );

          return normalizeImageResponse(
            response,
            operationConfig,
            randomUUID(),
          );
        } finally {
          imageStream?.destroy();
          maskStream?.destroy();

          await imageHandle.close().catch(() => {});
          await maskHandle?.close().catch(() => {});
        }
      },
    );
  }

  async function variations({
    image,
    options = {},
  } = {}) {
    const config = normalizeConfig(defaults, options);

    const createVariation = validateImageResource(
      images,
      'createVariation',
    );

    if (
      !['dall-e-2'].includes(config.model)
    ) {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.UNSUPPORTED_OPERATION,
        'Image variations are only enabled for DALL-E 2 in this adapter.',
      );
    }

    const imageFile = await resolveInputImage(
      image,
      config,
    );

    return execute(
      'variations',
      options,
      async ({ config: operationConfig, signal }) => {
        const handle = await open(
          imageFile.path,
          FS_CONSTANTS.O_RDONLY |
            (FS_CONSTANTS.O_NOFOLLOW ?? 0),
        );

        let stream;

        try {
          stream = createImageInputStream(
            imageFile.path,
            handle,
            basename(imageFile.path),
          );

          const response = await createVariation(
            {
              image: stream,
              model: operationConfig.model,
              n: operationConfig.n,
              size: operationConfig.size,
              response_format: 'b64_json',
            },
            {
              signal,
              timeout: operationConfig.timeoutMs,
            },
          );

          return normalizeImageResponse(
            response,
            {
              ...operationConfig,
              outputFormat: 'png',
            },
            randomUUID(),
          );
        } finally {
          stream?.destroy();
          await handle.close().catch(() => {});
        }
      },
    );
  }

  async function resolveInputImage(image, config) {
    if (typeof image !== 'string') {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_INPUT,
        'Image input must be a managed file path.',
      );
    }

    const resolved = await resolveManagedPath({
      configuredDirectory: config.uploadDirectory,
      requestedPath: image,
      allowAbsolutePaths: config.allowAbsolutePaths,
      allowSymlinks: config.allowSymlinks,
      createDirectories: false,
      mustExist: true,
    });

    if (resolved.stat.size > config.maxInputImageBytes) {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.FILE_TOO_LARGE,
        'The input image exceeds the configured size limit.',
        {
          actualBytes: resolved.stat.size,
          maximumBytes: config.maxInputImageBytes,
        },
      );
    }

    const extension = extname(resolved.path)
      .slice(1)
      .toLowerCase();

    if (!Object.hasOwn(IMAGE_MIME_TYPES, extension)) {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_IMAGE,
        'Unsupported input image extension.',
      );
    }

    const handle = await open(
      resolved.path,
      FS_CONSTANTS.O_RDONLY |
        (FS_CONSTANTS.O_NOFOLLOW ?? 0),
    );

    try {
      const header = Buffer.alloc(12);
      const { bytesRead } = await handle.read(
        header,
        0,
        header.length,
        0,
      );

      const signature = header.subarray(0, bytesRead);

      const valid = extension === 'png'
        ? signature.subarray(0, 8).equals(IMAGE_SIGNATURES.png)
        : extension === 'jpg' || extension === 'jpeg'
          ? signature.subarray(0, 3).equals(IMAGE_SIGNATURES.jpeg)
          : signature.subarray(0, 4).equals(IMAGE_SIGNATURES.webp) &&
            signature.toString('ascii', 8, 12) === 'WEBP';

      if (!valid) {
        throw new ImageAdapterError(
          IMAGE_ADAPTER_ERRORS.INVALID_IMAGE,
          'The input image content does not match its file extension.',
        );
      }
    } finally {
      await handle.close();
    }

    return resolved;
  }

  async function saveImage(result, options = {}) {
    assertOpen();

    const config = normalizeConfig(defaults, options);

    if (!result || typeof result !== 'object') {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
        'A valid generated image result is required.',
      );
    }

    let buffer;
    let format;

    if (typeof result.base64 === 'string') {
      buffer = decodeBase64Image(
        result.base64,
        config.maxOutputImageBytes,
      );

      format = detectImageFormat(buffer);
    } else if (Buffer.isBuffer(result.buffer)) {
      buffer = result.buffer;

      if (buffer.length > config.maxOutputImageBytes) {
        throw new ImageAdapterError(
          IMAGE_ADAPTER_ERRORS.OUTPUT_TOO_LARGE,
          'The image exceeds the configured output limit.',
        );
      }

      format = detectImageFormat(buffer);
    } else {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.INVALID_INPUT,
        'saveImage requires Base64 image data or a Buffer. URL downloads are not performed automatically.',
      );
    }

    const filename = validateFilename(
      options.filename ?? `${randomUUID()}.${format}`,
      config.maxSavedFilenameLength,
    );

    const resolved = await resolveManagedPath({
      configuredDirectory: config.outputDirectory,
      requestedPath: filename,
      allowAbsolutePaths: false,
      allowSymlinks: false,
      createDirectories: config.createDirectories,
      mustExist: false,
    });

    const outputPath = resolved.path;
    const directory = dirname(outputPath);

    await mkdir(directory, {
      recursive: config.createDirectories,
      mode: 0o700,
    });

    const directoryStat = await lstat(directory);

    if (
      !directoryStat.isDirectory() ||
      directoryStat.isSymbolicLink()
    ) {
      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
        'The image output directory must be a regular directory.',
      );
    }

    const existing = await lstat(outputPath).catch(() => null);

    if (existing) {
      if (existing.isSymbolicLink()) {
        throw new ImageAdapterError(
          IMAGE_ADAPTER_ERRORS.SYMLINK_NOT_ALLOWED,
          'The image output destination cannot be a symbolic link.',
        );
      }

      if (!existing.isFile()) {
        throw new ImageAdapterError(
          IMAGE_ADAPTER_ERRORS.INVALID_PATH,
          'The image output destination is not a regular file.',
        );
      }

      if (!config.overwriteFiles) {
        throw new ImageAdapterError(
          IMAGE_ADAPTER_ERRORS.INVALID_PATH,
          'The image output file already exists.',
        );
      }
    }

    const temporaryPath = resolve(
      directory,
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

      await temporaryHandle.writeFile(buffer);
      await temporaryHandle.sync();
      await temporaryHandle.close();

      temporaryHandle = null;

      throwIfAborted(config.signal);

      if (config.overwriteFiles) {
        await rename(temporaryPath, outputPath);
      } else {
        await link(temporaryPath, outputPath);
        await rm(temporaryPath, { force: true });
      }

      return Object.freeze({
        filename,
        path: outputPath,
        bytes: buffer.length,
        format,
        mimeType: IMAGE_MIME_TYPES[format],
      });
    } catch (error) {
      await temporaryHandle?.close().catch(() => {});
      await rm(temporaryPath, { force: true }).catch(() => {});

      if (error instanceof ImageAdapterError) {
        throw error;
      }

      throw new ImageAdapterError(
        IMAGE_ADAPTER_ERRORS.WRITE_ERROR,
        'The image could not be saved.',
        {},
        { cause: error },
      );
    }
  }

  async function generateAndSave(prompt, options = {}) {
    const generated = await generate(prompt, options);

    const saved = [];

    for (const item of generated.data) {
      if (!item.base64) {
        throw new ImageAdapterError(
          IMAGE_ADAPTER_ERRORS.INVALID_RESPONSE,
          'The provider did not return Base64 data. URL-only results cannot be saved by this operation.',
        );
      }

      saved.push(
        await saveImage(
          item,
          {
            ...options,
            filename: options.filename
              ? `${randomUUID()}-${options.filename}`
              : undefined,
          },
        ),
      );
    }

    return Object.freeze({
      generated,
      saved: Object.freeze(saved),
    });
  }

  async function inspect() {
    const config = normalizeConfig(defaults);

    return Object.freeze({
      name: 'MedOrbitsImageAdapter',
      version: IMAGE_ADAPTER_VERSION,
      provider: 'openai',
      closed,
      supportedModels: SUPPORTED_IMAGE_MODELS,
      supportedSizes: SUPPORTED_IMAGE_SIZES,
      supportedQualities: SUPPORTED_IMAGE_QUALITIES,
      supportedFormats: SUPPORTED_IMAGE_FORMATS,
      supportedBackgrounds: SUPPORTED_IMAGE_BACKGROUNDS,
      limits: Object.freeze({
        maxPromptCharacters: config.maxPromptCharacters,
        maxInputImageBytes: config.maxInputImageBytes,
        maxOutputImageBytes: config.maxOutputImageBytes,
        maxImagesPerRequest: config.maxImagesPerRequest,
      }),
      directories: Object.freeze({
        uploadDirectory: config.uploadDirectory,
        outputDirectory: config.outputDirectory,
      }),
    });
  }

  async function close() {
    closed = true;

    return Object.freeze({
      closed: true,
      name: 'MedOrbitsImageAdapter',
    });
  }

  return Object.freeze({
    generate,
    edit,
    variations,
    saveImage,
    generateAndSave,
    inspect,
    close,
  });
}

export function createImageAdapterFromClient(client, options = {}) {
  return createImageAdapter({
    ...options,
    client,
  });
}

export function isImageAdapterError(error) {
  return error instanceof ImageAdapterError;
}

export function getImageAdapterVersion() {
  return IMAGE_ADAPTER_VERSION;
}

export default Object.freeze({
  IMAGE_ADAPTER_VERSION,
  IMAGE_ADAPTER_ERRORS,
  IMAGE_ADAPTER_DEFAULTS,
  SUPPORTED_IMAGE_MODELS,
  SUPPORTED_IMAGE_SIZES,
  SUPPORTED_IMAGE_QUALITIES,
  SUPPORTED_IMAGE_FORMATS,
  SUPPORTED_IMAGE_BACKGROUNDS,
  SUPPORTED_IMAGE_MODERATION,
  ImageAdapterError,
  createImageAdapter,
  createImageAdapterFromClient,
  isImageAdapterError,
  getImageAdapterVersion,
});
