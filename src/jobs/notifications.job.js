'use strict';

import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  intervalMs: 30_000,
  batchSize: 100,
  retryAttempts: 3,
  retryDelayMs: 3000,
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
    throw new TypeError('Notification job dependencies are required.');
  }

  if (
    typeof dependencies.notificationRepository?.claimPendingNotifications !==
    'function'
  ) {
    throw new TypeError(
      'notificationRepository.claimPendingNotifications must be a function.',
    );
  }

  if (
    typeof dependencies.notificationService?.deliver !== 'function'
  ) {
    throw new TypeError(
      'notificationService.deliver must be a function.',
    );
  }

  if (
    typeof dependencies.notificationRepository?.markSent !== 'function' ||
    typeof dependencies.notificationRepository?.markFailed !== 'function'
  ) {
    throw new TypeError(
      'Notification repository must implement markSent and markFailed.',
    );
  }

  return dependencies;
}

async function withRetry(operation, config, logger, notificationId) {
  let lastError;

  for (let attempt = 1; attempt <= config.retryAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      logger?.warn?.('Notification delivery attempt failed.', {
        notificationId,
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
 * Process pending notifications.
 *
 * Repository contract:
 * claimPendingNotifications({ limit, asOf })
 * returns notifications atomically claimed for processing.
 */
export async function runNotificationsJob(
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
      processed: 0,
      sent: 0,
      failed: 0,
    };
  }

  if (running) {
    return {
      skipped: true,
      reason: 'Notification processing is already running.',
      processed: 0,
      sent: 0,
      failed: 0,
    };
  }

  running = true;

  const result = {
    skipped: false,
    processed: 0,
    sent: 0,
    failed: 0,
  };

  try {
    const notifications =
      await deps.notificationRepository.claimPendingNotifications({
        limit: config.batchSize,
        asOf: new Date(),
      });

    if (!Array.isArray(notifications)) {
      throw new TypeError(
        'claimPendingNotifications must return an array.',
      );
    }

    for (const notification of notifications) {
      result.processed += 1;

      if (!notification?.id) {
        result.failed += 1;
        logger?.error?.('Invalid notification record encountered.');
        continue;
      }

      try {
        const deliveryResult = await withRetry(
          () => deps.notificationService.deliver(notification),
          config,
          logger,
          notification.id,
        );

        await deps.notificationRepository.markSent({
          notificationId: notification.id,
          deliveredAt: new Date(),
          providerMessageId: deliveryResult?.providerMessageId ?? null,
        });

        result.sent += 1;
      } catch (error) {
        result.failed += 1;

        try {
          await deps.notificationRepository.markFailed({
            notificationId: notification.id,
            errorCode: 'DELIVERY_FAILED',
            errorMessage: 'Notification delivery failed.',
          });
        } catch (persistenceError) {
          logger?.error?.('Could not record notification failure.', {
            notificationId: notification.id,
            error: persistenceError.message,
          });
        }

        logger?.error?.('Notification processing failed.', {
          notificationId: notification.id,
          error: error.message,
        });
      }
    }

    logger?.info?.('Notification job completed.', result);

    return result;
  } finally {
    running = false;
  }
}

/**
 * Start recurring notification processing.
 */
export function startNotificationsJob(dependencies, options = {}) {
  const config = normalizeConfig(options.config);

  validateDependencies(dependencies);

  if (!config.enabled) {
    return {
      stop: async () => {},
      getStatus: () => 'disabled',
    };
  }

  if (!stopped) {
    throw new Error('Notifications job is already running.');
  }

  stopped = false;

  const logger = dependencies.logger ?? console;

  const scheduleNext = () => {
    if (stopped) return;

    timer = setTimeout(async () => {
      activeRun = runNotificationsJob(dependencies, { config });

      try {
        await activeRun;
      } catch (error) {
        logger?.error?.('Notification job execution failed.', {
          error: error.message,
        });
      } finally {
        activeRun = null;
        scheduleNext();
      }
    }, config.intervalMs);

    timer.unref?.();
  };

  activeRun = runNotificationsJob(dependencies, { config })
    .catch((error) => {
      logger?.error?.('Initial notification job execution failed.', {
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

export default startNotificationsJob;
