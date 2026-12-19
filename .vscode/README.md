#MEDORBITS GLOBAL

#Visual Studio Code Workspace Configuration & Developer Environment

**Document Attribute	Details**
**Document ID**  MO-DEV-VSCODE-README-001
**Version	** 6.1.0
**Status**	Maintained
**Category**	Developer Experience / Engineering Standards
**Project**	MedOrbits
**Website**	https://medorbits.in
**Repository**	https://github.com/vivekchoubey444-del/MedOrbits
**Configuration Directory**	.vscode/
**Last Updated**	15 December 2026

⸻

1. Executive Overview

The MedOrbits Visual Studio Code workspace configuration establishes a consistent development environment for contributors, maintainers and engineering teams.

It provides a shared foundation for:

* Editor configuration and developer productivity.
* JavaScript and Node.js development.
* Python development and repository automation.
* Formatting, linting and static analysis.
* Application debugging and troubleshooting.
* Reusable development tasks.
* Language-specific code snippets.
* Git and GitHub workflows.
* Database and API development.
* Accessibility and security-oriented development practices.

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
* Workspace documentation.
* Configuration validation.
* Developer environment troubleshooting.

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
│
├── css.code-snippets
├── github-actions.code-snippets
├── html.code-snippets
├── javascript.code-snippets
├── json.code-snippets
├── markdown.code-snippets
├── medorbits.code-snippets
├── python.code-snippets
├── shellscript.code-snippets
├── sql.code-snippets
├── typescript.code-snippets
│
└── profiles/
    ├── development.code-profile
    ├── security.code-profile
    └── testing.code-profile

Maintain this directory according to the files actually committed to the repository. Do not create empty placeholder files merely to satisfy documentation.

3.2 Configuration Ownership

File	Responsibility	Format
settings.json	Workspace editor settings	JSONC
extensions.json	Extension recommendations	JSONC
launch.json	Debugging configurations	JSONC
tasks.json	Development automation	JSONC
keybindings.json	Optional shortcut reference	JSONC
*.code-snippets	Reusable code templates	JSON-compatible JSON
profiles/*.code-profile	Developer environment profiles	VS Code profile export
README.md	Workspace documentation	Markdown

VS Code uses JSON with Comments (JSONC) for several workspace configuration files.

Do not apply a strict JSON parser indiscriminately to JSONC files.

3.3 Configuration Ownership Principles

* Workspace settings control editor integration.
* Package manifests control application dependencies and scripts.
* ESLint configuration controls JavaScript and TypeScript linting.
* Prettier configuration controls supported formatting rules.
* Python project configuration controls Python tooling.
* GitHub Actions controls automated CI validation.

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
TypeScript	Optional, when configured
PostgreSQL	Only when required by the active backend
Docker	Optional, when required by the development environment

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

⸻

5. Workspace Configuration Specifications

5.1 settings.json — Editor Configuration

Purpose: Establish consistent editor behaviour.

Responsibilities include:

* Indentation and formatting preferences.
* Word wrapping and editor navigation.
* ESLint integration.
* Prettier integration.
* Python development preferences.
* YAML and JSON validation.
* Git integration.
* Terminal configuration.
* Accessibility preferences.
* Search and file exclusions.

Configuration principles

1. Prefer project-level formatter configuration.
2. Avoid duplicating Prettier settings across multiple locations.
3. Do not assume an optional extension is installed.
4. Keep language-specific formatters explicitly configured where necessary.
5. Exclude generated files and dependency directories from routine searches.
6. Preserve source files and important project metadata.
7. Keep workspace trust protections enabled.

Source of truth

The following project files should take precedence when present:

* .editorconfig
* .prettierrc
* prettier.config.js
* eslint.config.js
* pyproject.toml
* package.json

Workspace settings provide editor integration; they should not silently override established project conventions.

5.2 extensions.json — Extension Recommendations

Purpose: Recommend development extensions.

Category	Responsibility
JavaScript	JavaScript and Node.js development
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

Extension governance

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

Intended configurations:

Configuration	Purpose
MedOrbits: Debug Server	Debug the Node.js application
MedOrbits: Attach to Node.js	Attach to an existing process
MedOrbits: Debug Current Node.js File	Debug the active JavaScript file
MedOrbits: Run Python Repository Validator	Run repository validation
MedOrbits: Debug Current Python File	Debug the active Python file
MedOrbits: Debug Python Module	Launch a Python module such as pytest
MedOrbits: Debug Server and Validator	Run selected debugging configurations together

The configuration names above describe the intended workspace setup. Keep this inventory synchronized with the actual launch.json.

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

Task	Function
Install Dependencies	Run npm ci
Start Server	Run the configured start script
JavaScript Syntax Check	Execute the repository syntax validator
Run ESLint	Check supported source files
Fix ESLint Issues	Apply supported automatic fixes
Check Formatting	Run Prettier in check mode
Format Files	Apply Prettier formatting
Validate JSON and JSONC	Execute the configured JSON/JSONC validator, if present
Validate Repository	Execute the repository validator
Python Compile Check	Check Python syntax
Ruff Check	Run Python lint checks
Ruff Format Check	Verify Python formatting
NPM Security Audit	Inspect reported dependency vulnerabilities
Check Outdated Packages	Identify outdated dependencies
Run Tests	Execute configured tests
Git Status	Inspect working-tree state
Git Diff Check	Detect whitespace errors
Full Quality Check	Run the selected validation sequence

Task safety requirements

* Use npm ci when the relevant lockfile exists and is valid.
* Do not silently install packages during linting or formatting tasks.
* Do not automatically publish packages.
* Do not deploy to production.
* Review all automatic fixes.
* Do not assume an npm script exists without checking package.json.
* Do not assume the API is part of the root npm workspace.
* Do not assume the root test command covers every subproject.
* Do not treat optional validation scripts as mandatory until their existence is confirmed.

Tasks should fail visibly when a required dependency or script is missing.

A task that is documented but references a nonexistent script must be corrected or removed.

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

⸻

6. Code Snippet Library

6.1 Purpose

The snippet library promotes consistent, reusable implementation patterns.

Snippets should accelerate development without concealing application logic or encouraging unsafe copy-and-paste practices.

6.2 Snippet Inventory

Snippet file	Responsibility
css.code-snippets	Design tokens, layouts, cards, forms, animations and responsive CSS
github-actions.code-snippets	CI workflows, validation and security automation
html.code-snippets	Semantic HTML, forms, navigation, SEO and dashboard layouts
javascript.code-snippets	ESM modules, controllers, services, middleware and tests
json.code-snippets	Metadata, configuration objects and application data
markdown.code-snippets	README files and technical documentation
medorbits.code-snippets	Project-specific admissions and application components
python.code-snippets	Repository validation, file operations and automation
shellscript.code-snippets	Shell automation and operational scripts
sql.code-snippets	Database schemas, queries, transactions and migrations
typescript.code-snippets	Interfaces, types and TypeScript implementation patterns

6.3 Example Snippet Prefixes

mo-html
mo-gh-workflow
mo-gh-node
mo-compose-postgres
mo-render
mo-register
mo-login
mo-admission-form
mo-upload
mo-dashboard
mo-yaml-security
mo-py-validator
mo-ts-interface
mo-course-card

These are suggested naming conventions. A prefix becomes available only after its corresponding snippet has been defined.

6.4 Snippet Development Standards

Every snippet should:

1. Have a descriptive name.
2. Use a unique prefix where practical.
3. Include a meaningful description.
4. Use tab stops for editable values.
5. Avoid hardcoded secrets.
6. Avoid invented production identifiers.
7. Follow the project’s actual module and naming conventions.
8. Be tested in its intended language context.

6.5 Snippet Usage

1. Open the relevant source file.
2. Type the snippet prefix.
3. Select the intended completion.
4. Press Tab to navigate editable placeholders.
5. Replace example values with valid project values.
6. Review the generated code before saving.

Snippets are text-generation templates, not executable application functionality.

⸻

7. Formatting and Code Quality Standards

7.1 Configuration Ownership

MedOrbits should maintain a single authoritative formatting and linting policy.

Tool	Authoritative configuration
ESLint	eslint.config.js or configured ESLint file
Prettier	.prettierrc or prettier.config.js
Editor formatting	.editorconfig and workspace settings
npm scripts	package.json
Python tooling	pyproject.toml or approved Python manifests
CI validation	.github/workflows/

7.2 Routine Validation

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

7.3 Automatic Formatting

npx prettier —write .

7.4 Automatic ESLint Fixes

npx eslint . —fix

Review all modifications before committing.

7.5 Quality Gate Requirements

The local quality gate should:

* Stop when a required check fails.
* Display actionable errors.
* Avoid silently skipping mandatory validation.
* Avoid modifying source files during check-only operations.
* Distinguish unavailable optional tools from failed mandatory checks.
* Execute checks in a documented and reproducible order.

Local validation is supplementary. GitHub Actions remains the repository’s automated CI enforcement mechanism.

⸻

8. Debugging and Troubleshooting

8.1 Node.js Application Debugging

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

8.2 Python Validator Debugging

1. Select the correct Python interpreter.
2. Install required development dependencies.
3. Verify the validator script path.
4. Select the Python validator configuration.
5. Start debugging.
6. Review errors and stack traces.

8.3 Common Troubleshooting Matrix

Problem	Investigation
Snippets unavailable	Check snippet paths, syntax and language scope
Formatting unavailable	Verify Prettier installation and project configuration
ESLint configuration error	Inspect ESLint version and configuration
Debugger cannot find entry point	Verify the program path
Python debugging unavailable	Verify Python Debugger extension and interpreter
npm task fails	Check scripts, lockfile and working directory
Task runs in wrong directory	Inspect cwd
Git task fails	Verify Git installation and repository state
Extension unavailable	Verify Marketplace publisher and extension ID
JSON validation fails	Determine whether the file is JSON or JSONC
Background task never becomes ready	Check the configured readiness output pattern
Python formatter unavailable	Verify Ruff installation and interpreter selection

⸻

9. Security and Workspace Trust

9.1 Secret Management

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

9.2 Workspace Security

Developers must:

* Keep workspace trust protections enabled.
* Review repositories before trusting them.
* Install extensions from verified publishers.
* Review extension permissions and capabilities.
* Avoid executing unfamiliar workspace tasks.
* Avoid exposing debug inspector ports.
* Keep sensitive files outside version control.
* Review changes generated by automated fixes.

9.3 Environment Files

A local .env file may be referenced by debugging configurations.

It must remain excluded from version control.

A sanitized .env.example may document required variable names without containing actual credentials.

Never use workspace settings or launch configuration as a substitute for secure secret management.

⸻

10. Backend, API and Database Development

Workspace snippets and editor tools should reflect the actual MedOrbits backend architecture.

10.1 Database Standards

For PostgreSQL-based implementations:

* Use parameterized SQL queries.
* Keep credentials outside source files.
* Use controlled connection pooling.
* Maintain schema migrations.
* Validate database access permissions.
* Avoid exposing database credentials to browser-side code.
* Review destructive schema changes before execution.

If the active project uses MySQL or another database adapter, update database-specific snippets and documentation accordingly.

Do not assume that a database extension establishes a database connection or grants access to production systems.

10.2 API Development

API-related snippets should follow the actual project conventions for:

* Request validation.
* Authentication.
* Authorization.
* Error handling.
* Logging.
* Rate limiting.
* Response serialization.
* API documentation.

Example API snippets must not imply that authentication or authorization is implemented simply because a template contains a middleware placeholder.

⸻

11. Git and Contribution Workflow

11.1 Recommended Workflow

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

11.2 Before Committing

Review:

* Modified source files.
* Generated files.
* Dependency lockfiles.
* Workspace configuration.
* Environment files.
* Secret exposure.
* Formatting changes.
* Unintended file deletions.

11.3 Generated and Local Files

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

12. JSON and JSONC Validation Policy

VS Code workspace files may contain comments and trailing commas.

Examples:

* .vscode/settings.json
* .vscode/extensions.json
* .vscode/launch.json
* .vscode/tasks.json
* .vscode/keybindings.json

These files must be treated as JSONC.

12.1 Validation Requirements

The CI pipeline should:

1. Identify strict JSON files.
2. Identify JSONC files.
3. Validate strict JSON using a strict parser.
4. Validate JSONC using a JSONC-aware parser.
5. Reject duplicate keys according to the applicable validation policy.
6. Report file paths and line numbers.
7. Return a nonzero exit code when validation fails.

For VS Code settings, repeated language override sections such as [markdown] should be consolidated into a single object rather than accepted as duplicate keys.

12.2 Recommended Tooling

jsonc-parser may be used for JSONC validation.

Strict JSON files should retain duplicate-key detection.

Do not solve JSONC validation errors by indiscriminately deleting comments from workspace configuration files.

12.3 Validation Scope

The validator must classify every .vscode/*.json file as JSONC, not only settings.json and extensions.json.

Files with the .jsonc extension must also be handled by the JSONC parser.

Do not weaken duplicate-key checks globally to accommodate intentional VS Code language override syntax.

⸻

13. Cross-Platform Compatibility

Workspace configuration should support developers working on:

* Windows.
* Linux.
* macOS.

13.1 Compatibility Requirements

* Prefer ${workspaceFolder} instead of machine-specific absolute paths.
* Use portable npm scripts where possible.
* Avoid hardcoded local executable paths.
* Keep environment variables outside committed configuration.
* Review terminal profile differences.
* Test shell commands on supported platforms.
* Avoid assuming that python and python3 are interchangeable everywhere.
* Use the selected VS Code Python interpreter where possible.

A configuration that works on one developer’s machine is not automatically portable.

⸻

14. Maintenance and Change Management

Update workspace configuration whenever:

* Node.js requirements change.
* npm scripts are introduced or removed.
* ESLint configuration changes.
* Prettier configuration changes.
* Python tooling changes.
* Validator paths change.
* The application entry point changes.
* Database architecture changes.
* Development extensions are replaced.
* New snippet libraries are introduced.
* CI validation rules change.

14.1 Change Review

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

14.2 Versioning

Use semantic document versioning for significant workspace documentation and policy revisions.

Version numbers in configuration comments are informational and do not replace actual package or runtime version checks.

⸻

15. Verification Checklist

Workspace Structure

* [ ]	.vscode/ exists.
* [ ]	All documented configuration files exist or are explicitly marked planned.
* [ ]	Snippet directories match the documented structure.
* [ ]	No obsolete workspace files remain.

Configuration Validity

* [ ]	JSONC syntax is valid.
* [ ]	Strict JSON files pass strict parsing.
* [ ]	Duplicate keys are rejected according to the validation policy.
* [ ]	Settings use supported VS Code options.
* [ ]	Debug paths point to existing files.
* [ ]	Task commands match actual project scripts.
* [ ]	Extension identifiers are verified.

Development Quality

* [ ]	Formatting works.
* [ ]	ESLint works.
* [ ]	Python validation works.
* [ ]	Debugging works.
* [ ]	Required tests pass.
* [ ]	Dependency audit runs.
* [ ]	Git diff is reviewed.

Security

* [ ]	No credentials are committed.
* [ ]	Workspace trust is enabled.
* [ ]	Debug inspector is not publicly exposed.
* [ ]	Extension publishers are reviewed.
* [ ]	Local environment files are excluded.
* [ ]	Automatic code fixes are reviewed.

Documentation

* [ ]	Directory structure reflects actual files.
* [ ]	Commands are supported by the repository.
* [ ]	Runtime requirements match project manifests.
* [ ]	Snippet prefixes match actual snippet definitions.
* [ ]	Troubleshooting instructions remain current.

⸻

16. Limitations and Governance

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

A successful local VS Code task does not prove that the application is secure, compliant or production-ready.

All production-facing changes must pass the repository’s applicable review, testing, security and deployment processes.

⸻

17. Document Control

Attribute	Value
Document	VS Code Workspace Configuration
Document ID	MO-DEV-VSCODE-README-001
Version	6.1.0
Project	MedOrbits
Directory	.vscode/
Owner	Repository maintainers
Status	Maintained
Review frequency	At major tooling and architecture changes
Authority	Repository configuration and approved engineering policies

⸻

MEDORBITS

Engineering Consistency. Secure Development. Maintainable Software.

End of Document