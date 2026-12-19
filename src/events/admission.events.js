'use strict';

import { EventEmitter } from 'node:events';

export const ADMISSION_EVENTS = Object.freeze({
  CREATED: 'admission:created',
  UPDATED: 'admission:updated',
  SUBMITTED: 'admission:submitted',
  APPROVED: 'admission:approved',
  REJECTED: 'admission:rejected',
  CANCELLED: 'admission:cancelled',
  STATUS_CHANGED: 'admission:status-changed',
  DOCUMENT_UPLOADED: 'admission:document-uploaded',
});

export const admissionEvents = new EventEmitter();

admissionEvents.setMaxListeners(30);

/**
 * Publish an admission event.
 */
export function publishAdmissionEvent(event, payload) {
  if (!Object.values(ADMISSION_EVENTS).includes(event)) {
    throw new TypeError(`Unsupported admission event: ${event}`);
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Admission event payload must be an object.');
  }

  admissionEvents.emit(event, Object.freeze({ ...payload }));
}

/**
 * Subscribe to an admission event.
 */
export function subscribeAdmissionEvent(event, listener) {
  if (!Object.values(ADMISSION_EVENTS).includes(event)) {
    throw new TypeError(`Unsupported admission event: ${event}`);
  }

  if (typeof listener !== 'function') {
    throw new TypeError('Event listener must be a function.');
  }

  admissionEvents.on(event, listener);

  return () => admissionEvents.off(event, listener);
}

export default admissionEvents;
