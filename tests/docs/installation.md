# MedOrbits Installation Guide

**Project:** MedOrbits  
**Document:** Installation and Environment Setup  
**Version:** 1.0.0  
**Status:** Development documentation  
**Audience:** Developers, maintainers, QA engineers, and authorized contributors

—

## 1. Overview

This guide explains how to prepare a local MedOrbits development environment.

It covers:

- System requirements.
- Node.js and npm installation.
- Python environment setup.
- Repository cloning.
- Dependency installation.
- Environment variables.
- Database configuration.
- Backend installation.
- Frontend installation.
- Development server startup.
- Test execution.
- Production preparation.
- Troubleshooting.

This document describes the intended development workflow. Commands must be checked against the scripts, dependencies, and configuration actually present in the repository.

**Important:** Do not use production credentials, production databases, or live payment gateway credentials during local development or automated testing.

## 2. System requirements

### 2.1 Required software

| Software | Requirement | Purpose |
|—|—|—|
| Node.js | 22.19.0 baseline | Backend and JavaScript tooling |
| npm | 10.9.0 baseline | Dependency management |
| Python | 3.12 recommended | Data processing and Python tooling |
| Git | Recent stable version | Version control |
| VS Code | Recommended | Development environment |
| Database | Application-configured driver | Persistent storage |

The project’s root package configuration and lockfile are authoritative for supported runtime versions.

Do not install a database server until you have confirmed which database driver and connection configuration the application actually uses.

### 2.2 Recommended hardware

| Resource | Recommended |
|—|—|
| Processor | Modern 4-core CPU or better |
| RAM | 8 GB minimum; 16 GB recommended |
| Storage | 10 GB available for development tools and dependencies |
| Internet | Stable broadband connection |
| Display | 1366 × 768 or higher |

Actual requirements depend on the frontend build, database, and installed development tools.

## 3. Install Node.js

MedOrbits has used Node.js 22.19.0 as its development baseline.

### 3.1 Verify Node.js

```bash
node —version
npm —version
```

Expected baseline:

```text
v22.19.0
10.9.0
```

The versions may differ if the repository has since changed its runtime requirements.

### 3.2 Install using NVM

On Linux/macOS, install and use the version declared in `.nvmrc`:

```bash
nvm install
nvm use
```

Verify:

```bash
node —version
npm —version
```

On Windows, use an appropriate Node.js version manager or the official Node.js installer.

### 3.3 Runtime consistency

Check these files before changing the runtime:

```text
.nvmrc
package.json
package-lock.json
.github/workflows/
```

Keep local development and CI runtime versions compatible.

## 4. Install Git

Verify Git:

```bash
git —version
```

Configure your Git identity if necessary:

```bash
git config —global user.name “Your Name”
git config —global user.email “your-email@example.com”
```

Use an email address appropriate for your repository contribution policy.

## 5. Clone the repository

Use the repository’s verified GitHub URL.

Example:

```bash
git clone <YOUR_MEDORBITS_REPOSITORY_URL>
```

Enter the project directory:

```bash
cd MedOrbits
```

Inspect the current branch and working tree:

```bash
git status
git branch —show-current
```

Do not assume that a particular branch is the default branch. Check the repository configuration.

## 6. Install root dependencies

From the repository root:

```bash
npm install
```

For reproducible installations when `package-lock.json` is present:

```bash
npm ci
```

Prefer `npm ci` for clean CI installations.

### 6.1 Verify installation

```bash
npm ls —depth=0
```

Check for:

- Missing dependencies.
- Invalid package versions.
- Peer dependency conflicts.
- Unexpected package installation failures.

Do not automatically use `—force` or `—legacy-peer-deps` to suppress errors without understanding the dependency conflict.

## 7. Configure environment variables

The application may require environment-specific configuration.

### 7.1 Locate the environment template

Check for:

```text
.env.example
apps/web/.env.example
```

Use the template that corresponds to the application being configured.

### 7.2 Create the local environment file

Linux/macOS:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

If no root `.env.example` exists, create a local configuration using only variables supported by the actual application.

### 7.3 Example configuration

```dotenv
NODE_ENV=development
PORT=3000

DATABASE_URL=

SESSION_SECRET=

AI_API_KEY=

LOG_LEVEL=debug
```

This is an illustrative template, not a complete application configuration.

Do not add unsupported variables merely because they appear in this example.

### 7.4 Environment security

- Never commit `.env`.
- Never put real API keys in source files.
- Never expose backend secrets through frontend environment variables.
- Use separate development, test, and production credentials.
- Use strong local session secrets.
- Do not share credentials through Git commits or screenshots.

Check the ignore rules:

```bash
git check-ignore .env
```

If `.env` is not ignored, correct `.gitignore` before adding secrets.

## 8. Database installation and configuration

MedOrbits documentation has referenced both PostgreSQL and MySQL in different development contexts.

The active database must be determined from:

- `package.json`.
- Database configuration files.
- Repository and model implementations.
- Environment variable names.
- Existing migrations.
- Deployment configuration.

**Do not install or configure a database based only on an illustrative connection string.**

### 8.1 Identify the active database

Inspect the repository:

```bash
git grep -n “DATABASE_URL”
git grep -n “mysql”
git grep -n “postgres”
git grep -n “mongoose”
```

Review the actual database initialization module and the dependency declarations.

### 8.2 Configure the database

Once the database engine is confirmed:

1. Install the appropriate database server or use an approved development instance.
2. Create a dedicated development database.
3. Create a restricted application database user.
4. Configure the application connection string.
5. Apply the repository’s migrations.
6. Load required development fixtures.
7. Verify database connectivity.

### 8.3 Database safety

Never use production database credentials for development.

Never run destructive setup scripts against production.

Use a separate database for automated tests.

### 8.4 Verify database connectivity

Use the application’s actual database health check or connection verification script.

Do not assume that an HTTP health endpoint proves that database migrations or all required database operations are working.

## 9. Python environment installation

Python is used for supporting utilities and data-processing workflows where configured.

### 9.1 Verify Python

```bash
python —version
```

Recommended baseline:

```text
Python 3.12.x
```

### 9.2 Create a virtual environment

```bash
python -m venv .venv
```

Activate it.

Linux/macOS:

```bash
source .venv/bin/activate
```

Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

### 9.3 Upgrade pip

```bash
python -m pip install —upgrade pip
```

### 9.4 Install development requirements

```bash
pip install -r requirements-dev.txt
```

Install runtime Python dependencies when required:

```bash
pip install -r requirements.txt
```

### 9.5 Verify Python packages

```bash
pip check
```

Keep the virtual environment local and excluded from version control.

## 10. Frontend installation

The intended frontend workspace is:

```text
apps/
└── web/
    ├── package.json
    ├── index.html
    ├── vite.config.ts
    ├── tsconfig.json
    ├── eslint.config.js
    └── public/
```

Verify that the frontend package actually exists before running frontend-specific commands.

### 10.1 Install frontend dependencies

If `apps/web/package.json` exists:

```bash
cd apps/web
npm install
```

For reproducible installation:

```bash
npm ci
```

If the frontend is managed through npm workspaces, use the root workspace installation instead of installing duplicate dependencies.

### 10.2 Frontend environment

Check:

```text
apps/web/.env.example
```

A frontend environment might contain:

```dotenv
VITE_API_BASE_URL=http://localhost:3000/api
```

This is an example only. Use the actual variable names expected by the frontend.

**Security rule:** Vite variables prefixed with `VITE_` are exposed to browser-side code. Never put database passwords, session secrets, payment secrets, or private API keys in them.

### 10.3 Start the frontend

Use the scripts defined in `apps/web/package.json`.

A typical Vite command is:

```bash
npm run dev
```

The actual host and port depend on the Vite configuration.

## 11. Backend installation

The backend application should expose an Express application separately from the HTTP server startup.

Intended architecture:

```text
src/
├── app.js
└── server.js
```

### 11.1 Application initialization

`src/app.js` should:

- Initialize Express.
- Register middleware.
- Register routers.
- Configure error handling.
- Export the application instance.
- Avoid automatically opening a network port.

### 11.2 Server startup

`src/server.js` should:

- Load configuration.
- Initialize required infrastructure.
- Start the HTTP server.
- Handle graceful shutdown.
- Report startup failures safely.

### 11.3 Start the backend

From the repository root, use the actual package script.

For example:

```bash
npm run dev
```

This command is valid only if the root `package.json` defines it.

Alternatively, use the documented server entry point:

```bash
node src/server.js
```

Do not use this command unless that file exists and is the configured server entry point.

## 12. Start the complete development environment

If the backend and frontend are separate applications, start them independently unless a repository script coordinates both.

Example development layout:

```text
Backend:  http://localhost:3000
Frontend: http://localhost:5173
```

These are example addresses, not guaranteed project ports.

Verify:

- The backend starts successfully.
- The frontend starts successfully.
- The frontend can reach the backend.
- CORS is configured correctly.
- API requests use the intended base URL.
- No production credentials are loaded.
- Required database services are available.

## 13. Verify the installation

### 13.1 Inspect package scripts

```bash
npm run
```

Use the actual scripts listed by the repository.

### 13.2 Check backend health

If implemented:

```bash
curl -i http://localhost:3000/health
```

Check liveness:

```bash
curl -i http://localhost:3000/health/live
```

Check readiness:

```bash
curl -i http://localhost:3000/health/ready
```

A readiness endpoint may return 503 when a required dependency is unavailable.

Do not treat a successful liveness response as proof that the database or other infrastructure is ready.

### 13.3 Check frontend availability

Open the configured frontend development URL in a browser.

Verify:

- The application loads.
- Static assets load.
- Browser console has no unexpected errors.
- API calls reach the correct backend.
- Navigation works.
- Responsive layouts render correctly.

## 14. Install testing dependencies

The API testing standard documented in `tests/api/README.md` is Jest and Supertest with CommonJS test files.

Install them if they are not already present:

```bash
npm install —save-dev jest supertest
```

Check the CommonJS boundary:

```text
tests/
└── api/
    ├── package.json
    └── *.api.test.js
```

Example `tests/api/package.json`:

```json
{
  “private”: true,
  “type”: “commonjs”
}
```

The application module imported by the tests must also be compatible with the configured Jest module strategy.

### 14.1 Run API tests

```bash
npx jest tests/api —runInBand
```

Run one test:

```bash
npx jest tests/api/health.api.test.js —runInBand
```

### 14.2 Run Node.js built-in tests

If the repository has separate `node:test` suites:

```bash
node —test
```

Do not assume that Jest and Node.js built-in tests share the same configuration.

## 15. Install development tools

Recommended tools include:

| Tool | Purpose |
|—|—|
| Visual Studio Code | Development environment |
| ESLint | JavaScript and TypeScript linting |
| Prettier | Code formatting |
| Jest | Automated testing |
| Supertest | HTTP API testing |
| Playwright | Browser automation where configured |
| Git | Version control |
| Python venv | Python environment isolation |

Install tools through the repository’s dependency configuration whenever possible.

Avoid installing project dependencies globally unless the project explicitly requires it.

## 16. VS Code setup

Recommended extensions:

- ESLint.
- Prettier.
- EditorConfig support.
- GitLens.
- Python.
- Pylance.
- TypeScript and JavaScript language support.
- JSON language support.

Use the repository’s existing `.vscode/extensions.json` and `.vscode/settings.json` if present.

Do not replace shared editor configuration without reviewing existing project conventions.

## 17. Installation troubleshooting

### 17.1 `node` command not found

Install Node.js and verify that its executable directory is included in the system PATH.

Restart the terminal after installation.

### 17.2 npm dependency installation fails

Check:

```bash
node —version
npm —version
npm cache verify
```

Review the complete error output before deleting dependencies or changing package versions.

### 17.3 Lockfile errors

Ensure `package.json` and `package-lock.json` are synchronized.

Use:

```bash
npm install
```

to update the lockfile intentionally, then review the changes.

Use:

```bash
npm ci
```

for a clean reproducible installation.

### 17.4 CommonJS and ESM errors

Check:

- Root `package.json` module type.
- Nested package configurations.
- `.js`, `.cjs`, and `.mjs` extensions.
- Jest configuration.
- Application export format.

Do not convert the entire application to CommonJS merely to fix an isolated test import.

### 17.5 Database connection failure

Verify:

- Active database driver.
- Database service status.
- Connection URL.
- Host and port.
- Database name.
- User permissions.
- Required migrations.

Do not assume that changing the connection URL alone will make incompatible database code work.

### 17.6 Frontend cannot reach backend

Check:

- Backend process status.
- Frontend API base URL.
- Backend port.
- CORS configuration.
- Browser network errors.
- Reverse proxy configuration, if applicable.

### 17.7 Permission denied

Check filesystem ownership and directory permissions.

Do not solve application storage permission errors by making sensitive directories globally writable.

### 17.8 Port already in use

Identify the process using the configured port.

Linux/macOS:

```bash
lsof -i :3000
```

Windows:

```powershell
netstat -ano | findstr :3000
```

Use an approved alternative port or stop the conflicting development process.

## 18. Production installation considerations

Local development instructions are not production deployment instructions.

Before production installation:

- Confirm the supported runtime version.
- Install dependencies from the lockfile.
- Configure production environment variables securely.
- Use a production database with restricted credentials.
- Apply reviewed migrations.
- Configure HTTPS.
- Configure secure file storage.
- Configure logging and monitoring.
- Configure backups and recovery.
- Verify payment gateway production settings.
- Verify authentication and authorization.
- Run deployment smoke tests.
- Prepare rollback procedures.

Use the production deployment runbook for the complete deployment process.

## 19. Post-installation checklist

Before beginning development:

- [ ] Node.js is installed and compatible.
- [ ] npm is installed and compatible.
- [ ] Python is installed where required.
- [ ] Git is configured.
- [ ] Repository has been cloned.
- [ ] Dependencies are installed.
- [ ] Lockfile is synchronized.
- [ ] Local environment variables are configured.
- [ ] Secrets are excluded from version control.
- [ ] Active database engine is confirmed.
- [ ] Development database is configured.
- [ ] Required migrations are applied.
- [ ] Python virtual environment is configured where needed.
- [ ] Frontend dependencies are installed where applicable.
- [ ] Backend starts successfully.
- [ ] Frontend starts successfully.
- [ ] API connectivity is verified.
- [ ] Test commands are verified.
- [ ] Automated tests run in an isolated environment.

## 20. Maintenance

Update this guide whenever any of the following changes:

- Node.js or npm requirements.
- Python requirements.
- Package manager.
- Repository structure.
- Environment variable names.
- Database engine or connection configuration.
- Frontend build system.
- Backend startup commands.
- Test runner.
- Development scripts.
- Deployment prerequisites.

The actual repository configuration remains authoritative.

Do not treat an example command, directory, database, or environment variable in this document as proof that it is implemented.

—

**End of document**
