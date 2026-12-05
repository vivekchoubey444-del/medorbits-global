# Canonical database: PostgreSQL

MedOrbits uses PostgreSQL 14+ as its canonical database. This choice matches the existing root/API `pg` dependencies and the serverless API's `$1` parameterized SQL. MySQL migrations and the old MySQL adapter are retained under `database/legacy/` for reference only; they are not part of the active migration path.

## Configure
Set `DATABASE_URL` in the API environment. In production, use the hosting provider's private connection URL and TLS. The API refuses to start in production without a database URL and session secret.

## Migrate
Run `npm --prefix api run db:migrate`. Migrations are tracked by filename and SHA-256 checksum, run under a PostgreSQL advisory lock, and are not executed automatically on application startup. Back up first.

## Configure purchasable services
Insert service catalogue rows using an administrative process after prices and terms have been approved. The API deliberately does not accept a price from the browser and the initial migration does not invent MedOrbits prices. Only active catalogue rows can be purchased.

## Existing MySQL data
Do not point this schema at a MySQL server. If an existing production MySQL database contains real data, export and migrate it using a separately tested migration plan, verify row counts and constraints, and keep a restorable backup. This archive does not silently convert production data.
