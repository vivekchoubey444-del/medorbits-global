'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /migrations/scripts/rollback.js
 * Version: 1.0.0
 *
 * PURPOSE
 *   - Safely reverse previously applied PostgreSQL migrations.
 *   - Execute explicit rollback SQL files.
 *   - Roll back migrations in descending version order.
 *   - Verify original migration checksums.
 *   - Maintain schema_migrations history.
 *   - Prevent concurrent migration operations.
 *   - Require explicit confirmation for destructive operations.
 *
 * REQUIREMENTS
 *   - Node.js >= 20
 *   - PostgreSQL
 *   - pg npm package
 *   - DATABASE_URL
 *
 * ROLLBACK FILE CONVENTION
 *
 *   migrations/
 *     rollback/
 *       000002_001_create_users.down.sql
 *       000003_002_create_roles_permissions.down.sql
 *       000004_003_backfill_user_roles.down.sql
 *
 * VERSION MAPPING
 *   000001 = versions/000001_initial_schema.sql
 *   000002 = 001_create_users.sql
 *   ...
 *   000021 = 020_create_counselling_communication.sql
 *
 * SAFETY
 *   - Bootstrap migration 000001 cannot be rolled back here.
 *   - A rollback SQL file is mandatory.
 *   - No automatic DROP TABLE generation.
 *   - Original migration checksums must match.
 *   - Rollback SQL executes inside a managed transaction.
 *   - Rollback SQL files MUST NOT contain BEGIN or COMMIT.
 *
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

const VERSIONS_DIR = path.join(
  MIGRATIONS_DIR,
  'versions'
);

const ROLLBACK_DIR = path.join(
  MIGRATIONS_DIR,
  'rollback'
);

const HISTORY_TABLE = 'public.schema_migrations';

const ADVISORY_LOCK_ID = 7342019;

const BOOTSTRAP_VERSION = '000001';

// =============================================================================
// 2. ENVIRONMENT
// =============================================================================

const DATABASE_URL = process.env.DATABASE_URL;

const NODE_ENV = process.env.NODE_ENV || 'development';

const APPLICATION_VERSION =
  process.env.APP_VERSION ||
  process.env.npm_package_version ||
  'unknown';

const EXECUTED_BY =
  process.env.MIGRATION_EXECUTED_BY ||
  process.env.USER ||
  process.env.USERNAME ||
  'medorbits-rollback-runner';

const DATABASE_SSL = process.env.DATABASE_SSL === 'true';

const DATABASE_SSL_REJECT_UNAUTHORIZED =
  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false';

const CONNECTION_TIMEOUT_MS = Number.parseInt(
  process.env.MIGRATION_DB_CONNECTION_TIMEOUT_MS || '10000',
  10
);

// =============================================================================
// 3. CLI ARGUMENTS
// =============================================================================

const args = process.argv.slice(2);

function hasFlag(flag) {
  return args.includes(flag);
}

function getArgument(name) {
  const index = args.indexOf(name);

  if (index < 0) {
    return null;
  }

  return args[index + 1] || null;
}

const FLAGS = Object.freeze({
  dryRun: hasFlag('--dry-run'),
  confirm: hasFlag('--confirm'),
  status: hasFlag('--status'),
  help: hasFlag('--help') || hasFlag('-h'),
});

const TARGET_VERSION = getArgument('--target');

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

function log(level, message, details = '') {
  const colorMap = {
    INFO: COLORS.blue,
    SUCCESS: COLORS.green,
    WARN: COLORS.yellow,
    ERROR: COLORS.red,
    DEBUG: COLORS.gray,
  };

  const color = colorMap[level] || COLORS.reset;

  console.log(
    `${color}[MEDORBITS:ROLLBACK] [${new Date().toISOString()}] [${level}]${COLORS.reset} ${message}`,
    details
  );
}

const info = (message, details) => log('INFO', message, details);
const success = (message, details) => log('SUCCESS', message, details);
const warn = (message, details) => log('WARN', message, details);
const error = (message, details) => log('ERROR', message, details);

function debug(message, details) {
  if (process.env.MIGRATION_DEBUG === 'true') {
    log('DEBUG', message, details);
  }
}

// =============================================================================
// 5. ERROR CLASS
// =============================================================================

class RollbackError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'RollbackError';
    this.code = options.code || 'ROLLBACK_ERROR';
    this.version = options.version || null;
    this.fileName = options.fileName || null;
  }
}

// =============================================================================
// 6. DATABASE POOL
// =============================================================================

function createPool() {
  if (!DATABASE_URL) {
    throw new RollbackError(
      'DATABASE_URL environment variable is required.',
      {
        code: 'DATABASE_URL_MISSING',
      }
    );
  }

  const ssl = DATABASE_SSL
    ? {
        rejectUnauthorized: DATABASE_SSL_REJECT_UNAUTHORIZED,
      }
    : undefined;

  return new Pool({
    connectionString: DATABASE_URL,
    max: 1,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: 10000,
    application_name: 'medorbits-rollback-runner',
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

async function readFile(filePath) {
  try {
    const content = await fs.readFile(filePath);

    return {
      content,
      sql: content.toString('utf8'),
      checksum: calculateChecksum(content),
    };
  } catch (err) {
    throw new RollbackError(
      `Unable to read file: ${filePath}`,
      {
        code: 'FILE_READ_ERROR',
        cause: err,
      }
    );
  }
}

// =============================================================================
// 8. MIGRATION FILE DISCOVERY
// =============================================================================

async function discoverMigrationFiles() {
  const entries = await fs.readdir(
    MIGRATIONS_DIR,
    { withFileTypes: true }
  );

  const files = entries
    .filter((entry) => entry.isFile())
    .filter((entry) => /^\d{3}_.+\.sql$/i.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  const migrations = [];

  for (const entry of files) {
    const match = entry.name.match(
      /^(\d{3})_(.+)\.sql$/i
    );

    const originalNumber = Number(match[1]);

    const version = String(
      originalNumber + 1
    ).padStart(6, '0');

    const filePath = path.join(
      MIGRATIONS_DIR,
      entry.name
    );

    const file = await readFile(filePath);

    migrations.push({
      version,
      originalNumber,
      migrationName: match[2],
      fileName: entry.name,
      filePath,
      checksum: file.checksum,
    });
  }

  return migrations;
}

// =============================================================================
// 9. BOOTSTRAP DISCOVERY
// =============================================================================

async function discoverBootstrap() {
  const fileName = '000001_initial_schema.sql';

  const filePath = path.join(
    VERSIONS_DIR,
    fileName
  );

  const file = await readFile(filePath);

  return {
    version: BOOTSTRAP_VERSION,
    migrationName: 'initial_schema',
    fileName,
    filePath,
    checksum: file.checksum,
    isBootstrap: true,
  };
}

// =============================================================================
// 10. DATABASE CONNECTION VALIDATION
// =============================================================================

async function validateDatabase(client) {
  const result = await client.query(`
    SELECT
      current_database() AS database_name,
      current_setting('server_version') AS postgres_version,
      current_setting('server_version_num')::INTEGER AS version_number;
  `);

  const database = result.rows[0];

  if (database.version_number < 120000) {
    throw new RollbackError(
      'PostgreSQL 12 or newer is required.'
    );
  }

  success(
    `Connected to PostgreSQL ${database.postgres_version}`,
    `Database: ${database.database_name}`
  );

  return database;
}

// =============================================================================
// 11. MIGRATION HISTORY VALIDATION
// =============================================================================

async function assertHistoryTable(client) {
  const result = await client.query(`
    SELECT TO_REGCLASS(
      'public.schema_migrations'
    ) AS history_table;
  `);

  if (!result.rows[0]?.history_table) {
    throw new RollbackError(
      'Migration history table does not exist. Run the migration bootstrap first.',
      {
        code: 'HISTORY_TABLE_MISSING',
      }
    );
  }
}

// =============================================================================
// 12. ADVISORY LOCK
// =============================================================================

async function acquireLock(client) {
  const result = await client.query(
    `
      SELECT pg_try_advisory_lock($1::BIGINT) AS acquired;
    `,
    [ADVISORY_LOCK_ID]
  );

  if (!result.rows[0]?.acquired) {
    throw new RollbackError(
      'Another migration or rollback process holds the database advisory lock.',
      {
        code: 'ADVISORY_LOCK_UNAVAILABLE',
      }
    );
  }

  success('Database advisory lock acquired.');
}

async function releaseLock(client) {
  try {
    const result = await client.query(
      `
        SELECT pg_advisory_unlock($1::BIGINT) AS released;
      `,
      [ADVISORY_LOCK_ID]
    );

    if (result.rows[0]?.released) {
      success('Database advisory lock released.');
    }
  } catch (err) {
    error(
      'Unable to release advisory lock.',
      err.message
    );
  }
}

// =============================================================================
// 13. MIGRATION HISTORY
// =============================================================================

async function getAppliedMigrations(client) {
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
      executed_by
    FROM public.schema_migrations
    ORDER BY version DESC;
  `);

  return result.rows;
}

async function getMigration(client, version) {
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

// =============================================================================
// 14. ORIGINAL MIGRATION CHECKSUM VALIDATION
// =============================================================================

function validateOriginalChecksum(migration, recorded) {
  if (!recorded) {
    throw new RollbackError(
      `Migration ${migration.version} is missing from migration history.`,
      {
        code: 'MIGRATION_HISTORY_MISSING',
        version: migration.version,
      }
    );
  }

  if (recorded.checksum_sha256 !== migration.checksum) {
    throw new RollbackError(
      `Original migration checksum mismatch: ${migration.fileName}`,
      {
        code: 'ORIGINAL_CHECKSUM_MISMATCH',
        version: migration.version,
        fileName: migration.fileName,
      }
    );
  }

  if (recorded.migration_status !== 'applied') {
    throw new RollbackError(
      `Migration ${migration.version} is not in applied state.`,
      {
        code: 'MIGRATION_NOT_APPLIED',
        version: migration.version,
      }
    );
  }
}

// =============================================================================
// 15. ROLLBACK FILE DISCOVERY
// =============================================================================

async function discoverRollbackFile(migration) {
  const rollbackFileName =
    `${migration.version}_${migration.fileName.replace(/^\d{3}_/i, '').replace(/\.sql$/i, '.down.sql')}`;

  const rollbackPath = path.join(
    ROLLBACK_DIR,
    rollbackFileName
  );

  const file = await readFile(rollbackPath);

  return {
    fileName: rollbackFileName,
    filePath: rollbackPath,
    relativePath: path.relative(
      MIGRATIONS_DIR,
      rollbackPath
    ),
    sql: file.sql,
    checksum: file.checksum,
  };
}

// =============================================================================
// 16. ROLLBACK SQL VALIDATION
// =============================================================================

function validateRollbackSql(rollback) {
  const sql = rollback.sql;

  if (!sql.trim()) {
    throw new RollbackError(
      `Rollback file is empty: ${rollback.fileName}`
    );
  }

  /*
   * Rollback files execute inside a transaction controlled by this runner.
   * Explicit transaction commands would break transaction ownership.
   */

  const transactionPattern =
    /^\s*(BEGIN|START\s+TRANSACTION|COMMIT|END|ROLLBACK|SAVEPOINT|RELEASE\s+SAVEPOINT)\b/im;

  if (transactionPattern.test(sql)) {
    throw new RollbackError(
      `Rollback file contains transaction-control statements: ${rollback.fileName}. Remove BEGIN/COMMIT/ROLLBACK commands.`,
      {
        code: 'ROLLBACK_TRANSACTION_CONTROL_FOUND',
        fileName: rollback.fileName,
      }
    );
  }

  /*
   * Reject common psql-only meta commands because pg executes SQL directly.
   */

  if (/^\s*\\(i|ir|include|include_relative|connect|c)\b/im.test(sql)) {
    throw new RollbackError(
      `Rollback file contains unsupported psql meta-commands: ${rollback.fileName}`
    );
  }
}

// =============================================================================
// 17. ROLLBACK TARGET SELECTION
// =============================================================================

function validateTargetVersion(version) {
  if (!version || !/^\d{6}$/.test(version)) {
    throw new RollbackError(
      'Provide a valid six-digit rollback target using --target VERSION.'
    );
  }

  if (version === BOOTSTRAP_VERSION) {
    throw new RollbackError(
      'The migration infrastructure bootstrap 000001 cannot be rolled back using this runner.'
    );
  }
}

function selectRollbackTargets(applied, targetVersion) {
  validateTargetVersion(targetVersion);

  const targetExists = applied.some(
    (migration) => migration.version === targetVersion
  );

  if (!targetExists) {
    throw new RollbackError(
      `Target migration ${targetVersion} is not recorded as applied.`
    );
  }

  const targets = applied.filter(
    (migration) =>
      migration.version >= targetVersion &&
      migration.migration_status === 'applied' &&
      migration.version !== BOOTSTRAP_VERSION
  );

  return targets.sort(
    (a, b) => b.version.localeCompare(a.version)
  );
}

// =============================================================================
// 18. ROLLBACK FILE MAPPING
// =============================================================================

async function buildRollbackPlan(client, migrations, targetVersion) {
  const applied = await getAppliedMigrations(client);

  const appliedMap = new Map(
    applied.map((migration) => [
      migration.version,
      migration,
    ])
  );

  const targets = selectRollbackTargets(
    applied,
    targetVersion
  );

  const migrationMap = new Map(
    migrations.map((migration) => [
      migration.version,
      migration,
    ])
  );

  const plan = [];

  for (const recorded of targets) {
    const original = migrationMap.get(recorded.version);

    if (!original) {
      throw new RollbackError(
        `Original migration file is missing for version ${recorded.version}.`
      );
    }

    validateOriginalChecksum(
      original,
      recorded
    );

    const rollback = await discoverRollbackFile(
      original
    );

    validateRollbackSql(rollback);

    plan.push({
      version: original.version,
      migrationName: original.migrationName,
      originalFileName: original.fileName,
      originalChecksum: original.checksum,
      rollbackFileName: rollback.fileName,
      rollbackFilePath: rollback.filePath,
      rollbackRelativePath: rollback.relativePath,
      rollbackChecksum: rollback.checksum,
      rollbackSql: rollback.sql,
      recorded: appliedMap.get(original.version),
    });
  }

  return plan;
}

// =============================================================================
// 19. DRY RUN
// =============================================================================

function printRollbackPlan(plan) {
  console.log('');

  console.log(
    'VERSION  | ORIGINAL MIGRATION | ROLLBACK FILE'
  );

  console.log(
    '---------|--------------------|----------------------------------------'
  );

  for (const item of plan) {
    console.log(
      `${item.version} | ${item.originalFileName} | ${item.rollbackFileName}`
    );
  }

  console.log('');
}

async function runDryRun(plan) {
  warn('DRY RUN: No database schema changes will be executed.');

  printRollbackPlan(plan);

  success(
    `Rollback preview complete. ${plan.length} migration(s) selected.`
  );
}

// =============================================================================
// 20. ROLLBACK EXECUTION
// =============================================================================

async function executeRollback(client, migration) {
  const started = performance.now();

  info(
    `Rolling back ${migration.version}`,
    migration.originalFileName
  );

  await client.query('BEGIN');

  try {
    /*
     * The rollback SQL is executed inside this transaction.
     * Rollback files must not contain their own transaction commands.
     */

    await client.query(migration.rollbackSql);

    const duration = Math.max(
      0,
      Math.round(performance.now() - started)
    );

    await client.query(
      `
        UPDATE public.schema_migrations
        SET
          migration_status = 'rolled_back',
          execution_finished_at = NOW(),
          execution_duration_ms = $2,
          rollback_file_path = $3,
          rollback_checksum_sha256 = $4,
          error_code = NULL,
          error_message = NULL,
          error_detail = NULL,
          error_hint = NULL,
          metadata = metadata || $5::JSONB,
          updated_at = NOW()
        WHERE version = $1
          AND migration_status = 'applied';
      `,
      [
        migration.version,
        duration,
        migration.rollbackRelativePath,
        migration.rollbackChecksum,
        JSON.stringify({
          rollback_runner: 'medorbits-rollback',
          rollback_executed_by: EXECUTED_BY,
          rollback_application_version: APPLICATION_VERSION,
          rollback_executed_at: new Date().toISOString(),
        }),
      ]
    );

    await client.query('COMMIT');

    success(
      `Rollback ${migration.version} completed.`,
      `${migration.rollbackFileName} (${duration} ms)`
    );

    return {
      version: migration.version,
      status: 'rolled_back',
      duration,
    };
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      error(
        'Failed to abort rollback transaction.',
        rollbackError.message
      );
    }

    error(
      `Rollback ${migration.version} failed.`,
      err.message
    );

    /*
     * The schema_migrations row remains applied because its status update
     * was part of the transaction that was rolled back.
     */

    throw new RollbackError(
      `Rollback failed for ${migration.version}: ${err.message}`,
      {
        code: 'ROLLBACK_EXECUTION_FAILED',
        version: migration.version,
        fileName: migration.rollbackFileName,
        cause: err,
      }
    );
  }
}

// =============================================================================
// 21. ROLLBACK STATUS
// =============================================================================

async function showRollbackStatus(client) {
  await assertHistoryTable(client);

  const result = await client.query(`
    SELECT
      version,
      migration_name,
      file_name,
      migration_status,
      rollback_file_path,
      rollback_checksum_sha256,
      execution_finished_at,
      execution_duration_ms,
      error_code,
      error_message
    FROM public.schema_migrations
    ORDER BY version DESC;
  `);

  if (!result.rows.length) {
    info('No migration history records found.');
    return;
  }

  console.log('');

  console.log(
    'VERSION  | STATUS       | MIGRATION'
  );

  console.log(
    '---------|--------------|----------------------------------------'
  );

  for (const row of result.rows) {
    console.log(
      `${row.version} | ${row.migration_status.padEnd(12)} | ${row.file_name}`
    );
  }

  console.log('');

  const rolledBack = result.rows.filter(
    (row) => row.migration_status === 'rolled_back'
  ).length;

  info(`Rolled-back migrations: ${rolledBack}`);
}

// =============================================================================
// 22. HELP
// =============================================================================

function showHelp() {
  console.log(`
MEDORBITS GLOBAL - DATABASE ROLLBACK RUNNER

Usage:
  node migrations/scripts/rollback.js [options]

Commands:

  --target VERSION
      Roll back the specified migration and every later applied migration.

  --dry-run
      Preview the rollback plan without executing SQL.

  --confirm
      Explicitly authorize rollback execution.

  --status
      Show migration and rollback history.

  --help
      Display this help.

Examples:

  Preview:
  node migrations/scripts/rollback.js --target 000021 --dry-run

  Execute:
  node migrations/scripts/rollback.js --target 000021 --confirm

  Roll back multiple migrations:
  node migrations/scripts/rollback.js --target 000018 --confirm

  Show status:
  node migrations/scripts/rollback.js --status

Rollback file convention:

  migrations/rollback/000002_001_create_users.down.sql
  migrations/rollback/000003_002_create_roles_permissions.down.sql
  migrations/rollback/000004_003_backfill_user_roles.down.sql

Safety:

  - Bootstrap version 000001 cannot be rolled back.
  - Rollback SQL files are mandatory.
  - Original migration checksums are verified.
  - Rollback SQL executes in a managed transaction.
  - No automatic DROP TABLE statements are generated.
  - Execution requires --confirm.

Required environment:

  DATABASE_URL=postgresql://USERNAME:PASSWORD@HOST:5432/DATABASE_NAME
`);
}

// =============================================================================
// 23. MAIN
// =============================================================================

async function main() {
  if (FLAGS.help) {
    showHelp();
    return;
  }

  const pool = createPool();

  let client;
  let lockAcquired = false;

  try {
    client = await pool.connect();

    await validateDatabase(client);

    await acquireLock(client);

    lockAcquired = true;

    await assertHistoryTable(client);

    if (FLAGS.status) {
      await showRollbackStatus(client);
      return;
    }

    if (!TARGET_VERSION) {
      throw new RollbackError(
        'A rollback target is required. Use --target VERSION.'
      );
    }

    validateTargetVersion(TARGET_VERSION);

    const bootstrap = await discoverBootstrap();

    const migrations = await discoverMigrationFiles();

    const completeMigrationList = [
      bootstrap,
      ...migrations,
    ];

    const plan = await buildRollbackPlan(
      client,
      completeMigrationList,
      TARGET_VERSION
    );

    if (!plan.length) {
      info('No applied migrations require rollback.');
      return;
    }

    info(
      `Selected ${plan.length} migration(s) for rollback.`
    );

    printRollbackPlan(plan);

    if (FLAGS.dryRun) {
      await runDryRun(plan);
      return;
    }

    if (!FLAGS.confirm) {
      throw new RollbackError(
        'Rollback execution requires explicit --confirm. Use --dry-run to preview first.',
        {
          code: 'ROLLBACK_CONFIRMATION_REQUIRED',
        }
      );
    }

    if (NODE_ENV === 'production') {
      warn(
        'PRODUCTION DATABASE: rollback is a destructive operation.'
      );

      warn(
        'Ensure a verified database backup and recovery plan exist.'
      );

      if (process.env.ALLOW_PRODUCTION_ROLLBACK !== 'true') {
        throw new RollbackError(
          'Production rollback is disabled. Set ALLOW_PRODUCTION_ROLLBACK=true only after reviewing the rollback plan and backup.',
          {
            code: 'PRODUCTION_ROLLBACK_DISABLED',
          }
        );
      }
    }

    const results = [];

    for (const migration of plan) {
      const current = await getMigration(
        client,
        migration.version
      );

      if (!current || current.migration_status !== 'applied') {
        throw new RollbackError(
          `Migration ${migration.version} is no longer in applied state. Stopping rollback.`
        );
      }

      if (
        current.checksum_sha256 !==
        migration.originalChecksum
      ) {
        throw new RollbackError(
          `Migration checksum changed before rollback: ${migration.version}`
        );
      }

      const result = await executeRollback(
        client,
        migration
      );

      results.push(result);
    }

    console.log('');

    success('Rollback process completed.');

    info(
      `Successfully rolled back ${results.length} migration(s).`
    );

    info(
      `Lowest rolled-back version: ${results.at(-1)?.version || 'none'}`
    );
  } catch (err) {
    error(
      'Rollback process failed.',
      err.message
    );

    if (err.version) {
      error(
        `Affected version: ${err.version}`,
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
      await releaseLock(client);
    }

    if (client) {
      client.release();
    }

    await pool.end();
  }
}

// =============================================================================
// 24. PROCESS ERROR HANDLING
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
    'Fatal rollback runner error.',
    err.message
  );

  process.exitCode = 1;
});
