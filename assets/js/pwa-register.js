/**
 * =============================================================================
 * MEDORBITS PROGRESSIVE WEB APP
 * File: /assets/js/pwa-register.js
 * Version: 4.1.0
 *
 * Runtime:
 *   Browser JavaScript
 *   Service Worker API
 *   HTTPS or localhost
 *
 * Features:
 *   - Secure-context verification
 *   - Exact service worker URL validation
 *   - Root-scope registration
 *   - Duplicate initialization protection
 *   - Registration promise protection
 *   - Service worker update detection
 *   - Existing waiting worker detection
 *   - Manual update activation
 *   - Controller change notifications
 *   - Visibility-aware periodic update checks
 *   - Overlapping update check prevention
 *   - Page lifecycle handling
 *   - Custom application events
 *   - Graceful error handling
 *
 * Requirements:
 *   - /service-worker.js
 *   - HTTPS or localhost
 *
 * Service worker message contract:
 *   { type: "SKIP_WAITING" }
 *
 * Application events:
 *   medorbits:pwa-ready
 *   medorbits:pwa-installed
 *   medorbits:pwa-update-available
 *   medorbits:pwa-update-activation-requested
 *   medorbits:pwa-controller-changed
 *   medorbits:pwa-registration-success
 *   medorbits:pwa-registration-error
 *   medorbits:pwa-initialization-error
 *
 * IMPORTANT:
 *   Update activation must be initiated by an explicit user action.
 *   The application should decide whether to reload after controllerchange.
 * =============================================================================
 */

(() => {
  "use strict";

  // ===========================================================================
  // 01. CONFIGURATION
  // ===========================================================================

  const CONFIG = Object.freeze({
    serviceWorkerUrl: "/service-worker.js",
    scope: "/",
    updateViaCache: "none",

    updateInterval: 60 * 60 * 1000,

    logPrefix: "[MedOrbits PWA]",

    globalKey: "__MEDORBITS_PWA__",

    publicApiKey: "MedOrbitsPWA",

    eventPrefix: "medorbits:",

    allowedLocalhost: [
      "localhost",
      "127.0.0.1",
      "::1",
      "[::1]"
    ]
  });

  // ===========================================================================
  // 02. DUPLICATE INITIALIZATION PROTECTION
  // ===========================================================================

  if (
    Object.prototype.hasOwnProperty.call(
      window,
      CONFIG.globalKey
    )
  ) {
    return;
  }

  // Publish an immutable initialization sentinel.
  // Internal mutable state remains private to this closure.

  try {
    Object.defineProperty(window, CONFIG.globalKey, {
      value: true,
      writable: false,
      configurable: false,
      enumerable: false
    });
  } catch {
    return;
  }

  // ===========================================================================
  // 03. INTERNAL STATE
  // ===========================================================================

  const state = {
    initialized: false,

    initializationPromise: null,

    registration: null,

    registrationPromise: null,

    updateAvailable: false,

    controllerChanged: false,

    updateCheckInProgress: false,

    updateTimer: null,

    controllerListenerAttached: false,

    registrationListenerAttached: false,

    pageHidden: false,

    disposed: false
  };

  // ===========================================================================
  // 04. LOGGING
  // ===========================================================================

  function log(...args) {
    console.info(CONFIG.logPrefix, ...args);
  }

  function warn(...args) {
    console.warn(CONFIG.logPrefix, ...args);
  }

  function reportError(...args) {
    console.error(CONFIG.logPrefix, ...args);
  }

  // ===========================================================================
  // 05. BROWSER SUPPORT
  // ===========================================================================

  function isSupported() {
    return (
      "serviceWorker" in navigator &&
      typeof navigator.serviceWorker.register === "function" &&
      typeof navigator.serviceWorker.getRegistration === "function"
    );
  }

  function isSecureEnvironment() {
    const hostname = window.location.hostname;

    const isLocalDevelopment =
      CONFIG.allowedLocalhost.includes(hostname);

    return (
      window.isSecureContext === true ||
      isLocalDevelopment
    );
  }

  // ===========================================================================
  // 06. URL VALIDATION
  // ===========================================================================

  function isValidServiceWorkerConfiguration() {
    try {
      const workerUrl = new URL(
        CONFIG.serviceWorkerUrl,
        window.location.origin
      );

      const scopeUrl = new URL(
        CONFIG.scope,
        window.location.origin
      );

      if (workerUrl.origin !== window.location.origin) {
        warn("Service worker must use the current origin.");
        return false;
      }

      if (scopeUrl.origin !== window.location.origin) {
        warn("Service worker scope must use the current origin.");
        return false;
      }

      if (workerUrl.pathname !== "/service-worker.js") {
        warn("Unexpected service worker script path.");
        return false;
      }

      if (workerUrl.search || workerUrl.hash) {
        warn("Service worker URL cannot contain a query or fragment.");
        return false;
      }

      if (scopeUrl.pathname !== "/") {
        warn("MedOrbits requires the root service worker scope.");
        return false;
      }

      if (scopeUrl.search || scopeUrl.hash) {
        warn("Service worker scope cannot contain a query or fragment.");
        return false;
      }

      if (
        !["none", "imports", "all"].includes(
          CONFIG.updateViaCache
        )
      ) {
        warn("Invalid updateViaCache configuration.");
        return false;
      }

      return true;

    } catch (error) {
      reportError(
        "Invalid service worker configuration:",
        error
      );

      return false;
    }
  }

  // ===========================================================================
  // 07. CUSTOM APPLICATION EVENTS
  // ===========================================================================

  function dispatch(name, detail = {}) {
    try {
      window.dispatchEvent(
        new CustomEvent(
          `${CONFIG.eventPrefix}${name}`,
          {
            detail
          }
        )
      );
    } catch (error) {
      warn(
        "Could not dispatch application event:",
        name,
        error
      );
    }
  }

  // ===========================================================================
  // 08. UPDATE AVAILABILITY
  // ===========================================================================

  function markUpdateAvailable(
    registration,
    worker = null
  ) {
    if (state.updateAvailable) {
      return;
    }

    state.updateAvailable = true;

    log("A new application version is available.");

    dispatch("pwa-update-available", {
      registration,
      worker
    });
  }

  function clearUpdateAvailable() {
    state.updateAvailable = false;
  }

  // ===========================================================================
  // 09. INSTALLING WORKER MONITORING
  // ===========================================================================

  function inspectInstallingWorker(registration) {
    const worker = registration.installing;

    if (!worker) {
      return;
    }

    if (worker.__medorbitsPwaMonitoringAttached) {
      return;
    }

    try {
      Object.defineProperty(
        worker,
        "__medorbitsPwaMonitoringAttached",
        {
          value: true,
          configurable: false
        }
      );
    } catch {
      // The worker may not allow custom properties.
      // Monitoring remains safe even if duplicate listeners occur.
    }

    log("New service worker installing.");

    worker.addEventListener("statechange", () => {
      switch (worker.state) {
        case "installed": {
          if (navigator.serviceWorker.controller) {
            markUpdateAvailable(
              registration,
              worker
            );
          } else {
            log("Initial service worker installation completed.");

            dispatch("pwa-installed", {
              registration,
              worker
            });
          }

          break;
        }

        case "activated": {
          log("Service worker activated.");
          break;
        }

        case "redundant": {
          warn("Installing service worker became redundant.");
          break;
        }

        default:
          break;
      }
    });
  }

  // ===========================================================================
  // 10. WAITING WORKER DETECTION
  // ===========================================================================

  function inspectWaitingWorker(registration) {
    if (
      registration.waiting &&
      navigator.serviceWorker.controller
    ) {
      markUpdateAvailable(
        registration,
        registration.waiting
      );
    }
  }

  // ===========================================================================
  // 11. REGISTRATION MONITORING
  // ===========================================================================

  function monitorRegistration(registration) {
    if (state.registrationListenerAttached) {
      return;
    }

    state.registrationListenerAttached = true;

    registration.addEventListener(
      "updatefound",
      () => {
        inspectInstallingWorker(registration);
      }
    );

    // Detect an update that was already waiting.
    inspectWaitingWorker(registration);

    // Detect a worker already installing.
    inspectInstallingWorker(registration);
  }

  // ===========================================================================
  // 12. CONTROLLER CHANGE MONITORING
  // ===========================================================================

  function monitorController() {
    if (state.controllerListenerAttached) {
      return;
    }

    state.controllerListenerAttached = true;

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => {
        state.controllerChanged = true;

        clearUpdateAvailable();

        log("Service worker controller changed.");

        dispatch("pwa-controller-changed", {
          registration: state.registration,
          controller: navigator.serviceWorker.controller
        });
      }
    );
  }

  // ===========================================================================
  // 13. SERVICE WORKER REGISTRATION
  // ===========================================================================

  async function register() {
    if (state.registration) {
      return state.registration;
    }

    if (state.registrationPromise) {
      return state.registrationPromise;
    }

    if (!isSupported()) {
      warn("Service workers are not supported.");
      return null;
    }

    if (!isSecureEnvironment()) {
      warn("HTTPS is required for service worker registration.");
      return null;
    }

    if (!isValidServiceWorkerConfiguration()) {
      warn("Registration skipped because configuration is invalid.");
      return null;
    }

    state.registrationPromise = (async () => {
      try {
        const registration =
          await navigator.serviceWorker.register(
            CONFIG.serviceWorkerUrl,
            {
              scope: CONFIG.scope,
              updateViaCache: CONFIG.updateViaCache
            }
          );

        state.registration = registration;

        monitorRegistration(registration);

        log(
          "Registration successful:",
          registration.scope
        );

        if (registration.active) {
          log(
            "Active worker state:",
            registration.active.state
          );
        }

        inspectWaitingWorker(registration);

        dispatch("pwa-registration-success", {
          registration
        });

        return registration;

      } catch (error) {
        reportError(
          "Registration failed:",
          error
        );

        dispatch("pwa-registration-error", {
          message:
            error?.message ||
            "Service worker registration failed."
        });

        return null;

      } finally {
        state.registrationPromise = null;
      }
    })();

    return state.registrationPromise;
  }

  // ===========================================================================
  // 14. UPDATE CHECKS
  // ===========================================================================

  async function checkForUpdates() {
    const registration = state.registration;

    if (!registration) {
      return false;
    }

    if (state.updateCheckInProgress) {
      return false;
    }

    if (state.disposed || state.pageHidden) {
      return false;
    }

    if (document.visibilityState !== "visible") {
      return false;
    }

    if (!navigator.onLine) {
      return false;
    }

    state.updateCheckInProgress = true;

    try {
      await registration.update();

      inspectWaitingWorker(registration);

      log("Update check completed.");

      return true;

    } catch (error) {
      warn("Update check failed:", error);
      return false;

    } finally {
      state.updateCheckInProgress = false;
    }
  }

  // ===========================================================================
  // 15. PERIODIC UPDATE CHECKS
  // ===========================================================================

  function stopUpdateChecks() {
    if (state.updateTimer !== null) {
      window.clearInterval(state.updateTimer);

      state.updateTimer = null;
    }
  }

  function startUpdateChecks() {
    if (
      state.updateTimer !== null ||
      state.disposed
    ) {
      return;
    }

    state.updateTimer = window.setInterval(() => {
      if (
        !state.pageHidden &&
        document.visibilityState === "visible"
      ) {
        checkForUpdates();
      }
    }, CONFIG.updateInterval);
  }

  // ===========================================================================
  // 16. MANUAL UPDATE ACTIVATION
  // ===========================================================================

  function activateUpdate() {
    const registration = state.registration;

    const waitingWorker = registration?.waiting;

    if (!waitingWorker) {
      warn("No waiting service worker is available.");
      return false;
    }

    try {
      waitingWorker.postMessage({
        type: "SKIP_WAITING"
      });

      log("Waiting service worker activation requested.");

      dispatch("pwa-update-activation-requested", {
        registration,
        worker: waitingWorker
      });

      return true;

    } catch (error) {
      reportError(
        "Could not activate waiting service worker:",
        error
      );

      dispatch("pwa-update-activation-error", {
        message:
          error?.message ||
          "Update activation failed."
      });

      return false;
    }
  }

  // ===========================================================================
  // 17. PUBLIC APPLICATION API
  // ===========================================================================

  const publicApi = Object.freeze({
    getRegistration() {
      return state.registration;
    },

    isInitialized() {
      return state.initialized;
    },

    isUpdateAvailable() {
      return state.updateAvailable;
    },

    hasControllerChanged() {
      return state.controllerChanged;
    },

    isSupported,

    isSecureEnvironment,

    checkForUpdates,

    activateUpdate,

    startUpdateChecks,

    stopUpdateChecks
  });

  try {
    Object.defineProperty(
      window,
      CONFIG.publicApiKey,
      {
        value: publicApi,
        writable: false,
        configurable: false,
        enumerable: true
      }
    );
  } catch (error) {
    reportError(
      "Could not publish the PWA API:",
      error
    );

    return;
  }

  // ===========================================================================
  // 18. INITIALIZATION
  // ===========================================================================

  async function initialize() {
    if (state.initialized) {
      return state.registration;
    }

    if (state.initializationPromise) {
      return state.initializationPromise;
    }

    state.initializationPromise = (async () => {
      if (!isSupported()) {
        warn("PWA functionality is unavailable.");
        return null;
      }

      if (!isSecureEnvironment()) {
        warn("Registration skipped: insecure context.");
        return null;
      }

      if (!isValidServiceWorkerConfiguration()) {
        warn("Registration skipped: invalid configuration.");
        return null;
      }

      monitorController();

      const registration = await register();

      if (!registration) {
        return null;
      }

      state.initialized = true;

      startUpdateChecks();

      log("PWA initialization completed.");

      dispatch("pwa-ready", {
        registration
      });

      return registration;

    })().catch((error) => {
      reportError(
        "Initialization failed:",
        error
      );

      dispatch("pwa-initialization-error", {
        message:
          error?.message ||
          "PWA initialization failed."
      });

      return null;

    }).finally(() => {
      state.initializationPromise = null;
    });

    return state.initializationPromise;
  }

  // ===========================================================================
  // 19. VISIBILITY AND PAGE LIFECYCLE
  // ===========================================================================

  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.visibilityState === "visible") {
        state.pageHidden = false;

        if (state.initialized) {
          checkForUpdates();
        }
      } else {
        state.pageHidden = true;
      }
    }
  );

  window.addEventListener("pagehide", () => {
    state.pageHidden = true;

    stopUpdateChecks();
  });

  window.addEventListener("pageshow", () => {
    state.pageHidden = false;

    if (state.initialized) {
      startUpdateChecks();

      checkForUpdates();
    }
  });

  // ===========================================================================
  // 20. ONLINE RECOVERY
  // ===========================================================================

  window.addEventListener("online", () => {
    if (
      state.initialized &&
      document.visibilityState === "visible"
    ) {
      checkForUpdates();
    }
  });

  // ===========================================================================
  // 21. STARTUP
  // ===========================================================================

  if (document.readyState === "complete") {
    initialize();
  } else {
    window.addEventListener(
      "load",
      initialize,
      {
        once: true
      }
    );
  }

})();
