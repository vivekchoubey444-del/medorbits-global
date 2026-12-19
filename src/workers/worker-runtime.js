'use strict';

/**
 * MedOrbits Global
 * Worker: worker-runtime.js
 * Version: 3.2.2
 *
 * Generic runtime for background job workers.
 */

const logger = require('../utils/logger');

function createWorkerRuntime({
  name = 'medorbits-worker',
  handler,
  queue,
  intervalMs = 5000,
  batchSize = 10,
} = {}) {
  if (typeof handler !== 'function') {
    throw new TypeError('Worker handler is required.');
  }

  if (
    !queue ||
    typeof queue.claim !== 'function' ||
    typeof queue.complete !== 'function' ||
    typeof queue.fail !== 'function'
  ) {
    throw new TypeError('Queue must implement claim(), complete() and fail().');
  }

  let running = false;
  let stopped = true;
  let timer = null;
  let activeRun = null;

  async function processBatch() {
    const jobs = await queue.claim({ limit: batchSize });

    for (const job of jobs ?? []) {
      try {
        const result = await handler(job);
        await queue.complete(job, result);
      } catch (error) {
        logger.error?.(`${name}: job failed.`, {
          jobId: job?.id,
          message: error.message,
        });

        try {
          await queue.fail(job, error);
        } catch (queueError) {
          logger.error?.(`${name}: failed to update job status.`, {
            jobId: job?.id,
            message: queueError.message,
          });
        }
      }
    }
  }

  async function run() {
    if (running || stopped) return;

    running = true;

    try {
      await processBatch();
    } catch (error) {
      logger.error?.(`${name}: batch execution failed.`, {
        message: error.message,
      });
    } finally {
      running = false;
    }
  }

  function schedule() {
    if (stopped) return;

    timer = setTimeout(async () => {
      activeRun = run();

      try {
        await activeRun;
      } finally {
        activeRun = null;
        schedule();
      }
    }, intervalMs);

    timer.unref?.();
  }

  function start() {
    if (!stopped) return;

    stopped = false;
    schedule();

    logger.info?.(`${name} started.`);
  }

  async function stop() {
    stopped = true;

    if (timer) {
      clearTimeout(timer);
      timer = null;
    }

    if (activeRun) {
      await activeRun;
    }

    logger.info?.(`${name} stopped.`);
  }

  return Object.freeze({
    name,
    start,
    stop,
    run,
    getStatus: () => ({
      name,
      running,
      stopped,
    }),
  });
}

module.exports = {
  createWorkerRuntime,
};
