
'use strict';

/**
 * MedOrbits Local Agent -- Agent Configuration
 * --------------------------------------------
 * Combines environment and filesystem path configuration
 * into one validated, immutable configuration object.
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-ins only.
 *
 * Related modules:
 *   ./env.js
 *   ./path.js
 */

const path = require('node:path');

const {
  parseConfiguration
} = require('./env');

const {
  createPathConfiguration
} = require('./path');

const AGENT_CONFIG_VERSION = '1.1.0';

const DEFAULT_AGENT_RELATIVE_PATH = 'local-agent';

const DEFAULT_DIRECTORY_NAMES = Object.freeze({
  logs: 'logs',
  backups: 'backups'
});

/**
 * Custom configuration error.
 */
class AgentConfigurationError extends Error {
  constructor(message, options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'AgentConfigurationError';
    this.code = options.code || 'AGENT_CONFIG_ERROR';
    this.key = options.key || null;

    Error.captureStackTrace?.(this, AgentConfigurationError);
  }
}

/**
 * Check whether a value is a plain object.
 */
function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

/**
 * Validate the options object.
 */
function validateOptions(options) {
  if (!isPlainObject(options)) {
    throw new AgentConfigurationError(
      'Configuration options must be a plain object.',
      {
        code: 'INVALID_OPTIONS'
      }
    );
  }

  if (
    Object.hasOwn(options, 'environment') &&
    !isPlainObject(options.environment)
  ) {
    throw new AgentConfigurationError(
      'Environment configuration must be a plain object.',
      {
        code: 'INVALID_ENVIRONMENT'
      }
    );
  }

  if (
    Object.hasOwn(options, 'cwd') &&
    (
      typeof options.cwd !== 'string' ||
      options.cwd.trim().length === 0
    )
  ) {
    throw new AgentConfigurationError(
      'Working directory must be a non-empty string.',
      {
        code: 'INVALID_WORKING_DIRECTORY',
        key: 'cwd'
      }
    );
  }

  if (
    Object.hasOwn(options, 'root') &&
    (
      typeof options.root !== 'string' ||
      options.root.trim().length === 0
    )
  ) {
    throw new AgentConfigurationError(
      'Repository root must be a non-empty string.',
      {
        code: 'INVALID_ROOT',
        key: 'root'
      }
    );
  }

  if (
    Object.hasOwn(options, 'agentRelativePath') &&
    (
      typeof options.agentRelativePath !== 'string' ||
      options.agentRelativePath.trim().length === 0
    )
  ) {
    throw new AgentConfigurationError(
      'Agent relative path must be a non-empty string.',
      {
        code: 'INVALID_AGENT_PATH',
        key: 'agentRelativePath'
      }
    );
  }

  if (
    Object.hasOwn(options, 'directoryNames') &&
    !isPlainObject(options.directoryNames)
  ) {
    throw new AgentConfigurationError(
      'Directory names must be supplied as an object.',
      {
        code: 'INVALID_DIRECTORY_NAMES',
        key: 'directoryNames'
      }
    );
  }

  if (
    Object.hasOwn(options, 'excludedDirectories') &&
    !Array.isArray(options.excludedDirectories)
  ) {
    throw new AgentConfigurationError(
      'Excluded directories must be supplied as an array.',
      {
        code: 'INVALID_EXCLUDED_DIRECTORIES',
        key: 'excludedDirectories'
      }
    );
  }
}

/**
 * Recursively freeze plain configuration values.
 *
 * Uses WeakSet to avoid infinite recursion when
 * circular references are encountered.
 *
 * Note:
 * Object.freeze does not make Map, Set, or other
 * mutable built-in collections internally immutable.
 * Configuration modules should return plain data objects.
 */
function deepFreeze(value, seen = new WeakSet()) {
  if (
    value === null ||
    typeof value !== 'object' ||
    seen.has(value)
  ) {
    return value;
  }

  seen.add(value);

  if (Array.isArray(value) || isPlainObject(value)) {
    for (const key of Reflect.ownKeys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);

      if (descriptor && Object.hasOwn(descriptor, 'value')) {
        deepFreeze(descriptor.value, seen);
      }
    }
  }

  return Object.freeze(value);
}

/**
 * Safely resolve the working directory.
 */
function resolveWorkingDirectory(cwd) {
  try {
    return path.resolve(cwd);
  } catch (error) {
    throw new AgentConfigurationError(
      'Unable to resolve the working directory.',
      {
        code: 'INVALID_WORKING_DIRECTORY',
        key: 'cwd',
        cause: error
      }
    );
  }
}

/**
 * Resolve the requested repository root.
 */
function resolveRepositoryRoot(options, cwd, envConfig) {
  try {
    if (Object.hasOwn(options, 'root')) {
      return path.resolve(cwd, options.root);
    }

    return path.resolve(envConfig.root);
  } catch (error) {
    throw new AgentConfigurationError(
      'Unable to resolve the repository root.',
      {
        code: 'INVALID_ROOT',
        key: 'root',
        cause: error
      }
    );
  }
}

/**
 * Create the complete agent configuration.
 *
 * Options:
 *   environment:
 *     Environment object. Defaults to process.env.
 *
 *   cwd:
 *     Working directory used for relative paths.
 *
 *   root:
 *     Optional repository root override.
 *
 *   agentRelativePath:
 *     Relative path to the local-agent directory.
 *
 *   directoryNames:
 *     Optional directory-name overrides.
 *
 *   excludedDirectories:
 *     Optional excluded directory list.
 */
function createAgentConfiguration(options = {}) {
  validateOptions(options);

  const environment = Object.hasOwn(options, 'environment')
    ? options.environment
    : process.env;

  const cwd = resolveWorkingDirectory(
    Object.hasOwn(options, 'cwd')
      ? options.cwd
      : process.cwd()
  );

  let envConfig;

  try {
    envConfig = parseConfiguration(environment, {
      cwd
    });
  } catch (error) {
    throw new AgentConfigurationError(
      'Unable to create agent environment configuration.',
      {
        code: error.code || 'INVALID_ENV_CONFIG',
        key: error.key || null,
        cause: error
      }
    );
  }

  if (!isPlainObject(envConfig)) {
    throw new AgentConfigurationError(
      'Environment parser returned an invalid configuration.',
      {
        code: 'INVALID_ENV_CONFIG'
      }
    );
  }

  const requestedRoot = resolveRepositoryRoot(
    options,
    cwd,
    envConfig
  );

  let paths;

  try {
    paths = createPathConfiguration({
      root: requestedRoot,

      agentRelativePath:
        options.agentRelativePath ||
        DEFAULT_AGENT_RELATIVE_PATH,

      directoryNames:
        options.directoryNames,

      excludedDirectories:
        options.excludedDirectories
    });
  } catch (error) {
    throw new AgentConfigurationError(
      'Unable to initialize agent filesystem paths.',
      {
        code: error.code || 'INVALID_PATH_CONFIG',
        key: error.key || null,
        cause: error
      }
    );
  }

  if (
    !paths ||
    typeof paths !== 'object' ||
    typeof paths.getStatus !== 'function' ||
    !paths.directories ||
    typeof paths.directories !== 'object'
  ) {
    throw new AgentConfigurationError(
      'Path configuration module returned an invalid result.',
      {
        code: 'INVALID_PATH_CONFIG'
      }
    );
  }

  let pathStatus;

  try {
    pathStatus = paths.getStatus();
  } catch (error) {
    throw new AgentConfigurationError(
      'Unable to retrieve filesystem path status.',
      {
        code: 'PATH_STATUS_ERROR',
        cause: error
      }
    );
  }

  if (!isPlainObject(pathStatus)) {
    throw new AgentConfigurationError(
      'Filesystem path status must be a plain object.',
      {
        code: 'INVALID_PATH_STATUS'
      }
    );
  }

  const root = paths.root;

  if (
    typeof root !== 'string' ||
    root.trim().length === 0
  ) {
    throw new AgentConfigurationError(
      'Path configuration returned an invalid repository root.',
      {
        code: 'INVALID_ROOT'
      }
    );
  }

  if (
    typeof paths.directories.logs !== 'string' ||
    typeof paths.directories.backups !== 'string'
  ) {
    throw new AgentConfigurationError(
      'Required logging or backup directory is missing.',
      {
        code: 'INVALID_DIRECTORY_CONFIG'
      }
    );
  }

  const config = {
    version: AGENT_CONFIG_VERSION,

    environment: envConfig.nodeEnv,

    root,

    agent: {
      ...envConfig.agent,

      name: 'MedOrbits Local Agent',

      enabled: envConfig.agent.enabled,

      readOnly: envConfig.agent.readOnly
    },

    logging: {
      enabled: envConfig.logging.enabled,
      level: envConfig.logging.level,
      directory: paths.directories.logs
    },

    backup: {
      directory: paths.directories.backups,
      retention: envConfig.agent.backupRetention
    },

    limits: {
      maxFileBytes: envConfig.agent.maxFileBytes,
      maxTotalReadBytes: envConfig.agent.maxTotalReadBytes,
      maxFiles: envConfig.agent.maxFiles,
      taskTimeoutMs: envConfig.agent.taskTimeoutMs,
      maxConcurrentTasks: envConfig.agent.maxConcurrentTasks
    },

    ollama: {
      host: envConfig.ollama.host,
      model: envConfig.ollama.model,
      timeoutMs: envConfig.ollama.timeoutMs
    },

    paths: pathStatus
  };

  /**
   * Production safety rule:
   * Write-enabled mode is rejected by default.
   *
   * A future explicitly approved write-mode design
   * should introduce a separate authorization mechanism.
   */
  if (
    config.environment === 'production' &&
    config.agent.readOnly === false
  ) {
    throw new AgentConfigurationError(
      'Write-enabled agent mode is disabled in production by default.',
      {
        code: 'UNSAFE_PRODUCTION_SETTING',
        key: 'MEDORBITS_AGENT_READ_ONLY'
      }
    );
  }

  return deepFreeze(config);
}

/**
 * Return a safe, explicitly selected configuration summary.
 *
 * Never return the original environment object or
 * unrestricted configuration data.
 */
function getSafeConfigSummary(config) {
  if (
    !isPlainObject(config) ||
    !isPlainObject(config.agent) ||
    !isPlainObject(config.logging) ||
    !isPlainObject(config.backup) ||
    !isPlainObject(config.limits) ||
    !isPlainObject(config.ollama)
  ) {
    throw new AgentConfigurationError(
      'A valid agent configuration is required.',
      {
        code: 'INVALID_CONFIG_SUMMARY_INPUT'
      }
    );
  }

  return {
    version: config.version,
    environment: config.environment,
    root: config.root,

    agent: {
      name: config.agent.name,
      enabled: config.agent.enabled,
      readOnly: config.agent.readOnly,
      allowExternalPaths: config.agent.allowExternalPaths
    },

    logging: {
      enabled: config.logging.enabled,
      level: config.logging.level,
      directory: config.logging.directory
    },

    backup: {
      directory: config.backup.directory,
      retention: config.backup.retention
    },

    limits: {
      maxFileBytes: config.limits.maxFileBytes,
      maxTotalReadBytes: config.limits.maxTotalReadBytes,
      maxFiles: config.limits.maxFiles,
      taskTimeoutMs: config.limits.taskTimeoutMs,
      maxConcurrentTasks: config.limits.maxConcurrentTasks
    },

    ollama: {
      host: config.ollama.host,
      model: config.ollama.model,
      timeoutMs: config.ollama.timeoutMs
    }
  };
}

module.exports = {
  AGENT_CONFIG_VERSION,
  AgentConfigurationError,
  createAgentConfiguration,
  getSafeConfigSummary,
  deepFreeze
};
