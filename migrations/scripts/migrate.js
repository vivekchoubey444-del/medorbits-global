'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /migrations/scripts/migrate.js
 * Version: 1.0.0
 *
 * PURPOSE
 *   - Execute PostgreSQL database migrations in deterministic order.
 *   - Bootstrap migration tracking infrastructure.
 *   - Discover migration SQL files.
 *   - Calculate and validate SHA-256 checksums.
 *   - Track migration execution status and duration.
 *   - Prevent concurrent migration executions.
 *   - Record execution errors.
 *   - Support dry-run and status commands.
 *
 * REQUIREMENTS
 *   - Node.js >= 20
 *   - PostgreSQL
 *   - pg npm package
 *   - DATABASE_URL environment variable
 *
 * EXECUTION ORDER
 *   000001_initial_schema.sql
 *   001_create_users.sql
 *   002_create_roles_permissions.sql
 *   ...
 *   020_create_counselling_communication.sql
 *
 * DATABASE VERSION MAPPING
 *   000001 = versions/000001_initial_schema.sql
 *   000002 = migrations/001_*.sql
 *   000003 = migrations/002_*.sql
 *   ...
 *   000021 = migrations/020_*.sql
 *
 * IMPORTANT
 *   - This runner uses PostgreSQL syntax and the pg driver.
 *   - Existing SQL files contain their own transaction boundaries.
 *   - Do not execute this runner against a production database
 *     until the migration files have been reviewed and tested.
 * =============================================================================
 */

import pg from 'pg';

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const { Pool } = pg;

// =============================================================================
// 1. PATH CONFIGURATION
// =============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIGRATIONS_DIR = path.resolve(__dirname, '..');
const VERSIONS_DIR = path.join(MIGRATIONS_DIR, 'versions');

const BOOTSTRAP_FILE = path.join(
  VERSIONS_DIR,
  '000001_initial_schema.sql'
);

const MIGRATION_HISTORY_TABLE = 'public.schema_migrations';

const MIGRATION_LOCK_ID = 7342019;

const MIGRATION_NAME_PATTERN = /^(\d{3})_(.+)\.sql$/i;

const VERSION_NAME_PATTERN = /^(\d{6})_(.+)\.sql$/i;

const DEFAULT_LOCK_TIMEOUT_SECONDS = 300;

// =============================================================================
// 2. ENVIRONMENT CONFIGURATION
// =============================================================================

const DATABASE_URL = process.env.DATABASE_URL;

const NODE_ENV = process.env.NODE_ENV || 'development';

const APPLICATION_VERSION =
  process.env.APP_VERSION ||
  process.env.npm_package_version ||
  'unknown';

const MIGRATION_EXECUTED_BY =
  process.env.MIGRATION_EXECUTED_BY ||
  process.env.USER ||
  process.env.USERNAME ||
  'medorbits-migration-runner';

const DATABASE_SSL = process.env.DATABASE_SSL === 'true';

const DATABASE_SSL_REJECT_UNAUTHORIZED =
  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false';

const POOL_MAX = Number.parseInt(
  process.env.MIGRATION_DB_POOL_MAX || '1',
  10
);

const CONNECTION_TIMEOUT_MS = Number.parseInt(
  process.env.MIGRATION_DB_CONNECTION_TIMEOUT_MS || '10000',
  10
);

// =============================================================================
// 3. CLI ARGUMENTS
// =============================================================================

const args = process.argv.slice(2);

const FLAGS = Object.freeze({
  dryRun: args.includes('--dry-run'),
  status: args.includes('--status'),
  help: args.includes('--help') || args.includes('-h'),
  verify: args.includes('--verify'),
});

const targetArgumentIndex = args.indexOf('--target');

const TARGET_VERSION =
  targetArgumentIndex >= 0
    ? args[targetArgumentIndex + 1]
    : null;

// =============================================================================
// 4. LOGGING
// =============================================================================

const COLORS = Object.freeze({
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
});

function timestamp() {
  return new Date().toISOString();
}

function log(level, message, details = '') {
  const prefix = `[MEDORBITS:MIGRATE] [${timestamp()}]`;

  const colorMap = {
    INFO: COLORS.blue,
    SUCCESS: COLORS.green,
    WARN: COLORS.yellow,
    ERROR: COLORS.red,
    DEBUG: COLORS.gray,
  };

  const color = colorMap[level] || COLORS.reset;

  console.log(
    `${color}${prefix} [${level}]${COLORS.reset} ${message}`,
    details
  );
}

function info(message, details) {
  log('INFO', message, details);
}

function success(message, details) {
  log('SUCCESS', message, details);
}

function warn(message, details) {
  log('WARN', message, details);
}

function error(message, details) {
  log('ERROR', message, details);
}

function debug(message, details) {
  if (process.env.MIGRATION_DEBUG === 'true') {
    log('DEBUG', message, details);
  }
}

// =============================================================================
// 5. ERROR HANDLING
// =============================================================================

class MigrationError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'MigrationError';

    this.code = options.code || 'MIGRATION_ERROR';

    this.version = options.version || null;

    this.fileName = options.fileName || null;
  }
}

function normalizeError(err) {
  return {
    code: err?.code ? String(err.code) : null,
    message: err?.message
      ? String(err.message).slice(0, 10000)
      : 'Unknown migration error',
    detail: err?.detail
      ? String(err.detail).slice(0, 10000)
      : null,
    hint: err?.hint
      ? String(err.hint).slice(0, 5000)
      : null,
  };
}

// =============================================================================
// 6. DATABASE CONNECTION
// =============================================================================

function createPool() {
  if (!DATABASE_URL) {
    throw new MigrationError(
      'DATABASE_URL is missing. Configure the PostgreSQL connection before running migrations.',
      {
        code: 'DATABASE_URL_MISSING',
      }
    );
  }

  if (!Number.isInteger(POOL_MAX) || POOL_MAX < 1) {
    throw new MigrationError(
      'MIGRATION_DB_POOL_MAX must be a positive integer.'
    );
  }

  const ssl = DATABASE_SSL
    ? {
        rejectUnauthorized: DATABASE_SSL_REJECT_UNAUTHORIZED,
      }
    : undefined;

  return new Pool({
    connectionString: DATABASE_URL,
    max: POOL_MAX,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: 10000,
    application_name: 'medorbits-migration-runner',
    ssl,
  });
}

// =============================================================================
// 7. FILE CHECKSUM
// =============================================================================

function calculateChecksum(content) {
  return crypto
    .createHash('sha256')
    .update(content)
    .digest('hex');
}

async function readMigrationFile(filePath) {
  let content;

  try {
    content = await fs.readFile(filePath);
  } catch (err) {
    throw new MigrationError(
      `Unable to read migration file: ${filePath}`,
      {
        code: 'MIGRATION_FILE_READ_ERROR',
        cause: err,
      }
    );
  }

  return {
    content,
    sql: content.toString('utf8'),
    checksum: calculateChecksum(content),
  };
}

// =============================================================================
// 8. FILE DISCOVERY
// =============================================================================

async function assertDirectory(directory) {
  try {
    const stat = await fs.stat(directory);

    if (!stat.isDirectory()) {
      throw new MigrationError(
        `Expected a directory: ${directory}`
      );
    }
  } catch (err) {
    if (err instanceof MigrationError) {
      throw err;
    }

    throw new MigrationError(
      `Migration directory does not exist: ${directory}`,
      {
        code: 'MIGRATION_DIRECTORY_MISSING',
        cause: err,
      }
    );
  }
}

async function discoverBootstrap() {
  await assertDirectory(VERSIONS_DIR);

  const fileName = path.basename(BOOTSTRAP_FILE);

  if (!VERSION_NAME_PATTERN.test(fileName)) {
    throw new MigrationError(
      `Invalid bootstrap filename: ${fileName}`
    );
  }

  const file = await readMigrationFile(BOOTSTRAP_FILE);

  return {
    version: '000001',
    migrationName: 'initial_schema',
    fileName,
    filePath: BOOTSTRAP_FILE,
    relativePath: path.relative(
      MIGRATIONS_DIR,
      BOOTSTRAP_FILE
    ),
    checksum: file.checksum,
    sql: file.sql,
    content: file.content,
    isBootstrap: true,
  };
}

async function discoverRootMigrations() {
  await assertDirectory(MIGRATIONS_DIR);

  const entries = await fs.readdir(MIGRATIONS_DIR, {
    withFileTypes: true,
  });

  const candidates = entries
    .filter((entry) => entry.isFile())
    .filter((entry) => MIGRATION_NAME_PATTERN.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  const migrations = [];

  for (const entry of candidates) {
    const match = entry.name.match(MIGRATION_NAME_PATTERN);

    const originalNumber = Number(match[1]);

    const migrationName = match[2];

    if (!Number.isSafeInteger(originalNumber) || originalNumber < 1) {
      throw new MigrationError(
        `Invalid migration number: ${entry.name}`
      );
    }

    const filePath = path.join(
      MIGRATIONS_DIR,
      entry.name
    );

    const file = await readMigrationFile(filePath);

    // Bootstrap occupies version 000001.
    // Root migration 001 becomes database version 000002.
    const version = String(originalNumber + 1).padStart(6, '0');

    migrations.push({
      version,
      originalNumber,
      migrationName,
      fileName: entry.name,
      filePath,
      relativePath: entry.name,
      checksum: file.checksum,
      sql: file.sql,
      content: file.content,
      isBootstrap: false,
    });
  }

  return migrations;
}

function validateMigrationSequence(migrations) {
  const versions = new Set();

  for (const migration of migrations) {
    if (versions.has(migration.version)) {
      throw new MigrationError(
        `Duplicate migration version detected: ${migration.version}`
      );
    }

    versions.add(migration.version);
  }

  const rootMigrations = migrations.filter(
    (migration) => !migration.isBootstrap
  );

  for (let index = 0; index < rootMigrations.length; index += 1) {
    const expected = index + 1;

    const actual = rootMigrations[index].originalNumber;

    if (actual !== expected) {
      throw new MigrationError(
        `Migration sequence gap detected. Expected ${String(expected).padStart(3, '0')}, found ${String(actual).padStart(3, '0')}.`
      );
    }
  }
}

async function discoverMigrations() {
  const bootstrap = await discoverBootstrap();

  const rootMigrations = await discoverRootMigrations();

  const migrations = [
    bootstrap,
    ...rootMigrations,
  ];

  validateMigrationSequence(migrations);

  return migrations;
}

// =============================================================================
// 9. DATABASE VALIDATION
// =============================================================================

async function validateDatabaseConnection(client) {
  const result = await client.query(`
    SELECT
      current_database() AS database_name,
      current_user AS database_user,
      current_setting('server_version') AS postgres_version,
      current_setting('server_version_num')::INTEGER AS postgres_version_num;
  `);

  const database = result.rows[0];

  if (database.postgres_version_num < 120000) {
    throw new MigrationError(
      `PostgreSQL 12 or newer is required. Detected ${database.postgres_version}.`
    );
  }

  success(
    `Connected to PostgreSQL ${database.postgres_version}`,
    `Database: ${database.database_name}`
  );

  debug('Database user', database.database_user);

  return database;
}

// =============================================================================
// 10. ADVISORY LOCK
// =============================================================================

async function acquireMigrationLock(client) {
  info('Acquiring PostgreSQL advisory migration lock...');

  const result = await client.query(
    `
      SELECT pg_try_advisory_lock($1::BIGINT) AS acquired;
    `,
    [MIGRATION_LOCK_ID]
  );

  if (!result.rows[0]?.acquired) {
    throw new MigrationError(
      'Another migration process currently holds the migration lock.',
      {
        code: 'MIGRATION_LOCK_UNAVAILABLE',
      }
    );
  }

  success('Migration advisory lock acquired.');
}

async function releaseMigrationLock(client) {
  try {
    const result = await client.query(
      `
        SELECT pg_advisory_unlock($1::BIGINT) AS released;
      `,
      [MIGRATION_LOCK_ID]
    );

    if (result.rows[0]?.released) {
      success('Migration advisory lock released.');
    } else {
      warn('Migration advisory lock was not held by this connection.');
    }
  } catch (err) {
    error(
      'Failed to release migration advisory lock.',
      err.message
    );
  }
}

// =============================================================================
// 11. HISTORY TABLE VALIDATION
// =============================================================================

async function historyTableExists(client) {
  const result = await client.query(`
    SELECT TO_REGCLASS(
      'public.schema_migrations'
    ) AS table_name;
  `);

  return Boolean(result.rows[0]?.table_name);
}

async function ensureBootstrap(client, migrations) {
  const bootstrap = migrations[0];

  const exists = await historyTableExists(client);

  if (!exists) {
    info('Migration history table not found.');

    info(
      'Executing initial migration infrastructure bootstrap:',
      bootstrap.fileName
    );

    const started = performance.now();

    try {
      await client.query(bootstrap.sql);

      const duration = Math.max(
        0,
        Math.round(performance.now() - started)
      );

      await recordMigrationSuccess(
        client,
        bootstrap,
        duration
      );

      success(
        'Migration infrastructure initialized.',
        `${bootstrap.fileName} (${duration} ms)`
      );
    } catch (err) {
      throw new MigrationError(
        `Migration bootstrap failed: ${err.message}`,
        {
          code: 'BOOTSTRAP_FAILED',
          version: bootstrap.version,
          fileName: bootstrap.fileName,
          cause: err,
        }
      );
    }

    return;
  }

  const recorded = await getMigrationByVersion(
    client,
    bootstrap.version
  );

  if (!recorded) {
    warn(
      'Migration history table exists but bootstrap version is not recorded.'
    );

    const existingCount = await client.query(`
      SELECT COUNT(*)::INTEGER AS count
      FROM public.schema_migrations;
    `);

    if (existingCount.rows[0].count > 0) {
      throw new MigrationError(
        'Migration history contains records but bootstrap version 000001 is missing. Manual reconciliation is required.',
        {
          code: 'BOOTSTRAP_HISTORY_INCONSISTENT',
        }
      );
    }

    await recordMigrationSuccess(
      client,
      bootstrap,
      0
    );

    return;
  }

  if (recorded.checksum_sha256 !== bootstrap.checksum) {
    throw new MigrationError(
      'Bootstrap checksum does not match the recorded checksum.',
      {
        code: 'BOOTSTRAP_CHECKSUM_MISMATCH',
        version: bootstrap.version,
        fileName: bootstrap.fileName,
      }
    );
  }

  if (recorded.migration_status !== 'applied') {
    throw new MigrationError(
      `Bootstrap migration is not in applied state: ${recorded.migration_status}`
    );
  }

  success('Migration bootstrap already applied.');
}

// =============================================================================
// 12. HISTORY QUERIES
// =============================================================================

async function getMigrationByVersion(client, version) {
  const result = await client.query(
    `
      SELECT *
      FROM public.schema_migrations
      WHERE version = $1
      LIMIT 1;
    `,
    [version]
  );

  return result.rows[0] || null;
}

async function getMigrationHistory(client) {
  const result = await client.query(`
    SELECT
      version,
      migration_name,
      file_name,
      file_path,
      checksum_sha256,
      migration_status,
      execution_started_at,
      execution_finished_at,
      execution_duration_ms,
      executed_by,
      application_version,
      error_code,
      error_message
    FROM public.schema_migrations
    ORDER BY version ASC;
  `);

  return result.rows;
}

// =============================================================================
// 13. RECORD MIGRATION START
// =============================================================================

async function recordMigrationStart(client, migration) {
  await client.query(
    `
      INSERT INTO public.schema_migrations (
        version,
        migration_name,
        file_name,
        file_path,
        checksum_sha256,
        migration_status,
        execution_started_at,
        executed_by,
        application_version,
        database_version,
        metadata
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        $5,
        'running',
        NOW(),
        $6,
        $7,
        current_setting('server_version'),
        $8::JSONB
      )
      ON CONFLICT (version)
      DO UPDATE SET
        migration_status = 'running',
        checksum_sha256 = EXCLUDED.checksum_sha256,
        file_path = EXCLUDED.file_path,
        execution_started_at = NOW(),
        execution_finished_at = NULL,
        execution_duration_ms = NULL,
        error_code = NULL,
        error_message = NULL,
        error_detail = NULL,
        error_hint = NULL,
        updated_at = NOW();
    `,
    [
      migration.version,
      migration.migrationName,
      migration.fileName,
      migration.relativePath,
      migration.checksum,
      MIGRATION_EXECUTED_BY,
      APPLICATION_VERSION,
      JSON.stringify({
        runner: 'medorbits-migrate',
        node_version: process.version,
        environment: NODE_ENV,
        bootstrap: migration.isBootstrap,
      }),
    ]
  );
}

// =============================================================================
// 14. RECORD MIGRATION SUCCESS
// =============================================================================

async function recordMigrationSuccess(
  client,
  migration,
  duration
) {
  await client.query(
    `
      INSERT INTO public.schema_migrations (
        version,
        migration_name,
        file_name,
        file_path,
        checksum_sha256,
        migration_status,
        execution_started_at,
        execution_finished_at,
        execution_duration_ms,
        executed_by,
        application_version,
        database_version,
        metadata
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        $5,
        'applied',
        NOW(),
        NOW(),
        $6,
        $7,
        $8,
        current_setting('server_version'),
        $9::JSONB
      )
      ON CONFLICT (version)
      DO UPDATE SET
        migration_name = EXCLUDED.migration_name,
        file_name = EXCLUDED.file_name,
        file_path = EXCLUDED.file_path,
        checksum_sha256 = EXCLUDED.checksum_sha256,
        migration_status = 'applied',
        execution_finished_at = NOW(),
        execution_duration_ms = EXCLUDED.execution_duration_ms,
        error_code = NULL,
        error_message = NULL,
        error_detail = NULL,
        error_hint = NULL,
        updated_at = NOW();
    `,
    [
      migration.version,
      migration.migrationName,
      migration.fileName,
      migration.relativePath,
      migration.checksum,
      duration,
      MIGRATION_EXECUTED_BY,
      APPLICATION_VERSION,
      JSON.stringify({
        runner: 'medorbits-migrate',
        node_version: process.version,
        environment: NODE_ENV,
        bootstrap: migration.isBootstrap,
      }),
    ]
  );
}

// =============================================================================
// 15. RECORD MIGRATION FAILURE
// =============================================================================

async function recordMigrationFailure(
  client,
  migration,
  startedAt,
  err
) {
  const details = normalizeError(err);

  const duration = Math.max(
    0,
    Math.round(performance.now() - startedAt)
  );

  try {
    await client.query(
      `
        INSERT INTO public.schema_migrations (
          version,
          migration_name,
          file_name,
          file_path,
          checksum_sha256,
          migration_status,
          execution_started_at,
          execution_finished_at,
          execution_duration_ms,
          executed_by,
          application_version,
          error_code,
          error_message,
          error_detail,
          error_hint,
          metadata
        )
        VALUES (
          $1,
          $2,
          $3,
          $4,
          $5,
          'failed',
          NOW(),
          NOW(),
          $6,
          $7,
          $8,
          $9,
          $10,
          $11,
          $12,
          $13::JSONB
        )
        ON CONFLICT (version)
        DO UPDATE SET
          migration_status = 'failed',
          execution_finished_at = NOW(),
          execution_duration_ms = EXCLUDED.execution_duration_ms,
          error_code = EXCLUDED.error_code,
          error_message = EXCLUDED.error_message,
          error_detail = EXCLUDED.error_detail,
          error_hint = EXCLUDED.error_hint,
          updated_at = NOW();
      `,
      [
        migration.version,
        migration.migrationName,
        migration.fileName,
        migration.relativePath,
        migration.checksum,
        duration,
        MIGRATION_EXECUTED_BY,
        APPLICATION_VERSION,
        details.code,
        details.message,
        details.detail,
        details.hint,
        JSON.stringify({
          runner: 'medorbits-migrate',
          environment: NODE_ENV,
        }),
      ]
    );
  } catch (recordError) {
    error(
      'Could not persist migration failure to history.',
      recordError.message
    );
  }
}

// =============================================================================
// 16. CHECKSUM VALIDATION
// =============================================================================

function validateRecordedChecksum(migration, recorded) {
  if (!recorded) {
    return;
  }

  if (recorded.checksum_sha256 !== migration.checksum) {
    throw new MigrationError(
      `Checksum mismatch for previously recorded migration ${migration.fileName}. Applied migration files must not be edited.`,
      {
        code: 'MIGRATION_CHECKSUM_MISMATCH',
        version: migration.version,
        fileName: migration.fileName,
      }
    );
  }
}

// =============================================================================
// 17. MIGRATION EXECUTION
// =============================================================================

async function executeMigration(client, migration) {
  const recorded = await getMigrationByVersion(
    client,
    migration.version
  );

  if (recorded) {
    validateRecordedChecksum(migration, recorded);

    if (recorded.migration_status === 'applied') {
      info(
        `Skipping already applied migration ${migration.version}`,
        migration.fileName
      );

      return {
        status: 'skipped',
        version: migration.version,
        fileName: migration.fileName,
      };
    }

    if (recorded.migration_status === 'rolled_back') {
      info(
        `Reapplying rolled-back migration ${migration.version}`,
        migration.fileName
      );
    }

    if (recorded.migration_status === 'running') {
      warn(
        `Migration ${migration.version} was previously left in running state.`
      );

      warn(
        'Review the database state before allowing re-execution.'
      );
    }
  }

  info(
    `Executing migration ${migration.version}`,
    migration.fileName
  );

  const startedAt = performance.now();

  await recordMigrationStart(client, migration);

  try {
    /*
     * Migration files own their transaction boundaries.
     *
     * Do not wrap these files in another BEGIN/COMMIT transaction.
     * PostgreSQL will execute their transaction statements as supplied.
     */

    await client.query(migration.sql);

    const duration = Math.max(
      0,
      Math.round(performance.now() - startedAt)
    );

    await recordMigrationSuccess(
      client,
      migration,
      duration
    );

    success(
      `Migration ${migration.version} applied.`,
      `${migration.fileName} (${duration} ms)`
    );

    return {
      status: 'applied',
      version: migration.version,
      fileName: migration.fileName,
      duration,
    };
  } catch (err) {
    await recordMigrationFailure(
      client,
      migration,
      startedAt,
      err
    );

    throw new MigrationError(
      `Migration ${migration.version} failed: ${err.message}`,
      {
        code: 'MIGRATION_EXECUTION_FAILED',
        version: migration.version,
        fileName: migration.fileName,
        cause: err,
      }
    );
  }
}

// =============================================================================
// 18. TARGET VERSION FILTER
// =============================================================================

function filterMigrations(migrations) {
  if (!TARGET_VERSION) {
    return migrations;
  }

  if (!/^\d{6}$/.test(TARGET_VERSION)) {
    throw new MigrationError(
      '--target must use a six-digit version, e.g. --target 000005.'
    );
  }

  const targetIndex = migrations.findIndex(
    (migration) => migration.version === TARGET_VERSION
  );

  if (targetIndex < 0) {
    throw new MigrationError(
      `Target migration version does not exist: ${TARGET_VERSION}`
    );
  }

  return migrations.slice(0, targetIndex + 1);
}

// =============================================================================
// 19. DRY RUN
// =============================================================================

async function runDryRun(client, migrations) {
  info('DRY RUN: No migration SQL will be executed.');

  const history = await getMigrationHistory(client);

  const historyMap = new Map(
    history.map((item) => [item.version, item])
  );

  console.log('');

  for (const migration of migrations) {
    const recorded = historyMap.get(migration.version);

    if (recorded) {
      validateRecordedChecksum(migration, recorded);
    }

    const status = recorded?.migration_status || 'not applied';

    console.log(
      `${migration.version} | ${migration.fileName} | ${status}`
    );
  }

  console.log('');

  success(
    `Dry run complete. ${migrations.length} migration files inspected.`
  );
}

// =============================================================================
// 20. MIGRATION STATUS
// =============================================================================

function printStatus(history) {
  if (!history.length) {
    info('No migration history records found.');
    return;
  }

  console.log('');
  console.log(
    'VERSION  | STATUS      | DURATION | FILE'
  );
  console.log(
    '---------|-------------|----------|--------------------------------'
  );

  for (const migration of history) {
    const version = String(migration.version).padEnd(8);

    const status = String(
      migration.migration_status
    ).padEnd(11);

    const duration = String(
      migration.execution_duration_ms ?? '-'
    ).padEnd(8);

    console.log(
      `${version} | ${status} | ${duration} | ${migration.file_name}`
    );
  }

  console.log('');
}

async function showStatus(client) {
  if (!(await historyTableExists(client))) {
    warn(
      'Migration tracking infrastructure has not been initialized.'
    );

    return;
  }

  const history = await getMigrationHistory(client);

  printStatus(history);
}

// =============================================================================
// 21. CHECKSUM VERIFICATION
// =============================================================================

async function verifyChecksums(client, migrations) {
  const history = await getMigrationHistory(client);

  const historyMap = new Map(
    history.map((item) => [item.version, item])
  );

  let checked = 0;
  let mismatches = 0;

  for (const migration of migrations) {
    const recorded = historyMap.get(migration.version);

    if (!recorded || recorded.migration_status !== 'applied') {
      continue;
    }

    checked += 1;

    if (recorded.checksum_sha256 !== migration.checksum) {
      mismatches += 1;

      error(
        `Checksum mismatch: ${migration.version}`,
        migration.fileName
      );
    } else {
      debug(
        `Checksum verified: ${migration.version}`,
        migration.fileName
      );
    }
  }

  if (mismatches > 0) {
    throw new MigrationError(
      `${mismatches} migration checksum mismatch(es) detected.`,
      {
        code: 'CHECKSUM_VERIFICATION_FAILED',
      }
    );
  }

  success(
    `Checksum verification passed. ${checked} applied migrations checked.`
  );
}

// =============================================================================
// 22. HELP
// =============================================================================

function showHelp() {
  console.log(`
MEDORBITS GLOBAL - DATABASE MIGRATION RUNNER

Usage:
  node migrations/scripts/migrate.js [options]

Commands:
  --dry-run
      Show pending/applied migrations without executing SQL.

  --status
      Display recorded migration execution history.

  --verify
      Verify SHA-256 checksums of applied migration files.

  --target VERSION
      Execute migrations up to and including a six-digit version.

  --help
      Display this help message.

Examples:
  node migrations/scripts/migrate.js

  node migrations/scripts/migrate.js --dry-run

  node migrations/scripts/migrate.js --status

  node migrations/scripts/migrate.js --verify

  node migrations/scripts/migrate.js --target 000005

Migration order:
  000001 = versions/000001_initial_schema.sql
  000002 = 001_create_users.sql
  000003 = 002_create_roles_permissions.sql
  ...
  000021 = 020_create_counselling_communication.sql

Required environment:
  DATABASE_URL=postgresql://user:password@host:5432/database

Optional environment:
  NODE_ENV=production
  APP_VERSION=3.2.2
  MIGRATION_EXECUTED_BY=deployment
  DATABASE_SSL=true
  DATABASE_SSL_REJECT_UNAUTHORIZED=true
  MIGRATION_DB_POOL_MAX=1
  MIGRATION_DB_CONNECTION_TIMEOUT_MS=10000
  MIGRATION_DEBUG=true
`);
}

// =============================================================================
// 23. MAIN MIGRATION WORKFLOW
// =============================================================================

async function main() {
  if (FLAGS.help) {
    showHelp();
    return;
  }

  info('Starting MedOrbits database migration runner.');

  info(
    'Environment:',
    NODE_ENV
  );

  const pool = createPool();

  let client;
  let lockAcquired = false;

  try {
    client = await pool.connect();

    await validateDatabaseConnection(client);

    await acquireMigrationLock(client);

    lockAcquired = true;

    const migrations = filterMigrations(
      await discoverMigrations()
    );

    info(
      `Discovered ${migrations.length} migration file(s).`
    );

    if (FLAGS.status) {
      await showStatus(client);
      return;
    }

    if (FLAGS.verify) {
      await ensureBootstrap(
        client,
        migrations
      );

      await verifyChecksums(
        client,
        migrations
      );

      return;
    }

    if (FLAGS.dryRun) {
      await ensureBootstrap(
        client,
        migrations
      );

      await runDryRun(
        client,
        migrations
      );

      return;
    }

    await ensureBootstrap(
      client,
      migrations
    );

    const results = [];

    for (const migration of migrations) {
      if (migration.isBootstrap) {
        const recorded = await getMigrationByVersion(
          client,
          migration.version
        );

        if (recorded?.migration_status === 'applied') {
          validateRecordedChecksum(
            migration,
            recorded
          );

          continue;
        }
      }

      const result = await executeMigration(
        client,
        migration
      );

      results.push(result);
    }

    const applied = results.filter(
      (item) => item.status === 'applied'
    );

    const skipped = results.filter(
      (item) => item.status === 'skipped'
    );

    console.log('');

    success('Migration process completed.');

    info(
      `Applied: ${applied.length} | Skipped: ${skipped.length}`
    );

    info(
      `Database migration target: ${migrations.at(-1)?.version || 'none'}`
    );
  } catch (err) {
    error(
      'Migration process failed.',
      err.message
    );

    if (err.version) {
      error(
        `Failed version: ${err.version}`,
        err.fileName || ''
      );
    }

    if (err.cause?.detail) {
      error(
        'Database detail:',
        err.cause.detail
      );
    }

    process.exitCode = 1;
  } finally {
    if (client && lockAcquired) {
      await releaseMigrationLock(client);
    }

    if (client) {
      client.release();
    }

    await pool.end();
  }
}

// =============================================================================
// 24. UNHANDLED ERROR PROTECTION
// =============================================================================

process.on('unhandledRejection', (reason) => {
  error(
    'Unhandled promise rejection.',
    reason instanceof Error
      ? reason.message
      : String(reason)
  );

  process.exitCode = 1;
});

process.on('uncaughtException', (err) => {
  error(
    'Uncaught exception.',
    err.message
  );

  process.exit(1);
});

// =============================================================================
// 25. EXECUTION
// =============================================================================

main().catch((err) => {
  error(
    'Fatal migration runner error.',
    err.message
  );

  process.exitCode = 1;
});
