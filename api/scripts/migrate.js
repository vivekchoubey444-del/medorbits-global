
'use strict';

require('dotenv').config({
  path: require('node:path').resolve(__dirname, '../.env'),
});

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { getPool, closePool } = require('../services/database');

const ROOT = path.resolve(__dirname, '../../database/postgresql/migrations');

const LOCK_KEY_1 = 74123;
const LOCK_KEY_2 = 31001;

const MIGRATION_PATTERN = /^(\d+)_([a-z0-9_-]+)\.sql$/i;

function getMigrationFiles() {
  if (!fs.existsSync(ROOT)) {
    throw new Error(`Migration directory does not exist: ${ROOT}`);
  }

  const directoryStat = fs.lstatSync(ROOT);

  if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
    throw new Error('Migration path must be a real directory.');
  }

  const files = fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((entry) => MIGRATION_PATTERN.test(entry.name))
    .map((entry) => {
      const match = entry.name.match(MIGRATION_PATTERN);
      const filePath = path.join(ROOT, entry.name);
      const stat = fs.lstatSync(filePath);

      if (!entry.isFile() || stat.isSymbolicLink() || !stat.isFile()) {
        throw new Error(`Migration must be a regular, non-symlink file: ${entry.name}`);
      }

      return {
        filename: entry.name,
        version: BigInt(match[1]),
        filePath,
      };
    });

  files.sort((a, b) => {
    if (a.version < b.version) return -1;
    if (a.version > b.version) return 1;
    return a.filename.localeCompare(b.filename);
  });

  const versions = new Map();

  for (const file of files) {
    const versionKey = file.version.toString();

    if (versions.has(versionKey)) {
      throw new Error(
        `Duplicate migration version ${versionKey}: ${versions.get(versionKey)} and ${file.filename}`,
      );
    }

    versions.set(versionKey, file.filename);
  }

  return files;
}

function readMigration(file) {
  const realRoot = fs.realpathSync(ROOT);
  const realFile = fs.realpathSync(file.filePath);
  const relative = path.relative(realRoot, realFile);

  if (
    relative.startsWith('..') ||
    path.isAbsolute(relative) ||
    realFile === realRoot
  ) {
    throw new Error(`Migration file is outside the migration directory: ${file.filename}`);
  }

  const stat = fs.lstatSync(file.filePath);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(`Unsafe migration file: ${file.filename}`);
  }

  const sql = fs.readFileSync(file.filePath, 'utf8');

  if (!sql.trim()) {
    throw new Error(`Migration file is empty: ${file.filename}`);
  }

  return sql;
}

async function ensureMigrationTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      checksum CHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function applyMigration(client, file) {
  const sql = readMigration(file);

  const checksum = crypto
    .createHash('sha256')
    .update(sql, 'utf8')
    .digest('hex');

  const existing = await client.query(
    `SELECT checksum
     FROM schema_migrations
     WHERE filename = $1`,
    [file.filename],
  );

  if (existing.rowCount > 0) {
    const storedChecksum = existing.rows[0].checksum.trim();

    if (storedChecksum !== checksum) {
      throw new Error(
        `Applied migration checksum changed: ${file.filename}. ` +
        'Do not modify an already-applied migration.',
      );
    }

    console.log(`[MIGRATION] Skipped: ${file.filename}`);
    return;
  }

  await client.query('BEGIN');

  try {
    // Migration SQL must not contain its own BEGIN, COMMIT or ROLLBACK.
    // PostgreSQL migrations are executed within this transaction.
    await client.query(sql);

    await client.query(
      `INSERT INTO schema_migrations (filename, checksum)
       VALUES ($1, $2)`,
      [file.filename, checksum],
    );

    await client.query('COMMIT');

    console.log(`[MIGRATION] Applied: ${file.filename}`);
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('[MIGRATION] Rollback failed:', rollbackError.message);
    }

    throw error;
  }
}

async function main() {
  let pool;
  let client;
  let lockAcquired = false;

  try {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is not configured.');
    }

    const files = getMigrationFiles();

    console.log(`[MIGRATION] Found ${files.length} migration file(s).`);

    pool = getPool();
    client = await pool.connect();

    await client.query(
      'SELECT pg_advisory_lock($1, $2)',
      [LOCK_KEY_1, LOCK_KEY_2],
    );

    lockAcquired = true;

    console.log('[MIGRATION] Database lock acquired.');

    await ensureMigrationTable(client);

    for (const file of files) {
      await applyMigration(client, file);
    }

    console.log('[MIGRATION] All migrations completed successfully.');
  } finally {
    if (client) {
      if (lockAcquired) {
        try {
          await client.query(
            'SELECT pg_advisory_unlock($1, $2)',
            [LOCK_KEY_1, LOCK_KEY_2],
          );

          console.log('[MIGRATION] Database lock released.');
        } catch (error) {
          console.error('[MIGRATION] Could not release advisory lock:', error.message);
        }
      }

      client.release();
    }

    if (pool) {
      await closePool();
    }
  }
}

main().catch((error) => {
  console.error('[MIGRATION] FAILED:', error.message);
  process.exitCode = 1;
});
