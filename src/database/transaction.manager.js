/**
 * =============================================================================
 * MEDORBITS GLOBAL | DATABASE TRANSACTION MANAGER
 * File: src/database/transaction.manager.js
 * Version: 1.0.0
 *
 * Purpose:
 *   - Centralized transaction orchestration.
 *   - Transaction isolation and read-only support.
 *   - Controlled retry for transient database failures.
 *   - Transaction lifecycle callbacks.
 *   - Consistent transaction error handling.
 *
 * Architecture:
 *   transaction.manager.js
 *       └── connection.utils.js
 *               └── Shared PostgreSQL pool
 *
 * Security:
 *   - No independent database pool.
 *   - No credentials exposed.
 *   - Parameterized SQL is recommended.
 * =============================================================================
 */

import {
  executeTransaction,
} from './connection.utils.js';

export const TRANSACTION_MANAGER_IDENTITY = Object.freeze({
  name: 'MedOrbits Transaction Manager',
  version: '1.0.0',
  module: 'transaction.manager',
  provider: 'postgresql',
});

export const TRANSACTION_ISOLATION_LEVELS = Object.freeze({
  READ_UNCOMMITTED: 'READ UNCOMMITTED',
  READ_COMMITTED: 'READ COMMITTED',
  REPEATABLE_READ: 'REPEATABLE READ',
  SERIALIZABLE: 'SERIALIZABLE',
});

export const TRANSACTION_STATUS = Object.freeze({
  PENDING: 'pending',
  ACTIVE: 'active',
  COMMITTED: 'committed',
  ROLLED_BACK: 'rolled_back',
  FAILED: 'failed',
});

export const TRANSACTION_MANAGER_CONFIG = Object.freeze({
  defaultIsolationLevel:
    TRANSACTION_ISOLATION_LEVELS.READ_COMMITTED,

  defaultReadOnly: false,

  retry: Object.freeze({
    enabled: true,
    maxAttempts: 3,
    retryDelayMs: 150,
    maxRetryDelayMs: 1500,
    retryableCodes: Object.freeze([
      '40001', // Serialization failure
      '40P01', // Deadlock detected
      '55P03', // Lock not available
    ]),
  }),

  lifecycle: Object.freeze({
    enabled: true,
    captureDuration: true,
  }),

  validation: Object.freeze({
    requireCallback: true,
    validateIsolationLevel: true,
  }),
});

export class TransactionManagerError extends Error {
  constructor(message, options = {}) {
    super(message, {
      cause: options.cause,
    });

    this.name = 'TransactionManagerError';
    this.code = options.code ?? 'TRANSACTION_MANAGER_ERROR';
    this.status = options.status ?? TRANSACTION_STATUS.FAILED;
    this.attempt = options.attempt ?? 1;
    this.retryable = options.retryable ?? false;
  }
}

function validateIsolationLevel(level) {
  return Object.values(TRANSACTION_ISOLATION_LEVELS).includes(
    level,
  );
}

function validateOptions(options = {}) {
  if (
    options.isolationLevel !== undefined &&
    !validateIsolationLevel(options.isolationLevel)
  ) {
    throw new TransactionManagerError(
      'Invalid transaction isolation level.',
      {
        code: 'INVALID_ISOLATION_LEVEL',
      },
    );
  }

  if (
    options.maxAttempts !== undefined &&
    (
      !Number.isInteger(options.maxAttempts) ||
      options.maxAttempts < 1 ||
      options.maxAttempts > 10
    )
  ) {
    throw new TransactionManagerError(
      'Transaction maxAttempts must be an integer between 1 and 10.',
      {
        code: 'INVALID_MAX_ATTEMPTS',
      },
    );
  }

  if (
    options.retryDelayMs !== undefined &&
    (
      !Number.isFinite(options.retryDelayMs) ||
      options.retryDelayMs < 0
    )
  ) {
    throw new TransactionManagerError(
      'Transaction retryDelayMs must be a non-negative number.',
      {
        code: 'INVALID_RETRY_DELAY',
      },
    );
  }
}

function getErrorCode(error) {
  return (
    error?.code ??
    error?.cause?.code ??
    error?.originalError?.code ??
    null
  );
}

function isRetryableError(error, retryableCodes) {
  const code = getErrorCode(error);

  return Boolean(
    code && retryableCodes.includes(code),
  );
}

function delay(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function calculateRetryDelay(
  attempt,
  baseDelay,
  maximumDelay,
) {
  const exponentialDelay =
    baseDelay * (2 ** Math.max(0, attempt - 1));

  const jitter = Math.floor(
    Math.random() * Math.max(1, baseDelay),
  );

  return Math.min(
    exponentialDelay + jitter,
    maximumDelay,
  );
}

/**
 * Execute one transaction without retry.
 */
export async function runTransaction(
  callback,
  options = {},
) {
  if (typeof callback !== 'function') {
    throw new TransactionManagerError(
      'Transaction callback must be a function.',
      {
        code: 'INVALID_TRANSACTION_CALLBACK',
      },
    );
  }

  validateOptions(options);

  const isolationLevel =
    options.isolationLevel ??
    TRANSACTION_MANAGER_CONFIG.defaultIsolationLevel;

  const readOnly =
    options.readOnly ??
    TRANSACTION_MANAGER_CONFIG.defaultReadOnly;

  const startedAt = Date.now();

  const context = Object.freeze({
    isolationLevel,
    readOnly: Boolean(readOnly),
    metadata: options.metadata ?? null,
  });

  try {
    const result = await executeTransaction(
      async (client) => {
        if (typeof options.onStart === 'function') {
          await options.onStart(context);
        }

        return callback(client, context);
      },
      {
        isolationLevel,
        readOnly: Boolean(readOnly),
        statementTimeoutMs: options.statementTimeoutMs,
      },
    );

    const durationMs = Date.now() - startedAt;

    if (typeof options.onCommit === 'function') {
      await options.onCommit({
        ...context,
        durationMs,
      });
    }

    return result;
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    if (typeof options.onRollback === 'function') {
      try {
        await options.onRollback({
          ...context,
          durationMs,
          error,
        });
      } catch (hookError) {
        throw new TransactionManagerError(
          'Transaction failed and rollback hook also failed.',
          {
            cause: error,
            code: 'TRANSACTION_ROLLBACK_HOOK_FAILED',
          },
        );
      }
    }

    throw error;
  }
}

/**
 * Execute a transaction with controlled retries.
 *
 * IMPORTANT:
 * Retry only transactions whose callback is safe to execute
 * more than once. Do not perform external side effects inside
 * retryable transaction callbacks.
 */
export async function runTransactionWithRetry(
  callback,
  options = {},
) {
  if (typeof callback !== 'function') {
    throw new TransactionManagerError(
      'Transaction callback must be a function.',
      {
        code: 'INVALID_TRANSACTION_CALLBACK',
      },
    );
  }

  validateOptions(options);

  const retryConfig = {
    ...TRANSACTION_MANAGER_CONFIG.retry,
    ...(options.retry ?? {}),
  };

  const maxAttempts =
    options.maxAttempts ??
    retryConfig.maxAttempts;

  if (
    !Number.isInteger(maxAttempts) ||
    maxAttempts < 1 ||
    maxAttempts > 10
  ) {
    throw new TransactionManagerError(
      'Invalid transaction retry attempt count.',
      {
        code: 'INVALID_MAX_ATTEMPTS',
      },
    );
  }

  const retryableCodes =
    options.retryableCodes ??
    retryConfig.retryableCodes;

  const baseDelay =
    options.retryDelayMs ??
    retryConfig.retryDelayMs;

  const maximumDelay =
    options.maxRetryDelayMs ??
    retryConfig.maxRetryDelayMs;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await runTransaction(
        callback,
        options,
      );
    } catch (error) {
      const retryable = isRetryableError(
        error,
        retryableCodes,
      );

      const finalAttempt = attempt >= maxAttempts;

      if (
        !retryConfig.enabled ||
        !retryable ||
        finalAttempt
      ) {
        throw new TransactionManagerError(
          'PostgreSQL transaction execution failed.',
          {
            cause: error,
            code: getErrorCode(error) ??
              'TRANSACTION_EXECUTION_FAILED',
            attempt,
            retryable,
          },
        );
      }

      const waitTime = calculateRetryDelay(
        attempt,
        baseDelay,
        maximumDelay,
      );

      if (typeof options.onRetry === 'function') {
        await options.onRetry({
          attempt,
          nextAttempt: attempt + 1,
          waitTime,
          error,
          code: getErrorCode(error),
        });
      }

      await delay(waitTime);
    }
  }

  throw new TransactionManagerError(
    'Transaction retry limit exceeded.',
    {
      code: 'TRANSACTION_RETRY_EXHAUSTED',
    },
  );
}

/**
 * Execute a read-only transaction.
 */
export async function runReadOnlyTransaction(
  callback,
  options = {},
) {
  return runTransaction(callback, {
    ...options,
    readOnly: true,
    isolationLevel:
      options.isolationLevel ??
      TRANSACTION_ISOLATION_LEVELS.REPEATABLE_READ,
  });
}

/**
 * Execute a serializable transaction.
 */
export async function runSerializableTransaction(
  callback,
  options = {},
) {
  return runTransactionWithRetry(callback, {
    ...options,
    isolationLevel:
      TRANSACTION_ISOLATION_LEVELS.SERIALIZABLE,
  });
}

/**
 * Execute a transaction with lifecycle status reporting.
 */
export async function manageTransaction(
  callback,
  options = {},
) {
  const startedAt = Date.now();

  let status = TRANSACTION_STATUS.PENDING;

  const lifecycle = {
    status,
    startedAt: new Date(startedAt).toISOString(),
    completedAt: null,
    durationMs: null,
  };

  try {
    status = TRANSACTION_STATUS.ACTIVE;
    lifecycle.status = status;

    const result = await runTransactionWithRetry(
      callback,
      options,
    );

    status = TRANSACTION_STATUS.COMMITTED;

    return {
      success: true,
      status,
      result,
      durationMs: Date.now() - startedAt,
    };
  } catch (error) {
    status = TRANSACTION_STATUS.FAILED;

    if (typeof options.throwOnError === 'boolean' &&
        !options.throwOnError) {
      return {
        success: false,
        status,
        error: {
          name: error.name,
          code: error.code ?? 'TRANSACTION_FAILED',
          message: 'Transaction execution failed.',
        },
        durationMs: Date.now() - startedAt,
      };
    }

    throw error;
  } finally {
    lifecycle.status = status;
    lifecycle.completedAt = new Date().toISOString();
    lifecycle.durationMs = Date.now() - startedAt;

    if (typeof options.onComplete === 'function') {
      await options.onComplete(
        Object.freeze({ ...lifecycle }),
      );
    }
  }
}

/**
 * Validate transaction manager configuration.
 */
export function validateTransactionManagerConfig() {
  const config = TRANSACTION_MANAGER_CONFIG;

  const validIsolationLevels = Object.values(
    TRANSACTION_ISOLATION_LEVELS,
  );

  const valid =
    validIsolationLevels.includes(
      config.defaultIsolationLevel,
    ) &&
    Number.isInteger(config.retry.maxAttempts) &&
    config.retry.maxAttempts >= 1 &&
    config.retry.maxAttempts <= 10 &&
    config.retry.retryDelayMs >= 0 &&
    config.retry.maxRetryDelayMs >=
      config.retry.retryDelayMs;

  return Object.freeze({
    valid,
    module: TRANSACTION_MANAGER_IDENTITY.module,
    provider: TRANSACTION_MANAGER_IDENTITY.provider,
    isolationLevels: validIsolationLevels,
    retryEnabled: config.retry.enabled,
    checkedAt: new Date().toISOString(),
  });
}

export const transactionManager = Object.freeze({
  identity: TRANSACTION_MANAGER_IDENTITY,
  config: TRANSACTION_MANAGER_CONFIG,
  isolationLevels: TRANSACTION_ISOLATION_LEVELS,
  status: TRANSACTION_STATUS,
  run: runTransaction,
  runWithRetry: runTransactionWithRetry,
  runReadOnly: runReadOnlyTransaction,
  runSerializable: runSerializableTransaction,
  manage: manageTransaction,
  validate: validateTransactionManagerConfig,
});

export default transactionManager;
