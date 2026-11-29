
# MedOrbits Local Agent — Examples

Version: 1.2.0

This directory contains practical examples demonstrating how to initialize, inspect, and interact with the MedOrbits Local Agent.

The examples are designed for controlled local development and testing.

## 1. Requirements

### Required

- Node.js 20 or newer
- npm (if project dependencies are required)
- Access to the MedOrbits repository
- A valid repository root directory

### Optional — Ollama integration

Required only for Ollama-related examples:

- Ollama installed
- Ollama service running
- At least one locally downloaded model
- Compatible provider interface and Ollama adapter

Check your Node.js version:

```bash
node —version
npm —version
```

Check installed Ollama models:

```bash
ollama list
```

## 2. Directory structure

```text
local-agent/
└── src/
    ├── examples/
    │   ├── README.md
    │   ├── basic-agent.js
    │   ├── ollama-chat.js
    │   ├── providor-registry.js
    │   └── read-only-inspection.js
    │
    ├── agent/
    ├── commands/
    ├── config/
    ├── providers/
    ├── safety/
    ├── schemas/
    ├── services/
    ├── tests/
    └── index.js
```

Note: `providor-registry.js` retains the existing filename for compatibility. The preferred spelling for future files is `provider`.

## 3. Configuration

Set the repository root before running the examples.

### Linux / macOS

```bash
export MEDORBITS_REPO_ROOT=“/path/to/medorbits-global”

export OLLAMA_HOST=“http://127.0.0.1:11434”

export OLLAMA_MODEL=“llama3.2”

export OLLAMA_TIMEOUT_MS=“60000”
```

### Windows PowerShell

```powershell
$env:MEDORBITS_REPO_ROOT = “C:\path\to\medorbits-global”

$env:OLLAMA_HOST = “http://127.0.0.1:11434”

$env:OLLAMA_MODEL = “llama3.2”

$env:OLLAMA_TIMEOUT_MS = “60000”
```

### Windows Command Prompt

```cmd
set MEDORBITS_REPO_ROOT=C:\path\to\medorbits-global

set OLLAMA_HOST=http://127.0.0.1:11434

set OLLAMA_MODEL=llama3.2

set OLLAMA_TIMEOUT_MS=60000
```

Do not commit environment files containing credentials or private configuration.

## 4. Available examples

Run all commands from the repository root.

### A. Basic agent

File:

```text
local-agent/src/examples/basic-agent.js
```

Purpose:

- Load and validate agent configuration.
- Initialize the local agent.
- Execute the `agent.status` task.
- Display structured execution results.

Run:

```bash
node local-agent/src/examples/basic-agent.js
```

### B. Ollama chat

File:

```text
local-agent/src/examples/ollama-chat.js
```

Purpose:

- Connect to the local Ollama service.
- Check service health.
- Send a prompt to the configured model.
- Display the generated response.

Run:

```bash
node local-agent/src/examples/ollama-chat.js
```

Custom prompt:

```bash
OLLAMA_PROMPT=“Explain how repository validation works.” \
node local-agent/src/examples/ollama-chat.js
```

### C. Provider registry

File:

```text
local-agent/src/examples/providor-registry.js
```

Purpose:

- Initialize an Ollama service.
- Create an Ollama provider.
- Register the provider.
- Check registered provider health.
- Execute a chat request.
- Close provider resources.

Run:

```bash
node local-agent/src/examples/providor-registry.js
```

Important:

The example expects the following modules:

```text
local-agent/src/services/provider-interface.js
local-agent/src/services/ollama-provider.js
local-agent/src/services/ollama-services.js
```

It also expects the provider registry to expose:

- `register()`
- `healthAll()`
- `closeAll()` or an equivalent cleanup method

Check these interfaces against the actual implementation before running.

### D. Read-only repository inspection

File:

```text
local-agent/src/examples/read-only-inspection.js
```

Purpose:

- Inspect repository structure.
- Generate a bounded inventory.
- Exclude protected and inaccessible paths according to the read-only module.
- Avoid repository modifications.

Run:

```bash
node local-agent/src/examples/read-only-inspection.js
```

## 5. Main agent CLI

The Local Agent also supports direct CLI commands.

### Display help

```bash
node local-agent/src/index.js help
```

### Agent status

```bash
node local-agent/src/index.js status
```

### Repository status

```bash
node local-agent/src/index.js repository-status
```

### Inspect a file

```bash
node local-agent/src/index.js inspect package.json
```

### Validate JSON files

```bash
node local-agent/src/index.js validate-json \
  package.json \
  local-agent/src/schemas/file-spec.schema.json
```

### Create a backup

```bash
node local-agent/src/index.js backup local-agent
```

Full repository backup:

```bash
node local-agent/src/index.js backup repository
```

Backup commands require the configured backup script and a supported Bash environment.

## 6. Ollama setup

Start Ollama:

```bash
ollama serve
```

In another terminal, download the model if necessary:

```bash
ollama pull llama3.2
```

Check installed models:

```bash
ollama list
```

Test Ollama:

```bash
ollama run llama3.2
```

Default local endpoint:

```text
http://127.0.0.1:11434
```

Keep Ollama bound to loopback unless remote access is explicitly secured.

## 7. Syntax verification

Check the example files:

```bash
node —check local-agent/src/examples/basic-agent.js

node —check local-agent/src/examples/ollama-chat.js

node —check local-agent/src/examples/providor-registry.js

node —check local-agent/src/examples/read-only-inspection.js
```

Check core modules:

```bash
node —check local-agent/src/index.js

node —check local-agent/src/services/ollama-services.js

node —check local-agent/src/services/provider-interface.js

node —check local-agent/src/services/ollama-provider.js

node —check local-agent/src/safety/read-only.js
```

Run the test suite, if configured:

```bash
node —test local-agent/src/tests/*.test.js
```

## 8. Security guidelines

- Never execute arbitrary shell commands generated by an AI model.
- Do not expose API keys, passwords, tokens, or private credentials.
- Keep repository operations confined to the configured root.
- Use read-only inspection before considering repository modifications.
- Do not assume that a successful syntax check means a module is secure.
- Validate paths and reject unsafe symbolic links.
- Keep backups separate from the files being inspected.
- Review all generated output before using it in production.
- Run the agent with the minimum operating-system permissions required.
- Keep Ollama bound to loopback unless remote access is explicitly secured.

## 9. Troubleshooting

### Ollama connection refused

Check:

```bash
ollama list
```

Start the service:

```bash
ollama serve
```

### Model not found

Download the configured model:

```bash
ollama pull llama3.2
```

### Invalid repository root

Set the correct repository directory:

```bash
export MEDORBITS_REPO_ROOT=“/path/to/medorbits-global”
```

### Module not found

Check that the referenced file exists and that import paths use the actual directory and filename.

### Unsupported Node.js version

Install Node.js 20 or newer.

## 10. Implementation status

These examples demonstrate the intended interfaces. Their successful execution depends on the corresponding modules being present and implementing the documented methods.

A documented example is not proof that its dependencies have been tested or that every optional feature is implemented.

—

MedOrbits Local Agent  
Local-first repository assistance and controlled automation.
