import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const MODULE_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const REPOSITORY_ROOT = path.resolve(MODULE_DIRECTORY, "..");

const CONFIG_DIRECTORY = path.join(
  REPOSITORY_ROOT,
  "config",
  "local_agent"
);

const RUNTIME_DIRECTORY = path.join(
  REPOSITORY_ROOT,
  ".medorbits-local-agent"
);

const CONFIG_VERSION = "4.0.0";
const APPLICATION_NAME = "medorbits-local-agent";

const MAX_CONFIG_FILE_SIZE = 1024 * 1024;

const CONFIG_FILES = Object.freeze({
  agent: Object.freeze({
    file: "agent.config.json",
    schema: "agent.config.schema.json",
    required: true
  }),
  logging: Object.freeze({
    file: "logging.config.json",
    schema: "logging.config.schema.json",
    required: true
  }),
  security: Object.freeze({
    file: "security.config.json",
    schema: "security.config.schema.json",
    required: true
  }),
  runtime: Object.freeze({
    file: "runtime.config.json",
    schema: "runtime.config.schema.json",
    required: true
  }),
  paths: Object.freeze({
    file: "paths.config.json",
    schema: "paths.config.schema.json",
    required: true
  }),
  retention: Object.freeze({
    file: "retention.config.json",
    schema: "retention.config.schema.json",
    required: true
  }),
  integrations: Object.freeze({
    file: "integrations.config.json",
    schema: "integrations.config.schema.json",
    required: true
  })
});

const PYTHON_PROJECT = Object.freeze({
  root: "python",
  scripts: "python/scripts",
  independent: true,
  excluded: true,
  accessAllowed: false,
  discoveryAllowed: false,
  executionAllowed: false,
  modificationAllowed: false
});

const EXPECTED_RUNTIME_ROOT = ".medorbits-local-agent";

const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  strictRequired: true,
  validateFormats: true,
  allowUnionTypes: false,
  coerceTypes: false,
  useDefaults: false,
  removeAdditional: false,
  verbose: false,
  messages: true
});

addFormats(ajv);

const schemaCache = new Map();

function createConfigError(message, details = undefined) {
  const error = new Error(message);

  error.name = "ConfigurationError";
  error.code = "MEDORBITS_CONFIG_ERROR";

  if (details !== undefined) {
    error.details = details;
  }

  return error;
}

function assertSafeRelativePath(relativePath, label = "path") {
  if (
    typeof relativePath !== "string" ||
    relativePath.length === 0 ||
    relativePath.trim() !== relativePath ||
    relativePath.includes("\0") ||
    path.isAbsolute(relativePath) ||
    path.win32.isAbsolute(relativePath)
  ) {
    throw createConfigError(`Invalid ${label}.`);
  }

  const segments = relativePath.split(/[\\/]+/);

  if (
    segments.some((segment) => segment === "..") ||
    segments.some((segment) => segment === "")
  ) {
    throw createConfigError(
      `${label} contains an unsafe path segment.`
    );
  }

  const normalized = path.normalize(relativePath);

  if (normalized === "." || normalized === "..") {
    throw createConfigError(`${label} is not permitted.`);
  }

  return normalized;
}

function assertContainedPath(baseDirectory, relativePath, label) {
  const safeRelativePath = assertSafeRelativePath(
    relativePath,
    label
  );

  const base = path.resolve(baseDirectory);
  const resolved = path.resolve(base, safeRelativePath);
  const relative = path.relative(base, resolved);

  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw createConfigError(
      `${label} escapes its permitted directory.`
    );
  }

  return resolved;
}

function assertNoSymlinkPath(targetPath, boundaryPath) {
  const absoluteTarget = path.resolve(targetPath);
  const absoluteBoundary = path.resolve(boundaryPath);

  const relative = path.relative(
    absoluteBoundary,
    absoluteTarget
  );

  if (
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw createConfigError(
      "Path is outside the approved boundary."
    );
  }

  let current = absoluteBoundary;

  const boundaryStat = fs.lstatSync(current);

  if (boundaryStat.isSymbolicLink() || !boundaryStat.isDirectory()) {
    throw createConfigError(
      "Approved boundary must be a real directory."
    );
  }

  const segments = relative
    .split(path.sep)
    .filter(Boolean);

  for (const segment of segments) {
    current = path.join(current, segment);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error.code === "ENOENT") {
        throw createConfigError(
          `Required path does not exist: ${current}`
        );
      }

      throw error;
    }

    if (stat.isSymbolicLink()) {
      throw createConfigError(
        `Symbolic links are prohibited: ${current}`
      );
    }
  }

  return absoluteTarget;
}

function readJsonFile(filePath, boundaryPath) {
  assertNoSymlinkPath(filePath, boundaryPath);

  let stat;

  try {
    stat = fs.lstatSync(filePath);
  } catch (error) {
    throw createConfigError(
      `Unable to inspect configuration file: ${filePath}`,
      { cause: error.message }
    );
  }

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw createConfigError(
      `Configuration source must be a regular file: ${filePath}`
    );
  }

  if (stat.size > MAX_CONFIG_FILE_SIZE) {
    throw createConfigError(
      `Configuration file exceeds the permitted size: ${filePath}`
    );
  }

  let rawContent;

  try {
    rawContent = fs.readFileSync(filePath, "utf8");
  } catch (error) {
    throw createConfigError(
      `Unable to read configuration file: ${filePath}`,
      { cause: error.message }
    );
  }

  if (rawContent.charCodeAt(0) === 0xFEFF) {
    throw createConfigError(
      `UTF-8 BOM is not permitted in configuration: ${filePath}`
    );
  }

  try {
    return JSON.parse(rawContent);
  } catch (error) {
    throw createConfigError(
      `Invalid JSON in ${filePath}: ${error.message}`
    );
  }
}

function formatValidationErrors(errors = []) {
  return errors.map((error) => ({
    instancePath: error.instancePath,
    schemaPath: error.schemaPath,
    keyword: error.keyword,
    message: error.message,
    params: error.params
  }));
}

function validateDocument(document, schema, label) {
  let validator;

  try {
    const cacheKey = schema.$id;

    if (
      typeof cacheKey === "string" &&
      schemaCache.has(cacheKey)
    ) {
      validator = schemaCache.get(cacheKey);
    } else {
      validator = ajv.compile(schema);

      if (typeof cacheKey === "string") {
        schemaCache.set(cacheKey, validator);
      }
    }
  } catch (error) {
    throw createConfigError(
      `Unable to compile ${label} schema: ${error.message}`
    );
  }

  const valid = validator(document);

  if (!valid) {
    throw createConfigError(
      `${label} failed JSON Schema validation.`,
      formatValidationErrors(validator.errors)
    );
  }

  return true;
}

function assertApplicationIdentity(config, label) {
  if (
    config.application?.name !== APPLICATION_NAME ||
    config.application?.version !== CONFIG_VERSION
  ) {
    throw createConfigError(
      `${label} has an incompatible application identity or version.`
    );
  }
}

function assertConfigurationVersion(config, label) {
  if (
    config.schema_version !== CONFIG_VERSION ||
    config.config_version !== CONFIG_VERSION
  ) {
    throw createConfigError(
      `${label} must use schema_version and config_version ${CONFIG_VERSION}.`
    );
  }
}

function assertPythonIsolation(config, label) {
  const pythonSettings = [
    config.python,
    config.python_integration,
    config.integration_scope,
    config.runtime_scope,
    config.security_scope
  ].filter(Boolean);

  for (const settings of pythonSettings) {
    if (typeof settings !== "object" || Array.isArray(settings)) {
      continue;
    }

    if (
      settings.project_root !== undefined &&
      settings.project_root !== PYTHON_PROJECT.root
    ) {
      throw createConfigError(
        `${label} contains an unexpected Python project root.`
      );
    }

    if (
      settings.scripts_root !== undefined &&
      settings.scripts_root !== PYTHON_PROJECT.scripts
    ) {
      throw createConfigError(
        `${label} contains an unexpected Python scripts root.`
      );
    }

    if (
      settings.enabled === true &&
      settings.access_allowed === true
    ) {
      throw createConfigError(
        `${label} attempts to enable prohibited Python access.`
      );
    }

    for (const key of [
      "access_allowed",
      "discovery_allowed",
      "execution_allowed",
      "modification_allowed"
    ]) {
      if (settings[key] === true) {
        throw createConfigError(
          `${label} attempts to enable prohibited Python capability: ${key}.`
        );
      }
    }
  }
}

function getNestedValue(config, propertyPath) {
  return propertyPath
    .split(".")
    .reduce((value, key) => value?.[key], config);
}

function assertCrossConfigurationConsistency(configurations) {
  const {
    agent,
    logging,
    security,
    runtime,
    paths,
    retention,
    integrations
  } = configurations;

  const expectedPaths = {
    "config/local_agent/agent.config.json": [
      [agent, "paths.config_file"],
      [paths, "configuration_files.agent.path"]
    ],
    "config/local_agent/agent.config.schema.json": [
      [agent, "paths.config_schema"],
      [paths, "configuration_files.agent.schema"]
    ],
    "config/local_agent/logging.config.json": [
      [agent, "paths.logging_config"],
      [logging, "repository_scope.configuration_directory"]
    ],
    "config/local_agent/logging.config.schema.json": [
      [agent, "paths.logging_schema"]
    ]
  };

  for (const [expected, references] of Object.entries(expectedPaths)) {
    for (const [config, propertyPath] of references) {
      const actual = getNestedValue(config, propertyPath);

      if (actual !== undefined && actual !== expected) {
        throw createConfigError(
          `Cross-configuration path mismatch at ${propertyPath}.`
        );
      }
    }
  }

  for (const [label, config] of Object.entries({
    agent,
    logging,
    security,
    runtime,
    paths,
    retention,
    integrations
  })) {
    const candidatePaths = [
      config.paths?.root,
      config.runtime_scope?.runtime_root,
      config.security_scope?.runtime_root,
      config.integration_scope?.runtime_root,
      config.retention_scope?.runtime_root,
      config.repository_scope?.runtime_root
    ].filter(Boolean);

    for (const candidate of candidatePaths) {
      if (candidate !== EXPECTED_RUNTIME_ROOT) {
        throw createConfigError(
          `${label} references an incompatible runtime root.`
        );
      }
    }

    assertPythonIsolation(config, label);
  }

  const pythonIntegrationEnabled =
    integrations.python?.enabled === true ||
    agent.python_integration?.enabled === true ||
    runtime.python?.enabled === true;

  if (pythonIntegrationEnabled) {
    throw createConfigError(
      "Python integration is prohibited by repository policy."
    );
  }

  if (
    security.security?.default_policy !== undefined &&
    security.security.default_policy !== "deny"
  ) {
    throw createConfigError(
      "Security configuration must enforce default-deny behavior."
    );
  }

  if (
    security.security?.failure_mode !== undefined &&
    security.security.failure_mode !== "fail_closed"
  ) {
    throw createConfigError(
      "Security configuration must enforce fail-closed behavior."
    );
  }
}

function deepFreeze(value, seen = new WeakSet()) {
  if (
    value === null ||
    typeof value !== "object" ||
    seen.has(value)
  ) {
    return value;
  }

  seen.add(value);

  for (const child of Object.values(value)) {
    deepFreeze(child, seen);
  }

  return Object.freeze(value);
}

function verifyRepositoryLayout() {
  const expectedConfigDirectory = path.join(
    REPOSITORY_ROOT,
    "config",
    "local_agent"
  );

  if (path.resolve(CONFIG_DIRECTORY) !== expectedConfigDirectory) {
    throw createConfigError(
      "Unexpected configuration directory."
    );
  }

  assertNoSymlinkPath(
    CONFIG_DIRECTORY,
    REPOSITORY_ROOT
  );

  const resolvedRuntimeDirectory = assertContainedPath(
    REPOSITORY_ROOT,
    EXPECTED_RUNTIME_ROOT,
    "runtime directory"
  );

  if (resolvedRuntimeDirectory !== RUNTIME_DIRECTORY) {
    throw createConfigError(
      "Unexpected runtime directory."
    );
  }

  if (fs.existsSync(RUNTIME_DIRECTORY)) {
    assertNoSymlinkPath(
      RUNTIME_DIRECTORY,
      REPOSITORY_ROOT
    );
  }

  const packagePath = path.join(
    REPOSITORY_ROOT,
    "package.json"
  );

  if (fs.existsSync(packagePath)) {
    assertNoSymlinkPath(
      packagePath,
      REPOSITORY_ROOT
    );

    const stat = fs.lstatSync(packagePath);

    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw createConfigError(
        "Repository package.json must be a regular file."
      );
    }
  }

  return true;
}

function loadConfigurationFile(key, definition) {
  const configPath = assertContainedPath(
    CONFIG_DIRECTORY,
    definition.file,
    `${key} configuration file`
  );

  const schemaPath = assertContainedPath(
    CONFIG_DIRECTORY,
    definition.schema,
    `${key} schema file`
  );

  const schema = readJsonFile(
    schemaPath,
    CONFIG_DIRECTORY
  );

  const config = readJsonFile(
    configPath,
    CONFIG_DIRECTORY
  );

  validateDocument(
    config,
    schema,
    `${key} configuration`
  );

  assertConfigurationVersion(config, key);
  assertApplicationIdentity(config, key);
  assertPythonIsolation(config, key);

  return deepFreeze({
    config,
    configPath,
    schemaPath
  });
}

export function loadConfiguration() {
  verifyRepositoryLayout();

  const loaded = Object.create(null);

  for (const [key, definition] of Object.entries(CONFIG_FILES)) {
    if (!definition.required) {
      continue;
    }

    const result = loadConfigurationFile(
      key,
      definition
    );

    loaded[key] = result.config;
  }

  assertCrossConfigurationConsistency(loaded);

  const result = {
    application: loaded.agent.application,
    version: CONFIG_VERSION,
    repositoryRoot: REPOSITORY_ROOT,
    configDirectory: CONFIG_DIRECTORY,
    runtimeDirectory: RUNTIME_DIRECTORY,
    pythonProject: PYTHON_PROJECT,
    agent: loaded.agent,
    logging: loaded.logging,
    security: loaded.security,
    runtime: loaded.runtime,
    paths: loaded.paths,
    retention: loaded.retention,
    integrations: loaded.integrations,
    loadedAt: new Date().toISOString()
  };

  return deepFreeze(result);
}

export function getConfigurationFiles() {
  return deepFreeze(
    Object.fromEntries(
      Object.entries(CONFIG_FILES).map(([key, definition]) => [
        key,
        {
          config: path.join(
            CONFIG_DIRECTORY,
            definition.file
          ),
          schema: path.join(
            CONFIG_DIRECTORY,
            definition.schema
          ),
          required: definition.required
        }
      ])
    )
  );
}

function inspectFile(filePath, boundaryPath) {
  try {
    assertNoSymlinkPath(filePath, boundaryPath);

    const stat = fs.lstatSync(filePath);

    if (!stat.isFile() || stat.isSymbolicLink()) {
      return {
        exists: true,
        regularFile: false,
        safe: false
      };
    }

    return {
      exists: true,
      regularFile: true,
      safe: true
    };
  } catch (error) {
    return {
      exists: false,
      regularFile: false,
      safe: false,
      error: error.message
    };
  }
}

export function getConfigurationStatus() {
  const files = getConfigurationFiles();
  const status = Object.create(null);

  for (const [key, definition] of Object.entries(files)) {
    const config = inspectFile(
      definition.config,
      CONFIG_DIRECTORY
    );

    const schema = inspectFile(
      definition.schema,
      CONFIG_DIRECTORY
    );

    status[key] = {
      configExists: config.exists,
      schemaExists: schema.exists,
      configSafe: config.safe,
      schemaSafe: schema.safe,
      required: definition.required,
      ready:
        config.safe &&
        schema.safe
    };
  }

  const ready = Object.values(status).every(
    (item) => !item.required || item.ready
  );

  return deepFreeze({
    application: APPLICATION_NAME,
    version: CONFIG_VERSION,
    configDirectory: CONFIG_DIRECTORY,
    runtimeDirectory: RUNTIME_DIRECTORY,
    repositoryRoot: REPOSITORY_ROOT,
    ready,
    validationPerformed: false,
    note: "Readiness indicates file presence and filesystem safety only. Full JSON Schema validation requires loadConfiguration().",
    files: status
  });
}

export function getRepositoryPaths() {
  return Object.freeze({
    root: REPOSITORY_ROOT,
    config: CONFIG_DIRECTORY,
    runtime: RUNTIME_DIRECTORY,
    python: path.join(
      REPOSITORY_ROOT,
      PYTHON_PROJECT.root
    ),
    pythonScripts: path.join(
      REPOSITORY_ROOT,
      PYTHON_PROJECT.scripts
    )
  });
}

export function getApplicationVersion() {
  return CONFIG_VERSION;
}

export function getApplicationName() {
  return APPLICATION_NAME;
}

export function isPythonIntegrationAllowed() {
  return false;
}

export function assertPythonIntegrationDisabled() {
  throw createConfigError(
    "Python project integration is disabled and independently managed."
  );
}

export default Object.freeze({
  loadConfiguration,
  getConfigurationFiles,
  getConfigurationStatus,
  getRepositoryPaths,
  getApplicationVersion,
  getApplicationName,
  isPythonIntegrationAllowed,
  assertPythonIntegrationDisabled
});
