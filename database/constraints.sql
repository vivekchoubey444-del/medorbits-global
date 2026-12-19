'use strict';

/**
 * MEDORBITS GLOBAL
 * File: database/constraints.sql
 *
 * NOTE:
 * MongoDB does not execute SQL constraints.
 * This file is a MongoDB validation reference expressed as JavaScript.
 * Apply through the MongoDB shell (mongosh).
 */

const dbName = 'medorbits_dev';
const target = db.getSiblingDB(dbName);

// USERS
target.runCommand({
  collMod: 'users',
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['email', 'passwordHash'],
      properties: {
        email: {
          bsonType: 'string',
          minLength: 3,
          maxLength: 255
        },
        passwordHash: {
          bsonType: 'string',
          minLength: 1
        },
        status: {
          bsonType: 'string',
          enum: ['active', 'inactive', 'suspended', 'pending_verification', 'deleted']
        },
        createdAt: {
          bsonType: 'date'
        }
      }
    }
  },
  validationLevel: 'strict',
  validationAction: 'error'
});

// APPLICATIONS
target.runCommand({
  collMod: 'applications',
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'status'],
      properties: {
        userId: {
          bsonType: ['objectId', 'string']
        },
        status: {
          bsonType: 'string',
          enum: [
            'draft',
            'submitted',
            'under_review',
            'approved',
            'rejected',
            'withdrawn'
          ]
        },
        createdAt: {
          bsonType: 'date'
        }
      }
    }
  },
  validationLevel: 'strict',
  validationAction: 'error'
});

// PAYMENTS
target.runCommand({
  collMod: 'payments',
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'amount', 'currency', 'status'],
      properties: {
        userId: {
          bsonType: ['objectId', 'string']
        },
        amount: {
          bsonType: ['int', 'long', 'double', 'decimal'],
          minimum: 0.01
        },
        currency: {
          bsonType: 'string',
          pattern: '^[A-Z]{3}$'
        },
        status: {
          bsonType: 'string',
          enum: [
            'pending',
            'processing',
            'successful',
            'failed',
            'cancelled',
            'refunded'
          ]
        }
      }
    }
  },
  validationLevel: 'strict',
  validationAction: 'error'
});

// SUBSCRIPTIONS
target.runCommand({
  collMod: 'subscriptions',
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'status'],
      properties: {
        userId: {
          bsonType: ['objectId', 'string']
        },
        status: {
          bsonType: 'string',
          enum: [
            'pending',
            'active',
            'paused',
            'cancelled',
            'expired'
          ]
        },
        startDate: {
          bsonType: 'date'
        },
        endDate: {
          bsonType: 'date'
        }
      }
    }
  },
  validationLevel: 'strict',
  validationAction: 'error'
});

// JOBS
target.runCommand({
  collMod: 'jobs',
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['title', 'status'],
      properties: {
        title: {
          bsonType: 'string',
          minLength: 2,
          maxLength: 200
        },
        status: {
          bsonType: 'string',
          enum: [
            'draft',
            'published',
            'paused',
            'closed',
            'archived'
          ]
        }
      }
    }
  },
  validationLevel: 'strict',
  validationAction: 'error'
});

print('MedOrbits MongoDB validation rules applied.');
