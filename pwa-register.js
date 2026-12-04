
/* ============================================================
   MEDORBITS PROGRESSIVE WEB APP
   File: /assets/js/pwa-register.js

   Features:
   - Secure-context verification
   - Service worker registration
   - Duplicate initialization protection
   - Service worker update detection
   - Manual update activation
   - Controller change notifications
   - Periodic update checks
   - Graceful error handling

   Requirements:
   - /service-worker.js
   - HTTPS or localhost
   ============================================================ */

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

  // Prevent duplicate registration initialization.
  if (window[GLOBAL_KEY]) {
    return;
  }

  const state = {
    initialized: true,
    registration: null,
    updateAvailable: false,
    controllerChanged: false,
    updateTimer: null
  };

  window[GLOBAL_KEY] = state;

  // ----------------------------------------------------------
  // Logging
  // ----------------------------------------------------------

  const log = (...args) => console.info(CONFIG.logPrefix, ...args);
  const warn = (...args) => console.warn(CONFIG.logPrefix, ...args);
  const reportError = (...args) => console.error(CONFIG.logPrefix, ...args);

  // ----------------------------------------------------------
  // Browser support
  // ----------------------------------------------------------

  function isSupported() {
    return "serviceWorker" in navigator;
  }

  function isSecureEnvironment() {
    const hostname = window.location.hostname;

    const localDevelopment = [
      "localhost",
      "127.0.0.1",
      "[::1]"
    ].includes(hostname);

    return window.isSecureContext || localDevelopment;
  }

  // ----------------------------------------------------------
  // Custom application events
  // ----------------------------------------------------------

  function dispatch(name, detail = {}) {
    window.dispatchEvent(
      new CustomEvent(`medorbits:${name}`, { detail })
    );
  }

  // ----------------------------------------------------------
  // Service worker update detection
  // ----------------------------------------------------------

  function inspectInstallingWorker(registration) {
    const worker = registration.installing;

    if (!worker) {
      return;
    }

    log("New service worker installing.");

    worker.addEventListener("statechange", () => {
      if (
        worker.state === "installed" &&
        navigator.serviceWorker.controller
      ) {
        state.updateAvailable = true;

        log("A new application version is available.");

        dispatch("pwa-update-available", {
          registration
        });
      }
    });
  }

  function monitorRegistration(registration) {
    registration.addEventListener("updatefound", () => {
      inspectInstallingWorker(registration);
    });

    if (
      registration.waiting &&
      navigator.serviceWorker.controller
    ) {
      state.updateAvailable = true;

      dispatch("pwa-update-available", {
        registration
      });
    }
  }

  // ----------------------------------------------------------
  // Controller change monitoring
  // ----------------------------------------------------------

  function monitorController() {
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => {
        state.controllerChanged = true;

        log("Service worker controller changed.");

        dispatch("pwa-controller-changed");
      }
    );
  }

  // ----------------------------------------------------------
  // Register service worker
  // ----------------------------------------------------------

  async function register() {
    if (!isSupported()) {
      warn("Service workers are not supported.");
      return null;
    }

    if (!isSecureEnvironment()) {
      warn("HTTPS is required for service worker registration.");
      return null;
    }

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
        log("Active worker state:", registration.active.state);
      }

      await checkForUpdates();

      return registration;

    } catch (error) {
      reportError("Registration failed:", error);
      dispatch("pwa-registration-error", { error });
      return null;
    }
  }

  // ----------------------------------------------------------
  // Update checks
  // ----------------------------------------------------------

  async function checkForUpdates() {
    if (!state.registration) {
      return false;
    }

    try {
      await state.registration.update();
      log("Update check completed.");
      return true;

    } catch (error) {
      warn("Update check failed:", error);
      return false;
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

    if (!registration || !registration.waiting) {
      warn("No waiting service worker is available.");
      return false;
    }

    registration.waiting.postMessage({
      type: "SKIP_WAITING"
    });

    log("Waiting service worker activation requested.");

    return true;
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

    checkForUpdates,

    activateUpdate
  });

  // ----------------------------------------------------------
  // Initialization
  // ----------------------------------------------------------

  async function initialize() {
    if (!isSupported()) {
      warn("PWA functionality is unavailable.");
      return;
    }

    if (!isSecureEnvironment()) {
      warn("Registration skipped: insecure context.");
      return;
    }

    monitorController();

    const registration = await register();

    if (registration) {
      startUpdateChecks();
    }
  }

  if (document.readyState === "complete") {
    initialize();
  } else {
    window.addEventListener("load", initialize, {
      once: true
    });
  }

})();
