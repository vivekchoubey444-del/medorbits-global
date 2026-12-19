'use strict';

import { EventEmitter } from 'node:events';

export const USER_EVENTS = Object.freeze({
  REGISTERED: 'user:registered',
  CREATED: 'user:created',
  UPDATED: 'user:updated',
  PROFILE_UPDATED: 'user:profile-updated',
  EMAIL_VERIFIED: 'user:email-verified',
  PHONE_VERIFIED: 'user:phone-verified',
  PASSWORD_CHANGED: 'user:password-changed',
  PASSWORD_RESET: 'user:password-reset',
  LOGIN: 'user:login',
  LOGOUT: 'user:logout',
  ACCOUNT_ACTIVATED: 'user:account-activated',
  ACCOUNT_SUSPENDED: 'user:account-suspended',
  ACCOUNT_DELETED: 'user:account-deleted',
  ROLE_CHANGED: 'user:role-changed',
});

export const userEvents = new EventEmitter();

userEvents.setMaxListeners(30);

/**
 * Publish a user event.
 */
export function publishUserEvent(event, payload) {
  if (!Object.values(USER_EVENTS).includes(event)) {
    throw new TypeError(`Unsupported user event: ${event}`);
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new TypeError('User event payload must be an object.');
  }

  userEvents.emit(
    event,
    Object.freeze({ ...payload })
  );
}

/**
 * Subscribe to a user event.
 */
export function subscribeUserEvent(event, listener) {
  if (!Object.values(USER_EVENTS).includes(event)) {
    throw new TypeError(`Unsupported user event: ${event}`);
  }

  if (typeof listener !== 'function') {
    throw new TypeError('Event listener must be a function.');
  }

  userEvents.on(event, listener);

  return () => userEvents.off(event, listener);
}

export default userEvents;
