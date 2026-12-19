# MedOrbits Global — Configuration Package

**Package:** `@medorbits/config`  
**Version:** 1.0.0  
**Runtime:** Node.js >= 20  
**Module System:** ES Modules (ESM)  
**Status:** Active Development

—

## 1. Overview

The MedOrbits Global Configuration Package provides a centralized configuration management system for the MedOrbits education, medical admissions, student services, and career guidance platform.

It manages:

- Application configuration and environment profiles.
- Environment variable loading and validation.
- Configuration merging and resolution.
- PostgreSQL and MySQL database connections.
- Authentication and security policies.
- Session and JWT configuration.
- Structured application logging.
- Runtime and process settings.
- Redis, caching, and external integrations.
- Production deployment configuration.
- Automated configuration validation.

The package separates configuration definitions from application business logic.

## 2. Architecture

```text
packages/config/
│
├── package.json
├── manifest.json
├── README.md
│
├── index.js
├── index.d.ts
│
├── constants.js
├── config-loader.js
├── config-resolver.js
├── config-validator.js
│
├── env.schema.js
├── env.schema.json
├── config-schema.json
│
├── environment.js
├── database.js
├── logger.js
│
├── config-defaults.json
├── development.json
├── production.json
├── testing.json
├── runtime.json
├── security.json
│
├── environments/
│   ├── development.json
│   ├── production.json
│   └── test.json
│
├── scripts/
│   ├── validate-config.js
│   └── validate-schemas.js
│
└── tests/
    ├── config-loader.test.js
    ├── config-resolver.test.js
    ├── config-validator.test.js
    ├── environment.test.js
    ├── database.test.js
    └── logger.test.js
```

Some paths represent planned integration files. Create them before invoking scripts or imports that depend on them.

## 3. Installation

From the repository root:

```bash
npm install
```

Required dependencies:

```bash
npm install ajv ajv-formats zod
```

Install the database driver matching your deployment:

PostgreSQL:

```bash
npm install pg
```

MySQL:

```bash
npm install mysql2
```

The package uses ES modules. Ensure the package manifest includes:

```json
{
  “type”: “module”
}
```

## 4. Configuration Files

| File | Responsibility |
|—|—|
| `constants.js` | Shared configuration constants |
| `config-loader.js` | Loads configuration profiles |
| `config-resolver.js` | Merges defaults and resolves environment references |
| `config-validator.js` | Validates resolved configuration |
| `env.schema.js` | Runtime environment variable validation |
| `env.schema.json` | JSON Schema for environment variables |
| `config-schema.json` | JSON Schema for resolved configuration |
| `environment.js` | Environment detection and runtime flags |
| `database.js` | Database connection and transaction management |
| `logger.js` | Structured application logging |
| `config-defaults.json` | Shared configuration defaults |
| `development.json` | Development profile |
| `production.json` | Production profile |
| `testing.json` | Testing profile |
| `runtime.json` | Process and runtime policies |
| `security.json` | Application security policies |
| `manifest.json` | Package metadata and capabilities |

## 5. Supported Environments

The package supports three primary environments.

### Development

Configuration:

```text
development.json
environments/development.json
```

Features:

- Debug logging.
- Local frontend and backend development.
- Local database connections.
- Optional Redis.
- Mockable external integrations.
- Development-friendly error reporting.

### Production

Configuration:

```text
production.json
environments/production.json
```

Features:

- HTTPS enforcement.
- Secure cookies.
- Database TLS.
- Structured JSON logging.
- Production rate limiting.
- Private document storage.
- Controlled payment integration.
- Restricted error exposure.

### Testing

Configuration:

```text
testing.json
environments/test.json
```

Features:

- Dedicated test database.
- Mock external services.
- Isolated test users.
- Temporary file storage.
- Automated cleanup.
- Test coverage.
- Prevention of production credential usage.

Set the environment:

```bash
NODE_ENV=development
```

For testing:

```bash
NODE_ENV=test
```

For production:

```bash
NODE_ENV=production
```

## 6. Environment Variables

Create a root `.env` file using the repository’s `.env.example` as a reference.

Example PostgreSQL configuration:

```dotenv
NODE_ENV=development

DB_CLIENT=postgres
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=medorbits
DB_USER=medorbits_app
DB_PASSWORD=replace_with_local_password

SESSION_SECRET=replace_with_a_random_secret_at_least_32_characters
JWT_ACCESS_SECRET=replace_with_a_different_random_secret_at_least_32_characters
JWT_REFRESH_SECRET=replace_with_another_random_secret_at_least_32_characters

PORT=5000
HOST=0.0.0.0

LOG_LEVEL=debug
LOG_FORMAT=pretty
```

Example MySQL configuration:

```dotenv
NODE_ENV=development

DB_CLIENT=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=medorbits
DB_USER=medorbits_app
DB_PASSWORD=replace_with_local_password
```

Never commit real credentials to Git.

For production, configure secrets through the hosting platform’s environment variable management.

## 7. Configuration Loading

Load the configuration:

```javascript
import {
  loadConfig
} from ‘./packages/config/index.js’;

const config = loadConfig();
```

The intended resolution sequence is:

```text
Environment Variables
        |
        v
Environment Detection
        |
        v
Load Shared Defaults
        |
        v
Load Environment Profile
        |
        v
Deep Merge Configuration
        |
        v
Resolve Secret References
        |
        v
Apply Environment Overrides
        |
        v
Validate Configuration
        |
        v
Freeze Resolved Configuration
        |
        v
Application Bootstrap
```

The loader and resolver must be wired together to implement this sequence. Do not assume every step is active merely because the corresponding module exists.

## 8. Configuration Validation

Validate environment variables:

```javascript
import {
  validateEnvironment
} from ‘./packages/config/index.js’;

const environment = validateEnvironment();

console.log(‘Environment configuration is valid.’);
```

Validate resolved configuration:

```javascript
import {
  loadConfig,
  validateConfig
} from ‘./packages/config/index.js’;

const config = loadConfig();

validateConfig(config);
```

Validation should cover:

- Required configuration values.
- Supported environment names.
- Database configuration.
- Server ports and timeouts.
- Security secrets.
- Production security requirements.
- Test database isolation.
- Feature and integration consistency.

## 9. Database Management

The database module supports:

- PostgreSQL.
- MySQL.
- Connection pooling.
- SSL configuration.
- Connection testing.
- Parameterized queries.
- Transactions.
- Graceful connection shutdown.

### Initialize database

```javascript
import {
  createDatabasePool,
  testDatabaseConnection
} from ‘./packages/config/index.js’;

const pool = await createDatabasePool();

const status = await testDatabaseConnection(pool);

if (!status.connected) {
  throw new Error(‘Database connection failed.’);
}
```

### Execute a query

```javascript
import {
  queryDatabase
} from ‘./packages/config/index.js’;

const result = await queryDatabase(
  ‘SELECT * FROM students WHERE id = $1’,
  [1]
);
```

**Important:** The placeholder syntax above is PostgreSQL-specific. MySQL uses `?` placeholders. Use repository methods that account for the configured database driver rather than sharing raw SQL between engines.

### Transaction

```javascript
import {
  withDatabaseTransaction
} from ‘./packages/config/index.js’;

await withDatabaseTransaction(async ({ query }) => {
  await query(
    ‘INSERT INTO audit_logs (action) VALUES ($1)’,
    [‘student.created’]
  );
});
```

The example SQL is PostgreSQL-specific. Adapt placeholders and SQL syntax for MySQL.

### Close database

```javascript
import {
  closeDatabaseConnection
} from ‘./packages/config/index.js’;

await closeDatabaseConnection();
```

## 10. Logging

The logger provides structured application logging.

```javascript
import logger from ‘./packages/config/logger.js’;

logger.info(‘Application started’);

logger.warn(‘Configuration fallback applied’);

logger.error(‘Database operation failed’);
```

Structured logging:

```javascript
logger.info({
  userId: ‘USER-1001’,
  action: ‘student_registration’
}, ‘Student registered’);
```

Request-scoped logging:

```javascript
import {
  createRequestLogger
} from ‘./packages/config/logger.js’;

const requestLogger = createRequestLogger(‘REQ-1001’);

requestLogger.info(‘Request received’);
```

Supported levels:

- fatal
- error
- warn
- info
- debug
- trace
- silent

Recommended formats:

| Environment | Format | Level |
|—|—|—|
| Development | pretty | debug |
| Production | json | info |
| Testing | json | error |

Do not log passwords, tokens, session cookies, private keys, or database credentials.

## 11. Security Configuration

The security configuration defines policies for:

- Authentication.
- Authorization.
- JWT.
- Session management.
- Password hashing.
- Password reset.
- Multi-factor authentication.
- CSRF protection.
- CORS.
- Rate limiting.
- Request validation.
- File upload restrictions.
- Document privacy.
- Audit logging.

Security settings must be implemented through actual middleware, service-layer checks, database permissions, and storage policies.

A JSON setting alone does not enforce a security control.

## 12. Runtime Configuration

`runtime.json` defines:

- Application startup requirements.
- Graceful shutdown.
- HTTP timeouts.
- Health checks.
- Resource monitoring.
- Background workers.
- Queue concurrency.
- Cache behavior.
- Telemetry.
- Maintenance mode.

Health endpoints and background workers must be implemented in the application before enabling their corresponding settings.

## 13. Testing

Run the configuration package tests:

```bash
npm test
```

Run tests with coverage:

```bash
npm run test:coverage
```

Validate syntax:

```bash
npm run check
```

Run lint:

```bash
npm run lint
```

Run configuration validation:

```bash
npm run validate:config
```

Run schema validation:

```bash
npm run validate:schemas
```

The validation scripts must exist in `scripts/` before running these commands.

### Testing requirements

- Use a dedicated test database.
- Reject production database connections.
- Mock external email delivery.
- Mock payment providers.
- Prevent accidental live transactions.
- Isolate test users and records.
- Clean temporary uploads.
- Reset test caches.
- Avoid external network dependencies unless explicitly required by an integration test.

## 14. Application Integration

Example Express application bootstrap:

```javascript
import express from ‘express’;

import {
  loadConfig,
  validateConfig,
  validateCurrentEnvironment,
  createDatabasePool
} from ‘./packages/config/index.js’;

const config = loadConfig();

validateCurrentEnvironment();
validateConfig(config);

const app = express();

app.use(express.json());

await createDatabasePool();

const port = config.server.port || process.env.PORT || 5000;

const server = app.listen(port, () => {
  console.info(`MedOrbits API listening on port ${port}`);
});
```

This is an integration outline. Adapt the bootstrap to the actual shape returned by `loadConfig()` and the existing server architecture. Avoid initializing the database twice if the existing application bootstrap already does so.

## 15. Production Deployment Checklist

Before production deployment:

- [ ] Set `NODE_ENV=production`.
- [ ] Configure strong session and JWT secrets.
- [ ] Configure the correct database driver.
- [ ] Configure production database TLS.
- [ ] Verify database migrations.
- [ ] Configure trusted proxy settings.
- [ ] Enable HTTPS.
- [ ] Configure secure cookies.
- [ ] Configure allowed frontend origins.
- [ ] Configure Redis if required.
- [ ] Configure private object storage.
- [ ] Verify email delivery.
- [ ] Verify payment credentials and webhook signatures.
- [ ] Verify rate limiting.
- [ ] Verify audit logging.
- [ ] Verify health checks.
- [ ] Disable debug and detailed error output.
- [ ] Test graceful shutdown.
- [ ] Run security and dependency audits.

## 16. Configuration Design Principles

This package follows these principles:

1. Centralized configuration ownership.
2. Environment-specific configuration.
3. Shared defaults.
4. Explicit configuration resolution.
5. Runtime validation.
6. Secure secret management.
7. No hardcoded production credentials.
8. Database portability where supported.
9. Predictable configuration precedence.
10. Backward-compatible changes where practical.

## 17. Maintenance

When changing configuration:

- Update `constants.js` when adding shared constants.
- Update `config-schema.json` when changing resolved configuration.
- Update `env.schema.js` and `env.schema.json` when adding environment variables.
- Update the relevant environment profile.
- Update `manifest.json` when adding modules or profiles.
- Update tests for new behavior.
- Update this README when public interfaces or workflows change.

## 18. Ownership

**Project:** MedOrbits Global  
**Package:** `@medorbits/config`  
**Responsibility:** Centralized application configuration and runtime support  
**Runtime:** Node.js >= 20  
**Module System:** ES Modules

—

*MedOrbits Global — Medical Education, Admissions, Student Services and Career Guidance Platform.*
