'use strict';

/**
 * MEDORBITS GLOBAL
 * File: database/migrations/001_initial.js
 * Version: 2.1.0
 * Database: PostgreSQL 14+
 * Driver: pg
 *
 * Canonical schema contract:
 *   - Internal primary keys: BIGINT identity
 *   - Public identifiers: UUID where defined
 *   - Relations: public schema
 *
 * Runner contract:
 *   await migration.up(client)
 *   await migration.down(client)
 *
 * The migration runner owns transaction handling and passes a connected
 * pg.Client. Core tables are created by the reviewed SQL schema migrations.
 */

const REQUIRED_COLUMNS = {
  users: ['id', 'public_id', 'name', 'email', 'status', 'created_at'],
  applications: [
    'id', 'public_id', 'application_number', 'user_id', 'course_id',
    'college_id', 'status', 'reviewed_by', 'created_at',
  ],
  documents: ['id', 'user_id', 'application_id', 'status', 'created_at'],
  employers: ['id', 'user_id', 'company_name', 'verification_status', 'is_active'],
  jobs: [
    'id', 'public_id', 'employer_id', 'title', 'employment_type',
    'workplace_type', 'status', 'application_deadline', 'published_at',
  ],
  payments: ['id', 'user_id', 'amount_minor', 'status', 'created_at'],
  subscriptions: ['id', 'user_id', 'amount_minor', 'status', 'created_at'],
  audit_logs: [
    'id', 'actor_user_id', 'action', 'resource_type',
    'resource_id', 'outcome', 'created_at',
  ],
};

const INDEXES = [
  {
    name: 'mo_m001_payments_user_status_created_idx',
    sql: `CREATE INDEX IF NOT EXISTS mo_m001_payments_user_status_created_idx
          ON public.payments (user_id, status, created_at DESC)`,
  },
];

async function validateSchema(client) {
  if (!client || typeof client.query !== 'function') {
    throw new TypeError('Migration requires a connected pg.Client.');
  }

  for (const [table, columns] of Object.entries(REQUIRED_COLUMNS)) {
    const relation = await client.query(
      'SELECT to_regclass($1) AS relation',
      [`public.${table}`],
    );

    if (!relation.rows[0]?.relation) {
      throw new Error(`Required relation public.${table} does not exist.`);
    }

    const result = await client.query(
      `SELECT column_name
         FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = $1`,
      [table],
    );

    const available = new Set(result.rows.map(row => row.column_name));
    const missing = columns.filter(column => !available.has(column));

    if (missing.length) {
      throw new Error(
        `Schema mismatch in public.${table}; missing columns: ${missing.join(', ')}`,
      );
    }
  }
}

module.exports = {
  name: '001_initial_postgresql_reporting_indexes',
  version: '2.1.0',
  description: 'Validate the canonical BIGINT PostgreSQL schema and add a reporting index',

  async up(client) {
    await validateSchema(client);
    for (const index of INDEXES) await client.query(index.sql);
  },

  async down(client) {
    if (!client || typeof client.query !== 'function') {
      throw new TypeError('Migration requires a connected pg.Client.');
    }
    for (const index of [...INDEXES].reverse()) {
      await client.query(`DROP INDEX IF EXISTS public.${index.name}`);
    }
  },
};
