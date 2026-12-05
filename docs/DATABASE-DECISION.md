# Database decision — PostgreSQL

PostgreSQL 14+ is the canonical MedOrbits database in this release. Reasons: the existing main server and serverless function package already depend on `pg`; API code uses PostgreSQL positional parameters; PostgreSQL provides transactions, JSONB, constraints and indexing needed for admissions, identity, audit and payments.

The old MySQL migrations and adapter have been moved under `database/legacy/` and are reference-only. Do not execute them. If a live MySQL database exists, this release does not migrate its data. A separately tested ETL, reconciliation and rollback plan is required before changing a production database.

`DATABASE_URL` is the only active database connection setting for the new API. Production TLS must be enabled and certificate validation must remain on. Migrations are manual, checksummed and protected by an advisory lock; they are not run automatically at startup.
