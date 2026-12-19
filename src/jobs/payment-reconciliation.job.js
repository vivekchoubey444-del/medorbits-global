'use strict';

import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  intervalMs: 15 * 60 * 1000,
  batchSize: 100,
  retryAttempts: 3,
  retryDelayMs: 5000,
});

let running = false;
let stopped = true;
let timer = null;
let activeRun = null;

function normalizeConfig(config = {}) {
  const result = { ...DEFAULT_CONFIG, ...config };

  for (const key of [
    'intervalMs',
    'batchSize',
    'retryAttempts',
    'retryDelayMs',
  ]) {
    if (!Number.isInteger(result[key]) || result[key] < 1) {
      throw new TypeError(`${key} must be a positive integer.`);
    }
  }

  if (typeof result.enabled !== 'boolean') {
    throw new TypeError('enabled must be a boolean.');
  }

  return Object.freeze(result);
}

function validateDependencies(dependencies) {
  if (!dependencies || typeof dependencies !== 'object') {
    throw new TypeError('Payment reconciliation dependencies are required.');
  }

  if (
    typeof dependencies.paymentRepository?.findUnreconciledPayments !==
    'function'
  ) {
    throw new TypeError(
      'paymentRepository.findUnreconciledPayments must be a function.',
    );
  }

  if (
    typeof dependencies.paymentGateway?.fetchTransactionStatus !==
    'function'
  ) {
    throw new TypeError(
      'paymentGateway.fetchTransactionStatus must be a function.',
    );
  }

  if (
    typeof dependencies.paymentRepository?.recordReconciliation !==
    'function'
  ) {
    throw new TypeError(
      'paymentRepository.recordReconciliation must be a function.',
    );
  }

  return dependencies;
}

async function withRetry(operation, config, logger, paymentId) {
  let lastError;

  for (let attempt = 1; attempt <= config.retryAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      logger?.warn?.('Payment reconciliation attempt failed.', {
        paymentId,
        attempt,
        error: error.message,
      });

      if (attempt < config.retryAttempts) {
        await delay(config.retryDelayMs);
      }
    }
  }

  throw lastError;
}

/**
 * Reconcile local payment records against the payment gateway.
 *
 * Repository contract:
 * findUnreconciledPayments({ limit, asOf })
 *
 * Gateway contract:
 * fetchTransactionStatus({ providerReference })
 *
 * Repository contract:
 * recordReconciliation({
 *   paymentId,
 *   gatewayStatus,
 *   gatewayReference,
 *   reconciledAt
 * })
 */
export async function runPaymentReconciliation(
  dependencies,
  options = {},
) {
  const deps = validateDependencies(dependencies);
  const config = normalizeConfig(options.config);
  const logger = deps.logger ?? console;

  if (!config.enabled) {
    return {
      skipped: true,
      reason: 'Job disabled.',
      processed: 0,
      reconciled: 0,
      failed: 0,
      manualReview: 0,
    };
  }

  if (running) {
    return {
      skipped: true,
      reason: 'Payment reconciliation is already running.',
      processed: 0,
      reconciled: 0,
      failed: 0,
      manualReview: 0,
    };
  }

  running = true;

  const result = {
    skipped: false,
    processed: 0,
    reconciled: 0,
    failed: 0,
    manualReview: 0,
  };

  try {
    const payments =
      await deps.paymentRepository.findUnreconciledPayments({
        limit: config.batchSize,
        asOf: new Date(),
      });

    if (!Array.isArray(payments)) {
      throw new TypeError(
        'findUnreconciledPayments must return an array.',
      );
    }

    for (const payment of payments) {
      result.processed += 1;

      if (!payment?.id || !payment?.providerReference) {
        result.failed += 1;

        logger?.error?.('Invalid payment reconciliation record.', {
          paymentId: payment?.id ?? null,
        });

        continue;
      }

      try {
        const gatewayResult = await withRetry(
          () => deps.paymentGateway.fetchTransactionStatus({
            providerReference: payment.providerReference,
          }),
          config,
          logger,
          payment.id,
        );

        if (
          !gatewayResult ||
          typeof gatewayResult.status !== 'string'
        ) {
          throw new TypeError('Invalid payment gateway response.');
        }

        const allowedStatuses = new Set([
          'pending',
          'authorized',
          'captured',
          'failed',
          'cancelled',
          'refunded',
          'partially_refunded',
        ]);

        if (!allowedStatuses.has(gatewayResult.status)) {
          result.manualReview += 1;

          logger?.warn?.('Unknown gateway payment status requires review.', {
            paymentId: payment.id,
          });

          continue;
        }

        await deps.paymentRepository.recordReconciliation({
          paymentId: payment.id,
          gatewayStatus: gatewayResult.status,
          gatewayReference: gatewayResult.reference ?? null,
          reconciledAt: new Date(),
        });

        result.reconciled += 1;
      } catch (error) {
        result.failed += 1;

        logger?.error?.('Payment reconciliation failed.', {
          paymentId: payment.id,
          error: error.message,
        });
      }
    }

    logger?.info?.('Payment reconciliation completed.', result);

    return result;
  } finally {
    running = false;
  }
}

/**
 * Start recurring payment reconciliation.
 */
export function startPaymentReconciliationJob(
  dependencies,
  options = {},
) {
  const config = normalizeConfig(options.config);

  validateDependencies(dependencies);

  if (!config.enabled) {
    return {
      stop: async () => {},
      getStatus: () => 'disabled',
    };
  }

  if (!stopped) {
    throw new Error('Payment reconciliation job is already running.');
  }

  stopped = false;

  const logger = dependencies.logger ?? console;

  const scheduleNext = () => {
    if (stopped) return;

    timer = setTimeout(async () => {
      activeRun = runPaymentReconciliation(
        dependencies,
        { config },
      );

      try {
        await activeRun;
      } catch (error) {
        logger?.error?.('Payment reconciliation execution failed.', {
          error: error.message,
        });
      } finally {
        activeRun = null;
        scheduleNext();
      }
    }, config.intervalMs);

    timer.unref?.();
  };

  activeRun = runPaymentReconciliation(dependencies, { config })
    .catch((error) => {
      logger?.error?.('Initial payment reconciliation failed.', {
        error: error.message,
      });
    })
    .finally(() => {
      activeRun = null;
      scheduleNext();
    });

  return {
    stop: async () => {
      stopped = true;

      if (timer) {
        clearTimeout(timer);
        timer = null;
      }

      if (activeRun) {
        await activeRun;
      }
    },

    getStatus: () => (
      stopped ? 'stopped' : running ? 'running' : 'scheduled'
    ),
  };
}

export { DEFAULT_CONFIG };

export default startPaymentReconciliationJob;
