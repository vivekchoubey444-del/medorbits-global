
# MedOrbits Configuration System

**Version:** 1.1.0  
**Runtime:** Node.js >=20  
**Module System:** ES Modules  
**Configuration Directory:** `/config`  
**Deployment Platform:** Render  
**Project:** MedOrbits

—

## 1. Overview

The MedOrbits configuration system provides centralized application configuration, environment-specific settings, environment-variable validation, source auditing and secure deployment defaults.

It separates application configuration from sensitive credentials.

### Core objectives

- Centralize application configuration.
- Separate development, production and testing environments.
- Validate environment variables.
- Audit environment-variable references.
- Keep secrets outside source control.
- Support automated testing.
- Provide consistent configuration across local and deployed environments.

**Security principle:** Configuration files contain non-secret defaults. Credentials and sensitive values must be supplied through environment variables or an approved secrets manager.

—

## 2. Directory Structure

```text
config/
├── package.json
├── README.md
│
├── default.json
├── development.json
├── production.json
├── test.json
│
├── env.schema.js
├── env.schema.json
│
├── index.js
├── loader.js
├── validator.js
│
└── tests/
    ├── env-schema.test.js
    ├── validator.test.js
    └── loader.test.js
```

### File responsibilities

| File | Responsibility |
|—|—|
| package.json | Configuration package metadata |
| README.md | Configuration documentation |
| default.json | Shared non-secret defaults |
| development.json | Local development settings |
| production.json | Production deployment settings |
| test.json | Automated testing settings |
| env.schema.js | Environment-variable source audit |
| env.schema.json | JSON Schema validation |
| index.js | Central configuration export |
| loader.js | Configuration loading and merging |
| validator.js | Runtime configuration validation |
| tests/ | Automated configuration tests |

—

## 3. Environment Selection

MedOrbits supports four environments.

| Environment | NODE_ENV | Configuration |
|—|—|—|
| Development | development | development.json |
| Testing | test | test.json |
| Staging | staging | production.json or a dedicated staging.json |
| Production | production | production.json |

The configuration loader must explicitly map environment names to files.

Recommended mapping:

```javascript
const ENVIRONMENT_FILES = {
  development: “development.json”,
  test: “test.json”,
  staging: “staging.json”,
  production: “production.json”
};
```

Unknown environment names should cause startup validation to fail.

Do not silently fall back to development configuration in production.

—

## 4. Configuration Loading Priority

The recommended configuration precedence is:

1. Process environment variables.
2. Environment-specific JSON configuration.
3. Default JSON configuration.

Higher-priority values override lower-priority values.

Example:

```text
process.env.PORT
       |
       v
production.json
       |
       v
default.json
       |
       v
Final Configuration
```

Environment variables should override JSON values.

Do not automatically convert arbitrary environment-variable names into configuration paths. Use an explicit mapping to prevent accidental configuration changes.

—

## 5. Environment Configuration

### 5.1 Development

File: `development.json`

Purpose:

- Local development.
- Debug logging.
- Localhost binding.
- Development database configuration.
- Disabled external integrations by default.

Recommended defaults:

```json
{
  “server”: {
    “host”: “127.0.0.1”,
    “port”: 3000,
    “trustProxy”: 0
  },
  “features”: {
    “ai”: false,
    “email”: false,
    “payments”: false
  },
  “logging”: {
    “level”: “debug”
  },
  “environment”: “development”
}
```

### 5.2 Production

File: `production.json`

Purpose:

- Render deployment.
- Production HTTPS.
- Restricted CORS.
- Production logging.
- Secure session cookies.
- External credentials supplied through deployment secrets.

Recommended defaults:

```json
{
  “server”: {
    “host”: “0.0.0.0”,
    “port”: 3000,
    “trustProxy”: 1
  },
  “cors”: {
    “allowedOrigins”: [
      “https://medorbits.in”,
      “https://www.medorbits.in”
    ],
    “allowCredentials”: false
  },
  “features”: {
    “ai”: false,
    “email”: false,
    “payments”: false
  },
  “logging”: {
    “level”: “info”,
    “format”: “json”
  },
  “environment”: “production”
}
```

Proxy trust must match the actual deployment topology.

### 5.3 Testing

File: `test.json`

Purpose:

- Automated tests.
- Integration testing.
- Isolated database access.
- Mock external services.
- Prevent accidental production transactions.

Recommended defaults:

```json
{
  “server”: {
    “host”: “127.0.0.1”,
    “port”: 0,
    “trustProxy”: 0
  },
  “features”: {
    “ai”: false,
    “email”: false,
    “payments”: false
  },
  “logging”: {
    “level”: “silent”
  },
  “environment”: “test”
}
```

Never execute automated tests against the production database.

—

## 6. Environment Variable Schema

File: `env.schema.json`

This file defines machine-readable validation rules.

It supports:

- String validation.
- Integer-string patterns.
- Enumerated values.
- URI validation.
- Email validation.
- Secret length requirements.
- Additional property restrictions.

### Validation dependency

```bash
npm install ajv ajv-formats
```

The validator must enable format assertions.

Example:

```javascript
const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  validateFormats: true
});

addFormats(ajv);
```

### Important policy

Schema membership does not establish implementation.

A variable must be checked against application source before being treated as verified or required.

—

## 7. Environment Audit

File: `env.schema.js`

The audit system identifies static references to environment variables.

Supported patterns include:

```javascript
process.env.PORT

process.env[“DATABASE_URL”]

process.env[“SESSION_SECRET”]

import.meta.env.VITE_API_URL
```

Basic destructuring is also supported:

```javascript
const {
  PORT,
  DATABASE_URL
} = process.env;
```

### Audit limitations

Static scanning cannot reliably discover:

- Dynamic property access.
- Every configuration wrapper.
- External package configuration.
- Runtime-generated environment names.
- All comments and string-literal false positives.

Audit results require manual review.

### Audit commands

```bash
node config/env.schema.js

node config/env.schema.js . —strict
```

Strict mode identifies undocumented source references. It does not automatically verify schema entries.

—

## 8. Environment Variables and Secrets

Sensitive configuration must never be committed to Git.

Potential environment variables include:

```text
NODE_ENV
PORT
HOST
APP_URL

DATABASE_URL
DB_CLIENT
DB_HOST
DB_PORT
DB_NAME
DB_USER
DB_PASSWORD

SESSION_SECRET
JWT_SECRET
JWT_REFRESH_SECRET

COOKIE_SECURE
COOKIE_SAME_SITE

CORS_ORIGIN
ALLOWED_ORIGINS
TRUST_PROXY
TRUST_PROXY_HOPS

RATE_LIMIT_WINDOW_MS
RATE_LIMIT_MAX

LOG_LEVEL
LOG_FORMAT

AI_API_KEY
AI_API_URL
AI_MODEL

SMTP_HOST
SMTP_PORT
SMTP_USER
SMTP_PASSWORD
SMTP_FROM

REDIS_URL

STORAGE_DRIVER
S3_BUCKET
S3_REGION
S3_ACCESS_KEY_ID
S3_SECRET_ACCESS_KEY

ADMIN_TOKEN

PAYMENT_SECRET_KEY
PAYMENT_WEBHOOK_SECRET
```

These are candidate configuration names, not confirmation that every integration is implemented.

### Secret handling rules

1. Never commit production credentials.
2. Never print secret values in logs.
3. Never expose server-side secrets to frontend JavaScript.
4. Never use production credentials in automated tests.
5. Use independent session, JWT and refresh-token secrets.
6. Rotate credentials when compromise is suspected.
7. Reject unresolved placeholder secrets in production.
8. Restrict access to deployment secrets.

—

## 9. Render Deployment

MedOrbits uses Render for application deployment.

### Recommended environment settings

```text
NODE_ENV=production
HOST=0.0.0.0
PORT=<Render-provided-port>
LOG_LEVEL=info
COOKIE_SECURE=true
FORCE_HTTPS=true
```

Use Render’s environment configuration rather than hardcoding deployment secrets.

### Deployment checklist

- [ ] Set NODE_ENV to production.
- [ ] Configure the correct listening port.
- [ ] Configure the correct trusted proxy topology.
- [ ] Configure production CORS origins.
- [ ] Configure database credentials.
- [ ] Configure session secrets.
- [ ] Enable secure cookies.
- [ ] Validate production secrets at startup.
- [ ] Verify database connectivity.
- [ ] Verify application health endpoints.
- [ ] Confirm that sensitive values are redacted from logs.

—

## 10. Security Requirements

The configuration system must follow these principles.

### HTTP security

- HTTPS in production.
- Explicit CORS allowlists.
- Secure cookie settings.
- Appropriate proxy trust.
- Request and header timeouts.
- Security headers through implemented middleware.

### Database security

- Dedicated database credentials.
- Restricted database permissions.
- Connection pool limits.
- Connection timeouts.
- TLS where required by the database deployment.

### Authentication security

- Strong session secrets.
- Independent JWT secrets.
- Secure refresh-token handling.
- HttpOnly cookies where applicable.
- Appropriate session expiration.

### Logging security

Never log:

- Passwords.
- Session secrets.
- JWT secrets.
- API keys.
- Payment credentials.
- Database connection strings.
- Administrative tokens.

—

## 11. Testing

Configuration testing should cover:

| Test | Expected result |
|—|—|
| Valid configuration | Pass |
| Invalid port | Fail |
| Missing required production secret | Fail |
| Weak session secret | Fail |
| Invalid CORS origin | Fail |
| Unsupported NODE_ENV | Fail |
| Unknown configuration property | Fail |
| Unverified schema entry | Not enforced |
| Production database in test mode | Fail |

### Recommended commands

```bash
npm test

npm run test:config

npm run config:audit
```

These commands must be registered in the root package.json or the appropriate package manifest.

—

## 12. CI/CD Requirements

Before deployment, the CI/CD pipeline should:

1. Install dependencies.
2. Validate JSON syntax.
3. Run configuration schema tests.
4. Run environment audit.
5. Run application tests.
6. Perform security and dependency checks.
7. Build the application.
8. Deploy only after successful checks.

Do not print secret values in CI logs.

—

## 13. Configuration Change Policy

All configuration changes should be reviewed before production deployment.

Required review:

- Environment compatibility.
- Security implications.
- Database impact.
- CORS implications.
- Session behavior.
- Logging behavior.
- Backward compatibility.

Do not change a candidate variable to verified without source-code evidence.

—

## 14. Maintenance

The configuration module should be reviewed whenever:

- A new environment variable is introduced.
- A new integration is enabled.
- Database drivers change.
- Authentication mechanisms change.
- Deployment infrastructure changes.
- Production security requirements change.

Keep the JavaScript registry and JSON Schema synchronized.

—

## 15. Production Readiness

Configuration readiness is not equivalent to application security.

The following must be implemented and independently verified:

- [ ] Configuration loader.
- [ ] Runtime validator.
- [ ] JSON Schema integration.
- [ ] Environment source audit.
- [ ] Secret validation.
- [ ] Production security middleware.
- [ ] Database connection validation.
- [ ] Test isolation.
- [ ] CI/CD validation.
- [ ] Deployment health checks.

—

## 16. Version History

| Version | Changes |
|—|—|
| 1.0.0 | Initial configuration architecture |
| 1.1.0 | Improved environment schema, audit and production configuration documentation |

—

**MedOrbits Configuration System**

Centralized Configuration | Environment Validation | Security Auditing | Deployment Readiness

Copyright © MedOrbits. All rights reserved.
