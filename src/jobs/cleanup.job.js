'use strict';

import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  intervalMs: 24 * 60 * 60 * 1000,
  batchSize: 500,
  retryAttempts: 3,
  retryDelayMs: 5000,
});

const CLEANUP_TASKS = Object.freeze([
  'cleanupExpiredSessions',
  'cleanupExpiredTokens',
  'cleanupTemporaryFiles',
  'cleanupExpiredRecords',
]);

let stopped = true;
let running = false;
let timer = null;
let activeRun = null;

function normalizeConfig(config = {}) {
  const result = { ...DEFAULT_CONFIG, ...config };

  for (const key of [
    'intervalMs',
    'batchSize',
    'retryAttempts',
    'retryDelayMs',
  ]) {
    if (!Number.isInteger(result[key]) || result[key] < 1) {
      throw new TypeError(`${key} must be a positive integer.`);
    }
  }

  if (typeof result.enabled !== 'boolean') {
    throw new TypeError('enabled must be a boolean.');
  }

  return Object.freeze(result);
}

function validateDependencies(dependencies) {
  if (!dependencies || typeof dependencies !== 'object') {
    throw new TypeError('Cleanup dependencies are required.');
  }

  if (!dependencies.cleanupServices || typeof dependencies.cleanupServices !== 'object') {
    throw new TypeError('cleanupServices must be provided.');
  }

  return dependencies;
}

async function withRetry(operation, config, logger, taskName) {
  let lastError;

  for (let attempt = 1; attempt <= config.retryAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      logger?.warn?.('Cleanup task attempt failed.', {
        task: taskName,
        attempt,
        error: error.message,
      });

      if (attempt < config.retryAttempts) {
        await delay(config.retryDelayMs);
      }
    }
  }

  throw lastError;
}

/**
 * Execute configured cleanup tasks.
 */
export async function runCleanupJob(
  dependencies,
  options = {},
) {
  const deps = validateDependencies(dependencies);
  const config = normalizeConfig(options.config);
  const logger = deps.logger ?? console;

  if (!config.enabled) {
    return {
      skipped: true,
      reason: 'Cleanup job disabled.',
      tasks: [],
    };
  }

  if (running) {
    return {
      skipped: true,
      reason: 'Cleanup job is already running.',
      tasks: [],
    };
  }

  running = true;

  const results = [];

  try {
    for (const taskName of CLEANUP_TASKS) {
      const task = deps.cleanupServices[taskName];

      if (typeof task !== 'function') {
        continue;
      }

      try {
        const result = await withRetry(
          () => task({
            limit: config.batchSize,
            asOf: new Date(),
          }),
          config,
          logger,
          taskName,
        );

        results.push({
          task: taskName,
          status: 'success',
          result: result ?? null,
        });
      } catch (error) {
        results.push({
          task: taskName,
          status: 'failed',
          error: error.message,
        });

        logger?.error?.('Cleanup task failed.', {
          task: taskName,
          error: error.message,
        });
      }
    }

    const summary = {
      skipped: false,
      total: results.length,
      successful: results.filter((item) => item.status === 'success').length,
      failed: results.filter((item) => item.status === 'failed').length,
      tasks: results,
    };

    logger?.info?.('Cleanup job completed.', {
      total: summary.total,
      successful: summary.successful,
      failed: summary.failed,
    });

    return summary;
  } finally {
    running = false;
  }
}

/**
 * Start the recurring cleanup job.
 */
export function startCleanupJob(dependencies, options = {}) {
  const config = normalizeConfig(options.config);

  validateDependencies(dependencies);

  if (!config.enabled) {
    return {
      stop: async () => {},
      getStatus: () => 'disabled',
    };
  }

  if (!stopped) {
    throw new Error('Cleanup job is already running.');
  }

  stopped = false;

  const logger = dependencies.logger ?? console;

  const scheduleNext = () => {
    if (stopped) return;

    timer = setTimeout(async () => {
      activeRun = runCleanupJob(dependencies, { config });

      try {
        await activeRun;
      } catch (error) {
        logger?.error?.('Cleanup job execution failed.', {
          error: error.message,
        });
      } finally {
        activeRun = null;
        scheduleNext();
      }
    }, config.intervalMs);

    timer.unref?.();
  };

  activeRun = runCleanupJob(dependencies, { config })
    .catch((error) => {
      logger?.error?.('Initial cleanup job execution failed.', {
        error: error.message,
      });
    })
    .finally(() => {
      activeRun = null;
      scheduleNext();
    });

  return {
    stop: async () => {
      stopped = true;

      if (timer) {
        clearTimeout(timer);
        timer = null;
      }

      if (activeRun) {
        await activeRun;
      }
    },

    getStatus: () => (
      stopped ? 'stopped' : running ? 'running' : 'scheduled'
    ),
  };
}

export { CLEANUP_TASKS, DEFAULT_CONFIG };

export default startCleanupJob;
