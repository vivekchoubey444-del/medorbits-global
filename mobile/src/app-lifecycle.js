'use strict';

/**
 * MEDORBITS GLOBAL -- APPLICATION LIFECYCLE
 *
 * File: /mobile/src/app-lifecycle.js
 * Version: 3.2.2
 *
 * Responsibilities:
 * - Detect application foreground/background state.
 * - Handle application resume and pause events.
 * - Integrate with Capacitor App plugin.
 * - Support browser visibility changes.
 * - Manage lifecycle listeners.
 * - Provide safe cleanup.
 *
 * Compatible with:
 * - Android
 * - iOS
 * - Web browsers
 *
 * Note:
 * Browser visibility events are not equivalent to every
 * native operating-system lifecycle event.
 */

const APP_STATE = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  BACKGROUND: 'background',
  UNKNOWN: 'unknown',
});

const LIFECYCLE_EVENTS = Object.freeze({
  RESUME: 'resume',
  PAUSE: 'pause',
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  BACKGROUND: 'background',
  STATE_CHANGE: 'stateChange',
});

/**
 * Safely retrieve Capacitor.
 *
 * @returns {object|null}
 */
function getCapacitor() {
  if (
    typeof globalThis === 'undefined' ||
    !globalThis.Capacitor ||
    typeof globalThis.Capacitor !== 'object'
  ) {
    return null;
  }

  return globalThis.Capacitor;
}

/**
 * Retrieve Capacitor App plugin.
 *
 * @param {object|null} capacitor
 * @returns {object|null}
 */
function getAppPlugin(capacitor = getCapacitor()) {
  if (!capacitor) {
    return null;
  }

  try {
    if (
      typeof capacitor.isPluginAvailable === 'function' &&
      !capacitor.isPluginAvailable('App')
    ) {
      return null;
    }

    const plugin =
      capacitor.Plugins?.App ??
      globalThis.App ??
      null;

    return plugin && typeof plugin === 'object'
      ? plugin
      : null;
  } catch {
    return null;
  }
}

/**
 * Determine whether a browser document is visible.
 *
 * @param {object|null} documentObject
 * @returns {string}
 */
function getBrowserState(
  documentObject =
    typeof document !== 'undefined' ? document : null,
) {
  if (!documentObject) {
    return APP_STATE.UNKNOWN;
  }

  return documentObject.visibilityState === 'hidden'
    ? APP_STATE.BACKGROUND
    : APP_STATE.ACTIVE;
}

/**
 * Normalize application state.
 *
 * @param {unknown} state
 * @returns {string}
 */
function normalizeState(state) {
  if (typeof state !== 'string') {
    return APP_STATE.UNKNOWN;
  }

  const normalized = state.toLowerCase();

  if (normalized === 'active') {
    return APP_STATE.ACTIVE;
  }

  if (normalized === 'background') {
    return APP_STATE.BACKGROUND;
  }

  if (normalized === 'inactive') {
    return APP_STATE.INACTIVE;
  }

  return APP_STATE.UNKNOWN;
}

/**
 * Safely execute lifecycle callback.
 *
 * @param {Function} callback
 * @param {...unknown} args
 */
function invokeCallback(callback, ...args) {
  if (typeof callback !== 'function') {
    return;
  }

  try {
    callback(...args);
  } catch (error) {
    reportLifecycleError('Lifecycle callback failed.', error);
  }
}

/**
 * Report lifecycle errors without logging sensitive data.
 *
 * @param {string} message
 * @param {unknown} error
 */
function reportLifecycleError(message, error) {
  if (
    typeof console !== 'undefined' &&
    typeof console.warn === 'function'
  ) {
    console.warn(
      `[MedOrbits Lifecycle] ${message}`,
      error instanceof Error ? error.message : 'Unknown error',
    );
  }
}

/**
 * Read current application state.
 *
 * @param {object} [options]
 * @param {object|null} [options.capacitor]
 * @param {object|null} [options.document]
 * @returns {string}
 */
export function getAppState(options = {}) {
  const capacitor =
    Object.prototype.hasOwnProperty.call(options, 'capacitor')
      ? options.capacitor
      : getCapacitor();

  const documentObject =
    Object.prototype.hasOwnProperty.call(options, 'document')
      ? options.document
      : typeof document !== 'undefined'
        ? document
        : null;

  const plugin = getAppPlugin(capacitor);

  // Capacitor App does not expose a synchronous state getter.
  // Browser visibility is therefore the synchronous fallback.
  if (plugin) {
    return getBrowserState(documentObject);
  }

  return getBrowserState(documentObject);
}

/**
 * Subscribe to native application state changes.
 *
 * @param {Function} callback
 * @param {object} [options]
 * @param {object|null} [options.capacitor]
 * @param {object|null} [options.document]
 * @param {object|null} [options.window]
 * @returns {Promise<Function>}
 */
export async function addLifecycleListener(callback, options = {}) {
  if (typeof callback !== 'function') {
    throw new TypeError('Lifecycle callback must be a function.');
  }

  const capacitor =
    Object.prototype.hasOwnProperty.call(options, 'capacitor')
      ? options.capacitor
      : getCapacitor();

  const documentObject =
    Object.prototype.hasOwnProperty.call(options, 'document')
      ? options.document
      : typeof document !== 'undefined'
        ? document
        : null;

  const windowObject =
    Object.prototype.hasOwnProperty.call(options, 'window')
      ? options.window
      : typeof window !== 'undefined'
        ? window
        : null;

  const plugin = getAppPlugin(capacitor);

  if (plugin && typeof plugin.addListener === 'function') {
    try {
      const handles = [];

      const stateHandle = await plugin.addListener(
        'appStateChange',
        ({ isActive } = {}) => {
          const state = isActive === true
            ? APP_STATE.ACTIVE
            : APP_STATE.BACKGROUND;

          invokeCallback(callback, Object.freeze({
            type: LIFECYCLE_EVENTS.STATE_CHANGE,
            state,
            isActive: state === APP_STATE.ACTIVE,
            source: 'capacitor',
          }));
        },
      );

      handles.push(stateHandle);

      let active = true;

      return async () => {
        if (!active) {
          return;
        }

        active = false;

        await Promise.allSettled(
          handles.map((handle) => handle?.remove?.()),
        );
      };
    } catch (error) {
      reportLifecycleError(
        'Native lifecycle listener registration failed.',
        error,
      );
    }
  }

  if (
    !documentObject ||
    typeof documentObject.addEventListener !== 'function'
  ) {
    return () => {};
  }

  let active = true;
  let previousState = getBrowserState(documentObject);

  const handleVisibilityChange = () => {
    if (!active) {
      return;
    }

    const state = getBrowserState(documentObject);

    if (state === previousState) {
      return;
    }

    previousState = state;

    const event = Object.freeze({
      type: state === APP_STATE.ACTIVE
        ? LIFECYCLE_EVENTS.RESUME
        : LIFECYCLE_EVENTS.PAUSE,
      state,
      isActive: state === APP_STATE.ACTIVE,
      source: 'browser',
    });

    invokeCallback(callback, event);
  };

  const handlePageShow = () => {
    if (!active) {
      return;
    }

    const state = APP_STATE.ACTIVE;

    if (previousState === state) {
      return;
    }

    previousState = state;

    invokeCallback(callback, Object.freeze({
      type: LIFECYCLE_EVENTS.RESUME,
      state,
      isActive: true,
      source: 'browser',
    }));
  };

  const handlePageHide = () => {
    if (!active) {
      return;
    }

    const state = APP_STATE.BACKGROUND;

    if (previousState === state) {
      return;
    }

    previousState = state;

    invokeCallback(callback, Object.freeze({
      type: LIFECYCLE_EVENTS.PAUSE,
      state,
      isActive: false,
      source: 'browser',
    }));
  };

  documentObject.addEventListener(
    'visibilitychange',
    handleVisibilityChange,
  );

  windowObject?.addEventListener?.('pageshow', handlePageShow);
  windowObject?.addEventListener?.('pagehide', handlePageHide);

  return () => {
    if (!active) {
      return;
    }

    active = false;

    documentObject.removeEventListener(
      'visibilitychange',
      handleVisibilityChange,
    );

    windowObject?.removeEventListener?.('pageshow', handlePageShow);
    windowObject?.removeEventListener?.('pagehide', handlePageHide);
  };
}

/**
 * Subscribe to application resume events.
 *
 * @param {Function} callback
 * @param {object} [options]
 * @returns {Promise<Function>}
 */
export async function onAppResume(callback, options = {}) {
  if (typeof callback !== 'function') {
    throw new TypeError('Resume callback must be a function.');
  }

  return addLifecycleListener((event) => {
    if (event.isActive === true) {
      invokeCallback(callback, event);
    }
  }, options);
}

/**
 * Subscribe to application pause/background events.
 *
 * @param {Function} callback
 * @param {object} [options]
 * @returns {Promise<Function>}
 */
export async function onAppPause(callback, options = {}) {
  if (typeof callback !== 'function') {
    throw new TypeError('Pause callback must be a function.');
  }

  return addLifecycleListener((event) => {
    if (event.isActive === false) {
      invokeCallback(callback, event);
    }
  }, options);
}

/**
 * Create a lifecycle manager.
 *
 * @param {object} [options]
 * @returns {object}
 */
export function createLifecycleManager(options = {}) {
  const listeners = new Set();

  let started = false;
  let cleanup = null;
  let currentState = getAppState(options);

  async function start() {
    if (started) {
      return;
    }

    started = true;

    cleanup = await addLifecycleListener((event) => {
      currentState = event.state;

      for (const listener of [...listeners]) {
        invokeCallback(listener, event);
      }
    }, options);
  }

  async function stop() {
    if (!started) {
      return;
    }

    started = false;

    const dispose = cleanup;
    cleanup = null;

    if (typeof dispose === 'function') {
      await dispose();
    }
  }

  function subscribe(callback) {
    if (typeof callback !== 'function') {
      throw new TypeError('Subscriber must be a function.');
    }

    listeners.add(callback);

    return () => {
      listeners.delete(callback);
    };
  }

  function getState() {
    return currentState;
  }

  function isActive() {
    return currentState === APP_STATE.ACTIVE;
  }

  return Object.freeze({
    start,
    stop,
    subscribe,
    getState,
    isActive,
  });
}

/**
 * Return lifecycle constants.
 *
 * @returns {Readonly<object>}
 */
export function getLifecycleConstants() {
  return Object.freeze({
    state: APP_STATE,
    events: LIFECYCLE_EVENTS,
  });
}

/**
 * Default lifecycle API.
 */
const appLifecycle = Object.freeze({
  APP_STATE,
  LIFECYCLE_EVENTS,
  getAppState,
  addLifecycleListener,
  onAppResume,
  onAppPause,
  createLifecycleManager,
  getLifecycleConstants,
});

export default appLifecycle;
