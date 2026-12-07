
/**
 * ============================================================
 * MEDORBITS -- SERVICE WORKER
 * File: /service-worker.js
 * Version: 3.0.1
 *
 * Features:
 * - Offline application shell
 * - Versioned static asset caching
 * - Network-first navigation
 * - Stale-while-revalidate static resources
 * - Safe cache cleanup
 * - No caching of API, authentication or payment responses
 * ============================================================
 */

"use strict";

const SW_VERSION = "3.0.1";
const CACHE_PREFIX = "medorbits";
const STATIC_CACHE = `${CACHE_PREFIX}-static-${SW_VERSION}`;
const PAGE_CACHE = `${CACHE_PREFIX}-pages-${SW_VERSION}`;

const OFFLINE_URL = "/offline.html";

const APP_SHELL = [
  "/",
  "/index.html",
  OFFLINE_URL,
  "/manifest.json",
];

const STATIC_EXTENSIONS = /\.(?:css|js|mjs|png|jpg|jpeg|webp|svg|ico|woff2?)$/i;

const NEVER_CACHE_PATHS = [
  /^\/api(?:\/|$)/i,
  /^\/auth(?:\/|$)/i,
  /^\/login(?:\/|$)/i,
  /^\/register(?:\/|$)/i,
  /^\/account(?:\/|$)/i,
  /^\/dashboard(?:\/|$)/i,
  /^\/payment(?:\/|$)/i,
  /^\/checkout(?:\/|$)/i,
  /^\/webhook(?:\/|$)/i,
];

const MAX_PAGE_CACHE_ENTRIES = 30;

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------

function isSameOrigin(url) {
  return url.origin === self.location.origin;
}

function isSensitivePath(pathname) {
  return NEVER_CACHE_PATHS.some((pattern) => pattern.test(pathname));
}

function isCacheableResponse(response) {
  return (
    response &&
    response.ok &&
    response.type === "basic" &&
    response.status === 200 &&
    !response.headers.has("Set-Cookie") &&
    !response.headers.has("Cache-Control") === false
  );
}

function isExplicitlyNonCacheable(response) {
  const cacheControl = response.headers.get("Cache-Control") || "";

  return /\b(?:no-store|private|no-cache)\b/i.test(cacheControl);
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();

  if (keys.length <= maxEntries) {
    return;
  }

  const excess = keys.length - maxEntries;

  await Promise.all(
    keys.slice(0, excess).map((request) => cache.delete(request)),
  );
}

// ------------------------------------------------------------
// Install
// ------------------------------------------------------------

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);

      await Promise.all(
        APP_SHELL.map(async (url) => {
          try {
            const response = await fetch(url, {
              cache: "reload",
              credentials: "same-origin",
            });

            if (
              response.ok &&
              response.type === "basic" &&
              !isExplicitlyNonCacheable(response)
            ) {
              await cache.put(url, response);
            }
          } catch {
            // Individual resources may be unavailable during installation.
          }
        }),
      );

      await self.skipWaiting();
    })(),
  );
});

// ------------------------------------------------------------
// Activate
// ------------------------------------------------------------

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      await Promise.all(
        cacheNames
          .filter(
            (name) =>
              name.startsWith(`${CACHE_PREFIX}-`) &&
              name !== STATIC_CACHE &&
              name !== PAGE_CACHE,
          )
          .map((name) => caches.delete(name)),
      );

      await self.clients.claim();
    })(),
  );
});

// ------------------------------------------------------------
// Network-first navigation
// ------------------------------------------------------------

async function handleNavigation(request) {
  const cache = await caches.open(PAGE_CACHE);

  try {
    const response = await fetch(request);

    if (
      response.ok &&
      response.type === "basic" &&
      !isExplicitlyNonCacheable(response)
    ) {
      await cache.put(request, response.clone());
      await trimCache(PAGE_CACHE, MAX_PAGE_CACHE_ENTRIES);
    }

    return response;
  } catch {
    const cachedPage = await cache.match(request);

    if (cachedPage) {
      return cachedPage;
    }

    const staticCache = await caches.open(STATIC_CACHE);
    const offlinePage = await staticCache.match(OFFLINE_URL);

    if (offlinePage) {
      return offlinePage;
    }

    return new Response(
      "You are offline. Please reconnect to continue using MedOrbits.",
      {
        status: 503,
        statusText: "Service Unavailable",
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      },
    );
  }
}

// ------------------------------------------------------------
// Stale-while-revalidate static assets
// ------------------------------------------------------------

async function handleStaticAsset(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cachedResponse = await cache.match(request);

  const networkUpdate = fetch(request)
    .then(async (response) => {
      if (
        isCacheableResponse(response) &&
        !isExplicitlyNonCacheable(response)
      ) {
        await cache.put(request, response.clone());
      }

      return response;
    })
    .catch(() => null);

  if (cachedResponse) {
    // Refresh in the background while serving the cached copy.
    networkUpdate.catch(() => {});
    return cachedResponse;
  }

  const networkResponse = await networkUpdate;

  if (networkResponse) {
    return networkResponse;
  }

  return new Response("Asset unavailable while offline.", {
    status: 503,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

// ------------------------------------------------------------
// Fetch
// ------------------------------------------------------------

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  if (!isSameOrigin(url)) {
    return;
  }

  if (isSensitivePath(url.pathname)) {
    // Never intercept sensitive application endpoints.
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }

  if (
    request.destination === "document" ||
    request.destination === "iframe"
  ) {
    return;
  }

  if (STATIC_EXTENSIONS.test(url.pathname)) {
    event.respondWith(handleStaticAsset(request));
  }
});

// ------------------------------------------------------------
// Messages
// ------------------------------------------------------------

self.addEventListener("message", (event) => {
  const message = event.data;

  if (!message || typeof message !== "object") {
    return;
  }

  if (message.type === "SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
  }

  if (message.type === "GET_VERSION") {
    event.ports?.[0]?.postMessage({
      type: "VERSION",
      version: SW_VERSION,
    });
  }
});
