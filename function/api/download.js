/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: function/api/download.js
 * Version: 2.0.0
 *
 * Purpose:
 *   Secure resource and document download handler.
 *
 * Runtime:
 *   Node.js 20+
 *
 * Handler contract:
 *   Node.js request/response (Vercel-style).
 *
 * Features:
 *   - GET-only download endpoint.
 *   - Resource identifier validation.
 *   - Backend-controlled resource resolution.
 *   - Private document authorization delegation.
 *   - Bounded upstream timeout.
 *   - Download size enforcement.
 *   - Safe content-type and filename handling.
 *   - No arbitrary URL or filesystem path access.
 *   - Request correlation IDs.
 *
 * Required configuration:
 *   DOWNLOAD_SERVICE_URL
 *
 * Optional configuration:
 *   DOWNLOAD_SERVICE_SECRET
 *   DOWNLOAD_MAX_BYTES
 *   DOWNLOAD_TIMEOUT_MS
 *   ALLOWED_ORIGINS
 *
 * IMPORTANT:
 *   This handler does not access local files or storage directly.
 *   The configured backend must resolve resources, enforce authorization,
 *   and return the requested file as a binary HTTP response.
 * =============================================================================
 */

const CONFIG = Object.freeze({
  MAX_RESOURCE_ID_LENGTH: 160,
  MAX_FILENAME_LENGTH: 180,
  DEFAULT_MAX_BYTES: 20 * 1024 * 1024,
  DEFAULT_TIMEOUT_MS: 15_000,
  MAX_ORIGIN_LENGTH: 2_048,
});

const ALLOWED_CONTENT_TYPES = new Set([
  'application/pdf',
  'application/octet-stream',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const RESPONSE_HEADERS = Object.freeze({
  'Cache-Control': 'private, no-store, max-age=0',
  'Pragma': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-site',
});

class DownloadError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.name = 'DownloadError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/* =============================================================================
 * GENERAL UTILITIES
 * =============================================================================
 */

function env(name, fallback = '') {
  const value = process.env[name];

  return typeof value === 'string' && value.trim()
    ? value.trim()
    : fallback;
}

function positiveInteger(name, fallback) {
  const raw = env(name);

  if (!raw) return fallback;

  const value = Number(raw);

  return Number.isSafeInteger(value) && value > 0
    ? value
    : fallback;
}

function createRequestId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `download-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function setHeader(res, name, value) {
  if (typeof res.setHeader === 'function') {
    res.setHeader(name, value);
  }
}

function sendJson(res, statusCode, payload) {
  setHeader(
    res,
    'Content-Type',
    'application/json; charset=utf-8',
  );

  setHeader(res, 'Cache-Control', 'no-store');
  setHeader(res, 'X-Content-Type-Options', 'nosniff');

  res.statusCode = statusCode;

  if (typeof res.status === 'function') {
    res.status(statusCode);
  }

  if (typeof res.json === 'function') {
    return res.json(payload);
  }

  return res.end(JSON.stringify(payload));
}

function applySecurityHeaders(res) {
  for (const [name, value] of Object.entries(RESPONSE_HEADERS)) {
    setHeader(res, name, value);
  }
}

/* =============================================================================
 * ORIGIN VALIDATION
 * =============================================================================
 */

function getAllowedOrigins() {
  return env('ALLOWED_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isAllowedOrigin(origin) {
  if (!origin) return true;

  if (origin.length > CONFIG.MAX_ORIGIN_LENGTH) {
    return false;
  }

  const configuredOrigins = getAllowedOrigins();

  if (configuredOrigins.length === 0) {
    return false;
  }

  let requestOrigin;

  try {
    requestOrigin = new URL(origin).origin;
  } catch {
    return false;
  }

  return configuredOrigins.some((allowed) => {
    try {
      return new URL(allowed).origin === requestOrigin;
    } catch {
      return false;
    }
  });
}

function applyCors(req, res) {
  const origin = typeof req.headers?.origin === 'string'
    ? req.headers.origin.trim()
    : '';

  if (!origin) return;

  if (!isAllowedOrigin(origin)) {
    throw new DownloadError(
      'This origin is not permitted.',
      403,
      'ORIGIN_NOT_ALLOWED',
    );
  }

  setHeader(res, 'Access-Control-Allow-Origin', origin);
  setHeader(res, 'Vary', 'Origin');
  setHeader(
    res,
    'Access-Control-Allow-Methods',
    'GET, OPTIONS',
  );
  setHeader(
    res,
    'Access-Control-Allow-Headers',
    'Authorization, X-Request-ID',
  );
  setHeader(
    res,
    'Access-Control-Expose-Headers',
    'Content-Disposition, Content-Length, X-Request-ID',
  );
}

/* =============================================================================
 * RESOURCE IDENTIFIER VALIDATION
 * =============================================================================
 */

function getResourceId(req) {
  const value = req.query?.resourceId ?? req.query?.id;

  if (typeof value !== 'string') {
    throw new DownloadError(
      'A resource identifier is required.',
      400,
      'RESOURCE_ID_REQUIRED',
    );
  }

  const resourceId = value.trim();

  if (
    !resourceId ||
    resourceId.length > CONFIG.MAX_RESOURCE_ID_LENGTH ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(resourceId)
  ) {
    throw new DownloadError(
      'The resource identifier is invalid.',
      422,
      'INVALID_RESOURCE_ID',
    );
  }

  return resourceId;
}

/* =============================================================================
 * BACKEND CONFIGURATION
 * =============================================================================
 */

function getDownloadServiceUrl() {
  const configuredUrl = env('DOWNLOAD_SERVICE_URL');

  if (!configuredUrl) {
    throw new DownloadError(
      'Download service is not configured.',
      503,
      'DOWNLOAD_SERVICE_NOT_CONFIGURED',
    );
  }

  let parsed;

  try {
    parsed = new URL(configuredUrl);
  } catch {
    throw new DownloadError(
      'Download service configuration is invalid.',
      503,
      'INVALID_DOWNLOAD_SERVICE_CONFIGURATION',
    );
  }

  if (
    !['https:', 'http:'].includes(parsed.protocol) ||
    (
      process.env.NODE_ENV === 'production' &&
      parsed.protocol !== 'https:'
    ) ||
    parsed.username ||
    parsed.password
  ) {
    throw new DownloadError(
      'Download service configuration is invalid.',
      503,
      'INVALID_DOWNLOAD_SERVICE_CONFIGURATION',
    );
  }

  return parsed;
}

/* =============================================================================
 * CLIENT AUTHENTICATION FORWARDING
 * =============================================================================
 */

function getClientAuthorization(req) {
  const authorization = req.headers?.authorization;

  if (authorization === undefined) {
    return '';
  }

  if (
    typeof authorization !== 'string' ||
    authorization.length > 8_192 ||
    !/^Bearer\s+\S+$/i.test(authorization)
  ) {
    throw new DownloadError(
      'Invalid authorization credentials.',
      401,
      'INVALID_AUTHORIZATION',
    );
  }

  return authorization;
}

/* =============================================================================
 * UPSTREAM REQUEST
 * =============================================================================
 */

function buildBackendUrl(resourceId) {
  const url = getDownloadServiceUrl();

  url.searchParams.set('resourceId', resourceId);

  return url.toString();
}

async function requestDownload(req, resourceId, requestId) {
  const url = buildBackendUrl(resourceId);

  const timeout = positiveInteger(
    'DOWNLOAD_TIMEOUT_MS',
    CONFIG.DEFAULT_TIMEOUT_MS,
  );

  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeout,
  );

  const headers = {
    Accept: '*/*',
    'X-Request-ID': requestId,
  };

  const serviceSecret = env('DOWNLOAD_SERVICE_SECRET');

  if (serviceSecret) {
    headers['X-Service-Authorization'] = serviceSecret;
  }

  const clientAuthorization = getClientAuthorization(req);

  if (clientAuthorization) {
    headers.Authorization = clientAuthorization;
  }

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new DownloadError(
          'The requested resource was not found.',
          404,
          'RESOURCE_NOT_FOUND',
        );
      }

      if (response.status === 401) {
        throw new DownloadError(
          'Authentication is required to access this resource.',
          401,
          'AUTHENTICATION_REQUIRED',
        );
      }

      if (response.status === 403) {
        throw new DownloadError(
          'You do not have permission to download this resource.',
          403,
          'DOWNLOAD_ACCESS_DENIED',
        );
      }

      if (response.status === 429) {
        throw new DownloadError(
          'Too many download requests. Please try again later.',
          429,
          'DOWNLOAD_RATE_LIMITED',
        );
      }

      if (response.status === 503) {
        throw new DownloadError(
          'Download service is temporarily unavailable.',
          503,
          'DOWNLOAD_SERVICE_UNAVAILABLE',
        );
      }

      throw new DownloadError(
        'The requested resource could not be downloaded.',
        502,
        'DOWNLOAD_UPSTREAM_FAILURE',
      );
    }

    const contentType = (
      response.headers.get('content-type') || ''
    ).split(';')[0].trim().toLowerCase();

    if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
      throw new DownloadError(
        'This file type is not supported for download.',
        415,
        'UNSUPPORTED_FILE_TYPE',
      );
    }

    const maximumBytes = positiveInteger(
      'DOWNLOAD_MAX_BYTES',
      CONFIG.DEFAULT_MAX_BYTES,
    );

    const rawLength = response.headers.get('content-length');

    if (rawLength !== null) {
      const contentLength = Number(rawLength);

      if (
        !Number.isSafeInteger(contentLength) ||
        contentLength < 0
      ) {
        throw new DownloadError(
          'The resource has an invalid content length.',
          502,
          'INVALID_UPSTREAM_CONTENT_LENGTH',
        );
      }

      if (contentLength > maximumBytes) {
        throw new DownloadError(
          'The requested file exceeds the download size limit.',
          413,
          'DOWNLOAD_TOO_LARGE',
        );
      }
    }

    if (!response.body) {
      throw new DownloadError(
        'The requested resource is empty.',
        502,
        'EMPTY_DOWNLOAD',
      );
    }

    const buffer = await readLimitedBody(
      response.body,
      maximumBytes,
    );

    const filename = getSafeFilename(
      response.headers.get('content-disposition'),
    );

    return {
      buffer,
      contentType,
      filename,
      size: buffer.length,
    };
  } catch (error) {
    if (error instanceof DownloadError) throw error;

    if (error.name === 'AbortError') {
      throw new DownloadError(
        'Download service timed out.',
        504,
        'DOWNLOAD_TIMEOUT',
      );
    }

    throw new DownloadError(
      'Download service is temporarily unavailable.',
      503,
      'DOWNLOAD_SERVICE_UNAVAILABLE',
    );
  } finally {
    clearTimeout(timer);
  }
}

/* =============================================================================
 * BOUNDED RESPONSE BODY READING
 * =============================================================================
 */

async function readLimitedBody(stream, maximumBytes) {
  const reader = stream.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      totalBytes += value.byteLength;

      if (totalBytes > maximumBytes) {
        await reader.cancel();

        throw new DownloadError(
          'The requested file exceeds the download size limit.',
          413,
          'DOWNLOAD_TOO_LARGE',
        );
      }

      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, totalBytes);
}

/* =============================================================================
 * SAFE FILE NAME
 * =============================================================================
 */

function getSafeFilename(contentDisposition) {
  if (typeof contentDisposition !== 'string') {
    return 'download';
  }

  const encodedMatch = contentDisposition.match(
    /filename\*\s*=\s*UTF-8''([^;]+)/i,
  );

  const ordinaryMatch = contentDisposition.match(
    /filename\s*=\s*"([^"]*)"/i,
  ) || contentDisposition.match(
    /filename\s*=\s*([^;]+)/i,
  );

  let filename = '';

  try {
    if (encodedMatch) {
      filename = decodeURIComponent(encodedMatch[1].trim());
    } else if (ordinaryMatch) {
      filename = ordinaryMatch[1].trim();
    }
  } catch {
    return 'download';
  }

  // Prevent path traversal and header injection.
  filename = filename
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>:"|?*]/g, '')
    .trim();

  if (!filename) return 'download';

  return filename.slice(0, CONFIG.MAX_FILENAME_LENGTH);
}

/* =============================================================================
 * DOWNLOAD RESPONSE
 * =============================================================================
 */

function sendDownload(res, file, requestId) {
  applySecurityHeaders(res);

  setHeader(res, 'Content-Type', file.contentType);
  setHeader(
    res,
    'Content-Disposition',
    `attachment; filename="${file.filename.replace(/["\\]/g, '_')}"`,
  );
  setHeader(res, 'Content-Length', String(file.size));
  setHeader(res, 'X-Request-ID', requestId);

  res.statusCode = 200;

  if (typeof res.status === 'function') {
    res.status(200);
  }

  if (typeof res.send === 'function') {
    return res.send(file.buffer);
  }

  return res.end(file.buffer);
}

/* =============================================================================
 * MAIN HANDLER
 * =============================================================================
 */

export default async function downloadHandler(req, res) {
  const requestId = createRequestId();

  setHeader(res, 'X-Request-ID', requestId);

  try {
    applySecurityHeaders(res);
    applyCors(req, res);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;

      if (typeof res.status === 'function') {
        return res.status(204).end();
      }

      return res.end();
    }

    if (req.method !== 'GET') {
      setHeader(res, 'Allow', 'GET, OPTIONS');

      return sendJson(res, 405, {
        success: false,
        error: 'method_not_allowed',
        message: 'Only GET requests are supported.',
        requestId,
      });
    }

    const resourceId = getResourceId(req);

    const file = await requestDownload(
      req,
      resourceId,
      requestId,
    );

    return sendDownload(res, file, requestId);
  } catch (error) {
    if (error instanceof DownloadError) {
      return sendJson(res, error.statusCode, {
        success: false,
        error: error.code,
        message: error.message,
        requestId,
      });
    }

    // Never log authorization headers, file contents, or personal data.
    console.error('[MedOrbits Download API]', {
      requestId,
      error: error instanceof Error
        ? error.message
        : 'Unknown internal error',
    });

    return sendJson(res, 500, {
      success: false,
      error: 'internal_server_error',
      message: 'An unexpected error occurred. Please try again later.',
      requestId,
    });
  }
}
