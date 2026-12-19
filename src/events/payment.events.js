'use strict';

import { EventEmitter } from 'node:events';

export const PAYMENT_EVENTS = Object.freeze({
  INITIATED: 'payment:initiated',
  PENDING: 'payment:pending',
  AUTHORIZED: 'payment:authorized',
  CAPTURED: 'payment:captured',
  SUCCESS: 'payment:success',
  FAILED: 'payment:failed',
  CANCELLED: 'payment:cancelled',
  REFUNDED: 'payment:refunded',
  PARTIALLY_REFUNDED: 'payment:partially-refunded',
  WEBHOOK_RECEIVED: 'payment:webhook-received',
  RECONCILIATION_REQUIRED: 'payment:reconciliation-required',
});

export const paymentEvents = new EventEmitter();

paymentEvents.setMaxListeners(30);

/**
 * Publish a payment event.
 */
export function publishPaymentEvent(event, payload) {
  if (!Object.values(PAYMENT_EVENTS).includes(event)) {
    throw new TypeError(`Unsupported payment event: ${event}`);
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new TypeError('Payment event payload must be an object.');
  }

  paymentEvents.emit(
    event,
    Object.freeze({ ...payload })
  );
}

/**
 * Subscribe to a payment event.
 */
export function subscribePaymentEvent(event, listener) {
  if (!Object.values(PAYMENT_EVENTS).includes(event)) {
    throw new TypeError(`Unsupported payment event: ${event}`);
  }

  if (typeof listener !== 'function') {
    throw new TypeError('Event listener must be a function.');
  }

  paymentEvents.on(event, listener);

  return () => paymentEvents.off(event, listener);
}

export default paymentEvents;
