/**
 * MedOrbits Global
 * File: src/workers/reminders.worker.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Process due reminders using injected storage and delivery services.
 *
 * Features:
 *   - Due reminder retrieval.
 *   - Configurable batch processing.
 *   - Retry handling.
 *   - Expiration checks.
 *   - Delivery status updates.
 *   - Graceful shutdown.
 *   - Structured logging.
 *
 * No automatic execution on import.
 */

import { randomUUID } from 'node:crypto';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  batchSize: 100,
  maxRetries: 3,
  retryDelayMs: 1000,
  pollingIntervalMs: 60000,
  processingTimeoutMs: 30000,
  maxRunDurationMs: 120000,
  concurrency: 5
});

const REMINDER_STATUSES = Object.freeze({
  PENDING: 'pending',
  PROCESSING: 'processing',
  SENT: 'sent',
  FAILED: 'failed',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled'
});

const REMINDER_CHANNELS = Object.freeze([
  'email',
  'sms',
  'whatsapp',
  'push',
  'in_app'
]);

function createLogger(logger = console) {
  return {
    info(message, metadata = {}) {
      logger.info?.('[reminders-worker] ' + message, metadata);
    },
    warn(message, metadata = {}) {
      logger.warn?.('[reminders-worker] ' + message, metadata);
    },
    error(message, metadata = {}) {
      logger.error?.('[reminders-worker] ' + message, metadata);
    }
  };
}

function createWorkerError(message, code, statusCode = 400) {
  const error = new Error(message);
  error.name = 'RemindersWorkerError';
  error.code = code;
  error.statusCode = statusCode;
  return error;
}

function validateConfig(config = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('Reminder worker configuration must be an object.');
  }

  const settings = {
    ...DEFAULT_CONFIG,
    ...config
  };

  for (const key of [
    'batchSize',
    'pollingIntervalMs',
    'processingTimeoutMs',
    'maxRunDurationMs',
    'concurrency'
  ]) {
    if (!Number.isInteger(settings[key]) || settings[key] < 1) {
      throw new RangeError(`${key} must be a positive integer.`);
    }
  }

  if (
    !Number.isInteger(settings.maxRetries) ||
    settings.maxRetries < 0
  ) {
    throw new RangeError('maxRetries must be non-negative.');
  }

  if (
    !Number.isFinite(settings.retryDelayMs) ||
    settings.retryDelayMs < 0
  ) {
    throw new RangeError('retryDelayMs must be non-negative.');
  }

  return settings;
}

function validateReminder(reminder) {
  if (
    !reminder ||
    typeof reminder !== 'object' ||
    Array.isArray(reminder)
  ) {
    throw createWorkerError(
      'Invalid reminder record.',
      'INVALID_REMINDER'
    );
  }

  if (
    typeof reminder.id !== 'string' ||
    reminder.id.trim() === ''
  ) {
    throw createWorkerError(
      'Reminder ID is required.',
      'REMINDER_ID_REQUIRED'
    );
  }

  if (!REMINDER_CHANNELS.includes(reminder.channel)) {
    throw createWorkerError(
      'Unsupported reminder channel.',
      'UNSUPPORTED_REMINDER_CHANNEL'
    );
  }

  if (
    typeof reminder.recipient !== 'string' ||
    reminder.recipient.trim() === ''
  ) {
    throw createWorkerError(
      'Reminder recipient is required.',
      'REMINDER_RECIPIENT_REQUIRED'
    );
  }

  if (
    typeof reminder.message !== 'string' ||
    reminder.message.trim() === ''
  ) {
    throw createWorkerError(
      'Reminder message is required.',
      'REMINDER_MESSAGE_REQUIRED'
    );
  }

  const scheduledAt = new Date(reminder.scheduledAt);

  if (Number.isNaN(scheduledAt.getTime())) {
    throw createWorkerError(
      'Invalid reminder schedule.',
      'INVALID_REMINDER_SCHEDULE'
    );
  }

  if (
    reminder.expiresAt !== undefined &&
    reminder.expiresAt !== null &&
    Number.isNaN(new Date(reminder.expiresAt).getTime())
  ) {
    throw createWorkerError(
      'Invalid reminder expiration.',
      'INVALID_REMINDER_EXPIRATION'
    );
  }

  return {
    ...reminder,
    scheduledAt,
    expiresAt: reminder.expiresAt
      ? new Date(reminder.expiresAt)
      : null
  };
}

function sleep(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Reminder worker stopped.'));
      return;
    }

    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, milliseconds);

    function onAbort() {
      clearTimeout(timer);
      cleanup();
      reject(new Error('Reminder worker stopped.'));
    }

    function cleanup() {
      signal?.removeEventListener('abort', onAbort);
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function withTimeout(operation, timeoutMs, signal) {
  const controller = new AbortController();

  const onAbort = () => controller.abort(signal.reason);

  signal?.addEventListener('abort', onAbort, { once: true });

  const timeout = setTimeout(() => {
    controller.abort(new Error('Reminder processing timed out.'));
  }, timeoutMs);

  try {
    return await operation(controller.signal);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function processOneReminder({
  reminder,
  repository,
  deliver,
  settings,
  logger,
  signal
}) {
  const log = logger;
  const validated = validateReminder(reminder);

  const now = new Date();

  if (validated.expiresAt && validated.expiresAt <= now) {
    await repository.markExpired(validated.id);

    log.info('Reminder expired.', {
      reminderId: validated.id
    });

    return {
      reminderId: validated.id,
      status: REMINDER_STATUSES.EXPIRED
    };
  }

  if (validated.scheduledAt > now) {
    return {
      reminderId: validated.id,
      status: 'not_due'
    };
  }

  let lastError;

  for (
    let attempt = 1;
    attempt <= settings.maxRetries + 1;
    attempt += 1
  ) {
    if (signal.aborted) {
      throw new Error('Reminder processing cancelled.');
    }

    try {
      const delivery = await withTimeout(
        (deliverySignal) =>
          deliver(validated, {
            attempt,
            signal: deliverySignal
          }),
        settings.processingTimeoutMs,
        signal
      );

      await repository.markSent(validated.id, {
        deliveredAt: new Date(),
        delivery
      });

      log.info('Reminder delivered.', {
        reminderId: validated.id,
        channel: validated.channel
      });

      return {
        reminderId: validated.id,
        status: REMINDER_STATUSES.SENT,
        attempts: attempt
      };
    } catch (error) {
      lastError = error;

      if (signal.aborted || attempt > settings.maxRetries) {
        break;
      }

      await repository.recordAttempt(validated.id, {
        attempt,
        errorCode: error.code ?? 'DELIVERY_FAILED'
      });

      log.warn('Reminder delivery attempt failed.', {
        reminderId: validated.id,
        attempt,
        error: error.message
      });

      await sleep(settings.retryDelayMs * attempt, signal);
    }
  }

  await repository.markFailed(validated.id, {
    errorCode: lastError?.code ?? 'DELIVERY_FAILED',
    errorMessage: lastError?.message ?? 'Delivery failed.'
  });

  log.error('Reminder delivery failed.', {
    reminderId: validated.id
  });

  return {
    reminderId: validated.id,
    status: REMINDER_STATUSES.FAILED,
    attempts: settings.maxRetries + 1
  };
}

async function runWithConcurrency(items, concurrency, handler) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const index = nextIndex++;

      if (index >= items.length) {
        return;
      }

      try {
        results[index] = await handler(items[index]);
      } catch (error) {
        results[index] = {
          status: 'error',
          error: error.message
        };
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(concurrency, items.length) },
      () => worker()
    )
  );

  return results;
}

export function createRemindersWorker({
  repository,
  deliver,
  config = {},
  logger = console
} = {}) {
  const settings = validateConfig(config);
  const log = createLogger(logger);

  if (!repository || typeof repository !== 'object') {
    throw new TypeError('Reminder repository is required.');
  }

  for (const method of [
    'getDueReminders',
    'markProcessing',
    'markSent',
    'markFailed',
    'markExpired',
    'recordAttempt'
  ]) {
    if (typeof repository[method] !== 'function') {
      throw new TypeError(`Repository method ${method} is required.`);
    }
  }

  if (typeof deliver !== 'function') {
    throw new TypeError('A reminder delivery function is required.');
  }

  let running = false;
  let stopped = false;
  let activeRun = null;
  let loopPromise = null;
  let controller = null;

  const stats = {
    runs: 0,
    fetched: 0,
    sent: 0,
    failed: 0,
    expired: 0,
    errors: 0,
    startedAt: null,
    lastRunAt: null
  };

  async function runOnce({ signal } = {}) {
    if (stopped) {
      throw new Error('Reminder worker has stopped.');
    }

    if (!settings.enabled) {
      return {
        status: 'disabled',
        results: []
      };
    }

    if (activeRun) {
      return activeRun;
    }

    const runSignal = signal ?? new AbortController().signal;

    activeRun = (async () => {
      const startedAt = Date.now();

      stats.runs += 1;
      stats.lastRunAt = new Date().toISOString();

      log.info('Reminder processing cycle started.');

      const reminders = await repository.getDueReminders({
        limit: settings.batchSize,
        now: new Date(),
        statuses: [REMINDER_STATUSES.PENDING],
        signal: runSignal
      });

      if (!Array.isArray(reminders)) {
        throw new TypeError(
          'getDueReminders must return an array.'
        );
      }

      stats.fetched += reminders.length;

      const results = await runWithConcurrency(
        reminders,
        settings.concurrency,
        async (reminder) => {
          if (runSignal.aborted) {
            throw new Error('Reminder processing cancelled.');
          }

          const validated = validateReminder(reminder);

          // This operation must atomically claim the reminder in storage.
          const claimed = await repository.markProcessing(
            validated.id,
            {
              workerId: settings.workerId ?? 'reminders-worker',
              processingAt: new Date()
            }
          );

          if (!claimed) {
            return {
              reminderId: validated.id,
              status: 'already_claimed'
            };
          }

          return processOneReminder({
            reminder: validated,
            repository,
            deliver,
            settings,
            logger: log,
            signal: runSignal
          });
        }
      );

      for (const result of results) {
        if (result.status === REMINDER_STATUSES.SENT) {
          stats.sent += 1;
        } else if (result.status === REMINDER_STATUSES.FAILED) {
          stats.failed += 1;
        } else if (result.status === REMINDER_STATUSES.EXPIRED) {
          stats.expired += 1;
        } else if (result.status === 'error') {
          stats.errors += 1;
        }
      }

      const summary = {
        status: 'completed',
        processed: results.length,
        durationMs: Date.now() - startedAt,
        results
      };

      log.info('Reminder processing cycle completed.', {
        processed: summary.processed,
        durationMs: summary.durationMs
      });

      return summary;
    })();

    try {
      return await activeRun;
    } finally {
      activeRun = null;
    }
  }

  async function start() {
    if (stopped) {
      throw new Error('A stopped reminder worker cannot restart.');
    }

    if (running) {
      return;
    }

    if (!settings.enabled) {
      log.info('Reminder worker is disabled.');
      return;
    }

    running = true;
    controller = new AbortController();
    stats.startedAt = new Date().toISOString();

    log.info('Reminder worker started.', {
      pollingIntervalMs: settings.pollingIntervalMs,
      concurrency: settings.concurrency
    });

    loopPromise = (async () => {
      while (running && !controller.signal.aborted) {
        const cycleStartedAt = Date.now();

        try {
          await runOnce({
            signal: controller.signal
          });
        } catch (error) {
          if (!controller.signal.aborted) {
            stats.errors += 1;

            log.error('Reminder processing cycle failed.', {
              code: error.code ?? 'REMINDER_CYCLE_FAILED',
              message: error.message
            });
          }
        }

        const elapsed = Date.now() - cycleStartedAt;
        const delay = Math.max(
          0,
          settings.pollingIntervalMs - elapsed
        );

        if (running && delay > 0) {
          try {
            await sleep(delay, controller.signal);
          } catch {
            break;
          }
        }
      }
    })();

    return loopPromise;
  }

  async function stop() {
    if (stopped) {
      return getStats();
    }

    stopped = true;
    running = false;
    controller?.abort();

    if (loopPromise) {
      await Promise.race([
        loopPromise,
        new Promise((resolve) => {
          setTimeout(resolve, settings.maxRunDurationMs);
        })
      ]);
    }

    if (activeRun) {
      await Promise.race([
        activeRun.catch(() => {}),
        new Promise((resolve) => {
          setTimeout(resolve, settings.maxRunDurationMs);
        })
      ]);
    }

    log.info('Reminder worker stopped.', getStats());

    return getStats();
  }

  function getStats() {
    return {
      ...stats,
      running,
      stopped,
      active: Boolean(activeRun)
    };
  }

  return Object.freeze({
    start,
    stop,
    runOnce,
    getStats
  });
}

export {
  DEFAULT_CONFIG,
  REMINDER_STATUSES,
  REMINDER_CHANNELS,
  validateConfig,
  validateReminder
};

export default createRemindersWorker;
