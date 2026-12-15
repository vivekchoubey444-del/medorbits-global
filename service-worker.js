/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /service-worker.js
 * Version: 4.1.1
 *
 * Runtime:
 *   Service Worker API
 *   HTTPS or localhost
 *
 * Architecture:
 *   - Versioned cache namespaces
 *   - Offline application shell
 *   - Network-first navigation
 *   - Stale-while-revalidate static assets
 *   - Public-response-only caching
 *   - Cache expiration and entry limits
 *   - Strict same-origin request handling
 *   - Sensitive endpoint exclusions
 *   - Offline fallback
 *   - Controlled service worker activation
 *   - Client update notifications
 *   - Explicit messaging protocol
 *
 * SECURITY:
 *   - GET requests only
 *   - Same-origin requests only
 *   - Explicit Cache-Control: public required
 *   - Rejects private, no-store and no-cache responses
 *   - Rejects responses varying by Cookie or Authorization
 *   - Rejects sensitive URL paths and query parameters
 *   - Never intentionally caches authentication, payment or personal data
 *
 * DEPLOYMENT:
 *   - Update SW_VERSION when changing cache behavior or shell resources.
 *   - Keep APP_SHELL synchronized with deployed public resources.
 *   - Configure public cache headers for eligible resources.
 *   - Offline support does not provide offline authentication or payments.
 * =============================================================================
 */

"use strict";

// =============================================================================
// 01. VERSION AND CACHE GOVERNANCE
// =============================================================================

const SW_VERSION = "4.1.1";

const CACHE_PREFIX = "medorbits";

const STATIC_CACHE = `${CACHE_PREFIX}-static-${SW_VERSION}`;

const PAGE_CACHE = `${CACHE_PREFIX}-pages-${SW_VERSION}`;

const CACHE_NAMES = Object.freeze([
  STATIC_CACHE,
  PAGE_CACHE
]);

const OWNED_CACHE_PATTERN =
  /^medorbits-(?:static|pages)-/;

const OFFLINE_URL = "/offline.html";

const MAX_PAGE_CACHE_ENTRIES = 30;

const MAX_STATIC_CACHE_ENTRIES = 150;

const PAGE_CACHE_MAX_AGE = 24 * 60 * 60 * 1000;

const STATIC_CACHE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;

const FETCH_TIMEOUT_MS = 15000;

// =============================================================================
// 02. APPLICATION SHELL
// =============================================================================

const APP_SHELL = Object.freeze([
  "/",
  "/index.html",
  "/offline.html",
  "/manifest.json"
]);

// =============================================================================
// 03. STATIC RESOURCE POLICY
// =============================================================================

const STATIC_EXTENSIONS =
  /\.(?:css|js|mjs|png|jpg|jpeg|webp|avif|gif|svg|ico|woff|woff2|ttf|otf)$/i;

const STATIC_DESTINATIONS = new Set([
  "style",
  "script",
  "image",
  "font"
]);

// =============================================================================
// 04. SENSITIVE ROUTE EXCLUSIONS
// =============================================================================

const NEVER_CACHE_PATHS = Object.freeze([
  /^\/api(?:\/|$)/i,
  /^\/auth(?:\/|$)/i,
  /^\/login(?:\/|$)/i,
  /^\/logout(?:\/|$)/i,
  /^\/register(?:\/|$)/i,
  /^\/account(?:\/|$)/i,
  /^\/dashboard(?:\/|$)/i,
  /^\/profile(?:\/|$)/i,
  /^\/admin(?:\/|$)/i,
  /^\/payment(?:\/|$)/i,
  /^\/payments(?:\/|$)/i,
  /^\/checkout(?:\/|$)/i,
  /^\/webhook(?:\/|$)/i,
  /^\/webhooks(?:\/|$)/i,
  /^\/subscription(?:\/|$)/i,
  /^\/subscriptions(?:\/|$)/i,
  /^\/application(?:\/|$)/i,
  /^\/applications(?:\/|$)/i,
  /^\/document(?:\/|$)/i,
  /^\/documents(?:\/|$)/i,
  /^\/upload(?:\/|$)/i,
  /^\/uploads(?:\/|$)/i,
  /^\/session(?:\/|$)/i,
  /^\/sessions(?:\/|$)/i,
  /^\/token(?:\/|$)/i,
  /^\/tokens(?:\/|$)/i,
  /^\/password(?:\/|$)/i,
  /^\/reset-password(?:\/|$)/i,
  /^\/verify(?:\/|$)/i,
  /^\/private(?:\/|$)/i,
  /^\/internal(?:\/|$)/i
]);

// =============================================================================
// 05. REQUEST EXCLUSIONS
// =============================================================================

const NEVER_CACHE_HEADERS = Object.freeze([
  "authorization",
  "range",
  "proxy-authorization"
]);

const NEVER_CACHE_QUERY_PARAMETERS = Object.freeze([
  "token",
  "access_token",
  "refresh_token",
  "session",
  "session_id",
  "code",
  "signature",
  "sig",
  "key",
  "password",
  "email",
  "phone",
  "payment_id",
  "order_id",
  "transaction_id",
  "customer_id",
  "user_id",
  "applicant_id"
]);

// =============================================================================
// 06. GENERAL HELPERS
// =============================================================================

function isSameOrigin(url) {
  return url.origin === self.location.origin;
}

function isSensitivePath(pathname) {
  return NEVER_CACHE_PATHS.some((pattern) =>
    pattern.test(pathname)
  );
}

function hasSensitiveQuery(url) {
  return NEVER_CACHE_QUERY_PARAMETERS.some(
    (parameter) => url.searchParams.has(parameter)
  );
}

function hasSensitiveRequestHeaders(request) {
  return NEVER_CACHE_HEADERS.some(
    (header) => request.headers.has(header)
  );
}

function isCacheableRequest(request, url) {
  if (!request || request.method !== "GET") {
    return false;
  }

  if (!url || !isSameOrigin(url)) {
    return false;
  }

  if (isSensitivePath(url.pathname)) {
    return false;
  }

  if (hasSensitiveQuery(url)) {
    return false;
  }

  if (hasSensitiveRequestHeaders(request)) {
    return false;
  }

  if (request.cache === "no-store") {
    return false;
  }

  const requestCacheControl =
    request.headers.get("Cache-Control") || "";

  if (/\b(?:no-store|no-cache)\b/i.test(requestCacheControl)) {
    return false;
  }

  return true;
}

// =============================================================================
// 07. RESPONSE VALIDATION
// =============================================================================

function hasPublicCacheDirective(response) {
  const cacheControl =
    response.headers.get("Cache-Control") || "";

  return /\bpublic\b/i.test(cacheControl);
}

function isExplicitlyNonCacheable(response) {
  if (!response || !response.headers) {
    return true;
  }

  const cacheControl =
    response.headers.get("Cache-Control") || "";

  const pragma =
    response.headers.get("Pragma") || "";

  const vary =
    response.headers.get("Vary") || "";

  const forbiddenCacheControl =
    /\b(?:no-store|private|no-cache)\b/i.test(cacheControl);

  const forbiddenPragma =
    /\bno-cache\b/i.test(pragma);

  const varyValues = vary
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  const forbiddenVary =
    varyValues.includes("*") ||
    varyValues.includes("cookie") ||
    varyValues.includes("authorization");

  return (
    forbiddenCacheControl ||
    forbiddenPragma ||
    forbiddenVary ||
    response.headers.has("Set-Cookie")
  );
}

function isCacheableResponse(response) {
  if (!response) {
    return false;
  }

  if (!response.ok || response.status !== 200) {
    return false;
  }

  if (response.type !== "basic") {
    return false;
  }

  if (isExplicitlyNonCacheable(response)) {
    return false;
  }

  return hasPublicCacheDirective(response);
}

function isCacheablePageResponse(response) {
  if (!isCacheableResponse(response)) {
    return false;
  }

  const contentType =
    response.headers.get("Content-Type") || "";

  return contentType
    .toLowerCase()
    .includes("text/html");
}

// =============================================================================
// 08. FETCH WITH TIMEOUT
// =============================================================================

async function fetchWithTimeout(request) {
  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, FETCH_TIMEOUT_MS);

  try {
    return await fetch(request, {
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
}

// =============================================================================
// 09. CACHE SIZE MANAGEMENT
// =============================================================================

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);

  const requests = await cache.keys();

  if (requests.length <= maxEntries) {
    return;
  }

  const excess = requests.length - maxEntries;

  for (const request of requests.slice(0, excess)) {
    await cache.delete(request);
  }
}

// =============================================================================
// 10. CACHE EXPIRATION
// =============================================================================

async function cleanupExpiredCache(cacheName, maxAge) {
  const cache = await caches.open(cacheName);

  const requests = await cache.keys();

  const now = Date.now();

  for (const request of requests) {
    const response = await cache.match(request);

    if (!response) {
      await cache.delete(request);
      continue;
    }

    const cachedAt = Number(
      response.headers.get("X-MedOrbits-Cached-At") || 0
    );

    if (
      !Number.isFinite(cachedAt) ||
      cachedAt <= 0 ||
      now - cachedAt > maxAge
    ) {
      await cache.delete(request);
    }
  }
}

// =============================================================================
// 11. CACHE RESPONSE METADATA
// =============================================================================

async function addCacheMetadata(response) {
  const headers = new Headers(response.headers);

  headers.set(
    "X-MedOrbits-Cached-At",
    String(Date.now())
  );

  return new Response(response.clone().body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

// =============================================================================
// 12. SAFE CACHE WRITE
// =============================================================================

async function safeCachePut(
  cacheName,
  request,
  response,
  maxEntries
) {
  if (!isCacheableResponse(response)) {
    return false;
  }

  try {
    const cache = await caches.open(cacheName);

    const cachedResponse =
      await addCacheMetadata(response);

    await cache.put(request, cachedResponse);

    await trimCache(cacheName, maxEntries);

    return true;
  } catch {
    // Cache failures must never break normal network requests.
    return false;
  }
}

// =============================================================================
// 13. OFFLINE RESPONSES
// =============================================================================

function createOfflineResponse() {
  return new Response(
    "You are offline. Please reconnect to continue using MedOrbits.",
    {
      status: 503,
      statusText: "Service Unavailable",
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    }
  );
}

async function getOfflinePage() {
  try {
    const cache = await caches.open(STATIC_CACHE);

    const offlineRequest = new Request(
      new URL(OFFLINE_URL, self.location.origin).href
    );

    const cachedPage = await cache.match(offlineRequest);

    return cachedPage || createOfflineResponse();
  } catch {
    return createOfflineResponse();
  }
}

// =============================================================================
// 14. INSTALL EVENT
// =============================================================================

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);

      await Promise.all(
        APP_SHELL.map(async (path) => {
          const url = new URL(
            path,
            self.location.origin
          );

          if (!isSameOrigin(url)) {
            return;
          }

          if (isSensitivePath(url.pathname)) {
            return;
          }

          try {
            const request = new Request(url.href, {
              method: "GET",
              credentials: "same-origin",
              cache: "reload"
            });

            const response = await fetchWithTimeout(request);

            const validResponse =
              path === OFFLINE_URL
                ? isCacheablePageResponse(response)
                : isCacheableResponse(response);

            if (validResponse) {
              await safeCachePut(
                STATIC_CACHE,
                request,
                response,
                MAX_STATIC_CACHE_ENTRIES
              );
            }
          } catch {
            // Continue installing the remaining shell resources.
          }
        })
      );

      await trimCache(
        STATIC_CACHE,
        MAX_STATIC_CACHE_ENTRIES
      );

      // No automatic skipWaiting().
      // Activation is controlled by the application.
    })()
  );
});

// =============================================================================
// 15. ACTIVATE EVENT
// =============================================================================

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      await Promise.all(
        cacheNames
          .filter((name) => {
            return (
              OWNED_CACHE_PATTERN.test(name) &&
              !CACHE_NAMES.includes(name)
            );
          })
          .map((name) => caches.delete(name))
      );

      await Promise.all([
        cleanupExpiredCache(
          STATIC_CACHE,
          STATIC_CACHE_MAX_AGE
        ),
        cleanupExpiredCache(
          PAGE_CACHE,
          PAGE_CACHE_MAX_AGE
        )
      ]);

      await self.clients.claim();

      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true
      });

      for (const client of clients) {
        client.postMessage({
          type: "MEDORBITS_SW_ACTIVATED",
          version: SW_VERSION
        });
      }
    })()
  );
});

// =============================================================================
// 16. NETWORK-FIRST NAVIGATION
// =============================================================================

async function handleNavigation(request) {
  const url = new URL(request.url);

  if (!isCacheableRequest(request, url)) {
    return fetch(request);
  }

  try {
    const response = await fetchWithTimeout(request);

    if (isCacheablePageResponse(response)) {
      await safeCachePut(
        PAGE_CACHE,
        request,
        response.clone(),
        MAX_PAGE_CACHE_ENTRIES
      );
    }

    return response;
  } catch {
    try {
      const cache = await caches.open(PAGE_CACHE);

      const cachedPage = await cache.match(request);

      if (cachedPage) {
        return cachedPage;
      }
    } catch {
      // Continue to offline fallback.
    }

    return getOfflinePage();
  }
}

// =============================================================================
// 17. STALE-WHILE-REVALIDATE STATIC ASSETS
// =============================================================================

function createStaticAssetUpdate(request) {
  return fetchWithTimeout(request)
    .then(async (response) => {
      if (isCacheableResponse(response)) {
        await safeCachePut(
          STATIC_CACHE,
          request,
          response.clone(),
          MAX_STATIC_CACHE_ENTRIES
        );
      }

      return response;
    })
    .catch(() => null);
}

async function handleStaticAsset(request, event) {
  const cache = await caches.open(STATIC_CACHE);

  // Start network refresh immediately.
  const networkUpdate = createStaticAssetUpdate(request);

  // Keep the background refresh alive after returning a cached response.
  event.waitUntil(
    networkUpdate.then(() => undefined)
  );

  const cachedResponse = await cache.match(request);

  if (cachedResponse) {
    return cachedResponse;
  }

  const networkResponse = await networkUpdate;

  if (networkResponse) {
    return networkResponse;
  }

  return new Response(
    "This resource is unavailable while offline.",
    {
      status: 503,
      statusText: "Service Unavailable",
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    }
  );
}

// =============================================================================
// 18. FETCH EVENT
// =============================================================================

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (!request || request.method !== "GET") {
    return;
  }

  let url;

  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (!isSameOrigin(url)) {
    return;
  }

  if (!isCacheableRequest(request, url)) {
    return;
  }

  if (
    request.mode === "navigate" &&
    request.destination !== "iframe"
  ) {
    event.respondWith(
      handleNavigation(request)
    );

    return;
  }

  if (
    request.destination === "document" ||
    request.destination === "iframe"
  ) {
    return;
  }

  if (
    STATIC_DESTINATIONS.has(request.destination) ||
    STATIC_EXTENSIONS.test(url.pathname)
  ) {
    event.respondWith(
      handleStaticAsset(request, event)
    );
  }
});

// =============================================================================
// 19. MESSAGE VALIDATION
// =============================================================================

function isValidMessage(message) {
  return (
    message !== null &&
    typeof message === "object" &&
    !Array.isArray(message) &&
    typeof message.type === "string"
  );
}

// =============================================================================
// 20. MESSAGE EVENT
// =============================================================================

self.addEventListener("message", (event) => {
  const message = event.data;

  if (!isValidMessage(message)) {
    return;
  }

  switch (message.type) {
    case "SKIP_WAITING": {
      event.waitUntil(
        self.skipWaiting()
      );

      break;
    }

    case "GET_VERSION": {
      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({
          type: "VERSION",
          version: SW_VERSION,
          cachePrefix: CACHE_PREFIX
        });
      }

      break;
    }

    case "CLEAR_OWN_CACHES": {
      event.waitUntil(
        (async () => {
          await Promise.all(
            CACHE_NAMES.map((name) =>
              caches.delete(name)
            )
          );

          if (event.ports && event.ports[0]) {
            event.ports[0].postMessage({
              type: "CACHE_CLEARED",
              version: SW_VERSION
            });
          }
        })()
      );

      break;
    }

    default:
      // Unknown messages are ignored.
      break;
  }
});

// =============================================================================
// 21. END OF SERVICE WORKER
// =============================================================================
