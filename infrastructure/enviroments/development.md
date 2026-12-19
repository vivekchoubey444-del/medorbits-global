# MedOrbits Global — Development Environment

**File:** `infrastructure/enviroments/development.md`  
**Version:** 1.0.0  
**Environment:** Development  
**Runtime:** Node.js >=20  
**Backend:** Node.js / Express  
**Frontend:** Vite / TypeScript (if applicable)  
**Database:** MySQL / InnoDB  
**Package Manager:** npm  
**Status:** Development Configuration Baseline  
**Classification:** Internal

—

## 1. Purpose

This document defines the local development environment for MedOrbits Global.

It establishes standards for:

- Local development setup.
- Runtime configuration.
- Backend execution.
- Frontend execution.
- MySQL database connectivity.
- Environment variables.
- Dependency management.
- Testing and validation.
- Debugging.
- Code quality.
- Security.
- Developer workflows.

The development environment must remain isolated from staging and production infrastructure.

## 2. Environment Architecture

```text
Developer Workstation
        |
        v
   Git Repository
        |
        v
  Node.js Runtime
        |
   +-—+-—+
   |         |
   v         v
Backend   Frontend
Express   Vite
   |         |
   +-—+-—+
        |
        v
   Local MySQL
        |
        v
 Local Test Data
```

This is the intended local architecture. Actual application directories and startup commands must match the repository.

## 3. Development Environment Principles

1. Use supported Node.js versions.
2. Keep dependencies reproducible.
3. Never use production credentials locally.
4. Use isolated development databases.
5. Keep secrets outside Git.
6. Validate code before committing.
7. Use synthetic or authorized test data.
8. Keep API and frontend configurations consistent.
9. Document local setup changes.
10. Do not execute destructive operations against production.

## 4. System Requirements

Recommended baseline:

| Component | Requirement |
|—|—|
| Operating system | Windows, macOS or Linux |
| Node.js | >=20 |
| npm | Compatible with project lockfile |
| Git | Current supported version |
| MySQL | Compatible MySQL 8.x release |
| Editor | Visual Studio Code or equivalent |
| Browser | Current Chrome, Firefox, Safari or Edge |

These are development recommendations. Verify exact dependency compatibility before selecting runtime versions.

## 5. Repository Setup

Clone the verified MedOrbits repository:

```bash
git clone <MEDORBITS_REPOSITORY_URL>
cd <MEDORBITS_PROJECT_DIRECTORY>
```

Inspect the project:

```bash
git status
git branch —show-current
git log -5 —oneline
```

Do not substitute another project’s repository URL.

### Install dependencies

For a root npm project:

```bash
npm ci
```

For a separately managed frontend:

```bash
cd apps/web
npm ci
```

Use the repository’s actual workspace and lockfile strategy. Do not independently install dependencies in a workspace when the root lockfile manages them.

## 6. Node.js Configuration

The project requires Node.js 20 or later.

Verify:

```bash
node —version
npm —version
```

Example `package.json` requirement:

```json
{
  “engines”: {
    “node”: “>=20.0.0”
  }
}
```

Prefer a supported Node.js LTS version for development and deployment consistency.

Avoid switching Node.js versions without validating native modules and dependency compatibility.

## 7. Environment Variables

Create a local environment file from the appropriate example template.

Example:

```bash
cp .env.example .env
```

If the application has separate frontend and backend configuration, use the relevant environment templates for each application.

Never commit `.env`.

### Example development configuration

```dotenv
NODE_ENV=development
APP_ENV=development

PORT=3000

DATABASE_HOST=127.0.0.1
DATABASE_PORT=3306
DATABASE_NAME=medorbits_development
DATABASE_USER=medorbits_dev
DATABASE_PASSWORD=<local-development-password>

SESSION_SECRET=<local-random-secret>
JWT_SECRET=<local-random-secret>

LOG_LEVEL=debug
```

This is an illustrative configuration. The actual variable names must match the application’s configuration loader and database driver.

### Optional integration variables

```dotenv
AI_API_KEY=
AI_API_URL=
AI_MODEL=

PAYMENT_SECRET_KEY=
PAYMENT_WEBHOOK_SECRET=

EMAIL_PROVIDER_API_KEY=
SMS_PROVIDER_API_KEY=
```

Leave integrations disabled until they are configured.

Use sandbox credentials for external services during development.

### Environment security

- Never commit `.env`.
- Never paste credentials into source files.
- Do not reuse production secrets.
- Do not expose backend secrets through frontend variables.
- Do not print secrets in debug logs.
- Rotate any accidentally exposed credential.

## 8. MySQL Development Database

Use a dedicated local MySQL database.

Example:

```sql
CREATE DATABASE medorbits_development
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

Create a restricted development user:

```sql
CREATE USER ‘medorbits_dev’@‘localhost’
IDENTIFIED BY ‘<strong-local-password>’;
```

Grant permissions only on the development database:

```sql
GRANT ALL PRIVILEGES
ON medorbits_development.*
TO ‘medorbits_dev’@‘localhost’;
```

Verify connectivity:

```bash
mysql -u medorbits_dev -p medorbits_development
```

### Database requirements

- Use a dedicated database.
- Use synthetic development data.
- Apply migrations through the project’s migration system.
- Maintain referential integrity.
- Avoid hardcoded database credentials.
- Never point development scripts at production.

The SQL above assumes a compatible MySQL installation and a localhost database account. Adapt host and permissions to the actual local setup.

## 9. Backend Development

The backend uses Node.js and Express.

Typical commands:

```bash
npm run dev
```

Or, if the root package provides a start command:

```bash
npm start
```

Use only scripts defined in the actual `package.json`.

### Backend development requirements

- Centralized configuration.
- Input validation.
- Consistent error responses.
- Authentication and authorization.
- Database transaction management.
- Structured logging.
- Request size limits.
- Rate limiting where appropriate.
- Graceful shutdown.
- Health endpoints.

### API development standards

- Validate all external input.
- Use parameterized SQL queries.
- Avoid leaking stack traces in API responses.
- Apply access control to protected routes.
- Keep controllers focused on request handling.
- Keep database operations in repositories.
- Keep validation rules separate from business logic.

## 10. Frontend Development

If the frontend is maintained under:

```text
/apps/web/
```

Navigate to the frontend directory:

```bash
cd apps/web
```

Install dependencies if independently managed:

```bash
npm ci
```

Start the development server:

```bash
npm run dev
```

Build:

```bash
npm run build
```

Run frontend checks:

```bash
npm run lint
```

The commands above depend on the scripts actually present in the frontend package manifest.

### Frontend requirements

- Responsive layouts.
- Accessible controls.
- Valid API configuration.
- Secure authentication flows.
- Consistent error handling.
- No exposed private API keys.
- Appropriate loading and empty states.
- Safe form submission.
- Input validation.

### Design system

Follow the MedOrbits visual design baseline:

| Token | Color |
|—|—|
| Forest green | `#162D25` |
| Deep green | `#203B30` |
| Champagne gold | `#D6B779` |
| Warm cream | `#F5EBD8` |
| Warm sand | `#E8DDC9` |

Use tinted backgrounds and maintain strong text contrast. Avoid pure-white or transparent content sections in the website design.

## 11. Frontend and Backend Connectivity

Configure the frontend API base URL using the project’s supported environment variable.

Example:

```dotenv
VITE_API_BASE_URL=http://localhost:3000
```

Vite exposes variables prefixed with `VITE_` to browser code.

Never place secrets in these variables.

### Connectivity checks

- Confirm backend startup.
- Confirm frontend startup.
- Verify the API base URL.
- Verify CORS configuration.
- Test browser network requests.
- Validate authentication cookies or tokens.
- Confirm error handling for unavailable APIs.

## 12. Development Data

Use synthetic data for local development.

Potential data categories:

- Courses.
- Colleges.
- Universities.
- Admission sessions.
- Entrance examinations.
- Scholarships.
- Student applications.
- Documents.
- Job listings.
- Recruitment records.
- Testimonials.
- Frequently asked questions.

### Data handling rules

- Do not import unnecessary personal information.
- Do not copy production credentials.
- Mask sensitive test information.
- Avoid real payment transactions.
- Keep fixtures version-controlled only when they contain safe data.

## 13. Testing Strategy

Development changes should be validated before committing.

### Backend tests

- Unit tests.
- Controller tests.
- Repository tests.
- Validator tests.
- API integration tests.
- Authentication tests.
- Authorization tests.
- Database transaction tests.

### Frontend tests

- Component tests.
- Form validation tests.
- Routing tests.
- API integration tests.
- Accessibility tests.
- Responsive layout tests.

### General checks

```bash
npm test
npm run lint
npm run build
```

Run only scripts that are actually configured.

If a check is unavailable, document that limitation rather than reporting it as passed.

## 14. Code Quality

Maintain consistent code quality across the repository.

Requirements:

- Clear naming.
- Small reusable modules.
- Consistent formatting.
- Explicit error handling.
- No unused imports.
- No duplicated business logic.
- Valid TypeScript types where applicable.
- Dependency review.
- Appropriate automated tests.

Review changes before committing:

```bash
git diff —check
git status
git diff
```

## 15. Git Workflow

Recommended development workflow:

```text
Main Branch
    |
    v
Feature Branch
    |
    v
Implementation
    |
    v
Local Testing
    |
    v
Code Review
    |
    v
Pull Request
    |
    v
CI Validation
    |
    v
Merge
```

Example:

```bash
git switch -c feature/admission-workflow
```

After implementation:

```bash
git status
git diff —check
git add .
git commit -m “feat: improve admission workflow”
git push -u origin feature/admission-workflow
```

Avoid committing:

- `.env` files.
- Secrets.
- Local database dumps.
- Temporary uploads.
- Build artifacts unless explicitly required.
- Private student documents.
- Local logs.

## 16. Logging and Debugging

Use structured logging.

Recommended development log categories:

- Application startup.
- API requests.
- Validation failures.
- Database errors.
- Authentication events.
- Background job status.
- External integration failures.

Do not log:

- Passwords.
- Access tokens.
- Session secrets.
- Payment credentials.
- Full sensitive documents.
- Unnecessary personal information.

### Debugging sequence

1. Reproduce the issue locally.
2. Identify the failing component.
3. Inspect relevant logs.
4. Check environment variables without revealing values.
5. Verify database connectivity.
6. Validate API request and response.
7. Write or update a regression test.
8. Confirm the fix.

## 17. Security Requirements

Development environments must follow secure engineering practices.

- Use restricted database users.
- Validate request inputs.
- Use parameterized queries.
- Apply secure session configuration.
- Protect authentication tokens.
- Restrict CORS.
- Avoid unsafe file uploads.
- Review dependencies.
- Keep secrets outside Git.
- Use sandbox integrations.
- Do not expose development services publicly without access controls.

## 18. Local Health Checks

Recommended endpoints:

```text
/health
/health/live
/health/ready
```

Their implementation must be verified before relying on them.

Development checks should identify:

- Application startup.
- Database connectivity.
- Configuration errors.
- Dependency availability.

Do not make local application startup dependent on optional external integrations unless they are required for the current task.

## 19. Common Development Problems

| Problem | Possible cause | Action |
|—|—|—|
| Node version error | Unsupported runtime | Verify Node.js version |
| npm install failure | Lockfile or dependency conflict | Review npm logs |
| Port already in use | Another process listening | Select an available port |
| Database connection refused | MySQL unavailable | Start and verify MySQL |
| Access denied | Incorrect credentials or grants | Review local DB permissions |
| API request blocked | CORS configuration | Verify allowed origins |
| Route callback undefined | Incorrect route export/import | Review route and controller contracts |
| Frontend build failure | TypeScript or dependency error | Inspect build output |
| Missing environment variable | Configuration incomplete | Verify local environment template |

Do not resolve dependency errors by blindly forcing incompatible package versions.

## 20. Development Readiness Checklist

### Workstation

- [ ] Git installed.
- [ ] Node.js installed.
- [ ] npm available.
- [ ] Repository cloned.
- [ ] Dependencies installed.

### Backend

- [ ] Environment configuration loaded.
- [ ] Express application starts.
- [ ] Routes mount correctly.
- [ ] API responds.
- [ ] Error handling works.

### Frontend

- [ ] Dependencies installed.
- [ ] Development server starts.
- [ ] API URL configured.
- [ ] Frontend build succeeds.
- [ ] Responsive layout checked.

### Database

- [ ] Local MySQL installed.
- [ ] Development database created.
- [ ] Restricted user configured.
- [ ] Connection verified.
- [ ] Migrations applied.

### Security and quality

- [ ] `.env` ignored by Git.
- [ ] No secrets committed.
- [ ] Tests executed.
- [ ] Lint checks executed.
- [ ] Git diff reviewed.

## 21. Related Infrastructure Documentation

| Document | Purpose |
|—|—|
| `../deployment/README.md` | Deployment architecture |
| `../deployment/staging.md` | Staging environment |
| `../deployment/production.md` | Production deployment |
| `../deployment/render.md` | Render hosting |
| `../deployment/rollback.md` | Deployment recovery |
| `../database/README.md` | Database architecture |
| `../database/maintenance.md` | Database maintenance |
| `../backup/README.md` | Backup and restore |
| `../monitoring/README.md` | Monitoring |
| `../queues/README.md` | Queue infrastructure |

## 22. Implementation Status

This document establishes the development environment baseline.

It does not confirm that:

- All dependencies are installed.
- Local MySQL is configured.
- All environment variables exist.
- Backend and frontend scripts match the examples.
- All tests are implemented.
- All health endpoints are available.
- External integrations are configured.

Verify actual repository files and local services before considering development setup complete.

## 23. Recommended Setup Order

1. Verify the MedOrbits repository.
2. Install the supported Node.js runtime.
3. Install dependencies using the correct lockfile.
4. Configure local environment variables.
5. Install and configure MySQL.
6. Create the development database.
7. Apply database migrations.
8. Start the backend.
9. Start the frontend.
10. Run automated tests.
11. Validate the main application workflows.
12. Create a feature branch before implementing changes.

—

**Maintainer:** MedOrbits Global Engineering  
**Environment:** Development  
**Runtime:** Node.js >=20  
**Database:** MySQL / InnoDB  
**Package Manager:** npm  
**Review Frequency:** When development tooling or project architecture changes
