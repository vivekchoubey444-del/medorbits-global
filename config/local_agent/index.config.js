/**
 * MedOrbits Global -- Repository Configuration Loader
 *
 * File: config/index.config.js
 * Version: 3.1.0
 * Runtime: Node.js >= 22
 * Module system: ESM
 *
 * Responsibilities:
 * - Load repository-wide agent and logging JSON configuration.
 * - Maintain independent configuration and schema versions.
 * - Validate critical configuration structure and security invariants.
 * - Enforce repository-root and Python-project boundaries.
 * - Protect configuration paths against traversal and symlink access.
 * - Expose deeply immutable configuration objects.
 * - Report configuration loading and validation status.
 *
 * Ownership boundary:
 * - The repository agent owns root-level configuration and logging.
 * - The Python project owns its own configuration, database,
 *   dependencies, tests, migrations, runtime and logging.
 * - Python integration is disabled by the current agent configuration.
 *
 * Important:
 * This module performs runtime configuration checks. It does not
 * replace full Draft 2020-12 JSON Schema validation. Integrate a
 * dedicated schema validator before treating schema validation as
 * an enforced runtime control.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/* ================================================================
   1. MODULE AND REPOSITORY PATHS
================================================================ */

const MODULE_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url)
);

export const CONFIG_DIRECTORY = path.resolve(
  MODULE_DIRECTORY
);

export const REPOSITORY_ROOT = path.resolve(
  CONFIG_DIRECTORY,
  ".."
);

export const PYTHON_PROJECT_ROOT = path.resolve(
  REPOSITORY_ROOT,
  "python"
);

export const PYTHON_SCRIPTS_ROOT = path.resolve(
  PYTHON_PROJECT_ROOT,
  "scripts"
);

const CONFIG_FILES = Object.freeze({
  agent: "agent.config.json",
  logging: "logging.config.json"
});

const SCHEMA_FILES = Object.freeze({
  agent: "agent.config.schema.json",
  logging: "logging.config.schema.json"
});

/**
 * Each configuration is versioned independently.
 * Do not assume that the agent and logging configurations
 * must share the same version number.
 */
export const SUPPORTED_SCHEMA_VERSIONS = Object.freeze({
  agent: "3.0.0",
  logging: "3.1.0"
});

export const MODULE_VERSION = "3.1.0";

/* ================================================================
   2. CUSTOM ERRORS
================================================================ */

export class ConfigurationError extends Error {
  constructor(message, options = {}) {
    super(message, options);
    this.name = "ConfigurationError";
    this.code = options.code ?? "CONFIGURATION_ERROR";
  }
}

export class PythonIntegrationDisabledError extends Error {
  constructor(message = "Python integration is disabled.") {
    super(message);
    this.name = "PythonIntegrationDisabledError";
    this.code = "PYTHON_INTEGRATION_DISABLED";
  }
}

/* ================================================================
   3. GENERAL VALIDATION HELPERS
================================================================ */

function assertObject(value, label) {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    throw new ConfigurationError(
      `${label} must be a JSON object.`
    );
  }

  return value;
}

function assertNonEmptyString(value, label) {
  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    throw new ConfigurationError(
      `${label} must be a non-empty string.`
    );
  }

  return value;
}

function assertBoolean(value, label) {
  if (typeof value !== "boolean") {
    throw new ConfigurationError(
      `${label} must be a boolean.`
    );
  }

  return value;
}

function assertArray(value, label) {
  if (!Array.isArray(value)) {
    throw new ConfigurationError(
      `${label} must be an array.`
    );
  }

  return value;
}

function assertPathInside(parent, target, label) {
  const relative = path.relative(parent, target);

  const inside =
    relative === "" ||
    (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    );

  if (!inside) {
    throw new ConfigurationError(
      `${label} escapes its permitted directory.`,
      { code: "PATH_SCOPE_VIOLATION" }
    );
  }

  return target;
}

function assertNoNullBytes(value, label) {
  if (value.includes("\0")) {
    throw new ConfigurationError(
      `${label} contains a null byte.`,
      { code: "INVALID_PATH" }
    );
  }
}

function assertExactValue(actual, expected, label) {
  if (actual !== expected) {
    throw new ConfigurationError(
      `${label} must equal "${expected}".`,
      { code: "CONFIGURATION_VALUE_MISMATCH" }
    );
  }
}

function assertRequiredPaths(actual, required, label) {
  const values = assertArray(actual, label);

  for (const expected of required) {
    if (!values.includes(expected)) {
      throw new ConfigurationError(
        `${label} must include "${expected}".`,
        { code: "REQUIRED_SCOPE_EXCLUSION_MISSING" }
      );
    }
  }
}

/* ================================================================
   4. SECURE CONFIGURATION PATH RESOLUTION
================================================================ */

/**
 * Resolves a file directly within /config.
 *
 * Rejects:
 * - Absolute paths.
 * - Null bytes.
 * - Path traversal.
 * - Symbolic links in the path.
 * - Non-regular files.
 *
 * This is a defensive path check, not a complete defence against
 * filesystem TOCTOU races. The configuration directory must also
 * be protected by operating-system permissions.
 */

export function resolveConfigFile(filename) {
  assertNonEmptyString(
    filename,
    "Configuration filename"
  );

  assertNoNullBytes(
    filename,
    "Configuration filename"
  );

  if (path.isAbsolute(filename)) {
    throw new ConfigurationError(
      "Absolute configuration paths are not permitted.",
      { code: "ABSOLUTE_PATH_REJECTED" }
    );
  }

  const resolved = path.resolve(
    CONFIG_DIRECTORY,
    filename
  );

  assertPathInside(
    CONFIG_DIRECTORY,
    resolved,
    "Configuration path"
  );

  const relative = path.relative(
    CONFIG_DIRECTORY,
    resolved
  );

  const segments = relative.split(path.sep);

  let current = CONFIG_DIRECTORY;

  for (const segment of segments) {
    current = path.join(current, segment);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error.code === "ENOENT") {
        throw new ConfigurationError(
          `Configuration path does not exist: ${relative}`,
          { cause: error, code: "CONFIGURATION_FILE_NOT_FOUND" }
        );
      }

      throw new ConfigurationError(
        `Unable to inspect configuration path: ${relative}`,
        { cause: error, code: "CONFIGURATION_PATH_INSPECTION_FAILED" }
      );
    }

    if (stat.isSymbolicLink()) {
      throw new ConfigurationError(
        `Symbolic links are not permitted: ${relative}`,
        { code: "SYMLINK_REJECTED" }
      );
    }
  }

  const finalStat = fs.lstatSync(resolved);

  if (!finalStat.isFile()) {
    throw new ConfigurationError(
      `Configuration path is not a regular file: ${relative}`,
      { code: "INVALID_CONFIGURATION_FILE_TYPE" }
    );
  }

  return resolved;
}

/* ================================================================
   5. JSON FILE LOADING
================================================================ */

export function readJsonFile(filename) {
  const resolved = resolveConfigFile(filename);

  let content;

  try {
    content = fs.readFileSync(
      resolved,
      "utf8"
    );
  } catch (error) {
    throw new ConfigurationError(
      `Unable to read ${filename}: ${error.message}`,
      {
        cause: error,
        code: "CONFIGURATION_READ_FAILED"
      }
    );
  }

  try {
    return JSON.parse(content);
  } catch (error) {
    throw new ConfigurationError(
      `Invalid JSON in ${filename}: ${error.message}`,
      {
        cause: error,
        code: "INVALID_JSON"
      }
    );
  }
}

/* ================================================================
   6. CONFIGURATION VERSION VALIDATION
================================================================ */

function assertConfigurationVersion(
  config,
  filename,
  expectedVersion
) {
  assertObject(config, filename);

  assertExactValue(
    config.schema_version,
    expectedVersion,
    `${filename} schema_version`
  );

  assertExactValue(
    config.config_version,
    expectedVersion,
    `${filename} config_version`
  );
}

function assertSchemaReference(
  config,
  expectedSchema,
  filename
) {
  assertExactValue(
    config.$schema,
    `./${expectedSchema}`,
    `${filename} $schema`
  );
}

/* ================================================================
   7. AGENT APPLICATION VALIDATION
================================================================ */

function validateAgentApplication(agentConfig) {
  const application = assertObject(
    agentConfig.application,
    "Agent application"
  );

  assertExactValue(
    application.name,
    "medorbits-agent",
    "Agent application name"
  );

  return application;
}

/* ================================================================
   8. REPOSITORY SCOPE VALIDATION
================================================================ */

function validateAgentRepositoryScope(agentConfig) {
  const scope = assertObject(
    agentConfig.repository_scope,
    "Agent repository_scope"
  );

  assertExactValue(
    scope.enabled,
    true,
    "Agent repository scope enabled"
  );

  assertExactValue(
    scope.scope,
    "repository_root",
    "Agent repository scope"
  );

  assertExactValue(
    scope.repository_root,
    ".",
    "Agent repository root"
  );

  assertRequiredPaths(
    scope.excluded_paths,
    [
      "python",
      "python/**",
      "**/python/**"
    ],
    "Agent excluded_paths"
  );

  const pythonExclusion = assertObject(
    scope.python_exclusion,
    "Agent Python exclusion"
  );

  const requiredFlags = [
    "enabled",
    "exclude_configuration",
    "exclude_runtime_operations",
    "exclude_automation",
    "exclude_file_modification",
    "exclude_file_deletion",
    "exclude_package_operations"
  ];

  for (const flag of requiredFlags) {
    assertExactValue(
      pythonExclusion[flag],
      true,
      `Agent Python exclusion ${flag}`
    );
  }

  return scope;
}

function validateLoggingRepositoryScope(loggingConfig) {
  const scope = assertObject(
    loggingConfig.repository_scope,
    "Logging repository_scope"
  );

  assertExactValue(
    scope.scope,
    "repository_root",
    "Logging repository scope"
  );

  assertExactValue(
    scope.repository_root,
    ".",
    "Logging repository root"
  );

  assertRequiredPaths(
    scope.excluded_paths,
    [
      "python",
      "python/**",
      "**/python/**"
    ],
    "Logging excluded_paths"
  );

  assertExactValue(
    scope.exclude_python_project,
    true,
    "Logging Python project exclusion"
  );

  assertExactValue(
    scope.exclude_python_logging,
    true,
    "Logging Python logging exclusion"
  );

  assertExactValue(
    scope.reject_path_traversal,
    true,
    "Logging path traversal protection"
  );

  assertExactValue(
    scope.reject_symbolic_link_scope_escape,
    true,
    "Logging symbolic-link scope protection"
  );

  assertExactValue(
    scope.enforce_project_ownership,
    true,
    "Logging project ownership enforcement"
  );

  return scope;
}

/* ================================================================
   9. LOGGING CONFIGURATION VALIDATION
================================================================ */

function validateLoggingConfiguration(loggingConfig) {
  assertObject(
    loggingConfig,
    "Logging configuration"
  );

  const application = assertObject(
    loggingConfig.application,
    "Logging application"
  );

  assertExactValue(
    application.name,
    "medorbits-agent",
    "Logging application name"
  );

  assertExactValue(
    application.component,
    "logging-engine",
    "Logging component"
  );

  const logging = assertObject(
    loggingConfig.logging,
    "Logging settings"
  );

  assertExactValue(
    logging.format,
    "jsonl",
    "Logging format"
  );

  assertExactValue(
    logging.encoding,
    "utf-8",
    "Logging encoding"
  );

  assertExactValue(
    logging.timezone,
    "UTC",
    "Logging timezone"
  );

  assertExactValue(
    logging.application_identity_required,
    true,
    "Logging application identity requirement"
  );

  assertExactValue(
    logging.prevent_cross_project_log_routing,
    true,
    "Logging cross-project routing protection"
  );

  const outputs = assertObject(
    loggingConfig.outputs,
    "Logging outputs"
  );

  const files = assertObject(
    outputs.files,
    "Logging file output"
  );

  assertExactValue(
    files.directory,
    ".medorbits/agent/logs",
    "Logging output directory"
  );

  assertExactValue(
    files.reject_symbolic_links,
    true,
    "Logging symbolic-link protection"
  );

  assertExactValue(
    files.verify_directory_ownership,
    true,
    "Logging directory ownership verification"
  );

  const streams = assertObject(
    files.streams,
    "Logging streams"
  );

  const expectedStreams = [
    "startup",
    "error",
    "activity",
    "audit",
    "security",
    "runtime"
  ];

  for (const streamName of expectedStreams) {
    const stream = assertObject(
      streams[streamName],
      `Logging stream ${streamName}`
    );

    assertExactValue(
      stream.sensitive_data_allowed,
      false,
      `Logging stream ${streamName} sensitive-data policy`
    );

    assertExactValue(
      stream.append_only,
      true,
      `Logging stream ${streamName} append-only policy`
    );

    assertNonEmptyString(
      stream.filename,
      `Logging stream ${streamName} filename`
    );
  }

  const redaction = assertObject(
    loggingConfig.redaction,
    "Logging redaction"
  );

  assertExactValue(
    redaction.enabled,
    true,
    "Logging redaction enabled"
  );

  assertExactValue(
    redaction.redact_before_serialization,
    true,
    "Logging pre-serialization redaction"
  );

  assertExactValue(
    redaction.fail_on_redaction_error,
    true,
    "Logging redaction failure policy"
  );

  const security = assertObject(
    loggingConfig.security,
    "Logging security"
  );

  const mandatorySecurityFlags = [
    "restrict_log_directory",
    "restrict_file_permissions",
    "validate_file_paths",
    "reject_path_traversal",
    "resolve_paths_within_log_directory",
    "reject_unexpected_file_types",
    "protect_audit_stream",
    "protect_security_stream",
    "redact_before_write",
    "prevent_log_injection",
    "reject_symlinked_log_directory",
    "verify_log_directory_ownership",
    "restrict_archive_paths",
    "reject_hard_linked_sensitive_files",
    "protect_active_log_files",
    "prevent_python_log_access",
    "prevent_cross_project_log_access"
  ];

  for (const flag of mandatorySecurityFlags) {
    assertExactValue(
      security[flag],
      true,
      `Logging security ${flag}`
    );
  }

  assertExactValue(
    security.follow_symbolic_links,
    false,
    "Logging symbolic-link following"
  );

  assertExactValue(
    security.allow_external_log_paths,
    false,
    "External log paths"
  );

  assertExactValue(
    security.allow_remote_log_targets,
    false,
    "Remote log targets"
  );

  assertExactValue(
    security.allow_plaintext_secrets,
    false,
    "Plaintext secrets"
  );

  const rotation = assertObject(
    loggingConfig.rotation,
    "Logging rotation"
  );

  assertExactValue(
    rotation.archive_directory,
    ".medorbits/agent/logs/archive",
    "Logging archive directory"
  );

  assertExactValue(
    rotation.reject_archive_overwrite,
    true,
    "Logging archive overwrite protection"
  );

  const retention = assertObject(
    loggingConfig.retention,
    "Logging retention"
  );

  assertExactValue(
    retention.preserve_legal_holds,
    true,
    "Logging legal-hold preservation"
  );

  assertExactValue(
    retention.require_verified_file_ownership,
    true,
    "Logging retention ownership verification"
  );

  assertExactValue(
    retention.prevent_path_escape,
    true,
    "Logging retention path protection"
  );

  const audit = assertObject(
    loggingConfig.audit,
    "Logging audit"
  );

  assertExactValue(
    audit.allow_sensitive_payloads,
    false,
    "Audit sensitive payload policy"
  );

  assertExactValue(
    audit.append_only_policy,
    true,
    "Audit append-only policy"
  );

  const auditIntegrity = assertObject(
    audit.integrity,
    "Audit integrity"
  );

  if (
    auditIntegrity.tamper_evidence === "hash_chain" &&
    (
      auditIntegrity.enabled !== true ||
      auditIntegrity.canonicalization !== "RFC8785_JCS" ||
      ![
        "environment",
        "secret_manager",
        "hardware_security_module"
      ].includes(auditIntegrity.hash_chain_key_source)
    )
  ) {
    throw new ConfigurationError(
      "Audit hash-chain settings are incomplete.",
      { code: "INVALID_AUDIT_INTEGRITY_CONFIGURATION" }
    );
  }

  return true;
}

/* ================================================================
   10. PYTHON INTEGRATION BOUNDARY
================================================================ */

/**
 * The current root-agent configuration declares Python integration
 * disabled. The loader enforces that declaration.
 *
 * This module does not:
 * - Discover Python scripts.
 * - Spawn Python processes.
 * - Read Python-owned configuration.
 * - Modify Python-owned files.
 * - Access Python database settings.
 * - Install or update Python dependencies.
 * - Run Python migrations or tests.
 */

function validatePythonIntegration(agentConfig) {
  const integration = assertObject(
    agentConfig.python_integration,
    "Agent python_integration"
  );

  assertExactValue(
    integration.enabled,
    false,
    "Python integration enabled"
  );

  assertExactValue(
    integration.discovery?.enabled,
    false,
    "Python script discovery enabled"
  );

  assertExactValue(
    integration.execution?.enabled,
    false,
    "Python script execution enabled"
  );

  assertExactValue(
    integration.filesystem?.allow_access,
    false,
    "Python filesystem access"
  );

  assertExactValue(
    integration.database?.enabled,
    false,
    "Python database integration"
  );

  return Object.freeze({
    enabled: false,
    discoveryEnabled: false,
    executionEnabled: false,
    filesystemAccess: false,
    databaseAccess: false,
    projectRoot: PYTHON_PROJECT_ROOT,
    scriptsRoot: PYTHON_SCRIPTS_ROOT,
    independentOwnership: true
  });
}

/**
 * Explicitly unavailable APIs.
 *
 * These functions remain exported to provide a clear and consistent
 * failure instead of silently executing a Python operation.
 */

export function discoverPythonScripts() {
  throw new PythonIntegrationDisabledError(
    "Python script discovery is disabled by config/agent.config.json."
  );
}

export function runPythonScript() {
  throw new PythonIntegrationDisabledError(
    "Python script execution is disabled by config/agent.config.json."
  );
}

/* ================================================================
   11. AGENT PATH VALIDATION
================================================================ */

function validateAgentPaths(agentConfig) {
  const paths = assertObject(
    agentConfig.paths,
    "Agent paths"
  );

  const expectedPaths = {
    config: "config",
    config_file: "config/agent.config.json",
    config_schema: "config/agent.config.schema.json",
    logging_config_file: "config/logging.config.json",
    logging_config_schema: "config/logging.config.schema.json",
    logs: ".medorbits/agent/logs",
    log_archive: ".medorbits/agent/logs/archive",
    reports: ".medorbits/agent/reports",
    report_history: ".medorbits/agent/reports/history",
    cache: ".medorbits/agent/cache",
    state: ".medorbits/agent/state",
    backups: ".medorbits/agent/backups",
    temp: ".medorbits/agent/temp",
    runtime: ".medorbits/agent/runtime"
  };

  for (const [key, expected] of Object.entries(expectedPaths)) {
    if (paths[key] !== expected) {
      throw new ConfigurationError(
        `Incorrect agent path configuration: paths.${key}`,
        { code: "AGENT_PATH_ALIGNMENT_FAILED" }
      );
    }
  }

  return paths;
}

/* ================================================================
   12. CONFIGURATION LOADING AND VALIDATION
================================================================ */

function loadRawConfigurations() {
  const agentConfig = readJsonFile(
    CONFIG_FILES.agent
  );

  const loggingConfig = readJsonFile(
    CONFIG_FILES.logging
  );

  return {
    agentConfig,
    loggingConfig
  };
}

function validateConfigurations(
  agentConfig,
  loggingConfig
) {
  assertConfigurationVersion(
    agentConfig,
    CONFIG_FILES.agent,
    SUPPORTED_SCHEMA_VERSIONS.agent
  );

  assertConfigurationVersion(
    loggingConfig,
    CONFIG_FILES.logging,
    SUPPORTED_SCHEMA_VERSIONS.logging
  );

  assertSchemaReference(
    agentConfig,
    SCHEMA_FILES.agent,
    CONFIG_FILES.agent
  );

  assertSchemaReference(
    loggingConfig,
    SCHEMA_FILES.logging,
    CONFIG_FILES.logging
  );

  validateAgentApplication(agentConfig);

  validateAgentRepositoryScope(agentConfig);

  validateLoggingRepositoryScope(loggingConfig);

  validateAgentPaths(agentConfig);

  validateLoggingConfiguration(loggingConfig);

  const pythonIntegration = validatePythonIntegration(
    agentConfig
  );

  return {
    pythonIntegration
  };
}

/* ================================================================
   13. DEEP IMMUTABILITY
================================================================ */

function deepFreeze(value, visited = new WeakSet()) {
  if (
    value === null ||
    typeof value !== "object" ||
    visited.has(value)
  ) {
    return value;
  }

  visited.add(value);

  for (const child of Object.values(value)) {
    deepFreeze(child, visited);
  }

  return Object.freeze(value);
}

/* ================================================================
   14. CONFIGURATION CACHE
================================================================ */

let cachedConfiguration = null;

let cachedConfigurationTimestamp = null;

/**
 * Loads the agent and logging configuration independently.
 *
 * The loader checks their respective version contracts and
 * validates their security and project-boundary requirements.
 */

export function loadConfiguration(options = {}) {
  if (
    cachedConfiguration !== null &&
    options.reload !== true
  ) {
    return cachedConfiguration;
  }

  const {
    agentConfig,
    loggingConfig
  } = loadRawConfigurations();

  const validation = validateConfigurations(
    agentConfig,
    loggingConfig
  );

  const loadedAt = new Date().toISOString();

  const configuration = {
    application: agentConfig.application,

    repositoryScope: agentConfig.repository_scope,

    runtime: agentConfig.runtime,

    paths: agentConfig.paths,

    security: agentConfig.security,

    health: agentConfig.health,

    diagnostics: agentConfig.diagnostics,

    activity: agentConfig.activity,

    errorHandling: agentConfig.error_handling,

    tasks: agentConfig.tasks,

    cache: agentConfig.cache,

    state: agentConfig.state,

    backup: agentConfig.backup,

    network: agentConfig.network,

    integrations: agentConfig.integrations,

    automation: agentConfig.automation,

    shutdown: agentConfig.shutdown,

    observability: agentConfig.observability,

    featureFlags: agentConfig.feature_flags,

    pythonIntegration: validation.pythonIntegration,

    logging: loggingConfig,

    metadata: {
      moduleVersion: MODULE_VERSION,

      agentSchemaVersion:
        SUPPORTED_SCHEMA_VERSIONS.agent,

      loggingSchemaVersion:
        SUPPORTED_SCHEMA_VERSIONS.logging,

      loadedAt,

      repositoryRoot: REPOSITORY_ROOT,

      configurationDirectory: CONFIG_DIRECTORY
    }
  };

  cachedConfiguration = deepFreeze(configuration);
  cachedConfigurationTimestamp = loadedAt;

  return cachedConfiguration;
}

/* ================================================================
   15. CACHE MANAGEMENT
================================================================ */

export function clearConfigurationCache() {
  cachedConfiguration = null;
  cachedConfigurationTimestamp = null;

  return true;
}

/* ================================================================
   16. CONFIGURATION ACCESSORS
================================================================ */

export function getRepositoryRoot() {
  return REPOSITORY_ROOT;
}

export function getConfigDirectory() {
  return CONFIG_DIRECTORY;
}

export function getPythonProjectRoot() {
  return PYTHON_PROJECT_ROOT;
}

export function getPythonScriptsRoot() {
  return PYTHON_SCRIPTS_ROOT;
}

export function getConfigurationFiles() {
  return Object.freeze({
    agent: path.join(
      CONFIG_DIRECTORY,
      CONFIG_FILES.agent
    ),

    logging: path.join(
      CONFIG_DIRECTORY,
      CONFIG_FILES.logging
    ),

    agentSchema: path.join(
      CONFIG_DIRECTORY,
      SCHEMA_FILES.agent
    ),

    loggingSchema: path.join(
      CONFIG_DIRECTORY,
      SCHEMA_FILES.logging
    )
  });
}

/* ================================================================
   17. CONFIGURATION STATUS
================================================================ */

export function getConfigurationStatus() {
  try {
    const configuration = loadConfiguration({
      reload: true
    });

    const files = getConfigurationFiles();

    return deepFreeze({
      success: true,
      status: "loaded",

      moduleVersion: MODULE_VERSION,

      schemaVersions: {
        agent: SUPPORTED_SCHEMA_VERSIONS.agent,
        logging: SUPPORTED_SCHEMA_VERSIONS.logging
      },

      repositoryRoot: REPOSITORY_ROOT,

      configurationDirectory: CONFIG_DIRECTORY,

      configurationFiles: {
        agent: fs.existsSync(files.agent),
        logging: fs.existsSync(files.logging),
        agentSchema: fs.existsSync(files.agentSchema),
        loggingSchema: fs.existsSync(files.loggingSchema)
      },

      pythonProject: {
        root: PYTHON_PROJECT_ROOT,
        scriptsRoot: PYTHON_SCRIPTS_ROOT,
        independentOwnership: true,
        integrationEnabled: false,
        discoveryEnabled: false,
        executionEnabled: false
      },

      application: configuration.application.name,

      loadedAt: cachedConfigurationTimestamp,

      validation: {
        configurationJson: "passed",
        versionCompatibility: "passed",
        repositoryBoundary: "passed",
        loggingSecurityInvariants: "passed",
        pythonIntegrationBoundary: "passed",
        fullJsonSchemaValidation: "not_performed"
      }
    });
  } catch (error) {
    return deepFreeze({
      success: false,
      status: "error",

      moduleVersion: MODULE_VERSION,

      error: {
        name: error.name,
        code: error.code ?? "CONFIGURATION_ERROR",
        message: error.message
      },

      repositoryRoot: REPOSITORY_ROOT,

      configurationDirectory: CONFIG_DIRECTORY
    });
  }
}

/* ================================================================
   18. PUBLIC API
================================================================ */

const configurationAPI = Object.freeze({
  loadConfiguration,

  clearConfigurationCache,

  readJsonFile,
  resolveConfigFile,

  discoverPythonScripts,
  runPythonScript,

  getRepositoryRoot,
  getConfigDirectory,
  getPythonProjectRoot,
  getPythonScriptsRoot,

  getConfigurationFiles,
  getConfigurationStatus,

  SUPPORTED_SCHEMA_VERSIONS,
  MODULE_VERSION,

  ConfigurationError,
  PythonIntegrationDisabledError
});

export default configurationAPI;
