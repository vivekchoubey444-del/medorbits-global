'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: database/migrations/manager.js
 * Version: 1.0.0
 * Database: MongoDB / Mongoose
 *
 * Features:
 *   - Ordered migration execution
 *   - Migration history tracking
 *   - Pending migration detection
 *   - Rollback support
 *   - Migration status reporting
 *   - Failure handling
 * =============================================================================
 */

const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const logger = require('../../config/logger');

const MIGRATIONS_DIR = __dirname;
const HISTORY_COLLECTION = 'database_migrations';

const migrationFiles = () =>
  fs.readdirSync(MIGRATIONS_DIR)
    .filter(file => /^\d+_[a-z0-9_-]+\.js$/i.test(file))
    .filter(file => file !== path.basename(__filename))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

const getDatabase = () => {
  const db = mongoose.connection.db;

  if (!db) {
    throw new Error('MongoDB connection is not initialized.');
  }

  return db;
};

const getHistory = () =>
  getDatabase().collection(HISTORY_COLLECTION);

const loadMigration = file => {
  const migration = require(path.join(MIGRATIONS_DIR, file));

  if (
    !migration ||
    typeof migration.up !== 'function' ||
    typeof migration.down !== 'function'
  ) {
    throw new Error(`Invalid migration module: ${file}`);
  }

  return migration;
};

const initialize = async () => {
  const history = await getHistory();

  await history.createIndex(
    { name: 1 },
    { unique: true, name: 'uq_migration_name' }
  );

  await history.createIndex(
    { appliedAt: -1 },
    { name: 'idx_migration_applied_at' }
  );

  return history;
};

const getApplied = async () => {
  const history = await getHistory();

  return history.find({})
    .sort({ name: 1 })
    .toArray();
};

const getStatus = async () => {
  await initialize();

  const files = migrationFiles();
  const applied = await getApplied();

  const appliedNames = new Set(applied.map(item => item.name));

  return {
    total: files.length,
    applied: applied.length,
    pending: files.length - applied.length,
    migrations: files.map(file => ({
      file,
      name: file.replace(/\.js$/i, ''),
      status: appliedNames.has(file.replace(/\.js$/i, ''))
        ? 'applied'
        : 'pending',
    })),
  };
};

const up = async () => {
  await initialize();

  const history = await getHistory();
  const files = migrationFiles();
  const applied = await getApplied();

  const appliedNames = new Set(applied.map(item => item.name));

  const pending = files.filter(
    file => !appliedNames.has(file.replace(/\.js$/i, ''))
  );

  const results = [];

  for (const file of pending) {
    const migration = loadMigration(file);
    const name = migration.name || file.replace(/\.js$/i, '');

    if (appliedNames.has(name)) continue;

    logger.info('Running database migration', {
      file,
      name,
      version: migration.version,
    });

    try {
      await migration.up();

      await history.insertOne({
        name,
        file,
        version: migration.version || null,
        description: migration.description || '',
        appliedAt: new Date(),
      });

      appliedNames.add(name);
      results.push({ name, status: 'applied' });
    } catch (error) {
      logger.error('Database migration failed', {
        file,
        name,
        error: error.message,
      });

      results.push({
        name,
        status: 'failed',
        error: error.message,
      });

      throw error;
    }
  }

  logger.info('Database migrations completed', {
    applied: results.length,
  });

  return results;
};

const down = async (steps = 1) => {
  if (!Number.isInteger(steps) || steps < 1) {
    throw new Error('Rollback steps must be a positive integer.');
  }

  await initialize();

  const history = await getHistory();

  const applied = await history.find({})
    .sort({ appliedAt: -1, _id: -1 })
    .limit(steps)
    .toArray();

  const results = [];

  for (const record of applied) {
    const file = record.file;

    if (!file || !migrationFiles().includes(file)) {
      throw new Error(`Migration file unavailable: ${record.name}`);
    }

    const migration = loadMigration(file);

    logger.info('Rolling back database migration', {
      name: record.name,
      file,
    });

    try {
      await migration.down();

      await history.deleteOne({ _id: record._id });

      results.push({
        name: record.name,
        status: 'rolled_back',
      });
    } catch (error) {
      logger.error('Migration rollback failed', {
        name: record.name,
        error: error.message,
      });

      results.push({
        name: record.name,
        status: 'failed',
        error: error.message,
      });

      throw error;
    }
  }

  return results;
};

const reset = async () => {
  const status = await getStatus();

  if (status.applied === 0) {
    return [];
  }

  return down(status.applied);
};

module.exports = {
  initialize,
  getStatus,
  getApplied,
  up,
  down,
  reset,
};
