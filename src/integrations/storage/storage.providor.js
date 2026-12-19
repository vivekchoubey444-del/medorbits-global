/**
 * =============================================================================
 * MEDORBITS GLOBAL -- STORAGE PROVIDER
 * =============================================================================
 *
 * File: src/integrations/storage/storage.providor.js
 * Version: 1.0.0
 *
 * Runtime: Node.js >= 22
 * Module system: ES Modules
 *
 * PURPOSE
 *   Define a provider-neutral interface for file storage operations.
 *
 * RESPONSIBILITIES
 *   - Validate storage provider implementations.
 *   - Normalize storage operation inputs.
 *   - Provide a consistent storage API.
 *   - Enforce file metadata requirements.
 *   - Support upload, download, deletion, and metadata operations.
 *   - Prevent accidental exposure of storage credentials.
 *
 * SUPPORTED OPERATIONS
 *   - upload()
 *   - download()
 *   - delete()
 *   - exists()
 *   - getMetadata()
 *   - getSignedUrl()
 *
 * SECURITY
 *   - Never trust client-provided storage keys.
 *   - Never expose local filesystem paths.
 *   - Never make private student documents public by default.
 *   - Validate files before passing them to a storage provider.
 *   - Signed URLs must have short expiration periods.
 *
 * IMPORTANT
 *   This module defines a provider contract.
 *   It does not implement an S3, Cloudinary, or filesystem adapter.
 *
 * =============================================================================
 */

'use strict';

// =============================================================================
// CONSTANTS
// =============================================================================

export const STORAGE_OPERATIONS = Object.freeze({
  UPLOAD: 'upload',
  DOWNLOAD: 'download',
  DELETE: 'delete',
  EXISTS: 'exists',
  METADATA: 'metadata',
  SIGNED_URL: 'signed-url',
});

export const STORAGE_VISIBILITY = Object.freeze({
  PRIVATE: 'private',
  PUBLIC: 'public',
});

export const STORAGE_ERRORS = Object.freeze({
  INVALID_PROVIDER: 'STORAGE_INVALID_PROVIDER',
  INVALID_INPUT: 'STORAGE_INVALID_INPUT',
  INVALID_KEY: 'STORAGE_INVALID_KEY',
  FILE_NOT_FOUND: 'STORAGE_FILE_NOT_FOUND',
  UPLOAD_FAILED: 'STORAGE_UPLOAD_FAILED',
  DOWNLOAD_FAILED: 'STORAGE_DOWNLOAD_FAILED',
  DELETE_FAILED: 'STORAGE_DELETE_FAILED',
  METADATA_FAILED: 'STORAGE_METADATA_FAILED',
  SIGNED_URL_FAILED: 'STORAGE_SIGNED_URL_FAILED',
  OPERATION_UNSUPPORTED: 'STORAGE_OPERATION_UNSUPPORTED',
});

// =============================================================================
// STORAGE ERROR
// =============================================================================

export class StorageError extends Error {
  constructor(message, options = {}) {
    super(message, {
      cause: options.cause,
    });

    this.name = 'StorageError';
    this.code = options.code || STORAGE_ERRORS.UPLOAD_FAILED;
    this.operation = options.operation || null;
    this.isOperational = options.isOperational ?? true;

    Error.captureStackTrace?.(this, StorageError);
  }
}

// =============================================================================
// INPUT VALIDATION
// =============================================================================

function requireNonEmptyString(value, fieldName) {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0
  ) {
    throw new StorageError(
      `${fieldName} must be a non-empty string.`,
      {
        code: STORAGE_ERRORS.INVALID_INPUT,
      }
    );
  }

  return value.trim();
}

/**
 * Validates a storage object key.
 *
 * Keys are identifiers, not filesystem paths.
 *
 * @param {string} key
 * @returns {string}
 */
export function validateStorageKey(key) {
  const normalized = requireNonEmptyString(
    key,
    'Storage key'
  );

  if (
    normalized.length > 512 ||
    normalized.startsWith('/') ||
    normalized.includes('\\') ||
    normalized.includes('\0') ||
    normalized.split('/').some(
      (segment) => segment === '.' || segment === '..'
    )
  ) {
    throw new StorageError(
      'Storage key is invalid.',
      {
        code: STORAGE_ERRORS.INVALID_KEY,
      }
    );
  }

  if (!/^[a-zA-Z0-9/_\-.]+$/.test(normalized)) {
    throw new StorageError(
      'Storage key contains unsupported characters.',
      {
        code: STORAGE_ERRORS.INVALID_KEY,
      }
    );
  }

  return normalized;
}

function normalizeVisibility(value) {
  const visibility = value || STORAGE_VISIBILITY.PRIVATE;

  if (
    !Object.values(STORAGE_VISIBILITY).includes(visibility)
  ) {
    throw new StorageError(
      'Unsupported storage visibility.',
      {
        code: STORAGE_ERRORS.INVALID_INPUT,
      }
    );
  }

  return visibility;
}

function normalizeMetadata(metadata = {}) {
  if (
    metadata === null ||
    typeof metadata !== 'object' ||
    Array.isArray(metadata)
  ) {
    throw new StorageError(
      'Storage metadata must be an object.',
      {
        code: STORAGE_ERRORS.INVALID_INPUT,
      }
    );
  }

  const normalized = Object.create(null);

  for (const [key, value] of Object.entries(metadata)) {
    if (
      !/^[a-zA-Z0-9_-]{1,64}$/.test(key) ||
      typeof value !== 'string' ||
      value.length > 1024
    ) {
      throw new StorageError(
        'Storage metadata contains an invalid field.',
        {
          code: STORAGE_ERRORS.INVALID_INPUT,
        }
      );
    }

    normalized[key] = value;
  }

  return normalized;
}

// =============================================================================
// PROVIDER CONTRACT
// =============================================================================

const REQUIRED_PROVIDER_METHODS = Object.freeze([
  'upload',
  'download',
  'delete',
  'exists',
  'getMetadata',
]);

const OPTIONAL_PROVIDER_METHODS = Object.freeze([
  'getSignedUrl',
]);

/**
 * Validates that an adapter implements the storage contract.
 *
 * @param {object} provider
 * @returns {object}
 */
export function validateStorageProvider(provider) {
  if (
    provider === null ||
    typeof provider !== 'object'
  ) {
    throw new StorageError(
      'Storage provider must be an object.',
      {
        code: STORAGE_ERRORS.INVALID_PROVIDER,
      }
    );
  }

  for (const method of REQUIRED_PROVIDER_METHODS) {
    if (typeof provider[method] !== 'function') {
      throw new StorageError(
        `Storage provider is missing required method: ${method}`,
        {
          code: STORAGE_ERRORS.INVALID_PROVIDER,
        }
      );
    }
  }

  for (const method of OPTIONAL_PROVIDER_METHODS) {
    if (
      provider[method] !== undefined &&
      typeof provider[method] !== 'function'
    ) {
      throw new StorageError(
        `Storage provider method ${method} must be a function.`,
        {
          code: STORAGE_ERRORS.INVALID_PROVIDER,
        }
      );
    }
  }

  return provider;
}

// =============================================================================
// STORAGE PROVIDER CLASS
// =============================================================================

export class StorageProvider {
  #provider;
  #name;

  /**
   * @param {object} options
   * @param {string} options.name
   * @param {object} options.adapter
   */
  constructor({ name, adapter } = {}) {
    this.#name = requireNonEmptyString(
      name,
      'Storage provider name'
    );

    this.#provider = validateStorageProvider(adapter);
  }

  /**
   * Returns the provider name.
   *
   * @returns {string}
   */
  get name() {
    return this.#name;
  }

  /**
   * Uploads a file.
   *
   * The adapter must validate and safely persist the supplied stream
   * or buffer. Authorization and file-content inspection must happen
   * before this method is called.
   *
   * @param {object} options
   * @returns {Promise<object>}
   */
  async upload(options = {}) {
    try {
      const {
        key,
        body,
        contentType,
        size,
        visibility,
        metadata,
      } = options;

      const normalizedKey = validateStorageKey(key);

      if (
        !Buffer.isBuffer(body) &&
        !(
          typeof body === 'object' &&
          body !== null &&
          typeof body.pipe === 'function'
        )
      ) {
        throw new StorageError(
          'Upload body must be a Buffer or readable stream.',
          {
            code: STORAGE_ERRORS.INVALID_INPUT,
            operation: STORAGE_OPERATIONS.UPLOAD,
          }
        );
      }

      if (
        contentType !== undefined &&
        (
          typeof contentType !== 'string' ||
          contentType.length > 255 ||
          /[\r\n]/.test(contentType)
        )
      ) {
        throw new StorageError(
          'Invalid content type.',
          {
            code: STORAGE_ERRORS.INVALID_INPUT,
            operation: STORAGE_OPERATIONS.UPLOAD,
          }
        );
      }

      if (
        size !== undefined &&
        (
          !Number.isSafeInteger(size) ||
          size < 0
        )
      ) {
        throw new StorageError(
          'Invalid file size.',
          {
            code: STORAGE_ERRORS.INVALID_INPUT,
            operation: STORAGE_OPERATIONS.UPLOAD,
          }
        );
      }

      const result = await this.#provider.upload({
        key: normalizedKey,
        body,
        contentType,
        size,
        visibility: normalizeVisibility(visibility),
        metadata: normalizeMetadata(metadata),
      });

      if (
        result === null ||
        typeof result !== 'object'
      ) {
        throw new Error(
          'Storage adapter returned an invalid upload result.'
        );
      }

      return Object.freeze({
        provider: this.#name,
        key: normalizedKey,
        etag: result.etag || null,
        size: result.size ?? size ?? null,
        contentType: result.contentType || contentType || null,
      });
    } catch (error) {
      if (error instanceof StorageError) {
        throw error;
      }

      throw new StorageError(
        'File upload failed.',
        {
          code: STORAGE_ERRORS.UPLOAD_FAILED,
          operation: STORAGE_OPERATIONS.UPLOAD,
          cause: error,
        }
      );
    }
  }

  /**
   * Downloads a stored object.
   *
   * @param {string} key
   * @returns {Promise<Buffer|ReadableStream|object>}
   */
  async download(key) {
    const normalizedKey = validateStorageKey(key);

    try {
      return await this.#provider.download(normalizedKey);
    } catch (error) {
      throw new StorageError(
        'File download failed.',
        {
          code: STORAGE_ERRORS.DOWNLOAD_FAILED,
          operation: STORAGE_OPERATIONS.DOWNLOAD,
          cause: error,
        }
      );
    }
  }

  /**
   * Deletes a stored object.
   *
   * @param {string} key
   * @returns {Promise<boolean>}
   */
  async delete(key) {
    const normalizedKey = validateStorageKey(key);

    try {
      const result = await this.#provider.delete(
        normalizedKey
      );

      return result === true;
    } catch (error) {
      throw new StorageError(
        'File deletion failed.',
        {
          code: STORAGE_ERRORS.DELETE_FAILED,
          operation: STORAGE_OPERATIONS.DELETE,
          cause: error,
        }
      );
    }
  }

  /**
   * Checks whether an object exists.
   *
   * @param {string} key
   * @returns {Promise<boolean>}
   */
  async exists(key) {
    const normalizedKey = validateStorageKey(key);

    try {
      return Boolean(
        await this.#provider.exists(normalizedKey)
      );
    } catch (error) {
      throw new StorageError(
        'Storage existence check failed.',
        {
          code: STORAGE_ERRORS.INVALID_PROVIDER,
          operation: STORAGE_OPERATIONS.EXISTS,
          cause: error,
        }
      );
    }
  }

  /**
   * Returns storage object metadata.
   *
   * @param {string} key
   * @returns {Promise<object|null>}
   */
  async getMetadata(key) {
    const normalizedKey = validateStorageKey(key);

    try {
      const result = await this.#provider.getMetadata(
        normalizedKey
      );

      if (result === null || result === undefined) {
        return null;
      }

      if (
        typeof result !== 'object' ||
        Array.isArray(result)
      ) {
        throw new Error(
          'Storage adapter returned invalid metadata.'
        );
      }

      return Object.freeze({
        size: result.size ?? null,
        contentType: result.contentType ?? null,
        lastModified: result.lastModified ?? null,
        etag: result.etag ?? null,
      });
    } catch (error) {
      throw new StorageError(
        'Storage metadata retrieval failed.',
        {
          code: STORAGE_ERRORS.METADATA_FAILED,
          operation: STORAGE_OPERATIONS.METADATA,
          cause: error,
        }
      );
    }
  }

  /**
   * Creates a temporary signed download URL.
   *
   * This operation is available only if the adapter implements
   * getSignedUrl().
   *
   * @param {string} key
   * @param {object} options
   * @returns {Promise<string>}
   */
  async getSignedUrl(key, options = {}) {
    const normalizedKey = validateStorageKey(key);

    if (
      typeof this.#provider.getSignedUrl !== 'function'
    ) {
      throw new StorageError(
        'Signed URLs are not supported by this provider.',
        {
          code: STORAGE_ERRORS.OPERATION_UNSUPPORTED,
          operation: STORAGE_OPERATIONS.SIGNED_URL,
        }
      );
    }

    const expiresIn = options.expiresIn ?? 300;

    if (
      !Number.isSafeInteger(expiresIn) ||
      expiresIn < 1 ||
      expiresIn > 900
    ) {
      throw new StorageError(
        'Signed URL expiration must be between 1 and 900 seconds.',
        {
          code: STORAGE_ERRORS.INVALID_INPUT,
          operation: STORAGE_OPERATIONS.SIGNED_URL,
        }
      );
    }

    try {
      const url = await this.#provider.getSignedUrl(
        normalizedKey,
        { expiresIn }
      );

      if (
        typeof url !== 'string' ||
        !url.startsWith('https://')
      ) {
        throw new Error(
          'Storage adapter returned an invalid signed URL.'
        );
      }

      return url;
    } catch (error) {
      if (error instanceof StorageError) {
        throw error;
      }

      throw new StorageError(
        'Signed URL generation failed.',
        {
          code: STORAGE_ERRORS.SIGNED_URL_FAILED,
          operation: STORAGE_OPERATIONS.SIGNED_URL,
          cause: error,
        }
      );
    }
  }
}

// =============================================================================
// FACTORY
// =============================================================================

/**
 * Creates a validated storage provider.
 *
 * @param {object} options
 * @returns {StorageProvider}
 */
export function createStorageProvider(options) {
  return new StorageProvider(options);
}

// =============================================================================
// END OF FILE
// =============================================================================
