#!/usr/bin/env node
'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL -- HTTP SERVER LIFECYCLE
 * =============================================================================
 *
 * File: /src/server.js
 * Version: 2.0.0
 * Policy: MO-SERVER-LIFECYCLE-002
 *
 * RESPONSIBILITIES
 *   - Create the Node.js HTTP server.
 *   - Start the Express application.
 *   - Validate runtime configuration.
 *   - Enforce lifecycle state transitions.
 *   - Configure HTTP server timeouts.
 *   - Handle startup failures.
 *   - Support graceful shutdown.
 *   - Close active connections safely.
 *   - Prevent duplicate shutdown operations.
 *   - Support executable-entrypoint signal handling.
 *   - Support application-level cleanup callbacks.
 *
 * ARCHITECTURE
 *
 *   Root server.js
 *        |
 *        v
 *   src/server.js
 *        |
 *        v
 *   src/app.js
 *        |
 *        v
 *   Express middleware and routes
 *
 * DESIGN RULES
 *   - Does not create a second Express application.
 *   - Does not register application routes.
 *   - Does not connect directly to a database.
 *   - Does not listen automatically when imported.
 *   - Does not install process handlers automatically.
 *   - Database initialization belongs to the bootstrap layer.
 *   - Database cleanup may be supplied through onShutdown.
 *
 * RUNTIME
 *   Node.js >=22.19.0
 *   Express 4 compatible
 *   ES modules
 * =============================================================================
 */

import { createServer } from 'node:http';

// =============================================================================
// 1. DEFAULT CONFIGURATION
// =============================================================================

const DEFAULT_CONFIG = Object.freeze({
  host: '0.0.0.0',
  port: 3000,

  requestTimeout: 120_000,
  headersTimeout: 65_000,
  keepAliveTimeout: 5_000,

  shutdownTimeout: 15_000,

  maxRequestsPerSocket: 1_000,
});

// =============================================================================
// 2. SERVER LIFECYCLE STATES
// =============================================================================

const SERVER_STATE = Object.freeze({
  CREATED: 'created',
  STARTING: 'starting',
  RUNNING: 'running',
  STOPPING: 'stopping',
  STOPPED: 'stopped',
  FAILED: 'failed',
});

const VALID_STATES = new Set(
  Object.values(SERVER_STATE)
);

const ALLOWED_TRANSITIONS = Object.freeze({
  [SERVER_STATE.CREATED]: new Set([
    SERVER_STATE.STARTING,
    SERVER_STATE.STOPPED,
    SERVER_STATE.FAILED,
  ]),

  [SERVER_STATE.STARTING]: new Set([
    SERVER_STATE.RUNNING,
    SERVER_STATE.FAILED,
    SERVER_STATE.STOPPING,
  ]),

  [SERVER_STATE.RUNNING]: new Set([
    SERVER_STATE.STOPPING,
    SERVER_STATE.FAILED,
  ]),

  [SERVER_STATE.STOPPING]: new Set([
    SERVER_STATE.STOPPED,
    SERVER_STATE.FAILED,
  ]),

  [SERVER_STATE.STOPPED]: new Set(),

  [SERVER_STATE.FAILED]: new Set([
    SERVER_STATE.STOPPING,
    SERVER_STATE.STOPPED,
  ]),
});

// =============================================================================
// 3. INTERNAL STATE
// =============================================================================

const shutdownOperations = new WeakMap();
const startupOperations = new WeakMap();

// =============================================================================
// 4. VALIDATION UTILITIES
// =============================================================================

/**
 * Validate and normalize a TCP port.
 *
 * @param {unknown} value
 * @returns {number}
 */
function normalizePort(value) {
  if (
    typeof value === 'string' &&
    value.trim() === ''
  ) {
    throw new TypeError(
      'PORT cannot be empty.'
    );
  }

  const port = Number(value);

  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65_535
  ) {
    throw new TypeError(
      'PORT must be an integer between 1 and 65535.'
    );
  }

  return port;
}

/**
 * Validate and normalize a hostname or IP binding value.
 *
 * @param {unknown} value
 * @returns {string}
 */
function normalizeHost(value) {
  if (typeof value !== 'string') {
    throw new TypeError(
      'HOST must be a string.'
    );
  }

  const host = value.trim();

  if (
    !host ||
    /[\u0000-\u0020\u007f]/.test(host)
  ) {
    throw new TypeError(
      'HOST is invalid.'
    );
  }

  return host;
}

/**
 * Validate a positive integer timeout or limit.
 *
 * @param {unknown} value
 * @param {string} name
 * @returns {number}
 */
function normalizePositiveInteger(value, name) {
  if (
    typeof value === 'string' &&
    value.trim() === ''
  ) {
    throw new TypeError(
      `${name} cannot be empty.`
    );
  }

  const normalized = Number(value);

  if (
    !Number.isSafeInteger(normalized) ||
    normalized < 1 ||
    normalized > 2_147_483_647
  ) {
    throw new TypeError(
      `${name} must be a positive integer.`
    );
  }

  return normalized;
}

/**
 * Validate and normalize server configuration.
 *
 * @param {object} options
 * @returns {Readonly<object>}
 */
function normalizeConfig(options = {}) {
  if (
    options === null ||
    typeof options !== 'object' ||
    Array.isArray(options)
  ) {
    throw new TypeError(
      'Server configuration must be an object.'
    );
  }

  const config = {
    ...DEFAULT_CONFIG,
    ...options,
  };

  const normalized = {
    host: normalizeHost(config.host),

    port: normalizePort(config.port),

    requestTimeout: normalizePositiveInteger(
      config.requestTimeout,
      'requestTimeout'
    ),

    headersTimeout: normalizePositiveInteger(
      config.headersTimeout,
      'headersTimeout'
    ),

    keepAliveTimeout: normalizePositiveInteger(
      config.keepAliveTimeout,
      'keepAliveTimeout'
    ),

    shutdownTimeout: normalizePositiveInteger(
      config.shutdownTimeout,
      'shutdownTimeout'
    ),

    maxRequestsPerSocket: normalizePositiveInteger(
      config.maxRequestsPerSocket,
      'maxRequestsPerSocket'
    ),
  };

  if (
    normalized.headersTimeout <=
    normalized.keepAliveTimeout
  ) {
    throw new TypeError(
      'headersTimeout must exceed keepAliveTimeout.'
    );
  }

  if (
    normalized.headersTimeout >
    normalized.requestTimeout
  ) {
    throw new TypeError(
      'headersTimeout must not exceed requestTimeout.'
    );
  }

  return Object.freeze(normalized);
}

/**
 * Validate an Express application.
 *
 * @param {unknown} app
 * @returns {Function}
 */
function validateApplication(app) {
  if (typeof app !== 'function') {
    throw new TypeError(
      'A valid Express application function is required.'
    );
  }

  return app;
}

/**
 * Validate logger methods.
 *
 * @param {object} logger
 * @returns {object}
 */
function validateLogger(logger) {
  if (
    !logger ||
    typeof logger !== 'object'
  ) {
    throw new TypeError(
      'A valid logger is required.'
    );
  }

  for (const method of ['info', 'warn', 'error']) {
    if (typeof logger[method] !== 'function') {
      throw new TypeError(
        `Logger must implement ${method}().`
      );
    }
  }

  return logger;
}

/**
 * Validate server context.
 *
 * @param {object} context
 * @returns {object}
 */
function validateServerContext(context) {
  if (
    !context ||
    typeof context !== 'object' ||
    !context.server ||
    typeof context.server.close !== 'function' ||
    typeof context.getState !== 'function' ||
    typeof context.setState !== 'function' ||
    !context.config
  ) {
    throw new TypeError(
      'A valid server context is required.'
    );
  }

  return context;
}

/**
 * Normalize error details for structured logging.
 *
 * @param {unknown} error
 * @returns {object}
 */
function normalizeError(error) {
  return {
    errorName: error?.name ?? 'UnknownError',
    errorCode: error?.code ?? null,
    message: error?.message ?? 'Unknown server error',
  };
}

// =============================================================================
// 5. LIFECYCLE STATE MANAGEMENT
// =============================================================================

/**
 * Validate lifecycle state transition.
 *
 * @param {string} currentState
 * @param {string} nextState
 * @returns {void}
 */
function validateStateTransition(currentState, nextState) {
  if (!VALID_STATES.has(nextState)) {
    throw new TypeError(
      `Invalid server lifecycle state: ${nextState}`
    );
  }

  const allowed = ALLOWED_TRANSITIONS[currentState];

  if (!allowed?.has(nextState)) {
    throw new Error(
      `Invalid server lifecycle transition: ${currentState} -> ${nextState}`
    );
  }
}

// =============================================================================
// 6. HTTP SERVER CREATION
// =============================================================================

/**
 * Create the HTTP server.
 *
 * This function does not start listening.
 *
 * @param {object} options
 * @param {Function} options.app
 * @param {object} [options.config]
 * @param {object} [options.logger]
 * @returns {object}
 */
function createHttpServer({
  app,
  config = {},
  logger = console,
} = {}) {
  validateApplication(app);
  validateLogger(logger);

  const normalizedConfig = normalizeConfig(config);

  const server = createServer(app);

  server.requestTimeout =
    normalizedConfig.requestTimeout;

  server.headersTimeout =
    normalizedConfig.headersTimeout;

  server.keepAliveTimeout =
    normalizedConfig.keepAliveTimeout;

  server.maxRequestsPerSocket =
    normalizedConfig.maxRequestsPerSocket;

  let state = SERVER_STATE.CREATED;

  let runtimeError = null;

  /**
   * Persistent server error handler.
   */
  function onServerError(error) {
    runtimeError = error;

    if (
      state === SERVER_STATE.RUNNING ||
      state === SERVER_STATE.STARTING
    ) {
      setState(SERVER_STATE.FAILED);
    }

    logger.error(
      '[Server] HTTP server error.',
      normalizeError(error)
    );
  }

  /**
   * Client connection error handler.
   */
  function onClientError(error, socket) {
    logger.warn(
      '[Server] Client connection error.',
      {
        errorCode: error?.code ?? null,
      }
    );

    if (
      socket &&
      !socket.destroyed &&
      socket.writable
    ) {
      socket.end(
        'HTTP/1.1 400 Bad Request\r\n' +
        'Connection: close\r\n' +
        'Content-Length: 0\r\n\r\n'
      );
    }
  }

  server.on('error', onServerError);
  server.on('clientError', onClientError);

  function getState() {
    return state;
  }

  function setState(nextState) {
    validateStateTransition(state, nextState);
    state = nextState;
  }

  function getLastError() {
    return runtimeError;
  }

  return Object.freeze({
    server,
    config: normalizedConfig,

    getState,
    setState,
    getLastError,
  });
}

// =============================================================================
// 7. HTTP SERVER STARTUP
// =============================================================================

/**
 * Start listening on the configured host and port.
 *
 * Concurrent startup attempts against the same context share one operation.
 *
 * @param {object} serverContext
 * @returns {Promise<object>}
 */
function listenServer(serverContext) {
  validateServerContext(serverContext);

  const existingOperation =
    startupOperations.get(serverContext);

  if (existingOperation) {
    return existingOperation;
  }

  if (
    serverContext.getState() !== SERVER_STATE.CREATED
  ) {
    return Promise.reject(
      new Error(
        `Cannot start server from state: ${serverContext.getState()}`
      )
    );
  }

  const {
    server,
    config,
    setState,
    getState,
    getLastError,
  } = serverContext;

  const operation = new Promise((resolve, reject) => {
    let settled = false;

    function cleanup() {
      server.off('listening', onListening);
      server.off('error', onStartupError);
    }

    function fail(error) {
      if (settled) return;

      settled = true;
      cleanup();

      if (
        getState() === SERVER_STATE.STARTING
      ) {
        setState(SERVER_STATE.FAILED);
      }

      reject(error);
    }

    function onStartupError(error) {
      fail(error);
    }

    function onListening() {
      if (settled) return;

      settled = true;
      cleanup();

      if (getState() !== SERVER_STATE.STARTING) {
        reject(
          getLastError() ??
          new Error(
            'Server entered an unexpected state during startup.'
          )
        );

        return;
      }

      setState(SERVER_STATE.RUNNING);

      resolve(serverContext);
    }

    setState(SERVER_STATE.STARTING);

    server.once('error', onStartupError);
    server.once('listening', onListening);

    try {
      server.listen(
        config.port,
        config.host
      );
    } catch (error) {
      fail(error);
    }
  });

  startupOperations.set(
    serverContext,
    operation
  );

  return operation;
}

/**
 * Create and start the HTTP server.
 *
 * @param {object} options
 * @param {Function} options.app
 * @param {object} [options.config]
 * @param {object} [options.logger]
 * @returns {Promise<object>}
 */
async function startServer({
  app,
  config = {},
  logger = console,
} = {}) {
  const context = createHttpServer({
    app,
    config,
    logger,
  });

  try {
    await listenServer(context);

    const address = context.server.address();

    logger.info(
      '[Server] HTTP server started.',
      {
        host: context.config.host,
        port: context.config.port,

        address:
          typeof address === 'object' && address
            ? address.address
            : null,

        family:
          typeof address === 'object' && address
            ? address.family
            : null,
      }
    );

    return context;
  } catch (error) {
    logger.error(
      '[Server] Startup failed.',
      normalizeError(error)
    );

    throw error;
  }
}

// =============================================================================
// 8. HTTP SERVER CLOSING
// =============================================================================

/**
 * Close an HTTP server safely.
 *
 * Existing connections are allowed to finish until the shutdown timeout.
 * Remaining connections are force-closed after the timeout.
 *
 * @param {import('node:http').Server} server
 * @param {object} options
 * @param {number} [options.timeout]
 * @param {object} [options.logger]
 * @returns {Promise<void>}
 */
async function closeHttpServer(
  server,
  {
    timeout = DEFAULT_CONFIG.shutdownTimeout,
    logger = console,
  } = {}
) {
  if (
    !server ||
    typeof server.close !== 'function'
  ) {
    throw new TypeError(
      'A valid HTTP server instance is required.'
    );
  }

  validateLogger(logger);

  const shutdownTimeout = normalizePositiveInteger(
    timeout,
    'shutdown timeout'
  );

  if (!server.listening) {
    return;
  }

  let timeoutHandle;
  let timedOut = false;

  const closePromise = new Promise((resolve, reject) => {
    try {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });

      // Close idle keep-alive connections immediately.
      server.closeIdleConnections?.();
    } catch (error) {
      reject(error);
    }
  });

  const timeoutPromise = new Promise((_, reject) => {
    timeoutHandle = setTimeout(() => {
      timedOut = true;

      logger.warn(
        '[Server] Graceful shutdown timed out. Closing remaining connections.'
      );

      server.closeAllConnections?.();

      reject(
        new Error(
          'HTTP server shutdown timed out.'
        )
      );
    }, shutdownTimeout);

    timeoutHandle.unref?.();
  });

  try {
    await Promise.race([
      closePromise,
      timeoutPromise,
    ]);
  } catch (error) {
    if (timedOut) {
      // Allow the close callback a short opportunity to complete
      // after forced connection termination.
      try {
        await closePromise;
      } catch {
        // Preserve the original timeout or close failure.
      }
    }

    throw error;
  } finally {
    clearTimeout(timeoutHandle);
  }
}

// =============================================================================
// 9. GRACEFUL SHUTDOWN
// =============================================================================

/**
 * Gracefully stop the HTTP server.
 *
 * Concurrent calls share the same shutdown promise.
 *
 * @param {object} options
 * @param {object} options.serverContext
 * @param {object} [options.logger]
 * @returns {Promise<void>}
 */
function shutdownServer({
  serverContext,
  logger = console,
} = {}) {
  validateServerContext(serverContext);
  validateLogger(logger);

  const existingOperation =
    shutdownOperations.get(serverContext);

  if (existingOperation) {
    return existingOperation;
  }

  const {
    server,
    config,
    setState,
    getState,
  } = serverContext;

  const currentState = getState();

  if (currentState === SERVER_STATE.STOPPED) {
    return Promise.resolve();
  }

  if (currentState === SERVER_STATE.CREATED) {
    setState(SERVER_STATE.STOPPED);
    return Promise.resolve();
  }

  if (currentState === SERVER_STATE.STARTING) {
    return Promise.reject(
      new Error(
        'Cannot shut down while server startup is still in progress.'
      )
    );
  }

  const operation = (async () => {
    if (
      getState() !== SERVER_STATE.STOPPING
    ) {
      setState(SERVER_STATE.STOPPING);
    }

    logger.info(
      '[Server] Graceful shutdown started.'
    );

    try {
      await closeHttpServer(server, {
        timeout: config.shutdownTimeout,
        logger,
      });

      setState(SERVER_STATE.STOPPED);

      logger.info(
        '[Server] HTTP server stopped.'
      );
    } catch (error) {
      setState(SERVER_STATE.FAILED);

      logger.error(
        '[Server] Graceful shutdown failed.',
        normalizeError(error)
      );

      throw error;
    }
  })();

  shutdownOperations.set(
    serverContext,
    operation
  );

  return operation;
}

// =============================================================================
// 10. PROCESS SHUTDOWN HANDLERS
// =============================================================================

/**
 * Install process signal handlers.
 *
 * onShutdown runs after HTTP connections have been closed.
 * Use it for database pools, queues, workers and other application resources.
 *
 * The returned function removes signal listeners.
 *
 * @param {object} options
 * @param {object} options.serverContext
 * @param {object} [options.logger]
 * @param {Function} [options.onShutdown]
 * @returns {Function}
 */
function installShutdownHandlers({
  serverContext,
  logger = console,
  onShutdown,
} = {}) {
  validateServerContext(serverContext);
  validateLogger(logger);

  if (
    onShutdown !== undefined &&
    typeof onShutdown !== 'function'
  ) {
    throw new TypeError(
      'onShutdown must be a function.'
    );
  }

  let shutdownPromise = null;

  async function handleSignal(signal) {
    if (shutdownPromise) {
      logger.warn(
        '[Server] Shutdown already in progress.',
        { signal }
      );

      return shutdownPromise;
    }

    shutdownPromise = (async () => {
      logger.info(
        '[Server] Shutdown signal received.',
        { signal }
      );

      try {
        await shutdownServer({
          serverContext,
          logger,
        });

        await onShutdown?.();

        process.exitCode = 0;

        logger.info(
          '[Server] Shutdown completed.',
          { signal }
        );
      } catch (error) {
        process.exitCode = 1;

        logger.error(
          '[Server] Shutdown handler failed.',
          {
            signal,
            ...normalizeError(error),
          }
        );
      }
    })();

    return shutdownPromise;
  }

  const onSigint = () => {
    void handleSignal('SIGINT');
  };

  const onSigterm = () => {
    void handleSignal('SIGTERM');
  };

  process.on('SIGINT', onSigint);
  process.on('SIGTERM', onSigterm);

  let removed = false;

  return function removeShutdownHandlers() {
    if (removed) return;

    removed = true;

    process.off('SIGINT', onSigint);
    process.off('SIGTERM', onSigterm);
  };
}

// =============================================================================
// 11. ENVIRONMENT CONFIGURATION
// =============================================================================

/**
 * Load and validate server configuration from environment variables.
 *
 * Supported variables:
 *   HOST
 *   PORT
 *   REQUEST_TIMEOUT
 *   HEADERS_TIMEOUT
 *   KEEP_ALIVE_TIMEOUT
 *   SHUTDOWN_TIMEOUT
 *   MAX_REQUESTS_PER_SOCKET
 *
 * @param {object} [env]
 * @returns {Readonly<object>}
 */
function getServerConfig(env = process.env) {
  if (
    !env ||
    typeof env !== 'object' ||
    Array.isArray(env)
  ) {
    throw new TypeError(
      'Environment configuration must be an object.'
    );
  }

  return normalizeConfig({
    host: env.HOST ?? DEFAULT_CONFIG.host,

    port: env.PORT ?? DEFAULT_CONFIG.port,

    requestTimeout:
      env.REQUEST_TIMEOUT ??
      DEFAULT_CONFIG.requestTimeout,

    headersTimeout:
      env.HEADERS_TIMEOUT ??
      DEFAULT_CONFIG.headersTimeout,

    keepAliveTimeout:
      env.KEEP_ALIVE_TIMEOUT ??
      DEFAULT_CONFIG.keepAliveTimeout,

    shutdownTimeout:
      env.SHUTDOWN_TIMEOUT ??
      DEFAULT_CONFIG.shutdownTimeout,

    maxRequestsPerSocket:
      env.MAX_REQUESTS_PER_SOCKET ??
      DEFAULT_CONFIG.maxRequestsPerSocket,
  });
}

// =============================================================================
// 12. PUBLIC EXPORTS
// =============================================================================

export {
  DEFAULT_CONFIG,
  SERVER_STATE,

  normalizeConfig,

  createHttpServer,
  startServer,
  closeHttpServer,
  shutdownServer,

  installShutdownHandlers,
  getServerConfig,
};

export default startServer;

// =============================================================================
// END OF FILE
// =============================================================================
