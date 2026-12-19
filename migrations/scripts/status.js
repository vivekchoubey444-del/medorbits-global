'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /migrations/scripts/status.js
 * Version: 1.0.0
 *
 * PURPOSE
 *   - Display database migration status.
 *   - Compare migration files with database history.
 *   - Verify SHA-256 checksums.
 *   - Detect missing and modified migration files.
 *   - Identify migration sequence gaps.
 *   - Display rollback history.
 *   - Generate machine-readable JSON reports.
 *   - Provide migration health assessment.
 *
 * REQUIREMENTS
 *   - Node.js >= 20
 *   - PostgreSQL
 *   - pg npm package
 *   - DATABASE_URL environment variable
 *
 * VERSION MAPPING
 *   000001 = versions/000001_initial_schema.sql
 *   000002 = 001_create_users.sql
 *   ...
 *   000021 = 020_create_counselling_communication.sql
 *
 * COMMANDS
 *   node migrations/scripts/status.js
 *   node migrations/scripts/status.js --verify
 *   node migrations/scripts/status.js --json
 *   node migrations/scripts/status.js --failed
 *   node migrations/scripts/status.js --rolled-back
 *   node migrations/scripts/status.js --help
 *
 * =============================================================================
 */

import pg from 'pg';

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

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

const BOOTSTRAP_FILE = path.join(
  VERSIONS_DIR,
  '000001_initial_schema.sql'
);

// =============================================================================
// 2. ENVIRONMENT CONFIGURATION
// =============================================================================

const DATABASE_URL = process.env.DATABASE_URL;

const NODE_ENV = process.env.NODE_ENV || 'development';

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

const FLAGS = Object.freeze({
  verify: args.includes('--verify'),
  json: args.includes('--json'),
  failed: args.includes('--failed'),
  rolledBack: args.includes('--rolled-back'),
  pending: args.includes('--pending'),
  help: args.includes('--help') || args.includes('-h'),
});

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

function log(level, message) {
  const colorMap = {
    INFO: COLORS.blue,
    SUCCESS: COLORS.green,
    WARN: COLORS.yellow,
    ERROR: COLORS.red,
  };

  const color = colorMap[level] || COLORS.reset;

  console.log(
    `${color}[MEDORBITS:STATUS] [${new Date().toISOString()}] [${level}]${COLORS.reset} ${message}`
  );
}

const info = (message) => log('INFO', message);
const success = (message) => log('SUCCESS', message);
const warn = (message) => log('WARN', message);
const error = (message) => log('ERROR', message);

// =============================================================================
// 5. ERROR CLASS
// =============================================================================

class StatusError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'StatusError';
    this.code = options.code || 'STATUS_ERROR';
  }
}

// =============================================================================
// 6. DATABASE CONNECTION
// =============================================================================

function createPool() {
  if (!DATABASE_URL) {
    throw new StatusError(
      'DATABASE_URL environment variable is missing.',
      {
        code: 'DATABASE_URL_MISSING',
      }
    );
  }

  return new Pool({
    connectionString: DATABASE_URL,
    max: 1,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: 10000,
    application_name: 'medorbits-migration-status',
    ssl: DATABASE_SSL
      ? {
          rejectUnauthorized: DATABASE_SSL_REJECT_UNAUTHORIZED,
        }
      : undefined,
  });
}

// =============================================================================
// 7. CHECKSUM UTILITIES
// =============================================================================

function calculateChecksum(content) {
  return crypto
    .createHash('sha256')
    .update(content)
    .digest('hex');
}

async function readFileChecksum(filePath) {
  const content = await fs.readFile(filePath);

  return calculateChecksum(content);
}

// =============================================================================
// 8. FILE SYSTEM UTILITIES
// =============================================================================

async function directoryExists(directory) {
  try {
    const stat = await fs.stat(directory);

    return stat.isDirectory();
  } catch {
    return false;
  }
}

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);

    return stat.isFile();
  } catch {
    return false;
  }
}

// =============================================================================
// 9. DISCOVER BOOTSTRAP
// =============================================================================

async function discoverBootstrap() {
  if (!(await fileExists(BOOTSTRAP_FILE))) {
    return {
      version: '000001',
      fileName: '000001_initial_schema.sql',
      migrationName: 'initial_schema',
      filePath: BOOTSTRAP_FILE,
      checksum: null,
      exists: false,
      isBootstrap: true,
    };
  }

  return {
    version: '000001',
    fileName: '000001_initial_schema.sql',
    migrationName: 'initial_schema',
    filePath: BOOTSTRAP_FILE,
    checksum: await readFileChecksum(BOOTSTRAP_FILE),
    exists: true,
    isBootstrap: true,
  };
}

// =============================================================================
// 10. DISCOVER ROOT MIGRATIONS
// =============================================================================

async function discoverRootMigrations() {
  const entries = await fs.readdir(
    MIGRATIONS_DIR,
    { withFileTypes: true }
  );

  const candidates = entries
    .filter((entry) => entry.isFile())
    .filter((entry) => /^\d{3}_.+\.sql$/i.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  const migrations = [];

  for (const entry of candidates) {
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

    migrations.push({
      version,
      originalNumber,
      migrationName: match[2],
      fileName: entry.name,
      filePath,
      checksum: await readFileChecksum(filePath),
      exists: true,
      isBootstrap: false,
    });
  }

  return migrations;
}

// =============================================================================
// 11. DISCOVER COMPLETE MIGRATION INVENTORY
// =============================================================================

async function discoverMigrations() {
  const bootstrap = await discoverBootstrap();

  const rootMigrations = await discoverRootMigrations();

  const migrations = [
    bootstrap,
    ...rootMigrations,
  ];

  const seen = new Set();

  for (const migration of migrations) {
    if (seen.has(migration.version)) {
      throw new StatusError(
        `Duplicate migration version: ${migration.version}`
      );
    }

    seen.add(migration.version);
  }

  const root = migrations.filter(
    (migration) => !migration.isBootstrap
  );

  const sequenceGaps = [];

  for (let index = 0; index < root.length; index += 1) {
    const expected = index + 1;

    const actual = root[index].originalNumber;

    if (actual !== expected) {
      sequenceGaps.push({
        expected: String(expected).padStart(3, '0'),
        actual: String(actual).padStart(3, '0'),
        fileName: root[index].fileName,
      });
    }
  }

  return {
    migrations,
    sequenceGaps,
  };
}

// =============================================================================
// 12. DATABASE INFORMATION
// =============================================================================

async function getDatabaseInformation(client) {
  const result = await client.query(`
    SELECT
      current_database() AS database_name,
      current_user AS database_user,
      current_setting('server_version') AS postgres_version,
      current_setting('server_version_num')::INTEGER AS version_number,
      NOW() AS checked_at;
  `);

  return result.rows[0];
}

// =============================================================================
// 13. CHECK HISTORY TABLE
// =============================================================================

async function getHistoryTableStatus(client) {
  const result = await client.query(`
    SELECT
      TO_REGCLASS('public.schema_migrations') AS history_table,
      TO_REGCLASS('public.schema_migration_lock') AS lock_table,
      TO_REGCLASS('public.schema_migration_settings') AS settings_table;
  `);

  return {
    historyExists: Boolean(result.rows[0].history_table),
    lockExists: Boolean(result.rows[0].lock_table),
    settingsExists: Boolean(result.rows[0].settings_table),
  };
}

// =============================================================================
// 14. READ MIGRATION HISTORY
// =============================================================================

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
      database_version,
      rollback_file_path,
      rollback_checksum_sha256,
      error_code,
      error_message,
      created_at,
      updated_at
    FROM public.schema_migrations
    ORDER BY version ASC;
  `);

  return result.rows;
}

// =============================================================================
// 15. ROLLBACK FILE CHECK
// =============================================================================

async function checkRollbackFile(migration) {
  if (migration.isBootstrap) {
    return {
      available: false,
      fileName: null,
      reason: 'Bootstrap migration is protected.',
    };
  }

  const rollbackFileName =
    `${migration.version}_${migration.fileName
      .replace(/^\d{3}_/i, '')
      .replace(/\.sql$/i, '.down.sql')}`;

  const rollbackPath = path.join(
    ROLLBACK_DIR,
    rollbackFileName
  );

  const exists = await fileExists(rollbackPath);

  return {
    available: exists,
    fileName: rollbackFileName,
    filePath: rollbackPath,
    reason: exists ? null : 'Rollback file not found.',
  };
}

// =============================================================================
// 16. BUILD MIGRATION REPORT
// =============================================================================

async function buildMigrationReport(client) {
  const database = await getDatabaseInformation(client);

  const historyStatus = await getHistoryTableStatus(client);

  const inventory = await discoverMigrations();

  const migrations = inventory.migrations;

  if (!historyStatus.historyExists) {
    return {
      generatedAt: new Date().toISOString(),
      environment: NODE_ENV,
      database,
      historyStatus,
      summary: {
        totalFiles: migrations.length,
        applied: 0,
        pending: migrations.length,
        failed: 0,
        rolledBack: 0,
        checksumMismatches: 0,
        missingFiles: 0,
        sequenceGaps: inventory.sequenceGaps.length,
        health: 'not_initialized',
      },
      migrations: migrations.map((migration) => ({
        ...migration,
        status: 'not_recorded',
        rollback: null,
      })),
      sequenceGaps: inventory.sequenceGaps,
      warnings: [
        'Migration history table is not initialized.',
      ],
    };
  }

  const history = await getMigrationHistory(client);

  const historyMap = new Map(
    history.map((item) => [
      item.version,
      item,
    ])
  );

  const migrationReport = [];

  let applied = 0;
  let pending = 0;
  let failed = 0;
  let rolledBack = 0;
  let checksumMismatches = 0;
  let missingFiles = 0;

  const warnings = [];

  for (const migration of migrations) {
    const recorded = historyMap.get(
      migration.version
    );

    let status = 'pending';
    let checksumValid = null;

    if (!migration.exists) {
      status = 'missing_file';
      missingFiles += 1;
    } else if (!recorded) {
      status = 'pending';
      pending += 1;
    } else {
      status = recorded.migration_status;

      if (recorded.checksum_sha256 !== migration.checksum) {
        checksumValid = false;
        checksumMismatches += 1;

        warnings.push(
          `Checksum mismatch: ${migration.fileName}`
        );
      } else {
        checksumValid = true;
      }

      switch (status) {
        case 'applied':
          applied += 1;
          break;

        case 'failed':
          failed += 1;
          break;

        case 'rolled_back':
          rolledBack += 1;
          break;

        case 'running':
          warnings.push(
            `Migration left in running state: ${migration.version}`
          );
          break;

        case 'pending':
          pending += 1;
          break;

        case 'skipped':
          warnings.push(
            `Migration marked skipped: ${migration.version}`
          );
          break;

        default:
          warnings.push(
            `Unknown migration status: ${migration.version}`
          );
      }
    }

    const rollback = await checkRollbackFile(
      migration
    );

    migrationReport.push({
      version: migration.version,
      originalNumber: migration.originalNumber ?? null,
      migrationName: migration.migrationName,
      fileName: migration.fileName,
      filePath: migration.filePath,
      exists: migration.exists,
      checksum: migration.checksum,
      checksumValid,
      status,
      isBootstrap: migration.isBootstrap,
      executionStartedAt:
        recorded?.execution_started_at || null,
      executionFinishedAt:
        recorded?.execution_finished_at || null,
      executionDurationMs:
        recorded?.execution_duration_ms ?? null,
      executedBy:
        recorded?.executed_by || null,
      rollback: recorded?.migration_status === 'applied'
        ? rollback
        : null,
      errorCode:
        recorded?.error_code || null,
      errorMessage:
        recorded?.error_message || null,
    });
  }

  // Detect database history entries without corresponding files.
  for (const recorded of history) {
    const exists = migrations.some(
      (migration) => migration.version === recorded.version
    );

    if (!exists) {
      warnings.push(
        `History record has no matching migration file: ${recorded.version}`
      );
    }
  }

  // Detect migrations recorded after an unapplied earlier version.
  let encounteredPending = false;

  for (const migration of migrationReport) {
    if (
      migration.status === 'pending' ||
      migration.status === 'missing_file'
    ) {
      encounteredPending = true;
      continue;
    }

    if (
      encounteredPending &&
      migration.status === 'applied'
    ) {
      warnings.push(
        `Out-of-order migration detected: ${migration.version}`
      );
    }
  }

  if (inventory.sequenceGaps.length > 0) {
    warnings.push(
      'One or more root migration sequence gaps were detected.'
    );
  }

  const historyWithoutFile = history.filter(
    (recorded) =>
      !migrations.some(
        (migration) => migration.version === recorded.version
      )
  );

  const inconsistentHistory = historyWithoutFile.length > 0;

  const hasRunning = migrationReport.some(
    (migration) => migration.status === 'running'
  );

  const hasSkipped = migrationReport.some(
    (migration) => migration.status === 'skipped'
  );

  const health =
    checksumMismatches > 0 ||
    missingFiles > 0 ||
    failed > 0 ||
    hasRunning ||
    inconsistentHistory ||
    inventory.sequenceGaps.length > 0
      ? 'attention_required'
      : hasSkipped || pending > 0 || rolledBack > 0
        ? 'warning'
        : 'healthy';

  return {
    generatedAt: new Date().toISOString(),
    environment: NODE_ENV,
    database,
    historyStatus,
    summary: {
      totalFiles: migrations.length,
      historyRecords: history.length,
      applied,
      pending,
      failed,
      rolledBack,
      checksumMismatches,
      missingFiles,
      sequenceGaps: inventory.sequenceGaps.length,
      orphanedHistoryRecords: historyWithoutFile.length,
      health,
    },
    migrations: migrationReport,
    sequenceGaps: inventory.sequenceGaps,
    orphanedHistoryRecords: historyWithoutFile.map(
      (record) => ({
        version: record.version,
        fileName: record.file_name,
        status: record.migration_status,
      })
    ),
    warnings,
  };
}

// =============================================================================
// 17. HUMAN-READABLE REPORT
// =============================================================================

function printHeader() {
  console.log('');
  console.log('============================================================');
  console.log(' MEDORBITS GLOBAL - DATABASE MIGRATION STATUS');
  console.log('============================================================');
  console.log('');
}

function printDatabase(database) {
  console.log('DATABASE INFORMATION');
  console.log('------------------------------------------------------------');

  console.log(`Database       : ${database.database_name}`);
  console.log(`Database user  : ${database.database_user}`);
  console.log(`PostgreSQL     : ${database.postgres_version}`);
  console.log(`Checked at     : ${database.checked_at}`);

  console.log('');
}

function printSummary(summary) {
  console.log('MIGRATION SUMMARY');
  console.log('------------------------------------------------------------');

  console.log(`Migration files       : ${summary.totalFiles}`);
  console.log(`History records       : ${summary.historyRecords ?? 0}`);
  console.log(`Applied               : ${summary.applied}`);
  console.log(`Pending               : ${summary.pending}`);
  console.log(`Failed                : ${summary.failed}`);
  console.log(`Rolled back           : ${summary.rolledBack}`);
  console.log(`Checksum mismatches   : ${summary.checksumMismatches}`);
  console.log(`Missing files         : ${summary.missingFiles}`);
  console.log(`Sequence gaps         : ${summary.sequenceGaps}`);
  console.log(`Orphaned history      : ${summary.orphanedHistoryRecords ?? 0}`);
  console.log(`Health                : ${summary.health}`);

  console.log('');
}

function printMigrationTable(migrations) {
  console.log('MIGRATION INVENTORY');
  console.log('------------------------------------------------------------');

  console.log(
    'VERSION  | STATUS       | CHECKSUM | DURATION | MIGRATION'
  );

  console.log(
    '---------|--------------|----------|----------|--------------------------------'
  );

  for (const migration of migrations) {
    const checksum = migration.checksumValid === null
      ? '-'
      : migration.checksumValid
        ? 'VALID'
        : 'INVALID';

    const duration =
      migration.executionDurationMs === null
        ? '-'
        : `${migration.executionDurationMs}ms`;

    console.log(
      `${migration.version} | ${migration.status.padEnd(12)} | ${checksum.padEnd(8)} | ${String(duration).padEnd(8)} | ${migration.fileName}`
    );
  }

  console.log('');
}

function printRollbackAvailability(migrations) {
  const applied = migrations.filter(
    (migration) => migration.status === 'applied'
  );

  if (!applied.length) {
    return;
  }

  console.log('ROLLBACK AVAILABILITY');
  console.log('------------------------------------------------------------');

  for (const migration of applied) {
    if (migration.isBootstrap) {
      console.log(
        `${migration.version} | PROTECTED | ${migration.fileName}`
      );

      continue;
    }

    const available = migration.rollback?.available;

    console.log(
      `${migration.version} | ${available ? 'AVAILABLE' : 'MISSING'} | ${migration.rollback?.fileName || migration.fileName}`
    );
  }

  console.log('');
}

function printWarnings(warnings) {
  if (!warnings.length) {
    success('No migration integrity warnings detected.');
    return;
  }

  console.log('WARNINGS');
  console.log('------------------------------------------------------------');

  for (const warning of warnings) {
    warn(warning);
  }

  console.log('');
}

function printReport(report) {
  printHeader();

  printDatabase(report.database);

  printSummary(report.summary);

  printMigrationTable(report.migrations);

  printRollbackAvailability(report.migrations);

  if (report.sequenceGaps.length) {
    console.log('SEQUENCE GAPS');
    console.log('------------------------------------------------------------');

    for (const gap of report.sequenceGaps) {
      warn(
        `Expected ${gap.expected}, found ${gap.actual}: ${gap.fileName}`
      );
    }

    console.log('');
  }

  printWarnings(report.warnings);

  console.log('============================================================');
  console.log(' END OF MIGRATION STATUS REPORT');
  console.log('============================================================');
  console.log('');
}

// =============================================================================
// 18. FILTERED REPORTS
// =============================================================================

function filterReport(report) {
  if (FLAGS.failed) {
    return report.migrations.filter(
      (migration) => migration.status === 'failed'
    );
  }

  if (FLAGS.rolledBack) {
    return report.migrations.filter(
      (migration) => migration.status === 'rolled_back'
    );
  }

  if (FLAGS.pending) {
    return report.migrations.filter(
      (migration) => migration.status === 'pending'
    );
  }

  return report.migrations;
}

function printFilteredReport(items, label) {
  console.log('');
  console.log(label);
  console.log('------------------------------------------------------------');

  if (!items.length) {
    success('No matching migrations found.');
    return;
  }

  for (const item of items) {
    console.log(
      `${item.version} | ${item.status} | ${item.fileName}`
    );

    if (item.errorMessage) {
      error(item.errorMessage);
    }
  }

  console.log('');
}

// =============================================================================
// 19. JSON REPORT
// =============================================================================

function printJsonReport(report) {
  console.log(
    JSON.stringify(report, null, 2)
  );
}

// =============================================================================
// 20. HELP
// =============================================================================

function showHelp() {
  console.log(`
MEDORBITS GLOBAL - MIGRATION STATUS

Usage:
  node migrations/scripts/status.js [options]

Options:

  --verify
      Verify checksums and return a nonzero exit code
      when integrity problems are detected.

  --json
      Print machine-readable JSON.

  --failed
      Show only failed migrations.

  --rolled-back
      Show only rolled-back migrations.

  --pending
      Show only pending migrations.

  --help
      Display this help.

Examples:

  node migrations/scripts/status.js

  node migrations/scripts/status.js --verify

  node migrations/scripts/status.js --json

  node migrations/scripts/status.js --failed

  node migrations/scripts/status.js --rolled-back

  node migrations/scripts/status.js --pending

Required environment:

  DATABASE_URL=postgresql://USERNAME:PASSWORD@HOST:5432/DATABASE_NAME

Optional environment:

  NODE_ENV=production
  DATABASE_SSL=true
  DATABASE_SSL_REJECT_UNAUTHORIZED=true
  MIGRATION_DB_CONNECTION_TIMEOUT_MS=10000
`);
}

// =============================================================================
// 21. MAIN
// =============================================================================

async function main() {
  if (FLAGS.help) {
    showHelp();
    return;
  }

  const pool = createPool();

  let client;

  try {
    client = await pool.connect();

    const database = await getDatabaseInformation(client);

    if (database.version_number < 120000) {
      throw new StatusError(
        'PostgreSQL 12 or newer is required.'
      );
    }

    const report = await buildMigrationReport(client);

    report.database = database;

    if (FLAGS.json) {
      printJsonReport(report);
    } else if (
      FLAGS.failed ||
      FLAGS.rolledBack ||
      FLAGS.pending
    ) {
      const items = filterReport(report);

      printFilteredReport(
        items,
        FLAGS.failed
          ? 'FAILED MIGRATIONS'
          : FLAGS.rolledBack
            ? 'ROLLED-BACK MIGRATIONS'
            : 'PENDING MIGRATIONS'
      );
    } else {
      printReport(report);
    }

    if (FLAGS.verify) {
      const integrityFailure =
        report.summary.checksumMismatches > 0 ||
        report.summary.missingFiles > 0 ||
        report.summary.sequenceGaps > 0 ||
        report.summary.orphanedHistoryRecords > 0 ||
        report.summary.failed > 0;

      if (integrityFailure) {
        error(
          'Migration integrity verification failed.'
        );

        process.exitCode = 1;
      } else {
        success(
          'Migration integrity verification passed.'
        );
      }
    }
  } catch (err) {
    error(
      'Unable to generate migration status.',
      err.message
    );

    process.exitCode = 1;
  } finally {
    if (client) {
      client.release();
    }

    await pool.end();
  }
}

// =============================================================================
// 22. PROCESS ERROR HANDLING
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
// 23. EXECUTION
// =============================================================================

main().catch((err) => {
  error(
    'Fatal migration status error.',
    err.message
  );

  process.exitCode = 1;
});
