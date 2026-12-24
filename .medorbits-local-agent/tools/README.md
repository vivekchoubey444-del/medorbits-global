# MedOrbits Local Agent — Tools

**Version:** 1.3.0  
**Python:** 3.10+  
**Node.js:** 22+ for the current optional JavaScript utilities  
**Dependencies:** Python standard library for baseline tools

This directory contains repository inspection, validation, security auditing, file cataloguing, shared compatibility utilities, and allowlisted task execution tools.

The utilities are designed for local repository maintenance with conservative defaults. They do not execute arbitrary task descriptions, install dependencies, deploy applications, push Git changes, or execute generated source code.

—

## 1. Overview

### Available tools

| File | Purpose | Default behaviour |
|—|—|—|
| `repository_manager.py` | Repository scanning and report generation | Read-only unless report writing is explicitly requested |
| `file_catalog.py` | Generate a JSON catalogue of repository files | Writes a report when invoked |
| `security_audit.py` | Detect potential secrets in supported text files | Read-only |
| `validate_repository.py` | Validate repository structure and configuration | Read-only |
| `syntax_check.py` | Validate Python syntax and JSON files | Read-only |
| `task_runner.py` | Run a fixed allowlist of repository utilities | Executes only predefined Python scripts |
| `compatible_share.py` | Shared path, file and JSON utilities | No action unless explicitly called |

### Core principles

- Local-first repository inspection.
- Read-only diagnostics by default.
- Explicit report-writing operations.
- Bounded file scanning and output.
- Fixed task execution allowlist.
- No arbitrary shell execution.
- No automatic deployment or Git push.

—

## 2. Requirements

- Python 3.10 or newer.
- Node.js 22 or newer for the current dashboard and optional JavaScript utilities.
- A local repository accessible to the current operating-system user.
- Python standard library for baseline tools.

### Check installed versions

```bash
python —version
node —version
npm —version
```

—

## 3. Quick Start

Run commands from the MedOrbits repository root.

### 3.1 Validate repository structure

```bash
python local-agent/tools/validate_repository.py .
```

JSON output:

```bash
python local-agent/tools/validate_repository.py . —json
```

### 3.2 Generate a repository catalogue

Preview supported options:

```bash
python local-agent/tools/file_catalog.py —help
```

Generate a catalogue:

```bash
python local-agent/tools/file_catalog.py . \
  —output repository-catalog.json
```

The default behaviour does not overwrite an existing report.

### 3.3 Run a security audit

```bash
python local-agent/tools/security_audit.py .
```

Generate machine-readable results:

```bash
python local-agent/tools/security_audit.py . —json
```

### 3.4 Check Python and JSON syntax

```bash
python local-agent/tools/syntax_check.py .
```

Generate JSON results:

```bash
python local-agent/tools/syntax_check.py . —json
```

### 3.5 Run the allowlisted task runner

Run the default checks:

```bash
python local-agent/tools/task_runner.py .
```

Run selected tasks:

```bash
python local-agent/tools/task_runner.py . \
  —tasks validate syntax security
```

Run the catalogue operation separately:

```bash
python local-agent/tools/task_runner.py . \
  —tasks catalog
```

Generate JSON results:

```bash
python local-agent/tools/task_runner.py . \
  —tasks validate syntax security \
  —json
```

—

## 4. Running from the Local Agent Directory

You can also run the tools from inside `local-agent/`.

```bash
cd local-agent

python tools/validate_repository.py ..
python tools/file_catalog.py .. —output repository-catalog.json
python tools/security_audit.py ..
python tools/syntax_check.py ..
python tools/task_runner.py .. —tasks validate syntax security
```

### Package-mode execution

Package-mode execution is also supported for tools with package-compatible imports:

```bash
python -m tools.validate_repository ..
python -m tools.file_catalog .. —help
python -m tools.security_audit .. —help
python -m tools.syntax_check .. —help
python -m tools.task_runner .. —help
```

The repository root argument should identify the MedOrbits parent repository.

—

## 5. Repository Manager

**File:** `repository_manager.py`

Provides shared repository operations used by the other tools.

### Main functions

- `resolve_root()`
- `resolve_inside_root()`
- `iter_files()`
- `build_catalog()`
- `write_report()`
- `is_sensitive()`

The scanner excludes common dependency, cache, version-control, and build directories.

### Examples

Build a catalogue:

```bash
python local-agent/tools/repository_manager.py . —catalog
```

Write a catalogue:

```bash
python local-agent/tools/repository_manager.py . \
  —output repository-catalog.json
```

Explicitly replace an existing report:

```bash
python local-agent/tools/repository_manager.py . \
  —output repository-catalog.json \
  —force
```

—

## 6. File Catalogue

**File:** `file_catalog.py`

Creates a metadata-only JSON report.

### Catalogue information

- Repository-relative path.
- File size in bytes.
- File extension.
- Sensitive filename indicator.

The catalogue does not read repository file contents.

### Example

```bash
python local-agent/tools/file_catalog.py . \
  —max-files 10000 \
  —output repository-catalog.json
```

The maximum supported catalogue size is 100,000 files.

Existing report files are not replaced unless explicit overwrite permission is supplied through the supported interface.

—

## 7. Security Audit

**File:** `security_audit.py`

Performs heuristic checks on supported text files.

### Detection categories

- Private keys.
- API key assignments.
- Access tokens.
- Password assignments.
- Authorization credentials.
- Common GitHub token formats.
- AWS access key identifiers.

### Example

```bash
python local-agent/tools/security_audit.py . \
  —max-files 10000 \
  —max-bytes 1000000 \
  —max-total-bytes 50000000
```

### Security report behaviour

The report identifies:

- Detection rule.
- Repository-relative file path.
- Line number.

It does not print the detected secret value.

A finding is not proof that a credential is valid or active. Verify findings locally and rotate exposed credentials when necessary.

A clean scan does not prove that the repository contains no secrets.

—

## 8. Repository Validation

**File:** `validate_repository.py`

Checks repository structure and basic configuration consistency.

### Validation categories

- Required files.
- Expected directories.
- Symbolic-link paths.
- `package.json` JSON syntax.
- Package metadata.
- Node.js engine declarations.
- Basic configuration consistency.

### Run validation

```bash
python local-agent/tools/validate_repository.py .
```

JSON report:

```bash
python local-agent/tools/validate_repository.py . —json
```

Structural validation does not replace application testing, deployment verification, or security review.

—

## 9. Syntax Checking

**File:** `syntax_check.py`

Validates Python and JSON files without executing application code.

### Supported checks

- Python source using `ast.parse()`.
- JSON files using strict JSON parsing.
- UTF-8 file encoding.

### Example

```bash
python local-agent/tools/syntax_check.py . \
  —max-files 10000 \
  —max-file-bytes 2000000 \
  —max-total-bytes 50000000
```

It does not execute Python files or JavaScript files.

JavaScript syntax checking should use the separate Node.js checker where available.

—

## 10. Task Runner

**File:** `task_runner.py`

Runs only a fixed set of predefined repository tools.

### Available tasks

| Task | Script |
|—|—|
| `validate` | `validate_repository.py` |
| `catalog` | `file_catalog.py` |
| `security` | `security_audit.py` |
| `syntax` | `syntax_check.py` |

### Default task selection

```text
validate
syntax
security
```

### Examples

Run selected tasks:

```bash
python local-agent/tools/task_runner.py . \
  —tasks validate security \
  —timeout 120
```

Run all default checks:

```bash
python local-agent/tools/task_runner.py .
```

Run the catalogue separately:

```bash
python local-agent/tools/task_runner.py . \
  —tasks catalog
```

### Execution controls

The runner:

- Uses a fixed task allowlist.
- Uses `subprocess` without a shell.
- Does not interpret task descriptions as commands.
- Applies an execution timeout to each task.
- Captures bounded output.
- Reports individual task exit codes.

The runner is not an OS-level sandbox. A timeout does not guarantee that every child process created by a task has been terminated.

The `catalog` task writes a report and is therefore not included in the default task selection.

—

## 11. Shared Compatibility Utilities

**File:** `compatible_share.py`

Contains reusable helpers for path validation, file access, JSON operations, and standardized operation results.

### Available functions

- `validate_path()`
- `read_text()`
- `read_json()`
- `write_text_atomic()`
- `write_json_atomic()`
- `operation_result()`

### Example

```python
from tools.compatible_share import (
    read_json,
    write_json_atomic,
)

config = read_json(
    “config/settings.json”,
    root=“.”,
)

write_json_atomic(
    “reports/settings-copy.json”,
    config,
    root=“.”,
    create_directories=True,
)
```

File replacement requires explicit `overwrite=True`.

—

## 12. Exit Codes

The utilities use the following general conventions:

| Exit code | Meaning |
|—|—|
| `0` | Successful operation |
| `1` | Validation failure, potential findings, or task failure |
| `2` | Invalid configuration, incomplete scan, or execution error |

Individual utilities may use a more specific interpretation. Refer to their command output and implementation.

—

## 13. Safety Defaults

The tools follow these principles:

1. Repository paths must remain inside the selected root.
2. Recursive scans do not intentionally follow symbolic links.
3. Common dependency directories, caches, and generated outputs are excluded.
4. File reads are bounded where supported.
5. JSON parsing rejects non-standard constants.
6. File writes are explicit operations.
7. Existing files are not replaced by default in report-writing helpers.
8. Task execution is restricted to a predefined script allowlist.
9. Task text is never passed to a shell.
10. Secret-like values are not printed in security audit findings.

These controls reduce accidental damage but do not eliminate every filesystem race or operating-system-level risk.

—

## 14. Verification

Run verification commands from the MedOrbits repository root.

### 14.1 Compile all Python tools

```bash
python -m compileall -q local-agent/tools
```

### 14.2 Check individual utilities

```bash
python -m py_compile local-agent/tools/repository_manager.py
python -m py_compile local-agent/tools/file_catalog.py
python -m py_compile local-agent/tools/security_audit.py
python -m py_compile local-agent/tools/validate_repository.py
python -m py_compile local-agent/tools/syntax_check.py
python -m py_compile local-agent/tools/task_runner.py
python -m py_compile local-agent/tools/compatible_share.py
```

### 14.3 Run the main checks

```bash
python local-agent/tools/task_runner.py . \
  —tasks validate syntax security
```

### 14.4 Generate the catalogue separately

```bash
python local-agent/tools/file_catalog.py . \
  —output repository-catalog.json
```

Review all generated reports and errors before making repository changes.

—

## 15. Limitations

These utilities are lightweight repository-maintenance tools.

They do not guarantee:

- Complete secret detection.
- Absence of security vulnerabilities.
- Correctness of all application code.
- Successful API integration.
- Successful deployment.
- Complete dependency security.
- Termination of all subprocess descendants.
- Protection against every concurrent filesystem modification.

Use version control, operating-system permissions, backups, and a complete project test suite for additional protection.

—

## 16. License and Ownership

This software is intended for the MedOrbits project.

Refer to the project’s licensing and ownership terms before redistribution.
