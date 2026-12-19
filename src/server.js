'use strict';

/**
 * =============================================================================
 * MEDORBITS -- HTTP SERVER LIFECYCLE
 * =============================================================================
 *
 * File: src/server.js
 * Version: 1.0.0
 *
 * Responsibilities:
 *   - Create the Node.js HTTP server.
 *   - Start the Express application.
 *   - Validate runtime configuration.
 *   - Handle startup failures.
 *   - Configure HTTP server timeouts.
 *   - Support graceful shutdown.
 *   - Close active connections safely.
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
 *
 * Runtime:
 *   Node.js 20+
 *   Express 5 compatible
 *   ES modules
 * =============================================================================
 */

import { createServer } from 'node:http';

/**
 * Default server configuration.
 */
const DEFAULT_CONFIG = Object.freeze({
  host: '0.0.0.0',
  port: 3000,

  requestTimeout: 120_000,
  headersTimeout: 30_000,
  keepAliveTimeout: 65_000,
  shutdownTimeout: 15_000,

  maxRequestsPerSocket: 1_000,
});

/**
 * Server lifecycle states.
 */
const SERVER_STATE = Object.freeze({
  CREATED: 'created',
  STARTING: 'starting',
  RUNNING: 'running',
  STOPPING: 'stopping',
  STOPPED: 'stopped',
  FAILED: 'failed',
});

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
    throw new TypeError('HOST must be a string.');
  }

  const host = value.trim();

  if (
    !host ||
    /[\u0000-\u0020\u007f]/.test(host)
  ) {
    throw new TypeError('HOST is invalid.');
  }

  return host;
}

/**
 * Validate a positive timeout value.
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
 * Express applications are callable request handlers.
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
  if (!logger || typeof logger !== 'object') {
    throw new TypeError('A valid logger is required.');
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

  /**
   * Handle low-level HTTP server errors.
   */
  server.on('error', (error) => {
    state = SERVER_STATE.FAILED;

    logger.error('[Server] HTTP server error.', {
      errorName: error?.name ?? 'UnknownError',
      errorCode: error?.code ?? null,
      message: error?.message ?? 'Unknown server error',
    });
  });

  /**
   * Report HTTP connections that close prematurely.
   */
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

  /**
   * Expose lifecycle information without allowing callers
   * to directly mutate the internal state.
   */
  function getState() {
    return state;
  }

  function setState(nextState) {
    state = nextState;
  }

  return Object.freeze({
    server,
    config: normalizedConfig,
    getState,
    setState,
  });
}

/**
 * Start the HTTP server.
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

    return Object.freeze({
      server,
      config: normalizedConfig,
      state: SERVER_STATE.RUNNING,
    });
  } catch (error) {
    setState(SERVER_STATE.FAILED);

    logger.error('[Server] Startup failed.', {
      errorName: error?.name ?? 'UnknownError',
      errorCode: error?.code ?? null,
      message: error?.message ?? 'Unknown startup error',
    });

    throw error;
  }
}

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
  if (!server || typeof server.close !== 'function') {
    throw new TypeError(
      'A valid HTTP server instance is required.'
    );
  }

  if (!server.listening) {
    return;
  }

  const shutdownTimeout = normalizeTimeout(
    timeout,
    'shutdown timeout'
  );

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

  /**
   * Stop idle keep-alive connections where supported.
   */
  server.closeIdleConnections?.();

  const timeoutPromise = new Promise((_, reject) => {
    timeoutHandle = setTimeout(() => {
      logger.warn(
        '[Server] Graceful shutdown timed out; closing remaining connections.'
      );

      server.closeAllConnections?.();

      reject(
        new Error('HTTP server shutdown timed out.')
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

/**
 * Gracefully stop the HTTP server.
 *
 * @param {object} options
 * @param {object} options.serverContext
 * @param {object} [options.logger]
 * @returns {Promise<void>}
 */
async function shutdownServer({
  serverContext,
  logger = console,
} = {}) {
  if (
    !serverContext ||
    !serverContext.server ||
    typeof serverContext.setState !== 'function'
  ) {
    throw new TypeError(
      'A valid server context is required.'
    );
  }

  const {
    server,
    config,
    setState,
    getState,
  } = serverContext;

  const currentState = getState();

  if (
    currentState === SERVER_STATE.STOPPED ||
    currentState === SERVER_STATE.STOPPING
  ) {
    return;
  }

  if (currentState === SERVER_STATE.CREATED) {
    setState(SERVER_STATE.STOPPED);
    return;
  }

  setState(SERVER_STATE.STOPPING);

  logger.info('[Server] Graceful shutdown started.');

  try {
    await closeHttpServer(server, {
      timeout: config.shutdownTimeout,
      logger,
    });

    setState(SERVER_STATE.STOPPED);

    logger.info('[Server] HTTP server stopped.');
  } catch (error) {
    setState(SERVER_STATE.FAILED);

    logger.error('[Server] Graceful shutdown failed.', {
      errorName: error?.name ?? 'UnknownError',
      message: error?.message ?? 'Unknown shutdown error',
    });

    throw error;
  }
}

/**
 * Install process shutdown handlers.
 *
 * Call this from the executable root entrypoint, not automatically
 * when this module is imported.
 *
 * @param {object} options
 * @param {object} options.serverContext
 * @param {object} [options.logger]
 * @param {Function} [options.onShutdown]
 * @returns {Function} Removes installed process listeners.
 */
function installShutdownHandlers({
  serverContext,
  logger = console,
  onShutdown,
} = {}) {
  if (!serverContext) {
    throw new TypeError(
      'A server context is required.'
    );
  }

  let shutdownPromise = null;

  async function handleSignal(signal) {
    if (shutdownPromise) {
      logger.warn(
        '[Server] Shutdown already in progress.',
        { signal }
      );

      return;
    }

    shutdownPromise = (async () => {
      logger.info('[Server] Shutdown signal received.', {
        signal,
      });

      try {
        await onShutdown?.();

        await shutdownServer({
          serverContext,
          logger,
        });

        process.exitCode = 0;
      } catch (error) {
        logger.error('[Server] Shutdown handler failed.', {
          signal,
          errorName: error?.name ?? 'UnknownError',
        });

        process.exitCode = 1;
      }
    })();

    await shutdownPromise;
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

/**
 * Runtime configuration from environment variables.
 *
 * @param {object} env
 * @returns {object}
 */
function getServerConfig(env = process.env) {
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
