'use strict';

import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  intervalMs: 15_000,
  batchSize: 50,
  retryAttempts: 3,
  retryDelayMs: 3000,
});

const VALID_STATUSES = new Set([
  'queued',
  'pending',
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
    throw new TypeError('Email queue dependencies are required.');
  }

  const { emailQueueRepository, emailService } = dependencies;

  if (
    typeof emailQueueRepository?.claimPendingEmails !== 'function' ||
    typeof emailQueueRepository?.markEmailSent !== 'function' ||
    typeof emailQueueRepository?.markEmailFailed !== 'function'
  ) {
    throw new TypeError(
      'Email queue repository must implement claimPendingEmails, markEmailSent and markEmailFailed.',
    );
  }

  if (typeof emailService?.send !== 'function') {
    throw new TypeError('emailService.send must be a function.');
  }

  return dependencies;
}

async function withRetry(operation, config, logger, emailId) {
  let lastError;

  for (let attempt = 1; attempt <= config.retryAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      logger?.warn?.('Email delivery attempt failed.', {
        emailId,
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
 * Process a batch of queued emails.
 *
 * Repository contract:
 * claimPendingEmails({ limit, asOf })
 *
 * Claims must be atomic and include a lease or processing lock.
 */
export async function runEmailQueueJob(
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
      reason: 'Email queue is already processing.',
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
    const emails =
      await deps.emailQueueRepository.claimPendingEmails({
        limit: config.batchSize,
        asOf: new Date(),
      });

    if (!Array.isArray(emails)) {
      throw new TypeError(
        'claimPendingEmails must return an array.',
      );
    }

    for (const email of emails) {
      result.processed += 1;

      if (
        !email?.id ||
        typeof email.to !== 'string' ||
        !email.to.trim() ||
        typeof email.subject !== 'string' ||
        typeof email.html !== 'string'
      ) {
        result.failed += 1;

        logger?.error?.('Invalid queued email record.', {
          emailId: email?.id ?? null,
        });

        continue;
      }

      if (
        email.status &&
        !VALID_STATUSES.has(email.status)
      ) {
        result.failed += 1;

        logger?.warn?.('Email record has an invalid processing status.', {
          emailId: email.id,
        });

        continue;
      }

      try {
        const delivery = await withRetry(
          () => deps.emailService.send({
            to: email.to,
            subject: email.subject,
            html: email.html,
            text: email.text ?? undefined,
            replyTo: email.replyTo ?? undefined,
            headers: email.headers ?? undefined,
            idempotencyKey: `email:${email.id}`,
          }),
          config,
          logger,
          email.id,
        );

        await deps.emailQueueRepository.markEmailSent({
          emailId: email.id,
          sentAt: new Date(),
          providerMessageId: delivery?.messageId ?? null,
        });

        result.sent += 1;
      } catch (error) {
        result.failed += 1;

        try {
          await deps.emailQueueRepository.markEmailFailed({
            emailId: email.id,
            errorCode: 'EMAIL_DELIVERY_FAILED',
            errorMessage: 'Email delivery failed.',
          });
        } catch (persistenceError) {
          logger?.error?.('Could not record email delivery failure.', {
            emailId: email.id,
            error: persistenceError.message,
          });
        }

        logger?.error?.('Email delivery failed.', {
          emailId: email.id,
          error: error.message,
        });
      }
    }

    logger?.info?.('Email queue processing completed.', result);

    return result;
  } finally {
    running = false;
  }
}

/**
 * Start recurring email queue processing.
 */
export function startEmailQueueJob(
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
    throw new Error('Email queue job is already running.');
  }

  stopped = false;

  const logger = dependencies.logger ?? console;

  const scheduleNext = () => {
    if (stopped) return;

    timer = setTimeout(async () => {
      activeRun = runEmailQueueJob(dependencies, { config });

      try {
        await activeRun;
      } catch (error) {
        logger?.error?.('Email queue execution failed.', {
          error: error.message,
        });
      } finally {
        activeRun = null;
        scheduleNext();
      }
    }, config.intervalMs);

    timer.unref?.();
  };

  activeRun = runEmailQueueJob(dependencies, { config })
    .catch((error) => {
      logger?.error?.('Initial email queue processing failed.', {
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

export default startEmailQueueJob;
