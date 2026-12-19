'use strict';

import { EventEmitter } from 'node:events';

const eventBus = new EventEmitter();

eventBus.setMaxListeners(50);

/**
 * Publish an application event.
 */
export function publishEvent(event, payload = {}) {
  if (typeof event !== 'string' || !event.trim()) {
    throw new TypeError('Event name must be a non-empty string.');
  }

  if (
    payload === null ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new TypeError('Event payload must be an object.');
  }

  eventBus.emit(event, Object.freeze({ ...payload }));
}

/**
 * Subscribe to an event.
 */
export function subscribeEvent(event, listener) {
  if (typeof event !== 'string' || !event.trim()) {
    throw new TypeError('Event name must be a non-empty string.');
  }

  if (typeof listener !== 'function') {
    throw new TypeError('Event listener must be a function.');
  }

  eventBus.on(event, listener);

  return () => eventBus.off(event, listener);
}

/**
 * Subscribe to an event once.
 */
export function onceEvent(event, listener) {
  if (typeof event !== 'string' || !event.trim()) {
    throw new TypeError('Invalid event name.');
  }

  if (typeof listener !== 'function') {
    throw new TypeError('Event listener must be a function.');
  }

  eventBus.once(event, listener);
}

/**
 * Remove all listeners for an event.
 */
export function removeEventListeners(event) {
  if (typeof event !== 'string' || !event.trim()) {
    throw new TypeError('Invalid event name.');
  }

  eventBus.removeAllListeners(event);
}

export default eventBus;
