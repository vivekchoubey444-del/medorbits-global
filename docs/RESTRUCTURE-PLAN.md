# MedOrbits restructuring record

## Keep
Existing public pages, account pages, admin pages, education/career content, design assets, domain services, tests, deployment templates and GitHub workflows are retained unless explicitly identified as legacy below.

## Changed
- Root `.env` removed from release archive; sanitized `.env.example` added.
- Empty root lockfile removed; regenerate using npm.
- `api/middleware/` corrected to `api/middleware/`.
- API bootstrap now mounts health, auth and payment routes; legacy domain routes are disabled by default until individually validated.
- API now has a dedicated PostgreSQL connection pool, auth/session service, email verification, password reset and Razorpay integration foundation.
- PostgreSQL is the only active database. MySQL migrations and adapter references are isolated under `database/legacy/`.
- API migrations are checksummed, applied in filename order and protected by a PostgreSQL advisory lock; application startup does not run migrations.
- Root `server.js` is now a website gateway only. It serves explicitly allowlisted page directories and proxies same-origin `/api/*` requests to `api/app.js`.
- Existing account login, registration, email verification, forgot-password and reset-password pages are retained and connected to matching API endpoints. Password reset uses one-time hashed tokens and revokes active sessions.
- Account and admin HTML directories are explicitly served with `Cache-Control: no-store`; backend authorization remains mandatory for privileged data/actions.
- A secure checkout page is added at `/account/checkout.html`.

## Moved to legacy/reference
- Both duplicate MySQL migration trees moved to `database/legacy/mysql-migrations/`.
- Previous MySQL adapter moved to `database/legacy/mysql-adapter-reference.mjs`.
- Former competing `src/server.js` moved to `legacy/src-server-reference.js`; it is retained for reference and is not a deployment entry point.
- A JavaScript source file incorrectly named `openai/openapi.yaml` was renamed to `openai/download-openapi.sh`; the actual OpenAPI specifications remain in their documented YAML paths.

## Not deleted
The large `src/` domain implementation, alternate API/function folders, old routes and overlapping scripts are retained for review. They are not silently removed because some may contain business logic or references not yet migrated. The `src/` implementation is not the active API entry point in this release; the API service under `api/` is the controlled auth/payment foundation. Root `package.json` and `api/package.json` are separate service manifests by design.

## Required next migration work
Port and test each admissions, documents, counselling, recruitment and admin domain into the active API, then enable routes one domain at a time. Do not turn on `ENABLE_LEGACY_ROUTES` in production without integration tests and authorization review.
