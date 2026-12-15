/**
 * =============================================================================
 * MEDORBITS -- PROGRESSIVE WEB APP REGISTRATION ENGINE
 * File: /pwa-register.js
 * Version: 3.0.0
 *
 * Runtime:
 *   Modern browsers with Service Worker support
 *
 * Features:
 *   - Secure-context validation
 *   - Service worker registration
 *   - Update detection
 *   - Controlled update activation
 *   - Offline readiness detection
 *   - Registration error handling
 *   - Network status monitoring
 *   - Duplicate registration prevention
 *   - Lifecycle event management
 *
 * Dependencies:
 *   /service-worker.js
 *
 * Optional HTML:
 *   <meta name="theme-color" content="#162d25">
 * =============================================================================
 */

(() => {
  'use strict';

  /* ===========================================================================
   * 01. CONFIGURATION
   * ===========================================================================
   */

  const CONFIG = Object.freeze({
    serviceWorkerPath: '/service-worker.js',

    scope: '/',

    updateCheckInterval: 60 * 60 * 1000,

    registrationRetryDelay: 5000,

    maximumRegistrationRetries: 3,

    updateActivationTimeout: 15000,

    reloadAfterControllerChange: true,

    enablePeriodicUpdateChecks: true,

    enableNetworkMonitoring: true,

    enableLifecycleMonitoring: true,

    enableConsoleLogging: true,

    autoActivateUpdates: false,

    applicationName: 'MedOrbits',

    applicationVersion:
      document.documentElement.dataset.appVersion || 'unknown'
  });

  /* ===========================================================================
   * 02. INTERNAL STATE
   * ===========================================================================
   */

  const STATE = {
    registration: null,

    registrationPromise: null,

    retryCount: 0,

    updateTimer: null,

    updateAvailable: false,

    controllerChanged: false,

    initialized: false,

    disposed: false
  };

  const EVENT_NAMES = Object.freeze({
    REGISTERED: 'medorbits:pwa:registered',

    READY: 'medorbits:pwa:ready',

    UPDATE_AVAILABLE: 'medorbits:pwa:update-available',

    UPDATE_ACTIVATED: 'medorbits:pwa:update-activated',

    ERROR: 'medorbits:pwa:error',

    OFFLINE: 'medorbits:pwa:offline',

    ONLINE: 'medorbits:pwa:online',

    UNSUPPORTED: 'medorbits:pwa:unsupported'
  });

  /* ===========================================================================
   * 03. LOGGING
   * ===========================================================================
   */

  function log(level, message, details = undefined) {
    if (!CONFIG.enableConsoleLogging) {
      return;
    }

    const prefix = `[${CONFIG.applicationName} PWA]`;

    const output = details === undefined
      ? [prefix, message]
      : [prefix, message, details];

    const logger = console[level] || console.log;

    logger(...output);
  }

  /* ===========================================================================
   * 04. EVENT DISPATCHING
   * ===========================================================================
   */

  function dispatch(name, detail = {}) {
    if (typeof window === 'undefined') {
      return;
    }

    window.dispatchEvent(
      new CustomEvent(name, {
        detail: Object.freeze({
          application: CONFIG.applicationName,
          version: CONFIG.applicationVersion,
          timestamp: new Date().toISOString(),
          ...detail
        })
      })
    );
  }

  /* ===========================================================================
   * 05. ENVIRONMENT VALIDATION
   * ===========================================================================
   */

  function isSupported() {
    return (
      typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator
    );
  }

  function isSecureContextSupported() {
    return (
      window.isSecureContext === true ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1' ||
      location.hostname === '[::1]'
    );
  }

  function validateEnvironment() {
    if (!isSupported()) {
      dispatch(EVENT_NAMES.UNSUPPORTED, {
        reason: 'Service workers are not supported by this browser.'
      });

      log('warn', 'Service workers are not supported.');

      return false;
    }

    if (!isSecureContextSupported()) {
      dispatch(EVENT_NAMES.ERROR, {
        reason: 'Service workers require HTTPS or a supported local origin.'
      });

      log('error', 'PWA registration requires a secure context.');

      return false;
    }

    return true;
  }

  /* ===========================================================================
   * 06. REGISTRATION VALIDATION
   * ===========================================================================
   */

  function validateRegistration(registration) {
    if (!registration) {
      throw new Error('Service worker registration returned no result.');
    }

    if (!registration.scope) {
      throw new Error('Service worker registration has no scope.');
    }

    return registration;
  }

  /* ===========================================================================
   * 07. UPDATE DETECTION
   * ===========================================================================
   */

  function handleUpdateFound(registration) {
    const installingWorker = registration.installing;

    if (!installingWorker) {
      return;
    }

    log('info', 'A new service worker is being installed.');

    installingWorker.addEventListener('statechange', () => {
      if (
        installingWorker.state === 'installed' &&
        navigator.serviceWorker.controller
      ) {
        STATE.updateAvailable = true;

        dispatch(EVENT_NAMES.UPDATE_AVAILABLE, {
          registration,
          waiting: Boolean(registration.waiting)
        });

        log('info', 'A service worker update is available.');

        if (CONFIG.autoActivateUpdates && registration.waiting) {
          activateUpdate();
        }
      }

      if (installingWorker.state === 'activated') {
        dispatch(EVENT_NAMES.READY, {
          registration
        });

        log('info', 'Service worker activated.');
      }
    });
  }

  /* ===========================================================================
   * 08. REGISTRATION EVENT HANDLERS
   * ===========================================================================
   */

  function attachRegistrationListeners(registration) {
    registration.addEventListener('updatefound', () => {
      handleUpdateFound(registration);
    });

    if (registration.waiting && navigator.serviceWorker.controller) {
      STATE.updateAvailable = true;

      dispatch(EVENT_NAMES.UPDATE_AVAILABLE, {
        registration,
        waiting: true
      });
    }

    if (registration.active) {
      log('info', 'An active service worker is available.');
    }
  }

  /* ===========================================================================
   * 09. SERVICE WORKER REGISTRATION
   * ===========================================================================
   */

  async function register() {
    if (STATE.disposed) {
      throw new Error('PWA registration has been disposed.');
    }

    if (!validateEnvironment()) {
      return null;
    }

    if (STATE.registration) {
      return STATE.registration;
    }

    if (STATE.registrationPromise) {
      return STATE.registrationPromise;
    }

    STATE.registrationPromise = (async () => {
      try {
        log('info', 'Registering service worker...');

        const registration =
          await navigator.serviceWorker.register(
            CONFIG.serviceWorkerPath,
            {
              scope: CONFIG.scope,
              updateViaCache: 'none'
            }
          );

        validateRegistration(registration);

        STATE.registration = registration;

        STATE.retryCount = 0;

        attachRegistrationListeners(registration);

        dispatch(EVENT_NAMES.REGISTERED, {
          registration,
          scope: registration.scope
        });

        log('info', 'Service worker registered.', {
          scope: registration.scope
        });

        return registration;
      } catch (error) {
        STATE.retryCount += 1;

        log('error', 'Service worker registration failed.', error);

        dispatch(EVENT_NAMES.ERROR, {
          message: error.message,
          retryCount: STATE.retryCount
        });

        throw error;
      } finally {
        STATE.registrationPromise = null;
      }
    })();

    return STATE.registrationPromise;
  }

  /* ===========================================================================
   * 10. REGISTRATION RETRY
   * ===========================================================================
   */

  async function registerWithRetry() {
    while (
      !STATE.disposed &&
      STATE.retryCount < CONFIG.maximumRegistrationRetries
    ) {
      try {
        const registration = await register();

        if (registration) {
          return registration;
        }

        return null;
      } catch (error) {
        if (STATE.retryCount >= CONFIG.maximumRegistrationRetries) {
          log('error', 'Maximum registration retries reached.');

          return null;
        }

        const delay =
          CONFIG.registrationRetryDelay * STATE.retryCount;

        await new Promise(resolve => {
          window.setTimeout(resolve, delay);
        });
      }
    }

    return null;
  }

  /* ===========================================================================
   * 11. UPDATE CHECKING
   * ===========================================================================
   */

  async function checkForUpdates() {
    if (STATE.disposed) {
      return false;
    }

    const registration = STATE.registration;

    if (!registration) {
      return false;
    }

    try {
      await registration.update();

      log('info', 'Service worker update check completed.');

      return true;
    } catch (error) {
      log('warn', 'Service worker update check failed.', error);

      dispatch(EVENT_NAMES.ERROR, {
        message: error.message,
        operation: 'update-check'
      });

      return false;
    }
  }

  function startPeriodicUpdateChecks() {
    if (!CONFIG.enablePeriodicUpdateChecks || STATE.updateTimer) {
      return;
    }

    STATE.updateTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkForUpdates();
      }
    }, CONFIG.updateCheckInterval);
  }

  function stopPeriodicUpdateChecks() {
    if (STATE.updateTimer) {
      window.clearInterval(STATE.updateTimer);
      STATE.updateTimer = null;
    }
  }

  /* ===========================================================================
   * 12. UPDATE ACTIVATION
   * ===========================================================================
   */

  async function activateUpdate() {
    const registration = STATE.registration;

    if (!registration || !registration.waiting) {
      log('warn', 'No waiting service worker is available.');

      return false;
    }

    const waitingWorker = registration.waiting;

    try {
      log('info', 'Requesting activation of the waiting service worker.');

      waitingWorker.postMessage({
        type: 'SKIP_WAITING',
        source: 'medorbits-pwa-register',
        timestamp: Date.now()
      });

      return await new Promise(resolve => {
        let completed = false;

        const finish = result => {
          if (completed) {
            return;
          }

          completed = true;

          window.clearTimeout(timeout);

          resolve(result);
        };

        const timeout = window.setTimeout(() => {
          log('warn', 'Service worker activation confirmation timed out.');

          finish(false);
        }, CONFIG.updateActivationTimeout);

        navigator.serviceWorker.addEventListener(
          'controllerchange',
          () => {
            STATE.controllerChanged = true;

            dispatch(EVENT_NAMES.UPDATE_ACTIVATED, {
              registration
            });

            if (CONFIG.reloadAfterControllerChange) {
              window.location.reload();
            }

            finish(true);
          },
          { once: true }
        );
      });
    } catch (error) {
      log('error', 'Unable to activate service worker update.', error);

      dispatch(EVENT_NAMES.ERROR, {
        message: error.message,
        operation: 'activate-update'
      });

      return false;
    }
  }

  /* ===========================================================================
   * 13. CONTROLLER CHANGE
   * ===========================================================================
   */

  function handleControllerChange() {
    if (STATE.controllerChanged) {
      return;
    }

    STATE.controllerChanged = true;

    dispatch(EVENT_NAMES.UPDATE_ACTIVATED, {
      registration: STATE.registration
    });

    log('info', 'The active service worker controller changed.');

    if (CONFIG.reloadAfterControllerChange) {
      window.location.reload();
    }
  }

  /* ===========================================================================
   * 14. OFFLINE READINESS
   * ===========================================================================
   */

  async function waitUntilReady() {
    if (!isSupported()) {
      return false;
    }

    try {
      const registration = STATE.registration ||
        await navigator.serviceWorker.ready;

      if (!registration || !registration.active) {
        return false;
      }

      dispatch(EVENT_NAMES.READY, {
        registration
      });

      return true;
    } catch (error) {
      log('warn', 'Service worker readiness check failed.', error);

      return false;
    }
  }

  /* ===========================================================================
   * 15. NETWORK MONITORING
   * ===========================================================================
   */

  function handleOnline() {
    dispatch(EVENT_NAMES.ONLINE);

    log('info', 'Network connection restored.');

    checkForUpdates();
  }

  function handleOffline() {
    dispatch(EVENT_NAMES.OFFLINE);

    log('warn', 'Network connection lost.');
  }

  function attachNetworkListeners() {
    if (!CONFIG.enableNetworkMonitoring) {
      return;
    }

    window.addEventListener('online', handleOnline);

    window.addEventListener('offline', handleOffline);
  }

  /* ===========================================================================
   * 16. APPLICATION LIFECYCLE
   * ===========================================================================
   */

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      checkForUpdates();
    }
  }

  function attachLifecycleListeners() {
    if (!CONFIG.enableLifecycleMonitoring) {
      return;
    }

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    );
  }

  /* ===========================================================================
   * 17. INITIALIZATION
   * ===========================================================================
   */

  async function initialize() {
    if (STATE.initialized || STATE.disposed) {
      return STATE.registration;
    }

    STATE.initialized = true;

    if (!validateEnvironment()) {
      return null;
    }

    attachNetworkListeners();

    attachLifecycleListeners();

    navigator.serviceWorker.addEventListener(
      'controllerchange',
      handleControllerChange
    );

    const registration = await registerWithRetry();

    if (!registration) {
      return null;
    }

    startPeriodicUpdateChecks();

    await waitUntilReady();

    return registration;
  }

  /* ===========================================================================
   * 18. CLEANUP
   * ===========================================================================
   */

  function dispose() {
    if (STATE.disposed) {
      return;
    }

    STATE.disposed = true;

    stopPeriodicUpdateChecks();

    window.removeEventListener('online', handleOnline);

    window.removeEventListener('offline', handleOffline);

    document.removeEventListener(
      'visibilitychange',
      handleVisibilityChange
    );

    if (isSupported()) {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        handleControllerChange
      );
    }

    log('info', 'PWA registration listeners disposed.');
  }

  /* ===========================================================================
   * 19. PUBLIC API
   * ===========================================================================
   */

  const MedOrbitsPWA = Object.freeze({
    initialize,

    register,

    checkForUpdates,

    activateUpdate,

    waitUntilReady,

    dispose,

    getRegistration() {
      return STATE.registration;
    },

    isSupported,

    isOnline() {
      return navigator.onLine;
    },

    hasUpdate() {
      return STATE.updateAvailable;
    },

    getState() {
      return Object.freeze({
        initialized: STATE.initialized,
        disposed: STATE.disposed,
        registered: Boolean(STATE.registration),
        updateAvailable: STATE.updateAvailable,
        controllerChanged: STATE.controllerChanged,
        retryCount: STATE.retryCount
      });
    },

    events: EVENT_NAMES,

    config: CONFIG
  });

  /* ===========================================================================
   * 20. GLOBAL EXPOSURE AND AUTOMATIC STARTUP
   * ===========================================================================
   */

  Object.defineProperty(window, 'MedOrbitsPWA', {
    value: MedOrbitsPWA,
    writable: false,
    configurable: false,
    enumerable: false
  });

  function start() {
    initialize().catch(error => {
      log('error', 'PWA initialization failed.', error);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {
      once: true
    });
  } else {
    start();
  }

})();
