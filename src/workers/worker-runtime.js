/**
 * MedOrbits Global
 * File: src/workers/worker-runtime.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Shared runtime for background workers.
 *
 * Features:
 *   - Controlled worker lifecycle.
 *   - Configurable concurrency.
 *   - Job validation.
 *   - Retry handling.
 *   - Graceful shutdown.
 *   - Runtime statistics.
 *   - Structured logging.
 *
 * No automatic startup on import.
 */

import { randomUUID } from 'node:crypto';

export const WORKER_STATE = Object.freeze({
  CREATED: 'created',
  RUNNING: 'running',
  STOPPING: 'stopping',
  STOPPED: 'stopped',
  FAILED: 'failed'
});

const DEFAULT_CONFIG = Object.freeze({
  name: 'medorbits-worker',
  concurrency: 1,
  maxRetries: 2,
  retryDelayMs: 1000,
  shutdownTimeoutMs: 15000,
  enabled: true
});

function createLogger(logger = console, name = 'worker') {
  function write(level, message, metadata = {}) {
    logger[level]?.(`[${name}] ${message}`, metadata);
  }

  return {
    info: (message, metadata) => write('info', message, metadata),
    warn: (message, metadata) => write('warn', message, metadata),
    error: (message, metadata) => write('error', message, metadata)
  };
}

function normalizeConfig(config = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('Worker configuration must be an object.');
  }

  const settings = {
    ...DEFAULT_CONFIG,
    ...config
  };

  if (
    typeof settings.name !== 'string' ||
    settings.name.trim() === ''
  ) {
    throw new TypeError('Worker name is required.');
  }

  for (const key of ['concurrency', 'shutdownTimeoutMs']) {
    if (!Number.isInteger(settings[key]) || settings[key] < 1) {
      throw new RangeError(`${key} must be a positive integer.`);
    }
  }

  if (
    !Number.isInteger(settings.maxRetries) ||
    settings.maxRetries < 0
  ) {
    throw new RangeError('maxRetries must be a non-negative integer.');
  }

  if (
    !Number.isFinite(settings.retryDelayMs) ||
    settings.retryDelayMs < 0
  ) {
    throw new RangeError('retryDelayMs must be non-negative.');
  }

  return settings;
}

function sleep(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function createDeferred() {
  let resolve;

  const promise = new Promise((done) => {
    resolve = done;
  });

  return { promise, resolve };
}

export function createWorkerRuntime({
  config = {},
  processor,
  validateJob = (job) => job,
  logger = console
} = {}) {
  const settings = normalizeConfig(config);
  const log = createLogger(logger, settings.name);

  if (typeof processor !== 'function') {
    throw new TypeError('Worker processor must be a function.');
  }

  if (typeof validateJob !== 'function') {
    throw new TypeError('validateJob must be a function.');
  }

  let state = WORKER_STATE.CREATED;
  let activeJobs = 0;
  let acceptedJobs = 0;
  let completedJobs = 0;
  let failedJobs = 0;
  let retryCount = 0;
  let shutdownPromise = null;

  const queue = [];
  const activeTasks = new Set();
  const idleWaiters = new Set();

  function notifyIdle() {
    if (activeJobs === 0 && queue.length === 0) {
      for (const resolve of idleWaiters) {
        resolve();
      }

      idleWaiters.clear();
    }
  }

  function waitForIdle() {
    if (activeJobs === 0 && queue.length === 0) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      idleWaiters.add(resolve);
    });
  }

  function getStats() {
    return {
      name: settings.name,
      state,
      concurrency: settings.concurrency,
      queued: queue.length,
      active: activeJobs,
      accepted: acceptedJobs,
      completed: completedJobs,
      failed: failedJobs,
      retries: retryCount
    };
  }

  async function executeJob(item) {
    const { job, id, resolve, reject } = item;

    activeJobs += 1;
    const startedAt = Date.now();

    try {
      let result;
      let lastError;

      for (
        let attempt = 1;
        attempt <= settings.maxRetries + 1;
        attempt += 1
      ) {
        try {
          result = await processor(job, {
            jobId: id,
            attempt,
            workerName: settings.name,
            signal: item.controller.signal
          });

          lastError = null;
          break;
        } catch (error) {
          lastError = error;

          if (
            item.controller.signal.aborted ||
            attempt > settings.maxRetries
          ) {
            break;
          }

          retryCount += 1;

          log.warn('Job attempt failed; retrying.', {
            jobId: id,
            attempt,
            code: error.code ?? 'WORKER_JOB_FAILED'
          });

          await sleep(settings.retryDelayMs * attempt);
        }
      }

      if (lastError) {
        failedJobs += 1;

        log.error('Job failed.', {
          jobId: id,
          durationMs: Date.now() - startedAt,
          message: lastError.message
        });

        reject(lastError);
      } else {
        completedJobs += 1;

        log.info('Job completed.', {
          jobId: id,
          durationMs: Date.now() - startedAt
        });

        resolve({
          jobId: id,
          result,
          durationMs: Date.now() - startedAt
        });
      }
    } catch (error) {
      failedJobs += 1;
      reject(error);
    } finally {
      activeJobs -= 1;
      activeTasks.delete(item);
      pump();
      notifyIdle();
    }
  }

  function pump() {
    while (
      state === WORKER_STATE.RUNNING &&
      activeJobs < settings.concurrency &&
      queue.length > 0
    ) {
      const item = queue.shift();

      if (item.controller.signal.aborted) {
        item.reject(
          new Error('Job was cancelled before execution.')
        );
        continue;
      }

      const task = executeJob(item);
      activeTasks.add(item);

      // executeJob handles and reports its own failures.
      void task.catch((error) => {
        log.error('Unexpected worker execution error.', {
          jobId: item.id,
          message: error.message
        });
      });
    }

    notifyIdle();
  }

  function start() {
    if (!settings.enabled) {
      throw new Error('Worker is disabled.');
    }

    if (state !== WORKER_STATE.CREATED) {
      throw new Error(`Cannot start worker from state: ${state}`);
    }

    state = WORKER_STATE.RUNNING;

    log.info('Worker started.', {
      concurrency: settings.concurrency
    });

    pump();

    return getStats();
  }

  function submit(job) {
    if (state !== WORKER_STATE.RUNNING) {
      return Promise.reject(
        new Error(`Worker is not accepting jobs: ${state}`)
      );
    }

    let validatedJob;

    try {
      validatedJob = validateJob(job);
    } catch (error) {
      return Promise.reject(error);
    }

    const id = randomUUID();

    const promise = new Promise((resolve, reject) => {
      const controller = new AbortController();

      queue.push({
        id,
        job: validatedJob,
        resolve,
        reject,
        controller
      });

      acceptedJobs += 1;
    });

    pump();

    return promise;
  }

  function cancelQueuedJobs(reason = 'Worker is stopping.') {
    const pending = queue.splice(0);

    for (const item of pending) {
      item.controller.abort(reason);
      item.reject(new Error(reason));
    }

    notifyIdle();
  }

  async function shutdown({ timeoutMs } = {}) {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    if (state === WORKER_STATE.STOPPED) {
      return getStats();
    }

    if (state === WORKER_STATE.CREATED) {
      state = WORKER_STATE.STOPPED;
      return getStats();
    }

    if (state === WORKER_STATE.FAILED) {
      return getStats();
    }

    state = WORKER_STATE.STOPPING;
    cancelQueuedJobs();

    const timeout = timeoutMs ?? settings.shutdownTimeoutMs;

    if (!Number.isInteger(timeout) || timeout < 1) {
      throw new RangeError('Shutdown timeout must be positive.');
    }

    shutdownPromise = (async () => {
      let timer;

      try {
        const completed = await Promise.race([
          waitForIdle().then(() => true),
          new Promise((resolve) => {
            timer = setTimeout(() => resolve(false), timeout);
          })
        ]);

        if (!completed) {
          for (const item of activeTasks) {
            item.controller.abort('Worker shutdown timeout.');
          }

          log.warn('Worker shutdown timed out.', getStats());
        }

        state = WORKER_STATE.STOPPED;

        log.info('Worker stopped.', getStats());

        return getStats();
      } finally {
        clearTimeout(timer);
      }
    })();

    return shutdownPromise;
  }

  return Object.freeze({
    start,
    submit,
    shutdown,
    waitForIdle,
    getStats,
    getState: () => state
  });
}

export { DEFAULT_CONFIG, normalizeConfig };

export default createWorkerRuntime;
