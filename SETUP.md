
# MedOrbits Platform — Setup & Deployment Guide

**Project:** MedOrbits  
**Release:** 3.x  
**Runtime:** Node.js 22+  
**Package Manager:** npm 10.8+  
**Canonical Database:** PostgreSQL  
**Deployment Targets:** Render / Docker

—

## 1. Prerequisites

Install the following before setting up the project:

| Requirement | Version |
|—|—|
| Node.js | 22.0.0 or newer |
| npm | 10.8.0 or newer |
| PostgreSQL | 15+ recommended |
| Python | 3.10+ for utility scripts |
| Git | Recent stable version |
| Docker | Optional |

Redis is optional. Configure it only if the application actually uses Redis-backed caching, queues, or sessions.

Verify your installation:

```bash
node —version
npm —version
python3 —version
git —version
```

—

## 2. Clone the Repository

```bash
git clone https://github.com/vivekchoubey444-del/medorbits-global.git

cd medorbits-global
```

If you already have the repository locally, open its root directory instead.

—

## 3. Install Dependencies

Use the lockfile to install reproducible dependencies.

```bash
npm ci
```

If the repository does not contain a valid `package-lock.json`, review the package configuration before generating one:

```bash
npm install
```

Do not use `npm install` as a routine replacement for `npm ci` in production deployments.

—

## 4. Environment Configuration

Create a local environment file:

```bash
cp .env.example .env
```

If `.env.example` does not exist, create `.env` manually using the variables required by the application.

### Example development configuration

```env
# Application
NODE_ENV=development
HOST=127.0.0.1
PORT=3000
API_URL=http://localhost:3000

# PostgreSQL
DATABASE_URL=postgresql://medorbits_user:CHANGE_ME@localhost:5432/medorbits
DATABASE_POOL_SIZE=10

# Authentication
JWT_SECRET=REPLACE_WITH_A_RANDOM_SECRET
JWT_REFRESH_SECRET=REPLACE_WITH_ANOTHER_RANDOM_SECRET
JWT_EXPIRY=24h
JWT_REFRESH_EXPIRY=7d
SESSION_SECRET=REPLACE_WITH_A_RANDOM_SECRET

# Security
CORS_ORIGIN=http://localhost:3000
ENCRYPTION_KEY=REPLACE_WITH_A_VALID_32_BYTE_KEY

# Email
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM=

# Razorpay
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

# AI integration
OPENAI_API_KEY=

# Optional integrations
SENDGRID_API_KEY=
REDIS_URL=

# Logging
LOG_LEVEL=info
LOG_DIR=./storage/logs
```

**Important:**

- This is an example configuration, not a guarantee that every variable is consumed by the current application.
- Confirm exact environment variable names against the application configuration and startup code.
- Never commit `.env` or production credentials.
- Do not use example secrets in production.
- Keep payment credentials and encryption keys private.
- Do not expose secret values in logs or diagnostic reports.

Generate random secrets locally with Python:

```bash
python3 -c “import secrets; print(secrets.token_urlsafe(48))”
```

Generate a 32-byte encryption key in hexadecimal form:

```bash
python3 -c “import secrets; print(secrets.token_hex(32))”
```

Use the encryption format required by the application’s encryption implementation.

—

## 5. PostgreSQL Setup

PostgreSQL is the canonical application database.

### Create a database and user

Connect to PostgreSQL as an administrator:

```bash
psql -U postgres
```

Execute:

```sql
CREATE USER medorbits_user
WITH PASSWORD ‘REPLACE_WITH_A_STRONG_PASSWORD’;

CREATE DATABASE medorbits
OWNER medorbits_user;
```

Exit:

```sql
\q
```

Test the connection:

```bash
psql “postgresql://medorbits_user:YOUR_PASSWORD@localhost:5432/medorbits”
```

### Database requirements

- Use a dedicated application database user.
- Grant only the permissions required by the application.
- Use encrypted connections in production.
- Keep database credentials outside source control.
- Back up the database before schema changes.
- Do not run migrations until the migration system and target database have been verified.

**Migration note:** Commands such as `npm run migrate` are valid only if the corresponding scripts and migration implementation exist in `package.json`.

—

## 6. Local Development

Start the application using the scripts actually defined in `package.json`.

For a development script:

```bash
npm run dev
```

For a standard application start:

```bash
npm start
```

If neither script exists, inspect `package.json` before attempting to start the server.

Expected local address, if configured for port 3000:

```text
http://localhost:3000
```

### Application routes

The following are examples of routes that may be provided by the application. Confirm that they are registered before relying on them:

```text
/
 /pages/login
 /pages/dashboard
 /api
 /health
```

—

## 7. Testing and Code Quality

Run the checks available in the repository.

```bash
npm test
```

If the relevant scripts are defined, additional checks may include:

```bash
npm run test:coverage
npm run test:security
npm run test:performance
```

Run ESLint:

```bash
npx eslint .
```

Run Prettier validation if configured:

```bash
npx prettier —check .
```

Run Python tests if the project uses pytest:

```bash
python3 -m pytest
```

Do not interpret a missing test script as a successful test run.

—

## 8. Production Environment

Before deployment, configure the following in the hosting provider:

- `NODE_ENV=production`
- `PORT` supplied by the hosting platform
- `DATABASE_URL`
- Authentication secrets
- Session secret
- Encryption key
- Production CORS origins
- Email credentials, if email features are enabled
- Razorpay credentials, if payment features are enabled
- AI credentials, if AI features are enabled

Use separate credentials and databases for staging and production.

Never place production secrets inside:

- GitHub source files
- Docker images
- Dockerfiles
- GitHub Actions YAML
- Public configuration files
- Frontend JavaScript
- Client-side HTML

—

## 9. Docker Deployment

Use the repository’s root `Dockerfile` if it is the maintained production build definition.

Build:

```bash
docker build -t medorbits:latest .
```

Run:

```bash
docker run -d \
  —name medorbits \
  —restart unless-stopped \
  -p 3000:3000 \
  —env-file .env \
  medorbits:latest
```

Inspect logs:

```bash
docker logs -f medorbits
```

Check container status:

```bash
docker ps
```

Stop the container:

```bash
docker stop medorbits
```

Remove the stopped container:

```bash
docker rm medorbits
```

### Docker security

- Run the application as a non-root user.
- Use a production dependency installation.
- Keep secrets outside the image.
- Use a `.dockerignore` file.
- Do not expose PostgreSQL publicly without a specific operational requirement.
- Use persistent storage only for data that must survive container replacement.
- Verify that the container health-check endpoint exists.

—

## 10. Docker Compose

If the repository contains a maintained `docker-compose.yml`, use:

```bash
docker compose config
```

Start:

```bash
docker compose up -d
```

Inspect:

```bash
docker compose ps
docker compose logs -f
```

Stop:

```bash
docker compose down
```

Do not add `-v` to the stop command unless you intentionally want to remove Compose-managed volumes. Volume deletion can destroy persistent database data.

—

## 11. Render Deployment

MedOrbits can be deployed on Render when the repository’s application configuration is compatible with the selected service type.

### Recommended configuration

| Setting | Value |
|—|—|
| Runtime | Node.js |
| Node version | 22+ |
| Build command | `npm ci` |
| Start command | `npm start` |
| Database | PostgreSQL |
| Environment | Production |

Configure the following in Render’s environment settings:

```text
NODE_ENV
DATABASE_URL
JWT_SECRET
JWT_REFRESH_SECRET
SESSION_SECRET
ENCRYPTION_KEY
CORS_ORIGIN
RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET
OPENAI_API_KEY
```

Only configure integrations used by the deployed application.

### Deployment checklist

- Confirm the repository’s default branch.
- Verify the build command.
- Verify the start command.
- Configure production environment variables.
- Connect the production PostgreSQL database.
- Confirm database connectivity.
- Verify the health endpoint.
- Inspect deployment logs.
- Test authentication and critical application flows.

Do not run production migrations automatically unless the migration process has been reviewed and explicitly approved.

—

## 12. Database Migration and Backup Policy

Before executing any schema change:

1. Identify the migration tool used by the repository.
2. Review the migration files.
3. Back up the target database.
4. Test the migration against a staging database.
5. Obtain approval for production execution.
6. Verify application compatibility after migration.

Migration commands are project-specific. Check the available scripts:

```bash
npm run
```

Do not assume these commands exist:

```bash
npm run migrate
npm run migrate:status
npm run migrate:rollback
npm run migrate:create
```

### Backup guidance

Use the PostgreSQL backup tools appropriate to your database environment.

Example:

```bash
pg_dump \
  —format=custom \
  —no-owner \
  —file=medorbits-backup.dump \
  “$DATABASE_URL”
```

Restore only after verifying the destination database and backup integrity:

```bash
pg_restore \
  —no-owner \
  —dbname=“$DATABASE_URL” \
  medorbits-backup.dump
```

Protect backup files because they may contain personal and confidential application data.

—

## 13. API Documentation

API routes depend on the backend route modules currently registered in the application.

Inspect the route files and server bootstrap before publishing API documentation.

If OpenAPI or Swagger documentation is configured, use the registered documentation route.

Do not assume `/api/docs` exists unless the server actually mounts it.

### Authentication

Typical authentication operations include:

- User registration
- User login
- Access-token verification
- Refresh-token handling
- User profile retrieval
- Logout and session invalidation

### Payments

Typical payment operations include:

- Payment order creation
- Payment signature verification
- Webhook verification
- Payment status updates
- Subscription activation

### Payment security requirements

- Create payment orders on the server.
- Verify payment signatures on the server.
- Verify webhook signatures using the webhook secret.
- Never trust a client-provided payment success status.
- Make payment processing idempotent.
- Do not store card numbers or CVV values.

These are architectural requirements, not confirmation that all endpoints are currently implemented.

—

## 14. Health Checks and Monitoring

If the application registers `/health`, test it:

```bash
curl -i http://localhost:3000/health
```

A healthy response should indicate that the application is running.

Database readiness should be checked separately from basic process liveness where the application supports it.

Do not expose database credentials, internal stack traces, tokens, or other secrets in health-check responses.

### Logging

Use the application’s configured logging system.

Recommended operational practices:

- Structured logs
- Log rotation
- Appropriate log retention
- Restricted access to logs
- Secret and personal-data redaction
- Error monitoring
- Database connection monitoring

Avoid logging passwords, authentication tokens, payment secrets, or uploaded document contents.

—

## 15. Security Requirements

### Repository security

- Never commit `.env` files.
- Keep dependency lockfiles under version control.
- Review dependency vulnerabilities.
- Require code review for sensitive changes.
- Protect production branches.
- Use least-privilege GitHub Actions permissions.
- Keep deployment secrets in the hosting provider’s secret store.

### Authentication security

- Hash passwords using a suitable password-hashing algorithm.
- Enforce server-side input validation.
- Use secure, HTTP-only cookies where cookie-based sessions are implemented.
- Apply appropriate token expiration and rotation.
- Implement rate limiting on authentication endpoints.
- Invalidate refresh tokens during logout and account security events.
- Consider multi-factor authentication for privileged operations.

### Database security

- Use a dedicated database account.
- Apply least-privilege permissions.
- Restrict network access.
- Encrypt connections.
- Back up regularly.
- Test recovery procedures.

### File and document security

- Validate uploaded file types and sizes.
- Generate server-side file names.
- Store private documents outside public web directories.
- Restrict access using authorization checks.
- Scan uploads where supported.
- Do not expose private documents through predictable public URLs.

### Payment security

- Keep gateway secrets on the server.
- Verify payment signatures.
- Verify webhooks.
- Maintain transaction audit records.
- Never treat a frontend redirect as proof of payment.

—

## 16. Troubleshooting

### Port already in use

Identify the process:

```bash
lsof -i :3000
```

Stop only the process you have identified and intend to stop.

### PostgreSQL connection failure

Check PostgreSQL availability:

```bash
pg_isready
```

Check the connection:

```bash
psql “$DATABASE_URL”
```

Verify:

- Database host
- Port
- Database name
- Username
- Password
- SSL requirements
- Network permissions

### Node dependency errors

Check the runtime:

```bash
node —version
npm —version
```

Verify lockfile consistency:

```bash
npm ci
```

Do not delete the lockfile as a routine troubleshooting step.

### Missing environment variables

Compare the application’s configuration requirements with `.env.example` and the deployment environment.

Do not publish the contents of production environment files when requesting support.

### Deployment failure

Inspect:

- Build logs
- Runtime logs
- Node version
- Start command
- Environment variables
- Database connectivity
- Route registration
- Health-check configuration

—

## 17. Operational Release Checklist

Before publishing a release:

- [ ] Review source changes.
- [ ] Verify package metadata.
- [ ] Verify dependency lockfile.
- [ ] Run ESLint.
- [ ] Run available automated tests.
- [ ] Run security checks.
- [ ] Review dependency audit results.
- [ ] Verify environment configuration.
- [ ] Verify database compatibility.
- [ ] Back up production data.
- [ ] Review migrations.
- [ ] Confirm payment integration configuration.
- [ ] Verify authentication flows.
- [ ] Verify private document access controls.
- [ ] Confirm deployment health checks.
- [ ] Review production logs after deployment.

—

## 18. Support and Repository

**Project:** MedOrbits

**Repository:**
https://github.com/vivekchoubey444-del/medorbits-global

For bugs and technical issues, use the repository’s configured issue-tracking and security-reporting channels.

Do not include passwords, tokens, private documents, or production credentials in public issues.

—

## 19. License

Proprietary — MedOrbits Platform.

All rights reserved unless otherwise specified in a written license agreement.
