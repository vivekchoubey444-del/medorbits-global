'use strict';

import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  intervalMs: 60 * 60 * 1000,
  batchSize: 100,
  retryAttempts: 3,
  retryDelayMs: 5000,
  reminderWindowDays: 7,
});

let running = false;
let stopped = true;
let timer = null;
let activeRun = null;

/**
 * Validate job dependencies.
 */
function validateDependencies(dependencies) {
  if (!dependencies || typeof dependencies !== 'object') {
    throw new TypeError('Job dependencies are required.');
  }

  if (typeof dependencies.applicationRepository?.findDueReminders !== 'function') {
    throw new TypeError(
      'applicationRepository.findDueReminders must be a function.',
    );
  }

  if (typeof dependencies.notificationService?.sendApplicationReminder !== 'function') {
    throw new TypeError(
      'notificationService.sendApplicationReminder must be a function.',
    );
  }

  return dependencies;
}

/**
 * Validate job configuration.
 */
function normalizeConfig(config = {}) {
  const result = { ...DEFAULT_CONFIG, ...config };

  for (const key of [
    'intervalMs',
    'batchSize',
    'retryAttempts',
    'retryDelayMs',
    'reminderWindowDays',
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

/**
 * Retry an individual reminder operation.
 */
async function withRetry(operation, config, logger) {
  let lastError;

  for (let attempt = 1; attempt <= config.retryAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      logger?.warn?.('Application reminder attempt failed.', {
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
 * Process due application reminders.
 */
export async function runApplicationReminders(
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
      reason: 'A reminder run is already active.',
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
    const applications =
      await deps.applicationRepository.findDueReminders({
        limit: config.batchSize,
        windowDays: config.reminderWindowDays,
        asOf: new Date(),
      });

    if (!Array.isArray(applications)) {
      throw new TypeError(
        'findDueReminders must return an array.',
      );
    }

    for (const application of applications) {
      result.processed += 1;

      try {
        if (!application?.id || !application?.userId) {
          throw new TypeError(
            'Application reminder requires application ID and user ID.',
          );
        }

        await withRetry(
          () => deps.notificationService.sendApplicationReminder({
            applicationId: application.id,
            userId: application.userId,
            reminderType: application.reminderType ?? 'application-deadline',
            dueAt: application.dueAt ?? null,
          }),
          config,
          logger,
        );

        result.sent += 1;
      } catch (error) {
        result.failed += 1;

        logger?.error?.('Application reminder failed.', {
          applicationId: application?.id ?? null,
          error: error.message,
        });
      }
    }

    logger?.info?.('Application reminder job completed.', result);

    return result;
  } finally {
    running = false;
  }
}

/**
 * Start recurring application reminder processing.
 */
export function startApplicationRemindersJob(
  dependencies,
  options = {},
) {
  const config = normalizeConfig(options.config);

  validateDependencies(dependencies);

  if (!config.enabled) {
    return {
      stop() {},
      getStatus: () => 'disabled',
    };
  }

  if (!stopped) {
    throw new Error('Application reminders job is already running.');
  }

  stopped = false;

  const logger = dependencies.logger ?? console;

  const scheduleNext = () => {
    if (stopped) return;

    timer = setTimeout(async () => {
      activeRun = runApplicationReminders(
        dependencies,
        { config },
      );

      try {
        await activeRun;
      } catch (error) {
        logger?.error?.('Application reminder job execution failed.', {
          error: error.message,
        });
      } finally {
        activeRun = null;
        scheduleNext();
      }
    }, config.intervalMs);

    timer.unref?.();
  };

  // Execute once immediately, then continue on the configured interval.
  activeRun = runApplicationReminders(dependencies, { config })
    .catch((error) => {
      logger?.error?.('Initial application reminder run failed.', {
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

export default startApplicationRemindersJob;
