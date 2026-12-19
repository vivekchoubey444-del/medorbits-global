'use strict';

import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  intervalMs: 15_000,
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
    throw new TypeError('Notification processing dependencies are required.');
  }

  const { notificationRepository, notificationService } = dependencies;

  if (
    typeof notificationRepository?.claimPendingNotifications !== 'function' ||
    typeof notificationRepository?.markSent !== 'function' ||
    typeof notificationRepository?.markFailed !== 'function'
  ) {
    throw new TypeError(
      'Notification repository must implement claimPendingNotifications, markSent and markFailed.',
    );
  }

  if (typeof notificationService?.deliver !== 'function') {
    throw new TypeError('notificationService.deliver must be a function.');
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
 *
 * The repository must atomically claim records and apply a processing lease
 * so multiple workers cannot process the same notification simultaneously.
 */
export async function runProcessNotificationsJob(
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
        const delivery = await withRetry(
          () => deps.notificationService.deliver({
            notification,
            idempotencyKey: `notification:${notification.id}`,
          }),
          config,
          logger,
          notification.id,
        );

        await deps.notificationRepository.markSent({
          notificationId: notification.id,
          sentAt: new Date(),
          providerMessageId: delivery?.providerMessageId ?? null,
        });

        result.sent += 1;
      } catch (error) {
        result.failed += 1;

        try {
          await deps.notificationRepository.markFailed({
            notificationId: notification.id,
            errorCode: 'NOTIFICATION_DELIVERY_FAILED',
            errorMessage: 'Notification delivery failed.',
          });
        } catch (persistenceError) {
          logger?.error?.('Could not record notification failure.', {
            notificationId: notification.id,
            error: persistenceError.message,
          });
        }

        logger?.error?.('Notification delivery failed.', {
          notificationId: notification.id,
          error: error.message,
        });
      }
    }

    logger?.info?.('Notification processing completed.', result);

    return result;
  } finally {
    running = false;
  }
}

/**
 * Start recurring notification processing.
 */
export function startProcessNotificationsJob(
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
    throw new Error('Notification processing job is already running.');
  }

  stopped = false;

  const logger = dependencies.logger ?? console;

  const scheduleNext = () => {
    if (stopped) return;

    timer = setTimeout(async () => {
      activeRun = runProcessNotificationsJob(
        dependencies,
        { config },
      );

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

  activeRun = runProcessNotificationsJob(dependencies, { config })
    .catch((error) => {
      logger?.error?.('Initial notification processing failed.', {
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

export default startProcessNotificationsJob;
