'use strict';

import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  intervalMs: 60 * 60 * 1000,
  batchSize: 200,
  retryAttempts: 3,
  retryDelayMs: 5000,
});

let running = false;
let stopped = true;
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
    throw new TypeError('Job dependencies are required.');
  }

  if (
    typeof dependencies.subscriptionRepository?.expireDueSubscriptions !==
    'function'
  ) {
    throw new TypeError(
      'subscriptionRepository.expireDueSubscriptions must be a function.',
    );
  }

  return dependencies;
}

async function withRetry(operation, config, logger) {
  let lastError;

  for (let attempt = 1; attempt <= config.retryAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      logger?.warn?.('Subscription expiration attempt failed.', {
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
 * Expire subscriptions whose validity period has ended.
 *
 * Repository contract:
 * expireDueSubscriptions({ limit, asOf }) -> number
 *
 * The repository must perform the status transition atomically
 * and return the number of subscriptions updated.
 */
export async function runExpireSubscriptionsJob(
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
      expired: 0,
    };
  }

  if (running) {
    return {
      skipped: true,
      reason: 'Subscription expiration is already running.',
      expired: 0,
    };
  }

  running = true;

  try {
    const expired = await withRetry(
      () => deps.subscriptionRepository.expireDueSubscriptions({
        limit: config.batchSize,
        asOf: new Date(),
      }),
      config,
      logger,
    );

    if (!Number.isInteger(expired) || expired < 0) {
      throw new TypeError(
        'expireDueSubscriptions must return a non-negative integer.',
      );
    }

    const result = {
      skipped: false,
      expired,
    };

    logger?.info?.('Subscription expiration job completed.', result);

    return result;
  } catch (error) {
    logger?.error?.('Subscription expiration job failed.', {
      error: error.message,
    });

    throw error;
  } finally {
    running = false;
  }
}

/**
 * Start recurring subscription expiration processing.
 */
export function startExpireSubscriptionsJob(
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
    throw new Error('Subscription expiration job is already running.');
  }

  stopped = false;

  const logger = dependencies.logger ?? console;

  const scheduleNext = () => {
    if (stopped) return;

    timer = setTimeout(async () => {
      activeRun = runExpireSubscriptionsJob(
        dependencies,
        { config },
      );

      try {
        await activeRun;
      } catch {
        // Failure is logged by runExpireSubscriptionsJob.
      } finally {
        activeRun = null;
        scheduleNext();
      }
    }, config.intervalMs);

    timer.unref?.();
  };

  activeRun = runExpireSubscriptionsJob(dependencies, { config })
    .catch((error) => {
      logger?.error?.('Initial subscription expiration failed.', {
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

export { DEFAULT_CONFIG };

export default startExpireSubscriptionsJob;
