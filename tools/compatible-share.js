
/**
 * MEDORBITS -- Universal Compatible Sharing Module
 * =================================================
 * File: tools/compatible-share.js
 *
 * Version: 1.0.0
 * Node.js: >= 22
 * Module: ES Modules
 *
 * FEATURES
 * 1. Native Web Share API support.
 * 2. Clipboard API support.
 * 3. Fallback clipboard implementation.
 * 4. Secure backend share-link creation.
 * 5. Share-link access and validation.
 * 6. Share-link revocation.
 * 7. Expiry configuration.
 * 8. Permission configuration.
 * 9. Optional recipient restrictions.
 * 10. Browser and Node.js compatibility.
 *
 * REQUIRED BACKEND ENDPOINTS
 * POST   /api/shares
 * GET    /api/shares/:token
 * DELETE /api/shares/:shareId
 *
 * SECURITY
 * This module does not replace backend authorization.
 * The server must authenticate users, authorize resources,
 * hash stored tokens, enforce expiry and permissions,
 * rate-limit requests, and audit sensitive operations.
 */

const VERSION = '1.0.0';

const DEFAULT_CONFIG = Object.freeze({
  apiBaseUrl: '/api',
  shareEndpoint: '/shares',
  credentials: 'include',
  requestTimeout: 15000,
  maxTextLength: 10000,
  maxTitleLength: 200,
  defaultExpiryHours: 24,
  allowedExpiryHours: [1, 6, 12, 24, 48, 72, 168, 720],
  allowedPermissions: ['view', 'download'],
  defaultPermissions: ['view']
});

export class ShareError extends Error {
  constructor(message, code = 'SHARE_ERROR', status = null) {
    super(message);
    this.name = 'ShareError';
    this.code = code;
    this.status = status;
  }
}

function isObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function cleanText(value, maxLength, fieldName) {
  if (typeof value !== 'string') {
    throw new ShareError(
      `${fieldName} must be a string.`,
      'INVALID_INPUT'
    );
  }

  const result = value.trim();

  if (!result || result.length > maxLength) {
    throw new ShareError(
      `${fieldName} must contain 1 to ${maxLength} characters.`,
      'INVALID_INPUT'
    );
  }

  return result;
}

function normalizePermissions(permissions, config) {
  if (!Array.isArray(permissions) || permissions.length === 0) {
    throw new ShareError(
      'At least one permission is required.',
      'INVALID_PERMISSION'
    );
  }

  const unique = [...new Set(permissions)];

  for (const permission of unique) {
    if (!config.allowedPermissions.includes(permission)) {
      throw new ShareError(
        `Unsupported permission: ${permission}`,
        'INVALID_PERMISSION'
      );
    }
  }

  return unique;
}

function validateExpiry(expiryHours, config) {
  if (
    !Number.isInteger(expiryHours) ||
    !config.allowedExpiryHours.includes(expiryHours)
  ) {
    throw new ShareError(
      'Unsupported share-link expiry duration.',
      'INVALID_EXPIRY'
    );
  }

  return expiryHours;
}

function validateUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ShareError('A valid URL is required.', 'INVALID_URL');
  }

  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    throw new ShareError('The supplied URL is invalid.', 'INVALID_URL');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new ShareError(
      'Only HTTP and HTTPS URLs are supported.',
      'INVALID_URL'
    );
  }

  return parsed.href;
}

function getNavigator() {
  return typeof globalThis.navigator !== 'undefined'
    ? globalThis.navigator
    : null;
}

function getDocument() {
  return typeof globalThis.document !== 'undefined'
    ? globalThis.document
    : null;
}

function mergeConfig(config = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...config,
    allowedExpiryHours: [
      ...(config.allowedExpiryHours ??
        DEFAULT_CONFIG.allowedExpiryHours)
    ],
    allowedPermissions: [
      ...(config.allowedPermissions ??
        DEFAULT_CONFIG.allowedPermissions)
    ]
  };
}

function createAbortController(timeout) {
  if (typeof AbortController === 'undefined') {
    return { controller: null, timer: null };
  }

  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeout
  );

  return { controller, timer };
}

async function copyWithFallback(text) {
  const nav = getNavigator();

  if (
    nav?.clipboard &&
    typeof nav.clipboard.writeText === 'function'
  ) {
    try {
      await nav.clipboard.writeText(text);
      return {
        success: true,
        method: 'clipboard-api'
      };
    } catch {
      // Continue to fallback.
    }
  }

  const doc = getDocument();

  if (!doc?.createElement || !doc.body) {
    throw new ShareError(
      'Clipboard access is unavailable in this environment.',
      'CLIPBOARD_UNAVAILABLE'
    );
  }

  const textarea = doc.createElement('textarea');

  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.setAttribute('aria-hidden', 'true');

  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  textarea.style.left = '-9999px';

  doc.body.appendChild(textarea);

  try {
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);

    const copied = doc.execCommand?.('copy');

    if (!copied) {
      throw new ShareError(
        'The browser rejected the clipboard operation.',
        'CLIPBOARD_FAILED'
      );
    }

    return {
      success: true,
      method: 'document-fallback'
    };
  } finally {
    textarea.remove();
  }
}

export class CompatibleShare {
  constructor(config = {}) {
    this.config = mergeConfig(config);
  }

  get version() {
    return VERSION;
  }

  /**
   * Check available sharing capabilities.
   */
  capabilities() {
    const nav = getNavigator();

    return Object.freeze({
      nativeShare: typeof nav?.share === 'function',
      clipboard:
        typeof nav?.clipboard?.writeText === 'function',
      documentFallback: Boolean(getDocument()?.execCommand),
      fetch: typeof globalThis.fetch === 'function',
      environment:
        typeof window !== 'undefined' ? 'browser' : 'server'
    });
  }

  /**
   * Native sharing with automatic clipboard fallback.
   *
   * Usage:
   * await share.share({
   *   title: 'MedOrbits',
   *   text: 'Explore our education platform.',
   *   url: 'https://medorbits.in'
   * });
   */
  async share(options = {}) {
    if (!isObject(options)) {
      throw new ShareError('Invalid sharing options.', 'INVALID_INPUT');
    }

    const title = cleanText(
      options.title ?? 'MedOrbits',
      this.config.maxTitleLength,
      'Title'
    );

    const text = cleanText(
      options.text ?? title,
      this.config.maxTextLength,
      'Text'
    );

    const url = options.url
      ? validateUrl(options.url)
      : '';

    const nav = getNavigator();

    const payload = {
      title,
      text,
      ...(url ? { url } : {})
    };

    if (typeof nav?.share === 'function') {
      try {
        if (
          typeof nav.canShare !== 'function' ||
          nav.canShare(payload)
        ) {
          await nav.share(payload);

          return {
            success: true,
            method: 'native-share'
          };
        }
      } catch (error) {
        if (error?.name === 'AbortError') {
          return {
            success: false,
            cancelled: true,
            method: 'native-share'
          };
        }

        if (error?.name !== 'NotAllowedError') {
          throw new ShareError(
            error?.message || 'Native sharing failed.',
            'NATIVE_SHARE_FAILED'
          );
        }
      }
    }

    const fallbackText = [
      title,
      text,
      url
    ].filter(Boolean).join('\n');

    const result = await copyWithFallback(fallbackText);

    return {
      success: true,
      method: result.method,
      fallback: true
    };
  }

  /**
   * Copy a URL or text to the clipboard.
   */
  async copy(value) {
    const text = cleanText(
      value,
      this.config.maxTextLength,
      'Clipboard content'
    );

    return copyWithFallback(text);
  }

  /**
   * Build a safe sharing URL.
   */
  buildShareUrl(value) {
    return validateUrl(value);
  }

  /**
   * Internal API request handler.
   */
  async request(endpoint, options = {}) {
    if (typeof globalThis.fetch !== 'function') {
      throw new ShareError(
        'Fetch is unavailable in this environment.',
        'FETCH_UNAVAILABLE'
      );
    }

    if (
      typeof endpoint !== 'string' ||
      !endpoint.startsWith('/') ||
      endpoint.startsWith('//')
    ) {
      throw new ShareError(
        'Invalid API endpoint.',
        'INVALID_ENDPOINT'
      );
    }

    const base = this.config.apiBaseUrl.replace(/\/+$/, '');
    const url = `${base}${endpoint}`;

    const { controller, timer } = createAbortController(
      this.config.requestTimeout
    );

    const headers = {
      Accept: 'application/json',
      ...(options.body ? {
        'Content-Type': 'application/json'
      } : {}),
      ...(options.headers || {})
    };

    try {
      const response = await globalThis.fetch(url, {
        method: options.method || 'GET',
        headers,
        credentials: this.config.credentials,
        cache: 'no-store',
        redirect: 'error',
        signal: controller?.signal,
        ...(options.body ? {
          body: JSON.stringify(options.body)
        } : {})
      });

      const contentType = response.headers.get('content-type') || '';

      let data = null;

      if (contentType.includes('application/json')) {
        data = await response.json();
      }

      if (!response.ok) {
        throw new ShareError(
          data?.message ||
          `Share API request failed (${response.status}).`,
          'API_REQUEST_FAILED',
          response.status
        );
      }

      return data;
    } catch (error) {
      if (error instanceof ShareError) {
        throw error;
      }

      if (error?.name === 'AbortError') {
        throw new ShareError(
          'The share API request timed out.',
          'REQUEST_TIMEOUT'
        );
      }

      throw new ShareError(
        error?.message || 'Network request failed.',
        'NETWORK_ERROR'
      );
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Create a secure share link through the backend.
   *
   * The backend must verify that the current user is
   * authorized to share the requested resource.
   */
  async createSecureShare(options = {}) {
    if (!isObject(options)) {
      throw new ShareError('Invalid share request.', 'INVALID_INPUT');
    }

    const resourceType = cleanText(
      options.resourceType,
      50,
      'Resource type'
    );

    const resourceId = cleanText(
      options.resourceId,
      150,
      'Resource ID'
    );

    const permissions = normalizePermissions(
      options.permissions || this.config.defaultPermissions,
      this.config
    );

    const expiresInHours = validateExpiry(
      options.expiresInHours ??
        this.config.defaultExpiryHours,
      this.config
    );

    const recipientEmail = options.recipientEmail
      ? cleanText(options.recipientEmail, 254, 'Recipient email')
      : undefined;

    if (
      recipientEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)
    ) {
      throw new ShareError(
        'Recipient email address is invalid.',
        'INVALID_EMAIL'
      );
    }

    const body = {
      resourceType,
      resourceId,
      permissions,
      expiresInHours,
      ...(recipientEmail ? { recipientEmail } : {})
    };

    const result = await this.request(
      this.config.shareEndpoint,
      {
        method: 'POST',
        body,
        headers: options.csrfToken
          ? { 'X-CSRF-Token': options.csrfToken }
          : {}
      }
    );

    if (!result || typeof result !== 'object') {
      throw new ShareError(
        'The server returned an invalid share response.',
        'INVALID_SERVER_RESPONSE'
      );
    }

    return Object.freeze({
      success: true,
      shareId: result.shareId ?? result.id ?? null,
      shareUrl: result.shareUrl ?? null,
      expiresAt: result.expiresAt ?? null,
      permissions: result.permissions ?? permissions
    });
  }

  /**
   * Access a secure share using its opaque token.
   *
   * Backend must validate the token, expiry,
   * recipient restrictions and resource permissions.
   */
  async accessSecureShare(token) {
    const safeToken = cleanText(token, 512, 'Share token');

    if (!/^[A-Za-z0-9_-]+$/.test(safeToken)) {
      throw new ShareError(
        'Invalid share token format.',
        'INVALID_TOKEN'
      );
    }

    return this.request(
      `${this.config.shareEndpoint}/${encodeURIComponent(safeToken)}`,
      { method: 'GET' }
    );
  }

  /**
   * Revoke an existing share link.
   */
  async revokeSecureShare(shareId, csrfToken) {
    const safeId = cleanText(shareId, 150, 'Share ID');

    if (!/^[A-Za-z0-9_-]+$/.test(safeId)) {
      throw new ShareError(
        'Invalid share ID format.',
        'INVALID_SHARE_ID'
      );
    }

    const result = await this.request(
      `${this.config.shareEndpoint}/${encodeURIComponent(safeId)}`,
      {
        method: 'DELETE',
        headers: csrfToken
          ? { 'X-CSRF-Token': csrfToken }
          : {}
      }
    );

    return {
      success: true,
      result
    };
  }
}

/**
 * Default instance.
 */
export const compatibleShare = new CompatibleShare();

/**
 * Convenient standalone functions.
 */
export const shareContent = (options) =>
  compatibleShare.share(options);

export const copyToClipboard = (value) =>
  compatibleShare.copy(value);

export const createSecureShare = (options) =>
  compatibleShare.createSecureShare(options);

export const accessSecureShare = (token) =>
  compatibleShare.accessSecureShare(token);

export const revokeSecureShare = (shareId, csrfToken) =>
  compatibleShare.revokeSecureShare(shareId, csrfToken);

export default compatibleShare;
