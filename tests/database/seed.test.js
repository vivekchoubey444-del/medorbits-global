'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: tests/database/seed.test.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Validate database seed configuration and seed SQL files.
 *
 * Architecture:
 *   Express API -> PostgreSQL
 *
 * Configuration:
 *   src/config/database/seeds.config.json
 *
 * Seed directory:
 *   database/seeds/
 *
 * Coverage:
 *   - Seed configuration integrity
 *   - Seed file discovery
 *   - SQL file validation
 *   - Execution order
 *   - Idempotency declarations
 *   - Environment restrictions
 *   - Production safety
 *   - Seed tracking configuration
 *
 * Requirements:
 *   - Node.js >= 22.19.0
 *
 * Execution:
 *   node --test tests/database/seed.test.js
 *
 * Security:
 *   - Does not connect to PostgreSQL.
 *   - Does not execute SQL statements.
 *   - Does not modify database records.
 *   - Does not expose database credentials.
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

const CONFIG_FILE = path.join(
  ROOT_DIR,
  'src',
  'config',
  'database',
  'seeds.config.json'
);

const SEED_DIR = path.join(
  ROOT_DIR,
  'database',
  'seeds'
);

// =============================================================================
// EXPECTED SEED FILES
// =============================================================================

const EXPECTED_SEED_FILES = Object.freeze([
  'seed-roles.sql',
  'seed-development.sql',
  'seed-demo-data.sql',
  'seed-courses.sql',
  'seed-colleges.sql'
]);

const EXPECTED_SEED_GROUPS = Object.freeze([
  'roles',
  'development',
  'demoData',
  'courses',
  'colleges'
]);

// =============================================================================
// CONFIGURATION LOADER
// =============================================================================

function loadSeedConfig() {
  assert.ok(
    fs.existsSync(CONFIG_FILE),
    `Seed configuration missing: ${CONFIG_FILE}`
  );

  assert.ok(
    fs.statSync(CONFIG_FILE).isFile(),
    'Seed configuration must be a regular file'
  );

  let config;

  try {
    config = JSON.parse(
      fs.readFileSync(CONFIG_FILE, 'utf8')
    );
  } catch (error) {
    assert.fail(
      `Invalid seed configuration JSON: ${error.message}`
    );
  }

  assert.ok(
    config &&
    typeof config === 'object' &&
    !Array.isArray(config),
    'Seed configuration must be a JSON object'
  );

  return config;
}

// =============================================================================
// HELPERS
// =============================================================================

function assertObject(value, label) {
  assert.ok(
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value),
    `${label} must be an object`
  );
}

function assertNonEmptyString(value, label) {
  assert.ok(
    typeof value === 'string' &&
    value.trim().length > 0,
    `${label} must be a non-empty string`
  );
}

function assertPositiveNumber(value, label) {
  assert.ok(
    Number.isFinite(value) &&
    value > 0,
    `${label} must be a positive number`
  );
}

function resolveSeedFile(filename) {
  assertNonEmptyString(
    filename,
    'Seed filename'
  );

  assert.ok(
    !path.isAbsolute(filename),
    `Absolute seed paths are prohibited: ${filename}`
  );

  const normalized = filename.replace(/\\/g, '/');

  assert.ok(
    !normalized.split('/').includes('..'),
    `Seed path traversal is prohibited: ${filename}`
  );

  const resolved = path.resolve(SEED_DIR, normalized);
  const relative = path.relative(SEED_DIR, resolved);

  assert.ok(
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative),
    `Seed file escapes seed directory: ${filename}`
  );

  return resolved;
}

function assertSeedFileExists(filename) {
  const filePath = resolveSeedFile(filename);

  assert.ok(
    fs.existsSync(filePath),
    `Missing seed SQL file: ${filename}`
  );

  assert.ok(
    fs.statSync(filePath).isFile(),
    `Seed path is not a regular file: ${filename}`
  );

  const realSeedDir = fs.realpathSync(SEED_DIR);
  const realFile = fs.realpathSync(filePath);
  const realRelative = path.relative(realSeedDir, realFile);

  assert.ok(
    realRelative !== '..' &&
    !realRelative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(realRelative),
    `Seed file resolves outside seed directory: ${filename}`
  );

  return filePath;
}

function assertSeedSqlFile(filename) {
  assert.ok(
    filename.endsWith('.sql'),
    `Seed file must use .sql extension: ${filename}`
  );

  const filePath = assertSeedFileExists(filename);
  const content = fs.readFileSync(filePath, 'utf8');

  assert.ok(
    content.trim().length > 0,
    `Seed SQL file is empty: ${filename}`
  );

  return content;
}

// =============================================================================
// RUNTIME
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

test('Configuration: database seed configuration exists', () => {
  assert.ok(
    fs.existsSync(CONFIG_FILE),
    'src/config/database/seeds.config.json is missing'
  );
});

test('Configuration: database seed directory exists', () => {
  assert.ok(
    fs.existsSync(SEED_DIR),
    'database/seeds directory is missing'
  );

  assert.ok(
    fs.statSync(SEED_DIR).isDirectory(),
    'database/seeds must be a directory'
  );
});

// =============================================================================
// CONFIGURATION METADATA
// =============================================================================

test('Configuration: seed metadata is valid', () => {
  const config = loadSeedConfig();

  assertNonEmptyString(
    config.version,
    'version'
  );

  assertNonEmptyString(
    config.name,
    'name'
  );

  assert.equal(
    config.enabled,
    true,
    'Database seeding must be enabled'
  );

  assert.equal(
    config.provider,
    'postgres',
    'Seed provider must be PostgreSQL'
  );
});

// =============================================================================
// SEED DIRECTORY CONFIGURATION
// =============================================================================

test('Configuration: seed directory points to database/seeds', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.seeding.directory,
    'database/seeds',
    'Unexpected seed directory'
  );

  assert.equal(
    config.seeding.fileExtension,
    '.sql'
  );

  assert.equal(
    config.seeding.recursive,
    true
  );

  assert.equal(
    config.seeding.orderedExecution,
    true
  );

  assert.equal(
    config.seeding.transactional,
    true
  );

  assert.equal(
    config.seeding.stopOnError,
    true
  );
});

// =============================================================================
// EXPECTED SEED FILES
// =============================================================================

test('Seed files: all expected SQL files exist', () => {
  for (const filename of EXPECTED_SEED_FILES) {
    assertSeedSqlFile(filename);
  }
});

// =============================================================================
// SEED GROUPS
// =============================================================================

test('Seed groups: all expected groups are configured', () => {
  const config = loadSeedConfig();

  assertObject(
    config.seedGroups,
    'seedGroups'
  );

  for (const groupName of EXPECTED_SEED_GROUPS) {
    assertObject(
      config.seedGroups[groupName],
      `seedGroups.${groupName}`
    );
  }
});

test('Seed groups: each group references an existing SQL file', () => {
  const config = loadSeedConfig();

  for (const [groupName, group] of Object.entries(config.seedGroups)) {
    assertObject(
      group,
      `seedGroups.${groupName}`
    );

    assertSeedSqlFile(group.file);
  }
});

test('Seed groups: execution order is valid and unique', () => {
  const config = loadSeedConfig();

  const orders = [];

  for (const [groupName, group] of Object.entries(config.seedGroups)) {
    assertPositiveNumber(
      group.order,
      `seedGroups.${groupName}.order`
    );

    orders.push(group.order);
  }

  assert.equal(
    new Set(orders).size,
    orders.length,
    'Seed execution order values must be unique'
  );
});

test('Seed groups: seed files have valid idempotency declarations', () => {
  const config = loadSeedConfig();

  for (const [groupName, group] of Object.entries(config.seedGroups)) {
    assert.equal(
      typeof group.idempotent,
      'boolean',
      `seedGroups.${groupName}.idempotent must be boolean`
    );

    assert.equal(
      typeof group.required,
      'boolean',
      `seedGroups.${groupName}.required must be boolean`
    );
  }
});

// =============================================================================
// SEED EXECUTION SAFETY
// =============================================================================

test('Execution: seeds do not run automatically', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.execution.automatic,
    false
  );

  assert.equal(
    config.execution.runOnStartup,
    false
  );

  assert.equal(
    config.execution.runOnDeployment,
    false
  );

  assert.equal(
    config.execution.requireExplicitCommand,
    true
  );
});

test('Execution: SQL errors stop seed execution', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.execution.stopOnError,
    true
  );

  assert.equal(
    config.execution.continueOnError,
    false
  );
});

test('Execution: migration completion is required before seeding', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.safety.requireMigrationCompletion,
    true
  );
});

test('Execution: seed execution uses transactions', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.seeding.transactional,
    true
  );
});

// =============================================================================
// ENVIRONMENT RESTRICTIONS
// =============================================================================

test('Environment: development permits sample data', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.environments.development.enabled,
    true
  );

  assert.equal(
    config.environments.development.allowDemoData,
    true
  );

  assert.equal(
    config.environments.development.allowSampleUsers,
    true
  );
});

test('Environment: test permits sample data', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.environments.test.enabled,
    true
  );

  assert.equal(
    config.environments.test.allowDemoData,
    true
  );

  assert.equal(
    config.environments.test.allowTestAccounts,
    true
  );
});

test('Environment: staging prohibits demo and test accounts', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.environments.staging.allowDemoData,
    false
  );

  assert.equal(
    config.environments.staging.allowTestAccounts,
    false
  );
});

test('Environment: production prohibits demo and test accounts', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.environments.production.enabled,
    true
  );

  assert.equal(
    config.environments.production.allowDemoData,
    false
  );

  assert.equal(
    config.environments.production.allowSampleUsers,
    false
  );

  assert.equal(
    config.environments.production.allowTestAccounts,
    false
  );
});

// =============================================================================
// DESTRUCTIVE OPERATION PROTECTION
// =============================================================================

test('Safety: destructive seed operations are disabled', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.safety.allowDestructiveSeeds,
    false
  );

  assert.equal(
    config.safety.allowTruncate,
    false
  );

  assert.equal(
    config.safety.allowDropStatements,
    false
  );
});

test('Safety: production seeding requires explicit approval', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.safety.requireExplicitProductionApproval,
    true
  );

  assert.equal(
    config.safety.requireBackupBeforeProductionSeeding,
    true
  );

  assert.equal(
    config.environment.production.requireApproval,
    true
  );

  assert.equal(
    config.environment.production.dryRun,
    true
  );
});

// =============================================================================
// SEED TRACKING
// =============================================================================

test('Tracking: seed execution history is enabled', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.tracking.enabled,
    true
  );

  assert.equal(
    config.tracking.recordExecution,
    true
  );

  assert.equal(
    config.tracking.recordChecksum,
    true
  );

  assert.equal(
    config.tracking.checksumAlgorithm,
    'sha256'
  );

  assert.equal(
    config.tracking.skipPreviouslyApplied,
    true
  );

  assert.equal(
    config.tracking.detectModifiedSeeds,
    true
  );

  assert.equal(
    config.tracking.failOnChecksumMismatch,
    true
  );
});

test('Tracking: history table name is valid', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.tracking.tableName,
    'database_seed_history'
  );
});

// =============================================================================
// SQL FILE CONTENT VALIDATION
// =============================================================================

test('SQL files: expected seed files contain non-empty SQL', () => {
  for (const filename of EXPECTED_SEED_FILES) {
    const content = assertSeedSqlFile(filename);

    assert.ok(
      content.trim().length > 0,
      `${filename} must contain SQL content`
    );
  }
});

test('SQL files: expected files do not contain obvious credential assignments', () => {
  const credentialPatterns = [
    /\bpassword\s*=\s*['"][^'"]+['"]/i,
    /\bpasswd\s*=\s*['"][^'"]+['"]/i,
    /\bapi[_-]?secret\s*=\s*['"][^'"]+['"]/i
  ];

  for (const filename of EXPECTED_SEED_FILES) {
    const content = assertSeedSqlFile(filename);

    for (const pattern of credentialPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Potential hardcoded credential found in ${filename}`
      );
    }
  }
});

// =============================================================================
// LOGGING SECURITY
// =============================================================================

test('Logging: seed configuration does not expose personal data or credentials', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.logging.includePersonalData,
    false
  );

  assert.equal(
    config.logging.includeCredentials,
    false
  );

  assert.equal(
    config.logging.includeSqlStatements,
    false
  );
});

// =============================================================================
// FINAL CONFIGURATION CONSISTENCY
// =============================================================================

test('Consistency: seed configuration uses explicit ordered execution', () => {
  const config = loadSeedConfig();

  assert.equal(
    config.seeding.orderedExecution,
    true
  );

  assert.equal(
    config.discovery.sort,
    'explicit'
  );

  assert.equal(
    config.discovery.caseSensitive,
    false
  );
});

test('Consistency: configured seed groups match expected files', () => {
  const config = loadSeedConfig();

  const configuredFiles = Object.values(config.seedGroups)
    .map((group) => group.file);

  for (const filename of EXPECTED_SEED_FILES) {
    assert.ok(
      configuredFiles.includes(filename),
      `Seed group configuration is missing ${filename}`
    );
  }
});
