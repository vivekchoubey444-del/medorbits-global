# MedOrbits Global — Local Development Guide

**Document:** `docs/deployment/local-development.md`  
**Project:** MedOrbits Global  
**Version:** 1.0.0  
**Classification:** Internal Developer Documentation  
**Status:** Development setup reference  
**Owner:** Engineering Team

—

## 1. Purpose

This document explains how to configure and run MedOrbits Global in a local development environment.

It provides instructions for:

- Preparing the development workstation.
- Cloning the repository.
- Installing dependencies.
- Configuring environment variables.
- Starting the backend.
- Starting the frontend.
- Connecting the database.
- Running tests and builds.
- Debugging application errors.
- Managing local development data.
- Maintaining secure development practices.

**Important:** This guide describes the intended development workflow. Actual commands, ports, scripts, and configuration must be checked against the current repository files before execution.

## 2. Development Environment

### 2.1 Recommended Software

| Software | Requirement | Purpose |
|—|—|—|
| Node.js | 20 or later | JavaScript runtime |
| npm | Compatible with project lockfile | Dependency management |
| Git | Recent stable version | Source control |
| Visual Studio Code | Recent stable version | Development editor |
| Database server | Confirm project engine | Data persistence |
| Modern browser | Current stable version | Frontend testing |
| Python | Optional | Data scripts and utilities |

Use the Node.js version specified by the repository configuration when it differs from this general recommendation.

### 2.2 Recommended VS Code Extensions

- ESLint.
- Prettier.
- EditorConfig.
- GitLens.
- Error Lens.
- SQLTools or a database-specific extension.
- REST Client.
- YAML.
- Markdown All in One.

Only install extensions from trusted publishers.

## 3. Repository Structure

The following is a conceptual representation of the MedOrbits Global repository.

```text
MedOrbits/
├── apps/
│   └── web/
├── assets/
├── config/
├── database/
├── data/
├── docs/
│   ├── architecture/
│   ├── api/
│   ├── database/
│   ├── deployment/
│   └── security/
├── education/
├── function/
├── public/
├── routes/
├── src/
├── tests/
├── tools/
├── .editorconfig
├── .gitignore
├── package.json
├── package-lock.json
└── server.js
```

This structure is illustrative. Use the actual repository tree as the source of truth.

The project may contain separate frontend and backend applications, so identify their respective package manifests before installing dependencies.

## 4. Clone the Repository

Open a terminal and navigate to the directory where you keep development projects.

```bash
git clone https://github.com/vivekchoubey366-dot/Ghar.git
```

**Important:** This URL is the previously referenced Ghar repository, not a verified MedOrbits repository URL. Replace it with the canonical MedOrbits repository address before cloning.

Navigate into the actual project directory:

```bash
cd MedOrbits
```

Check the current branch and working tree:

```bash
git status
git branch —show-current
```

## 5. Verify the Runtime

Check installed versions:

```bash
node —version
npm —version
git —version
```

Confirm compatibility with:

- `package.json`
- `.nvmrc`, if present
- `.node-version`, if present
- CI workflow configuration
- Deployment runtime configuration

If the project uses Node.js version 20 or later, ensure that the local runtime meets that requirement.

## 6. Install Dependencies

### 6.1 Root Application

If the root directory contains `package.json` and `package-lock.json`:

```bash
npm ci
```

`npm ci` installs dependencies from the lockfile and is preferred for reproducible installations.

### 6.2 Frontend Application

If the frontend is located at `apps/web`:

```bash
cd apps/web
npm ci
```

Return to the repository root when required:

```bash
cd ../..
```

### 6.3 Dependency Installation Rules

- Do not delete the lockfile to resolve installation errors.
- Do not install packages globally unless necessary.
- Keep dependency versions controlled.
- Review package changes before committing.
- Avoid force-upgrading dependencies without testing.

## 7. Environment Configuration

Environment variables must be configured separately for each application.

### 7.1 Root Environment

If the backend provides an `.env.example`:

```bash
cp .env.example .env
```

### 7.2 Frontend Environment

If `apps/web/.env.example` exists:

```bash
cp apps/web/.env.example apps/web/.env
```

If the frontend uses Vite, only variables intended for browser exposure should use the configured public prefix, commonly `VITE_`.

Never expose server-side credentials through frontend environment variables.

### 7.3 Example Backend Configuration

```env
NODE_ENV=development
PORT=3000

DATABASE_URL=replace_with_local_database_url

SESSION_SECRET=replace_with_a_long_random_secret

API_BASE_URL=http://localhost:3000/api
```

These names are illustrative. Use the actual variable names required by the backend configuration.

### 7.4 Example Vite Configuration

```env
VITE_API_BASE_URL=http://localhost:3000/api
```

Only use this variable if the frontend code reads `import.meta.env.VITE_API_BASE_URL`.

### 7.5 Environment Security

- Never commit `.env` files.
- Keep `.env.example` free of real secrets.
- Use different credentials for local and production environments.
- Never copy production database credentials into local development.
- Generate strong local session secrets.
- Rotate any credential that has been accidentally exposed.

## 8. Database Setup

The actual database engine must be confirmed from the project configuration.

Possible choices include:

- MySQL.
- PostgreSQL.

Do not configure both unless the application intentionally supports both.

### 8.1 Database Preparation

Before running the application:

1. Install or start the selected database server.
2. Create a dedicated local development database.
3. Create an application database user.
4. Grant only the required permissions.
5. Configure the connection settings.
6. Verify database connectivity.

Use a dedicated local database instead of a production database.

### 8.2 Database Migrations

Review:

`docs/database/migrations.md`

After confirming the project’s migration framework, run its configured migration command.

Do not assume that a command such as `npm run migrate` exists until it appears in `package.json`.

### 8.3 Seed Data

If the project has seed scripts:

- Use synthetic development data.
- Avoid real applicant records.
- Avoid real identity documents.
- Avoid production credentials.
- Keep seed operations repeatable where possible.

## 9. Start the Backend

Identify the backend entry point and available npm scripts.

Inspect:

```bash
npm run
```

If the root package defines a development script:

```bash
npm run dev
```

If the application defines only a start script:

```bash
npm start
```

The actual command depends on the root `package.json`.

Expected local address, if the application uses port 3000:

```text
http://localhost:3000
```

Do not assume the server is healthy merely because the terminal reports that it started.

Check the application logs and health endpoint if one is configured.

## 10. Start the Frontend

If the frontend is a Vite application located in `apps/web`:

```bash
cd apps/web
npm run dev
```

Vite commonly serves the development application at:

```text
http://localhost:5173
```

The actual port may differ if configured in `vite.config.ts` or if the default port is already occupied.

Keep the frontend and backend running in separate terminal sessions unless the repository provides a combined development command.

## 11. Verify Frontend and Backend Connectivity

Confirm that:

- The frontend uses the correct API base URL.
- The backend listens on the expected port.
- CORS permits the local frontend origin.
- Required environment variables are loaded.
- API routes are mounted correctly.
- Authentication requests use the correct session or token mechanism.

Example API base URL:

```text
http://localhost:3000/api
```

This is an example, not a verified endpoint configuration.

Use the actual API paths defined in the backend.

## 12. Running Tests

Inspect available scripts:

```bash
npm run
```

Common commands, only when configured:

```bash
npm test
npm run lint
npm run build
```

For a separate frontend application:

```bash
cd apps/web
npm test
npm run lint
npm run build
```

Do not assume every package defines all these scripts.

### 12.1 Recommended Test Coverage

- Backend unit tests.
- API integration tests.
- Repository tests.
- Database migration tests.
- Frontend component tests.
- Authentication tests.
- Authorization tests.
- Form validation tests.
- Accessibility checks.
- End-to-end application workflows.

Use isolated test databases and synthetic data.

## 13. Code Quality and Formatting

Before committing changes, run the quality checks configured by the project.

Recommended checks:

- ESLint.
- Prettier.
- TypeScript compilation.
- Unit tests.
- Integration tests.
- Build validation.
- Dependency vulnerability review.

Do not automatically fix every lint or audit warning without understanding the consequences.

## 14. Working with Local Data

MedOrbits may use JSON-based education and admissions datasets.

Examples of possible data categories:

- Courses.
- Colleges.
- Universities.
- Entrance examinations.
- Scholarships.
- Admission processes.
- Eligibility criteria.
- Fees.
- Important dates.
- Official notifications.

When editing JSON files:

1. Preserve valid JSON syntax.
2. Maintain existing property naming conventions.
3. Validate required fields.
4. Avoid duplicate identifiers.
5. Keep source references where applicable.
6. Distinguish sample information from verified official information.
7. Do not include private applicant information.

For current admission information, verify dates, eligibility, fees, seat matrices, and official notices against authoritative sources before publication.

## 15. Frontend Development Guidelines

Follow the project’s shared design system and accessibility standards.

Recommended practices:

- Use reusable components.
- Maintain responsive layouts.
- Avoid horizontal overflow.
- Preserve readable typography.
- Use semantic HTML.
- Provide accessible form labels.
- Support keyboard navigation.
- Display clear loading and error states.
- Avoid exposing internal API errors.
- Use consistent spacing and design tokens.

For MedOrbits public-facing pages, follow the established premium visual direction:

- Forest green.
- Champagne gold.
- Warm cream.
- Sand.
- Sage.
- Soft blue-grey.
- Lavender and peach accents where appropriate.

Avoid pure-white or transparent sections where the established design system requires a visible tinted background.

## 16. Backend Development Guidelines

Follow the project’s established backend architecture.

Recommended separation:

```text
src/
├── routes/
├── controllers/
├── services/
├── repositories/
├── middleware/
├── validators/
├── models/
├── integrations/
├── config/
└── utils/
```

Responsibilities:

| Layer | Responsibility |
|—|—|
| Routes | HTTP endpoint registration |
| Controllers | Request and response handling |
| Services | Business logic |
| Repositories | Database access |
| Middleware | Authentication and request processing |
| Validators | Input validation |
| Models | Data structures and domain representation |
| Integrations | External service communication |
| Config | Environment and application configuration |
| Utils | Shared utilities |

Use the actual repository architecture if it differs from this example.

## 17. File Upload Development

For document-upload workflows:

- Validate file size.
- Validate file content.
- Restrict permitted file types.
- Generate safe storage identifiers.
- Store private files outside public web roots.
- Avoid trusting client-provided filenames.
- Apply malware scanning where supported.
- Enforce user ownership and authorization.
- Avoid committing uploaded test documents.

Use synthetic documents for local development.

## 18. Security During Local Development

Local development must follow the same fundamental security principles as production.

### Required Practices

- Use separate development credentials.
- Keep secrets outside version control.
- Use local-only database accounts.
- Avoid public exposure of development servers.
- Protect session configuration.
- Validate all user input.
- Enforce authorization in backend services.
- Avoid logging personal information.
- Keep dependencies updated.
- Use synthetic development data.

### Prohibited Practices

- Disabling authentication to make testing easier.
- Using production user credentials locally.
- Publishing `.env` files.
- Storing real applicant documents in Git.
- Exposing database ports publicly without a clear requirement.
- Returning stack traces to public clients.

## 19. Git Workflow

Before starting work:

```bash
git status
git pull
```

Create a feature branch:

```bash
git switch -c feature/short-description
```

After making changes:

```bash
git status
git diff
```

Run relevant tests and quality checks before committing.

Example commit:

```bash
git add .
git commit -m “feat: improve admission application workflow”
```

Push the branch:

```bash
git push -u origin feature/short-description
```

Use the repository’s approved branching and pull-request policy.

Do not commit generated secrets, private documents, local database files, or temporary build artifacts.

## 20. Common Local Development Problems

### 20.1 Port Already in Use

Symptoms:

```text
EADDRINUSE
```

Check which process is using the configured port and stop only the process you own or are authorized to stop.

Alternatively, configure a different local development port.

### 20.2 Missing Environment Variable

Check:

- Correct `.env` location.
- Environment variable spelling.
- Application startup order.
- Configuration loader.
- Frontend versus backend variable prefix.
- Whether the process was restarted.

Never solve missing configuration by embedding real secrets in source code.

### 20.3 Database Connection Refused

Check:

- Database server status.
- Hostname.
- Port.
- Database name.
- User permissions.
- Network configuration.
- Environment settings.

### 20.4 CORS Failure

Check:

- Actual frontend origin.
- Backend allowed-origin configuration.
- Preflight `OPTIONS` handling.
- Credential settings.
- Cookie configuration.
- HTTP versus HTTPS.

Do not use unrestricted wildcard CORS for authenticated production APIs.

### 20.5 Missing Route Handler

Example:

```text
Route.get() requires a callback function
but got a [object Undefined]
```

Check:

- Controller exports.
- Import paths.
- Function names.
- Route registration.
- Circular dependencies.

### 20.6 Invalid Wildcard Route

Example:

```text
PathError [TypeError]: Missing parameter name
```

Review route patterns against the installed Express and `path-to-regexp` versions.

Do not blindly change every wildcard route.

### 20.7 Frontend Cannot Reach Backend

Check:

- API base URL.
- Backend status.
- CORS.
- Local ports.
- Browser Network panel.
- Proxy configuration.
- Request path.

### 20.8 Dependency Installation Failure

Check:

```bash
node —version
npm —version
npm ls
```

If a lockfile is available and valid:

```bash
npm ci
```

Do not delete the lockfile as a routine troubleshooting step.

## 21. Development Completion Checklist

Before considering a local development task complete:

### Environment

- [ ] Correct Node.js version.
- [ ] Dependencies installed.
- [ ] Environment variables configured.
- [ ] Database connection verified.
- [ ] No production credentials used.

### Application

- [ ] Backend starts successfully.
- [ ] Frontend starts successfully.
- [ ] API communication verified.
- [ ] Relevant routes tested.
- [ ] Error handling reviewed.

### Quality

- [ ] Lint checks pass where configured.
- [ ] Tests pass where configured.
- [ ] Build succeeds where configured.
- [ ] No unexpected console errors.
- [ ] No unintended generated files.

### Security

- [ ] No secrets committed.
- [ ] No private user data used.
- [ ] Authentication and authorization preserved.
- [ ] Uploaded test files handled safely.
- [ ] Dependencies reviewed.

### Git

- [ ] Changes reviewed.
- [ ] Correct branch selected.
- [ ] Commit message meaningful.
- [ ] Unrelated files excluded.

## 22. Related Documentation

| Document | Purpose |
|—|—|
| `docs/deployment/README.md` | Deployment documentation index |
| `docs/architecture/README.md` | Architecture documentation |
| `docs/architecture/overview.md` | System architecture |
| `docs/database/README.md` | Database documentation |
| `docs/database/schema.md` | Database schema |
| `docs/database/migrations.md` | Migration standards |
| `docs/api/README.md` | API documentation |
| `docs/security/README.md` | Security documentation |
| `docs/security/troubleshooting.md` | Technical troubleshooting |
| `docs/security/incident-response.md` | Incident response |

## 23. Definition of Done

A local development environment is considered ready when:

1. Required runtime versions are installed.
2. Dependencies install successfully.
3. Environment configuration is complete.
4. The local database is available where required.
5. Backend startup succeeds.
6. Frontend startup succeeds.
7. Frontend and backend communicate correctly.
8. Relevant tests pass.
9. No production credentials or private data are used.
10. Development instructions match the actual repository.

—

**Development principle:** Maintain a reproducible, isolated, secure local environment that mirrors the relevant application behavior without exposing production data or credentials.
