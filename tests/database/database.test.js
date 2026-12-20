'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: tests/database/database.test.js
 * Version: 2.0.0
 *
 * Purpose:
 *   Validate database configuration files and security policies.
 *
 * Architecture:
 *   React Frontend -> Express API -> PostgreSQL
 *
 * Configuration directory:
 *   src/config/database/
 *
 * Coverage:
 *   - Health-check configuration
 *   - Migration configuration
 *   - Connection pool configuration
 *   - Data retention configuration
 *   - Database seed configuration
 *   - PostgreSQL SSL configuration
 *   - Database transaction configuration
 *
 * Requirements:
 *   - Node.js >= 22.19.0
 *
 * Execution:
 *   node --test tests/database/database.test.js
 *
 * Security:
 *   - Does not connect to PostgreSQL.
 *   - Does not execute SQL.
 *   - Does not modify database records.
 *   - Does not require database credentials.
 * =============================================================================
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// =============================================================================
// PATHS
// =============================================================================

const ROOT_DIR = path.resolve(__dirname, '../..');

const CONFIG_DIR = path.join(
  ROOT_DIR,
  'src',
  'config',
  'database'
);

const CONFIG_FILES = Object.freeze({
  health: 'health-check.config.json',
  migrations: 'migrations.config.json',
  pool: 'pool.config.json',
  retention: 'retention.config.json',
  seeds: 'seeds.config.json',
  ssl: 'ssl.config.json',
  transactions: 'transactions.config.json'
});

// =============================================================================
// CONFIGURATION LOADER
// =============================================================================

function loadConfig(filename) {
  const filePath = path.join(CONFIG_DIR, filename);

  assert.ok(
    fs.existsSync(filePath),
    `Missing database configuration: ${filename}`
  );

  assert.ok(
    fs.statSync(filePath).isFile(),
    `Configuration is not a regular file: ${filename}`
  );

  let parsed;

  try {
    parsed = JSON.parse(
      fs.readFileSync(filePath, 'utf8')
    );
  } catch (error) {
    assert.fail(
      `Invalid JSON in ${filename}: ${error.message}`
    );
  }

  assert.ok(
    parsed &&
    typeof parsed === 'object' &&
    !Array.isArray(parsed),
    `${filename} must contain a JSON object`
  );

  return parsed;
}

// =============================================================================
// SHARED VALIDATION HELPERS
// =============================================================================

function assertObject(value, label) {
  assert.ok(
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value),
    `${label} must be an object`
  );
}

function assertBoolean(value, label) {
  assert.equal(
    typeof value,
    'boolean',
    `${label} must be a boolean`
  );
}

function assertPositiveNumber(value, label) {
  assert.ok(
    Number.isFinite(value) && value > 0,
    `${label} must be a positive number`
  );
}

function assertNonEmptyString(value, label) {
  assert.ok(
    typeof value === 'string' && value.trim().length > 0,
    `${label} must be a non-empty string`
  );
}

function assertCommonMetadata(config, filename) {
  assertObject(config, filename);

  assertNonEmptyString(
    config.version,
    `${filename}.version`
  );

  assertNonEmptyString(
    config.name,
    `${filename}.name`
  );

  assert.equal(
    config.enabled,
    true,
    `${filename} must be enabled`
  );

  assert.equal(
    config.provider,
    'postgres',
    `${filename} must use PostgreSQL`
  );
}

// =============================================================================
// NODE.JS REQUIREMENT
// =============================================================================

test('Runtime: Node.js version is supported', () => {
  const [major, minor, patch] = process.versions.node
    .split('.')
    .map(Number);

  const supported =
    major > 22 ||
    (
      major === 22 &&
      (
        minor > 19 ||
        (minor === 19 && patch >= 0)
      )
    );

  assert.ok(
    supported,
    `Node.js >=22.19.0 required. Found ${process.version}`
  );
});

// =============================================================================
// CONFIGURATION DIRECTORY
// =============================================================================

test('Configuration: database configuration directory exists', () => {
  assert.ok(
    fs.existsSync(CONFIG_DIR),
    `Database configuration directory missing: ${CONFIG_DIR}`
  );

  assert.ok(
    fs.statSync(CONFIG_DIR).isDirectory(),
    'Database configuration path must be a directory'
  );
});

// =============================================================================
// CONFIGURATION FILE DISCOVERY
// =============================================================================

test('Configuration: all seven database configuration files exist', () => {
  for (const filename of Object.values(CONFIG_FILES)) {
    const filePath = path.join(CONFIG_DIR, filename);

    assert.ok(
      fs.existsSync(filePath),
      `Missing configuration file: ${filename}`
    );

    assert.ok(
      fs.statSync(filePath).isFile(),
      `Expected a regular file: ${filename}`
    );
  }
});

// =============================================================================
// JSON AND METADATA VALIDATION
// =============================================================================

test('Configuration: all database configuration files contain valid JSON', () => {
  for (const filename of Object.values(CONFIG_FILES)) {
    const config = loadConfig(filename);

    assertObject(config, filename);

    assertCommonMetadata(config, filename);
  }
});

// =============================================================================
// HEALTH CHECK CONFIGURATION
// =============================================================================

test('Health check: PostgreSQL readiness configuration is valid', () => {
  const config = loadConfig(CONFIG_FILES.health);

  assertCommonMetadata(config, CONFIG_FILES.health);

  assertObject(
    config.healthCheck,
    'healthCheck'
  );

  assertBoolean(
    config.healthCheck.enabled,
    'healthCheck.enabled'
  );

  assert.equal(
    config.healthCheck.query,
    'SELECT 1',
    'Health check must use a lightweight validation query'
  );

  assertPositiveNumber(
    config.healthCheck.timeoutMs,
    'healthCheck.timeoutMs'
  );

  assertPositiveNumber(
    config.healthCheck.intervalMs,
    'healthCheck.intervalMs'
  );

  assertObject(
    config.readiness,
    'readiness'
  );

  assertObject(
    config.liveness,
    'liveness'
  );

  assert.equal(
    config.security.exposeDatabaseDetails,
    false,
    'Health checks must not expose database details'
  );
});

// =============================================================================
// MIGRATION CONFIGURATION
// =============================================================================

test('Migrations: execution and integrity safeguards are enabled', () => {
  const config = loadConfig(CONFIG_FILES.migrations);

  assertCommonMetadata(config, CONFIG_FILES.migrations);

  assertObject(
    config.migrations,
    'migrations'
  );

  assert.equal(
    config.migrations.tableName,
    'schema_migrations'
  );

  assert.equal(
    config.migrations.transactional,
    true
  );

  assert.equal(
    config.migrations.allowMissingMigrations,
    false
  );

  assert.equal(
    config.execution.autoRun,
    false,
    'Migrations must not run automatically'
  );

  assert.equal(
    config.execution.runOnStartup,
    false,
    'Migrations must not run during startup'
  );

  assert.equal(
    config.execution.stopOnError,
    true
  );

  assert.equal(
    config.integrity.checksumAlgorithm,
    'sha256'
  );

  assert.equal(
    config.safety.allowDestructiveOperations,
    false
  );

  assert.equal(
    config.safety.allowDataLoss,
    false
  );
});

// =============================================================================
// CONNECTION POOL CONFIGURATION
// =============================================================================

test('Connection pool: PostgreSQL pool limits are valid', () => {
  const config = loadConfig(CONFIG_FILES.pool);

  assertCommonMetadata(config, CONFIG_FILES.pool);

  assertObject(
    config.pool,
    'pool'
  );

  assertPositiveNumber(
    config.pool.min,
    'pool.min'
  );

  assertPositiveNumber(
    config.pool.max,
    'pool.max'
  );

  assert.ok(
    config.pool.max >= config.pool.min,
    'Pool maximum must not be lower than its minimum'
  );

  assertPositiveNumber(
    config.pool.acquireTimeoutMs,
    'pool.acquireTimeoutMs'
  );

  assertPositiveNumber(
    config.pool.idleTimeoutMs,
    'pool.idleTimeoutMs'
  );

  assert.equal(
    config.connection.ssl.rejectUnauthorized,
    true,
    'Pool SSL certificate verification must be enabled'
  );

  assert.equal(
    config.logging.includeCredentials,
    false
  );
});

// =============================================================================
// DATA RETENTION CONFIGURATION
// =============================================================================

test('Retention: deletion safeguards and dry-run defaults are valid', () => {
  const config = loadConfig(CONFIG_FILES.retention);

  assertCommonMetadata(config, CONFIG_FILES.retention);

  assertObject(
    config.retention,
    'retention'
  );

  assertObject(
    config.policy,
    'policy'
  );

  assert.equal(
    config.policy.dryRunByDefault,
    true
  );

  assert.equal(
    config.policy.requireApprovalForDeletion,
    true
  );

  assert.equal(
    config.safety.requireBackupBeforeDeletion,
    true
  );

  assert.equal(
    config.safety.excludeLegalHolds,
    true
  );

  assert.equal(
    config.safety.preventDeletionOfActiveAccounts,
    true
  );

  assert.equal(
    config.logging.includePersonalData,
    false
  );

  assert.equal(
    config.environment.production.dryRun,
    true
  );

  assert.equal(
    config.retention.auditLogs.allowAutomaticDeletion,
    false
  );

  assert.equal(
    config.retention.paymentRecords.allowAutomaticDeletion,
    false
  );
});

// =============================================================================
// DATABASE SEED CONFIGURATION
// =============================================================================

test('Seeds: seed files and environment restrictions are valid', () => {
  const config = loadConfig(CONFIG_FILES.seeds);

  assertCommonMetadata(config, CONFIG_FILES.seeds);

  assertObject(
    config.seeding,
    'seeding'
  );

  assert.equal(
    config.seeding.transactional,
    true
  );

  assert.equal(
    config.execution.automatic,
    false
  );

  assert.equal(
    config.execution.runOnStartup,
    false
  );

  assert.equal(
    config.safety.preventProductionDemoData,
    true
  );

  assert.equal(
    config.safety.preventProductionTestAccounts,
    true
  );

  assert.equal(
    config.safety.allowDestructiveSeeds,
    false
  );

  assert.equal(
    config.environments.production.allowDemoData,
    false
  );

  assert.equal(
    config.environments.production.allowTestAccounts,
    false
  );

  for (const seed of Object.values(config.seedGroups)) {
    assertObject(
      seed,
      'seed group'
    );

    assertNonEmptyString(
      seed.file,
      'seed group file'
    );

    assertPositiveNumber(
      seed.order,
      'seed group order'
    );
  }
});

// =============================================================================
// POSTGRESQL SSL CONFIGURATION
// =============================================================================

test('SSL: PostgreSQL transport security is enforced', () => {
  const config = loadConfig(CONFIG_FILES.ssl);

  assertCommonMetadata(config, CONFIG_FILES.ssl);

  assertObject(
    config.ssl,
    'ssl'
  );

  assert.equal(
    config.ssl.enabled,
    true
  );

  assert.equal(
    config.ssl.rejectUnauthorized,
    true
  );

  assert.equal(
    config.ssl.allowSelfSignedCertificates,
    false
  );

  assert.equal(
    config.ssl.allowInvalidHostnames,
    false
  );

  assert.equal(
    config.connection.requireSslInProduction,
    true
  );

  assert.equal(
    config.connection.fallbackToNonSsl,
    false
  );

  assert.equal(
    config.verification.verifyCertificate,
    true
  );

  assert.equal(
    config.verification.verifyHostname,
    true
  );
});

// =============================================================================
// TRANSACTION CONFIGURATION
// =============================================================================

test('Transactions: PostgreSQL transaction safeguards are valid', () => {
  const config = loadConfig(CONFIG_FILES.transactions);

  assertCommonMetadata(config, CONFIG_FILES.transactions);

  assertObject(
    config.transactions,
    'transactions'
  );

  assert.equal(
    config.transactions.enabled,
    true
  );

  assert.equal(
    config.transactions.defaultIsolationLevel,
    'read committed'
  );

  assert.equal(
    config.transactions.useExplicitTransactions,
    true
  );

  assert.equal(
    config.transactions.autoCommit,
    false
  );

  assert.equal(
    config.retry.enabled,
    true
  );

  assert.ok(
    config.retry.retryableErrors.includes('40001'),
    'Serialization failure SQLSTATE must be retryable'
  );

  assert.ok(
    config.retry.retryableErrors.includes('40P01'),
    'Deadlock SQLSTATE must be retryable'
  );

  assert.equal(
    config.consistency.rollbackOnError,
    true
  );

  assert.equal(
    config.safety.requireExplicitCommit,
    true
  );
});

// =============================================================================
// CROSS-CONFIGURATION CONSISTENCY
// =============================================================================

test('Consistency: all database configurations use PostgreSQL', () => {
  for (const filename of Object.values(CONFIG_FILES)) {
    const config = loadConfig(filename);

    assert.equal(
      config.provider,
      'postgres',
      `${filename} has an inconsistent database provider`
    );
  }
});

test('Consistency: database configuration versions are present', () => {
  for (const filename of Object.values(CONFIG_FILES)) {
    const config = loadConfig(filename);

    assertNonEmptyString(
      config.version,
      `${filename}.version`
    );
  }
});

// =============================================================================
// SECURITY CONFIGURATION
// =============================================================================

test('Security: database configurations do not contain embedded credentials', () => {
  const sensitiveKeys = new Set([
    'password',
    'passwd',
    'secret',
    'privatekey',
    'connectionstring',
    'databaseurl'
  ]);

  const allowedEnvironmentVariableKeys = new Set([
    'environmentvariable',
    'certenvironmentvariable',
    'keyenvironmentvariable'
  ]);

  function inspect(value, currentPath = '') {
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        inspect(item, `${currentPath}[${index}]`);
      });

      return;
    }

    if (!value || typeof value !== 'object') {
      return;
    }

    for (const [key, child] of Object.entries(value)) {
      const normalizedKey = key
        .replace(/[_-]/g, '')
        .toLowerCase();

      if (
        sensitiveKeys.has(normalizedKey) &&
        !allowedEnvironmentVariableKeys.has(normalizedKey)
      ) {
        assert.fail(
          `Potentially sensitive configuration key: ${currentPath}.${key}`
        );
      }

      inspect(
        child,
        currentPath
          ? `${currentPath}.${key}`
          : key
      );
    }
  }

  for (const filename of Object.values(CONFIG_FILES)) {
    inspect(
      loadConfig(filename),
      filename
    );
  }
});

// =============================================================================
// TEST SUMMARY
// =============================================================================

test('Database configuration suite: all required files are discoverable', () => {
  const files = Object.values(CONFIG_FILES);

  assert.equal(
    files.length,
    7,
    'Expected exactly seven database configuration files'
  );

  for (const filename of files) {
    assert.ok(
      fs.existsSync(path.join(CONFIG_DIR, filename)),
      `Configuration discovery failed: ${filename}`
    );
  }
});
