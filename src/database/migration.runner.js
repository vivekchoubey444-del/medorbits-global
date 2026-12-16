/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/database/migration.runner.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - Automated PostgreSQL migration execution.
 *   - Versioned SQL migration discovery.
 *   - Migration history tracking.
 *   - SHA-256 checksum verification.
 *   - Transaction-safe migration execution.
 *   - PostgreSQL advisory locking.
 *   - Migration status reporting.
 *
 * RUNTIME
 *   - Node.js >= 22
 *   - PostgreSQL
 *   - pg
 *
 * DEPENDENCY
 *   ./connection.utils.js
 *
 * MIGRATION DIRECTORY
 *   ./migrations/*.sql
 *
 * SECURITY
 *   - Backend only.
 *   - Never expose database credentials.
 *   - Never execute untrusted migration files.
 *   - Never modify previously applied migrations.
 * =============================================================================
 */

import {
  createHash,
} from 'node:crypto';

import {
  readFile,
  readdir,
} from 'node:fs/promises';

import path from 'node:path';

import {
  fileURLToPath,
} from 'node:url';

import {
  getDatabaseClient,
} from './connection.utils.js';

/* ---------------------------------------------------------------------------
 * Migration identity
 * ------------------------------------------------------------------------- */

export const MIGRATION_IDENTITY = Object.freeze({
  name: 'MedOrbits Global Migration Runner',
  version: '3.2.2',
  provider: 'PostgreSQL',
  format: 'SQL',
  checksumAlgorithm: 'sha256',
});

/* ---------------------------------------------------------------------------
 * Migration paths
 * ------------------------------------------------------------------------- */

const CURRENT_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url)
);

const CONFIGURED_MIGRATION_DIRECTORY =
  process.env.DB_MIGRATIONS_DIR?.trim();

export const MIGRATION_DIRECTORY = CONFIGURED_MIGRATION_DIRECTORY
  ? path.resolve(CONFIGURED_MIGRATION_DIRECTORY)
  : path.join(CURRENT_DIRECTORY, 'migrations');

/* ---------------------------------------------------------------------------
 * Migration configuration
 * ------------------------------------------------------------------------- */

export const MIGRATION_CONFIG = Object.freeze({
  directory: MIGRATION_DIRECTORY,

  extension: '.sql',

  tableName: 'schema_migrations',

  lockKey: Object.freeze({
    first: 1297044046,
    second: 1,
  }),

  lockTimeoutMilliseconds: 30000,

  statementTimeoutMilliseconds: 120000,

  transactionPerMigration: true,

  stopOnError: true,

  verifyChecksums: true,

  allowEmptyMigrations: false,

  requireSequentialVersions: true,

  filenamePattern: /^\d{3,}_[a-z0-9][a-z0-9_-]*\.sql$/,

  metadataSchema: 'public',
});

/* ---------------------------------------------------------------------------
 * Migration status definitions
 * ------------------------------------------------------------------------- */

export const MIGRATION_STATUS = Object.freeze({
  PENDING: 'pending',
  APPLIED: 'applied',
  FAILED: 'failed',
  CHANGED: 'changed',
  UNKNOWN: 'unknown',
});

/* ---------------------------------------------------------------------------
 * Migration errors
 * ------------------------------------------------------------------------- */

export class MigrationError extends Error {
  constructor(message, options = {}) {
    super(message, {
      cause: options.cause,
    });

    this.name = 'MigrationError';

    this.code = options.code || 'MIGRATION_ERROR';

    this.migration = options.migration || null;
  }
}

/* ---------------------------------------------------------------------------
 * Migration table identifier
 * ------------------------------------------------------------------------- */

const MIGRATION_TABLE = '"public"."schema_migrations"';

/* ---------------------------------------------------------------------------
 * Identifier and filename validation
 * ------------------------------------------------------------------------- */

const isValidMigrationFilename = (filename) =>
  typeof filename === 'string' &&
  MIGRATION_CONFIG.filenamePattern.test(filename);

const getMigrationVersion = (filename) =>
  filename.match(/^(\d+)_/)?.[1] ?? null;

const getMigrationName = (filename) =>
  filename.replace(/\.sql$/i, '');

const calculateChecksum = (content) =>
  createHash('sha256')
    .update(content, 'utf8')
    .digest('hex');

/* ---------------------------------------------------------------------------
 * Migration table creation
 * ------------------------------------------------------------------------- */

export const ensureMigrationTable = async (client) => {
  await client.query(`
    CREATE TABLE IF NOT EXISTS ${MIGRATION_TABLE} (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

      version VARCHAR(100) NOT NULL UNIQUE,

      name VARCHAR(255) NOT NULL,

      filename VARCHAR(255) NOT NULL UNIQUE,

      checksum CHAR(64) NOT NULL,

      execution_time_ms INTEGER NOT NULL DEFAULT 0,

      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

      CONSTRAINT schema_migrations_version_format
        CHECK (version ~ '^[0-9]+$'),

      CONSTRAINT schema_migrations_checksum_format
        CHECK (checksum ~ '^[a-f0-9]{64}$'),

      CONSTRAINT schema_migrations_execution_time
        CHECK (execution_time_ms >= 0)
    )
  `);
};

/* ---------------------------------------------------------------------------
 * Migration discovery
 * ------------------------------------------------------------------------- */

export const discoverMigrations = async () => {
  let files;

  try {
    files = await readdir(
      MIGRATION_DIRECTORY,
      { withFileTypes: true }
    );
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new MigrationError(
        `Migration directory does not exist: ${MIGRATION_DIRECTORY}`,
        {
          code: 'MIGRATION_DIRECTORY_NOT_FOUND',
          cause: error,
        }
      );
    }

    throw new MigrationError(
      'Unable to read migration directory.',
      {
        code: 'MIGRATION_DIRECTORY_READ_FAILED',
        cause: error,
      }
    );
  }

  const migrationFiles = files
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((filename) =>
      filename.toLowerCase().endsWith('.sql')
    );

  const invalidFiles = migrationFiles.filter(
    (filename) => !isValidMigrationFilename(filename)
  );

  if (invalidFiles.length > 0) {
    throw new MigrationError(
      `Invalid migration filenames: ${invalidFiles.join(', ')}`,
      {
        code: 'INVALID_MIGRATION_FILENAME',
      }
    );
  }

  const migrations = await Promise.all(
    migrationFiles.map(async (filename) => {
      const filePath = path.join(
        MIGRATION_DIRECTORY,
        filename
      );

      const content = await readFile(
        filePath,
        'utf8'
      );

      if (
        !MIGRATION_CONFIG.allowEmptyMigrations &&
        !content.trim()
      ) {
        throw new MigrationError(
          `Migration file is empty: ${filename}`,
          {
            code: 'EMPTY_MIGRATION',
            migration: filename,
          }
        );
      }

      return Object.freeze({
        version: getMigrationVersion(filename),
        name: getMigrationName(filename),
        filename,
        filePath,
        content,
        checksum: calculateChecksum(content),
      });
    })
  );

  migrations.sort((a, b) =>
    Number(a.version) - Number(b.version)
  );

  const versions = new Set();

  for (const migration of migrations) {
    if (versions.has(migration.version)) {
      throw new MigrationError(
        `Duplicate migration version: ${migration.version}`,
        {
          code: 'DUPLICATE_MIGRATION_VERSION',
          migration: migration.filename,
        }
      );
    }

    versions.add(migration.version);
  }

  if (MIGRATION_CONFIG.requireSequentialVersions) {
    for (let index = 1; index < migrations.length; index++) {
      const previous = Number(
        migrations[index - 1].version
      );

      const current = Number(
        migrations[index].version
      );

      if (current <= previous) {
        throw new MigrationError(
          'Migration versions must be strictly increasing.',
          {
            code: 'INVALID_MIGRATION_ORDER',
          }
        );
      }
    }
  }

  return Object.freeze(migrations);
};

/* ---------------------------------------------------------------------------
 * Migration history retrieval
 * ------------------------------------------------------------------------- */

export const getAppliedMigrations = async (client) => {
  const tableResult = await client.query(
    `SELECT to_regclass($1) AS table_name`,
    ['public.schema_migrations']
  );

  if (!tableResult.rows[0]?.table_name) {
    return [];
  }

  const result = await client.query(`
    SELECT
      version,
      name,
      filename,
      checksum,
      execution_time_ms,
      applied_at
    FROM ${MIGRATION_TABLE}
    ORDER BY version ASC
  `);

  return result.rows;
};

/* ---------------------------------------------------------------------------
 * Advisory lock
 * ------------------------------------------------------------------------- */

const acquireMigrationLock = async (client) => {
  const deadline =
    Date.now() +
    MIGRATION_CONFIG.lockTimeoutMilliseconds;

  while (Date.now() < deadline) {
    const result = await client.query(
      `
        SELECT pg_try_advisory_lock($1, $2) AS acquired
      `,
      [
        MIGRATION_CONFIG.lockKey.first,
        MIGRATION_CONFIG.lockKey.second,
      ]
    );

    if (result.rows[0]?.acquired === true) {
      return true;
    }

    await new Promise((resolve) =>
      setTimeout(resolve, 250)
    );
  }

  throw new MigrationError(
    'Timed out waiting for the PostgreSQL migration lock.',
    {
      code: 'MIGRATION_LOCK_TIMEOUT',
    }
  );
};

const releaseMigrationLock = async (client) => {
  const result = await client.query(
    `
      SELECT pg_advisory_unlock($1, $2) AS released
    `,
    [
      MIGRATION_CONFIG.lockKey.first,
      MIGRATION_CONFIG.lockKey.second,
    ]
  );

  if (result.rows[0]?.released !== true) {
    throw new MigrationError(
      'Unable to release the PostgreSQL migration lock.',
      {
        code: 'MIGRATION_LOCK_RELEASE_FAILED',
      }
    );
  }
};

/* ---------------------------------------------------------------------------
 * Migration checksum verification
 * ------------------------------------------------------------------------- */

export const verifyMigrationChecksums = (
  discovered,
  applied
) => {
  const errors = [];

  const appliedByFilename = new Map(
    applied.map((migration) => [
      migration.filename,
      migration,
    ])
  );

  for (const migration of discovered) {
    const previous = appliedByFilename.get(
      migration.filename
    );

    if (
      previous &&
      previous.checksum !== migration.checksum
    ) {
      errors.push({
        filename: migration.filename,
        version: migration.version,
        reason: 'Migration checksum has changed.',
      });
    }
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
  });
};

/* ---------------------------------------------------------------------------
 * Migration execution
 * ------------------------------------------------------------------------- */

export const executeMigration = async (
  client,
  migration
) => {
  const startedAt = Date.now();

  try {
    await client.query('BEGIN');

    await client.query(
      `SET LOCAL statement_timeout = $1`,
      [
        MIGRATION_CONFIG.statementTimeoutMilliseconds,
      ]
    );

    await client.query(migration.content);

    const executionTime = Math.max(
      0,
      Date.now() - startedAt
    );

    await client.query(
      `
        INSERT INTO ${MIGRATION_TABLE} (
          version,
          name,
          filename,
          checksum,
          execution_time_ms
        )
        VALUES ($1, $2, $3, $4, $5)
      `,
      [
        migration.version,
        migration.name,
        migration.filename,
        migration.checksum,
        executionTime,
      ]
    );

    await client.query('COMMIT');

    return Object.freeze({
      success: true,
      version: migration.version,
      name: migration.name,
      filename: migration.filename,
      executionTimeMilliseconds: executionTime,
      status: MIGRATION_STATUS.APPLIED,
    });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the original migration error.
    }

    throw new MigrationError(
      `Migration failed: ${migration.filename}`,
      {
        code: 'MIGRATION_EXECUTION_FAILED',
        migration: migration.filename,
        cause: error,
      }
    );
  }
};

/* ---------------------------------------------------------------------------
 * Migration planning
 * ------------------------------------------------------------------------- */

export const createMigrationPlan = (
  discovered,
  applied
) => {
  const appliedByFilename = new Map(
    applied.map((migration) => [
      migration.filename,
      migration,
    ])
  );

  const appliedVersions = new Set(
    applied.map((migration) => migration.version)
  );

  const pending = [];
  const completed = [];

  for (const migration of discovered) {
    const previous = appliedByFilename.get(
      migration.filename
    );

    if (previous) {
      if (previous.checksum !== migration.checksum) {
        throw new MigrationError(
          `Applied migration has been modified: ${migration.filename}`,
          {
            code: 'MIGRATION_CHECKSUM_MISMATCH',
            migration: migration.filename,
          }
        );
      }

      completed.push(migration);

      continue;
    }

    if (appliedVersions.has(migration.version)) {
      throw new MigrationError(
        `Applied migration version has a different filename: ${migration.version}`,
        {
          code: 'MIGRATION_VERSION_CONFLICT',
          migration: migration.filename,
        }
      );
    }

    pending.push(migration);
  }

  return Object.freeze({
    total: discovered.length,
    applied: completed.length,
    pending: pending.length,

    migrations: Object.freeze(
      pending.map((migration) => ({
        version: migration.version,
        name: migration.name,
        filename: migration.filename,
        status: MIGRATION_STATUS.PENDING,
      }))
    ),

    pendingMigrations: Object.freeze(pending),
  });
};

/* ---------------------------------------------------------------------------
 * Migration runner
 * ------------------------------------------------------------------------- */

export const runMigrations = async (options = {}) => {
  const dryRun = options.dryRun === true;

  const client = await getDatabaseClient();

  let lockAcquired = false;
  let destroyClient = false;

  try {
    await acquireMigrationLock(client);

    lockAcquired = true;

    await ensureMigrationTable(client);

    const discovered = await discoverMigrations();

    const applied = await getAppliedMigrations(client);

    if (MIGRATION_CONFIG.verifyChecksums) {
      const checksumResult =
        verifyMigrationChecksums(discovered, applied);

      if (!checksumResult.valid) {
        throw new MigrationError(
          `Migration checksum verification failed: ${
            checksumResult.errors
              .map((item) => item.filename)
              .join(', ')
          }`,
          {
            code: 'MIGRATION_CHECKSUM_MISMATCH',
          }
        );
      }
    }

    const plan = createMigrationPlan(
      discovered,
      applied
    );

    if (dryRun) {
      return Object.freeze({
        success: true,
        dryRun: true,
        total: plan.total,
        applied: plan.applied,
        pending: plan.pending,
        migrations: plan.migrations,
      });
    }

    const results = [];

    for (const migration of plan.pendingMigrations) {
      const result = await executeMigration(
        client,
        migration
      );

      results.push(result);
    }

    return Object.freeze({
      success: true,
      dryRun: false,
      total: plan.total,
      previouslyApplied: plan.applied,
      executed: results.length,
      migrations: Object.freeze(results),
      completedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (
      error.code === 'MIGRATION_LOCK_TIMEOUT' ||
      error.code === 'MIGRATION_LOCK_RELEASE_FAILED'
    ) {
      destroyClient = true;
    }

    throw error;
  } finally {
    if (lockAcquired) {
      try {
        await releaseMigrationLock(client);
      } catch (error) {
        destroyClient = true;

        console.error(
          '[MedOrbits Migration] Advisory lock release failed:',
          error.message
        );
      }
    }

    client.release(destroyClient);
  }
};

/* ---------------------------------------------------------------------------
 * Migration status
 * ------------------------------------------------------------------------- */

export const getMigrationStatus = async () => {
  const client = await getDatabaseClient();

  try {
    const discovered = await discoverMigrations();

    const applied = await getAppliedMigrations(client);

    const plan = createMigrationPlan(
      discovered,
      applied
    );

    return Object.freeze({
      success: true,

      total: discovered.length,

      applied: plan.applied,

      pending: plan.pending,

      status: plan.pending > 0
        ? MIGRATION_STATUS.PENDING
        : MIGRATION_STATUS.APPLIED,

      migrations: Object.freeze(
        discovered.map((migration) => {
          const previous = applied.find(
            (item) =>
              item.filename === migration.filename
          );

          return Object.freeze({
            version: migration.version,
            name: migration.name,
            filename: migration.filename,

            status: previous
              ? previous.checksum === migration.checksum
                ? MIGRATION_STATUS.APPLIED
                : MIGRATION_STATUS.CHANGED
              : MIGRATION_STATUS.PENDING,

            appliedAt: previous?.applied_at ?? null,

            executionTimeMilliseconds:
              previous?.execution_time_ms ?? null,
          });
        })
      ),
    });
  } finally {
    client.release();
  }
};

/* ---------------------------------------------------------------------------
 * Migration configuration validation
 * ------------------------------------------------------------------------- */

export const validateMigrationConfig = () => {
  const errors = [];
  const warnings = [];

  if (!MIGRATION_CONFIG.directory) {
    errors.push('Migration directory is not configured.');
  }

  if (
    MIGRATION_CONFIG.lockTimeoutMilliseconds <= 0
  ) {
    errors.push('Migration lock timeout must be positive.');
  }

  if (
    MIGRATION_CONFIG.statementTimeoutMilliseconds <= 0
  ) {
    errors.push('Migration statement timeout must be positive.');
  }

  if (
    MIGRATION_CONFIG.transactionPerMigration !== true
  ) {
    warnings.push(
      'Transactional migration execution is disabled.'
    );
  }

  if (
    MIGRATION_CONFIG.verifyChecksums !== true
  ) {
    warnings.push(
      'Migration checksum verification is disabled.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
    warnings: Object.freeze(warnings),
  });
};

/* ---------------------------------------------------------------------------
 * Migration service
 * ------------------------------------------------------------------------- */

export const migrationRunner = Object.freeze({
  discover: discoverMigrations,

  plan: createMigrationPlan,

  execute: executeMigration,

  run: runMigrations,

  status: getMigrationStatus,

  verifyChecksums: verifyMigrationChecksums,

  validate: validateMigrationConfig,
});

/* ---------------------------------------------------------------------------
 * Public exports
 * ------------------------------------------------------------------------- */

export default migrationRunner;
