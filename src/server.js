'use strict';

/**
 * =============================================================================
 * MEDORBITS -- HTTP SERVER LIFECYCLE
 * =============================================================================
 *
 * File: /mobile/src/server.js
 * Version: 1.2.0
 *
 * Responsibilities:
 *   - Create the Node.js HTTP server.
 *   - Start the Express application.
 *   - Validate runtime configuration.
 *   - Handle startup failures.
 *   - Configure HTTP server timeouts.
 *   - Support graceful shutdown.
 *   - Close active connections safely.
 *   - Prevent duplicate shutdown operations.
 *
 * Architecture:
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
 * IMPORTANT:
 *   - This module does not create a second Express application.
 *   - This module does not register application routes.
 *   - This module does not connect directly to a database.
 *   - This module does not listen automatically when imported.
 *   - Database initialization belongs to the application/bootstrap layer.
 *   - Shutdown handlers must be installed by the executable entrypoint.
 *
 * Runtime:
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

// =============================================================================
// 3. INTERNAL STATE
// =============================================================================

const shutdownOperations = new WeakMap();

// =============================================================================
// 4. VALIDATION UTILITIES
// =============================================================================

/**
 * Validate a TCP port.
 *
 * @param {unknown} value
 * @returns {number}
 */
function normalizePort(value) {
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
 * Validate a hostname or IP binding value.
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
function normalizeTimeout(value, name) {
  const timeout = Number(value);

  if (
    !Number.isSafeInteger(timeout) ||
    timeout < 1 ||
    timeout > 2_147_483_647
  ) {
    throw new TypeError(
      `${name} must be a positive integer.`
    );
  }

  return timeout;
}

/**
 * Normalize server configuration.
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

    requestTimeout: normalizeTimeout(
      config.requestTimeout,
      'requestTimeout'
    ),

    headersTimeout: normalizeTimeout(
      config.headersTimeout,
      'headersTimeout'
    ),

    keepAliveTimeout: normalizeTimeout(
      config.keepAliveTimeout,
      'keepAliveTimeout'
    ),

    shutdownTimeout: normalizeTimeout(
      config.shutdownTimeout,
      'shutdownTimeout'
    ),

    maxRequestsPerSocket: normalizeTimeout(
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

  return Object.freeze(normalized);
}

/**
 * Validate the Express application.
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
 * Validate a server context.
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

// =============================================================================
// 5. HTTP SERVER CREATION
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

  server.on('error', (error) => {
    if (
      state !== SERVER_STATE.STOPPING &&
      state !== SERVER_STATE.STOPPED
    ) {
      state = SERVER_STATE.FAILED;
    }

    logger.error('[Server] HTTP server error.', {
      errorName: error?.name ?? 'UnknownError',
      errorCode: error?.code ?? null,
      message: error?.message ?? 'Unknown server error',
    });
  });

  server.on('clientError', (error, socket) => {
    logger.warn('[Server] Client connection error.', {
      errorCode: error?.code ?? null,
    });

    if (!socket.destroyed && socket.writable) {
      socket.end(
        'HTTP/1.1 400 Bad Request\r\n' +
        'Connection: close\r\n' +
        'Content-Length: 0\r\n\r\n'
      );
    }
  });

  function getState() {
    return state;
  }

  function setState(nextState) {
    if (
      !Object.values(SERVER_STATE).includes(nextState)
    ) {
      throw new TypeError(
        'Invalid server lifecycle state.'
      );
    }

    state = nextState;
  }

  return Object.freeze({
    server,
    config: normalizedConfig,
    getState,
    setState,
  });
}

// =============================================================================
// 6. HTTP SERVER STARTUP
// =============================================================================

/**
 * Start the HTTP server.
 *
 * Returns the complete server context.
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

  const {
    server,
    config: normalizedConfig,
    setState,
  } = context;

  setState(SERVER_STATE.STARTING);

  try {
    await new Promise((resolve, reject) => {
      function onError(error) {
        server.off('listening', onListening);
        reject(error);
      }

      function onListening() {
        server.off('error', onError);
        resolve();
      }

      server.once('error', onError);
      server.once('listening', onListening);

      server.listen(
        normalizedConfig.port,
        normalizedConfig.host
      );
    });

    setState(SERVER_STATE.RUNNING);

    const address = server.address();

    logger.info('[Server] HTTP server started.', {
      host: normalizedConfig.host,
      port: normalizedConfig.port,
      address:
        typeof address === 'object' && address
          ? address.address
          : null,
    });

    return context;
  } catch (error) {
    setState(SERVER_STATE.FAILED);

    logger.error('[Server] Startup failed.', {
      errorName: error?.name ?? 'UnknownError',
      errorCode: error?.code ?? null,
      message: error?.message ?? 'Unknown server error',
    });

    throw error;
  }
}

// =============================================================================
// 7. HTTP SERVER CLOSING
// =============================================================================

/**
 * Close an HTTP server safely.
 *
 * @param {import('node:http').Server} server
 * @param {object} options
 * @param {number} options.timeout
 * @param {object} options.logger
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

  const shutdownTimeout = normalizeTimeout(
    timeout,
    'shutdown timeout'
  );

  if (!server.listening) {
    return;
  }

  let timeoutHandle;

  const closePromise = new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });

  server.closeIdleConnections?.();

  const timeoutPromise = new Promise((_, reject) => {
    timeoutHandle = setTimeout(() => {
      logger.warn(
        '[Server] Graceful shutdown timed out; closing remaining connections.'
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
  } finally {
    clearTimeout(timeoutHandle);
  }
}

// =============================================================================
// 8. GRACEFUL SHUTDOWN
// =============================================================================

/**
 * Gracefully stop the HTTP server.
 *
 * Concurrent calls share the same shutdown operation.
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

  if (currentState === SERVER_STATE.STOPPING) {
    return Promise.resolve();
  }

  if (currentState === SERVER_STATE.CREATED) {
    setState(SERVER_STATE.STOPPED);
    return Promise.resolve();
  }

  const operation = (async () => {
    setState(SERVER_STATE.STOPPING);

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
        {
          errorName: error?.name ?? 'UnknownError',
          message: error?.message ?? 'Unknown shutdown error',
        }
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
// 9. PROCESS SHUTDOWN HANDLERS
// =============================================================================

/**
 * Install process shutdown handlers.
 *
 * onShutdown runs after HTTP connections have been closed.
 * Use it for application-level cleanup such as database disconnection.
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
        logger.error(
          '[Server] Shutdown handler failed.',
          {
            signal,
            errorName: error?.name ?? 'UnknownError',
            message: error?.message ?? 'Unknown shutdown error',
          }
        );

        process.exitCode = 1;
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

  return function removeShutdownHandlers() {
    process.off('SIGINT', onSigint);
    process.off('SIGTERM', onSigterm);
  };
}

// =============================================================================
// 10. ENVIRONMENT CONFIGURATION
// =============================================================================

/**
 * Runtime configuration from environment variables.
 *
 * @param {object} env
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
// 11. PUBLIC EXPORTS
// =============================================================================

export {
  DEFAULT_CONFIG,
  SERVER_STATE,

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
