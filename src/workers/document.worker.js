'use strict';

/**
 * MedOrbits Global
 * Worker: document.worker.js
 * Version: 3.2.2
 *
 * Processes document verification jobs.
 */

const logger = require('../utils/logger');

async function processDocumentWorker(job, services = {}) {
  if (!job || typeof job !== 'object') {
    throw new TypeError('A valid document job is required.');
  }

  const { documentId, userId, action = 'verify' } = job;

  if (!documentId || !userId) {
    throw new Error('documentId and userId are required.');
  }

  const handlers = {
    verify: services.verifyDocument,
    process: services.processDocument,
    archive: services.archiveDocument,
  };

  const handler = handlers[action];

  if (typeof handler !== 'function') {
    throw new Error(`Unsupported document action: ${action}`);
  }

  try {
    const result = await handler({
      documentId,
      userId,
      metadata: job.metadata ?? {},
    });

    logger.info?.('Document job completed.', {
      documentId,
      action,
    });

    return {
      success: true,
      documentId,
      action,
      result: result ?? null,
    };
  } catch (error) {
    logger.error?.('Document job failed.', {
      documentId,
      action,
      message: error.message,
    });

    throw error;
  }
}

module.exports = {
  processDocumentWorker,
};
