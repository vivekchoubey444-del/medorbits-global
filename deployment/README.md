# Deployment layout

Recommended initial deployment: one static/web service and one API service, both behind HTTPS. Route `/api/*` to the API service and all public/account pages to the web service. Configure API `FRONTEND_URL` and `ALLOWED_ORIGINS` to the exact public site origin. Use PostgreSQL private networking and a managed secret store.

The root website process listens on `PORT` (default 3000). The API process listens on `PORT` (default 4000 locally). Do not expose the database publicly. Configure trusted proxy hops according to the actual hosting topology; never guess this value.

Before production: deploy staging, run `npm run db:migrate` as a reviewed release step, run health/readiness checks, verify login/email, run Razorpay test transactions and webhook replay tests, then approve production.
