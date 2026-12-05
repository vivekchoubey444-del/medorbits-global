# MedOrbits implementation status

## Canonical architecture in this package

- Public web gateway: root `server.js` (Node.js 22+, Express 5, ES modules).
- Account/payment API: `api/app.js` (Node.js 22+, Express 4, CommonJS).
- Browser API calls use same-origin `/api/*`; the web gateway proxies them to `API_ORIGIN`.
- Canonical database: PostgreSQL 14+ via `pg` in `api/services/database.js`.
- Canonical migration path: `database/postgresql/migrations/`.
- MySQL code and migration history are archived under `database/legacy/` and are not executable through the current migration command.

## Implemented foundation

- Registration with server-side validation, bcrypt password hashing, email verification token hashes and account activation.
- Login with a random opaque session token, server-side token hash storage, HttpOnly cookie and session revocation on logout.
- Password reset request and completion with one-time, expiring hashed tokens; successful reset revokes active sessions.
- Razorpay order creation from a server-controlled service catalogue.
- Checkout verification validates the signature and fetches the provider-side payment resource before marking an order paid.
- Signed webhook processing with event de-duplication and transactional entitlement creation.
- PostgreSQL migrations are manual, checksummed and protected by a PostgreSQL advisory lock.
- Staging/production deployment definitions and Docker Compose include PostgreSQL.

## Not yet production-complete

- The broad legacy `src/` modules and optional API domain routes are retained but not all mounted. They require domain-by-domain migration, authorization review and integration tests.
- Admin UI pages are not proof of server-side admin authorization; privileged admin APIs and permission policies must be completed before use.
- Subscription UI and database/business lifecycle are not fully integrated. Do not sell recurring subscriptions until renewal, cancellation, proration, refund and reconciliation flows are implemented and tested.
- Document upload/download APIs need malware scanning, private object storage, retention and access-control verification before accepting identity documents.
- Payment refunds and settlement reconciliation require an operational finance workflow.
- Production email delivery, DNS, SMTP sender authentication, Razorpay live credentials, monitoring, backups and restore drills require operator configuration.
- Existing MySQL data is not migrated. Do not point this release at a live MySQL database or assume data conversion has occurred.

## Release gate

Do not treat this archive as production-ready until clean installs, migrations against a disposable PostgreSQL database, authentication tests, payment sandbox tests, security scans, backup restore and staging smoke tests all pass.
