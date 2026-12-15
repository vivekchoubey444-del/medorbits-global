/**
 * =============================================================================
 * MEDORBITS -- PROGRESSIVE WEB APP REGISTRATION ENGINE
 * File: /pwa-register.js
 * Version: 4.0.0
 *
 * Runtime:
 *   Modern browsers with Service Worker support
 *
 * Features:
 *   - Secure-context and browser capability validation
 *   - Idempotent service worker registration
 *   - Bounded registration retries
 *   - Update detection and controlled activation
 *   - Activation timeout and listener cleanup
 *   - Offline readiness detection
 *   - Network and application lifecycle monitoring
 *   - Periodic update checks
 *   - Duplicate reload prevention
 *   - Public API and lifecycle event dispatching
 *   - Safe disposal and asynchronous operation handling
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

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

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
    applicationVersion: document.documentElement.dataset.appVersion || 'unknown'
  });

  /* ===========================================================================
   * 02. INTERNAL STATE
   * ===========================================================================
   */

  const STATE = {
    registration: null,
    registrationPromise: null,
    updateCheckPromise: null,
    activationPromise: null,
    activationResolve: null,
    activationTimeout: null,
    activationWorker: null,
    retryTimer: null,
    updateTimer: null,
    retryCount: 0,
    updateAvailable: false,
    controllerChanged: false,
    hadController: Boolean(navigator.serviceWorker?.controller),
    initialized: false,
    initializing: false,
    disposed: false,
    reloadScheduled: false,
    networkListenersAttached: false,
    lifecycleListenersAttached: false,
    controllerListenerAttached: false,
    registrationListenersAttached: false,
    updateFoundHandler: null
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
    if (!CONFIG.enableConsoleLogging) return;

    const prefix = `[${CONFIG.applicationName} PWA]`;
    const output = details === undefined
      ? [prefix, message]
      : [prefix, message, details];

    const logger = typeof console[level] === 'function'
      ? console[level]
      : console.log;

    logger.apply(console, output);
  }

  function getErrorMessage(error) {
    return error instanceof Error
      ? error.message
      : String(error || 'Unknown error');
  }

  /* ===========================================================================
   * 04. EVENT DISPATCHING
   * ===========================================================================
   */

  function dispatch(name, detail = {}) {
    window.dispatchEvent(new CustomEvent(name, {
      detail: Object.freeze({
        application: CONFIG.applicationName,
        version: CONFIG.applicationVersion,
        timestamp: new Date().toISOString(),
        ...detail
      })
    }));
  }

  function dispatchError(error, operation, extra = {}) {
    const message = getErrorMessage(error);

    dispatch(EVENT_NAMES.ERROR, {
      message,
      operation,
      ...extra
    });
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
    if (window.isSecureContext === true) return true;

    const hostname = window.location.hostname;

    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '[::1]'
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
      const error = new Error(
        'Service workers require HTTPS or a supported local origin.'
      );

      dispatchError(error, 'environment-validation');
      log('error', error.message);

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
    if (STATE.disposed) return;

    const installingWorker = registration.installing;

    if (!installingWorker) return;

    log('info', 'A new service worker is being installed.');

    const handleStateChange = () => {
      if (STATE.disposed) return;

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
          activateUpdate().catch(error => {
            log('error', 'Automatic update activation failed.', error);
          });
        }
      }

      if (installingWorker.state === 'activated') {
        dispatch(EVENT_NAMES.READY, { registration });
        log('info', 'Service worker activated.');
      }

      if (
        installingWorker.state === 'activated' ||
        installingWorker.state === 'redundant'
      ) {
        installingWorker.removeEventListener(
          'statechange',
          handleStateChange
        );
      }
    };

    installingWorker.addEventListener('statechange', handleStateChange);

    handleStateChange();
  }

  function attachRegistrationListeners(registration) {
    if (STATE.registrationListenersAttached) return;

    STATE.updateFoundHandler = () => {
      handleUpdateFound(registration);
    };

    registration.addEventListener(
      'updatefound',
      STATE.updateFoundHandler
    );

    STATE.registrationListenersAttached = true;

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
   * 08. SERVICE WORKER REGISTRATION
   * ===========================================================================
   */

  async function register() {
    if (STATE.disposed) {
      throw new Error('PWA registration has been disposed.');
    }

    if (!validateEnvironment()) return null;

    if (STATE.registration) return STATE.registration;

    if (STATE.registrationPromise) {
      return STATE.registrationPromise;
    }

    STATE.registrationPromise = (async () => {
      try {
        log('info', 'Registering service worker...');

        const registration = await navigator.serviceWorker.register(
          CONFIG.serviceWorkerPath,
          {
            scope: CONFIG.scope,
            updateViaCache: 'none'
          }
        );

        if (STATE.disposed) {
          return null;
        }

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

        dispatchError(error, 'registration', {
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
   * 09. REGISTRATION RETRY
   * ===========================================================================
   */

  function waitForRetry(delay) {
    return new Promise(resolve => {
      if (STATE.disposed) {
        resolve(false);
        return;
      }

      STATE.retryTimer = window.setTimeout(() => {
        STATE.retryTimer = null;
        resolve(!STATE.disposed);
      }, delay);
    });
  }

  async function registerWithRetry() {
    while (
      !STATE.disposed &&
      STATE.retryCount < CONFIG.maximumRegistrationRetries
    ) {
      try {
        const registration = await register();

        if (registration) return registration;

        return null;
      } catch (error) {
        if (
          STATE.disposed ||
          STATE.retryCount >= CONFIG.maximumRegistrationRetries
        ) {
          log('error', 'Maximum registration retries reached.');
          return null;
        }

        const delay = CONFIG.registrationRetryDelay * STATE.retryCount;

        log('warn', `Retrying service worker registration in ${delay}ms.`);

        const shouldRetry = await waitForRetry(delay);

        if (!shouldRetry) return null;
      }
    }

    return null;
  }

  /* ===========================================================================
   * 10. UPDATE CHECKING
   * ===========================================================================
   */

  async function checkForUpdates() {
    if (STATE.disposed || !STATE.registration) return false;

    if (STATE.updateCheckPromise) {
      return STATE.updateCheckPromise;
    }

    STATE.updateCheckPromise = (async () => {
      try {
        await STATE.registration.update();

        if (!STATE.disposed) {
          log('info', 'Service worker update check completed.');
        }

        return true;
      } catch (error) {
        log('warn', 'Service worker update check failed.', error);

        dispatchError(error, 'update-check');

        return false;
      } finally {
        STATE.updateCheckPromise = null;
      }
    })();

    return STATE.updateCheckPromise;
  }

  function startPeriodicUpdateChecks() {
    if (
      !CONFIG.enablePeriodicUpdateChecks ||
      STATE.updateTimer ||
      STATE.disposed
    ) {
      return;
    }

    STATE.updateTimer = window.setInterval(() => {
      if (
        !STATE.disposed &&
        document.visibilityState === 'visible'
      ) {
        checkForUpdates();
      }
    }, CONFIG.updateCheckInterval);
  }

  function stopPeriodicUpdateChecks() {
    if (!STATE.updateTimer) return;

    window.clearInterval(STATE.updateTimer);
    STATE.updateTimer = null;
  }

  /* ===========================================================================
   * 11. UPDATE ACTIVATION
   * ===========================================================================
   */

  function clearActivationState(result = false) {
    if (STATE.activationTimeout !== null) {
      window.clearTimeout(STATE.activationTimeout);
      STATE.activationTimeout = null;
    }

    const resolve = STATE.activationResolve;

    STATE.activationResolve = null;
    STATE.activationPromise = null;
    STATE.activationWorker = null;

    if (resolve) resolve(result);
  }

  async function activateUpdate() {
    if (STATE.disposed) return false;

    if (STATE.activationPromise) {
      return STATE.activationPromise;
    }

    const registration = STATE.registration;
    const waitingWorker = registration?.waiting;

    if (!registration || !waitingWorker) {
      log('warn', 'No waiting service worker is available.');
      return false;
    }

    STATE.activationWorker = waitingWorker;

    STATE.activationPromise = new Promise(resolve => {
      STATE.activationResolve = resolve;

      STATE.activationTimeout = window.setTimeout(() => {
        log('warn', 'Service worker activation confirmation timed out.');
        clearActivationState(false);
      }, CONFIG.updateActivationTimeout);
    });

    try {
      log('info', 'Requesting activation of the waiting service worker.');

      waitingWorker.postMessage({
        type: 'SKIP_WAITING',
        source: 'medorbits-pwa-register',
        timestamp: Date.now()
      });
    } catch (error) {
      log('error', 'Unable to send activation message.', error);

      dispatchError(error, 'activate-update');
      clearActivationState(false);
    }

    return STATE.activationPromise || false;
  }

  /* ===========================================================================
   * 12. CONTROLLER CHANGE
   * ===========================================================================
   */

  function handleControllerChange() {
    if (STATE.disposed) return;

    const isUpdate = STATE.hadController || Boolean(
      STATE.activationWorker || STATE.updateAvailable
    );

    STATE.controllerChanged = true;
    STATE.hadController = true;
    STATE.updateAvailable = false;

    log('info', 'The active service worker controller changed.');

    if (isUpdate) {
      dispatch(EVENT_NAMES.UPDATE_ACTIVATED, {
        registration: STATE.registration
      });
    }

    if (STATE.activationResolve) {
      clearActivationState(true);
    }

    if (
      isUpdate &&
      CONFIG.reloadAfterControllerChange &&
      !STATE.reloadScheduled
    ) {
      STATE.reloadScheduled = true;
      window.location.reload();
    }
  }

  function attachControllerListener() {
    if (STATE.controllerListenerAttached || !isSupported()) return;

    navigator.serviceWorker.addEventListener(
      'controllerchange',
      handleControllerChange
    );

    STATE.controllerListenerAttached = true;
  }

  /* ===========================================================================
   * 13. OFFLINE READINESS
   * ===========================================================================
   */

  async function waitUntilReady() {
    if (!isSupported() || STATE.disposed) return false;

    try {
      const registration = STATE.registration ||
        await navigator.serviceWorker.ready;

      if (STATE.disposed || !registration?.active) return false;

      dispatch(EVENT_NAMES.READY, { registration });

      log('info', 'Service worker is ready.');

      return true;
    } catch (error) {
      log('warn', 'Service worker readiness check failed.', error);
      return false;
    }
  }

  /* ===========================================================================
   * 14. NETWORK MONITORING
   * ===========================================================================
   */

  function handleOnline() {
    if (STATE.disposed) return;

    dispatch(EVENT_NAMES.ONLINE);
    log('info', 'Network connection restored.');

    checkForUpdates();
  }

  function handleOffline() {
    if (STATE.disposed) return;

    dispatch(EVENT_NAMES.OFFLINE);
    log('warn', 'Network connection lost.');
  }

  function attachNetworkListeners() {
    if (
      !CONFIG.enableNetworkMonitoring ||
      STATE.networkListenersAttached
    ) {
      return;
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    STATE.networkListenersAttached = true;
  }

  function detachNetworkListeners() {
    if (!STATE.networkListenersAttached) return;

    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);

    STATE.networkListenersAttached = false;
  }

  /* ===========================================================================
   * 15. APPLICATION LIFECYCLE
   * ===========================================================================
   */

  function handleVisibilityChange() {
    if (
      !STATE.disposed &&
      document.visibilityState === 'visible'
    ) {
      checkForUpdates();
    }
  }

  function attachLifecycleListeners() {
    if (
      !CONFIG.enableLifecycleMonitoring ||
      STATE.lifecycleListenersAttached
    ) {
      return;
    }

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    );

    STATE.lifecycleListenersAttached = true;
  }

  function detachLifecycleListeners() {
    if (!STATE.lifecycleListenersAttached) return;

    document.removeEventListener(
      'visibilitychange',
      handleVisibilityChange
    );

    STATE.lifecycleListenersAttached = false;
  }

  /* ===========================================================================
   * 16. INITIALIZATION
   * ===========================================================================
   */

  async function initialize() {
    if (STATE.disposed) {
      throw new Error('PWA registration has been disposed.');
    }

    if (STATE.registration) return STATE.registration;

    if (STATE.initializing) {
      return STATE.registrationPromise ||
        STATE.initializationPromise ||
        null;
    }

    if (STATE.initialized) return STATE.registration;

    if (!validateEnvironment()) return null;

    STATE.initializing = true;
    STATE.initialized = true;

    attachNetworkListeners();
    attachLifecycleListeners();
    attachControllerListener();

    try {
      const registration = await registerWithRetry();

      if (STATE.disposed) return null;

      if (!registration) {
        STATE.initialized = false;
        return null;
      }

      startPeriodicUpdateChecks();

      await waitUntilReady();

      return registration;
    } catch (error) {
      STATE.initialized = false;

      log('error', 'PWA initialization failed.', error);
      dispatchError(error, 'initialization');

      return null;
    } finally {
      STATE.initializing = false;
    }
  }

  /* ===========================================================================
   * 17. CLEANUP
   * ===========================================================================
   */

  function dispose() {
    if (STATE.disposed) return;

    STATE.disposed = true;

    stopPeriodicUpdateChecks();

    if (STATE.retryTimer !== null) {
      window.clearTimeout(STATE.retryTimer);
      STATE.retryTimer = null;
    }

    clearActivationState(false);

    detachNetworkListeners();
    detachLifecycleListeners();

    if (
      STATE.controllerListenerAttached &&
      isSupported()
    ) {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        handleControllerChange
      );

      STATE.controllerListenerAttached = false;
    }

    if (
      STATE.registrationListenersAttached &&
      STATE.registration &&
      STATE.updateFoundHandler
    ) {
      STATE.registration.removeEventListener(
        'updatefound',
        STATE.updateFoundHandler
      );

      STATE.updateFoundHandler = null;
      STATE.registrationListenersAttached = false;
    }

    log('info', 'PWA registration listeners disposed.');
  }

  /* ===========================================================================
   * 18. PUBLIC API
   * ===========================================================================
   */

  const MedOrbitsPWA = Object.freeze({
    initialize,
    register,
    registerWithRetry,
    checkForUpdates,
    activateUpdate,
    waitUntilReady,
    dispose,

    getRegistration() {
      return STATE.registration;
    },

    isSupported,

    isOnline() {
      return typeof navigator !== 'undefined'
        ? navigator.onLine
        : false;
    },

    hasUpdate() {
      return STATE.updateAvailable;
    },

    getState() {
      return Object.freeze({
        initialized: STATE.initialized,
        initializing: STATE.initializing,
        disposed: STATE.disposed,
        registered: Boolean(STATE.registration),
        updateAvailable: STATE.updateAvailable,
        controllerChanged: STATE.controllerChanged,
        retryCount: STATE.retryCount,
        activationPending: Boolean(STATE.activationPromise)
      });
    },

    events: EVENT_NAMES,
    config: CONFIG
  });

  /* ===========================================================================
   * 19. GLOBAL EXPOSURE
   * ===========================================================================
   */

  if (Object.prototype.hasOwnProperty.call(window, 'MedOrbitsPWA')) {
    log('warn', 'MedOrbitsPWA is already defined. Registration skipped.');
    return;
  }

  Object.defineProperty(window, 'MedOrbitsPWA', {
    value: MedOrbitsPWA,
    writable: false,
    configurable: false,
    enumerable: false
  });

  /* ===========================================================================
   * 20. AUTOMATIC STARTUP
   * ===========================================================================
   */

  function start() {
    initialize().catch(error => {
      log('error', 'PWA startup failed.', error);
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
