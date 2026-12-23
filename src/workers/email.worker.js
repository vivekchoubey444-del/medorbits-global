/**
 * MedOrbits Global
 * File: src/workers/email.worker.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Process and deliver email jobs.
 *
 * Features:
 *   - Email job validation.
 *   - HTML and plain-text messages.
 *   - Configurable concurrency.
 *   - Retry and timeout handling.
 *   - Email address validation.
 *   - Delivery result tracking.
 *   - Graceful shutdown.
 *
 * No automatic execution on import.
 */

import { randomUUID } from 'node:crypto';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  concurrency: 5,
  maxRetries: 3,
  retryDelayMs: 1000,
  processingTimeoutMs: 30000,
  maxQueueSize: 1000,
  maxRecipients: 50
});

const EMAIL_PATTERN =
  /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function createLogger(logger = console) {
  return {
    info(message, metadata = {}) {
      logger.info?.('[email-worker] ' + message, metadata);
    },
    warn(message, metadata = {}) {
      logger.warn?.('[email-worker] ' + message, metadata);
    },
    error(message, metadata = {}) {
      logger.error?.('[email-worker] ' + message, metadata);
    }
  };
}

function createEmailError(message, code, statusCode = 400) {
  const error = new Error(message);
  error.name = 'EmailWorkerError';
  error.code = code;
  error.statusCode = statusCode;
  return error;
}

function validateConfig(config = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('Email worker configuration must be an object.');
  }

  const settings = {
    ...DEFAULT_CONFIG,
    ...config
  };

  for (const key of [
    'concurrency',
    'processingTimeoutMs',
    'maxQueueSize',
    'maxRecipients'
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

function normalizeRecipients(value, maxRecipients) {
  const recipients = Array.isArray(value) ? value : [value];

  if (
    recipients.length === 0 ||
    recipients.length > maxRecipients
  ) {
    throw createEmailError(
      'Invalid number of email recipients.',
      'INVALID_RECIPIENT_COUNT'
    );
  }

  const normalized = recipients.map((email) => {
    if (
      typeof email !== 'string' ||
      email.length > 254 ||
      !EMAIL_PATTERN.test(email.trim())
    ) {
      throw createEmailError(
        'Invalid email address.',
        'INVALID_EMAIL_ADDRESS'
      );
    }

    return email.trim();
  });

  return [...new Set(normalized)];
}

function validateHeaderText(value, fieldName) {
  if (
    typeof value !== 'string' ||
    value.trim() === '' ||
    /[\r\n]/.test(value)
  ) {
    throw createEmailError(
      `Invalid email ${fieldName}.`,
      'INVALID_EMAIL_HEADER'
    );
  }

  return value.trim();
}

function validateEmailJob(job, settings) {
  if (!job || typeof job !== 'object' || Array.isArray(job)) {
    throw createEmailError(
      'Invalid email job.',
      'INVALID_EMAIL_JOB'
    );
  }

  const to = normalizeRecipients(job.to, settings.maxRecipients);

  const cc = job.cc
    ? normalizeRecipients(job.cc, settings.maxRecipients)
    : [];

  const bcc = job.bcc
    ? normalizeRecipients(job.bcc, settings.maxRecipients)
    : [];

  const allRecipients = [...to, ...cc, ...bcc];

  if (new Set(allRecipients.map((email) => email.toLowerCase())).size !==
      allRecipients.length) {
    throw createEmailError(
      'Duplicate recipients are not allowed.',
      'DUPLICATE_EMAIL_RECIPIENT'
    );
  }

  const subject = validateHeaderText(job.subject, 'subject');

  if (subject.length > 998) {
    throw createEmailError(
      'Email subject is too long.',
      'EMAIL_SUBJECT_TOO_LONG'
    );
  }

  if (
    (job.text === undefined || job.text === null) &&
    (job.html === undefined || job.html === null)
  ) {
    throw createEmailError(
      'Email must contain text or HTML content.',
      'EMAIL_CONTENT_REQUIRED'
    );
  }

  if (
    job.text !== undefined &&
    job.text !== null &&
    typeof job.text !== 'string'
  ) {
    throw createEmailError(
      'Email text content must be a string.',
      'INVALID_EMAIL_TEXT'
    );
  }

  if (
    job.html !== undefined &&
    job.html !== null &&
    typeof job.html !== 'string'
  ) {
    throw createEmailError(
      'Email HTML content must be a string.',
      'INVALID_EMAIL_HTML'
    );
  }

  if (
    job.replyTo !== undefined &&
    job.replyTo !== null
  ) {
    normalizeRecipients(job.replyTo, 1);
  }

  return {
    id: job.id ?? randomUUID(),
    to,
    cc,
    bcc,
    subject,
    text: job.text ?? undefined,
    html: job.html ?? undefined,
    replyTo: job.replyTo ?? undefined,
    metadata: job.metadata ?? {},
    priority: job.priority ?? 'normal'
  };
}

function sleep(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Email operation cancelled.'));
      return;
    }

    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, milliseconds);

    function onAbort() {
      clearTimeout(timer);
      cleanup();
      reject(new Error('Email operation cancelled.'));
    }

    function cleanup() {
      signal?.removeEventListener('abort', onAbort);
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function deliverWithTimeout(provider, email, timeoutMs, signal) {
  const controller = new AbortController();

  const onAbort = () => controller.abort(signal.reason);

  signal?.addEventListener('abort', onAbort, { once: true });

  const timer = setTimeout(() => {
    controller.abort(
      createEmailError(
        'Email delivery timed out.',
        'EMAIL_DELIVERY_TIMEOUT',
        504
      )
    );
  }, timeoutMs);

  try {
    return await provider.send(email, {
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export function createEmailWorker({
  provider,
  config = {},
  logger = console,
  onResult
} = {}) {
  const settings = validateConfig(config);
  const log = createLogger(logger);

  if (!provider || typeof provider.send !== 'function') {
    throw new TypeError('An email provider with send() is required.');
  }

  if (onResult !== undefined && typeof onResult !== 'function') {
    throw new TypeError('onResult must be a function.');
  }

  let running = false;
  let stopped = false;
  let activeJobs = 0;
  let shutdownPromise = null;

  const queue = [];
  const activeTasks = new Set();
  const idleWaiters = new Set();

  const stats = {
    accepted: 0,
    sent: 0,
    failed: 0,
    retries: 0,
    startedAt: null,
    lastSentAt: null
  };

  function notifyIdle() {
    if (activeJobs === 0 && queue.length === 0) {
      for (const resolve of idleWaiters) {
        resolve();
      }

      idleWaiters.clear();
    }
  }

  function waitForIdle() {
    if (activeJobs === 0 && queue.length === 0) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      idleWaiters.add(resolve);
    });
  }

  function getStats() {
    return {
      ...stats,
      running,
      stopped,
      queued: queue.length,
      active: activeJobs,
      concurrency: settings.concurrency
    };
  }

  async function execute(item) {
    activeJobs += 1;
    const startedAt = Date.now();

    let lastError;

    try {
      for (
        let attempt = 1;
        attempt <= settings.maxRetries + 1;
        attempt += 1
      ) {
        if (item.controller.signal.aborted) {
          throw new Error('Email job cancelled.');
        }

        try {
          const delivery = await deliverWithTimeout(
            provider,
            item.email,
            settings.processingTimeoutMs,
            item.controller.signal
          );

          if (!delivery || typeof delivery !== 'object') {
            throw createEmailError(
              'Email provider returned an invalid result.',
              'INVALID_EMAIL_PROVIDER_RESPONSE',
              502
            );
          }

          const result = {
            jobId: item.email.id,
            status: 'sent',
            attempts: attempt,
            delivery,
            durationMs: Date.now() - startedAt
          };

          stats.sent += 1;
          stats.lastSentAt = new Date().toISOString();

          log.info('Email delivered.', {
            jobId: item.email.id,
            attempts: attempt
          });

          item.resolve(result);

          await onResult?.(result, item.email);

          return;
        } catch (error) {
          lastError = error;

          if (
            item.controller.signal.aborted ||
            attempt > settings.maxRetries
          ) {
            break;
          }

          stats.retries += 1;

          log.warn('Email delivery attempt failed.', {
            jobId: item.email.id,
            attempt,
            code: error.code ?? 'EMAIL_DELIVERY_FAILED'
          });

          await sleep(
            settings.retryDelayMs * attempt,
            item.controller.signal
          );
        }
      }

      stats.failed += 1;

      const result = {
        jobId: item.email.id,
        status: 'failed',
        attempts: settings.maxRetries + 1,
        error: {
          code: lastError?.code ?? 'EMAIL_DELIVERY_FAILED',
          message: lastError?.message ?? 'Email delivery failed.'
        },
        durationMs: Date.now() - startedAt
      };

      log.error('Email delivery failed.', {
        jobId: item.email.id,
        code: result.error.code
      });

      item.reject(
        Object.assign(
          new Error(result.error.message),
          {
            code: result.error.code,
            emailResult: result
          }
        )
      );

      await onResult?.(result, item.email);
    } catch (error) {
      stats.failed += 1;
      item.reject(error);

      log.error('Email worker execution failed.', {
        jobId: item.email.id,
        message: error.message
      });
    } finally {
      activeJobs -= 1;
      activeTasks.delete(item);
      pump();
      notifyIdle();
    }
  }

  function pump() {
    while (
      running &&
      activeJobs < settings.concurrency &&
      queue.length > 0
    ) {
      const item = queue.shift();

      const task = execute(item);
      activeTasks.add(item);

      void task.catch((error) => {
        log.error('Unexpected email worker error.', {
          jobId: item.email.id,
          message: error.message
        });
      });
    }

    notifyIdle();
  }

  function start() {
    if (!settings.enabled) {
      throw new Error('Email worker is disabled.');
    }

    if (stopped || running) {
      throw new Error('Email worker cannot be started in its current state.');
    }

    running = true;
    stats.startedAt = new Date().toISOString();

    log.info('Email worker started.', {
      concurrency: settings.concurrency
    });

    pump();

    return getStats();
  }

  function submit(job) {
    if (!running || stopped) {
      return Promise.reject(
        new Error('Email worker is not accepting jobs.')
      );
    }

    if (queue.length >= settings.maxQueueSize) {
      return Promise.reject(
        createEmailError(
          'Email queue is full.',
          'EMAIL_QUEUE_FULL',
          503
        )
      );
    }

    let email;

    try {
      email = validateEmailJob(job, settings);
    } catch (error) {
      return Promise.reject(error);
    }

    return new Promise((resolve, reject) => {
      const item = {
        email,
        resolve,
        reject,
        controller: new AbortController()
      };

      queue.push(item);
      stats.accepted += 1;

      pump();
    });
  }

  async function shutdown({ timeoutMs = 15000 } = {}) {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
      throw new RangeError('timeoutMs must be a positive integer.');
    }

    stopped = true;
    running = false;

    const pending = queue.splice(0);

    for (const item of pending) {
      item.controller.abort('Worker shutting down.');
      item.reject(new Error('Email job cancelled during shutdown.'));
    }

    shutdownPromise = (async () => {
      let timer;

      try {
        const drained = await Promise.race([
          waitForIdle().then(() => true),
          new Promise((resolve) => {
            timer = setTimeout(() => resolve(false), timeoutMs);
          })
        ]);

        if (!drained) {
          for (const item of activeTasks) {
            item.controller.abort('Worker shutdown timeout.');
          }

          log.warn('Email worker shutdown timed out.', getStats());
        }

        log.info('Email worker stopped.', getStats());

        return getStats();
      } finally {
        clearTimeout(timer);
      }
    })();

    return shutdownPromise;
  }

  return Object.freeze({
    start,
    submit,
    waitForIdle,
    shutdown,
    getStats
  });
}

export {
  DEFAULT_CONFIG,
  validateConfig,
  validateEmailJob
};

export default createEmailWorker;
