MedOrbits — VS Code Workspace Configuration

Project: MedOrbits
Directory: .vscode/
Purpose: Standardized development environment, code quality, debugging, automation, and developer productivity.

⸻

1. Overview

The .vscode directory contains workspace-level configuration files that help developers maintain a consistent development environment across the MedOrbits repository.

It provides:

* Standardized editor settings.
* Recommended VS Code extensions.
* Debugging configurations.
* Automated development tasks.
* Custom keyboard shortcuts.
* Language-specific code snippets.
* Consistent formatting and code-quality workflows.

These configurations support the MedOrbits JavaScript/Node.js and Python development environments.

2. Directory Structure

.vscode/
│
├── settings.json
├── extensions.json
├── launch.json
├── tasks.json
├── keybindings.json
│
├── snippets/
│   ├── css.code-snippets
│   ├── github-actions.code-snippets
│   ├── javascript.code-snippets
│   ├── json.code-snippets
│   ├── markdown.code-snippets
│   ├── medorbits.code-snippets
│   ├── python.code-snippets
│   ├── typescript.code-snippets
│   ├── yaml.code-snippets
│   └── html.code-snippets
│
└── README.md

Only retain files that actually exist in the repository. The list above represents the intended workspace structure.

3. Requirements

Component	Requirement
Visual Studio Code	Current stable release
Node.js	22 or newer
npm	10.8 or newer
Python	3.12 recommended
Git	Current stable version
ESLint	Project-configured
Prettier	Project-configured
TypeScript	Optional, if configured

The project uses ECMAScript modules. Maintain compatibility with the repository’s existing package.json and eslint.config.js.

4. Workspace Files

settings.json

Defines editor behavior and workspace preferences.

Typical configuration responsibilities:

* Automatic formatting.
* ESLint integration.
* Prettier integration.
* File exclusions.
* Python interpreter and formatting.
* JSON and YAML validation.
* Git integration.
* Terminal preferences.
* Editor accessibility.

Important: Settings should not assume that an extension is installed or that a package exists in the repository.

extensions.json

Lists recommended extensions for developers.

Recommended extension categories:

* JavaScript and Node.js development.
* ESLint and Prettier.
* Python and Pylance.
* YAML and JSON validation.
* Git and GitHub integration.
* Docker development.
* Markdown editing.
* Database development.

Extensions are recommendations, not mandatory runtime dependencies.

launch.json

Contains debugging configurations for:

* MedOrbits Node.js server.
* Node.js debugging on port 9229.
* Current JavaScript file.
* Python repository validator.
* Current Python file.
* Combined debugging sessions, where supported.

Before debugging, verify the configured script paths and ensure the corresponding files exist.

tasks.json

Provides reusable development tasks.

Expected task categories:

Task	Purpose
Install dependencies	Run npm ci
Start application	Run the configured start script
ESLint	Check JavaScript code
ESLint fix	Apply supported automatic fixes
Prettier	Check and format files
Python validation	Run repository validator
Python compilation	Check Python syntax
Dependency audit	Run npm security audit
Tests	Run configured tests
Git status	Inspect working-tree changes
Full quality check	Run configured validation tasks

Tasks must reference scripts that actually exist in package.json or the repository.

keybindings.json

Contains optional workspace-related keyboard shortcut mappings.

These shortcuts are developer-specific and may conflict with existing VS Code or operating-system shortcuts.

Review them before using them on another machine.

5. Code Snippet Library

Custom snippets accelerate development and promote consistent coding patterns.

Snippet file	Primary purpose
css.code-snippets	Design tokens, layouts, cards, forms, animations and responsive CSS
github-actions.code-snippets	CI/CD workflows, validation, security and deployment
javascript.code-snippets	ESM modules, API controllers, services, middleware and tests
json.code-snippets	Configuration objects, metadata and application data
markdown.code-snippets	README files, technical documentation and project guides
medorbits.code-snippets	Project-specific APIs, admissions, student records and application components
python.code-snippets	Repository validation, file operations, testing and automation
typescript.code-snippets	Type definitions, interfaces, API types and TypeScript patterns
yaml.code-snippets	GitHub Actions, Docker Compose and deployment configuration
html.code-snippets	Semantic HTML, forms, navigation, SEO and dashboard components

Using snippets

1. Open the appropriate file type in VS Code.
2. Type the snippet prefix.
3. Select the matching suggestion.
4. Press Tab to move through editable placeholders.
5. Replace example values with actual project values.

Example prefixes include:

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

Snippet prefixes are shortcuts, not executable application functionality.

6. Formatting and Code Quality

MedOrbits should use the repository’s root configuration as the source of truth.

Recommended checks:

npm ci
npx eslint .
npx prettier —check .
npm test
npm audit —audit-level=high
python -m compileall -q .
python .github/scripts/validate-repository.py

Run only commands supported by the actual repository.

To apply formatting:

npx prettier —write .

To apply supported ESLint fixes:

npx eslint . —fix

Automatic fixes should always be reviewed before committing.

7. Debugging

Node.js application

1. Open the repository root in VS Code.
2. Install project dependencies.
3. Verify the server entry point.
4. Open the Run and Debug panel.
5. Select the MedOrbits server configuration.
6. Start debugging.

Python validation

1. Select the configured Python interpreter.
2. Confirm Python dependencies are installed.
3. Verify .github/scripts/validate-repository.py exists.
4. Run the Python validator configuration.

Do not assume that all launch configurations work without checking their referenced files.

8. Security Guidelines

The .vscode directory must not contain credentials or production secrets.

Never commit:

* Database passwords.
* API keys.
* JWT signing secrets.
* Session secrets.
* Payment gateway credentials.
* Private certificates.
* Student personal documents.
* Production environment files.

Use environment variables and the approved secret-management system.

Additional security requirements:

* Keep workspace trust enabled.
* Review extension permissions and publishers.
* Avoid installing untrusted extensions.
* Do not disable ESLint or security checks simply to make a workflow pass.
* Keep .env and other sensitive files out of version control.
* Review changes produced by automatic code fixes.

9. Database and Backend Development

MedOrbits backend configuration should remain consistent with the database actually used by the application.

For PostgreSQL-based deployments:

* Use parameterized SQL queries.
* Keep database credentials outside source files.
* Use connection pooling.
* Apply schema migrations through controlled deployment processes.
* Do not expose database connections to browser-side JavaScript.

If the project uses a different database adapter, update the related snippets and development instructions accordingly.

10. Git Workflow

Recommended workflow:

git status
git pull —rebase
npm ci
npx eslint .
npx prettier —check .
npm test
git diff
git add .
git commit -m “chore: improve development configuration”
git push

Review the complete diff before committing.

Do not commit generated files, dependency directories, local environment files, or personal editor settings unless they are intentionally part of the project.

11. Troubleshooting

Snippets do not appear

* Confirm the file is inside .vscode/snippets/.
* Check that the JSON syntax is valid.
* Verify the file extension.
* Reload VS Code.
* Check the snippet prefix.

Formatting does not work

* Verify Prettier is installed.
* Check that the root configuration exists.
* Confirm the correct default formatter.
* Review extension conflicts.

ESLint reports configuration errors

* Verify eslint.config.js.
* Confirm installed ESLint version.
* Check Node.js compatibility.
* Run npx eslint . directly.

Debugger cannot find the application

* Verify the configured entry point.
* Check the workspace root.
* Confirm dependencies are installed.
* Update launch.json to match the actual repository structure.

Tasks fail

* Verify the task command.
* Confirm the referenced npm script exists.
* Check the configured working directory.
* Run the command directly in the terminal.

12. Maintenance Policy

Update workspace configurations whenever:

* Node.js requirements change.
* npm scripts are added or removed.
* ESLint or Prettier configuration changes.
* Python validator paths change.
* New development tools are adopted.
* Application architecture changes.
* New snippet libraries are introduced.

Avoid duplicate configuration between workspace files and root project configuration.

13. Final Verification Checklist

* [ ]	All referenced workspace files exist.
* [ ]	All snippet files contain valid JSON.
* [ ]	Snippet prefixes are unique where practical.
* [ ]	Settings reference supported VS Code options.
* [ ]	Extensions are legitimate and maintained.
* [ ]	Debugging paths are correct.
* [ ]	Tasks reference real scripts.
* [ ]	No credentials are stored in workspace files.
* [ ]	Formatting works.
* [ ]	ESLint works.
* [ ]	Python validation works.
* [ ]	Git changes have been reviewed.
* [ ]	Documentation reflects the actual repository.

⸻

MedOrbits Development Environment

The .vscode directory is a developer productivity and consistency layer. It does not replace application security controls, CI/CD validation, backend authorization, database migrations, or production deployment safeguards.