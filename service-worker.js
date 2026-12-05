
/* ==========================================================================
 * MEDORBITS - ROOT PROGRESSIVE WEB APP SERVICE WORKER
 * File: /service-worker.js
 * Version: 3.0.0
 *
 * Runtime: Browser Service Worker API
 *
 * Strategies:
 *   - Exact allowlist for public navigation.
 *   - Network-first navigation with offline fallback.
 *   - Cache-first static assets.
 *   - Strict same-origin restrictions.
 *   - Conservative response caching.
 *   - Runtime cache size limits.
 *   - Automatic obsolete cache cleanup.
 *
 * SECURITY:
 *   - Never intentionally cache private or authenticated resources.
 *   - Never cache requests carrying Authorization or Cookie headers.
 *   - Never cache transactional or personalized URLs.
 *   - Never treat service-worker caching as access control.
 * ========================================================================== */

"use strict";

/* ==========================================================================
 * 01. CACHE CONFIGURATION
 * ========================================================================== */

const CACHE_VERSION = "medorbits-pwa-v3";

const CACHE_PREFIX = "medorbits-pwa-";

const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const PAGE_CACHE = `${CACHE_VERSION}-pages`;
const ASSET_CACHE = `${CACHE_VERSION}-assets`;

const ACTIVE_CACHES = new Set([
  SHELL_CACHE,
  PAGE_CACHE,
  ASSET_CACHE
]);

const OFFLINE_URL = "/offline.html";

const MAX_PAGE_CACHE_ENTRIES = 40;
const MAX_ASSET_CACHE_ENTRIES = 150;

const NETWORK_TIMEOUT_MS = 8000;

/* ==========================================================================
 * 02. PRECACHE RESOURCES
 * ========================================================================== */

const CORE_URLS = [
  "/",
  "/index.html",

  "/education/",
  "/education/index.html",
  "/education/courses.html",
  "/education/admissions.html",
  "/education/colleges.html",
  "/education/universities.html",
  "/education/study-in-india.html",
  "/education/scholarships.html",
  "/education/fees.html",
  "/education/entrance-exams.html",
  "/education/eligibility.html",

  OFFLINE_URL,
  "/manifest.json",

  "/assets/pwa/icon-192.png",
  "/assets/pwa/icon-512.png",
  "/assets/pwa/icon-maskable-512.png"
];

/* ==========================================================================
 * 03. EXACT PUBLIC PAGE ALLOWLIST
 * ========================================================================== */

const CACHEABLE_PUBLIC_PAGES = new Set([
  "/",
  "/index.html",

  "/about.html",
  "/contact.html",
  "/courses.html",
  "/colleges.html",
  "/universities.html",
  "/scholarships.html",
  "/fees.html",
  "/admissions.html",
  "/study-in-india.html",
  "/careers.html",
  "/jobs.html",

  "/education/",
  "/education/index.html",
  "/education/courses.html",
  "/education/admissions.html",
  "/education/colleges.html",
  "/education/universities.html",
  "/education/study-in-india.html",
  "/education/scholarships.html",
  "/education/fees.html",
  "/education/entrance-exams.html",
  "/education/eligibility.html",
  "/education/compare.html"
]);

/* ==========================================================================
 * 04. NEVER-CACHE RULES
 * ========================================================================== */

const NEVER_CACHE_PATH = /\/(?:admin|administrator|account|accounts|api|auth|authentication|login|logout|register|registration|payments?|checkout|billing|upload|uploads|submit|application-status|applications?|password|sessions?|profile|dashboard|student-portal|candidate-portal|employer-portal|user|users|private|internal|webhooks?)(?:\/|\.|$)/i;

const SENSITIVE_QUERY_PARAMETERS = new Set([
  "token",
  "access_token",
  "refresh_token",
  "id_token",
  "auth",
  "authorization",
  "session",
  "sessionid",
  "session_id",
  "code",
  "state",
  "key",
  "api_key",
  "apikey",
  "password",
  "signature",
  "sig",
  "credential",
  "credentials",
  "email",
  "phone",
  "mobile",
  "application_id",
  "student_id",
  "user_id",
  "transaction_id"
]);

const PRIVATE_REQUEST_HEADERS = [
  "authorization",
  "cookie"
];

/* ==========================================================================
 * 05. URL AND REQUEST VALIDATION
 * ========================================================================== */

function isSameOrigin(url) {
  return url.origin === self.location.origin;
}

function hasSensitiveQuery(url) {
  for (const key of url.searchParams.keys()) {
    if (SENSITIVE_QUERY_PARAMETERS.has(key.toLowerCase())) {
      return true;
    }
  }

  return false;
}

function isNeverCachePath(pathname) {
  return NEVER_CACHE_PATH.test(pathname);
}

function hasPrivateRequestHeaders(request) {
  return PRIVATE_REQUEST_HEADERS.some(header =>
    request.headers.has(header)
  );
}

function isAllowedRequest(request, url) {
  if (request.method !== "GET") {
    return false;
  }

  if (!isSameOrigin(url)) {
    return false;
  }

  if (url.username || url.password) {
    return false;
  }

  if (isNeverCachePath(url.pathname)) {
    return false;
  }

  if (hasSensitiveQuery(url)) {
    return false;
  }

  /*
   * Do not cache arbitrary query-string URLs.
   */
  if (url.search !== "") {
    return false;
  }

  if (hasPrivateRequestHeaders(request)) {
    return false;
  }

  /*
   * Explicit cache bypass.
   */
  if (url.searchParams.has("nocache")) {
    return false;
  }

  /*
   * Avoid requests explicitly marked as no-store/no-cache.
   */
  const requestCacheControl =
    request.headers.get("Cache-Control") || "";

  if (
    /\bno-store\b/i.test(requestCacheControl) ||
    /\bno-cache\b/i.test(requestCacheControl)
  ) {
    return false;
  }

  return true;
}

/* ==========================================================================
 * 06. RESPONSE VALIDATION
 * ========================================================================== */

function isCacheableResponse(response, options = {}) {
  if (!response) {
    return false;
  }

  if (!response.ok || response.status !== 200) {
    return false;
  }

  if (response.type !== "basic") {
    return false;
  }

  if (response.redirected) {
    return false;
  }

  const responseURL = response.url;

  if (responseURL) {
    try {
      const parsed = new URL(responseURL);

      if (!isSameOrigin(parsed)) {
        return false;
      }

      if (isNeverCachePath(parsed.pathname)) {
        return false;
      }
    } catch {
      return false;
    }
  }

  const headers = response.headers;

  const cacheControl =
    headers.get("Cache-Control") || "";

  const normalizedCacheControl = cacheControl.toLowerCase();

  const vary = (
    headers.get("Vary") || ""
  ).toLowerCase();

  if (
    /\bno-store\b/.test(normalizedCacheControl) ||
    /\bprivate\b/.test(normalizedCacheControl) ||
    /\bno-cache\b/.test(normalizedCacheControl)
  ) {
    return false;
  }

  if (
    vary.includes("*") ||
    vary.split(",").some(value =>
      ["cookie", "authorization"].includes(value.trim())
    )
  ) {
    return false;
  }

  /*
   * Set-Cookie responses are never eligible.
   */
  if (headers.has("Set-Cookie")) {
    return false;
  }

  /*
   * Public HTML requires an explicit public directive.
   */
  if (options.requirePublic === true) {
    if (!/\bpublic\b/.test(normalizedCacheControl)) {
      return false;
    }

    const contentType =
      headers.get("Content-Type") || "";

    if (!contentType.toLowerCase().includes("text/html")) {
      return false;
    }
  }

  /*
   * Static resources must have an appropriate content type.
   */
  if (options.requireStatic === true) {
    const contentType =
      headers.get("Content-Type") || "";

    const allowedTypes = [
      "text/css",
      "javascript",
      "application/javascript",
      "image/",
      "font/",
      "application/font-woff",
      "application/json"
    ];

    if (
      !allowedTypes.some(type =>
        contentType.toLowerCase().includes(type)
      )
    ) {
      return false;
    }
  }

  return true;
}

/* ==========================================================================
 * 07. CACHE STORAGE HELPERS
 * ========================================================================== */

async function safeCachePut(
  cacheName,
  request,
  response,
  options = {}
) {
  if (!isCacheableResponse(response, options)) {
    return false;
  }

  try {
    const cache = await caches.open(cacheName);

    await cache.put(
      request,
      response.clone()
    );

    await trimCache(
      cacheName,
      options.maxEntries || MAX_ASSET_CACHE_ENTRIES
    );

    return true;

  } catch (error) {
    console.warn(
      "[MedOrbits SW] Cache write failed:",
      error
    );

    return false;
  }
}

async function safeCacheMatch(cacheName, request) {
  try {
    const cache = await caches.open(cacheName);

    return await cache.match(request);

  } catch (error) {
    console.warn(
      "[MedOrbits SW] Cache read failed:",
      error
    );

    return null;
  }
}

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);

    const keys = await cache.keys();

    if (keys.length <= maxEntries) {
      return;
    }

    const excess = keys.length - maxEntries;

    await Promise.all(
      keys.slice(0, excess).map(key =>
        cache.delete(key)
      )
    );

  } catch (error) {
    console.warn(
      "[MedOrbits SW] Cache cleanup failed:",
      error
    );
  }
}

/* ==========================================================================
 * 08. NETWORK TIMEOUT
 * ========================================================================== */

async function fetchWithTimeout(request) {
  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    NETWORK_TIMEOUT_MS
  );

  try {
    return await fetch(
      new Request(request, {
        signal: controller.signal
      })
    );

  } finally {
    clearTimeout(timeout);
  }
}

/* ==========================================================================
 * 09. INSTALL EVENT
 * ========================================================================== */

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);

    await Promise.all(
      CORE_URLS.map(async path => {
        try {
          const url = new URL(
            path,
            self.location.origin
          );

          if (
            !isSameOrigin(url) ||
            isNeverCachePath(url.pathname)
          ) {
            return;
          }

          const request = new Request(url.href, {
            method: "GET",
            credentials: "same-origin",
            cache: "reload",
            redirect: "error"
          });

          const response = await fetch(request);

          if (path === OFFLINE_URL) {
            await safeCachePut(
              SHELL_CACHE,
              request,
              response,
              {
                maxEntries: MAX_ASSET_CACHE_ENTRIES
              }
            );

            return;
          }

          const isPublicPage =
            CACHEABLE_PUBLIC_PAGES.has(url.pathname);

          await safeCachePut(
            SHELL_CACHE,
            request,
            response,
            {
              requirePublic: isPublicPage,
              requireStatic: !isPublicPage,
              maxEntries: MAX_ASSET_CACHE_ENTRIES
            }
          );

        } catch (error) {
          console.warn(
            `[MedOrbits SW] Precache skipped: ${path}`,
            error
          );
        }
      })
    );

    await self.skipWaiting();

  })());
});

/* ==========================================================================
 * 10. ACTIVATE EVENT
 * ========================================================================== */

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    try {
      const cacheNames = await caches.keys();

      await Promise.all(
        cacheNames
          .filter(name =>
            name.startsWith(CACHE_PREFIX) &&
            !ACTIVE_CACHES.has(name)
          )
          .map(name => caches.delete(name))
      );

      await self.clients.claim();

      console.info(
        "[MedOrbits SW] Activated:",
        CACHE_VERSION
      );

    } catch (error) {
      console.error(
        "[MedOrbits SW] Activation failed:",
        error
      );

      throw error;
    }
  })());
});

/* ==========================================================================
 * 11. OFFLINE FALLBACK
 * ========================================================================== */

async function offlineFallback() {
  const cached = await safeCacheMatch(
    SHELL_CACHE,
    new Request(
      new URL(OFFLINE_URL, self.location.origin)
    )
  );

  if (cached) {
    return cached;
  }

  return new Response(
    [
      "<!doctype html>",
      '<html lang="en">',
      "<head>",
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width,initial-scale=1">',
      "<title>MedOrbits - Offline</title>",
      "</head>",
      "<body>",
      "<main>",
      "<h1>You are currently offline</h1>",
      "<p>Please reconnect to the internet and try again.</p>",
      '<a href="/">Return to MedOrbits</a>',
      "</main>",
      "</body>",
      "</html>"
    ].join(""),
    {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store"
      }
    }
  );
}

/* ==========================================================================
 * 12. PAGE STRATEGY
 * ========================================================================== */

async function pageStrategy(request) {
  try {
    const response = await fetchWithTimeout(request);

    await safeCachePut(
      PAGE_CACHE,
      request,
      response,
      {
        requirePublic: true,
        maxEntries: MAX_PAGE_CACHE_ENTRIES
      }
    );

    /*
     * Return the network response even when it is not cacheable.
     */
    return response;

  } catch (error) {
    console.warn(
      "[MedOrbits SW] Navigation network failed:",
      error
    );

    const cachedPage = await safeCacheMatch(
      PAGE_CACHE,
      request
    );

    if (cachedPage) {
      return cachedPage;
    }

    const cachedShell = await safeCacheMatch(
      SHELL_CACHE,
      request
    );

    if (cachedShell) {
      return cachedShell;
    }

    return offlineFallback();
  }
}

/* ==========================================================================
 * 13. STATIC ASSET STRATEGY
 * ========================================================================== */

async function assetStrategy(request) {
  const cached = await safeCacheMatch(
    ASSET_CACHE,
    request
  );

  if (cached) {
    return cached;
  }

  try {
    const response = await fetchWithTimeout(request);

    await safeCachePut(
      ASSET_CACHE,
      request,
      response,
      {
        requireStatic: true,
        maxEntries: MAX_ASSET_CACHE_ENTRIES
      }
    );

    return response;

  } catch (error) {
    console.warn(
      "[MedOrbits SW] Asset network failed:",
      error
    );

    /*
     * Do not fabricate a successful asset response.
     */
    return new Response(null, {
      status: 504,
      statusText: "Gateway Timeout",
      headers: {
        "Cache-Control": "no-store"
      }
    });
  }
}

/* ==========================================================================
 * 14. FETCH EVENT
 * ========================================================================== */

self.addEventListener("fetch", event => {
  const request = event.request;

  if (request.method !== "GET") {
    return;
  }

  let url;

  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (!isAllowedRequest(request, url)) {
    return;
  }

  /*
   * Navigation: exact public-page allowlist only.
   */
  if (
    request.mode === "navigate" ||
    request.destination === "document"
  ) {
    if (!CACHEABLE_PUBLIC_PAGES.has(url.pathname)) {
      return;
    }

    event.respondWith(
      pageStrategy(request)
    );

    return;
  }

  /*
   * Static resources only.
   */
  const staticDestinations = new Set([
    "style",
    "script",
    "image",
    "font"
  ]);

  const isStaticDestination =
    staticDestinations.has(request.destination);

  const isStaticExtension =
    /\.(?:css|js|mjs|png|jpe?g|webp|svg|ico|woff2?|ttf|otf)$/i
      .test(url.pathname);

  if (
    isStaticDestination ||
    isStaticExtension
  ) {
    event.respondWith(
      assetStrategy(request)
    );
  }
});

/* ==========================================================================
 * 15. MESSAGE EVENT
 * ========================================================================== */

self.addEventListener("message", event => {
  const data = event.data;

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    return;
  }

  if (data.type === "SKIP_WAITING") {
    event.waitUntil(
      self.skipWaiting()
    );
  }

  if (data.type === "CLEAR_RUNTIME_CACHES") {
    event.waitUntil((async () => {
      await Promise.all([
        caches.delete(PAGE_CACHE),
        caches.delete(ASSET_CACHE)
      ]);

      console.info(
        "[MedOrbits SW] Runtime caches cleared."
      );
    })());
  }
});

/* ==========================================================================
 * 16. SERVICE WORKER ERROR HANDLING
 * ========================================================================== */

self.addEventListener("error", event => {
  console.error(
    "[MedOrbits SW] Runtime error:",
    event.message || "Unknown service-worker error"
  );
});

self.addEventListener("unhandledrejection", event => {
  console.error(
    "[MedOrbits SW] Unhandled promise rejection:",
    event.reason || "Unknown rejection"
  );
});

/* ==========================================================================
 * END OF MEDORBITS SERVICE WORKER
 * ========================================================================== */
