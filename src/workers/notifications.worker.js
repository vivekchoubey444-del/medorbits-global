/**
 * MedOrbits Global
 * File: src/workers/notifications.worker.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Process and deliver application notifications.
 *
 * Features:
 *   - Multi-channel notification delivery.
 *   - In-app, email, SMS, WhatsApp and push support.
 *   - Job validation.
 *   - Configurable concurrency.
 *   - Retry and timeout handling.
 *   - Delivery status tracking.
 *   - Provider integration.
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
  maxRecipients: 100
});

export const NOTIFICATION_CHANNELS = Object.freeze([
  'in_app',
  'email',
  'sms',
  'whatsapp',
  'push'
]);

export const NOTIFICATION_STATUS = Object.freeze({
  PENDING: 'pending',
  PROCESSING: 'processing',
  SENT: 'sent',
  FAILED: 'failed'
});

const EMAIL_PATTERN =
  /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function createLogger(logger = console) {
  return {
    info(message, metadata = {}) {
      logger.info?.('[notifications-worker] ' + message, metadata);
    },
    warn(message, metadata = {}) {
      logger.warn?.('[notifications-worker] ' + message, metadata);
    },
    error(message, metadata = {}) {
      logger.error?.('[notifications-worker] ' + message, metadata);
    }
  };
}

function createNotificationError(message, code, statusCode = 400) {
  const error = new Error(message);
  error.name = 'NotificationWorkerError';
  error.code = code;
  error.statusCode = statusCode;
  return error;
}

function validateConfig(config = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('Notification configuration must be an object.');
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

function validateRecipient(channel, recipient) {
  if (typeof recipient !== 'string' || recipient.trim() === '') {
    throw createNotificationError(
      'Notification recipient is required.',
      'INVALID_NOTIFICATION_RECIPIENT'
    );
  }

  const value = recipient.trim();

  if (channel === 'email') {
    if (value.length > 254 || !EMAIL_PATTERN.test(value)) {
      throw createNotificationError(
        'Invalid email recipient.',
        'INVALID_EMAIL_RECIPIENT'
      );
    }
  }

  if (channel === 'sms' || channel === 'whatsapp') {
    if (!/^\+[1-9]\d{7,14}$/.test(value)) {
      throw createNotificationError(
        'Phone number must use international E.164 format.',
        'INVALID_PHONE_RECIPIENT'
      );
    }
  }

  return value;
}

function validateNotification(notification, settings) {
  if (
    !notification ||
    typeof notification !== 'object' ||
    Array.isArray(notification)
  ) {
    throw createNotificationError(
      'Invalid notification job.',
      'INVALID_NOTIFICATION'
    );
  }

  if (
    typeof notification.channel !== 'string' ||
    !NOTIFICATION_CHANNELS.includes(notification.channel)
  ) {
    throw createNotificationError(
      'Unsupported notification channel.',
      'UNSUPPORTED_NOTIFICATION_CHANNEL'
    );
  }

  const recipients = Array.isArray(notification.recipients)
    ? notification.recipients
    : [notification.recipient];

  if (
    recipients.length === 0 ||
    recipients.length > settings.maxRecipients
  ) {
    throw createNotificationError(
      'Invalid notification recipient count.',
      'INVALID_RECIPIENT_COUNT'
    );
  }

  const normalizedRecipients = [
    ...new Set(
      recipients.map((recipient) =>
        validateRecipient(notification.channel, recipient)
      )
    )
  ];

  if (
    typeof notification.title !== 'string' ||
    notification.title.trim() === ''
  ) {
    throw createNotificationError(
      'Notification title is required.',
      'NOTIFICATION_TITLE_REQUIRED'
    );
  }

  if (
    typeof notification.message !== 'string' ||
    notification.message.trim() === ''
  ) {
    throw createNotificationError(
      'Notification message is required.',
      'NOTIFICATION_MESSAGE_REQUIRED'
    );
  }

  if (
    notification.metadata !== undefined &&
    (!notification.metadata ||
      typeof notification.metadata !== 'object' ||
      Array.isArray(notification.metadata))
  ) {
    throw createNotificationError(
      'Notification metadata must be an object.',
      'INVALID_NOTIFICATION_METADATA'
    );
  }

  return {
    id: notification.id ?? randomUUID(),
    channel: notification.channel,
    recipients: normalizedRecipients,
    title: notification.title.trim(),
    message: notification.message,
    metadata: notification.metadata ?? {},
    priority: notification.priority ?? 'normal',
    createdAt: new Date().toISOString()
  };
}

function sleep(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Notification operation cancelled.'));
      return;
    }

    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, milliseconds);

    function onAbort() {
      clearTimeout(timer);
      cleanup();
      reject(new Error('Notification operation cancelled.'));
    }

    function cleanup() {
      signal?.removeEventListener('abort', onAbort);
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function deliverWithTimeout(
  provider,
  notification,
  recipient,
  timeoutMs,
  signal
) {
  const controller = new AbortController();

  const onAbort = () => controller.abort(signal.reason);

  signal?.addEventListener('abort', onAbort, { once: true });

  const timer = setTimeout(() => {
    controller.abort(
      createNotificationError(
        'Notification delivery timed out.',
        'NOTIFICATION_TIMEOUT',
        504
      )
    );
  }, timeoutMs);

  try {
    return await provider.send(
      {
        id: notification.id,
        channel: notification.channel,
        recipient,
        title: notification.title,
        message: notification.message,
        metadata: notification.metadata
      },
      {
        signal: controller.signal
      }
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export function createNotificationsWorker({
  providers,
  repository = null,
  config = {},
  logger = console
} = {}) {
  const settings = validateConfig(config);
  const log = createLogger(logger);

  if (!providers || typeof providers !== 'object') {
    throw new TypeError('Notification providers are required.');
  }

  for (const channel of NOTIFICATION_CHANNELS) {
    if (
      settings.enabled &&
      typeof providers[channel]?.send !== 'function'
    ) {
      throw new TypeError(
        `A send() provider is required for channel: ${channel}`
      );
    }
  }

  if (repository !== null) {
    for (const method of [
      'markProcessing',
      'markSent',
      'markFailed'
    ]) {
      if (typeof repository[method] !== 'function') {
        throw new TypeError(
          `Notification repository method ${method} is required.`
        );
      }
    }
  }

  let running = false;
  let stopped = false;
  let shutdownPromise = null;
  let activeJobs = 0;

  const queue = [];
  const activeTasks = new Set();
  const idleWaiters = new Set();

  const stats = {
    accepted: 0,
    sent: 0,
    failed: 0,
    retries: 0,
    startedAt: null,
    lastProcessedAt: null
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
      active: activeJobs,
      queued: queue.length,
      concurrency: settings.concurrency
    };
  }

  async function processNotification(item) {
    const notification = item.notification;
    const startedAt = Date.now();

    activeJobs += 1;

    try {
      if (repository) {
        const claimed = await repository.markProcessing(
          notification.id,
          {
            processingAt: new Date()
          }
        );

        if (!claimed) {
          item.resolve({
            notificationId: notification.id,
            status: 'already_claimed'
          });
          return;
        }
      }

      const provider = providers[notification.channel];
      const deliveries = [];

      for (const recipient of notification.recipients) {
        let deliveryResult;
        let lastError;

        for (
          let attempt = 1;
          attempt <= settings.maxRetries + 1;
          attempt += 1
        ) {
          if (item.controller.signal.aborted) {
            throw new Error('Notification job cancelled.');
          }

          try {
            deliveryResult = await deliverWithTimeout(
              provider,
              notification,
              recipient,
              settings.processingTimeoutMs,
              item.controller.signal
            );

            lastError = null;
            break;
          } catch (error) {
            lastError = error;

            if (
              item.controller.signal.aborted ||
              attempt > settings.maxRetries
            ) {
              break;
            }

            stats.retries += 1;

            log.warn('Notification delivery attempt failed.', {
              notificationId: notification.id,
              channel: notification.channel,
              attempt,
              code: error.code ?? 'DELIVERY_FAILED'
            });

            await sleep(
              settings.retryDelayMs * attempt,
              item.controller.signal
            );
          }
        }

        if (lastError) {
          deliveries.push({
            recipient,
            status: 'failed',
            errorCode: lastError.code ?? 'DELIVERY_FAILED'
          });
        } else {
          deliveries.push({
            recipient,
            status: 'sent',
            result: deliveryResult
          });
        }
      }

      const sentCount = deliveries.filter(
        (delivery) => delivery.status === 'sent'
      ).length;

      const failedCount = deliveries.length - sentCount;

      const status =
        failedCount === 0
          ? NOTIFICATION_STATUS.SENT
          : sentCount === 0
            ? NOTIFICATION_STATUS.FAILED
            : 'partially_sent';

      const result = {
        notificationId: notification.id,
        channel: notification.channel,
        status,
        sentCount,
        failedCount,
        deliveries,
        durationMs: Date.now() - startedAt
      };

      if (repository) {
        if (status === NOTIFICATION_STATUS.SENT) {
          await repository.markSent(notification.id, result);
        } else {
          await repository.markFailed(notification.id, result);
        }
      }

      if (status === NOTIFICATION_STATUS.SENT) {
        stats.sent += 1;
      } else {
        stats.failed += 1;
      }

      stats.lastProcessedAt = new Date().toISOString();

      log.info('Notification processed.', {
        notificationId: notification.id,
        channel: notification.channel,
        status,
        sentCount,
        failedCount
      });

      item.resolve(result);
    } catch (error) {
      stats.failed += 1;

      if (repository) {
        await repository.markFailed(notification.id, {
          status: NOTIFICATION_STATUS.FAILED,
          errorCode: error.code ?? 'NOTIFICATION_PROCESSING_FAILED'
        }).catch((repositoryError) => {
          log.error('Could not update notification status.', {
            notificationId: notification.id,
            message: repositoryError.message
          });
        });
      }

      log.error('Notification processing failed.', {
        notificationId: notification.id,
        code: error.code ?? 'NOTIFICATION_PROCESSING_FAILED'
      });

      item.reject(error);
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

      const task = processNotification(item);
      activeTasks.add(item);

      void task.catch((error) => {
        log.error('Unexpected notification worker error.', {
          message: error.message
        });
      });
    }

    notifyIdle();
  }

  function start() {
    if (!settings.enabled) {
      throw new Error('Notification worker is disabled.');
    }

    if (running || stopped) {
      throw new Error('Notification worker cannot be started.');
    }

    running = true;
    stats.startedAt = new Date().toISOString();

    log.info('Notification worker started.', {
      concurrency: settings.concurrency
    });

    pump();

    return getStats();
  }

  function submit(job) {
    if (!running || stopped) {
      return Promise.reject(
        new Error('Notification worker is not accepting jobs.')
      );
    }

    if (queue.length >= settings.maxQueueSize) {
      return Promise.reject(
        createNotificationError(
          'Notification queue is full.',
          'NOTIFICATION_QUEUE_FULL',
          503
        )
      );
    }

    let notification;

    try {
      notification = validateNotification(job, settings);
    } catch (error) {
      return Promise.reject(error);
    }

    return new Promise((resolve, reject) => {
      queue.push({
        notification,
        resolve,
        reject,
        controller: new AbortController()
      });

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

    for (const item of queue.splice(0)) {
      item.controller.abort('Worker shutting down.');
      item.reject(new Error('Notification cancelled during shutdown.'));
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
            item.controller.abort('Shutdown timeout.');
          }

          log.warn('Notification worker shutdown timed out.', getStats());
        }

        log.info('Notification worker stopped.', getStats());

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
  validateNotification
};

export default createNotificationsWorker;
