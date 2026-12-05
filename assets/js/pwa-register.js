
/* ============================================================
 * MEDORBITS PROGRESSIVE WEB APP
 * File: /assets/js/pwa-register.js
 *
 * Features:
 * - Secure-context verification
 * - Service worker registration
 * - Duplicate initialization protection
 * - Registration promise protection
 * - Service worker update detection
 * - Existing waiting worker detection
 * - Manual update activation
 * - Controller change notifications
 * - Visibility-aware periodic update checks
 * - Overlapping update check prevention
 * - Graceful error handling
 *
 * Requirements:
 * - /service-worker.js
 * - HTTPS or localhost
 *
 * IMPORTANT:
 * The service worker must support the message:
 * { type: "SKIP_WAITING" }
 * and call self.skipWaiting() when it receives it.
 * ============================================================ */

(() => {
  "use strict";

  const CONFIG = Object.freeze({
    serviceWorkerUrl: "/service-worker.js",
    scope: "/",
    updateViaCache: "none",
    updateInterval: 60 * 60 * 1000,
    logPrefix: "[MedOrbits PWA]"
  });

  const GLOBAL_KEY = "__MEDORBITS_PWA__";

  // ----------------------------------------------------------
  // Duplicate initialization protection
  // ----------------------------------------------------------

  if (window[GLOBAL_KEY]) {
    return;
  }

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
    registrationListenerAttached: false
  };

  // Publish the state immediately so a second script execution
  // cannot start another initialization.
  window[GLOBAL_KEY] = state;

  // ----------------------------------------------------------
  // Logging
  // ----------------------------------------------------------

  function log(...args) {
    console.info(CONFIG.logPrefix, ...args);
  }

  function warn(...args) {
    console.warn(CONFIG.logPrefix, ...args);
  }

  function reportError(...args) {
    console.error(CONFIG.logPrefix, ...args);
  }

  // ----------------------------------------------------------
  // Browser support
  // ----------------------------------------------------------

  function isSupported() {
    return (
      "serviceWorker" in navigator &&
      typeof navigator.serviceWorker.register === "function"
    );
  }

  function isSecureEnvironment() {
    const hostname = window.location.hostname;

    const localDevelopment = [
      "localhost",
      "127.0.0.1",
      "::1",
      "[::1]"
    ].includes(hostname);

    return window.isSecureContext === true || localDevelopment;
  }

  // ----------------------------------------------------------
  // URL validation
  // ----------------------------------------------------------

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
        warn("Service worker URL must use the current origin.");
        return false;
      }

      if (scopeUrl.origin !== window.location.origin) {
        warn("Service worker scope must use the current origin.");
        return false;
      }

      if (!workerUrl.pathname.endsWith("/service-worker.js")) {
        warn("Unexpected service worker script path.");
        return false;
      }

      return true;

    } catch (error) {
      reportError("Invalid service worker configuration:", error);
      return false;
    }
  }

  // ----------------------------------------------------------
  // Custom application events
  // ----------------------------------------------------------

  function dispatch(name, detail = {}) {
    try {
      window.dispatchEvent(
        new CustomEvent(`medorbits:${name}`, { detail })
      );
    } catch (error) {
      warn("Could not dispatch application event:", name, error);
    }
  }

  // ----------------------------------------------------------
  // Update availability
  // ----------------------------------------------------------

  function markUpdateAvailable(registration, worker = null) {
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

  // ----------------------------------------------------------
  // Installing worker monitoring
  // ----------------------------------------------------------

  function inspectInstallingWorker(registration) {
    const worker = registration.installing;

    if (!worker) {
      return;
    }

    log("New service worker installing.");

    worker.addEventListener("statechange", () => {
      switch (worker.state) {
        case "installed":
          if (navigator.serviceWorker.controller) {
            markUpdateAvailable(registration, worker);
          } else {
            log("Initial service worker installation completed.");
            dispatch("pwa-installed", { registration, worker });
          }
          break;

        case "activated":
          log("Service worker activated.");
          break;

        case "redundant":
          warn("Installing service worker became redundant.");
          break;

        default:
          break;
      }
    });
  }

  // ----------------------------------------------------------
  // Registration monitoring
  // ----------------------------------------------------------

  function inspectWaitingWorker(registration) {
    if (
      registration.waiting &&
      navigator.serviceWorker.controller
    ) {
      markUpdateAvailable(registration, registration.waiting);
    }
  }

  function monitorRegistration(registration) {
    if (state.registrationListenerAttached) {
      return;
    }

    state.registrationListenerAttached = true;

    registration.addEventListener("updatefound", () => {
      inspectInstallingWorker(registration);
    });

    // Handle a waiting worker that existed before this script ran.
    inspectWaitingWorker(registration);

    // Handle an installing worker already present at registration time.
    inspectInstallingWorker(registration);
  }

  // ----------------------------------------------------------
  // Controller change monitoring
  // ----------------------------------------------------------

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
          registration: state.registration
        });
      }
    );
  }

  // ----------------------------------------------------------
  // Service worker registration
  // ----------------------------------------------------------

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
      warn("Registration skipped because the configuration is invalid.");
      return null;
    }

    state.registrationPromise = (async () => {
      try {
        const registration = await navigator.serviceWorker.register(
          CONFIG.serviceWorkerUrl,
          {
            scope: CONFIG.scope,
            updateViaCache: CONFIG.updateViaCache
          }
        );

        state.registration = registration;

        monitorRegistration(registration);

        log("Registration successful:", registration.scope);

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
        reportError("Registration failed:", error);

        dispatch("pwa-registration-error", {
          message: error?.message || "Service worker registration failed."
        });

        return null;

      } finally {
        state.registrationPromise = null;
      }
    })();

    return state.registrationPromise;
  }

  // ----------------------------------------------------------
  // Update checks
  // ----------------------------------------------------------

  async function checkForUpdates() {
    const registration = state.registration;

    if (!registration) {
      return false;
    }

    if (state.updateCheckInProgress) {
      return false;
    }

    if (document.visibilityState === "hidden") {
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

  // ----------------------------------------------------------
  // Periodic update checks
  // ----------------------------------------------------------

  function stopUpdateChecks() {
    if (state.updateTimer !== null) {
      window.clearInterval(state.updateTimer);
      state.updateTimer = null;
    }
  }

  function startUpdateChecks() {
    if (state.updateTimer !== null) {
      return;
    }

    state.updateTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        checkForUpdates();
      }
    }, CONFIG.updateInterval);
  }

  // ----------------------------------------------------------
  // Manual update activation
  // ----------------------------------------------------------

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
        registration
      });

      return true;

    } catch (error) {
      reportError("Could not activate waiting service worker:", error);

      dispatch("pwa-update-activation-error", {
        message: error?.message || "Update activation failed."
      });

      return false;
    }
  }

  // ----------------------------------------------------------
  // Public application API
  // ----------------------------------------------------------

  window.MedOrbitsPWA = Object.freeze({
    getRegistration() {
      return state.registration;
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

    stopUpdateChecks,

    startUpdateChecks
  });

  // ----------------------------------------------------------
  // Initialization
  // ----------------------------------------------------------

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

      if (registration) {
        state.initialized = true;

        startUpdateChecks();

        log("PWA initialization completed.");

        dispatch("pwa-ready", {
          registration
        });
      }

      return registration;

    })().catch((error) => {
      reportError("Initialization failed:", error);

      dispatch("pwa-initialization-error", {
        message: error?.message || "PWA initialization failed."
      });

      return null;

    }).finally(() => {
      state.initializationPromise = null;
    });

    return state.initializationPromise;
  }

  // ----------------------------------------------------------
  // Visibility and page lifecycle
  // ----------------------------------------------------------

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      checkForUpdates();
    }
  });

  window.addEventListener("pagehide", () => {
    stopUpdateChecks();
  });

  window.addEventListener("pageshow", () => {
    if (state.registration) {
      startUpdateChecks();
    }
  });

  // ----------------------------------------------------------
  // Start
  // ----------------------------------------------------------

  if (document.readyState === "complete") {
    initialize();
  } else {
    window.addEventListener("load", initialize, {
      once: true
    });
  }

})();
