'use strict';

import { EventEmitter } from 'node:events';

export const APPLICATION_EVENTS = Object.freeze({
  CREATED: 'application:created',
  UPDATED: 'application:updated',
  SUBMITTED: 'application:submitted',
  REVIEWED: 'application:reviewed',
  APPROVED: 'application:approved',
  REJECTED: 'application:rejected',
  CANCELLED: 'application:cancelled',
  STATUS_CHANGED: 'application:status-changed',
  DOCUMENT_ATTACHED: 'application:document-attached',
  ASSIGNED: 'application:assigned',
});

export const applicationEvents = new EventEmitter();

applicationEvents.setMaxListeners(30);

/**
 * Publish an application event.
 */
export function publishApplicationEvent(event, payload) {
  if (!Object.values(APPLICATION_EVENTS).includes(event)) {
    throw new TypeError(`Unsupported application event: ${event}`);
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Application event payload must be an object.');
  }

  applicationEvents.emit(event, Object.freeze({ ...payload }));
}

/**
 * Subscribe to an application event.
 */
export function subscribeApplicationEvent(event, listener) {
  if (!Object.values(APPLICATION_EVENTS).includes(event)) {
    throw new TypeError(`Unsupported application event: ${event}`);
  }

  if (typeof listener !== 'function') {
    throw new TypeError('Event listener must be a function.');
  }

  applicationEvents.on(event, listener);

  return () => applicationEvents.off(event, listener);
}

export default applicationEvents;
