# MedOrbits — corrected foundation release

This archive preserves the existing MedOrbits website and feature source while adding a controlled PostgreSQL-backed API foundation for account registration, email verification, login/session management, password reset and Razorpay payments.

## Architecture
- Root: existing public website process (`node server.js`).
- `api/`: dedicated CommonJS Express API service (`node api/app.js`).
- `database/postgresql/`: canonical PostgreSQL migrations.
- `database/legacy/`: archived MySQL migrations and adapter; never run automatically.
- `account/`: existing login/register pages plus new checkout page.

## Local setup
1. Install Node.js 22+ and PostgreSQL 14+.
2. Copy `.env.example` to `.env` for the website.
3. Copy `api/.env.example` to `api/.env` and configure `DATABASE_URL`, frontend origin, SMTP and Razorpay test credentials. (Opaque database-backed sessions are used; no JWT signing secret is required.)
4. Install website dependencies: `npm install`.
5. Install API dependencies: `npm —prefix api install`.
6. Create a PostgreSQL database and run `npm run db:migrate`.
7. Start website: `npm start`.
8. Start API in another terminal: `npm run start:api`.
9. Open `http://localhost:3000/account/register.html` and use the API at `http://localhost:4000`. The root website server proxies `/api/*` to `API_ORIGIN` while preserving the request body and cookies. Locally set `API_ORIGIN=http://127.0.0.1:4000`; in Docker Compose it is set to `http://api:4000`; in Render configure the web service `API_ORIGIN` to the API service URL.

## Payment configuration
Set Razorpay test keys and webhook secret only in `api/.env`. Insert approved active services into `service_catalog` with server-controlled paise amounts. The browser never supplies the authoritative amount. Do not enable live keys until signature, webhook, duplicate-event, refund and reconciliation tests pass.

## Important limitations
This is a corrected development foundation, not a certified production release. The existing broad `src/` and legacy domain modules are retained but not automatically wired into the active API. Admissions, documents, recruitment and admin APIs must be ported and tested domain-by-domain. Existing MySQL production data is not migrated by this archive. Run the audit and tests, configure real providers, and complete security review before production.

See `docs/SECURITY-BASELINE.md`, `docs/DATABASE-DECISION.md` and `docs/RESTRUCTURE-PLAN.md`.

## Dependency lockfiles
The source archive contained an empty root lockfile and did not contain a verified API lockfile. Generate both lockfiles with registry access using `npm install —package-lock-only —ignore-scripts` at the root and `npm install —prefix api —package-lock-only —ignore-scripts` in the API package; review and commit them before switching CI to `npm ci`.

## Docker Compose
Copy `.env.example` to `.env`, set a strong `DB_PASSWORD`, then run `docker compose -f deployment/docker-compose.yml up —build`. The gateway serves the site on `http://localhost:8080` and proxies `/api/*` to the API. The migration service runs once before the API starts.
