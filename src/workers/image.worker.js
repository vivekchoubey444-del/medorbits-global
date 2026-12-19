'use strict';

/**
 * MedOrbits Global
 * Worker: image.worker.js
 * Version: 3.2.2
 *
 * Processes image optimization and metadata jobs.
 */

const logger = require('../utils/logger');

async function processImageWorker(job, services = {}) {
  if (!job || typeof job !== 'object') {
    throw new TypeError('A valid image job is required.');
  }

  const { imageId, storageKey, action = 'optimize' } = job;

  if (!imageId || !storageKey) {
    throw new Error('imageId and storageKey are required.');
  }

  const handlers = {
    optimize: services.optimizeImage,
    thumbnail: services.generateThumbnail,
    metadata: services.extractMetadata,
  };

  const handler = handlers[action];

  if (typeof handler !== 'function') {
    throw new Error(`Unsupported image action: ${action}`);
  }

  try {
    const result = await handler({
      imageId,
      storageKey,
      options: job.options ?? {},
    });

    logger.info?.('Image job completed.', { imageId, action });

    return {
      success: true,
      imageId,
      action,
      result: result ?? null,
    };
  } catch (error) {
    logger.error?.('Image job failed.', {
      imageId,
      action,
      message: error.message,
    });

    throw error;
  }
}

module.exports = {
  processImageWorker,
};
