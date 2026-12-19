'use strict';

/**
 * MedOrbits Global
 * Worker: email.worker.js
 * Version: 3.2.2
 *
 * Processes queued email delivery jobs.
 */

const logger = require('../utils/logger');

async function processEmailWorker(job, services = {}) {
  if (!job || typeof job !== 'object') {
    throw new TypeError('A valid email job is required.');
  }

  const { id, to, subject, template, data = {} } = job;

  if (!id || !to || !subject) {
    throw new Error('Email id, recipient and subject are required.');
  }

  if (typeof services.sendEmail !== 'function') {
    throw new Error('Email service sendEmail() is required.');
  }

  try {
    const result = await services.sendEmail({
      to,
      subject,
      template,
      data,
      idempotencyKey: `email:${id}`,
    });

    logger.info?.('Email delivery completed.', { emailId: id });

    return {
      success: true,
      emailId: id,
      messageId: result?.messageId ?? null,
    };
  } catch (error) {
    logger.error?.('Email delivery failed.', {
      emailId: id,
      message: error.message,
    });

    throw error;
  }
}

module.exports = {
  processEmailWorker,
};
