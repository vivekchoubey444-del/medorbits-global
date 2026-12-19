'use strict';

/**
 * MEDORBITS GLOBAL -- EXTERNAL NAVIGATION
 *
 * File: /mobile/src/external-navigation.js
 * Version: 3.2.2
 *
 * Responsibilities:
 * - Validate external URLs.
 * - Block dangerous URL protocols.
 * - Support browser and Capacitor navigation.
 * - Restrict navigation to approved domains when configured.
 * - Prevent reverse-tabnabbing.
 * - Provide safe navigation fallbacks.
 *
 * Security:
 * - HTTP and HTTPS only.
 * - Reject embedded URL credentials.
 * - No javascript:, data:, file: or custom schemes.
 * - Never treat URL validation as backend authorization.
 */

const ALLOWED_PROTOCOLS = Object.freeze([
  'https:',
  'http:',
]);

const DEFAULT_TARGET = '_blank';

const DEFAULT_WINDOW_FEATURES = 'noopener,noreferrer';

/**
 * Retrieve the Capacitor runtime.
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
 * Retrieve an installed Capacitor plugin.
 *
 * @param {string} name
 * @returns {object|null}
 */
function getCapacitorPlugin(name) {
  const capacitor = getCapacitor();

  if (!capacitor || typeof name !== 'string') {
    return null;
  }

  try {
    if (
      typeof capacitor.isPluginAvailable === 'function' &&
      !capacitor.isPluginAvailable(name)
    ) {
      return null;
    }

    return (
      capacitor.Plugins?.[name] ??
      globalThis[name] ??
      null
    );
  } catch {
    return null;
  }
}

/**
 * Normalize approved domains.
 *
 * @param {string[]} domains
 * @returns {string[]}
 */
function normalizeAllowedDomains(domains = []) {
  if (!Array.isArray(domains)) {
    throw new TypeError('allowedDomains must be an array.');
  }

  return domains.map((domain) => {
    if (typeof domain !== 'string' || !domain.trim()) {
      throw new TypeError('Every allowed domain must be a non-empty string.');
    }

    const normalized = domain.trim().toLowerCase();

    if (
      normalized.includes('/') ||
      normalized.includes(':') ||
      normalized.includes('@') ||
      normalized.includes('*')
    ) {
      throw new TypeError(
        `Invalid allowed domain: ${domain}`,
      );
    }

    return normalized.replace(/\.$/, '');
  });
}

/**
 * Check whether a hostname matches an approved domain.
 *
 * Exact matches and subdomains are supported.
 *
 * @param {string} hostname
 * @param {string[]} allowedDomains
 * @returns {boolean}
 */
function isAllowedDomain(hostname, allowedDomains) {
  if (!allowedDomains.length) {
    return true;
  }

  const normalizedHost = hostname.toLowerCase();

  return allowedDomains.some(
    (domain) =>
      normalizedHost === domain ||
      normalizedHost.endsWith(`.${domain}`),
  );
}

/**
 * Validate and normalize an external URL.
 *
 * @param {string|URL} input
 * @param {object} [options]
 * @param {string[]} [options.allowedDomains]
 * @param {boolean} [options.requireHttps=false]
 * @returns {URL}
 */
export function validateExternalUrl(input, options = {}) {
  if (
    typeof input !== 'string' &&
    !(typeof URL !== 'undefined' && input instanceof URL)
  ) {
    throw new TypeError('A valid external URL is required.');
  }

  const rawUrl = String(input).trim();

  if (!rawUrl) {
    throw new TypeError('External URL cannot be empty.');
  }

  let parsed;

  try {
    // Require absolute URLs to prevent unexpected relative navigation.
    parsed = new URL(rawUrl);
  } catch {
    throw new TypeError('A valid absolute URL is required.');
  }

  if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) {
    throw new TypeError('Only HTTP and HTTPS URLs are allowed.');
  }

  if (options.requireHttps === true && parsed.protocol !== 'https:') {
    throw new TypeError('HTTPS URLs are required.');
  }

  if (!parsed.hostname) {
    throw new TypeError('External URL must contain a hostname.');
  }

  if (parsed.username || parsed.password) {
    throw new TypeError('URLs containing credentials are not allowed.');
  }

  if (parsed.hostname.includes('%')) {
    throw new TypeError('Encoded hostnames are not allowed.');
  }

  const allowedDomains = normalizeAllowedDomains(
    options.allowedDomains ?? [],
  );

  if (!isAllowedDomain(parsed.hostname, allowedDomains)) {
    throw new TypeError('This external domain is not approved.');
  }

  return parsed;
}

/**
 * Open an external URL using the Capacitor Browser plugin.
 *
 * @param {URL} url
 * @returns {Promise<boolean>}
 */
async function openWithCapacitor(url) {
  const browser = getCapacitorPlugin('Browser');

  if (!browser || typeof browser.open !== 'function') {
    return false;
  }

  await browser.open({
    url: url.href,
  });

  return true;
}

/**
 * Open an external URL in a browser window.
 *
 * @param {URL} url
 * @param {object} options
 * @returns {boolean}
 */
function openWithBrowser(url, options) {
  if (
    typeof globalThis === 'undefined' ||
    typeof globalThis.open !== 'function'
  ) {
    return false;
  }

  const target = options.target ?? DEFAULT_TARGET;

  const features =
    target === '_blank'
      ? DEFAULT_WINDOW_FEATURES
      : '';

  const opened = globalThis.open(
    url.href,
    target,
    features,
  );

  if (opened && target === '_blank') {
    try {
      opened.opener = null;
    } catch {
      // Some browsers restrict access to the returned window.
    }
  }

  return Boolean(opened);
}

/**
 * Navigate to an external URL.
 *
 * Capacitor Browser is preferred when available.
 * Otherwise, browser window navigation is used.
 *
 * @param {string|URL} input
 * @param {object} [options]
 * @param {string[]} [options.allowedDomains]
 * @param {boolean} [options.requireHttps=false]
 * @param {string} [options.target='_blank']
 * @returns {Promise<Readonly<object>>}
 */
export async function openExternal(input, options = {}) {
  const url = validateExternalUrl(input, options);

  const target = options.target ?? DEFAULT_TARGET;

  if (
    typeof target !== 'string' ||
    !['_blank', '_self'].includes(target)
  ) {
    throw new TypeError('Unsupported navigation target.');
  }

  try {
    if (target === '_blank') {
      const openedNatively = await openWithCapacitor(url);

      if (openedNatively) {
        return Object.freeze({
          success: true,
          method: 'capacitor',
          url: url.href,
        });
      }
    }

    const openedInBrowser = openWithBrowser(url, {
      target,
    });

    return Object.freeze({
      success: openedInBrowser,
      method: 'browser',
      url: url.href,
      error: openedInBrowser ? null : 'NAVIGATION_UNAVAILABLE',
    });
  } catch (error) {
    return Object.freeze({
      success: false,
      method: 'none',
      url: url.href,
      error: 'NAVIGATION_FAILED',
      message: error instanceof Error
        ? error.message
        : 'External navigation failed.',
    });
  }
}

/**
 * Open a URL using only HTTPS.
 *
 * @param {string|URL} input
 * @param {object} [options]
 * @returns {Promise<Readonly<object>>}
 */
export function openSecureExternal(input, options = {}) {
  return openExternal(input, {
    ...options,
    requireHttps: true,
  });
}

/**
 * Open an approved MedOrbits destination.
 *
 * @param {string|URL} input
 * @returns {Promise<Readonly<object>>}
 */
export function openMedOrbitsExternal(input) {
  return openSecureExternal(input, {
    allowedDomains: [
      'medorbits.in',
    ],
  });
}

/**
 * Open a telephone link.
 *
 * This intentionally uses the device's native link handling,
 * not the external HTTP navigation function.
 *
 * @param {string} phoneNumber
 * @returns {boolean}
 */
export function openTelephone(phoneNumber) {
  if (
    typeof phoneNumber !== 'string' ||
    !/^\+?[0-9\s()-]{7,20}$/.test(phoneNumber.trim())
  ) {
    throw new TypeError('A valid telephone number is required.');
  }

  const number = phoneNumber.replace(/[\s()-]/g, '');

  if (
    typeof globalThis === 'undefined' ||
    typeof globalThis.location === 'undefined'
  ) {
    return false;
  }

  globalThis.location.href = `tel:${number}`;

  return true;
}

/**
 * Open an email composition link.
 *
 * @param {string} email
 * @param {object} [options]
 * @param {string} [options.subject]
 * @param {string} [options.body]
 * @returns {boolean}
 */
export function openEmail(email, options = {}) {
  if (
    typeof email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    throw new TypeError('A valid email address is required.');
  }

  const params = new URLSearchParams();

  if (typeof options.subject === 'string') {
    params.set('subject', options.subject);
  }

  if (typeof options.body === 'string') {
    params.set('body', options.body);
  }

  const query = params.toString();

  const mailtoUrl = `mailto:${email.trim()}${
    query ? `?${query}` : ''
  }`;

  if (
    typeof globalThis === 'undefined' ||
    typeof globalThis.location === 'undefined'
  ) {
    return false;
  }

  globalThis.location.href = mailtoUrl;

  return true;
}

/**
 * Return navigation configuration.
 *
 * @returns {Readonly<object>}
 */
export function getNavigationConfig() {
  return Object.freeze({
    allowedProtocols: ALLOWED_PROTOCOLS,
    defaultTarget: DEFAULT_TARGET,
    defaultWindowFeatures: DEFAULT_WINDOW_FEATURES,
    medOrbitsDomain: 'medorbits.in',
  });
}

/**
 * Default navigation API.
 */
const externalNavigation = Object.freeze({
  validateExternalUrl,
  openExternal,
  openSecureExternal,
  openMedOrbitsExternal,
  openTelephone,
  openEmail,
  getNavigationConfig,
});

export default externalNavigation;
