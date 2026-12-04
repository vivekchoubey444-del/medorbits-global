
# MedOrbits Configuration

This directory contains environment-specific configuration files, environment variable definitions, and configuration validation utilities for the MedOrbits application.

## Directory Structure

```text
config/
├── README.md
├── package.json
├── development.json
├── production.json
├── testing.json
├── env.schema.js
└── env.schema.json
```

## Configuration Files

| File | Purpose |
|—|—|
| `development.json` | Local development configuration |
| `production.json` | Production deployment configuration |
| `testing.json` | Automated testing and CI configuration |
| `env.schema.js` | JavaScript environment validation module |
| `env.schema.json` | JSON Schema for environment variables |
| `package.json` | Configuration package metadata and validation scripts |

## Environment Selection

The application should select its configuration using `NODE_ENV`.

| Environment | `NODE_ENV` | Configuration |
|—|—|—|
| Development | `development` | `development.json` |
| Production | `production` | `production.json` |
| Testing | `test` | `testing.json` |

Example:

```bash
NODE_ENV=development
```

For production:

```bash
NODE_ENV=production
```

For automated tests:

```bash
NODE_ENV=test
```

The application must explicitly implement environment-based configuration loading. These files do not automatically load themselves.

## Environment Variables

Sensitive values must be supplied through the hosting environment or a secure secrets manager.

Common variables include:

| Variable | Purpose |
|—|—|
| `NODE_ENV` | Application environment |
| `PORT` | Server listening port |
| `APP_URL` | Public application URL |
| `APP_VERSION` | Application version |
| `DATABASE_URL` | Production database connection |
| `TEST_DATABASE_URL` | Dedicated test database connection |
| `SESSION_SECRET` | Production session signing secret |
| `TEST_SESSION_SECRET` | Test session signing secret |
| `JWT_SECRET` | Access-token signing secret |
| `JWT_REFRESH_SECRET` | Refresh-token signing secret |
| `CORS_ORIGINS` | Permitted frontend origins |
| `AI_API_KEY` | AI provider credential |
| `AI_API_URL` | AI provider endpoint |
| `AI_MODEL` | AI model identifier |
| `SMTP_HOST` | Email server hostname |
| `SMTP_PORT` | Email server port |
| `SMTP_USER` | Email account username |
| `SMTP_PASSWORD` | Email account password |
| `SMTP_FROM` | Sender email address |
| `S3_BUCKET` | Object storage bucket |
| `S3_REGION` | Object storage region |
| `S3_ACCESS_KEY_ID` | Object storage access key |
| `S3_SECRET_ACCESS_KEY` | Object storage secret |
| `PAYMENT_PROVIDER` | Payment provider identifier |
| `PAYMENT_PUBLIC_KEY` | Payment public key |
| `PAYMENT_SECRET_KEY` | Payment private key |
| `PAYMENT_WEBHOOK_SECRET` | Webhook signature verification secret |

The application must ensure that every referenced environment variable is actually supported by its configuration loader.

## Security Requirements

1. Never commit real API keys, passwords, tokens, or private certificates.
2. Never place production secrets in `development.json` or `testing.json`.
3. Keep production and testing databases separate.
4. Use independent access-token and refresh-token secrets.
5. Enable secure, HTTP-only cookies in production.
6. Restrict CORS to explicitly approved production origins.
7. Validate payment webhook signatures.
8. Store uploaded applicant documents outside publicly accessible directories.
9. Redact sensitive values from application logs.
10. Never expose server-side credentials to frontend JavaScript.

## Configuration Validation

Run validation from the repository root:

```bash
npm —prefix config run validate
```

Or from inside this directory:

```bash
npm run validate
```

The current package scripts check:

- Node.js availability.
- Required configuration files.
- JavaScript syntax in `env.schema.js`.
- JSON syntax in `development.json` and `env.schema.json`.

**Note:** JSON syntax validation does not establish that a configuration file is compatible with the application’s runtime configuration loader.

## Production Deployment Checklist

- [ ] Set `NODE_ENV=production`.
- [ ] Configure the production application URL.
- [ ] Configure the production database connection.
- [ ] Set strong, independent session and JWT secrets.
- [ ] Configure approved CORS origins.
- [ ] Enable secure cookies.
- [ ] Configure SMTP credentials.
- [ ] Configure private object storage.
- [ ] Configure payment credentials and webhook verification.
- [ ] Configure AI credentials if AI features are enabled.
- [ ] Verify database migrations.
- [ ] Verify health and readiness endpoints.
- [ ] Confirm that debug mode is disabled.
- [ ] Confirm that no test credentials are used in production.

## Testing Guidelines

- Use `NODE_ENV=test`.
- Use a dedicated test database.
- Mock external services wherever possible.
- Do not send real emails or payments during automated tests.
- Do not run destructive database operations against production.
- Clean up temporary test files after execution.

## Important Implementation Note

The configuration files in this directory are configuration definitions, not an automatic security boundary.

The application must implement and enforce:

- Configuration loading.
- Environment variable interpolation.
- Schema validation.
- Secret validation.
- Database connection handling.
- Upload validation and storage isolation.
- Email and payment provider selection.
- AI provider integration.
- Logging redaction.

Before deployment, verify that every configuration property is recognized by the actual MedOrbits application code.

## Maintenance

When adding a configuration property:

1. Update the relevant environment configuration files.
2. Update `env.schema.js` where applicable.
3. Update `env.schema.json` where applicable.
4. Update the application’s configuration loader.
5. Add or update automated tests.
6. Document any new environment variables.
7. Verify development, testing, and production behavior.

—

**Project:** MedOrbits  
**Directory:** `config/`  
**Purpose:** Centralized application configuration and environment validation
