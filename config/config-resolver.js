/**
 * MedOrbits -- Configuration Resolver
 * File: /config/config-resolver.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Resolve the final runtime configuration from defaults,
 *   environment-specific settings, environment variables,
 *   and explicitly supplied overrides.
 *
 * Configuration precedence (lowest to highest):
 *   1. config-defaults.json
 *   2. config.environments.<NODE_ENV>
 *   3. Environment variables
 *   4. Explicit runtime overrides
 *
 * Features:
 *   - Development, test, and production environments.
 *   - Recursive object merging.
 *   - Array replacement rather than accidental concatenation.
 *   - PostgreSQL-only database enforcement.
 *   - Production security safeguards.
 *   - Immutable resolved configuration.
 *   - Configuration provenance metadata.
 *
 * Runtime:
 *   Node.js 22+
 *   ES Modules ("type": "module")
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  loadDefaults,
  deepMerge,
  loadEnvFile,
  PROJECT_ROOT
} from './config-loader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SUPPORTED_ENVIRONMENTS = Object.freeze([
  'development',
  'test',
  'production'
]);

const ENVIRONMENT_CONFIG_PATHS = Object.freeze({
  development: 'config/environments/development.json',
  test: 'config/environments/test.json',
  production: 'config/environments/production.json'
});

const ENVIRONMENT_SECURITY = Object.freeze({
  development: {
    environment: {
      NODE_ENV: 'development',
      APP_ENV: 'development'
    },
    security: {
      httpsOnly: false,
      cookies: {
        secure: false,
        allowInsecureCookies: true
      }
    },
    authentication: {
      session: {
        secure: false
      }
    },
    testing: {
      enabled: false
    }
  },

  test: {
    environment: {
      NODE_ENV: 'test',
      APP_ENV: 'test'
    },
    database: {
      autoSync: false,
      autoMigrate: false,
      runMigrationsOnStart: false,
      seedAuto: false,
      seedOnStart: false
    },
    integrations: {
      smtp: {
        enabled: false
      },
      razorpay: {
        enabled: false
      },
      stripe: {
        enabled: false
      },
      ai: {
        enabled: false
      }
    },
    testing: {
      enabled: true,
      databaseEnabled: true,
      allowExternalNetwork: false,
      allowProductionEndpoints: false,
      allowRealPayments: false,
      allowRealEmail: false,
      allowRealAi: false,
      allowProductionTestDatabase: false,
      useSyntheticData: true
    }
  },

  production: {
    environment: {
      NODE_ENV: 'production',
      APP_ENV: 'production'
    },
    database: {
      autoSync: false,
      autoMigrate: false,
      runMigrationsOnStart: false,
      seedAuto: false,
      seedOnStart: false
    },
    security: {
      httpsOnly: true,
      cookies: {
        secure: true,
        allowInsecureCookies: false
      }
    },
    authentication: {
      session: {
        secure: true,
        httpOnly: true,
        sameSite: 'lax'
      }
    },
    testing: {
      enabled: false,
      databaseEnabled: false,
      allowExternalNetwork: false,
      allowProductionEndpoints: false,
      allowRealPayments: false,
      allowRealEmail: false,
      allowRealAi: false,
      allowProductionTestDatabase: false,
      useSyntheticData: false
    }
  }
});

const FORBIDDEN_PRODUCTION_OVERRIDES = Object.freeze([
  'database.autoSync',
  'database.autoMigrate',
  'database.seedAuto',
  'database.seedOnStart',
  'security.cookies.allowInsecureCookies',
  'testing.allowProductionTestDatabase'
]);

class ConfigurationResolutionError extends Error {
  constructor(message, details = {}) {
    super(message);

    this.name = 'ConfigurationResolutionError';
    this.code = 'CONFIGURATION_RESOLUTION_FAILED';
    this.details = details;
  }
}

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function deepClone(value) {
  if (Array.isArray(value)) {
    return value.map(deepClone);
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        deepClone(item)
      ])
    );
  }

  return value;
}

function deepFreeze(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  Object.freeze(value);

  for (const child of Object.values(value)) {
    deepFreeze(child);
  }

  return value;
}

function getNestedValue(object, dottedPath) {
  return dottedPath
    .split('.')
    .reduce(
      (current, key) => current?.[key],
      object
    );
}

function setNestedValue(object, dottedPath, value) {
  const keys = dottedPath.split('.');
  let current = object;

  for (let index = 0; index < keys.length - 1; index += 1) {
    const key = keys[index];

    if (!isPlainObject(current[key])) {
      current[key] = {};
    }

    current = current[key];
  }

  current[keys[keys.length - 1]] = value;
}

function deleteNestedValue(object, dottedPath) {
  const keys = dottedPath.split('.');
  let current = object;

  for (let index = 0; index < keys.length - 1; index += 1) {
    current = current?.[keys[index]];

    if (!isPlainObject(current)) {
      return;
    }
  }

  delete current[keys[keys.length - 1]];
}

function mergeConfiguration(base, override) {
  if (!isPlainObject(base) || !isPlainObject(override)) {
    return deepClone(override);
  }

  const result = deepClone(base);

  for (const [key, value] of Object.entries(override)) {
    if (isPlainObject(value) && isPlainObject(result[key])) {
      result[key] = mergeConfiguration(result[key], value);
    } else {
      result[key] = deepClone(value);
    }
  }

  return result;
}

function resolveEnvironment(env = process.env) {
  const environment = String(
    env.NODE_ENV || 'development'
  ).trim().toLowerCase();

  if (!SUPPORTED_ENVIRONMENTS.includes(environment)) {
    throw new ConfigurationResolutionError(
      `Unsupported NODE_ENV: ${environment}`,
      {
        supportedEnvironments: SUPPORTED_ENVIRONMENTS
      }
    );
  }

  return environment;
}

function loadEnvironmentConfiguration(
  environment,
  options = {}
) {
  const {
    environmentDirectory = path.join(__dirname, 'environments'),
    optional = true
  } = options;

  const fileName = `${environment}.json`;
  const filePath = path.resolve(
    environmentDirectory,
    fileName
  );

  try {
    return loadDefaults(filePath);
  } catch (error) {
    if (optional && error.code === 'ENOENT') {
      return {};
    }

    if (
      optional &&
      error.message.includes('Configuration defaults file not found')
    ) {
      return {};
    }

    throw new ConfigurationResolutionError(
      `Unable to load ${environment} configuration: ${error.message}`,
      {
        environment,
        filePath
      }
    );
  }
}

function loadEnvironmentFile(environment, options = {}) {
  const {
    env = process.env,
    enabled = true,
    override = false
  } = options;

  if (!enabled || env !== process.env) {
    return {
      loaded: false,
      reason: 'Environment file loading disabled for custom environment.'
    };
  }

  const environmentFiles = {
    development: '.env',
    test: '.env.test',
    production: '.env'
  };

  const fileName = environmentFiles[environment];

  if (!fileName) {
    return {
      loaded: false,
      reason: 'No environment file configured.'
    };
  }

  const filePath = path.resolve(
    PROJECT_ROOT,
    fileName
  );

  try {
    return loadEnvFile(filePath, {
      override,
      optional: environment !== 'production'
    });
  } catch (error) {
    throw new ConfigurationResolutionError(
      `Unable to load environment file: ${error.message}`,
      {
        environment,
        filePath
      }
    );
  }
}

function applyEnvironmentSecurity(config, environment) {
  const securityDefaults = ENVIRONMENT_SECURITY[environment];

  if (!securityDefaults) {
    throw new ConfigurationResolutionError(
      `No security policy defined for ${environment}.`
    );
  }

  return mergeConfiguration(
    config,
    securityDefaults
  );
}

function assertPostgresOnly(config) {
  const client = String(
    config.database?.client || ''
  ).toLowerCase();

  if (client !== 'postgres') {
    throw new ConfigurationResolutionError(
      'Unsupported database client. MedOrbits requires PostgreSQL.',
      {
        configuredClient: client || null,
        supportedClient: 'postgres'
      }
    );
  }

  const legacyDatabaseVariables = [
    'MONGODB_URI',
    'MONGO_URI',
    'MONGO_URL',
    'MONGODB_URL'
  ];

  const presentLegacyVariables = legacyDatabaseVariables.filter(
    (key) => process.env[key]?.trim()
  );

  if (presentLegacyVariables.length > 0) {
    throw new ConfigurationResolutionError(
      'MongoDB environment variables are not supported by the PostgreSQL-only architecture.',
      {
        variables: presentLegacyVariables
      }
    );
  }
}

function assertProductionSafety(config) {
  if (config.environment?.NODE_ENV !== 'production') {
    return;
  }

  const violations = [];

  for (const configPath of FORBIDDEN_PRODUCTION_OVERRIDES) {
    if (getNestedValue(config, configPath) === true) {
      violations.push(configPath);
    }
  }

  if (config.security?.httpsOnly !== true) {
    violations.push('security.httpsOnly');
  }

  if (config.security?.cookies?.secure !== true) {
    violations.push('security.cookies.secure');
  }

  if (config.authentication?.session?.secure !== true) {
    violations.push('authentication.session.secure');
  }

  if (config.authentication?.session?.httpOnly !== true) {
    violations.push('authentication.session.httpOnly');
  }

  if (violations.length > 0) {
    throw new ConfigurationResolutionError(
      'Production configuration violates mandatory security settings.',
      {
        violations
      }
    );
  }
}

function assertConfigurationStructure(config) {
  const requiredSections = [
    'environment',
    'database',
    'authentication',
    'security',
    'integrations',
    'storage',
    'logging',
    'features'
  ];

  const missing = requiredSections.filter(
    (section) => !isPlainObject(config[section])
  );

  if (missing.length > 0) {
    throw new ConfigurationResolutionError(
      'Configuration is missing required sections.',
      {
        missingSections: missing
      }
    );
  }

  if (
    !Number.isInteger(config.environment.PORT) ||
    config.environment.PORT < 1 ||
    config.environment.PORT > 65535
  ) {
    throw new ConfigurationResolutionError(
      'Resolved application PORT must be an integer between 1 and 65535.'
    );
  }

  if (
    !Number.isInteger(config.database.port) ||
    config.database.port < 1 ||
    config.database.port > 65535
  ) {
    throw new ConfigurationResolutionError(
      'Resolved database port must be an integer between 1 and 65535.'
    );
  }
}

function createResolutionMetadata({
  environment,
  environmentFile,
  environmentConfigFile,
  sources
}) {
  return {
    application: 'MedOrbits',
    environment,
    resolvedAt: new Date().toISOString(),
    environmentFile,
    environmentConfigFile,
    precedence: [
      'defaults',
      'environment-policy',
      'environment-json',
      'environment-variables',
      'runtime-overrides'
    ],
    sources
  };
}

/**
 * Resolve the final application configuration.
 *
 * @param {object} options
 * @param {object} options.env Environment variables.
 * @param {string} options.environment Explicit environment.
 * @param {string} options.defaultsPath Defaults JSON path.
 * @param {string} options.environmentDirectory Environment JSON directory.
 * @param {object} options.overrides Runtime overrides.
 * @param {boolean} options.loadDotEnv Load .env files.
 * @param {boolean} options.freeze Freeze final configuration.
 *
 * @returns {object} Resolved configuration.
 */
export function resolveConfig(options = {}) {
  const {
    env = process.env,
    environment: explicitEnvironment,
    defaultsPath,
    environmentDirectory,
    overrides = {},
    loadDotEnv = true,
    freeze = true
  } = options;

  if (!isPlainObject(env)) {
    throw new TypeError(
      'Configuration environment must be an object.'
    );
  }

  const environment = explicitEnvironment
    ? String(explicitEnvironment).trim().toLowerCase()
    : resolveEnvironment(env);

  if (!SUPPORTED_ENVIRONMENTS.includes(environment)) {
    throw new ConfigurationResolutionError(
      `Unsupported environment: ${environment}`
    );
  }

  /*
   * Load environment variables before reading their values.
   * Existing process.env values take precedence over .env.
   */
  const environmentFile = loadEnvironmentFile(
    environment,
    {
      env,
      enabled: loadDotEnv,
      override: false
    }
  );

  const effectiveEnvironment =
    explicitEnvironment || env.NODE_ENV || environment;

  const normalizedEnvironment = String(
    effectiveEnvironment
  ).trim().toLowerCase();

  if (normalizedEnvironment !== environment) {
    throw new ConfigurationResolutionError(
      'Environment selection is inconsistent.'
    );
  }

  /*
   * 1. Load central defaults.
   */
  const defaults = loadDefaults(defaultsPath);

  /*
   * 2. Apply mandatory environment security policy.
   */
  let config = applyEnvironmentSecurity(
    defaults,
    environment
  );

  /*
   * 3. Apply optional environment-specific JSON.
   */
  const environmentConfig = loadEnvironmentConfiguration(
    environment,
    {
      environmentDirectory,
      optional: true
    }
  );

  config = mergeConfiguration(
    config,
    environmentConfig
  );

  /*
   * 4. Resolve environment-variable overrides through
   *    the central configuration loader.
   */
  const {
    applyEnvironmentOverrides
  } = options;

  if (typeof applyEnvironmentOverrides === 'function') {
    config = applyEnvironmentOverrides(config, env);
  } else {
    const { applyEnvironmentOverrides: applyOverrides } =
      getEnvironmentOverrideFunction();

    config = applyOverrides(config, env);
  }

  /*
   * 5. Apply explicit runtime overrides last.
   */
  if (!isPlainObject(overrides)) {
    throw new TypeError(
      'Runtime configuration overrides must be an object.'
    );
  }

  config = mergeConfiguration(
    config,
    overrides
  );

  /*
   * Prevent an override from changing the selected runtime.
   */
  config.environment.NODE_ENV = environment;
  config.environment.APP_ENV = environment;

  /*
   * 6. Enforce platform architecture and safety.
   */
  assertConfigurationStructure(config);
  assertPostgresOnly(config);
  assertProductionSafety(config);

  /*
   * 7. Attach non-secret resolution metadata.
   */
  const metadata = createResolutionMetadata({
    environment,
    environmentFile: environmentFile.loaded
      ? path.basename(environmentFile.path)
      : null,
    environmentConfigFile:
      path.basename(
        ENVIRONMENT_CONFIG_PATHS[environment]
      ),
    sources: [
      'config-defaults.json',
      'environment-security-policy',
      `${environment}.json`,
      'environment-variables',
      'runtime-overrides'
    ]
  });

  Object.defineProperty(config, 'metadata', {
    value: metadata,
    enumerable: false,
    configurable: false,
    writable: false
  });

  return freeze
    ? deepFreeze(config)
    : config;
}

/*
 * Resolve the environment override function lazily to avoid
 * duplicating environment-variable mappings.
 */
function getEnvironmentOverrideFunction() {
  /*
   * The loader exposes this function as a named export.
   * It is imported statically below.
   */
  return {
    applyEnvironmentOverrides: importedApplyEnvironmentOverrides
  };
}

import {
  applyEnvironmentOverrides as importedApplyEnvironmentOverrides
} from './config-loader.js';

/**
 * Return the resolved configuration without metadata.
 *
 * @param {object} options
 * @returns {object}
 */
export function getResolvedConfig(options = {}) {
  const config = resolveConfig(options);

  const result = deepClone(config);

  return result;
}

/**
 * Resolve configuration for a specific environment.
 *
 * @param {'development'|'test'|'production'} environment
 * @param {object} options
 * @returns {object}
 */
export function resolveEnvironmentConfig(
  environment,
  options = {}
) {
  return resolveConfig({
    ...options,
    environment
  });
}

/**
 * Get a nested configuration value.
 *
 * @param {object} config
 * @param {string} dottedPath
 * @param {*} fallback
 * @returns {*}
 */
export function getResolvedValue(
  config,
  dottedPath,
  fallback = undefined
) {
  const value = getNestedValue(
    config,
    dottedPath
  );

  return value === undefined
    ? fallback
    : value;
}

/**
 * Check whether a configuration path exists.
 *
 * @param {object} config
 * @param {string} dottedPath
 * @returns {boolean}
 */
export function hasResolvedValue(
  config,
  dottedPath
) {
  return getNestedValue(
    config,
    dottedPath
  ) !== undefined;
}

/**
 * Return safe metadata without exposing secrets.
 *
 * @param {object} config
 * @returns {object}
 */
export function getResolutionReport(config) {
  if (!isPlainObject(config)) {
    throw new TypeError(
      'A resolved configuration object is required.'
    );
  }

  return {
    application: config.environment?.APP_NAME || 'MedOrbits',
    version: config.environment?.APP_VERSION || 'unknown',
    environment: config.environment?.NODE_ENV || 'unknown',
    database: config.database?.client || 'unknown',
    databaseEnabled: config.database?.enabled === true,
    metadata: config.metadata || null
  };
}

export {
  ConfigurationResolutionError,
  SUPPORTED_ENVIRONMENTS,
  ENVIRONMENT_CONFIG_PATHS,
  ENVIRONMENT_SECURITY,
  mergeConfiguration,
  assertConfigurationStructure,
  assertPostgresOnly,
  assertProductionSafety
};

export default resolveConfig;
