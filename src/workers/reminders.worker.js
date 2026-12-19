'use strict';

/**
 * MedOrbits Global
 * Worker: reminders.worker.js
 * Version: 3.2.2
 *
 * Processes scheduled reminders for admissions,
 * applications, counselling and subscriptions.
 */

const logger = require('../utils/logger');

const REMINDER_TYPES = Object.freeze([
  'application-deadline',
  'document-submission',
  'admission-payment',
  'counselling-date',
  'subscription-expiry',
  'appointment',
]);

async function processReminderWorker(job, services = {}) {
  if (!job || typeof job !== 'object') {
    throw new TypeError('A valid reminder job is required.');
  }

  const {
    id,
    userId,
    type,
    channel = 'email',
    template,
    data = {},
  } = job;

  if (!id || !userId || !REMINDER_TYPES.includes(type)) {
    throw new Error('Valid reminder id, userId and type are required.');
  }

  if (typeof services.deliver !== 'function') {
    throw new Error('Reminder service deliver() is required.');
  }

  try {
    const result = await services.deliver({
      userId,
      type,
      channel,
      template,
      data,
      idempotencyKey: `reminder:${id}`,
    });

    logger.info?.('Reminder processed.', {
      reminderId: id,
      type,
    });

    return {
      success: true,
      reminderId: id,
      type,
      result: result ?? null,
    };
  } catch (error) {
    logger.error?.('Reminder processing failed.', {
      reminderId: id,
      type,
      message: error.message,
    });

    throw error;
  }
}

module.exports = {
  REMINDER_TYPES,
  processReminderWorker,
};
