/**
 * Initial Database Migration
 * Creates indexes and default data
 */

const mongoose = require('mongoose');
const logger = require('../../config/logger');

const migration = {
  name: '001_initial_migration',
  version: '1.0.0',
  description: 'Create initial database indexes and collections',

  async up() {
    try {
      // Create indexes
      const User = require('../../modules/auth/models');
      
      await User.collection.createIndex({ email: 1 }, { unique: true });
      await User.collection.createIndex({ phone: 1 });
      await User.collection.createIndex({ createdAt: -1 });
      await User.collection.createIndex({ status: 1 });
      
      logger.info('Created User collection indexes');

      // Create other collection indexes if they exist
      const collections = await mongoose.connection.db.listCollections().toArray();
      const collectionNames = collections.map(c => c.name);

      if (collectionNames.includes('applications')) {
        const db = mongoose.connection.db;
        await db.collection('applications').createIndex({ userId: 1 });
        await db.collection('applications').createIndex({ status: 1 });
        logger.info('Created Applications collection indexes');
      }

      if (collectionNames.includes('payments')) {
        const db = mongoose.connection.db;
        await db.collection('payments').createIndex({ userId: 1 });
        await db.collection('payments').createIndex({ status: 1 });
        logger.info('Created Payments collection indexes');
      }

      if (collectionNames.includes('subscriptions')) {
        const db = mongoose.connection.db;
        await db.collection('subscriptions').createIndex({ userId: 1 });
        await db.collection('subscriptions').createIndex({ status: 1 });
        logger.info('Created Subscriptions collection indexes');
      }

    } catch (error) {
      logger.error('Migration up failed', { error: error.message });
      throw error;
    }
  },

  async down() {
    try {
      const User = require('../../modules/auth/models');
      await User.collection.dropAllIndexes();
      logger.info('Dropped all indexes');
    } catch (error) {
      logger.error('Migration down failed', { error: error.message });
      throw error;
    }
  },
};

module.exports = migration;
