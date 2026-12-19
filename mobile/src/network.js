'use strict';

/**
 * MEDORBITS GLOBAL -- NETWORK UTILITIES
 *
 * File: /mobile/src/network.js
 * Version: 3.2.2
 *
 * Responsibilities:
 * - Detect online/offline status.
 * - Integrate with Capacitor Network when available.
 * - Subscribe to connectivity changes.
 * - Retrieve connection information.
 * - Support browser and Node.js environments.
 *
 * Note:
 * Browser online status does not guarantee internet or API availability.
 */

const NETWORK_STATUS = Object.freeze({
  ONLINE: 'online',
  OFFLINE: 'offline',
  UNKNOWN: 'unknown',
});

const CONNECTION_TYPE = Object.freeze({
  WIFI: 'wifi',
  CELLULAR: 'cellular',
  ETHERNET: 'ethernet',
  NONE: 'none',
  UNKNOWN: 'unknown',
});

/**
 * Safely retrieve the global Capacitor runtime.
 *
 * @returns {object|null}
 */
function getCapacitor() {
  if (typeof globalThis === 'undefined') {
    return null;
  }

  return globalThis.Capacitor &&
    typeof globalThis.Capacitor === 'object'
    ? globalThis.Capacitor
    : null;
}

/**
 * Retrieve Capacitor Network plugin.
 *
 * @param {object|null} capacitor
 * @returns {object|null}
 */
function getNetworkPlugin(capacitor = getCapacitor()) {
  if (!capacitor) {
    return null;
  }

  try {
    if (
      typeof capacitor.isPluginAvailable === 'function' &&
      !capacitor.isPluginAvailable('Network')
    ) {
      return null;
    }

    const plugin = capacitor.Plugins?.Network;

    return plugin && typeof plugin === 'object'
      ? plugin
      : null;
  } catch {
    return null;
  }
}

/**
 * Detect browser connectivity.
 *
 * @param {object|null} navigatorObject
 * @returns {boolean|null}
 */
function getBrowserOnlineStatus(
  navigatorObject =
    typeof navigator !== 'undefined' ? navigator : null,
) {
  if (!navigatorObject || typeof navigatorObject.onLine !== 'boolean') {
    return null;
  }

  return navigatorObject.onLine;
}

/**
 * Normalize connection type.
 *
 * @param {unknown} type
 * @returns {string}
 */
function normalizeConnectionType(type) {
  if (typeof type !== 'string') {
    return CONNECTION_TYPE.UNKNOWN;
  }

  const normalized = type.toLowerCase();

  return Object.values(CONNECTION_TYPE).includes(normalized)
    ? normalized
    : CONNECTION_TYPE.UNKNOWN;
}

/**
 * Normalize connectivity status.
 *
 * @param {unknown} connected
 * @returns {string}
 */
function normalizeStatus(connected) {
  if (typeof connected !== 'boolean') {
    return NETWORK_STATUS.UNKNOWN;
  }

  return connected
    ? NETWORK_STATUS.ONLINE
    : NETWORK_STATUS.OFFLINE;
}

/**
 * Get the current connectivity status.
 *
 * @param {object} [options]
 * @param {object|null} [options.capacitor]
 * @param {object|null} [options.navigator]
 * @returns {string}
 */
export function getNetworkStatus(options = {}) {
  const capacitor =
    Object.prototype.hasOwnProperty.call(options, 'capacitor')
      ? options.capacitor
      : getCapacitor();

  const navigatorObject =
    Object.prototype.hasOwnProperty.call(options, 'navigator')
      ? options.navigator
      : typeof navigator !== 'undefined'
        ? navigator
        : null;

  const plugin = getNetworkPlugin(capacitor);

  if (plugin && typeof plugin.getStatus === 'function') {
    // getStatus() is asynchronous. Use browser status for this
    // synchronous helper; use getNetworkInfo() for native status.
  }

  const online = getBrowserOnlineStatus(navigatorObject);

  return online === null
    ? NETWORK_STATUS.UNKNOWN
    : normalizeStatus(online);
}

/**
 * Retrieve detailed network information.
 *
 * @param {object} [options]
 * @param {object|null} [options.capacitor]
 * @param {object|null} [options.navigator]
 * @returns {Promise<Readonly<object>>}
 */
export async function getNetworkInfo(options = {}) {
  const capacitor =
    Object.prototype.hasOwnProperty.call(options, 'capacitor')
      ? options.capacitor
      : getCapacitor();

  const navigatorObject =
    Object.prototype.hasOwnProperty.call(options, 'navigator')
      ? options.navigator
      : typeof navigator !== 'undefined'
        ? navigator
        : null;

  const plugin = getNetworkPlugin(capacitor);

  if (plugin && typeof plugin.getStatus === 'function') {
    try {
      const result = await plugin.getStatus();

      return Object.freeze({
        status: normalizeStatus(result?.connected),
        connected: result?.connected === true,
        connectionType: normalizeConnectionType(result?.connectionType),
        source: 'capacitor',
      });
    } catch {
      // Fall back to browser connectivity.
    }
  }

  const online = getBrowserOnlineStatus(navigatorObject);

  return Object.freeze({
    status:
      online === null
        ? NETWORK_STATUS.UNKNOWN
        : normalizeStatus(online),
    connected: online === true,
    connectionType: online === false
      ? CONNECTION_TYPE.NONE
      : CONNECTION_TYPE.UNKNOWN,
    source: 'browser',
  });
}

/**
 * Check whether the device is online.
 *
 * This indicates reported connectivity, not verified API access.
 *
 * @param {object} [options]
 * @returns {Promise<boolean|null>}
 */
export async function isOnline(options = {}) {
  const info = await getNetworkInfo(options);

  if (info.status === NETWORK_STATUS.UNKNOWN) {
    return null;
  }

  return info.connected;
}

/**
 * Check whether the device is offline.
 *
 * @param {object} [options]
 * @returns {Promise<boolean|null>}
 */
export async function isOffline(options = {}) {
  const online = await isOnline(options);

  return online === null ? null : !online;
}

/**
 * Subscribe to network connectivity changes.
 *
 * Uses Capacitor Network when available, otherwise browser events.
 *
 * @param {Function} callback
 * @param {object} [options]
 * @param {object|null} [options.capacitor]
 * @param {object|null} [options.window]
 * @returns {Promise<Function>}
 */
export async function addNetworkListener(callback, options = {}) {
  if (typeof callback !== 'function') {
    throw new TypeError('Network listener callback must be a function.');
  }

  const capacitor =
    Object.prototype.hasOwnProperty.call(options, 'capacitor')
      ? options.capacitor
      : getCapacitor();

  const windowObject =
    Object.prototype.hasOwnProperty.call(options, 'window')
      ? options.window
      : typeof window !== 'undefined'
        ? window
        : null;

  const plugin = getNetworkPlugin(capacitor);

  if (plugin && typeof plugin.addListener === 'function') {
    try {
      const listener = await plugin.addListener(
        'networkStatusChange',
        (status) => {
          callback(
            Object.freeze({
              status: normalizeStatus(status?.connected),
              connected: status?.connected === true,
              connectionType: normalizeConnectionType(
                status?.connectionType,
              ),
              source: 'capacitor',
            }),
          );
        },
      );

      return async () => {
        try {
          await listener?.remove?.();
        } catch {
          // Listener cleanup must not crash the application.
        }
      };
    } catch {
      // Fall back to browser events.
    }
  }

  if (
    !windowObject ||
    typeof windowObject.addEventListener !== 'function'
  ) {
    return () => {};
  }

  let active = true;

  const handleOnline = () => {
    if (!active) return;

    callback(
      Object.freeze({
        status: NETWORK_STATUS.ONLINE,
        connected: true,
        connectionType: CONNECTION_TYPE.UNKNOWN,
        source: 'browser',
      }),
    );
  };

  const handleOffline = () => {
    if (!active) return;

    callback(
      Object.freeze({
        status: NETWORK_STATUS.OFFLINE,
        connected: false,
        connectionType: CONNECTION_TYPE.NONE,
        source: 'browser',
      }),
    );
  };

  windowObject.addEventListener('online', handleOnline);
  windowObject.addEventListener('offline', handleOffline);

  return () => {
    active = false;

    windowObject.removeEventListener('online', handleOnline);
    windowObject.removeEventListener('offline', handleOffline);
  };
}

/**
 * Check whether the backend API is reachable.
 *
 * This performs a real HTTP request and is separate from
 * device connectivity detection.
 *
 * @param {object} options
 * @param {string} options.url
 * @param {number} [options.timeoutMs=5000]
 * @param {Function} [options.fetch]
 * @returns {Promise<Readonly<object>>}
 */
export async function checkApiConnection({
  url,
  timeoutMs = 5000,
  fetch: fetchImplementation =
    typeof fetch === 'function' ? fetch : null,
} = {}) {
  if (typeof url !== 'string' || url.trim().length === 0) {
    throw new TypeError('A valid API health-check URL is required.');
  }

  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError('timeoutMs must be a positive number.');
  }

  if (typeof fetchImplementation !== 'function') {
    return Object.freeze({
      reachable: false,
      status: null,
      error: 'FETCH_UNAVAILABLE',
    });
  }

  const controller =
    typeof AbortController !== 'undefined'
      ? new AbortController()
      : null;

  let timeoutId;

  try {
    const request = fetchImplementation(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: controller?.signal,
    });

    const timeout = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        controller?.abort();

        const error = new Error('API health check timed out.');
        error.name = 'TimeoutError';

        reject(error);
      }, timeoutMs);
    });

    const response = await Promise.race([request, timeout]);

    return Object.freeze({
      reachable: response.ok === true,
      status: Number.isInteger(response.status)
        ? response.status
        : null,
      error: response.ok === true ? null : 'API_UNAVAILABLE',
    });
  } catch (error) {
    return Object.freeze({
      reachable: false,
      status: null,
      error:
        error?.name === 'TimeoutError' ||
        error?.name === 'AbortError'
          ? 'TIMEOUT'
          : 'NETWORK_ERROR',
    });
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Return network constants.
 *
 * @returns {Readonly<object>}
 */
export function getNetworkConstants() {
  return Object.freeze({
    status: NETWORK_STATUS,
    connectionType: CONNECTION_TYPE,
  });
}

const network = Object.freeze({
  NETWORK_STATUS,
  CONNECTION_TYPE,
  getNetworkStatus,
  getNetworkInfo,
  isOnline,
  isOffline,
  addNetworkListener,
  checkApiConnection,
  getNetworkConstants,
});

export default network;
