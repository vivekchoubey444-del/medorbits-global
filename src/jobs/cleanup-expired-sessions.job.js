'use strict';

import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  intervalMs: 60 * 60 * 1000,
  batchSize: 500,
  retryAttempts: 3,
  retryDelayMs: 5000,
});

let running = false;
let stopped = true;
let timer = null;
let activeRun = null;

function validateDependencies(dependencies) {
  if (!dependencies || typeof dependencies !== 'object') {
    throw new TypeError('Job dependencies are required.');
  }

  if (
    typeof dependencies.sessionRepository?.deleteExpiredSessions !==
    'function'
  ) {
    throw new TypeError(
      'sessionRepository.deleteExpiredSessions must be a function.',
    );
  }

  return dependencies;
}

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

async function withRetry(operation, config, logger) {
  let lastError;

  for (let attempt = 1; attempt <= config.retryAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      logger?.warn?.('Expired session cleanup attempt failed.', {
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
 * Delete expired sessions.
 *
 * Repository contract:
 * deleteExpiredSessions({ limit, asOf }) -> number
 *
 * The repository must delete only expired sessions and return
 * the number of deleted records.
 */
export async function runExpiredSessionCleanup(
  dependencies,
  options = {},
) {
  const deps = validateDependencies(dependencies);
  const config = normalizeConfig(options.config);
  const logger = deps.logger ?? console;

  if (!config.enabled) {
    return {
      skipped: true,
      reason: 'Job disabled.',
      deleted: 0,
    };
  }

  if (running) {
    return {
      skipped: true,
      reason: 'Cleanup is already running.',
      deleted: 0,
    };
  }

  running = true;

  try {
    const deleted = await withRetry(
      () => deps.sessionRepository.deleteExpiredSessions({
        limit: config.batchSize,
        asOf: new Date(),
      }),
      config,
      logger,
    );

    if (!Number.isInteger(deleted) || deleted < 0) {
      throw new TypeError(
        'deleteExpiredSessions must return a non-negative integer.',
      );
    }

    const result = {
      skipped: false,
      deleted,
    };

    logger?.info?.('Expired session cleanup completed.', result);

    return result;
  } catch (error) {
    logger?.error?.('Expired session cleanup failed.', {
      error: error.message,
    });

    throw error;
  } finally {
    running = false;
  }
}

/**
 * Start recurring expired session cleanup.
 */
export function startExpiredSessionCleanupJob(
  dependencies,
  options = {},
) {
  const config = normalizeConfig(options.config);

  validateDependencies(dependencies);

  if (!config.enabled) {
    return {
      stop: async () => {},
      getStatus: () => 'disabled',
    };
  }

  if (!stopped) {
    throw new Error('Expired session cleanup job is already running.');
  }

  stopped = false;

  const logger = dependencies.logger ?? console;

  const scheduleNext = () => {
    if (stopped) return;

    timer = setTimeout(async () => {
      activeRun = runExpiredSessionCleanup(
        dependencies,
        { config },
      );

      try {
        await activeRun;
      } catch {
        // Failure is logged by runExpiredSessionCleanup.
      } finally {
        activeRun = null;
        scheduleNext();
      }
    }, config.intervalMs);

    timer.unref?.();
  };

  activeRun = runExpiredSessionCleanup(dependencies, { config })
    .catch((error) => {
      logger?.error?.('Initial session cleanup failed.', {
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

export default startExpiredSessionCleanupJob;
