 'use strict';

/**
 * MedOrbits Local Agent
 * ============================================================================
 * File: src/agent/agent.js
 * Version: 1.1.0
 *
 * PURPOSE
 *   Central orchestration engine for the MedOrbits Local Agent.
 *
 * RESPONSIBILITIES
 *   - Load and validate agent.json.
 *   - Coordinate repository inspection.
 *   - Dispatch registered tasks.
 *   - Manage task concurrency and cancellation.
 *   - Integrate with local and remote AI providers.
 *   - Maintain bounded task history.
 *   - Expose agent status and lifecycle controls.
 *
 * SAFETY
 *   - Read-only by default.
 *   - No direct shell execution.
 *   - No automatic package installation.
 *   - No unrestricted filesystem operations.
 *   - Task failures are isolated and recorded.
 *
 * RUNTIME
 *   Node.js 20+
 * ============================================================================
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// =============================================================================
// 1. VERSION AND CONFIGURATION
// =============================================================================

const AGENT_VERSION = '1.1.0';

const CONFIG_FILE = path.join(__dirname, 'agent.json');

const DEFAULTS = Object.freeze({
  enabled: true,

  maxTasks: 100,
  maxConcurrentTasks: 2,
  taskTimeoutMs: 60_000,

  maxFilesPerSpec: 500,
  maxFileBytes: 5_000_000,
  maxTotalReadBytes: 10_000_000,

  maxDirectoryDepth: 8,
  maxDirectoryEntries: 500,

  stopOnError: false,
  readOnly: true,

  allowExternalPaths: false,
  allowShellExecution: false,

  requireValidationBeforeWrite: true,
  requireBackupBeforeOverwrite: true
});

// =============================================================================
// 2. ERROR HANDLING AND VALIDATION UTILITIES
// =============================================================================

class AgentError extends Error {
  constructor(message, code = 'AGENT_ERROR', options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'AgentError';
    this.code = code;
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function positiveInteger(value, name, maximum) {
  if (
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > maximum
  ) {
    throw new AgentError(
      `${name} must be an integer between 1 and ${maximum}.`,
      'INVALID_OPTIONS'
    );
  }

  return value;
}

function validateSignal(signal) {
  if (
    signal !== undefined &&
    (
      !signal ||
      typeof signal.addEventListener !== 'function' ||
      typeof signal.aborted !== 'boolean'
    )
  ) {
    throw new AgentError(
      'signal must be a valid AbortSignal.',
      'INVALID_SIGNAL'
    );
  }
}

function safeError(error) {
  return {
    code:
      typeof error?.code === 'string'
        ? error.code
        : 'TASK_FAILED',

    message: String(
      error?.message || 'Unknown error'
    ).slice(0, 500)
  };
}

// =============================================================================
// 3. CONFIGURATION LOADING
// =============================================================================

function loadAgentFile(filePath = CONFIG_FILE) {
  let content;

  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    throw new AgentError(
      `Unable to read agent configuration: ${error.message}`,
      'CONFIG_LOAD_FAILED',
      { cause: error }
    );
  }

  let parsed;

  try {
    parsed = JSON.parse(content);
  } catch (error) {
    throw new AgentError(
      `agent.json contains invalid JSON: ${error.message}`,
      'CONFIG_PARSE_FAILED',
      { cause: error }
    );
  }

  if (!isPlainObject(parsed)) {
    throw new AgentError(
      'agent.json must contain a JSON object.',
      'INVALID_CONFIG'
    );
  }

  if (
    parsed.agent !== undefined &&
    !isPlainObject(parsed.agent)
  ) {
    throw new AgentError(
      'agent.json agent section must be an object.',
      'INVALID_CONFIG'
    );
  }

  if (
    parsed.limits !== undefined &&
    !isPlainObject(parsed.limits)
  ) {
    throw new AgentError(
      'agent.json limits section must be an object.',
      'INVALID_CONFIG'
    );
  }

  const agent = parsed.agent || {};
  const limits = parsed.limits || {};

  const defaultOperation =
    agent.defaultOperation || 'read-only';

  if (
    !['read-only', 'read-write'].includes(defaultOperation)
  ) {
    throw new AgentError(
      'agent.defaultOperation must be read-only or read-write.',
      'INVALID_CONFIG'
    );
  }

  const readOnly = defaultOperation === 'read-only';

  const mapped = {
    enabled: agent.enabled ?? true,

    maxTasks: limits.maxTasks ?? DEFAULTS.maxTasks,

    maxConcurrentTasks:
      limits.maxConcurrentTasks ??
      DEFAULTS.maxConcurrentTasks,

    taskTimeoutMs:
      limits.taskTimeoutMs ??
      DEFAULTS.taskTimeoutMs,

    maxFilesPerSpec:
      limits.maxFilesPerSpec ??
      parsed.maxFilesPerSpec ??
      DEFAULTS.maxFilesPerSpec,

    maxFileBytes:
      limits.maxFileBytes ??
      parsed.maxFileBytes ??
      DEFAULTS.maxFileBytes,

    maxTotalReadBytes:
      limits.maxTotalReadBytes ??
      DEFAULTS.maxTotalReadBytes,

    maxDirectoryDepth:
      limits.maxDirectoryDepth ??
      DEFAULTS.maxDirectoryDepth,

    maxDirectoryEntries:
      limits.maxDirectoryEntries ??
      DEFAULTS.maxDirectoryEntries,

    readOnly,

    allowExternalPaths:
      agent.allowExternalPaths ?? false,

    allowShellExecution:
      agent.allowShellExecution ?? false,

    requireValidationBeforeWrite:
      agent.requireValidationBeforeWrite ?? true,

    requireBackupBeforeOverwrite:
      agent.requireBackupBeforeOverwrite ?? true,

    stopOnError: DEFAULTS.stopOnError,

    project: parsed.project || 'MedOrbits',

    mode: parsed.mode || 'safe',

    supportedKinds: parsed.supportedKinds || []
  };

  return {
    version: parsed.version || '1.0.0',
    config: mapped
  };
}

function validateOptions(options = {}, fileConfig = {}) {
  if (!isPlainObject(options)) {
    throw new AgentError(
      'Agent options must be an object.',
      'INVALID_OPTIONS'
    );
  }

  const config = {
    ...DEFAULTS,
    ...fileConfig,
    ...options
  };

  for (const key of [
    'enabled',
    'readOnly',
    'stopOnError',
    'allowExternalPaths',
    'allowShellExecution',
    'requireValidationBeforeWrite',
    'requireBackupBeforeOverwrite'
  ]) {
    if (typeof config[key] !== 'boolean') {
      throw new AgentError(
        `${key} must be a boolean.`,
        'INVALID_OPTIONS'
      );
    }
  }

  positiveInteger(
    config.maxTasks,
    'maxTasks',
    10_000
  );

  positiveInteger(
    config.maxConcurrentTasks,
    'maxConcurrentTasks',
    32
  );

  positiveInteger(
    config.taskTimeoutMs,
    'taskTimeoutMs',
    600_000
  );

  positiveInteger(
    config.maxFilesPerSpec,
    'maxFilesPerSpec',
    10_000
  );

  positiveInteger(
    config.maxFileBytes,
    'maxFileBytes',
    100_000_000
  );

  positiveInteger(
    config.maxTotalReadBytes,
    'maxTotalReadBytes',
    500_000_000
  );

  positiveInteger(
    config.maxDirectoryDepth,
    'maxDirectoryDepth',
    100
  );

  positiveInteger(
    config.maxDirectoryEntries,
    'maxDirectoryEntries',
    100_000
  );

  if (
    config.maxFileBytes > config.maxTotalReadBytes
  ) {
    throw new AgentError(
      'maxFileBytes cannot exceed maxTotalReadBytes.',
      'INVALID_OPTIONS'
    );
  }

  if (
    !Array.isArray(config.supportedKinds) ||
    config.supportedKinds.some(
      (kind) =>
        typeof kind !== 'string' ||
        !/^[a-z][a-z0-9-]{0,31}$/.test(kind)
    )
  ) {
    throw new AgentError(
      'supportedKinds must be an array of valid kind names.',
      'INVALID_OPTIONS'
    );
  }

  if (!config.enabled) {
    throw new AgentError(
      'The local agent is disabled in agent.json.',
      'AGENT_DISABLED'
    );
  }

  // Safe mode must never enable external paths or shell execution.
  if (config.mode === 'safe') {
    if (
      config.allowExternalPaths ||
      config.allowShellExecution
    ) {
      throw new AgentError(
        'Safe mode prohibits external paths and shell execution.',
        'UNSAFE_CONFIGURATION'
      );
    }
  }

  return Object.freeze({ ...config });
}

// =============================================================================
// 4. TASK NORMALIZATION
// =============================================================================

function createTaskId() {
  return (
    `task_${Date.now().toString(36)}_` +
    crypto.randomBytes(5).toString('hex')
  );
}

function normalizeTask(task, index) {
  if (!isPlainObject(task)) {
    throw new AgentError(
      `Task ${index + 1} must be an object.`,
      'INVALID_TASK'
    );
  }

  const type =
    typeof task.type === 'string'
      ? task.type.trim().toLowerCase()
      : '';

  const name =
    typeof task.name === 'string'
      ? task.name.trim()
      : type;

  if (!/^[a-z][a-z0-9-]{0,63}$/.test(type)) {
    throw new AgentError(
      `Task ${index + 1} has an invalid type.`,
      'INVALID_TASK'
    );
  }

  if (!name || name.length > 160) {
    throw new AgentError(
      `Task ${index + 1} has an invalid name.`,
      'INVALID_TASK'
    );
  }

  if (
    task.args !== undefined &&
    !isPlainObject(task.args)
  ) {
    throw new AgentError(
      `Task ${index + 1} args must be an object.`,
      'INVALID_TASK'
    );
  }

  const id =
    typeof task.id === 'string' && task.id.trim()
      ? task.id.trim()
      : createTaskId();

  if (
    id.length > 128 ||
    /[\u0000-\u001F\u007F]/.test(id)
  ) {
    throw new AgentError(
      `Task ${index + 1} has an invalid ID.`,
      'INVALID_TASK'
    );
  }

  return Object.freeze({
    id,
    type,
    name,
    args: Object.freeze({ ...(task.args || {}) }),
    required: task.required === true
  });
}

// =============================================================================
// 5. AGENT INITIALIZATION
// =============================================================================

function createAgent(options = {}) {
  if (!isPlainObject(options)) {
    throw new AgentError(
      'Agent options must be an object.',
      'INVALID_OPTIONS'
    );
  }

  const loaded = options.loadConfig === false
    ? { version: null, config: {} }
    : loadAgentFile(options.configFile || CONFIG_FILE);

  const config = validateOptions(
    options.config || {},
    loaded.config
  );

  const repository = options.repository || null;
  const router = options.router || null;
  const provider = options.provider || null;
  const logger = options.logger || console;

  const handlers = new Map();
  const history = [];
  const activeControllers = new Map();

  let closed = false;
  let running = false;

  const agent = {};

  // ---------------------------------------------------------------------------
  // 5.1 Agent state
  // ---------------------------------------------------------------------------

  function assertOpen() {
    if (closed) {
      throw new AgentError(
        'Agent is closed.',
        'AGENT_CLOSED'
      );
    }
  }

  // ---------------------------------------------------------------------------
  // 5.2 Logging
  // ---------------------------------------------------------------------------

  function log(level, message, metadata = {}) {
    const method =
      typeof logger[level] === 'function'
        ? logger[level]
        : logger.log;

    if (typeof method !== 'function') {
      return;
    }

    const safeMetadata = {
      agentVersion: AGENT_VERSION,
      ...metadata
    };

    try {
      method.call(
        logger,
        `[local-agent] ${message}`,
        safeMetadata
      );
    } catch {
      // Logging must not crash task execution.
    }
  }

  // =============================================================================
  // 6. HANDLER REGISTRY AND TASK HISTORY
  // =============================================================================

  function registerHandler(type, handler) {
    assertOpen();

    if (
      typeof type !== 'string' ||
      !/^[a-z][a-z0-9-]{0,63}$/.test(type)
    ) {
      throw new AgentError(
        'Invalid handler type.',
        'INVALID_HANDLER'
      );
    }

    if (typeof handler !== 'function') {
      throw new AgentError(
        'Handler must be a function.',
        'INVALID_HANDLER'
      );
    }

    if (handlers.has(type)) {
      throw new AgentError(
        `A handler is already registered for "${type}".`,
        'DUPLICATE_HANDLER'
      );
    }

    handlers.set(type, handler);

    return agent;
  }

  function listHandlers() {
    return [...handlers.keys()].sort();
  }

  function getHistory() {
    return history.map((item) => ({ ...item }));
  }

  function recordResult(result) {
    history.push(Object.freeze({ ...result }));

    const maxHistory = config.maxTasks * 5;

    if (history.length > maxHistory) {
      history.splice(
        0,
        history.length - maxHistory
      );
    }
  }

  // =============================================================================
  // 7. TASK CONTEXT
  // =============================================================================

  function createTaskContext(task, signal) {
    return Object.freeze({
      taskId: task.id,
      taskType: task.type,
      readOnly: config.readOnly,
      signal,
      repository,
      provider,

      logger: Object.freeze({
        info: (message) =>
          log('info', String(message).slice(0, 300), {
            taskId: task.id
          }),

        warn: (message) =>
          log('warn', String(message).slice(0, 300), {
            taskId: task.id
          }),

        error: (message) =>
          log('error', String(message).slice(0, 300), {
            taskId: task.id
          })
      })
    });
  }

  // =============================================================================
  // 8. TIMEOUT AND CANCELLATION MANAGEMENT
  // =============================================================================

  /**
   * Run an operation with timeout and cancellation.
   *
   * A handler that ignores AbortSignal may continue in the background,
   * but its task is no longer awaited after cancellation or timeout.
   */

  async function runWithTimeout(task, batchSignal, operation) {
    const controller = new AbortController();

    activeControllers.set(task.id, controller);

    let timeoutHandle;
    let batchAbortHandler;

    let rejectInterruption;

    const interruptionPromise = new Promise((_, reject) => {
      rejectInterruption = reject;
    });

    const abortTask = (code, message) => {
      if (controller.signal.aborted) {
        return;
      }

      const error = new AgentError(message, code);

      controller.abort(error);
      rejectInterruption(error);
    };

    if (batchSignal) {
      batchAbortHandler = () => {
        abortTask(
          'CANCELLED',
          'Batch cancelled.'
        );
      };

      batchSignal.addEventListener(
        'abort',
        batchAbortHandler,
        { once: true }
      );

      if (batchSignal.aborted) {
        batchAbortHandler();
      }
    }

    timeoutHandle = setTimeout(() => {
      abortTask(
        'TASK_TIMEOUT',
        `Task "${task.name}" exceeded its timeout.`
      );
    }, config.taskTimeoutMs);

    try {
      if (controller.signal.aborted) {
        throw new AgentError(
          'Task cancelled before execution.',
          'CANCELLED'
        );
      }

      const operationPromise = Promise.resolve().then(() => {
        if (controller.signal.aborted) {
          throw new AgentError(
            'Task cancelled before execution.',
            'CANCELLED'
          );
        }

        return operation(controller.signal);
      });

      return await Promise.race([
        operationPromise,
        interruptionPromise
      ]);
    } finally {
      clearTimeout(timeoutHandle);
      activeControllers.delete(task.id);

      if (batchSignal && batchAbortHandler) {
        batchSignal.removeEventListener(
          'abort',
          batchAbortHandler
        );
      }
    }
  }

  // =============================================================================
  // 9. BUILT-IN TASK EXECUTORS
  // =============================================================================

  // ---------------------------------------------------------------------------
  // 9.1 Application command router
  // ---------------------------------------------------------------------------

  async function executeCommandTask(task, batchSignal) {
    if (
      !router ||
      typeof router.dispatch !== 'function'
    ) {
      throw new AgentError(
        'Command router is unavailable.',
        'ROUTER_UNAVAILABLE'
      );
    }

    const command = task.args.command;
    const args = task.args.args || [];

    if (
      typeof command !== 'string' ||
      !command.trim()
    ) {
      throw new AgentError(
        'Command task requires args.command.',
        'INVALID_TASK'
      );
    }

    if (
      !Array.isArray(args) ||
      args.length > 100 ||
      args.some((arg) => typeof arg !== 'string')
    ) {
      throw new AgentError(
        'Command arguments must be an array of strings.',
        'INVALID_TASK'
      );
    }

    // Registered application router only.
    // No shell or arbitrary operating-system command execution.
    return runWithTimeout(task, batchSignal, (signal) =>
      router.dispatch(command, args, {
        signal,
        requestId: task.id,
        logger: createTaskContext(task, signal).logger
      })
    );
  }

  // ---------------------------------------------------------------------------
  // 9.2 Repository inventory
  // ---------------------------------------------------------------------------

  async function executeInventoryTask(task, batchSignal) {
    if (
      !repository ||
      typeof repository.inventory !== 'function'
    ) {
      throw new AgentError(
        'Repository inventory is unavailable.',
        'REPOSITORY_UNAVAILABLE'
      );
    }

    return runWithTimeout(task, batchSignal, async (signal) => {
      const relativePath = task.args.path || '.';

      if (typeof relativePath !== 'string') {
        throw new AgentError(
          'Inventory path must be a string.',
          'INVALID_PATH'
        );
      }

      if (signal.aborted) {
        throw new AgentError(
          'Task cancelled.',
          'CANCELLED'
        );
      }

      return repository.inventory(relativePath, {
        maxDepth:
          task.args.maxDepth ??
          config.maxDirectoryDepth,

        maxEntries:
          task.args.maxEntries ??
          config.maxDirectoryEntries
      });
    });
  }

  // ---------------------------------------------------------------------------
  // 9.3 Repository status
  // ---------------------------------------------------------------------------

  async function executeRepositoryStatusTask(task, batchSignal) {
    if (
      !repository ||
      typeof repository.getStatus !== 'function'
    ) {
      throw new AgentError(
        'Repository status is unavailable.',
        'REPOSITORY_UNAVAILABLE'
      );
    }

    return runWithTimeout(task, batchSignal, async (signal) => {
      if (signal.aborted) {
        throw new AgentError(
          'Task cancelled.',
          'CANCELLED'
        );
      }

      return repository.getStatus();
    });
  }

  // ---------------------------------------------------------------------------
  // 9.4 AI provider health
  // ---------------------------------------------------------------------------

  async function executeProviderHealthTask(task, batchSignal) {
    if (
      !provider ||
      typeof provider.health !== 'function'
    ) {
      throw new AgentError(
        'Provider health is unavailable.',
        'PROVIDER_UNAVAILABLE'
      );
    }

    return runWithTimeout(task, batchSignal, (signal) =>
      provider.health({
        signal,
        timeoutMs: task.args.timeoutMs
      })
    );
  }

  // =============================================================================
  // 10. TASK DISPATCH
  // =============================================================================

  async function executeTask(task, batchSignal) {
    assertOpen();

    const handler = handlers.get(task.type);

    if (handler) {
      return runWithTimeout(task, batchSignal, (signal) =>
        handler(
          task.args,
          createTaskContext(task, signal)
        )
      );
    }

    switch (task.type) {
      case 'command':
        return executeCommandTask(task, batchSignal);

      case 'repository-inventory':
        return executeInventoryTask(task, batchSignal);

      case 'repository-status':
        return executeRepositoryStatusTask(task, batchSignal);

      case 'provider-health':
        return executeProviderHealthTask(task, batchSignal);

      default:
        throw new AgentError(
          `No handler registered for task type "${task.type}".`,
          'HANDLER_NOT_FOUND'
        );
    }
  }

  // =============================================================================
  // 11. BATCH EXECUTION ENGINE
  // =============================================================================

  async function runBatch(inputTasks, batchOptions = {}) {
    assertOpen();

    if (running) {
      throw new AgentError(
        'This agent is already running a batch.',
        'BATCH_ALREADY_RUNNING'
      );
    }

    if (!Array.isArray(inputTasks)) {
      throw new AgentError(
        'Tasks must be an array.',
        'INVALID_TASKS'
      );
    }

    if (inputTasks.length > config.maxTasks) {
      throw new AgentError(
        `Batch exceeds the ${config.maxTasks}-task limit.`,
        'TOO_MANY_TASKS'
      );
    }

    if (!isPlainObject(batchOptions)) {
      throw new AgentError(
        'Batch options must be an object.',
        'INVALID_OPTIONS'
      );
    }

    validateSignal(batchOptions.signal);

    const tasks = inputTasks.map(normalizeTask);
    const seenIds = new Set();

    for (const task of tasks) {
      if (seenIds.has(task.id)) {
        throw new AgentError(
          `Duplicate task ID "${task.id}".`,
          'DUPLICATE_TASK_ID'
        );
      }

      seenIds.add(task.id);
    }

    const stopOnError =
      batchOptions.stopOnError === undefined
        ? config.stopOnError
        : batchOptions.stopOnError;

    if (typeof stopOnError !== 'boolean') {
      throw new AgentError(
        'stopOnError must be a boolean.',
        'INVALID_OPTIONS'
      );
    }

    const controller = new AbortController();
    const externalSignal = batchOptions.signal;

    let externalAbortHandler;

    if (externalSignal) {
      externalAbortHandler = () => {
        controller.abort(externalSignal.reason);
      };

      externalSignal.addEventListener(
        'abort',
        externalAbortHandler,
        { once: true }
      );

      if (externalSignal.aborted) {
        externalAbortHandler();
      }
    }

    running = true;

    const startedAt = new Date().toISOString();
    const results = new Array(tasks.length);

    let nextIndex = 0;
    let stopped = controller.signal.aborted;

    async function worker() {
      while (true) {
        if (
          closed ||
          controller.signal.aborted ||
          stopped
        ) {
          return;
        }

        const index = nextIndex;
        nextIndex += 1;

        if (index >= tasks.length) {
          return;
        }

        const task = tasks[index];
        const taskStartedAt = new Date().toISOString();

        try {
          const value = await executeTask(
            task,
            controller.signal
          );

          results[index] = {
            taskId: task.id,
            type: task.type,
            name: task.name,
            status: 'success',
            startedAt: taskStartedAt,
            completedAt: new Date().toISOString(),
            result: value === undefined ? null : value
          };

          recordResult({
            taskId: task.id,
            type: task.type,
            status: 'success',
            completedAt: results[index].completedAt
          });
        } catch (error) {
          const failure = safeError(error);

          results[index] = {
            taskId: task.id,
            type: task.type,
            name: task.name,
            status: 'failed',
            startedAt: taskStartedAt,
            completedAt: new Date().toISOString(),
            error: failure
          };

          recordResult({
            taskId: task.id,
            type: task.type,
            status: 'failed',
            errorCode: failure.code,
            completedAt: results[index].completedAt
          });

          log(
            'error',
            `Task "${task.name}" failed.`,
            {
              taskId: task.id,
              errorCode: failure.code
            }
          );

          if (stopOnError || task.required) {
            stopped = true;
          }
        }
      }
    }

    try {
      if (!controller.signal.aborted) {
        const workerCount = Math.min(
          config.maxConcurrentTasks,
          tasks.length || 1
        );

        await Promise.all(
          Array.from(
            { length: workerCount },
            () => worker()
          )
        );
      }

      for (let index = 0; index < tasks.length; index += 1) {
        if (!results[index]) {
          results[index] = {
            taskId: tasks[index].id,
            type: tasks[index].type,
            name: tasks[index].name,
            status: 'skipped',
            completedAt: new Date().toISOString(),
            reason: closed
              ? 'Agent closed before task execution.'
              : controller.signal.aborted
                ? 'Batch was cancelled.'
                : 'Batch stopped after an earlier failure.'
          };
        }
      }

      const summary = {
        total: results.length,

        success: results.filter(
          (item) => item.status === 'success'
        ).length,

        failed: results.filter(
          (item) => item.status === 'failed'
        ).length,

        skipped: results.filter(
          (item) => item.status === 'skipped'
        ).length
      };

      return {
        version: AGENT_VERSION,
        batchId: createTaskId(),
        startedAt,
        completedAt: new Date().toISOString(),
        mode: config.readOnly
          ? 'read-only'
          : 'read-write',
        summary,
        results
      };
    } finally {
      running = false;

      if (externalSignal && externalAbortHandler) {
        externalSignal.removeEventListener(
          'abort',
          externalAbortHandler
        );
      }
    }
  }

  // =============================================================================
  // 12. SINGLE TASK EXECUTION
  // =============================================================================

  async function runTask(inputTask, batchOptions = {}) {
    const report = await runBatch(
      [inputTask],
      batchOptions
    );

    return report.results[0];
  }

  // =============================================================================
  // 13. AI PROVIDER INTEGRATION
  // =============================================================================

  /**
   * Standard provider API:
   *
   *   provider.runGenerate({
   *     prompt,
   *     model,
   *     timeoutMs,
   *     signal
   *   })
   *
   * Also supports:
   *
   *   provider.generate({
   *     prompt,
   *     model,
   *     signal
   *   })
   */

  async function askProvider(prompt, options = {}) {
    assertOpen();

    if (!provider) {
      throw new AgentError(
        'No AI provider is configured.',
        'PROVIDER_UNAVAILABLE'
      );
    }

    if (
      typeof prompt !== 'string' ||
      !prompt.trim()
    ) {
      throw new AgentError(
        'Prompt must be a non-empty string.',
        'INVALID_PROMPT'
      );
    }

    if (prompt.length > 100_000) {
      throw new AgentError(
        'Prompt exceeds the size limit.',
        'PROMPT_TOO_LARGE'
      );
    }

    if (!isPlainObject(options)) {
      throw new AgentError(
        'Provider options must be an object.',
        'INVALID_OPTIONS'
      );
    }

    validateSignal(options.signal);

    const timeoutMs = positiveInteger(
      options.timeoutMs ?? config.taskTimeoutMs,
      'timeoutMs',
      600_000
    );

    const controller = new AbortController();

    let timeoutHandle;
    let abortHandler;

    const externalSignal = options.signal;

    let rejectInterruption;

    const interruptionPromise = new Promise((_, reject) => {
      rejectInterruption = reject;
    });

    function interrupt(code, message) {
      if (controller.signal.aborted) {
        return;
      }

      const error = new AgentError(message, code);

      controller.abort(error);
      rejectInterruption(error);
    }

    if (externalSignal) {
      abortHandler = () => {
        interrupt(
          'REQUEST_ABORTED',
          'Provider request was cancelled.'
        );
      };

      externalSignal.addEventListener(
        'abort',
        abortHandler,
        { once: true }
      );

      if (externalSignal.aborted) {
        abortHandler();
      }
    }

    timeoutHandle = setTimeout(() => {
      interrupt(
        'PROVIDER_TIMEOUT',
        'Provider request timed out.'
      );
    }, timeoutMs);

    const request = {
      prompt,
      model: options.model || provider.defaultModel,
      system: options.system,
      options: options.generationOptions,
      timeoutMs,
      signal: controller.signal
    };

    try {
      if (controller.signal.aborted) {
        throw new AgentError(
          'Provider request was cancelled.',
          'REQUEST_ABORTED'
        );
      }

      let operation;

      if (typeof provider.runGenerate === 'function') {
        operation = provider.runGenerate(request);
      } else if (typeof provider.generate === 'function') {
        operation = provider.generate(request);
      } else {
        throw new AgentError(
          'Configured provider does not support generation.',
          'PROVIDER_UNSUPPORTED'
        );
      }

      return await Promise.race([
        Promise.resolve(operation),
        interruptionPromise
      ]);
    } finally {
      clearTimeout(timeoutHandle);

      if (externalSignal && abortHandler) {
        externalSignal.removeEventListener(
          'abort',
          abortHandler
        );
      }
    }
  }

  // =============================================================================
  // 14. AGENT LIFECYCLE AND SHUTDOWN
  // =============================================================================

  async function close() {
    if (closed) {
      return;
    }

    closed = true;

    for (const controller of activeControllers.values()) {
      if (!controller.signal.aborted) {
        controller.abort(
          new AgentError(
            'Agent is closing.',
            'AGENT_CLOSED'
          )
        );
      }
    }

    if (
      provider &&
      typeof provider.close === 'function'
    ) {
      try {
        await provider.close();
      } catch (error) {
        log(
          'warn',
          'Provider close operation failed.',
          {
            errorCode:
              error?.code || 'PROVIDER_CLOSE_FAILED'
          }
        );
      }
    }

    if (
      repository &&
      typeof repository.close === 'function'
    ) {
      try {
        await repository.close();
      } catch (error) {
        log(
          'warn',
          'Repository close operation failed.',
          {
            errorCode:
              error?.code || 'REPOSITORY_CLOSE_FAILED'
          }
        );
      }
    }

    log('info', 'Agent closed.');
  }

  // =============================================================================
  // 15. STATUS AND MONITORING
  // =============================================================================

  function getStatus() {
    return {
      version: AGENT_VERSION,
      configVersion: loaded.version,
      project: config.project,
      mode: config.mode,
      enabled: config.enabled,
      closed,
      running,
      readOnly: config.readOnly,
      allowExternalPaths: config.allowExternalPaths,
      allowShellExecution: config.allowShellExecution,
      registeredHandlers: listHandlers(),
      activeTasks: activeControllers.size,
      completedHistoryEntries: history.length
    };
  }

  // =============================================================================
  // 16. PUBLIC AGENT API
  // =============================================================================

  Object.assign(agent, {
    version: AGENT_VERSION,

    config: Object.freeze({
      project: config.project,
      mode: config.mode,
      enabled: config.enabled,

      maxTasks: config.maxTasks,
      maxConcurrentTasks: config.maxConcurrentTasks,
      taskTimeoutMs: config.taskTimeoutMs,

      maxFilesPerSpec: config.maxFilesPerSpec,
      maxFileBytes: config.maxFileBytes,
      maxTotalReadBytes: config.maxTotalReadBytes,

      maxDirectoryDepth: config.maxDirectoryDepth,
      maxDirectoryEntries: config.maxDirectoryEntries,

      readOnly: config.readOnly,
      allowExternalPaths: config.allowExternalPaths,
      allowShellExecution: config.allowShellExecution,

      requireValidationBeforeWrite:
        config.requireValidationBeforeWrite,

      requireBackupBeforeOverwrite:
        config.requireBackupBeforeOverwrite,

      supportedKinds: Object.freeze([
        ...config.supportedKinds
      ])
    }),

    registerHandler,
    listHandlers,

    runTask,
    runBatch,

    askProvider,

    getHistory,
    getStatus,

    close
  });

  return Object.freeze(agent);
}

// =============================================================================
// 17. MODULE EXPORTS
// =============================================================================

module.exports = {
  AGENT_VERSION,
  DEFAULTS,
  AgentError,

  createAgent,
  loadAgentFile,
  normalizeTask,
  validateOptions
};
