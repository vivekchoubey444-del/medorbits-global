/**
 * Database Migration System
 * Manages schema versioning and updates
 */

const mongoose = require('mongoose');
const logger = require('../../config/logger');

// Migration history schema
const migrationSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  version: { type: String, required: true },
  description: String,
  executedAt: { type: Date, default: Date.now },
  duration: Number,
  status: { type: String, enum: ['pending', 'completed', 'failed'], default: 'completed' },
  error: String,
});

const Migration = mongoose.model('Migration', migrationSchema);

class MigrationManager {
  constructor() {
    this.migrations = [];
  }

  register(migration) {
    this.migrations.push(migration);
  }

  async run() {
    logger.info('Starting database migrations');
    
    for (const migration of this.migrations) {
      try {
        const exists = await Migration.findOne({ name: migration.name });
        
        if (exists) {
          logger.info(`Migration already executed: ${migration.name}`);
          continue;
        }

        logger.info(`Running migration: ${migration.name}`);
        const startTime = Date.now();

        await migration.up();

        const duration = Date.now() - startTime;
        await Migration.create({
          name: migration.name,
          version: migration.version,
          description: migration.description,
          duration,
          status: 'completed',
        });

        logger.info(`Migration completed: ${migration.name} (${duration}ms)`);
      } catch (error) {
        logger.error(`Migration failed: ${migration.name}`, { error: error.message });
        
        await Migration.create({
          name: migration.name,
          version: migration.version,
          description: migration.description,
          status: 'failed',
          error: error.message,
        });

        throw error;
      }
    }

    logger.info('Database migrations completed');
  }

  async rollback() {
    logger.warn('Starting database rollback');
    
    for (const migration of [...this.migrations].reverse()) {
      try {
        const executed = await Migration.findOne({ name: migration.name });
        
        if (!executed) {
          logger.info(`Migration not executed, skipping rollback: ${migration.name}`);
          continue;
        }

        logger.info(`Rolling back migration: ${migration.name}`);
        await migration.down?.();
        await Migration.deleteOne({ name: migration.name });
        logger.info(`Rollback completed: ${migration.name}`);
      } catch (error) {
        logger.error(`Rollback failed: ${migration.name}`, { error: error.message });
        throw error;
      }
    }

    logger.info('Database rollback completed');
  }

  async status() {
    const migrations = await Migration.find();
    return {
      total: this.migrations.length,
      executed: migrations.length,
      pending: this.migrations.length - migrations.length,
      migrations,
    };
  }
}

module.exports = { MigrationManager, Migration };
