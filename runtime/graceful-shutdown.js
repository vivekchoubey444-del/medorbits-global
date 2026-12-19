'use strict';

/**
 * MedOrbits Global
 * Runtime: graceful-shutdown.js
 * Version: 3.2.2
 *
 * Coordinates graceful application shutdown.
 */

const logger = require('../utils/logger');

const DEFAULT_TIMEOUT = 15000;

function createGracefulShutdown(options = {}) {
  const {
    server,
    services = [],
    timeoutMs = DEFAULT_TIMEOUT,
    exit = (code) => process.exit(code),
  } = options;

  let shuttingDown = false;
  let shutdownPromise = null;

  async function shutdown(signal = 'SHUTDOWN') {
    if (shutdownPromise) return shutdownPromise;

    shuttingDown = true;

    shutdownPromise = (async () => {
      logger.info?.(`Received ${signal}. Starting graceful shutdown.`);

      let failed = false;
      let timeout;

      const forceTimeout = new Promise((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error('Shutdown timed out.')),
          timeoutMs
        );

        timeout.unref?.();
      });

      const cleanup = async () => {
        if (server?.listening) {
          await new Promise((resolve, reject) => {
            server.close((error) => {
              if (error) reject(error);
              else resolve();
            });
          });
        }

        for (const service of [...services].reverse()) {
          if (typeof service?.close === 'function') {
            await service.close();
          } else if (typeof service?.stop === 'function') {
            await service.stop();
          }
        }
      };

      try {
        await Promise.race([cleanup(), forceTimeout]);

        logger.info?.('Graceful shutdown completed.');
      } catch (error) {
        failed = true;

        logger.error?.('Graceful shutdown failed.', {
          message: error.message,
        });
      } finally {
        clearTimeout(timeout);
      }

      return {
        success: !failed,
        exitCode: failed ? 1 : 0,
      };
    })();

    return shutdownPromise;
  }

  function register() {
    const signals = ['SIGTERM', 'SIGINT'];

    for (const signal of signals) {
      process.once(signal, async () => {
        const result = await shutdown(signal);
        exit(result.exitCode);
      });
    }

    process.once('uncaughtException', async (error) => {
      logger.error?.('Uncaught exception.', {
        message: error.message,
      });

      const result = await shutdown('uncaughtException');
      exit(result.exitCode || 1);
    });

    process.once('unhandledRejection', async (reason) => {
      logger.error?.('Unhandled promise rejection.', {
        message: reason instanceof Error
          ? reason.message
          : 'Unhandled rejection',
      });

      const result = await shutdown('unhandledRejection');
      exit(result.exitCode || 1);
    });
  }

  return Object.freeze({
    shutdown,
    register,
    get isShuttingDown() {
      return shuttingDown;
    },
  });
}

module.exports = {
  DEFAULT_TIMEOUT,
  createGracefulShutdown,
};
