# MedOrbits Database Migrations

**Directory:** `database/migrations/`  
**Version:** 2.1.0  
**Database:** PostgreSQL 14+  
**Driver:** Node.js `pg`  
**Schema:** `public`

## 1. Purpose

This directory contains version-controlled PostgreSQL migrations.
PostgreSQL is the authoritative relational database for MedOrbits Global.

MongoDB and Mongoose are not supported by this migration directory.

## 2. Migration contract

`001_initial.js` exports:
- `name`
- `version`
- `description`
- `up(client)`
- `down(client)`

The runner must pass a connected `pg.Client`, not a `Pool`. The migration
runner owns transaction handling and migration tracking.

## 3. Canonical schema

The selected baseline is the consolidated PostgreSQL `medorbits-schema.sql`.
It uses `BIGINT` identity primary keys and UUID `public_id` values where
defined. Tables are unqualified in the schema file and therefore reside in
`public` under the standard search path.

## 4. Behavior

The migration validates required tables and columns and creates one
migration-owned reporting index on payments. It does not create core tables.

## 5. Rollback

The `down` function removes only the index owned by this migration. It does
not drop tables or application data.

## 6. Deployment

- Apply the core schema first.
- Use a dedicated migration database role.
- Run through the repository's migration runner.
- Stop deployment on failure.
- Back up production before schema changes.
- Record migration version and checksum in the migration tracking system.

## 7. Compatibility

The former Mongoose implementation (`mongoose.connection`, `collection`,
`createIndex`) is incompatible. Use the `pg` driver and a connected
PostgreSQL client.
