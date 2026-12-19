'use strict';

/**
 * MedOrbits Global
 * Worker: cleanup.worker.js
 * Version: 3.2.2
 *
 * Runs scheduled cleanup tasks.
 */

const logger = require('../utils/logger');

const TASKS = Object.freeze([
  'cleanupExpiredSessions',
  'cleanupExpiredTokens',
  'cleanupTemporaryFiles',
  'cleanupExpiredRecords',
]);

async function runCleanupWorker(services = {}) {
  const results = [];

  for (const taskName of TASKS) {
    const task = services[taskName];

    if (typeof task !== 'function') continue;

    try {
      const result = await task();

      results.push({
        task: taskName,
        success: true,
        result: result ?? null,
      });
    } catch (error) {
      logger.error?.(`Cleanup task failed: ${taskName}`, {
        message: error.message,
      });

      results.push({
        task: taskName,
        success: false,
        error: error.message,
      });
    }
  }

  return {
    success: results.every((item) => item.success),
    executed: results.length,
    results,
  };
}

module.exports = {
  runCleanupWorker,
};
