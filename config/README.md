# MedOrbits — Configuration Guide

**Directory:** `/config`  
**Version:** 3.2.0  
**Runtime:** Node.js >= 22  
**Package Manager:** npm >= 10.8  
**Module System:** ES Modules  
**Database:** PostgreSQL 14+

—

## 1. Overview

The `/config` directory centralizes MedOrbits application settings, environment validation, database connectivity, security policies, runtime constants, and environment-specific configuration.

Its purpose is to maintain consistent, secure, and manageable configuration across development, testing, and production environments.

## 2. Directory Structure

```text
config/
├── .gitignore
├── README.md
├── package.json
├── package-lock.json
├── index.js
├── constants.js
├── environment.js
├── env.schema.js
├── env.schema.json
├── database.js
├── logger.js
├── development.json
├── development.schema.json
├── production.json
├── production.schema.json
├── testing.json
└── schemas/
```

Schema files and additional configuration modules should be included as they are implemented.

## 3. Core Modules

| File | Responsibility |
|—|—|
| `index.js` | Central configuration exports |
| `constants.js` | Shared application constants and defaults |
| `environment.js` | Environment variable loading and validation |
| `env.schema.js` | Environment validation engine |
| `env.schema.json` | Environment variable schema |
| `database.js` | PostgreSQL pool, queries and transactions |
| `logger.js` | Structured logging and sensitive-data redaction |
| `development.json` | Local development profile |
| `production.json` | Production configuration profile |
| `testing.json` | Isolated testing profile |
| `package.json` | Package metadata and module exports |

## 4. Requirements

Install dependencies from the repository root:

```bash
npm install pg
```

Recommended runtime:

- Node.js >= 22
- npm >= 10.8
- PostgreSQL >= 14
- ES Modules enabled

The root `package.json` must declare `”type”: “module”`.

## 5. Environment Variables

Configuration is supplied through local environment files, deployment environments, or CI/CD secrets.

| Variable | Purpose |
|—|—|
| `NODE_ENV` | Runtime environment |
| `PORT`, `HOST` | Server configuration |
| `DATABASE_URL` | PostgreSQL connection |
| `SESSION_SECRET` | Session signing |
| `JWT_SECRET` | JWT signing |
| `ADMIN_TOKEN` | Administrative authentication |
| `APP_URL` | Application URL |
| `ALLOWED_ORIGINS` | CORS configuration |
| `LOG_LEVEL` | Logging verbosity |
| `AI_API_KEY` | AI provider credential |
| `SMTP_PASSWORD` | Email authentication |
| `RAZORPAY_KEY_SECRET` | Razorpay credentials |
| `STRIPE_SECRET_KEY` | Stripe credentials |
| `STORAGE_PROVIDER` | File storage selection |
| `AWS_SECRET_ACCESS_KEY` | AWS authentication |
| `REDIS_URL` | Redis connection |
| `SENTRY_DSN` | Error reporting |

Never commit real credentials or expose secrets in frontend code.

## 6. Environment Profiles

### Development — `development.json`

Designed for local development.

- Local PostgreSQL connectivity.
- Debugging and development logging.
- Local file storage.
- Mock external integrations by default.
- Development-specific CORS origins.

### Production — `production.json`

Designed for deployed environments.

- HTTPS and secure cookies.
- Restricted CORS and rate limiting.
- PostgreSQL SSL verification.
- Protected document storage.
- Payment verification safeguards.
- Backup and recovery requirements.
- Sensitive-data redaction.

### Testing — `testing.json`

Designed for automated testing.

- Isolated PostgreSQL database.
- Deterministic test configuration.
- Mock external services.
- No real payments or email delivery.
- Test-only data and file storage.
- Production database access disabled.

**Important:** These JSON profiles require an explicit configuration loader. Their presence does not automatically activate their settings.

## 7. Loading Configuration

Import the runtime environment module:

```javascript
import environment from “./config/environment.js”;

console.log(environment.NODE_ENV);
console.log(environment.PORT);
```

Import shared configuration:

```javascript
import {
  APP,
  HTTP_STATUS,
  USER_ROLES
} from “./config/index.js”;
```

Load PostgreSQL functionality:

```javascript
import {
  initializeDatabase,
  query,
  transaction,
  closeDatabase
} from “./config/database.js”;
```

Load the application logger:

```javascript
import logger from “./config/logger.js”;

logger.info(“MedOrbits application initialized”);
```

Load `.env` files explicitly before importing modules that evaluate environment configuration, if using dotenv.

## 8. Database Standards

MedOrbits uses PostgreSQL through the `pg` driver.

The database module supports:

- Connection pooling.
- Parameterized SQL queries.
- Transaction management.
- Health checks.
- Pool statistics.
- Graceful shutdown.

Example:

```javascript
const result = await query(
  “SELECT id, email FROM users WHERE id = $1”,
  [userId]
);
```

Always use parameterized queries. Never concatenate untrusted input into SQL statements.

Database tables and schema changes must be managed through a dedicated migration system.

## 9. Security Standards

All configuration and integrations must follow these requirements:

- Keep secrets outside version control.
- Use separate credentials for each environment.
- Enforce authentication and authorization.
- Verify payment status server-side.
- Validate webhook signatures.
- Store student documents outside public directories.
- Validate file extensions, MIME types, and file signatures.
- Scan uploaded files before processing.
- Redact sensitive information from logs.
- Restrict access to administrative and personal data.

Security settings require corresponding middleware and service implementations.

## 10. Integration Boundaries

Configuration defines settings; application services enforce them.

| Capability | Required integration |
|—|—|
| Environment profiles | Configuration loader |
| PostgreSQL | Database manager and migrations |
| Authentication | Session and JWT services |
| CORS and rate limits | HTTP middleware |
| File scanning | Malware scanning service |
| Cloud storage | Storage adapter |
| Payments | Payment provider adapter |
| Email | SMTP or email provider |
| AI guidance | AI service |
| Redis | Redis client |
| Backups | Backup and recovery automation |
| Monitoring | Health and error-reporting services |

Do not assume a feature is operational simply because its configuration flag is enabled.

## 11. Operational Checklist

**Development**
- [ ] Configure environment variables.
- [ ] Install dependencies.
- [ ] Create the development database.
- [ ] Run migrations.
- [ ] Verify database connectivity.
- [ ] Run application tests.

**Production**
- [ ] Configure deployment secrets.
- [ ] Verify PostgreSQL SSL.
- [ ] Configure HTTPS and CORS.
- [ ] Verify authentication and authorization.
- [ ] Verify document storage and scanning.
- [ ] Configure backups and recovery.
- [ ] Verify health endpoints.
- [ ] Review security and application logs.

## 12. Maintenance Policy

All configuration changes must be:

1. Reviewed before merging.
2. Validated against the appropriate schema.
3. Tested in an isolated environment.
4. Checked for secret exposure.
5. Compatible with the application runtime.
6. Documented when they change operational behavior.

Keep configuration schemas, package exports, and this documentation synchronized with the actual implementation.

—

**MedOrbits Configuration — Version 3.2.0**
