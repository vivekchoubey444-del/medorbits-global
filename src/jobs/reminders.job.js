'use strict';

import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  intervalMs: 60 * 60 * 1000,
  batchSize: 100,
  retryAttempts: 3,
  retryDelayMs: 5000,
});

const REMINDER_TYPES = Object.freeze([
  'application-deadline',
  'document-submission',
  'admission-payment',
  'counselling-date',
  'subscription-expiry',
  'appointment',
]);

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
    throw new TypeError('Reminder job dependencies are required.');
  }

  if (
    typeof dependencies.reminderRepository?.claimDueReminders !== 'function' ||
    typeof dependencies.reminderRepository?.markSent !== 'function' ||
    typeof dependencies.reminderRepository?.markFailed !== 'function'
  ) {
    throw new TypeError(
      'Reminder repository must implement claimDueReminders, markSent and markFailed.',
    );
  }

  if (typeof dependencies.notificationService?.deliver !== 'function') {
    throw new TypeError('notificationService.deliver must be a function.');
  }

  return dependencies;
}

async function withRetry(operation, config, logger, reminderId) {
  let lastError;

  for (let attempt = 1; attempt <= config.retryAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      logger?.warn?.('Reminder delivery attempt failed.', {
        reminderId,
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
 * Process reminders that are due.
 *
 * Repository contract:
 * claimDueReminders({ limit, asOf })
 *
 * The repository must atomically claim due reminders and apply
 * a processing lease to prevent duplicate processing.
 */
export async function runRemindersJob(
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
      ignored: 0,
    };
  }

  if (running) {
    return {
      skipped: true,
      reason: 'Reminder processing is already running.',
      processed: 0,
      sent: 0,
      failed: 0,
      ignored: 0,
    };
  }

  running = true;

  const result = {
    skipped: false,
    processed: 0,
    sent: 0,
    failed: 0,
    ignored: 0,
  };

  try {
    const reminders =
      await deps.reminderRepository.claimDueReminders({
        limit: config.batchSize,
        asOf: new Date(),
      });

    if (!Array.isArray(reminders)) {
      throw new TypeError(
        'claimDueReminders must return an array.',
      );
    }

    for (const reminder of reminders) {
      result.processed += 1;

      if (
        !reminder?.id ||
        !REMINDER_TYPES.includes(reminder.type)
      ) {
        result.ignored += 1;

        logger?.warn?.('Invalid reminder record ignored.', {
          reminderId: reminder?.id ?? null,
        });

        continue;
      }

      try {
        const delivery = await withRetry(
          () => deps.notificationService.deliver({
            recipientId: reminder.userId,
            channel: reminder.channel ?? 'email',
            template: reminder.template,
            data: reminder.data ?? {},
            idempotencyKey: `reminder:${reminder.id}`,
          }),
          config,
          logger,
          reminder.id,
        );

        await deps.reminderRepository.markSent({
          reminderId: reminder.id,
          sentAt: new Date(),
          providerMessageId: delivery?.providerMessageId ?? null,
        });

        result.sent += 1;
      } catch (error) {
        result.failed += 1;

        try {
          await deps.reminderRepository.markFailed({
            reminderId: reminder.id,
            errorCode: 'REMINDER_DELIVERY_FAILED',
            errorMessage: 'Reminder delivery failed.',
          });
        } catch (persistenceError) {
          logger?.error?.('Could not record reminder failure.', {
            reminderId: reminder.id,
            error: persistenceError.message,
          });
        }

        logger?.error?.('Reminder delivery failed.', {
          reminderId: reminder.id,
          error: error.message,
        });
      }
    }

    logger?.info?.('Reminder processing completed.', result);

    return result;
  } finally {
    running = false;
  }
}

/**
 * Start recurring reminder processing.
 */
export function startRemindersJob(dependencies, options = {}) {
  const config = normalizeConfig(options.config);

  validateDependencies(dependencies);

  if (!config.enabled) {
    return {
      stop: async () => {},
      getStatus: () => 'disabled',
    };
  }

  if (!stopped) {
    throw new Error('Reminders job is already running.');
  }

  stopped = false;

  const logger = dependencies.logger ?? console;

  const scheduleNext = () => {
    if (stopped) return;

    timer = setTimeout(async () => {
      activeRun = runRemindersJob(dependencies, { config });

      try {
        await activeRun;
      } catch (error) {
        logger?.error?.('Reminders job execution failed.', {
          error: error.message,
        });
      } finally {
        activeRun = null;
        scheduleNext();
      }
    }, config.intervalMs);

    timer.unref?.();
  };

  activeRun = runRemindersJob(dependencies, { config })
    .catch((error) => {
      logger?.error?.('Initial reminders processing failed.', {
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

export {
  DEFAULT_CONFIG,
  REMINDER_TYPES,
};

export default startRemindersJob;
