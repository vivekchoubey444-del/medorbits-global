MEDORBITS GLOBAL

Visual Studio Code Workspace Configuration & Developer Environment

Document Attribute	Details
Document ID	MO-DEV-VSCODE-README-001
Version	7.0.0
Status	Maintained
Category	Developer Experience / Engineering Standards
Project	MedOrbits
Website	https://medorbits.in
Repository	https://github.com/vivekchoubey444-del/MedOrbits
Configuration Directory	.vscode/
Last Updated	22 December 2026

⸻

1. Executive Overview

The MedOrbits Visual Studio Code workspace configuration establishes a consistent, portable and security-conscious development environment for contributors, maintainers and engineering teams.

It provides a shared foundation for:

* Editor configuration and developer productivity.
* JavaScript, TypeScript and Node.js development.
* Python development and repository automation.
* Formatting, linting and static analysis.
* Application debugging and troubleshooting.
* Reusable development tasks.
* Language-specific code snippets.
* Git and GitHub workflows.
* Database and API development.
* Testing, coverage and quality assurance.
* Accessibility and security-oriented development.
* Workspace profiles and developer environment separation.

The workspace configuration complements the project’s application architecture, package manifests, language tooling and CI/CD pipelines.

It does not independently enforce application security, authorization, deployment approval or production readiness.

1.1 Primary Objectives

1. Standardize commonly used editor settings.
2. Reduce repetitive development operations.
3. Encourage consistent formatting and coding practices.
4. Simplify debugging of application and validation processes.
5. Provide reusable project-specific snippets.
6. Improve discoverability of approved development tools.
7. Reduce configuration drift between contributors.
8. Maintain compatibility with the repository’s actual runtime and tooling.
9. Improve the reliability of local validation.
10. Separate development, security and testing workflows.
11. Keep workspace configuration maintainable and auditable.

⸻

2. Scope and Applicability

This document governs the intended configuration, usage and maintenance of the MedOrbits .vscode/ directory.

2.1 In Scope

* Workspace settings.
* Extension recommendations.
* Debug configurations.
* Development tasks.
* Optional keyboard shortcut references.
* Custom snippet libraries.
* Developer environment profiles.
* Workspace documentation.
* Configuration validation.
* Developer environment troubleshooting.
* Configuration consistency and maintenance.

2.2 Out of Scope

* Production server configuration.
* Database credentials and production secrets.
* Backend authorization and access control.
* Application runtime dependency management.
* Production deployment approvals.
* GitHub branch protection configuration.
* CI/CD security enforcement.
* Database migration execution.
* Infrastructure provisioning.
* Production monitoring administration.

These responsibilities remain governed by their respective project configurations and operational policies.

⸻

3. Workspace Architecture

3.1 Intended Directory Structure

The following structure represents the intended workspace architecture. It is not a declaration that every listed file currently exists.

.vscode/
│
├── README.md
│
├── settings.json
├── extensions.json
├── launch.json
├── tasks.json
├── keybindings.json
├── mcp.json
│
├── css.code-snippets
├── github-actions.code-snippets
├── html.code-snippets
├── javascript.code-snippets
├── json.code-snippets
├── markdown.code-snippets
├── medorbits.code-snippets
├── python.code-snippets
├── shell.code-snippets
├── sql.code-snippets
├── typescript.code-snippets
│
└── profiles/
    ├── development.code-profile
    ├── security.code-profile
    └── testing.code-profile

Maintain this directory according to the files actually committed to the repository.

Do not create empty placeholder files merely to satisfy documentation.

3.2 Configuration Ownership

File	Responsibility	Format
settings.json	Workspace editor settings	JSONC
extensions.json	Extension recommendations	JSONC
launch.json	Debugging configurations	JSONC
tasks.json	Development automation	JSONC
keybindings.json	Optional shortcut reference	JSONC
mcp.json	Model Context Protocol server configuration	JSONC
*.code-snippets	Reusable code templates	JSON-compatible JSON
profiles/*.code-profile	Developer environment profile exports	VS Code profile format
README.md	Workspace documentation	Markdown

VS Code uses JSON with Comments (JSONC) for several workspace configuration files.

Do not apply a strict JSON parser indiscriminately to JSONC files.

3.3 Configuration Ownership Principles

* Workspace settings control editor integration.
* Package manifests control application dependencies and scripts.
* ESLint configuration controls JavaScript and TypeScript linting.
* Prettier configuration controls supported formatting rules.
* Python project configuration controls Python tooling.
* TypeScript configuration controls compiler behavior.
* GitHub Actions controls automated CI validation.
* Database migration tools control schema changes.
* Application configuration controls runtime behavior.

The workspace must not silently become a competing source of truth.

⸻

4. Development Environment Requirements

4.1 Supported Tooling Baseline

Component	Requirement
Visual Studio Code	Current stable release
Node.js	22 or newer
npm	10.8 or newer
Python	3.12 recommended
Git	Current supported release
ESLint	Repository-configured version
Prettier	Repository-configured version
TypeScript	Required where TypeScript is used
PostgreSQL	Only when required by the active backend
MySQL	Only when required by the active backend
Docker	Optional, when required by development infrastructure
ShellCheck	Optional, for shell-script analysis
Ruff	Optional, for Python linting and formatting

4.2 Runtime Compatibility

The repository’s package.json, lockfiles, Python dependency manifests and CI workflows remain authoritative.

Workspace settings must not independently introduce unsupported runtime requirements.

Python interpreter selection must be performed through the VS Code Python environment selection mechanism or the project’s documented environment setup.

4.3 ECMAScript Modules

MedOrbits uses an ECMAScript module-oriented Node.js environment.

Developers must preserve compatibility with:

* The applicable package.json.
* The active module configuration.
* eslint.config.js, where present.
* Existing import and export conventions.
* The project’s Node.js engine requirement.
* Configured test and build tools.

Do not introduce CommonJS-only assumptions into ESM application code without an explicit compatibility requirement.

4.4 TypeScript Standards

Where TypeScript is enabled, use the project’s actual tsconfig.json.

Recommended compiler controls include:

* strict.
* noImplicitAny.
* strictNullChecks.
* noUncheckedIndexedAccess.
* exactOptionalPropertyTypes.
* forceConsistentCasingInFileNames.
* noFallthroughCasesInSwitch.
* noEmit for type-check-only workflows, where applicable.

Do not enable compiler options without checking their impact on existing source code and dependencies.

⸻

5. Workspace Configuration Specifications

5.1 settings.json — Editor Configuration

Purpose: Establish consistent editor behaviour.

Responsibilities include:

* Indentation and formatting preferences.
* Word wrapping and editor navigation.
* ESLint integration.
* Prettier integration.
* TypeScript development preferences.
* Python development preferences.
* YAML and JSON validation.
* Git integration.
* Terminal configuration.
* Accessibility preferences.
* Search and file exclusions.

Configuration principles:

1. Prefer project-level formatter configuration.
2. Avoid duplicating Prettier settings across multiple locations.
3. Do not assume an optional extension is installed.
4. Keep language-specific formatters explicitly configured where necessary.
5. Exclude generated files and dependency directories from routine searches.
6. Preserve source files and important project metadata.
7. Keep workspace trust protections enabled.
8. Avoid unsupported or deprecated editor settings.
9. Verify extension-specific settings against the installed extension version.

Source of truth

The following project files should take precedence when present:

* .editorconfig
* .prettierrc
* prettier.config.js
* eslint.config.js
* tsconfig.json
* pyproject.toml
* package.json

Workspace settings provide editor integration; they should not silently override established project conventions.

5.2 extensions.json — Extension Recommendations

Purpose: Recommend development extensions.

Category	Responsibility
JavaScript	JavaScript and Node.js development
TypeScript	TypeScript language support
Python	Python language support and debugging
Frontend	HTML, CSS and frontend development
Configuration	JSON, YAML, TOML and environment files
Git	Version control and GitHub integration
Containers	Docker and development containers
Databases	SQL and database development
API	REST client and OpenAPI support
Testing	Test discovery and coverage
Accessibility	Accessibility inspection
Security	Dependency and static analysis
Documentation	Markdown and spelling

Extension governance:

* Recommendations do not force-install extensions.
* Verify publisher identity before installation.
* Review extension maintenance and compatibility.
* Avoid redundant extensions with overlapping responsibilities.
* Prefer established publishers and supported releases.
* Remove obsolete recommendations.
* Never treat an extension as an application runtime dependency.

An extension recommendation does not guarantee that the extension is installed, configured or available on every developer’s machine.

5.3 launch.json — Debugging Configuration

Purpose: Standardize application and script debugging.

Intended configurations include:

Configuration	Purpose
MedOrbits: Debug Server	Debug the Node.js application
MedOrbits: Attach to Node.js	Attach to an existing process
MedOrbits: Debug Current Node.js File	Debug the active JavaScript file
MedOrbits: Debug Express Development	Debug the Express development server
MedOrbits: Debug TypeScript	Debug compiled TypeScript
MedOrbits: Run Node Tests	Debug Node.js tests
MedOrbits: Run Python Repository Validator	Run repository validation
MedOrbits: Debug Current Python File	Debug the active Python file
MedOrbits: Debug Python Tests	Debug Python test execution
MedOrbits: Debug Frontend	Debug the frontend application
MedOrbits: Debug API Integration Tests	Debug API integration tests
MedOrbits: Debug Database Tests	Debug database tests

Keep this inventory synchronized with the actual launch.json.

Node.js debugging

Before using the server configuration:

1. Confirm the application entry point.
2. Install dependencies using the appropriate lockfile.
3. Verify the environment file.
4. Confirm the runtime version.
5. Check that source maps are available where required.

The debugger should use loopback-only inspector access.

Example:

node —inspect=127.0.0.1:9229 —enable-source-maps server.js

Never expose the Node.js inspector to an untrusted network.

Python debugging

Before launching Python debugging:

* Confirm the selected interpreter.
* Verify Python dependencies.
* Check the validator path.
* Confirm the workspace working directory.
* Ensure the Python and Python Debugger extensions are installed.

The configured validator path must correspond to an actual repository file.

Compound debugging is a convenience feature. It does not establish an integration test or guarantee that the Python validator interacts with the running application.

5.4 tasks.json — Development Automation

Purpose: Provide repeatable local development commands.

Intended task categories include:

Task	Function
Install Dependencies	Run npm ci
Start Development Server	Run the configured development script
Start Production Server	Run the configured start script
Build Application	Execute the configured build script
Production Build	Execute the production build script
Clean Build	Remove configured generated artifacts
JavaScript Syntax Check	Execute the repository syntax validator
Run ESLint	Check supported source files
Fix ESLint Issues	Apply supported automatic fixes
Check Formatting	Run Prettier in check mode
Format Files	Apply Prettier formatting
Type Check	Execute the configured TypeScript compiler
Validate JSON and JSONC	Execute the configured JSON/JSONC validator
Validate Repository	Execute the repository validator
Python Compile Check	Check Python syntax
Ruff Check	Run Python lint checks
Ruff Format Check	Verify Python formatting
Python Tests	Execute configured Python tests
NPM Security Audit	Inspect reported dependency vulnerabilities
Production Dependency Audit	Audit production dependencies
Check Outdated Packages	Identify outdated dependencies
Run Unit Tests	Execute configured unit tests
Run Integration Tests	Execute configured integration tests
Run API Tests	Execute API test suite
Run Database Tests	Execute database tests
Run E2E Tests	Execute end-to-end tests
Accessibility Tests	Execute configured accessibility checks
Performance Tests	Execute configured performance checks
Workflow Validation	Validate GitHub Actions workflows
Git Status	Inspect working-tree state
Git Diff Check	Detect whitespace errors
Full Quality Check	Run the selected validation sequence
Release Readiness	Run the selected release validation sequence

Task safety requirements:

* Use npm ci when the relevant lockfile exists and is valid.
* Do not silently install packages during linting or formatting tasks.
* Do not automatically publish packages.
* Do not deploy to production.
* Review all automatic fixes.
* Do not assume an npm script exists without checking package.json.
* Do not assume the API is part of the root npm workspace.
* Do not assume the root test command covers every subproject.
* Do not treat optional validation scripts as mandatory until their existence is confirmed.
* Use explicit working directories for subproject tasks.
* Avoid destructive operations without clear identification and confirmation.

Tasks should fail visibly when a required dependency or script is missing.

A task that is documented but references a nonexistent script must be corrected or removed.

Task consistency

Task labels referenced by launch.json and keybindings.json must match the actual task labels in tasks.json.

Do not leave obsolete task references after renaming or removing a task.

5.5 keybindings.json — Optional Keyboard Shortcuts

Purpose: Document useful developer shortcuts.

Potential shortcut categories:

* Command palette.
* Build and task execution.
* File operations.
* Explorer and source control navigation.
* Problems and output panels.
* Formatting and code editing.
* Terminal access.
* Debugging.

Important VS Code limitation

keybindings.json is normally a user-profile configuration.

Placing a file at .vscode/keybindings.json does not automatically activate its shortcuts as workspace settings.

Developers who want to use the supplied shortcuts must review and merge them into their personal VS Code keyboard shortcuts JSON.

Shortcut assignments must be reviewed for:

* Operating-system conflicts.
* Keyboard-layout differences.
* Existing VS Code defaults.
* Extension-provided commands.
* Accessibility requirements.

Do not overwrite a developer’s existing keybinding configuration without review.

5.6 mcp.json — Model Context Protocol Configuration

Purpose: Define optional external tool integrations for supported development workflows.

Potential integrations include:

* Repository filesystem access.
* GitHub repository operations.
* Project knowledge or memory services.
* Database development tools.

Security requirements:

1. Do not hardcode access tokens or connection credentials.
2. Use secure prompted inputs or approved secret providers.
3. Apply minimum required permissions.
4. Restrict filesystem access to the intended workspace.
5. Use dedicated database accounts with limited privileges.
6. Avoid production database connections from ordinary development profiles.
7. Review third-party MCP server packages and publishers.
8. Pin and review package versions where practical.
9. Do not enable unnecessary MCP servers.

MCP configuration does not itself authorize access to external systems. Servers, permissions, credentials and user approval must be configured independently.

Database configuration must match the active MedOrbits database engine.

⸻

6. Developer Environment Profiles

6.1 Profile Purpose

Profiles provide separate developer environments for different engineering activities.

Profile	Primary Purpose
Development	Everyday feature development
Security	Security review and restricted development workflows
Testing	Test execution, debugging and coverage

6.2 Development Profile

The development profile prioritizes:

* Editor productivity.
* Formatting.
* Language support.
* Debugging.
* Source navigation.
* Git integration.
* Application development.

6.3 Security Profile

The security profile prioritizes:

* Workspace trust.
* Reduced unnecessary automation.
* Security-focused tasks.
* Dependency audits.
* Static analysis.
* Safer Git operations.
* Secret-handling awareness.

The profile is not a sandbox and does not independently prevent malicious code execution.

6.4 Testing Profile

The testing profile prioritizes:

* Test discovery.
* Test execution.
* Debugging.
* Coverage.
* Integration testing.
* Database testing.
* Validation workflows.

Profiles are developer environment configurations. They do not replace application configuration, CI workflows or security boundaries.

⸻

7. Code Snippet Library

7.1 Purpose

The snippet library promotes consistent, reusable implementation patterns.

Snippets should accelerate development without concealing application logic or encouraging unsafe copy-and-paste practices.

7.2 Snippet Inventory

Snippet File	Responsibility
css.code-snippets	Design tokens, layouts, cards, forms, animations and responsive CSS
github-actions.code-snippets	CI workflows, validation and security automation
html.code-snippets	Semantic HTML, forms, navigation, SEO and dashboard layouts
javascript.code-snippets	ESM modules, controllers, services, middleware and tests
json.code-snippets	Metadata, configuration objects and application data
markdown.code-snippets	README files and technical documentation
medorbits.code-snippets	Project-specific admissions and application components
python.code-snippets	Repository validation, file operations and automation
shell.code-snippets	Shell automation and operational scripts
sql.code-snippets	Database schemas, queries, transactions and migrations
typescript.code-snippets	Interfaces, types, services, API contracts and TypeScript patterns

7.3 Example Snippet Prefixes

Examples include:

mo-html
mo-gh-workflow
mo-gh-node
mo-register
mo-login
mo-admission-form
mo-upload
mo-dashboard
mo-yaml-security
mo-py-validator
mo-ts-interface
mo-ts-admission
mo-ts-zod
mo-ts-express-async
mo-ts-retry
mo-css-card
mo-sql-transaction

These are naming examples. A prefix becomes available only after its corresponding snippet has been defined.

7.4 Snippet Development Standards

Every snippet should:

1. Have a descriptive name.
2. Use a unique prefix where practical.
3. Include a meaningful description.
4. Use tab stops for editable values.
5. Avoid hardcoded secrets.
6. Avoid invented production identifiers.
7. Follow the project’s actual module and naming conventions.
8. Be tested in its intended language context.
9. Include dependency assumptions when relevant.
10. Avoid presenting placeholders as complete production implementations.

7.5 Snippet Usage

1. Open the relevant source file.
2. Type the snippet prefix.
3. Select the intended completion.
4. Press Tab to navigate editable placeholders.
5. Replace example values with valid project values.
6. Review the generated code before saving.

Snippets are text-generation templates, not executable application functionality.

⸻

8. Formatting and Code Quality Standards

8.1 Configuration Ownership

MedOrbits should maintain a single authoritative formatting and linting policy.

Tool	Authoritative Configuration
ESLint	eslint.config.js or configured ESLint file
Prettier	.prettierrc or prettier.config.js
Editor formatting	.editorconfig and workspace settings
npm scripts	package.json
TypeScript	tsconfig.json
Python tooling	pyproject.toml or approved Python manifests
CI validation	.github/workflows/

8.2 Routine Validation

Execute only commands supported by the actual repository.

npm ci
npx eslint .
npx prettier —check .
npm test
npm audit —audit-level=high
python -m compileall -q .
python .github/scripts/validate-repository.py

These commands are examples of the intended workflow, not proof that every corresponding dependency or script currently exists.

For a multi-package repository, run commands in the correct package directory and use the relevant lockfile.

8.3 Automatic Formatting

npx prettier —write .

8.4 Automatic ESLint Fixes

npx eslint . —fix

Review all modifications before committing.

8.5 TypeScript Validation

Where configured:

npx tsc —noEmit

Use the actual repository TypeScript configuration and package scripts.

8.6 Python Validation

Where configured:

python -m compileall -q .
ruff check .
ruff format —check .
pytest

8.7 Quality Gate Requirements

The local quality gate should:

* Stop when a required check fails.
* Display actionable errors.
* Avoid silently skipping mandatory validation.
* Avoid modifying source files during check-only operations.
* Distinguish unavailable optional tools from failed mandatory checks.
* Execute checks in a documented and reproducible order.
* Record individual check results.
* Return a nonzero exit status when required validation fails.

Local validation is supplementary. GitHub Actions remains the repository’s automated CI enforcement mechanism.

⸻

9. Debugging and Troubleshooting

9.1 Node.js Application Debugging

Recommended procedure:

1. Open the repository root.
2. Confirm the active Node.js version.
3. Install dependencies.
4. Verify the application entry point.
5. Confirm required environment variables.
6. Open Run and Debug.
7. Select the MedOrbits server configuration.
8. Start debugging.
9. Inspect application output and breakpoints.

9.2 Python Validator Debugging

1. Select the correct Python interpreter.
2. Install required development dependencies.
3. Verify the validator script path.
4. Select the Python validator configuration.
5. Start debugging.
6. Review errors and stack traces.

9.3 Common Troubleshooting Matrix

Problem	Investigation
Snippets unavailable	Check snippet paths, syntax and language scope
Formatting unavailable	Verify Prettier installation and project configuration
ESLint configuration error	Inspect ESLint version and configuration
TypeScript errors	Inspect compiler configuration and dependency types
Debugger cannot find entry point	Verify the program path
Python debugging unavailable	Verify Python Debugger extension and interpreter
npm task fails	Check scripts, lockfile and working directory
Task runs in wrong directory	Inspect cwd
Git task fails	Verify Git installation and repository state
Extension unavailable	Verify Marketplace publisher and extension ID
JSON validation fails	Determine whether the file is JSON or JSONC
Background task never becomes ready	Check the configured readiness output pattern
Python formatter unavailable	Verify Ruff installation and interpreter selection
Database task fails	Check database service, adapter and environment configuration
API tests fail	Verify service availability, test configuration and credentials
MCP server unavailable	Check server package, inputs and permissions

⸻

10. Security and Workspace Trust

10.1 Secret Management

The .vscode/ directory must not contain production credentials or private operational information.

Never commit:

* Database passwords.
* API keys.
* JWT signing secrets.
* Session secrets.
* Payment gateway credentials.
* Private certificates.
* Student identity documents.
* Personal admissions records.
* Production environment files.

Use approved environment-variable and secret-management mechanisms.

10.2 Workspace Security

Developers must:

* Keep workspace trust protections enabled.
* Review repositories before trusting them.
* Install extensions from verified publishers.
* Review extension permissions and capabilities.
* Avoid executing unfamiliar workspace tasks.
* Avoid exposing debug inspector ports.
* Keep sensitive files outside version control.
* Review changes generated by automated fixes.
* Restrict external tool permissions to necessary operations.
* Avoid connecting development tools to production resources without explicit authorization.

10.3 Environment Files

A local .env file may be referenced by debugging configurations.

It must remain excluded from version control.

A sanitized .env.example may document required variable names without containing actual credentials.

Never use workspace settings or launch configuration as a substitute for secure secret management.

10.4 Student and Application Data

Development workflows should use synthetic or properly anonymized test records.

Do not place real student documents, identity information, payment records or private admissions information in:

* Workspace test fixtures.
* Snippets.
* Logs.
* Screenshots.
* Debug output.
* Repository examples.

⸻

11. Backend, API and Database Development

Workspace snippets and editor tools should reflect the actual MedOrbits backend architecture.

11.1 Database Standards

For PostgreSQL-based implementations:

* Use parameterized SQL queries.
* Keep credentials outside source files.
* Use controlled connection pooling.
* Maintain schema migrations.
* Validate database access permissions.
* Avoid exposing database credentials to browser-side code.
* Review destructive schema changes before execution.
* Use transaction boundaries appropriately.
* Monitor long-running queries and connection usage.

For MySQL-based implementations, use the corresponding driver, syntax, migration configuration and database-specific tooling.

If the active project uses another database adapter, update database-specific snippets and documentation accordingly.

Do not assume a database extension establishes a database connection or grants access to production systems.

11.2 API Development

API-related snippets should follow the actual project conventions for:

* Request validation.
* Authentication.
* Authorization.
* Error handling.
* Logging.
* Rate limiting.
* Response serialization.
* API documentation.
* Idempotency.
* Webhook verification.
* Request correlation.
* Pagination and filtering.

Example API snippets must not imply that authentication or authorization is implemented simply because a template contains a middleware placeholder.

11.3 TypeScript Backend Standards

TypeScript backend code should:

* Use explicit public interfaces.
* Avoid unnecessary any.
* Treat external payloads as unknown until validated.
* Separate DTOs from persistence entities.
* Use typed error contracts.
* Keep business logic out of route handlers.
* Use dependency injection where it improves testability.
* Avoid leaking internal exception details in production responses.
* Keep database-specific types within appropriate infrastructure boundaries.

11.4 Payment and Document Workflows

Payment and document templates must not be treated as complete payment or storage implementations.

Required safeguards include:

* Server-side payment verification.
* Verified webhook signatures.
* Replay and duplicate-event protection.
* Database-backed idempotency.
* Server-side upload validation.
* File size and type restrictions.
* Private document storage.
* Access-controlled document retrieval.
* Audit trails for sensitive operations.

⸻

12. Git and Contribution Workflow

12.1 Recommended Workflow

git status
git pull —rebase
npm ci
npx eslint .
npx prettier —check .
npm test
git diff —check
git diff
git add .
git commit -m “chore: improve development configuration”
git push

Run only commands that match the repository’s configured tools and scripts.

12.2 Before Committing

Review:

* Modified source files.
* Generated files.
* Dependency lockfiles.
* Workspace configuration.
* Environment files.
* Secret exposure.
* Formatting changes.
* Unintended file deletions.
* Debugging and task configuration.
* Snippet definitions.

12.3 Generated and Local Files

Do not commit the following unless explicitly required:

* node_modules/
* Python virtual environments.
* Runtime caches.
* Coverage outputs.
* Temporary debugging files.
* Local credentials.
* Personal machine-specific configuration.

Workspace configuration intended for shared use should remain portable across supported operating systems.

⸻

13. JSON and JSONC Validation Policy

VS Code workspace files may contain comments and trailing commas.

Examples:

* .vscode/settings.json
* .vscode/extensions.json
* .vscode/launch.json
* .vscode/tasks.json
* .vscode/keybindings.json
* .vscode/mcp.json

These files must be treated as JSONC where supported.

13.1 Validation Requirements

The CI pipeline should:

1. Identify strict JSON files.
2. Identify JSONC files.
3. Validate strict JSON using a strict parser.
4. Validate JSONC using a JSONC-aware parser.
5. Reject duplicate keys according to the applicable validation policy.
6. Report file paths and line numbers.
7. Return a nonzero exit code when validation fails.

For VS Code settings, repeated language override sections such as [markdown] should be consolidated into a single object rather than accepted as duplicate keys.

13.2 Recommended Tooling

jsonc-parser may be used for JSONC validation.

Strict JSON files should retain duplicate-key detection.

Do not solve JSONC validation errors by indiscriminately deleting comments from workspace configuration files.

13.3 Validation Scope

The validator must classify every applicable .vscode/*.json file as JSONC, not only settings.json and extensions.json.

Files with the .jsonc extension must also be handled by the JSONC parser.

Do not weaken duplicate-key checks globally to accommodate intentional VS Code language override syntax.

Snippet files ending in .code-snippets must be validated as strict JSON-compatible files.

⸻

14. Cross-Platform Compatibility

Workspace configuration should support developers working on:

* Windows.
* Linux.
* macOS.

14.1 Compatibility Requirements

* Prefer ${workspaceFolder} instead of machine-specific absolute paths.
* Use portable npm scripts where possible.
* Avoid hardcoded local executable paths.
* Keep environment variables outside committed configuration.
* Review terminal profile differences.
* Test shell commands on supported platforms.
* Avoid assuming that python and python3 are interchangeable everywhere.
* Use the selected VS Code Python interpreter where possible.
* Account for path separators and shell differences.
* Avoid unnecessary dependence on globally installed tools.

A configuration that works on one developer’s machine is not automatically portable.

⸻

15. Maintenance and Change Management

Update workspace configuration whenever:

* Node.js requirements change.
* npm scripts are introduced or removed.
* ESLint configuration changes.
* Prettier configuration changes.
* TypeScript configuration changes.
* Python tooling changes.
* Validator paths change.
* The application entry point changes.
* Database architecture changes.
* Development extensions are replaced.
* New snippet libraries are introduced.
* CI validation rules change.
* Debug configurations change.
* MCP integrations or permissions change.

15.1 Change Review

Workspace changes should be reviewed for:

* Syntax validity.
* VS Code compatibility.
* Extension availability.
* Correct file paths.
* Portability.
* Security implications.
* Duplicate configuration.
* CI compatibility.
* Documentation accuracy.
* Task-label consistency.
* Snippet-prefix consistency.

15.2 Versioning

Use semantic document versioning for significant workspace documentation and policy revisions.

Version numbers in configuration comments are informational and do not replace actual package or runtime version checks.

15.3 Configuration Drift

Periodically compare:

* tasks.json with package.json.
* launch.json with actual application entry points.
* keybindings.json with task labels and VS Code commands.
* extensions.json with currently supported extensions.
* Snippet documentation with actual snippet prefixes.
* Workspace profiles with current settings.
* Runtime requirements with CI workflows.

Remove obsolete configuration instead of preserving unsupported references.

⸻

16. Verification Checklist

Workspace Structure

* [ ]	.vscode/ exists.
* [ ]	All documented configuration files exist or are explicitly marked planned.
* [ ]	Snippet files match the documented structure.
* [ ]	Developer profiles match the actual profile exports.
* [ ]	No obsolete workspace files remain.

Configuration Validity

* [ ]	JSONC syntax is valid.
* [ ]	Strict JSON files pass strict parsing.
* [ ]	Duplicate keys are rejected according to the validation policy.
* [ ]	Settings use supported VS Code options.
* [ ]	Debug paths point to existing files.
* [ ]	Task commands match actual project scripts.
* [ ]	Task labels referenced elsewhere are consistent.
* [ ]	Extension identifiers are verified.
* [ ]	MCP configurations do not contain hardcoded secrets.

Development Quality

* [ ]	Formatting works.
* [ ]	ESLint works.
* [ ]	TypeScript validation works where configured.
* [ ]	Python validation works.
* [ ]	Debugging works.
* [ ]	Required tests pass.
* [ ]	Dependency audit runs.
* [ ]	Git diff is reviewed.
* [ ]	Snippet expansion works.
* [ ]	Cross-platform commands are reviewed.

Security

* [ ]	No credentials are committed.
* [ ]	Workspace trust is enabled.
* [ ]	Debug inspector is not publicly exposed.
* [ ]	Extension publishers are reviewed.
* [ ]	Local environment files are excluded.
* [ ]	Automatic code fixes are reviewed.
* [ ]	Development tools use minimum necessary permissions.
* [ ]	Test data does not expose private student information.

Documentation

* [ ]	Directory structure reflects actual files.
* [ ]	Commands are supported by the repository.
* [ ]	Runtime requirements match project manifests.
* [ ]	Snippet prefixes match actual snippet definitions.
* [ ]	Troubleshooting instructions remain current.
* [ ]	Configuration ownership is clear.

⸻

17. Limitations and Governance

The MedOrbits VS Code workspace configuration is a developer productivity and consistency layer.

It does not replace:

* Application security controls.
* Authentication and authorization.
* Database access controls.
* CI/CD validation.
* Dependency vulnerability management.
* Production deployment safeguards.
* Branch protection and code review.
* Incident response procedures.
* Data protection and privacy requirements.
* Infrastructure access management.

A successful local VS Code task does not prove that the application is secure, compliant or production-ready.

A recommended extension does not guarantee that the extension is installed or operational.

A debug configuration does not guarantee that its target application or dependency services are available.

A snippet does not guarantee that the generated implementation is correct or production-safe.

All production-facing changes must pass the repository’s applicable review, testing, security and deployment processes.

⸻

18. Document Control

Attribute	Value
Document	VS Code Workspace Configuration
Document ID	MO-DEV-VSCODE-README-001
Version	7.0.0
Project	MedOrbits
Directory	.vscode/
Owner	Repository maintainers
Status	Maintained
Review Frequency	At major tooling and architecture changes
Authority	Repository configuration and approved engineering policies

⸻

MEDORBITS GLOBAL

Engineering Consistency. Secure Development. Maintainable Software.

End of Document.