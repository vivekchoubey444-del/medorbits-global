
# MedOrbits Local Agent

**Version:** 1.1.0  
**Runtime:** Node.js 22+ and npm 10+  
**Python:** 3.10+ for optional Python utilities  
**Core dependencies:** Node.js built-ins; Python standard library for compatible Python utilities

MedOrbits Local Agent is a local-first repository inspection and validation service. It provides a browser dashboard backed by a restricted API and a fixed set of repository tools.

The current implementation supports:

- Repository file cataloguing.
- Repository validation.
- Read-only security auditing.
- JavaScript and Python syntax checks where the required runtimes are available.
- Task status and task-history display.
- Cancellation requests for queued or running tasks.
- Local dashboard access through a loopback HTTP server.

The agent is designed with conservative defaults. It does not provide arbitrary shell execution, automatic code repair, AI-driven file generation, package installation, SQL execution, deployment, or Git push operations.

—

## 1. Project structure

The following is a reference layout. Optional files and utilities must exist before their associated functionality can be used.

```text
local-agent/
├── agent.py
├── server.js
├── package.json
├── package-lock.json
├── pyproject.toml
├── requirements.txt
├── README.md
├── CHANGELOG.md
├── .env.example
├── .gitignore
│
├── public/
│   ├── index.html
│   ├── styles.css
│   └── main.js
│
├── config/
│   └── spec.json
│
├── src/
│   ├── agent/
│   ├── commands/
│   ├── config/
│   ├── safety/
│   ├── services/
│   ├── schemas/
│   ├── tests/
│   └── utils/
│
├── scripts/
│   ├── check-javascript.js
│   ├── check-shell.sh
│   └── validate-json.js
│
└── tools/
    ├── README.md
    ├── repository_manager.py
    ├── repository_connector.py
    ├── compatible_share.js
    ├── validate_repository.py
    ├── security_audit.py
    ├── syntax_check.py
    ├── file_catalog.py
    └── task_runner.py
```

Some entries in this tree are optional or may not be present in every installation. Check the actual repository before invoking an optional script.

—

## 2. Requirements

### Required for the current dashboard

- Node.js 22 or newer.
- npm 10 or newer.
- A local copy of the repository.
- Permission to read the repository files.

### Optional Python utilities

- Python 3.10 or newer.
- Additional packages only when required by a particular utility.

The Node.js dashboard server uses the Node.js runtime and its built-in modules unless the current `package.json` specifies additional dependencies.

—

## 3. Installation and startup

Open a terminal in the extracted `local-agent` directory.

Check the installed runtime versions:

```bash
node —version
npm —version
python —version
```

Install dependencies if the project has dependencies declared in `package.json`:

```bash
npm install
```

Start the local agent:

```bash
npm start
```

Open the dashboard:

```text
http://127.0.0.1:4173/
```

The dashboard should be accessed through the running server. Opening `public/index.html` directly with a `file://` URL is not supported.

Stop the server with `Ctrl+C`.

—

## 4. Dashboard functionality

The current dashboard is served by `server.js` from the `public/` directory.

It communicates with the backend through these API endpoints:

| Method | Endpoint | Purpose |
|—|—|—|
| GET | `/api/agent/status` | Retrieve agent and runtime status. |
| GET | `/api/agent/config` | Retrieve the safe configuration summary. |
| GET | `/api/agent/tasks` | Retrieve task history and task states. |
| POST | `/api/agent/tasks` | Submit an allowlisted operation. |
| POST | `/api/agent/cancel` | Request cancellation of a task. |

The dashboard supports the following fixed operation types:

| Operation | Purpose |
|—|—|
| `validate` | Validate supported repository files. |
| `audit` | Run the configured read-only security audit. |
| `check` | Run repository and syntax checks. |
| `catalog` | Generate a repository file catalogue. |

The dashboard does not provide arbitrary command execution.

Task cancellation is a request to the backend. A task that has already started may not stop immediately if its underlying operation cannot be interrupted.

The dashboard uses periodic API polling. It does not depend on Server-Sent Events.

—

## 5. API and configuration

The server uses environment variables for runtime configuration.

Important settings may include:

| Variable | Purpose |
|—|—|
| `PORT` | HTTP server port. |
| `HOST` | Network interface used by the server. |
| `MEDORBITS_REPO_ROOT` | Repository root inspected by the agent. |
| `MEDORBITS_READ_ONLY` | Enables the read-only operating mode. |
| `API_TOKEN` | Shared API authentication token when non-loopback binding is enabled. |

Refer to `.env.example` and the actual server implementation for the complete supported configuration.

Do not assume that an environment variable is active merely because it appears in an example file. The server must explicitly read and validate it.

### Repository root

By default, the repository root is the parent directory of `local-agent`.

You can override it using:

```text
MEDORBITS_REPO_ROOT=/absolute/path/to/repository
```

Use an existing directory that the agent is authorized to inspect.

—

## 6. Network safety

The default server interface is:

```text
127.0.0.1
```

This restricts access to the local machine.

Keep the server on loopback unless you have deliberately configured and reviewed a secure deployment.

The current implementation requires a strong `API_TOKEN` of at least 32 characters when binding to a non-loopback interface.

Important security requirements:

- Do not expose the raw agent API directly to the public internet.
- Use authentication and authorization for remote access.
- Keep API tokens out of browser-side JavaScript.
- Do not commit `.env` files or credentials.
- Validate every API request on the server.
- Enforce the operation allowlist on the backend.
- Apply request-size limits and rate limits.
- Keep repository access confined to the configured root.
- Review logs for sensitive information.
- Do not treat frontend restrictions as backend security controls.

The dashboard is an interface, not an authentication boundary.

—

## 7. Python utilities

Python utilities are optional and separate from the Node.js dashboard.

If the root-level Python agent is present, check its available commands first:

```bash
python agent.py —help
```

For the repository utilities, inspect their own help output before using them:

```bash
python tools/validate_repository.py —help
python tools/security_audit.py —help
python tools/syntax_check.py —help
python tools/file_catalog.py —help
```

The exact commands and arguments depend on the scripts actually included in the installation.

If Python development dependencies are required, install them from this directory:

```bash
python -m pip install -r requirements.txt
```

Do not install optional dependencies unless the selected utility requires them.

—

## 8. JavaScript and JSON validation

The optional JavaScript syntax checker can be run with:

```bash
node —check server.js
node —check public/main.js
node —check scripts/check-javascript.js
```

For a broader syntax check, use the project script if present:

```bash
node scripts/check-javascript.js
```

For JSON validation:

```bash
node scripts/validate-json.js
```

Check the script’s help output for supported options:

```bash
node scripts/validate-json.js —help
node scripts/check-javascript.js —help
```

These checks do not replace application tests or security testing.

—

## 9. Read-only operation

The current dashboard operations are intended to be read-only.

The read-only setting defaults to:

```text
MEDORBITS_READ_ONLY=true
```

The backend must enforce this policy independently of the dashboard.

Read-only operations must not:

- Modify repository files.
- Delete files or directories.
- Install packages.
- Execute generated source code.
- Run arbitrary shell commands.
- Execute SQL statements.
- Deploy applications.
- Push Git commits.
- Modify Git history.

A task’s `readOnly` field or a frontend allowlist is not sufficient protection. The server must validate the operation type and enforce the permitted action.

—

## 10. Task lifecycle

The dashboard displays task states returned by the backend.

Typical states include:

- `queued`
- `running`
- `succeeded`
- `failed`
- `cancelled`

The backend is responsible for task creation, state transitions, output capture, and cancellation handling.

The frontend does not guarantee task persistence. Persistence depends on the server implementation and its configured storage.

—

## 11. Troubleshooting

### Dashboard does not open

Check that the server starts successfully:

```bash
npm start
```

Check whether port `4173` is already in use.

Open the exact local URL:

```text
http://127.0.0.1:4173/
```

### Dashboard loads but shows disconnected

Check the server terminal for errors.

Verify that the following endpoints respond:

```text
/api/agent/status
/api/agent/config
/api/agent/tasks
```

The dashboard and backend must use the same API prefix.

### API returns 404

Check that the routes are mounted under `/api/agent` and that the route handlers are registered.

### API returns 401 or 403

Check the authentication configuration and whether the request is authorized.

Do not put a shared API token into public frontend code.

### Tasks fail

Inspect the backend task output and server logs. Confirm that the selected utility exists, is executable where necessary, and has the required runtime.

### Python utility fails

Check the Python version:

```bash
python —version
```

Then inspect the utility’s help output and dependencies.

### Permission errors

Check operating-system permissions and repository ownership. Do not bypass filesystem permissions to force an operation.

—

## 12. Development checks

Run the available Node.js syntax checks:

```bash
node —check server.js
node —check public/main.js
```

Run the JavaScript checker if present:

```bash
node scripts/check-javascript.js
```

Run the JSON validator if present:

```bash
node scripts/validate-json.js
```

Run Python tests if the test suite is installed:

```bash
python -m pytest src/tests -v
```

Run Python bytecode compilation checks if Python modules are present:

```bash
python -m compileall -q .
```

A successful syntax check does not prove that API routes, task handlers, authentication, or frontend integration work correctly.

—

## 13. Security limitations

This agent is designed to reduce accidental repository changes and constrain local operations. It is not a substitute for operating-system isolation or a security sandbox.

Filesystem checks cannot eliminate every race condition caused by concurrent processes modifying paths.

Secret detection and filename exclusions are safeguards, not guarantees.

Before using the agent on important repositories:

1. Keep a clean Git working tree or create a backup.
2. Review the configured repository root.
3. Review the server’s route and task allowlists.
4. Confirm that read-only restrictions are enforced by the backend.
5. Keep the API bound to loopback unless remote access is deliberately secured.
6. Review task output and logs for sensitive information.

—

## 14. Changelog

See [CHANGELOG.md](CHANGELOG.md) for recorded changes and known limitations.

—

## 15. License

This software is intended for the MedOrbits project. Refer to the project’s licensing and ownership terms before redistribution.
