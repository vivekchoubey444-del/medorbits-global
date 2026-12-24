'use strict';

/**
 * MedOrbits Local Agent
 * File: /local-agent/src/index.js
 * Version: 1.3.0
 *
 * Runtime: Node.js >= 20
 * Module system: ES Modules
 *
 * Features:
 * - Validated configuration
 * - Repository-root path confinement
 * - Registered task execution only
 * - Concurrency limits and cancellation
 * - Task timeouts
 * - Repository status and safe file inspection
 * - JSON syntax validation
 * - Controlled backup-script execution
 *
 * Security:
 * - No arbitrary command execution API
 * - No automatic file deletion or overwriting
 * - Repository paths are confined to the configured root
 * - Symbolic links are rejected for inspected files
 * - Sensitive log metadata is redacted
 *
 * Important:
 * - Task handlers must cooperate with AbortSignal for prompt cancellation.
 * - A timed-out handler remains counted against concurrency until it settles.
 * - Filesystem checks reduce path-traversal risk but cannot eliminate all
 *   filesystem time-of-check/time-of-use races.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const VERSION = '1.3.0';
const SERVICE_NAME = 'medorbits-local-agent';

const DEFAULT_CONFIG = Object.freeze({
  repositoryRoot: process.cwd(),
  logLevel: 'info',
  taskTimeoutMs: 300000,
  maxConcurrentTasks: 2,
  continueOnIndependentFailure: true,
  backupScript: 'local-agent/agent-backup/agent-backup.sh',
  allowExternalPaths: false,
  maxInspectBytes: 1024 * 1024,
  maxJsonBytes: 5 * 1024 * 1024,
  maxJsonFiles: 100,
  maxBackupOutputBytes: 64 * 1024
});

const VALID_LOG_LEVELS = new Set([
  'debug',
  'info',
  'warn',
  'error'
]);

const VALID_TASK_STATES = new Set([
  'pending',
  'running',
  'succeeded',
  'failed',
  'skipped',
  'cancelled',
  'timed_out'
]);

const LOG_PRIORITY = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
});

const SENSITIVE_KEY_PATTERN =
  /token|password|secret|credential|authorization|private.?key|api.?key|cookie/i;

class AgentError extends Error {
  constructor(message, code = 'AGENT_ERROR', options = {}) {
    super(message, options);
    this.name = 'AgentError';
    this.code = code;
  }
}

function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function sanitizeMetadata(metadata) {
  if (!isPlainObject(metadata)) {
    return {};
  }

  const result = {};

  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      result[key] = '[REDACTED]';
      continue;
    }

    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'boolean'
    ) {
      result[key] = value;
      continue;
    }

    if (typeof value === 'number') {
      result[key] = Number.isFinite(value)
        ? value
        : '[NON-FINITE]';
      continue;
    }

    if (Array.isArray(value)) {
      result[key] = value.slice(0, 50).map((item) => {
        if (
          item === null ||
          ['string', 'number', 'boolean'].includes(typeof item)
        ) {
          return item;
        }

        return '[NON-PRIMITIVE]';
      });

      continue;
    }

    result[key] = '[NON-PRIMITIVE]';
  }

  return result;
}

function createLogger(level = 'info') {
  if (!VALID_LOG_LEVELS.has(level)) {
    throw new AgentError(
      'Invalid logger level.',
      'INVALID_LOG_LEVEL'
    );
  }

  const threshold = LOG_PRIORITY[level];

  function write(severity, message, metadata = {}) {
    if (LOG_PRIORITY[severity] < threshold) {
      return;
    }

    const entry = {
      timestamp: new Date().toISOString(),
      service: SERVICE_NAME,
      severity,
      message: String(message).slice(0, 2000),
      metadata: sanitizeMetadata(metadata)
    };

    const output = `${JSON.stringify(entry)}\n`;

    if (severity === 'error') {
      process.stderr.write(output);
    } else {
      process.stdout.write(output);
    }
  }

  return Object.freeze({
    debug: (message, metadata) => write('debug', message, metadata),
    info: (message, metadata) => write('info', message, metadata),
    warn: (message, metadata) => write('warn', message, metadata),
    error: (message, metadata) => write('error', message, metadata)
  });
}

function validateInteger(value, name, min, max) {
  if (
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new AgentError(
      `${name} must be an integer between ${min} and ${max}.`,
      'INVALID_CONFIGURATION'
    );
  }

  return value;
}

function parseEnvironmentInteger(value, fallback, name, min, max) {
  if (value === undefined || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  return validateInteger(parsed, name, min, max);
}

function isInsideRoot(root, candidate) {
  const relative = path.relative(root, candidate);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function loadConfiguration(environment = process.env) {
  if (!isPlainObject(environment)) {
    throw new AgentError(
      'Environment configuration must be a plain object.',
      'INVALID_CONFIGURATION'
    );
  }

  const requestedRoot = path.resolve(
    String(
      environment.MEDORBITS_REPO_ROOT ||
      DEFAULT_CONFIG.repositoryRoot
    )
  );

  let rootStat;

  try {
    rootStat = fs.statSync(requestedRoot);
  } catch (error) {
    throw new AgentError(
      'Configured repository root does not exist or is inaccessible.',
      'REPOSITORY_NOT_FOUND',
      { cause: error }
    );
  }

  if (!rootStat.isDirectory()) {
    throw new AgentError(
      'Configured repository root is not a directory.',
      'INVALID_REPOSITORY_ROOT'
    );
  }

  const repositoryRoot = fs.realpathSync(requestedRoot);

  const logLevel = String(
    environment.MEDORBITS_AGENT_LOG_LEVEL ||
    DEFAULT_CONFIG.logLevel
  ).toLowerCase();

  if (!VALID_LOG_LEVELS.has(logLevel)) {
    throw new AgentError(
      'Unsupported log level.',
      'INVALID_CONFIGURATION'
    );
  }

  const taskTimeoutMs = parseEnvironmentInteger(
    environment.MEDORBITS_AGENT_TIMEOUT_MS,
    DEFAULT_CONFIG.taskTimeoutMs,
    'Task timeout',
    1000,
    3600000
  );

  const maxConcurrentTasks = parseEnvironmentInteger(
    environment.MEDORBITS_AGENT_MAX_CONCURRENCY,
    DEFAULT_CONFIG.maxConcurrentTasks,
    'Maximum concurrency',
    1,
    16
  );

  const allowExternalPaths =
    environment.MEDORBITS_AGENT_ALLOW_EXTERNAL_PATHS === 'true';

  return Object.freeze({
    ...DEFAULT_CONFIG,
    repositoryRoot,
    logLevel,
    taskTimeoutMs,
    maxConcurrentTasks,
    allowExternalPaths
  });
}

function validateAgentConfig(config) {
  if (!isPlainObject(config)) {
    throw new AgentError(
      'Agent configuration must be a plain object.',
      'INVALID_CONFIGURATION'
    );
  }

  const root = path.resolve(String(config.repositoryRoot || ''));

  let realRoot;

  try {
    realRoot = fs.realpathSync(root);
  } catch (error) {
    throw new AgentError(
      'Agent repository root is invalid.',
      'INVALID_REPOSITORY_ROOT',
      { cause: error }
    );
  }

  if (!fs.statSync(realRoot).isDirectory()) {
    throw new AgentError(
      'Agent repository root must be a directory.',
      'INVALID_REPOSITORY_ROOT'
    );
  }

  const validated = {
    ...DEFAULT_CONFIG,
    ...config,
    repositoryRoot: realRoot
  };

  if (!VALID_LOG_LEVELS.has(validated.logLevel)) {
    throw new AgentError(
      'Invalid agent log level.',
      'INVALID_CONFIGURATION'
    );
  }

  validateInteger(
    validated.taskTimeoutMs,
    'Task timeout',
    1000,
    3600000
  );

  validateInteger(
    validated.maxConcurrentTasks,
    'Maximum concurrency',
    1,
    16
  );

  validateInteger(
    validated.maxInspectBytes,
    'Maximum inspection size',
    1,
    50 * 1024 * 1024
  );

  validateInteger(
    validated.maxJsonBytes,
    'Maximum JSON size',
    1,
    50 * 1024 * 1024
  );

  validateInteger(
    validated.maxJsonFiles,
    'Maximum JSON file count',
    1,
    500
  );

  validateInteger(
    validated.maxBackupOutputBytes,
    'Maximum backup output size',
    1024,
    1024 * 1024
  );

  if (typeof validated.allowExternalPaths !== 'boolean') {
    throw new AgentError(
      'allowExternalPaths must be a boolean.',
      'INVALID_CONFIGURATION'
    );
  }

  if (typeof validated.continueOnIndependentFailure !== 'boolean') {
    throw new AgentError(
      'continueOnIndependentFailure must be a boolean.',
      'INVALID_CONFIGURATION'
    );
  }

  if (
    typeof validated.backupScript !== 'string' ||
    validated.backupScript.trim() === '' ||
    path.isAbsolute(validated.backupScript) ||
    path.win32.isAbsolute(validated.backupScript) ||
    validated.backupScript.includes('\\')
  ) {
    throw new AgentError(
      'Backup script path must be a non-empty relative path using forward slashes.',
      'INVALID_CONFIGURATION'
    );
  }

  return Object.freeze(validated);
}

/**
 * Resolves a relative path and checks its nearest existing ancestor.
 *
 * This is a path-confinement check, not a complete defence against
 * filesystem races. Sensitive operations also use lstat/open checks.
 */
function resolveInsideRoot(root, requestedPath) {
  if (
    typeof requestedPath !== 'string' ||
    requestedPath.trim() === '' ||
    requestedPath.includes('\0')
  ) {
    throw new AgentError(
      'A valid non-empty relative path is required.',
      'INVALID_PATH'
    );
  }

  if (
    path.isAbsolute(requestedPath) ||
    path.win32.isAbsolute(requestedPath) ||
    requestedPath.includes('\\')
  ) {
    throw new AgentError(
      'Absolute paths and backslash paths are not permitted.',
      'PATH_NOT_ALLOWED'
    );
  }

  const segments = requestedPath.split('/');

  if (
    segments.some((segment) =>
      segment === '' ||
      segment === '.' ||
      segment === '..'
    )
  ) {
    throw new AgentError(
      'Empty, current-directory, and parent-directory path segments are not permitted.',
      'PATH_NOT_ALLOWED'
    );
  }

  const resolvedRoot = fs.realpathSync(root);
  const candidate = path.resolve(resolvedRoot, requestedPath);

  if (!isInsideRoot(resolvedRoot, candidate)) {
    throw new AgentError(
      'Path escapes the configured repository root.',
      'PATH_NOT_ALLOWED'
    );
  }

  let existing = candidate;

  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);

    if (parent === existing) {
      throw new AgentError(
        'Unable to resolve requested path.',
        'INVALID_PATH'
      );
    }

    existing = parent;
  }

  const realExisting = fs.realpathSync(existing);

  if (!isInsideRoot(resolvedRoot, realExisting)) {
    throw new AgentError(
      'Path resolves outside the configured repository root.',
      'PATH_NOT_ALLOWED'
    );
  }

  return candidate;
}

function openRegularFile(filePath, maxBytes) {
  let descriptor;

  try {
    const noFollow = fs.constants.O_NOFOLLOW || 0;

    descriptor = fs.openSync(
      filePath,
      fs.constants.O_RDONLY | noFollow
    );

    const stat = fs.fstatSync(descriptor);

    if (!stat.isFile()) {
      throw new AgentError(
        'Target must be a regular file.',
        'UNSAFE_FILE'
      );
    }

    if (stat.size > maxBytes) {
      throw new AgentError(
        `File exceeds the ${maxBytes}-byte limit.`,
        'FILE_TOO_LARGE'
      );
    }

    return { descriptor, stat };
  } catch (error) {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
    }

    if (error instanceof AgentError) {
      throw error;
    }

    if (error.code === 'ELOOP') {
      throw new AgentError(
        'Symbolic links are not permitted for this file.',
        'UNSAFE_FILE',
        { cause: error }
      );
    }

    throw new AgentError(
      'Unable to safely open the requested file.',
      'FILE_READ_ERROR',
      { cause: error }
    );
  }
}

function readRegularFile(filePath, maxBytes) {
  const { descriptor, stat } = openRegularFile(filePath, maxBytes);

  try {
    const chunks = [];
    const buffer = Buffer.alloc(64 * 1024);
    let total = 0;

    while (true) {
      const bytesRead = fs.readSync(
        descriptor,
        buffer,
        0,
        buffer.length,
        null
      );

      if (bytesRead === 0) {
        break;
      }

      total += bytesRead;

      if (total > maxBytes) {
        throw new AgentError(
          'File exceeded the permitted read size.',
          'FILE_TOO_LARGE'
        );
      }

      chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
    }

    return {
      data: Buffer.concat(chunks),
      stat
    };
  } finally {
    fs.closeSync(descriptor);
  }
}

function getRepositoryMetadata(config) {
  const packagePath = path.join(
    config.repositoryRoot,
    'package.json'
  );

  let packageInfo = null;

  if (fs.existsSync(packagePath)) {
    try {
      const { data } = readRegularFile(
        packagePath,
        1024 * 1024
      );

      packageInfo = JSON.parse(data.toString('utf8'));

      if (!isPlainObject(packageInfo)) {
        throw new Error(
          'Package metadata must be a JSON object.'
        );
      }
    } catch (error) {
      throw new AgentError(
        'Unable to read valid package metadata.',
        'INVALID_PACKAGE_METADATA',
        { cause: error }
      );
    }
  }

  const gitPath = path.join(config.repositoryRoot, '.git');
  let gitMetadataFound = false;

  try {
    const stat = fs.lstatSync(gitPath);
    gitMetadataFound = stat.isDirectory() || stat.isFile();
  } catch {
    gitMetadataFound = false;
  }

  return {
    root: config.repositoryRoot,
    packageName:
      typeof packageInfo?.name === 'string'
        ? packageInfo.name
        : null,
    packageVersion:
      typeof packageInfo?.version === 'string'
        ? packageInfo.version
        : null,
    packageJsonFound: packageInfo !== null,
    gitMetadataFound,
    nodeVersion: process.version,
    platform: process.platform,
    architecture: process.arch
  };
}

class TaskRunner {
  constructor(config, logger) {
    this.config = validateAgentConfig(config);
    this.logger = logger || createLogger(this.config.logLevel);
    this.handlers = new Map();
    this.activeTasks = new Map();
  }

  register(taskType, handler, options = {}) {
    if (
      typeof taskType !== 'string' ||
      !/^[a-z][a-z0-9.-]{1,79}$/.test(taskType)
    ) {
      throw new AgentError(
        'Invalid task type identifier.',
        'INVALID_TASK_TYPE'
      );
    }

    if (typeof handler !== 'function') {
      throw new AgentError(
        'Task handler must be a function.',
        'INVALID_TASK_HANDLER'
      );
    }

    if (!isPlainObject(options)) {
      throw new AgentError(
        'Task registration options must be a plain object.',
        'INVALID_TASK_OPTIONS'
      );
    }

    if (this.handlers.has(taskType)) {
      throw new AgentError(
        `Task handler already registered: ${taskType}`,
        'DUPLICATE_TASK_HANDLER'
      );
    }

    const timeoutMs = options.timeoutMs === undefined
      ? this.config.taskTimeoutMs
      : validateInteger(
          options.timeoutMs,
          'Task handler timeout',
          1,
          3600000
        );

    this.handlers.set(taskType, Object.freeze({
      handler,
      timeoutMs
    }));

    return this;
  }

  async run(taskType, parameters = {}) {
    const taskId = crypto.randomUUID();
    const registered = this.handlers.get(taskType);

    const result = {
      taskId,
      taskType,
      status: 'pending',
      startedAt: null,
      finishedAt: null,
      error: null,
      data: null
    };

    if (!registered) {
      result.status = 'failed';
      result.error = {
        code: 'UNKNOWN_TASK_TYPE',
        message: 'The requested task is not registered.'
      };

      return result;
    }

    if (!isPlainObject(parameters)) {
      result.status = 'failed';
      result.error = {
        code: 'INVALID_TASK_PARAMETERS',
        message: 'Task parameters must be a plain JSON object.'
      };

      return result;
    }

    if (this.activeTasks.size >= this.config.maxConcurrentTasks) {
      result.status = 'skipped';
      result.error = {
        code: 'CONCURRENCY_LIMIT',
        message: 'The configured task concurrency limit was reached.'
      };

      return result;
    }

    const controller = new AbortController();

    let resolveCancellation;

    const cancellationPromise = new Promise((resolve) => {
      resolveCancellation = resolve;
    });

    const task = {
      taskId,
      taskType,
      controller,
      startedAt: Date.now(),
      executionFinished: false,
      handlerSettled: false,

      cancel: (reason = 'Task cancelled.') => {
        if (controller.signal.aborted) {
          return false;
        }

        const error = new AgentError(
          reason,
          'TASK_CANCELLED'
        );

        controller.abort(error);

        resolveCancellation({
          type: 'cancelled',
          error
        });

        return true;
      }
    };

    this.activeTasks.set(taskId, task);

    result.status = 'running';
    result.startedAt = new Date().toISOString();

    this.logger.info('Task started.', {
      taskId,
      taskType
    });

    let timeout;

    try {
      const timeoutPromise = new Promise((resolve) => {
        timeout = setTimeout(() => {
          const error = new AgentError(
            'Task exceeded its execution time limit.',
            'TASK_TIMEOUT'
          );

          if (!controller.signal.aborted) {
            controller.abort(error);
          }

          resolve({
            type: 'timed_out',
            error
          });
        }, registered.timeoutMs);
      });

      const handlerPromise = Promise.resolve()
        .then(() => registered.handler({
          taskId,
          parameters,
          config: this.config,
          signal: controller.signal
        }))
        .then(
          (data) => ({
            type: 'succeeded',
            data
          }),
          (error) => ({
            type: 'failed',
            error
          })
        );

      /*
       * Do not release the concurrency slot merely because the timeout
       * or cancellation response has been returned. A handler that ignores
       * AbortSignal may still be executing.
       */
      handlerPromise.then(() => {
        task.handlerSettled = true;

        if (task.executionFinished) {
          this.activeTasks.delete(taskId);
        }
      });

      const outcome = await Promise.race([
        handlerPromise,
        timeoutPromise,
        cancellationPromise
      ]);

      if (outcome.type === 'succeeded') {
        result.status = 'succeeded';
        result.data = outcome.data;
      } else {
        const error = outcome.error || new Error('Task failed.');

        result.status = outcome.type === 'timed_out'
          ? 'timed_out'
          : outcome.type === 'cancelled'
            ? 'cancelled'
            : 'failed';

        result.error = {
          code: error.code || 'TASK_FAILED',
          message: error.code
            ? String(error.message).slice(0, 1000)
            : 'Task failed. See sanitized logs for diagnostics.'
        };

        this.logger.error('Task failed.', {
          taskId,
          taskType,
          errorCode: result.error.code,
          status: result.status
        });
      }
    } catch (error) {
      result.status = 'failed';
      result.error = {
        code: error.code || 'TASK_FAILED',
        message: error.code
          ? String(error.message).slice(0, 1000)
          : 'Task failed. See sanitized logs for diagnostics.'
      };
    } finally {
      clearTimeout(timeout);

      task.executionFinished = true;

      if (task.handlerSettled) {
        this.activeTasks.delete(taskId);
      }

      result.finishedAt = new Date().toISOString();

      this.logger.info('Task finished.', {
        taskId,
        taskType,
        status: result.status
      });
    }

    return result;
  }

  async cancel(taskId) {
    const task = this.activeTasks.get(taskId);

    if (!task) {
      return false;
    }

    return task.cancel();
  }

  getStatus() {
    return {
      registeredTaskTypes: [...this.handlers.keys()].sort(),
      activeTasks: [...this.activeTasks.values()].map((task) => ({
        taskId: task.taskId,
        taskType: task.taskType,
        runningForMs: Date.now() - task.startedAt,
        cancellationRequested: task.controller.signal.aborted
      }))
    };
  }
}

/**
 * Runs the configured backup script without exposing a general-purpose
 * command execution interface.
 */
function runBackupProcess({
  scriptPath,
  repositoryRoot,
  scope,
  signal,
  maxOutputBytes
}) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new AgentError(
        'Backup was cancelled.',
        'TASK_CANCELLED'
      ));

      return;
    }

    const args = scope === 'repository'
      ? ['backup', '--full']
      : ['backup'];

    const child = spawn(
      '/bin/bash',
      [scriptPath, ...args],
      {
        cwd: repositoryRoot,
        env: {
          PATH: process.env.PATH || '/usr/bin:/bin',
          HOME: os.homedir(),
          MEDORBITS_REPO_ROOT: repositoryRoot
        },
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      }
    );

    const stdout = [];
    const stderr = [];

    let stdoutBytes = 0;
    let stderrBytes = 0;
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let settled = false;
    let forceKillTimer;

    const cleanup = () => {
      signal.removeEventListener('abort', onAbort);

      if (forceKillTimer) {
        clearTimeout(forceKillTimer);
        forceKillTimer = undefined;
      }
    };

    const rejectOnce = (error) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      reject(error);
    };

    const collect = (target, chunk, currentBytes, streamName) => {
      const remaining = maxOutputBytes - currentBytes;

      if (remaining <= 0) {
        if (streamName === 'stdout') {
          stdoutTruncated = true;
        } else {
          stderrTruncated = true;
        }

        return currentBytes;
      }

      const acceptedLength = Math.min(
        chunk.length,
        remaining
      );

      if (acceptedLength < chunk.length) {
        if (streamName === 'stdout') {
          stdoutTruncated = true;
        } else {
          stderrTruncated = true;
        }
      }

      target.push(chunk.subarray(0, acceptedLength));

      return currentBytes + acceptedLength;
    };

    const onAbort = () => {
      if (settled) {
        return;
      }

      try {
        child.kill('SIGTERM');
      } catch {
        // The close/error event will settle the operation.
      }

      forceKillTimer = setTimeout(() => {
        if (!settled) {
          try {
            child.kill('SIGKILL');
          } catch {
            // The process may already have exited.
          }
        }
      }, 3000);

      forceKillTimer.unref();
    };

    signal.addEventListener('abort', onAbort, { once: true });

    child.stdout.on('data', (chunk) => {
      stdoutBytes = collect(
        stdout,
        chunk,
        stdoutBytes,
        'stdout'
      );
    });

    child.stderr.on('data', (chunk) => {
      stderrBytes = collect(
        stderr,
        chunk,
        stderrBytes,
        'stderr'
      );
    });

    child.on('error', (error) => {
      rejectOnce(new AgentError(
        'Unable to launch the backup process.',
        'BACKUP_PROCESS_ERROR',
        { cause: error }
      ));
    });

    child.on('close', (code, childSignal) => {
      if (settled) {
        return;
      }

      cleanup();

      if (signal.aborted) {
        rejectOnce(new AgentError(
          'Backup operation was interrupted.',
          'TASK_CANCELLED'
        ));

        return;
      }

      if (code !== 0) {
        rejectOnce(new AgentError(
          `Backup process failed (exit code: ${code}, signal: ${childSignal || 'none'}).`,
          'BACKUP_FAILED'
        ));

        return;
      }

      settled = true;

      resolve({
        status: 'completed',
        scope,
        exitCode: code,
        output: Buffer.concat(stdout).toString('utf8').trim(),
        diagnostic: Buffer.concat(stderr).toString('utf8').trim(),
        outputTruncated: stdoutTruncated || stderrTruncated
      });
    });

    /*
     * Handle cancellation that occurred between the initial check and
     * listener registration.
     */
    if (signal.aborted) {
      onAbort();
    }
  });
}

function createAgent(options = {}) {
  if (!isPlainObject(options)) {
    throw new AgentError(
      'Agent options must be a plain object.',
      'INVALID_OPTIONS'
    );
  }

  const config = validateAgentConfig(
    options.config || loadConfiguration()
  );

  const logger = options.logger || createLogger(config.logLevel);

  for (const method of ['debug', 'info', 'warn', 'error']) {
    if (typeof logger[method] !== 'function') {
      throw new AgentError(
        `Logger must implement ${method}().`,
        'INVALID_LOGGER'
      );
    }
  }

  const runner = new TaskRunner(config, logger);

  runner.register('agent.status', async () => ({
    service: SERVICE_NAME,
    version: VERSION,
    status: 'running',
    pid: process.pid,
    uptimeSeconds: Math.floor(process.uptime()),
    memoryUsage: process.memoryUsage(),
    tasks: runner.getStatus()
  }));

  runner.register('repository.status', async () => (
    getRepositoryMetadata(config)
  ));

  runner.register(
    'repository.inspect-file',
    async ({ parameters }) => {
      if (typeof parameters.path !== 'string') {
        throw new AgentError(
          'Provide a relative file path.',
          'INVALID_PARAMETERS'
        );
      }

      const filePath = resolveInsideRoot(
        config.repositoryRoot,
        parameters.path
      );

      const { data, stat } = readRegularFile(
        filePath,
        config.maxInspectBytes
      );

      return {
        path: path.relative(config.repositoryRoot, filePath),
        sizeBytes: data.length,
        modifiedAt: stat.mtime.toISOString(),
        extension: path.extname(filePath),
        sha256: crypto
          .createHash('sha256')
          .update(data)
          .digest('hex')
      };
    }
  );

  runner.register(
    'repository.validate-json',
    async ({ parameters, signal }) => {
      const requestedPaths = parameters.paths;

      if (
        !Array.isArray(requestedPaths) ||
        requestedPaths.length === 0 ||
        requestedPaths.length > config.maxJsonFiles
      ) {
        throw new AgentError(
          `Provide between 1 and ${config.maxJsonFiles} JSON file paths.`,
          'INVALID_PARAMETERS'
        );
      }

      const results = [];

      for (const relativePath of requestedPaths) {
        if (signal.aborted) {
          throw new AgentError(
            'JSON validation was cancelled.',
            'TASK_CANCELLED'
          );
        }

        try {
          if (typeof relativePath !== 'string') {
            throw new AgentError(
              'JSON file path must be a string.',
              'INVALID_PATH'
            );
          }

          const filePath = resolveInsideRoot(
            config.repositoryRoot,
            relativePath
          );

          const { data } = readRegularFile(
            filePath,
            config.maxJsonBytes
          );

          JSON.parse(data.toString('utf8'));

          results.push({
            path: relativePath,
            valid: true
          });
        } catch (error) {
          results.push({
            path: String(relativePath).slice(0, 500),
            valid: false,
            errorCode: error.code || 'INVALID_JSON',
            message: error.code
              ? String(error.message).slice(0, 500)
              : 'JSON parsing failed.'
          });
        }
      }

      const passed = results.filter((item) => item.valid).length;
      const failed = results.length - passed;

      return {
        status: failed === 0 ? 'passed' : 'failed',
        total: results.length,
        passed,
        failed,
        results
      };
    }
  );

  runner.register(
    'backup.create',
    async ({ parameters, signal }) => {
      const scope = parameters.scope || 'local-agent';

      if (!['local-agent', 'repository'].includes(scope)) {
        throw new AgentError(
          'Backup scope must be local-agent or repository.',
          'INVALID_BACKUP_SCOPE'
        );
      }

      if (process.platform === 'win32') {
        throw new AgentError(
          'The configured Bash backup script is not supported on Windows.',
          'BACKUP_PLATFORM_UNSUPPORTED'
        );
      }

      const scriptPath = resolveInsideRoot(
        config.repositoryRoot,
        config.backupScript
      );

      /*
       * Open and verify the script using O_NOFOLLOW. Close this descriptor
       * before spawning; this check reduces risk but does not eliminate
       * replacement races between verification and process launch.
       */
      const { descriptor, stat } = openRegularFile(
        scriptPath,
        2 * 1024 * 1024
      );

      fs.closeSync(descriptor);

      if (!stat.isFile()) {
        throw new AgentError(
          'Backup script must be a regular file.',
          'UNSAFE_BACKUP_SCRIPT'
        );
      }

      return runBackupProcess({
        scriptPath,
        repositoryRoot: config.repositoryRoot,
        scope,
        signal,
        maxOutputBytes: config.maxBackupOutputBytes
      });
    }
  );

  return Object.freeze({
    config,
    logger,
    runner,

    async execute(taskType, parameters = {}) {
      return runner.run(taskType, parameters);
    },

    getStatus() {
      return {
        service: SERVICE_NAME,
        version: VERSION,
        repositoryRoot: config.repositoryRoot,
        tasks: runner.getStatus()
      };
    },

    async cancel(taskId) {
      return runner.cancel(taskId);
    }
  });
}

async function main() {
  try {
    const config = loadConfiguration();
    const logger = createLogger(config.logLevel);
    const agent = createAgent({ config, logger });

    const command = process.argv[2] || 'status';
    let result;

    switch (command) {
      case 'status':
        result = await agent.execute('agent.status');
        break;

      case 'repository-status':
        result = await agent.execute('repository.status');
        break;

      case 'inspect': {
        const requestedPath = process.argv[3];

        if (!requestedPath) {
          throw new AgentError(
            'Usage: node local-agent/src/index.js inspect RELATIVE_PATH',
            'INVALID_ARGUMENTS'
          );
        }

        result = await agent.execute(
          'repository.inspect-file',
          { path: requestedPath }
        );

        break;
      }

      case 'validate-json': {
        const requestedPaths = process.argv.slice(3);

        if (requestedPaths.length === 0) {
          throw new AgentError(
            'Usage: node local-agent/src/index.js validate-json FILE.json [...]',
            'INVALID_ARGUMENTS'
          );
        }

        result = await agent.execute(
          'repository.validate-json',
          { paths: requestedPaths }
        );

        break;
      }

      case 'backup': {
        const scope = process.argv[3] || 'local-agent';

        result = await agent.execute(
          'backup.create',
          { scope }
        );

        break;
      }

      case 'help':
      case '--help':
      case '-h':
        process.stdout.write([
          'MedOrbits Local Agent',
          '',
          'Commands:',
          '  node local-agent/src/index.js status',
          '  node local-agent/src/index.js repository-status',
          '  node local-agent/src/index.js inspect RELATIVE_PATH',
          '  node local-agent/src/index.js validate-json FILE.json [...]',
          '  node local-agent/src/index.js backup [local-agent|repository]',
          '  node local-agent/src/index.js help',
          ''
        ].join('\n'));

        return;

      default:
        throw new AgentError(
          'Unknown command.',
          'UNKNOWN_COMMAND'
        );
    }

    process.stdout.write(
      `${JSON.stringify(result, null, 2)}\n`
    );

    if (
      result.status !== 'succeeded' ||
      result.data?.status === 'failed'
    ) {
      process.exitCode = 1;
    }
  } catch (error) {
    const safeError = {
      service: SERVICE_NAME,
      status: 'failed',
      error: {
        code: error.code || 'STARTUP_ERROR',
        message: error.code
          ? String(error.message).slice(0, 1000)
          : 'Unexpected error. Review local diagnostics.'
      }
    };

    process.stderr.write(
      `${JSON.stringify(safeError, null, 2)}\n`
    );

    process.exitCode = 1;
  }
}

const currentFilePath = fileURLToPath(import.meta.url);
const invokedFilePath = process.argv[1]
  ? path.resolve(process.argv[1])
  : null;

if (
  invokedFilePath &&
  pathToFileURL(invokedFilePath).href === pathToFileURL(currentFilePath).href
) {
  await main();
}

export {
  VERSION,
  SERVICE_NAME,
  DEFAULT_CONFIG,
  VALID_TASK_STATES,
  AgentError,
  createLogger,
  sanitizeMetadata,
  loadConfiguration,
  validateAgentConfig,
  isInsideRoot,
  resolveInsideRoot,
  openRegularFile,
  readRegularFile,
  getRepositoryMetadata,
  TaskRunner,
  createAgent
};
