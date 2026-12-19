'use strict';

/**
 * MEDORBITS GLOBAL
 * File: database/migrations/001_initial.js
 * Version: 1.1.0
 * Database: MongoDB / Mongoose
 */

const mongoose = require('mongoose');
const logger = require('../../config/logger');

const migration = {
  name: '001_initial_migration',
  version: '1.1.0',
  description: 'Create initial database collection indexes',

  indexes: {
    users: [
      [{ email: 1 }, { unique: true, name: 'uq_users_email' }],
      [{ phone: 1 }, { name: 'idx_users_phone' }],
      [{ createdAt: -1 }, { name: 'idx_users_created_at' }],
      [{ status: 1 }, { name: 'idx_users_status' }],
    ],
    applications: [
      [{ userId: 1 }, { name: 'idx_applications_user_id' }],
      [{ status: 1 }, { name: 'idx_applications_status' }],
    ],
    payments: [
      [{ userId: 1 }, { name: 'idx_payments_user_id' }],
      [{ status: 1 }, { name: 'idx_payments_status' }],
    ],
    subscriptions: [
      [{ userId: 1 }, { name: 'idx_subscriptions_user_id' }],
      [{ status: 1 }, { name: 'idx_subscriptions_status' }],
    ],
  },

  async up() {
    const db = mongoose.connection.db;

    if (!db) {
      throw new Error('MongoDB connection is not initialized.');
    }

    try {
      const User = require('../../modules/auth/models');

      if (!User?.collection) {
        throw new Error('User model collection is unavailable.');
      }

      const collections = {
        users: User.collection,
      };

      const existing = await db
        .listCollections({}, { nameOnly: true })
        .toArray();

      const names = new Set(existing.map(item => item.name));

      for (const name of Object.keys(this.indexes)) {
        if (name !== 'users' && names.has(name)) {
          collections[name] = db.collection(name);
        }
      }

      for (const [name, indexes] of Object.entries(this.indexes)) {
        const collection = collections[name];

        if (!collection) {
          logger.info('Skipping missing collection', { collection: name });
          continue;
        }

        for (const [key, options] of indexes) {
          await collection.createIndex(key, options);
        }

        logger.info('Indexes created', { collection: name });
      }

      logger.info('Initial migration completed', {
        migration: this.name,
        version: this.version,
      });
    } catch (error) {
      logger.error('Initial migration failed', {
        migration: this.name,
        error: error.message,
      });

      throw error;
    }
  },

  async down() {
    const db = mongoose.connection.db;

    if (!db) {
      throw new Error('MongoDB connection is not initialized.');
    }

    try {
      const User = require('../../modules/auth/models');

      if (!User?.collection) {
        throw new Error('User model collection is unavailable.');
      }

      const collections = {
        users: User.collection,
      };

      const existing = await db
        .listCollections({}, { nameOnly: true })
        .toArray();

      const names = new Set(existing.map(item => item.name));

      for (const name of Object.keys(this.indexes)) {
        if (name !== 'users' && names.has(name)) {
          collections[name] = db.collection(name);
        }
      }

      for (const [name, indexes] of Object.entries(this.indexes)) {
        const collection = collections[name];

        if (!collection) continue;

        const existingIndexes = await collection.indexes();
        const indexNames = new Set(existingIndexes.map(index => index.name));

        for (const [, options] of indexes) {
          if (indexNames.has(options.name)) {
            await collection.dropIndex(options.name);
          }
        }

        logger.info('Migration indexes removed', { collection: name });
      }

      logger.info('Initial migration rolled back', {
        migration: this.name,
      });
    } catch (error) {
      logger.error('Initial migration rollback failed', {
        migration: this.name,
        error: error.message,
      });

      throw error;
    }
  },
};

module.exports = migration;
