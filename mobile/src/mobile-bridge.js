'use strict';

/**
 * MEDORBITS GLOBAL -- MOBILE BRIDGE
 *
 * File: /mobile/src/mobile-bridge.js
 * Version: 3.2.2
 *
 * Purpose:
 * - Bridge browser and native application environments.
 * - Detect Capacitor and native platforms.
 * - Handle application resume events.
 * - Open validated external URLs.
 * - Gracefully degrade in ordinary browsers.
 *
 * Compatible with:
 * - Android
 * - iOS
 * - Modern browsers
 * - Node.js environments without browser globals
 */

const SUPPORTED_PROTOCOLS = Object.freeze([
  'https:',
  'http:',
]);

const DEFAULT_PLATFORM = 'web';

/**
 * Safely retrieve the Capacitor runtime.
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
 * Retrieve a Capacitor plugin.
 *
 * Supports the global Capacitor plugin registry and
 * the Capacitor plugin registry exposed through Plugins.
 *
 * @param {string} pluginName
 * @returns {object|null}
 */
function getPlugin(pluginName) {
  if (
    typeof pluginName !== 'string' ||
    pluginName.trim().length === 0
  ) {
    return null;
  }

  const capacitor = getCapacitor();

  if (!capacitor) {
    return null;
  }

  try {
    if (
      typeof capacitor.isPluginAvailable === 'function' &&
      !capacitor.isPluginAvailable(pluginName)
    ) {
      return null;
    }

    return (
      capacitor.Plugins?.[pluginName] ??
      globalThis[pluginName] ??
      null
    );
  } catch {
    return null;
  }
}

/**
 * Check whether the application is running natively.
 *
 * @returns {boolean}
 */
export function isNativeApp() {
  const capacitor = getCapacitor();

  if (!capacitor) {
    return false;
  }

  try {
    if (typeof capacitor.isNativePlatform === 'function') {
      return Boolean(capacitor.isNativePlatform());
    }

    const platform = getPlatform();

    return platform === 'android' || platform === 'ios';
  } catch {
    return false;
  }
}

/**
 * Get the current application platform.
 *
 * @returns {'web'|'android'|'ios'|string}
 */
export function getPlatform() {
  const capacitor = getCapacitor();

  if (!capacitor) {
    return DEFAULT_PLATFORM;
  }

  try {
    const platform = capacitor.getPlatform?.();

    if (
      typeof platform === 'string' &&
      platform.trim().length > 0
    ) {
      return platform.toLowerCase();
    }
  } catch {
    // Return the browser fallback.
  }

  return DEFAULT_PLATFORM;
}

/**
 * Check whether a Capacitor plugin is available.
 *
 * @param {string} pluginName
 * @returns {boolean}
 */
export function isPluginAvailable(pluginName) {
  return getPlugin(pluginName) !== null;
}

/**
 * Register an application resume listener.
 *
 * Calls the supplied callback when the native application
 * becomes active again.
 *
 * In an ordinary browser, returns a harmless cleanup function.
 *
 * @param {Function} callback
 * @returns {Function} Cleanup function
 */
export function onAppResume(callback) {
  if (typeof callback !== 'function') {
    throw new TypeError('callback must be a function');
  }

  const appPlugin = getPlugin('App');

  if (!appPlugin || typeof appPlugin.addListener !== 'function') {
    return () => {};
  }

  let active = true;
  let listenerHandle = null;

  const listenerPromise = Promise.resolve()
    .then(() =>
      appPlugin.addListener('appStateChange', (state) => {
        if (!active || state?.isActive !== true) {
          return;
        }

        try {
          callback();
        } catch (error) {
          reportBridgeError('Application resume callback failed.', error);
        }
      }),
    )
    .then(async (handle) => {
      listenerHandle = handle;

      // Handle cleanup called before asynchronous registration ends.
      if (!active) {
        await removeListener(listenerHandle);
        listenerHandle = null;
      }
    })
    .catch((error) => {
      reportBridgeError('Unable to register application resume listener.', error);
    });

  return () => {
    if (!active) {
      return;
    }

    active = false;

    if (listenerHandle) {
      const handle = listenerHandle;
      listenerHandle = null;

      void removeListener(handle);
    }

    // The promise also handles cleanup if registration is still pending.
    void listenerPromise;
  };
}

/**
 * Remove a Capacitor listener safely.
 *
 * @param {object|null} handle
 * @returns {Promise<void>}
 */
async function removeListener(handle) {
  try {
    await handle?.remove?.();
  } catch (error) {
    reportBridgeError('Unable to remove application listener.', error);
  }
}

/**
 * Report errors without exposing sensitive application data.
 *
 * @param {string} message
 * @param {unknown} error
 */
function reportBridgeError(message, error) {
  if (
    typeof console !== 'undefined' &&
    typeof console.warn === 'function'
  ) {
    console.warn(
      `[MedOrbits Mobile Bridge] ${message}`,
      error instanceof Error ? error.message : 'Unknown error',
    );
  }
}

/**
 * Validate and normalize an external URL.
 *
 * Only HTTP and HTTPS protocols are allowed.
 *
 * @param {string|URL} url
 * @returns {URL}
 */
export function validateExternalUrl(url) {
  if (
    typeof url !== 'string' &&
    !(url instanceof URL)
  ) {
    throw new TypeError('A valid external URL is required');
  }

  const rawUrl = String(url).trim();

  if (!rawUrl) {
    throw new TypeError('URL cannot be empty');
  }

  let parsed;

  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new TypeError('A valid absolute URL is required');
  }

  if (!SUPPORTED_PROTOCOLS.includes(parsed.protocol)) {
    throw new TypeError('Only HTTP(S) URLs are allowed');
  }

  if (!parsed.hostname) {
    throw new TypeError('URL must contain a valid hostname');
  }

  if (parsed.username || parsed.password) {
    throw new TypeError('URLs containing credentials are not allowed');
  }

  return parsed;
}

/**
 * Open a validated external URL.
 *
 * Uses Capacitor Browser when available.
 * Falls back to window.open in a browser.
 *
 * @param {string|URL} url
 * @returns {Promise<boolean>}
 */
export async function openExternal(url) {
  const parsed = validateExternalUrl(url);

  const browserPlugin = getPlugin('Browser');

  if (browserPlugin && typeof browserPlugin.open === 'function') {
    try {
      await browserPlugin.open({
        url: parsed.href,
      });

      return true;
    } catch (error) {
      reportBridgeError('Native browser could not open the URL.', error);
      throw error;
    }
  }

  if (
    typeof globalThis === 'undefined' ||
    typeof globalThis.open !== 'function'
  ) {
    return false;
  }

  const opened = globalThis.open(
    parsed.href,
    '_blank',
    'noopener,noreferrer',
  );

  if (opened) {
    try {
      opened.opener = null;
    } catch {
      // Some browsers prevent access to the returned window.
    }
  }

  return Boolean(opened);
}

/**
 * Get a read-only snapshot of bridge capabilities.
 *
 * @returns {Readonly<object>}
 */
export function getBridgeInfo() {
  const platform = getPlatform();

  return Object.freeze({
    platform,
    isNative: isNativeApp(),
    isAndroid: platform === 'android',
    isIOS: platform === 'ios',
    isWeb: platform === 'web',
    hasAppPlugin: isPluginAvailable('App'),
    hasBrowserPlugin: isPluginAvailable('Browser'),
  });
}

/**
 * Default bridge API.
 */
const mobileBridge = Object.freeze({
  isNativeApp,
  getPlatform,
  isPluginAvailable,
  onAppResume,
  openExternal,
  validateExternalUrl,
  getBridgeInfo,
});

export default mobileBridge;
