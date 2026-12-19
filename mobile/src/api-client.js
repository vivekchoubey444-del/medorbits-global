'use strict';

/**
 * MEDORBITS GLOBAL -- API CLIENT
 *
 * File: /mobile/src/api-client.js
 * Version: 3.2.2
 *
 * Responsibilities:
 * - Centralized HTTP communication.
 * - JSON request and response handling.
 * - Authentication header support.
 * - Query parameter serialization.
 * - Request timeout handling.
 * - AbortSignal support.
 * - Standardized API errors.
 * - Injectable fetch implementation for testing.
 *
 * Security:
 * - Never logs credentials or request bodies.
 * - Does not persist authentication tokens.
 * - Does not bypass backend authorization.
 */

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_CREDENTIALS = 'same-origin';

const DEFAULT_HEADERS = Object.freeze({
  Accept: 'application/json',
});

const HTTP_METHODS = Object.freeze([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);

/**
 * Standardized API error.
 */
export class ApiError extends Error {
  constructor({
    message = 'An API request failed.',
    status = null,
    code = 'API_ERROR',
    details = null,
    response = null,
    cause = undefined,
  } = {}) {
    super(message, cause ? { cause } : undefined);

    this.name = 'ApiError';
    this.status = Number.isInteger(status) ? status : null;
    this.code = typeof code === 'string' ? code : 'API_ERROR';
    this.details = details ?? null;
    this.response = response ?? null;

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ApiError);
    }
  }
}

/**
 * Validate a base URL.
 *
 * Relative URLs are allowed when no base URL is supplied,
 * because browsers can resolve them against the current origin.
 *
 * @param {string} value
 * @returns {string}
 */
function normalizeBaseUrl(value = '') {
  if (typeof value !== 'string') {
    throw new TypeError('baseUrl must be a string.');
  }

  const normalized = value.trim();

  if (!normalized) {
    return '';
  }

  let parsed;

  try {
    parsed = new URL(normalized);
  } catch {
    throw new TypeError('baseUrl must be a valid absolute URL.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new TypeError('baseUrl must use HTTP or HTTPS.');
  }

  if (parsed.username || parsed.password) {
    throw new TypeError('baseUrl must not contain credentials.');
  }

  return normalized.replace(/\/+$/, '');
}

/**
 * Normalize request headers.
 *
 * @param {HeadersInit} headers
 * @returns {Headers}
 */
function createHeaders(headers) {
  try {
    return new Headers(headers);
  } catch {
    throw new TypeError('Invalid request headers.');
  }
}

/**
 * Resolve a request URL.
 *
 * @param {string} path
 * @param {string} baseUrl
 * @param {object} params
 * @returns {string}
 */
function buildUrl(path, baseUrl, params = {}) {
  if (typeof path !== 'string' || !path.trim()) {
    throw new TypeError('Request path must be a non-empty string.');
  }

  const normalizedPath = path.trim();

  let url;

  try {
    if (/^https?:\/\//i.test(normalizedPath)) {
      url = new URL(normalizedPath);
    } else if (baseUrl) {
      url = new URL(
        normalizedPath.replace(/^\/+/, ''),
        `${baseUrl}/`,
      );
    } else {
      url = new URL(normalizedPath, getBrowserBaseUrl());
    }
  } catch {
    throw new TypeError(`Invalid request URL: ${normalizedPath}`);
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new TypeError('Only HTTP and HTTPS request URLs are allowed.');
  }

  if (url.username || url.password) {
    throw new TypeError('Request URLs must not contain credentials.');
  }

  if (
    baseUrl &&
    !/^https?:\/\//i.test(normalizedPath) &&
    url.origin !== new URL(baseUrl).origin
  ) {
    throw new TypeError('Request URL must use the configured API origin.');
  }

  appendQueryParams(url, params);

  return url.href;
}

/**
 * Resolve browser origin for relative requests.
 *
 * @returns {string}
 */
function getBrowserBaseUrl() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.location?.origin
  ) {
    return globalThis.location.origin;
  }

  throw new TypeError(
    'A baseUrl is required outside a browser environment.',
  );
}

/**
 * Append query parameters to a URL.
 *
 * Arrays are serialized as repeated query parameters.
 * Null and undefined values are omitted.
 *
 * @param {URL} url
 * @param {object} params
 */
function appendQueryParams(url, params) {
  if (
    params === null ||
    params === undefined
  ) {
    return;
  }

  if (
    typeof params !== 'object' ||
    Array.isArray(params)
  ) {
    throw new TypeError('params must be an object.');
  }

  for (const [key, value] of Object.entries(params)) {
    if (!key.trim()) {
      continue;
    }

    if (value === null || value === undefined) {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== null && item !== undefined) {
          url.searchParams.append(key, String(item));
        }
      }

      continue;
    }

    if (value instanceof Date) {
      url.searchParams.set(key, value.toISOString());
      continue;
    }

    if (
      typeof value === 'object'
    ) {
      url.searchParams.set(key, JSON.stringify(value));
      continue;
    }

    url.searchParams.set(key, String(value));
  }
}

/**
 * Determine whether a request body is FormData, Blob,
 * URLSearchParams, ArrayBuffer or another native body type.
 *
 * @param {unknown} body
 * @returns {boolean}
 */
function isNativeBody(body) {
  if (body === null || body === undefined) {
    return false;
  }

  return (
    (typeof FormData !== 'undefined' && body instanceof FormData) ||
    (typeof Blob !== 'undefined' && body instanceof Blob) ||
    (typeof URLSearchParams !== 'undefined' &&
      body instanceof URLSearchParams) ||
    (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer) ||
    (typeof ReadableStream !== 'undefined' &&
      body instanceof ReadableStream)
  );
}

/**
 * Prepare request body and headers.
 *
 * @param {unknown} body
 * @param {Headers} headers
 * @returns {unknown}
 */
function prepareBody(body, headers) {
  if (body === undefined || body === null) {
    return undefined;
  }

  if (isNativeBody(body)) {
    if (
      typeof FormData !== 'undefined' &&
      body instanceof FormData
    ) {
      // The browser must set the multipart boundary.
      headers.delete('Content-Type');
    }

    return body;
  }

  if (typeof body === 'string') {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'text/plain;charset=UTF-8');
    }

    return body;
  }

  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  return JSON.stringify(body);
}

/**
 * Parse response body safely.
 *
 * @param {Response} response
 * @returns {Promise<unknown>}
 */
async function parseResponse(response) {
  if (response.status === 204 || response.status === 205) {
    return null;
  }

  if (
    response.headers?.get?.('content-length') === '0'
  ) {
    return null;
  }

  const contentType =
    response.headers?.get?.('content-type') || '';

  try {
    if (contentType.includes('application/json')) {
      return await response.json();
    }

    const text = await response.text();

    if (!text) {
      return null;
    }

    return text;
  } catch {
    return null;
  }
}

/**
 * Extract useful error details from an API response.
 *
 * @param {unknown} payload
 * @param {number|null} status
 * @returns {ApiError}
 */
function createResponseError(payload, status) {
  const data =
    payload && typeof payload === 'object'
      ? payload
      : {};

  const nestedError =
    data.error && typeof data.error === 'object'
      ? data.error
      : {};

  const message =
    nestedError.message ||
    data.message ||
    data.error_description ||
    (typeof data.error === 'string' ? data.error : null) ||
    `Request failed with HTTP status ${status}.`;

  const code =
    nestedError.code ||
    data.code ||
    (typeof data.error === 'string' ? data.error : null) ||
    `HTTP_${status}`;

  return new ApiError({
    message: String(message),
    status,
    code: String(code),
    details:
      nestedError.details ??
      data.details ??
      data.errors ??
      null,
    response: payload,
  });
}

/**
 * Create a combined timeout and caller abort signal.
 *
 * @param {number} timeoutMs
 * @param {AbortSignal|null} externalSignal
 * @returns {{signal: AbortSignal, cleanup: Function}}
 */
function createRequestSignal(timeoutMs, externalSignal) {
  if (typeof AbortController === 'undefined') {
    throw new ApiError({
      message: 'AbortController is not supported in this environment.',
      code: 'ABORT_UNSUPPORTED',
    });
  }

  const controller = new AbortController();

  let timeoutId;
  let abortHandler;

  if (externalSignal?.aborted) {
    controller.abort(externalSignal.reason);
  } else if (externalSignal) {
    abortHandler = () => {
      controller.abort(externalSignal.reason);
    };

    externalSignal.addEventListener('abort', abortHandler, {
      once: true,
    });
  }

  if (timeoutMs > 0 && !controller.signal.aborted) {
    timeoutId = setTimeout(() => {
      controller.abort(
        new DOMException(
          'The API request timed out.',
          'TimeoutError',
        ),
      );
    }, timeoutMs);
  }

  return {
    signal: controller.signal,

    cleanup() {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }

      if (externalSignal && abortHandler) {
        externalSignal.removeEventListener('abort', abortHandler);
      }
    },
  };
}

/**
 * Create a centralized API client.
 *
 * @param {object} [options]
 * @param {string} [options.baseUrl]
 * @param {number} [options.timeoutMs]
 * @param {RequestCredentials} [options.credentials]
 * @param {HeadersInit} [options.headers]
 * @param {Function} [options.fetch]
 * @returns {Readonly<object>}
 */
export function createApiClient(options = {}) {
  const {
    baseUrl = '',
    timeoutMs = DEFAULT_TIMEOUT_MS,
    credentials = DEFAULT_CREDENTIALS,
    headers: defaultHeaders = {},
    fetch: fetchImplementation =
      typeof globalThis.fetch === 'function'
        ? globalThis.fetch.bind(globalThis)
        : null,
  } = options;

  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);

  if (
    !Number.isFinite(timeoutMs) ||
    timeoutMs < 0
  ) {
    throw new RangeError('timeoutMs must be a non-negative number.');
  }

  if (
    !['omit', 'same-origin', 'include'].includes(credentials)
  ) {
    throw new TypeError('Invalid credentials option.');
  }

  if (typeof fetchImplementation !== 'function') {
    throw new TypeError('A valid fetch implementation is required.');
  }

  const sharedHeaders = createHeaders({
    ...DEFAULT_HEADERS,
    ...defaultHeaders,
  });

  /**
   * Execute an HTTP request.
   *
   * @param {string} path
   * @param {object} [requestOptions]
   * @returns {Promise<unknown>}
   */
  async function request(path, requestOptions = {}) {
    const {
      method = 'GET',
      body,
      params,
      headers: requestHeaders = {},
      signal: externalSignal,
      timeoutMs: requestTimeout = timeoutMs,
      credentials: requestCredentials = credentials,
      cache,
    } = requestOptions;

    const normalizedMethod = String(method).toUpperCase();

    if (!HTTP_METHODS.includes(normalizedMethod)) {
      throw new TypeError(
        `Unsupported HTTP method: ${normalizedMethod}`,
      );
    }

    if (
      !Number.isFinite(requestTimeout) ||
      requestTimeout < 0
    ) {
      throw new RangeError(
        'Request timeout must be a non-negative number.',
      );
    }

    if (
      !['omit', 'same-origin', 'include'].includes(requestCredentials)
    ) {
      throw new TypeError('Invalid request credentials option.');
    }

    if (
      externalSignal !== undefined &&
      externalSignal !== null &&
      typeof externalSignal.aborted !== 'boolean'
    ) {
      throw new TypeError('signal must be an AbortSignal.');
    }

    if (
      normalizedMethod === 'GET' ||
      normalizedMethod === 'DELETE'
    ) {
      if (body !== undefined && body !== null) {
        throw new TypeError(
          `${normalizedMethod} requests cannot contain a body.`,
        );
      }
    }

    const url = buildUrl(
      path,
      normalizedBaseUrl,
      params,
    );

    const requestHeadersObject = new Headers(sharedHeaders);

    const additionalHeaders = createHeaders(requestHeaders);

    additionalHeaders.forEach((value, key) => {
      requestHeadersObject.set(key, value);
    });

    const requestBody = prepareBody(
      body,
      requestHeadersObject,
    );

    const requestSignal = createRequestSignal(
      requestTimeout,
      externalSignal,
    );

    try {
      const response = await fetchImplementation(url, {
        method: normalizedMethod,
        headers: requestHeadersObject,
        body: requestBody,
        credentials: requestCredentials,
        signal: requestSignal.signal,
        ...(cache ? { cache } : {}),
      });

      if (!response || typeof response.ok !== 'boolean') {
        throw new ApiError({
          message: 'The server returned an invalid response.',
          code: 'INVALID_RESPONSE',
        });
      }

      const payload = await parseResponse(response);

      if (!response.ok) {
        throw createResponseError(
          payload,
          response.status,
        );
      }

      return payload;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }

      if (requestSignal.signal.aborted) {
        const reason = requestSignal.signal.reason;

        const timedOut =
          reason?.name === 'TimeoutError';

        throw new ApiError({
          message: timedOut
            ? 'The API request timed out.'
            : 'The API request was cancelled.',
          code: timedOut ? 'REQUEST_TIMEOUT' : 'REQUEST_ABORTED',
          cause: error,
        });
      }

      throw new ApiError({
        message: 'Unable to communicate with the server.',
        code: 'NETWORK_ERROR',
        cause: error,
      });
    } finally {
      requestSignal.cleanup();
    }
  }

  /**
   * GET request.
   */
  function get(path, requestOptions = {}) {
    return request(path, {
      ...requestOptions,
      method: 'GET',
    });
  }

  /**
   * POST request.
   */
  function post(path, body, requestOptions = {}) {
    return request(path, {
      ...requestOptions,
      method: 'POST',
      body,
    });
  }

  /**
   * PUT request.
   */
  function put(path, body, requestOptions = {}) {
    return request(path, {
      ...requestOptions,
      method: 'PUT',
      body,
    });
  }

  /**
   * PATCH request.
   */
  function patch(path, body, requestOptions = {}) {
    return request(path, {
      ...requestOptions,
      method: 'PATCH',
      body,
    });
  }

  /**
   * DELETE request.
   */
  function deleteRequest(path, requestOptions = {}) {
    return request(path, {
      ...requestOptions,
      method: 'DELETE',
    });
  }

  /**
   * Return a new client with additional default headers.
   *
   * @param {HeadersInit} headers
   * @returns {object}
   */
  function withHeaders(headers = {}) {
    const combinedHeaders = new Headers(sharedHeaders);
    const additionalHeaders = createHeaders(headers);

    additionalHeaders.forEach((value, key) => {
      combinedHeaders.set(key, value);
    });

    return createApiClient({
      baseUrl: normalizedBaseUrl,
      timeoutMs,
      credentials,
      headers: combinedHeaders,
      fetch: fetchImplementation,
    });
  }

  return Object.freeze({
    request,
    get,
    post,
    put,
    patch,
    delete: deleteRequest,
    withHeaders,
  });
}

/**
 * Create a default MedOrbits API client.
 *
 * The base URL can be overridden by supplying a client configuration.
 */
export const apiClient = createApiClient({
  baseUrl: 'https://medorbits.in/api',
  timeoutMs: DEFAULT_TIMEOUT_MS,
});

export default apiClient;
