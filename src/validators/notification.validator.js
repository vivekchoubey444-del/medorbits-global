'use strict';

/**
 * MedOrbits Global
 * Validator: notification.validator.js
 * Version: 3.2.2
 */

const CHANNELS = Object.freeze([
  'email',
  'sms',
  'push',
  'in-app',
]);

const STATUSES = Object.freeze([
  'pending',
  'queued',
  'sent',
  'delivered',
  'failed',
  'read',
  'dismissed',
]);

const PRIORITIES = Object.freeze([
  'low',
  'normal',
  'high',
  'urgent',
]);

function validateNotification(input = {}) {
  const errors = [];

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['Notification must be an object.'] };
  }

  if (
    typeof input.userId !== 'string' ||
    !input.userId.trim()
  ) {
    errors.push('Valid userId is required.');
  }

  if (!CHANNELS.includes(input.channel)) {
    errors.push('Invalid notification channel.');
  }

  if (
    typeof input.template !== 'string' ||
    !input.template.trim() ||
    input.template.length > 150
  ) {
    errors.push('Valid template is required (maximum 150 characters).');
  }

  if (
    input.status !== undefined &&
    !STATUSES.includes(input.status)
  ) {
    errors.push('Invalid notification status.');
  }

  if (
    input.priority !== undefined &&
    !PRIORITIES.includes(input.priority)
  ) {
    errors.push('Invalid notification priority.');
  }

  if (
    input.data !== undefined &&
    (
      typeof input.data !== 'object' ||
      input.data === null ||
      Array.isArray(input.data)
    )
  ) {
    errors.push('Notification data must be an object.');
  }

  if (
    input.scheduledAt !== undefined &&
    (
      typeof input.scheduledAt !== 'string' ||
      !Number.isFinite(Date.parse(input.scheduledAt))
    )
  ) {
    errors.push('Invalid scheduledAt date.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

function validateNotificationId(id) {
  const valid = typeof id === 'string' && id.trim().length > 0;

  return {
    valid,
    errors: valid ? [] : ['Valid notification ID is required.'],
  };
}

module.exports = {
  CHANNELS,
  STATUSES,
  PRIORITIES,
  validateNotification,
  validateNotificationId,
};
