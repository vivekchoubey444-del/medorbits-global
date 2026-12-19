'use strict';

import { EventEmitter } from 'node:events';

export const NOTIFICATION_EVENTS = Object.freeze({
  CREATED: 'notification:created',
  QUEUED: 'notification:queued',
  SENT: 'notification:sent',
  DELIVERED: 'notification:delivered',
  FAILED: 'notification:failed',
  READ: 'notification:read',
  DISMISSED: 'notification:dismissed',
  EMAIL_REQUESTED: 'notification:email-requested',
  SMS_REQUESTED: 'notification:sms-requested',
  PUSH_REQUESTED: 'notification:push-requested',
});

export const notificationEvents = new EventEmitter();

notificationEvents.setMaxListeners(30);

/**
 * Publish a notification event.
 */
export function publishNotificationEvent(event, payload) {
  if (!Object.values(NOTIFICATION_EVENTS).includes(event)) {
    throw new TypeError(`Unsupported notification event: ${event}`);
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new TypeError('Notification payload must be an object.');
  }

  notificationEvents.emit(
    event,
    Object.freeze({ ...payload })
  );
}

/**
 * Subscribe to a notification event.
 */
export function subscribeNotificationEvent(event, listener) {
  if (!Object.values(NOTIFICATION_EVENTS).includes(event)) {
    throw new TypeError(`Unsupported notification event: ${event}`);
  }

  if (typeof listener !== 'function') {
    throw new TypeError('Event listener must be a function.');
  }

  notificationEvents.on(event, listener);

  return () => notificationEvents.off(event, listener);
}

export default notificationEvents;
