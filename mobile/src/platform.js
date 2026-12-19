'use strict';

/**
 * MEDORBITS GLOBAL -- PLATFORM DETECTION
 *
 * File: /mobile/src/platform.js
 * Version: 3.2.2
 *
 * Purpose:
 * - Detect web, Android and iOS platforms.
 * - Integrate safely with Capacitor.
 * - Identify native runtime availability.
 * - Expose platform capability helpers.
 * - Support browser and Node.js environments.
 *
 * Security:
 * - Does not access sensitive device information.
 * - Does not assume native plugins are installed.
 * - Does not expose credentials or device identifiers.
 */

const PLATFORM = Object.freeze({
  WEB: 'web',
  ANDROID: 'android',
  IOS: 'ios',
  UNKNOWN: 'unknown',
});

const SUPPORTED_PLATFORMS = Object.freeze([
  PLATFORM.WEB,
  PLATFORM.ANDROID,
  PLATFORM.IOS,
]);

/**
 * Safely access the global Capacitor runtime.
 *
 * @returns {object|null}
 */
function getCapacitor() {
  if (typeof globalThis === 'undefined') {
    return null;
  }

  const capacitor = globalThis.Capacitor;

  if (!capacitor || typeof capacitor !== 'object') {
    return null;
  }

  return capacitor;
}

/**
 * Detect platform using Capacitor.
 *
 * @param {object|null} capacitor
 * @returns {string|null}
 */
function detectCapacitorPlatform(capacitor) {
  if (!capacitor) {
    return null;
  }

  try {
    const platform = capacitor.getPlatform?.();

    if (
      typeof platform === 'string' &&
      SUPPORTED_PLATFORMS.includes(platform.toLowerCase())
    ) {
      return platform.toLowerCase();
    }
  } catch {
    // Fall through to browser detection.
  }

  return null;
}

/**
 * Detect platform from browser user-agent.
 *
 * This is a fallback only. User-agent detection is not
 * authoritative and should not be used for security decisions.
 *
 * @param {object|null} navigatorObject
 * @returns {string}
 */
function detectBrowserPlatform(navigatorObject) {
  if (!navigatorObject) {
    return PLATFORM.UNKNOWN;
  }

  const userAgent = String(navigatorObject.userAgent || '');
  const platform = String(navigatorObject.platform || '');

  if (/android/i.test(userAgent)) {
    return PLATFORM.ANDROID;
  }

  if (/iphone|ipad|ipod/i.test(userAgent)) {
    return PLATFORM.IOS;
  }

  // iPadOS can report a desktop-style user agent.
  if (
    platform === 'MacIntel' &&
    Number(navigatorObject.maxTouchPoints || 0) > 1
  ) {
    return PLATFORM.IOS;
  }

  return PLATFORM.WEB;
}

/**
 * Detect the current platform.
 *
 * @param {object} [options]
 * @param {object|null} [options.capacitor]
 * @param {object|null} [options.navigator]
 * @returns {string}
 */
export function getPlatform(options = {}) {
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

  const nativePlatform = detectCapacitorPlatform(capacitor);

  if (nativePlatform) {
    return nativePlatform;
  }

  return detectBrowserPlatform(navigatorObject);
}

/**
 * Check whether the application is running natively.
 *
 * @param {object} [options]
 * @param {object|null} [options.capacitor]
 * @returns {boolean}
 */
export function isNativePlatform(options = {}) {
  const capacitor =
    Object.prototype.hasOwnProperty.call(options, 'capacitor')
      ? options.capacitor
      : getCapacitor();

  if (!capacitor) {
    return false;
  }

  try {
    if (typeof capacitor.isNativePlatform === 'function') {
      return Boolean(capacitor.isNativePlatform());
    }

    return (
      detectCapacitorPlatform(capacitor) === PLATFORM.ANDROID ||
      detectCapacitorPlatform(capacitor) === PLATFORM.IOS
    );
  } catch {
    return false;
  }
}

/**
 * Check whether the current platform is Android.
 *
 * @param {object} [options]
 * @returns {boolean}
 */
export function isAndroid(options = {}) {
  return getPlatform(options) === PLATFORM.ANDROID;
}

/**
 * Check whether the current platform is iOS.
 *
 * @param {object} [options]
 * @returns {boolean}
 */
export function isIOS(options = {}) {
  return getPlatform(options) === PLATFORM.IOS;
}

/**
 * Check whether the current platform is web.
 *
 * @param {object} [options]
 * @returns {boolean}
 */
export function isWeb(options = {}) {
  return getPlatform(options) === PLATFORM.WEB;
}

/**
 * Check whether a Capacitor plugin is available.
 *
 * @param {string} pluginName
 * @param {object} [options]
 * @param {object|null} [options.capacitor]
 * @returns {boolean}
 */
export function isPluginAvailable(pluginName, options = {}) {
  if (
    typeof pluginName !== 'string' ||
    pluginName.trim().length === 0
  ) {
    return false;
  }

  const capacitor =
    Object.prototype.hasOwnProperty.call(options, 'capacitor')
      ? options.capacitor
      : getCapacitor();

  if (!capacitor) {
    return false;
  }

  try {
    return typeof capacitor.isPluginAvailable === 'function'
      ? Boolean(capacitor.isPluginAvailable(pluginName.trim()))
      : false;
  } catch {
    return false;
  }
}

/**
 * Return a frozen platform information object.
 *
 * @param {object} [options]
 * @returns {Readonly<object>}
 */
export function getPlatformInfo(options = {}) {
  const platform = getPlatform(options);
  const native = isNativePlatform(options);

  return Object.freeze({
    platform,
    isAndroid: platform === PLATFORM.ANDROID,
    isIOS: platform === PLATFORM.IOS,
    isWeb: platform === PLATFORM.WEB,
    isNative: native,
    isSupported: SUPPORTED_PLATFORMS.includes(platform),
  });
}

/**
 * Get supported platform constants.
 *
 * @returns {Readonly<object>}
 */
export function getSupportedPlatforms() {
  return PLATFORM;
}

/**
 * Default platform API.
 */
const platform = Object.freeze({
  PLATFORM,
  getPlatform,
  getPlatformInfo,
  getSupportedPlatforms,
  isNativePlatform,
  isAndroid,
  isIOS,
  isWeb,
  isPluginAvailable,
});

export default platform;
