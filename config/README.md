MedOrbits — Configuration Guide

Directory: /config
Project: MedOrbits
Version: 3.0.1
Runtime: Node.js >= 22
Module System: ES Modules
Database: PostgreSQL

⸻

1. Overview

The /config directory contains shared application configuration, environment validation, runtime defaults, database connectivity, and environment-specific settings.

Its purpose is to centralize configuration management and reduce duplicated settings across the MedOrbits application.

Directory structure

config/
├── .gitignore
├── README.md
├── package.json
├── package-lock.json
├── constants.js
├── environment.js
├── env.schema.js
├── env.schema.json
├── development.json
├── production.json
├── testing.json
└── database.js

Some referenced schema files and integrations may be added separately. The presence of a configuration file does not automatically activate its settings.

⸻

2. Configuration files

File	Responsibility
constants.js	Shared application constants, HTTP statuses, API routes, security defaults and utility functions
environment.js	Loads, validates and exposes runtime environment variables
env.schema.js	Validates environment variables against the environment schema
env.schema.json	Defines supported environment variable names and validation rules
development.json	Local development settings
production.json	Production deployment policies
testing.json	Test environment configuration
database.js	PostgreSQL connection pool, queries, transactions and health checks
package.json	Configuration package metadata
package-lock.json	Configuration package dependency lockfile
.gitignore	Excludes local secrets and temporary configuration files

⸻

3. Requirements

Install the required PostgreSQL driver from the repository root:

npm install pg

Recommended runtime:

Node.js >= 22.0.0
npm >= 10.8.0
PostgreSQL 14 or newer

The application must use ES modules.

The root package.json should contain:

{
  “type”: “module”,
  “engines”: {
    “node”: “>=22.0.0”,
    “npm”: “>=10.8.0”
  }
}

⸻

4. Environment variables

Environment variables are supplied by the local runtime, deployment platform, or CI/CD environment.

Never commit actual credentials.

Core configuration

Variable	Purpose
NODE_ENV	Runtime environment
PORT	Application port
HOST	Application host
DATABASE_URL	PostgreSQL connection string
SESSION_SECRET	Session signing secret
ADMIN_TOKEN	Administrative API token
APP_URL	Public application URL
FRONTEND_URL	Frontend URL
API_BASE_URL	API base URL
ALLOWED_ORIGINS	Permitted browser origins
CORS_ORIGINS	CORS origin configuration

Logging and security

Variable	Purpose
LOG_LEVEL	Logging verbosity
LOG_FORMAT	Logging output format
COOKIE_SECURE	Secure cookie setting
COOKIE_SAME_SITE	SameSite cookie policy
RATE_LIMIT_WINDOW_MS	Rate-limit window
RATE_LIMIT_MAX	Maximum requests per window
TRUST_PROXY	Proxy trust configuration

Integrations

Variable	Purpose
AI_API_KEY	AI provider credential
AI_API_URL	AI service endpoint
AI_MODEL	AI model identifier
SMTP_HOST	Email server
SMTP_PORT	Email server port
SMTP_USER	Email account
SMTP_PASSWORD	Email credential
SMTP_FROM	Sender address
RAZORPAY_KEY_ID	Razorpay public key identifier
RAZORPAY_KEY_SECRET	Razorpay secret
RAZORPAY_WEBHOOK_SECRET	Razorpay webhook verification
STRIPE_SECRET_KEY	Stripe secret
STRIPE_WEBHOOK_SECRET	Stripe webhook verification
STORAGE_PROVIDER	File storage provider
AWS_REGION	AWS region
AWS_S3_BUCKET	S3 bucket
AWS_ACCESS_KEY_ID	AWS access key
AWS_SECRET_ACCESS_KEY	AWS secret key
REDIS_URL	Redis connection URL
SENTRY_DSN	Error reporting endpoint

Use a secret manager or deployment environment variables for sensitive values.

⸻

5. Environment profiles

Development

File: development.json

Intended for local development.

Characteristics:

* Local application host.
* Detailed development logging.
* Local PostgreSQL connection.
* External payment integration disabled.
* Email and AI integrations disabled by default.
* Local file uploads.
* Debugging enabled.

Do not use development settings in production.

Production

File: production.json

Intended for deployed environments.

Characteristics:

* HTTPS required.
* Secure cookies.
* PostgreSQL connection.
* Restricted CORS.
* Rate limiting.
* Sensitive-data redaction.
* Protected document storage.
* Payment verification requirements.
* Backup and recovery policies.

Production settings must be enforced by the application and deployment infrastructure.

Testing

File: testing.json

Intended for automated tests.

Characteristics:

* Isolated test database.
* Mock external integrations.
* No real payment processing.
* No real email delivery.
* Test-only files and data.
* No external service dependency unless explicitly configured.

Never run destructive test database operations against production.

⸻

6. Loading environment configuration

The runtime configuration module can be imported as follows:

import environment from “./config/environment.js”;
console.log(environment.NODE_ENV);
console.log(environment.PORT);

The configuration module validates the environment variables against env.schema.json.

Important: The current implementation does not automatically load .env files or select development.json, production.json, or testing.json. Those operations require explicit application integration.

⸻

7. PostgreSQL database configuration

File: database.js

The database module provides:

* Connection pooling.
* Parameterized SQL queries.
* Transaction support.
* Database health checks.
* Pool statistics.
* Graceful connection shutdown.

Initialize the database

import {
  initializeDatabase
} from “./config/database.js”;
const database = await initializeDatabase();
console.log(database.connected);

Execute a query

import {
  query
} from “./config/database.js”;
const result = await query(
  “SELECT id, email FROM users WHERE id = $1”,
  [userId]
);

Execute a transaction

import {
  transaction
} from “./config/database.js”;
await transaction(async (client) => {
  const result = await client.query(
    “INSERT INTO users (email) VALUES ($1) RETURNING id”,
    [email]
  );
  await client.query(
    “INSERT INTO user_profiles (user_id) VALUES ($1)”,
    [result.rows[0].id]
  );
});

Always use parameterized SQL queries.

Do not concatenate untrusted input into SQL statements.

Database migrations

The database module does not create application tables or execute migrations.

Use a dedicated migration system for:

* User accounts.
* Student profiles.
* Admission applications.
* Document metadata.
* Payment records.
* Notifications.
* Audit logs.
* Career and recruitment records.

Production migrations should be reviewed, backed up, and executed through a controlled deployment process.

⸻

8. Security requirements

Secrets

* Never commit .env files containing credentials.
* Never expose database URLs in frontend code.
* Never store payment secrets in browser-accessible files.
* Rotate credentials after suspected exposure.
* Use different credentials for development, testing, and production.

Authentication

* Use strong session secrets.
* Regenerate sessions after successful authentication.
* Invalidate sessions during logout.
* Enforce authorization on protected endpoints.
* Apply rate limits to login and sensitive operations.

File uploads

MedOrbits may process sensitive student documents.

Implement:

* File extension allowlists.
* MIME-type verification.
* File-size limits.
* Randomized server-side filenames.
* Storage outside the public web directory.
* Malware scanning before document processing.
* Authorization checks for every download.

A configuration flag does not provide malware scanning by itself. An actual scanning service must be integrated.

Payments

* Verify payment status on the server.
* Verify webhook signatures.
* Implement idempotency.
* Do not trust client-declared payment success.
* Never store card details directly.

⸻

9. Logging and monitoring

Use structured logging.

Do not log:

* Passwords.
* Session secrets.
* API keys.
* Authorization headers.
* Payment credentials.
* Private student documents.
* Sensitive personal information.

Implement health endpoints for:

* Application liveness.
* Database readiness.
* Dependency availability.

Do not expose internal stack traces or infrastructure details through public production endpoints.

⸻

10. Integration limitations

The following configuration files describe policies and defaults. They do not independently implement every feature.

Capability	Required implementation
Environment profile selection	Runtime configuration loader
.env loading	Explicit environment loader
PostgreSQL tables	Database migrations
Database SSL	PostgreSQL driver configuration
Session authentication	Session middleware
CORS	HTTP server middleware
Rate limiting	Rate-limit middleware
Malware scanning	File scanning integration
S3 storage	Object storage adapter
Payments	Payment provider adapter
Email	SMTP or email provider adapter
AI guidance	AI service adapter
Redis caching	Redis client integration
Backups	Backup and restore automation
Error reporting	Monitoring provider integration

Do not assume that a feature is active merely because its JSON setting is present.

⸻

11. Operational checklist

Local development

* [ ]	Install Node.js and npm.
* [ ]	Install PostgreSQL.
* [ ]	Install the pg package.
* [ ]	Configure local environment variables.
* [ ]	Create a development database.
* [ ]	Run database migrations.
* [ ]	Verify database connectivity.
* [ ]	Run application tests.

Production deployment

* [ ]	Configure production environment variables.
* [ ]	Configure PostgreSQL credentials and SSL.
* [ ]	Configure allowed frontend origins.
* [ ]	Configure HTTPS and secure cookies.
* [ ]	Configure session secrets.
* [ ]	Configure upload storage and malware scanning.
* [ ]	Configure payment webhooks if payments are enabled.
* [ ]	Configure backups and recovery procedures.
* [ ]	Verify health and readiness endpoints.
* [ ]	Review logs for sensitive-data exposure.
* [ ]	Test rollback procedures.

Release validation

* [ ]	Validate JSON configuration files.
* [ ]	Validate environment variables.
* [ ]	Check dependency vulnerabilities.
* [ ]	Run unit and integration tests.
* [ ]	Verify database migrations.
* [ ]	Verify production startup.
* [ ]	Verify authentication and authorization.
* [ ]	Verify payment and upload controls where enabled.

⸻

12. Maintenance policy

Configuration changes should be:

1. Reviewed before merging.
2. Validated against the relevant schema.
3. Tested in development.
4. Tested in an isolated environment.
5. Reviewed for secret exposure.
6. Applied to production through controlled deployment.

Keep this README synchronized with the actual configuration files and application behavior.

MedOrbits Configuration — End of Documentation