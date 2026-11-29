
/* ==========================================================================
   MedOrbits - Root Progressive Web App Service Worker
   File: /service-worker.js

   Version: 2.0.0
   Strategy:
   - Exact allowlist for public navigation pages.
   - Network-first navigation with offline fallback.
   - Cache-first static assets.
   - Conservative response caching.
   - Never intentionally cache private, authenticated, or transactional URLs.

   IMPORTANT:
   Public HTML pages must return Cache-Control: public before they are
   eligible for runtime page caching.

   This service worker does not replace server-side access controls.
   ========================================================================== */

"use strict";

/* --------------------------------------------------------------------------
   1. CACHE CONFIGURATION
   -------------------------------------------------------------------------- */

const CACHE_VERSION = "medorbits-pwa-v2";

const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const PAGE_CACHE = `${CACHE_VERSION}-pages`;
const ASSET_CACHE = `${CACHE_VERSION}-assets`;

const ACTIVE_CACHES = new Set([
  SHELL_CACHE,
  PAGE_CACHE,
  ASSET_CACHE
]);

const OFFLINE_URL = "/offline.html";

/* --------------------------------------------------------------------------
   2. PRECACHE FILES

   Only include files that are intended to be publicly accessible.
   Remove any path that does not exist in the deployed application.
   -------------------------------------------------------------------------- */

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

  "/offline.html",
  "/manifest.json",

  "/assets/pwa/icon-192.png",
  "/assets/pwa/icon-512.png",
  "/assets/pwa/icon-maskable-512.png"
];

/* --------------------------------------------------------------------------
   3. EXACT PUBLIC PAGE ALLOWLIST

   Exact pathname matching prevents an unrelated URL such as
   /private/index.html from being treated as a public page.

   Add new public pages explicitly after verifying their content.
   -------------------------------------------------------------------------- */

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

/* --------------------------------------------------------------------------
   4. NEVER-CACHE URL RULES

   These rules are additional protection. They do not replace the exact
   public page allowlist.
   -------------------------------------------------------------------------- */

const NEVER_CACHE = /\/(?:admin|administrator|account|accounts|api|auth|authentication|login|logout|register|registration|payments?|checkout|billing|upload|uploads|submit|application-status|applications?|password|sessions?|profile|dashboard|student-portal|candidate-portal|employer-portal)(?:\/|\.|$)/i;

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

/* --------------------------------------------------------------------------
   5. URL VALIDATION
   -------------------------------------------------------------------------- */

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
  return NEVER_CACHE.test(pathname);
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
   *
   * Query parameters may contain personal information, search terms,
   * application references, or other user-specific values.
   */
  if (url.search !== "") {
    return false;
  }

  /*
   * Explicit bypass parameter.
   */
  if (url.searchParams.has("nocache")) {
    return false;
  }

  return true;
}

/* --------------------------------------------------------------------------
   6. RESPONSE VALIDATION
   -------------------------------------------------------------------------- */

function isCacheableResponse(response, options = {}) {
  const requirePublic = options.requirePublic === true;

  if (!response || !response.ok) {
    return false;
  }

  if (response.status !== 200) {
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
    } catch (_) {
      return false;
    }
  }

  const headers = response.headers;

  const cacheControl = (
    headers.get("Cache-Control") || ""
  ).toLowerCase();

  const vary = (
    headers.get("Vary") || ""
  ).toLowerCase();

  /*
   * Never cache responses explicitly marked private or no-store.
   */
  if (/\bno-store\b/.test(cacheControl)) {
    return false;
  }

  if (/\bprivate\b/.test(cacheControl)) {
    return false;
  }

  /*
   * Do not cache responses that vary by wildcard, Cookie,
   * or Authorization.
   */
  if (vary.includes("*")) {
    return false;
  }

  const varyHeaders = vary
    .split(",")
    .map(value => value.trim());

  if (
    varyHeaders.includes("cookie") ||
    varyHeaders.includes("authorization")
  ) {
    return false;
  }

  /*
   * A response setting a cookie should not enter the cache.
   */
  if (headers.has("Set-Cookie")) {
    return false;
  }

  /*
   * Public HTML pages require an explicit public cache directive.
   * This prevents accidental caching of personalized HTML.
   */
  if (requirePublic && !/\bpublic\b/.test(cacheControl)) {
    return false;
  }

  return true;
}

/* --------------------------------------------------------------------------
   7. CACHE STORAGE HELPERS
   -------------------------------------------------------------------------- */

async function safeCachePut(cacheName, request, response, options = {}) {
  if (!isCacheableResponse(response, options)) {
    return false;
  }

  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
    return true;
  } catch (error) {
    console.warn("[MedOrbits SW] Cache write failed:", error);
    return false;
  }
}

async function safeCacheMatch(cacheName, request) {
  try {
    const cache = await caches.open(cacheName);
    return await cache.match(request);
  } catch (error) {
    console.warn("[MedOrbits SW] Cache read failed:", error);
    return null;
  }
}

/* --------------------------------------------------------------------------
   8. INSTALL EVENT

   Precache known public resources.

   Installation does not fail merely because an optional page or asset
   is unavailable. The offline page is handled separately.
   -------------------------------------------------------------------------- */

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);

    await Promise.all(
      CORE_URLS.map(async path => {
        try {
          const url = new URL(path, self.location.origin);

          if (!isSameOrigin(url) || isNeverCachePath(url.pathname)) {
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
            /*
             * The offline page is a fixed static fallback.
             * It may be cached without an explicit public directive,
             * but all other response-safety checks still apply.
             */
            await safeCachePut(
              SHELL_CACHE,
              request,
              response,
              { requirePublic: false }
            );

            return;
          }

          const isPage =
            CACHEABLE_PUBLIC_PAGES.has(url.pathname);

          await safeCachePut(
            SHELL_CACHE,
            request,
            response,
            { requirePublic: isPage }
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

/* --------------------------------------------------------------------------
   9. ACTIVATE EVENT

   Remove obsolete MedOrbits PWA caches only.
   Do not delete caches belonging to other applications.
   -------------------------------------------------------------------------- */

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();

    await Promise.all(
      cacheNames
        .filter(name =>
          name.startsWith("medorbits-pwa-") &&
          !ACTIVE_CACHES.has(name)
        )
        .map(name => caches.delete(name))
    );

    await self.clients.claim();

    console.info("[MedOrbits SW] Activated:", CACHE_VERSION);
  })());
});

/* --------------------------------------------------------------------------
   10. OFFLINE FALLBACK
   -------------------------------------------------------------------------- */

async function offlineFallback() {
  const cached = await safeCacheMatch(
    SHELL_CACHE,
    OFFLINE_URL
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

/* --------------------------------------------------------------------------
   11. PAGE STRATEGY

   Network-first:
   - Attempt the live public page.
   - Cache only explicitly public responses.
   - Fall back to a previously cached response when offline.
   - Never fall back to another URL or another page.
   -------------------------------------------------------------------------- */

async function pageStrategy(request) {
  try {
    const response = await fetch(request);

    await safeCachePut(
      PAGE_CACHE,
      request,
      response,
      { requirePublic: true }
    );

    return response;

  } catch (error) {
    console.warn(
      "[MedOrbits SW] Navigation network request failed:",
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

/* --------------------------------------------------------------------------
   12. ASSET STRATEGY

   Cache-first for same-origin static assets.

   Assets must still pass response validation before being cached.
   -------------------------------------------------------------------------- */

async function assetStrategy(request) {
  const cached = await safeCacheMatch(
    ASSET_CACHE,
    request
  );

  if (cached) {
    return cached;
  }

  try {
    const response = await fetch(request);

    await safeCachePut(
      ASSET_CACHE,
      request,
      response,
      { requirePublic: false }
    );

    return response;

  } catch (error) {
    console.warn(
      "[MedOrbits SW] Asset request failed:",
      error
    );

    return new Response("", {
      status: 504,
      statusText: "Gateway Timeout",
      headers: {
        "Cache-Control": "no-store"
      }
    });
  }
}

/* --------------------------------------------------------------------------
   13. FETCH EVENT
   -------------------------------------------------------------------------- */

self.addEventListener("fetch", event => {
  const request = event.request;

  /*
   * Never intercept non-GET requests.
   * POST, PUT, PATCH, DELETE and other methods go directly to the network.
   */
  if (request.method !== "GET") {
    return;
  }

  let url;

  try {
    url = new URL(request.url);
  } catch (_) {
    return;
  }

  if (!isAllowedRequest(request, url)) {
    return;
  }

  /*
   * Navigation requests:
   * Only exact allowlisted public paths are eligible.
   */
  if (
    request.mode === "navigate" ||
    request.destination === "document"
  ) {
    if (!CACHEABLE_PUBLIC_PAGES.has(url.pathname)) {
      return;
    }

    event.respondWith(pageStrategy(request));
    return;
  }

  /*
   * Static resources:
   * Do not cache API, account, or transactional paths.
   */
  const isStaticDestination = [
    "style",
    "script",
    "image",
    "font"
  ].includes(request.destination);

  const isStaticExtension =
    /\.(?:css|js|mjs|png|jpe?g|webp|svg|ico|woff2?|ttf|otf)$/i
      .test(url.pathname);

  if (isStaticDestination || isStaticExtension) {
    event.respondWith(assetStrategy(request));
  }
});

/* --------------------------------------------------------------------------
   14. MESSAGE EVENT

   Allows an application page to request activation of a waiting worker.
   The page must explicitly send the SKIP_WAITING message.
   -------------------------------------------------------------------------- */

self.addEventListener("message", event => {
  if (!event.data || typeof event.data !== "object") {
    return;
  }

  if (event.data.type === "SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
  }
});

/* --------------------------------------------------------------------------
   END OF MEDORBITs SERVICE WORKER
   -------------------------------------------------------------------------- */
