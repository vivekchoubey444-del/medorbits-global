/**
 * MedOrbits Global
 * File: src/workers/image.worker.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Validate, optimize and transform uploaded images.
 *
 * Requirements:
 *   - Node.js 22+
 *   - Injected image processor.
 *
 * No automatic execution on import.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  maxFileSizeBytes: 15 * 1024 * 1024,
  maxWidth: 6000,
  maxHeight: 6000,
  maxPixels: 25000000,
  allowedInputFormats: ['jpeg', 'jpg', 'png', 'webp'],
  allowedOutputFormats: ['jpeg', 'png', 'webp'],
  defaultOutputFormat: 'webp',
  quality: 82,
  maxRetries: 2,
  processingTimeoutMs: 30000,
  outputDirectory: null,
  overwrite: false
});

const IMAGE_SIGNATURES = Object.freeze({
  jpeg: Buffer.from([0xff, 0xd8, 0xff]),
  jpg: Buffer.from([0xff, 0xd8, 0xff]),
  png: Buffer.from([
    0x89, 0x50, 0x4e, 0x47,
    0x0d, 0x0a, 0x1a, 0x0a
  ]),
  webp: Buffer.from('RIFF')
});

const OUTPUT_FORMATS = Object.freeze({
  jpeg: 'jpeg',
  png: 'png',
  webp: 'webp'
});

function createLogger(logger = console) {
  return {
    info(message, metadata = {}) {
      logger.info?.('[image-worker] ' + message, metadata);
    },
    warn(message, metadata = {}) {
      logger.warn?.('[image-worker] ' + message, metadata);
    },
    error(message, metadata = {}) {
      logger.error?.('[image-worker] ' + message, metadata);
    }
  };
}

function createImageError(message, code, statusCode = 400) {
  const error = new Error(message);
  error.name = 'ImageWorkerError';
  error.code = code;
  error.statusCode = statusCode;
  return error;
}

function validateConfig(config = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('Image worker configuration must be an object.');
  }

  const settings = {
    ...DEFAULT_CONFIG,
    ...config
  };

  for (const key of [
    'maxFileSizeBytes',
    'maxWidth',
    'maxHeight',
    'maxPixels',
    'processingTimeoutMs'
  ]) {
    if (!Number.isSafeInteger(settings[key]) || settings[key] < 1) {
      throw new RangeError(`${key} must be a positive integer.`);
    }
  }

  if (
    !Number.isInteger(settings.maxRetries) ||
    settings.maxRetries < 0
  ) {
    throw new RangeError('maxRetries must be non-negative.');
  }

  if (
    !Number.isFinite(settings.quality) ||
    settings.quality < 1 ||
    settings.quality > 100
  ) {
    throw new RangeError('quality must be between 1 and 100.');
  }

  if (
    !Array.isArray(settings.allowedInputFormats) ||
    !settings.allowedInputFormats.length
  ) {
    throw new TypeError('At least one input format is required.');
  }

  if (
    !Array.isArray(settings.allowedOutputFormats) ||
    !settings.allowedOutputFormats.length ||
    settings.allowedOutputFormats.some(
      (format) => !OUTPUT_FORMATS[format]
    )
  ) {
    throw new TypeError('Invalid output formats.');
  }

  if (!settings.allowedOutputFormats.includes(settings.defaultOutputFormat)) {
    throw new TypeError('Default output format is not allowed.');
  }

  return settings;
}

function isInside(parent, target) {
  const relative = path.relative(parent, target);

  return (
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function validateImageJob(job, settings) {
  if (!job || typeof job !== 'object' || Array.isArray(job)) {
    throw createImageError('Invalid image job.', 'INVALID_IMAGE_JOB');
  }

  if (
    typeof job.inputPath !== 'string' ||
    job.inputPath.trim() === ''
  ) {
    throw createImageError(
      'Image input path is required.',
      'IMAGE_INPUT_REQUIRED'
    );
  }

  const inputExtension = path
    .extname(job.inputPath)
    .slice(1)
    .toLowerCase();

  if (!settings.allowedInputFormats.includes(inputExtension)) {
    throw createImageError(
      'Unsupported input image format.',
      'UNSUPPORTED_IMAGE_FORMAT'
    );
  }

  const outputFormat =
    job.outputFormat ?? settings.defaultOutputFormat;

  if (!settings.allowedOutputFormats.includes(outputFormat)) {
    throw createImageError(
      'Unsupported output image format.',
      'UNSUPPORTED_OUTPUT_FORMAT'
    );
  }

  const width = job.width ?? settings.maxWidth;
  const height = job.height ?? settings.maxHeight;

  if (
    !Number.isInteger(width) ||
    width < 1 ||
    width > settings.maxWidth ||
    !Number.isInteger(height) ||
    height < 1 ||
    height > settings.maxHeight
  ) {
    throw createImageError(
      'Invalid image dimensions.',
      'INVALID_IMAGE_DIMENSIONS'
    );
  }

  return {
    id: job.id ?? randomUUID(),
    inputPath: path.resolve(job.inputPath),
    outputFormat,
    width,
    height,
    quality: job.quality ?? settings.quality,
    fit: job.fit ?? 'inside'
  };
}

async function validateInputFile(inputPath, settings) {
  let stat;

  try {
    stat = await fs.lstat(inputPath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw createImageError(
        'Input image does not exist.',
        'IMAGE_NOT_FOUND',
        404
      );
    }

    throw error;
  }

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw createImageError(
      'Input must be a regular file.',
      'INVALID_IMAGE_FILE'
    );
  }

  if (stat.size === 0) {
    throw createImageError('Image is empty.', 'EMPTY_IMAGE');
  }

  if (stat.size > settings.maxFileSizeBytes) {
    throw createImageError(
      'Image exceeds the maximum file size.',
      'IMAGE_TOO_LARGE',
      413
    );
  }

  const handle = await fs.open(inputPath, 'r');

  let header;

  try {
    const buffer = Buffer.alloc(12);
    const { bytesRead } = await handle.read(
      buffer,
      0,
      buffer.length,
      0
    );

    header = buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }

  const extension = path.extname(inputPath).slice(1).toLowerCase();
  const signature = IMAGE_SIGNATURES[extension];

  if (
    !signature ||
    header.length < signature.length ||
    !header.subarray(0, signature.length).equals(signature)
  ) {
    throw createImageError(
      'Image signature does not match its extension.',
      'INVALID_IMAGE_SIGNATURE'
    );
  }

  if (
    extension === 'webp' &&
    (header.toString('ascii', 8, 12) !== 'WEBP')
  ) {
    throw createImageError(
      'Invalid WebP file signature.',
      'INVALID_IMAGE_SIGNATURE'
    );
  }

  return {
    size: stat.size,
    extension
  };
}

async function resolveOutputDirectory(directory) {
  if (!directory || typeof directory !== 'string') {
    throw new TypeError('Output directory is required.');
  }

  await fs.mkdir(path.resolve(directory), { recursive: true });

  const realPath = await fs.realpath(path.resolve(directory));

  return realPath;
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function processWithTimeout(processor, input, options, timeoutMs) {
  let timer;

  try {
    return await Promise.race([
      processor(input, options),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(
            createImageError(
              'Image processing timed out.',
              'IMAGE_PROCESSING_TIMEOUT',
              504
            )
          );
        }, timeoutMs);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function processImage({
  job,
  processor,
  config = {},
  logger = console
} = {}) {
  const settings = validateConfig(config);
  const log = createLogger(logger);

  if (!settings.enabled) {
    throw createImageError(
      'Image processing is disabled.',
      'IMAGE_PROCESSING_DISABLED',
      503
    );
  }

  if (typeof processor !== 'function') {
    throw new TypeError('An image processor callback is required.');
  }

  const validatedJob = validateImageJob(job, settings);

  const inputInfo = await validateInputFile(
    validatedJob.inputPath,
    settings
  );

  if (!settings.outputDirectory) {
    throw new TypeError('Image output directory is required.');
  }

  const outputDirectory = await resolveOutputDirectory(
    settings.outputDirectory
  );

  const outputFileName =
    `${validatedJob.id}.${validatedJob.outputFormat}`;

  const outputPath = path.join(outputDirectory, outputFileName);

  if (!isInside(outputDirectory, outputPath)) {
    throw createImageError(
      'Output path is outside the allowed directory.',
      'IMAGE_OUTPUT_PATH_FORBIDDEN',
      403
    );
  }

  if (!settings.overwrite) {
    try {
      await fs.access(outputPath);

      throw createImageError(
        'Output image already exists.',
        'IMAGE_OUTPUT_EXISTS',
        409
      );
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  const startedAt = new Date().toISOString();

  log.info('Image processing started.', {
    imageId: validatedJob.id,
    inputFormat: inputInfo.extension,
    outputFormat: validatedJob.outputFormat
  });

  let lastError;

  for (
    let attempt = 1;
    attempt <= settings.maxRetries + 1;
    attempt += 1
  ) {
    const temporaryPath = path.join(
      outputDirectory,
      `.${validatedJob.id}.${randomUUID()}.tmp`
    );

    try {
      const processingResult = await processWithTimeout(
        processor,
        validatedJob.inputPath,
        {
          outputPath: temporaryPath,
          format: validatedJob.outputFormat,
          width: validatedJob.width,
          height: validatedJob.height,
          quality: validatedJob.quality,
          fit: validatedJob.fit,
          maxPixels: settings.maxPixels
        },
        settings.processingTimeoutMs
      );

      const outputStat = await fs.lstat(temporaryPath);

      if (!outputStat.isFile() || outputStat.isSymbolicLink()) {
        throw createImageError(
          'Image processor did not create a regular output file.',
          'INVALID_IMAGE_OUTPUT'
        );
      }

      if (outputStat.size === 0) {
        throw createImageError(
          'Processed image is empty.',
          'EMPTY_IMAGE_OUTPUT'
        );
      }

      if (settings.overwrite) {
        await fs.rename(temporaryPath, outputPath);
      } else {
        await fs.link(temporaryPath, outputPath);
        await fs.unlink(temporaryPath);
      }

      const result = {
        imageId: validatedJob.id,
        status: 'completed',
        input: {
          format: inputInfo.extension,
          sizeBytes: inputInfo.size
        },
        output: {
          format: validatedJob.outputFormat,
          sizeBytes: outputStat.size,
          path: outputPath
        },
        processing: processingResult ?? null,
        attempts: attempt,
        startedAt,
        completedAt: new Date().toISOString()
      };

      log.info('Image processing completed.', {
        imageId: result.imageId,
        outputSize: result.output.sizeBytes,
        attempts: result.attempts
      });

      return result;
    } catch (error) {
      lastError = error;

      await fs.rm(temporaryPath, { force: true }).catch(() => {});

      if (attempt <= settings.maxRetries) {
        log.warn('Image processing attempt failed.', {
          imageId: validatedJob.id,
          attempt,
          code: error.code ?? 'IMAGE_PROCESSING_FAILED'
        });

        await sleep(1000 * attempt);
      }
    }
  }

  log.error('Image processing failed.', {
    imageId: validatedJob.id,
    code: lastError?.code ?? 'IMAGE_PROCESSING_FAILED'
  });

  throw lastError;
}

export {
  DEFAULT_CONFIG,
  IMAGE_SIGNATURES,
  validateConfig,
  validateImageJob,
  validateInputFile
};

export default processImage;
