'use strict';

/**
 * MedOrbits Global
 * Worker: notifications.worker.js
 * Version: 3.2.2
 *
 * Processes queued notification delivery jobs.
 */

const logger = require('../utils/logger');

const CHANNELS = Object.freeze(['email', 'sms', 'push', 'in-app']);

async function processNotificationWorker(job, services = {}) {
  if (!job || typeof job !== 'object') {
    throw new TypeError('A valid notification job is required.');
  }

  const { id, userId, channel, template, data = {} } = job;

  if (!id || !userId || !CHANNELS.includes(channel)) {
    throw new Error('Valid notification id, userId and channel are required.');
  }

  if (typeof services.deliver !== 'function') {
    throw new Error('Notification service deliver() is required.');
  }

  try {
    const result = await services.deliver({
      userId,
      channel,
      template,
      data,
      idempotencyKey: `notification:${id}`,
    });

    logger.info?.('Notification delivered.', {
      notificationId: id,
      channel,
    });

    return {
      success: true,
      notificationId: id,
      channel,
      result: result ?? null,
    };
  } catch (error) {
    logger.error?.('Notification delivery failed.', {
      notificationId: id,
      channel,
      message: error.message,
    });

    throw error;
  }
}

module.exports = {
  CHANNELS,
  processNotificationWorker,
};
