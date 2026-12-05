# Active API foundation

This package is the active authentication/payment API service. It uses CommonJS by package boundary and PostgreSQL via `pg`.

Routes:
- `GET /api/health` — liveness.
- `POST /api/auth/register` — pending account plus email verification.
- `POST /api/auth/verify-email` — consumes one-time token.
- `POST /api/auth/login` — sets HttpOnly session cookie.
- `GET /api/auth/me` — current account.
- `POST /api/auth/logout` — revokes current session.
- `GET /api/payments/services` — active service catalogue.
- `POST /api/payments/orders` — authenticated order creation from server catalogue.
- `POST /api/payments/verify` — checkout signature verification.
- `POST /api/payments/webhook` — signed, idempotent Razorpay webhook.

Legacy domain routes are disabled by default. Do not enable them until their imports, persistence, resource ownership, RBAC and integration tests are reviewed.
