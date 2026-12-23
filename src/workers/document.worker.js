/**
 * MedOrbits Global
 * File: src/workers/document.worker.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Validate and process uploaded document jobs.
 *
 * Responsibilities:
 *   - Validate document job metadata.
 *   - Restrict accepted document formats.
 *   - Enforce file size limits.
 *   - Verify file signatures.
 *   - Prevent unsafe path access.
 *   - Support injected document processors.
 *   - Report processing results and failures.
 *
 * This module does not start a worker automatically.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  maxFileSizeBytes: 20 * 1024 * 1024,
  maxRetries: 3,
  allowedExtensions: ['.pdf', '.jpg', '.jpeg', '.png'],
  allowedMimeTypes: [
    'application/pdf',
    'image/jpeg',
    'image/png'
  ],
  allowedRoot: null
});

const FILE_SIGNATURES = Object.freeze({
  '.pdf': [
    Buffer.from('%PDF-')
  ],
  '.jpg': [
    Buffer.from([0xff, 0xd8, 0xff])
  ],
  '.jpeg': [
    Buffer.from([0xff, 0xd8, 0xff])
  ],
  '.png': [
    Buffer.from([
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a
    ])
  ]
});

function createLogger(logger = console) {
  return {
    info(message, metadata = {}) {
      logger.info?.('[document-worker] ' + message, metadata);
    },
    warn(message, metadata = {}) {
      logger.warn?.('[document-worker] ' + message, metadata);
    },
    error(message, metadata = {}) {
      logger.error?.('[document-worker] ' + message, metadata);
    }
  };
}

function createDocumentError(message, code, statusCode = 400) {
  const error = new Error(message);
  error.name = 'DocumentWorkerError';
  error.code = code;
  error.statusCode = statusCode;
  return error;
}

function validateConfig(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('Document worker configuration must be an object.');
  }

  const settings = {
    ...DEFAULT_CONFIG,
    ...config
  };

  if (
    !Number.isSafeInteger(settings.maxFileSizeBytes) ||
    settings.maxFileSizeBytes < 1
  ) {
    throw new RangeError('maxFileSizeBytes must be a positive integer.');
  }

  if (
    !Number.isInteger(settings.maxRetries) ||
    settings.maxRetries < 0
  ) {
    throw new RangeError('maxRetries must be a non-negative integer.');
  }

  if (
    !Array.isArray(settings.allowedExtensions) ||
    settings.allowedExtensions.length === 0 ||
    settings.allowedExtensions.some(
      (extension) =>
        typeof extension !== 'string' ||
        !/^\.[a-z0-9]+$/i.test(extension)
    )
  ) {
    throw new TypeError('allowedExtensions must contain valid extensions.');
  }

  if (
    !Array.isArray(settings.allowedMimeTypes) ||
    settings.allowedMimeTypes.length === 0
  ) {
    throw new TypeError('allowedMimeTypes must be a non-empty array.');
  }

  return settings;
}

function validateJob(job) {
  if (!job || typeof job !== 'object' || Array.isArray(job)) {
    throw createDocumentError(
      'Invalid document job.',
      'INVALID_DOCUMENT_JOB'
    );
  }

  if (
    typeof job.filePath !== 'string' ||
    job.filePath.trim() === ''
  ) {
    throw createDocumentError(
      'A document file path is required.',
      'DOCUMENT_PATH_REQUIRED'
    );
  }

  if (
    typeof job.mimeType !== 'string' ||
    job.mimeType.trim() === ''
  ) {
    throw createDocumentError(
      'A document MIME type is required.',
      'DOCUMENT_MIME_REQUIRED'
    );
  }

  if (
    job.mimeType.includes(';') ||
    !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(job.mimeType)
  ) {
    throw createDocumentError(
      'Invalid document MIME type.',
      'INVALID_DOCUMENT_MIME'
    );
  }

  if (
    job.documentId !== undefined &&
    (typeof job.documentId !== 'string' ||
      job.documentId.trim() === '')
  ) {
    throw createDocumentError(
      'Invalid document ID.',
      'INVALID_DOCUMENT_ID'
    );
  }

  return {
    ...job,
    documentId: job.documentId ?? randomUUID(),
    mimeType: job.mimeType.toLowerCase()
  };
}

function isInside(parent, target) {
  const relative = path.relative(parent, target);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function matchesSignature(buffer, extension) {
  const signatures = FILE_SIGNATURES[extension];

  if (!signatures) {
    return false;
  }

  return signatures.some(
    (signature) =>
      buffer.length >= signature.length &&
      buffer.subarray(0, signature.length).equals(signature)
  );
}

function validateFormat(job, settings) {
  const extension = path.extname(job.filePath).toLowerCase();

  if (!settings.allowedExtensions.includes(extension)) {
    throw createDocumentError(
      'Document extension is not allowed.',
      'UNSUPPORTED_DOCUMENT_EXTENSION'
    );
  }

  if (!settings.allowedMimeTypes.includes(job.mimeType)) {
    throw createDocumentError(
      'Document MIME type is not allowed.',
      'UNSUPPORTED_DOCUMENT_MIME'
    );
  }

  const expectedMimeTypes = {
    '.pdf': 'application/pdf',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png'
  };

  if (expectedMimeTypes[extension] !== job.mimeType) {
    throw createDocumentError(
      'Document extension and MIME type do not match.',
      'DOCUMENT_TYPE_MISMATCH'
    );
  }

  return extension;
}

async function validateFile(job, settings) {
  const extension = validateFormat(job, settings);
  const absolutePath = path.resolve(job.filePath);

  if (settings.allowedRoot) {
    const root = await fs.realpath(
      path.resolve(settings.allowedRoot)
    );

    if (!isInside(root, absolutePath)) {
      throw createDocumentError(
        'Document path is outside the allowed directory.',
        'DOCUMENT_PATH_FORBIDDEN',
        403
      );
    }

    const parent = await fs.realpath(path.dirname(absolutePath));

    if (!isInside(root, parent)) {
      throw createDocumentError(
        'Document parent directory is outside the allowed directory.',
        'DOCUMENT_PATH_FORBIDDEN',
        403
      );
    }
  }

  let stat;

  try {
    stat = await fs.lstat(absolutePath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw createDocumentError(
        'Document file does not exist.',
        'DOCUMENT_NOT_FOUND',
        404
      );
    }

    throw error;
  }

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw createDocumentError(
      'Document must be a regular file.',
      'INVALID_DOCUMENT_FILE'
    );
  }

  if (stat.size === 0) {
    throw createDocumentError(
      'Document file is empty.',
      'EMPTY_DOCUMENT'
    );
  }

  if (stat.size > settings.maxFileSizeBytes) {
    throw createDocumentError(
      'Document exceeds the maximum allowed size.',
      'DOCUMENT_TOO_LARGE',
      413
    );
  }

  const handle = await fs.open(absolutePath, 'r');

  let signature;

  try {
    const buffer = Buffer.alloc(16);
    const { bytesRead } = await handle.read(
      buffer,
      0,
      buffer.length,
      0
    );

    signature = buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }

  if (!matchesSignature(signature, extension)) {
    throw createDocumentError(
      'Document file signature is invalid.',
      'INVALID_DOCUMENT_SIGNATURE'
    );
  }

  return {
    filePath: absolutePath,
    extension,
    size: stat.size,
    mimeType: job.mimeType
  };
}

export async function processDocument({
  job,
  processor,
  config = {},
  logger = console
} = {}) {
  const log = createLogger(logger);
  const settings = validateConfig(config);

  if (!settings.enabled) {
    throw createDocumentError(
      'Document processing is disabled.',
      'DOCUMENT_PROCESSING_DISABLED',
      503
    );
  }

  if (typeof processor !== 'function') {
    throw new TypeError('A document processor callback is required.');
  }

  const validatedJob = validateJob(job);

  const result = {
    documentId: validatedJob.documentId,
    status: 'processing',
    attempts: 1,
    startedAt: new Date().toISOString(),
    completedAt: null,
    error: null,
    data: null
  };

  log.info('Document processing started.', {
    documentId: result.documentId
  });

  try {
    const file = await validateFile(validatedJob, settings);

    const data = await processor({
      documentId: result.documentId,
      file,
      job: validatedJob
    });

    result.status = 'completed';
    result.data = data ?? null;
    result.completedAt = new Date().toISOString();

    log.info('Document processing completed.', {
      documentId: result.documentId
    });

    return result;
  } catch (error) {
    result.status = 'failed';
    result.completedAt = new Date().toISOString();
    result.error = {
      code: error.code ?? 'DOCUMENT_PROCESSING_FAILED',
      message: error.message
    };

    log.error('Document processing failed.', {
      documentId: result.documentId,
      code: result.error.code
    });

    throw Object.assign(error, {
      documentResult: result
    });
  }
}

export async function processDocumentWithRetry(options = {}) {
  const settings = validateConfig(options.config ?? {});
  const log = createLogger(options.logger ?? console);

  let lastError;

  for (let attempt = 1; attempt <= settings.maxRetries + 1; attempt += 1) {
    try {
      const result = await processDocument(options);

      result.attempts = attempt;
      return result;
    } catch (error) {
      lastError = error;

      log.warn('Document processing attempt failed.', {
        attempt,
        maxAttempts: settings.maxRetries + 1,
        code: error.code ?? 'DOCUMENT_PROCESSING_FAILED'
      });

      if (attempt > settings.maxRetries) {
        break;
      }
    }
  }

  throw lastError;
}

export { DEFAULT_CONFIG, validateJob, validateFormat };

export default processDocument;
