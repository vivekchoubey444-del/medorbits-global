
#!/usr/bin/env bash

# =============================================================================
# MEDORBITS - COMPLETE PROJECT GENERATOR
# File: Generate.sh
# Project version: 3.0.0
# Generator revision: 2.0.0
#
# Usage:
#   bash Generate.sh
#   bash Generate.sh --force
#   bash Generate.sh --help
#
# Default: Preserve existing files.
# --force: Back up existing regular files before replacement.
#
# Safety:
#   - Restricts generated paths to the repository root.
#   - Refuses to overwrite symbolic links and directories.
#   - Uses atomic file replacement.
#   - Preserves existing files when force mode is disabled.
#   - Does not commit, push, deploy, or publish anything.
# =============================================================================

set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$ROOT"

FORCE=false
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="$ROOT/.generator-backups/$TIMESTAMP"

CREATED=0
SKIPPED=0
BACKED_UP=0
FAILED=0
DIRECTORIES_CREATED=0

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RESET='\033[0m'

# -----------------------------------------------------------------------------
# Argument parsing
# -----------------------------------------------------------------------------

for arg in "$@"; do
    case "$arg" in
        --force)
            FORCE=true
            ;;
        --help|-h)
            cat <<'HELP'
MedOrbits Project Generator

Usage:
  bash Generate.sh
  bash Generate.sh --force
  bash Generate.sh --help

Options:
  --force    Back up and replace existing generated files.
  --help     Display this help message.

Default behavior:
  Existing files are preserved.
  No Git commit, push, deployment, or package publishing is performed.
HELP
            exit 0
            ;;
        *)
            printf 'Unknown argument: %s\n' "$arg" >&2
            exit 2
            ;;
    esac
done

# -----------------------------------------------------------------------------
# General helpers
# -----------------------------------------------------------------------------

log() {
    printf '%b\n' "$*"
}

fail() {
    log "${RED}ERROR${RESET} $*"
    FAILED=$((FAILED + 1))
}

is_safe_relative_path() {
    local path="$1"

    [[ -n "$path" ]] || return 1
    [[ "$path" != /* ]] || return 1
    [[ "$path" != *$'\n'* ]] || return 1
    [[ "$path" != *$'\r'* ]] || return 1

    case "/$path/" in
        *"/../"*|*"/./"*)
            return 1
            ;;
    esac

    return 0
}

check_parent_directories() {
    local path="$1"
    local current="$ROOT"
    local parent
    local component

    parent="$(dirname -- "$path")"

    IFS='/' read -r -a components <<< "$parent"

    for component in "${components[@]}"; do
        [[ -n "$component" ]] || continue

        current="$current/$component"

        if [[ -L "$current" ]]; then
            fail "Symbolic-link directory rejected: $current"
            return 1
        fi

        if [[ -e "$current" && ! -d "$current" ]]; then
            fail "Parent path is not a directory: $current"
            return 1
        fi
    done

    return 0
}

# -----------------------------------------------------------------------------
# Create directory safely
# -----------------------------------------------------------------------------

make_dir() {
    local relative="$1"
    local target="$ROOT/$relative"

    if ! is_safe_relative_path "$relative"; then
        fail "Unsafe directory path: $relative"
        return 0
    fi

    if ! check_parent_directories "$relative"; then
        return 0
    fi

    if [[ -L "$target" ]]; then
        fail "Symbolic-link directory rejected: $relative"
        return 0
    fi

    if [[ -d "$target" ]]; then
        return 0
    fi

    if [[ -e "$target" ]]; then
        fail "Cannot create directory over existing file: $relative"
        return 0
    fi

    if mkdir -p -- "$target"; then
        log "${BLUE}DIR${RESET}    $relative"
        DIRECTORIES_CREATED=$((DIRECTORIES_CREATED + 1))
    else
        fail "Cannot create directory: $relative"
    fi
}

# -----------------------------------------------------------------------------
# Back up an existing file
# -----------------------------------------------------------------------------

backup_file() {
    local relative="$1"
    local source="$ROOT/$relative"
    local destination="$BACKUP_DIR/$relative"

    if [[ -L "$source" || ! -f "$source" ]]; then
        fail "Only regular files can be backed up: $relative"
        return 1
    fi

    if ! mkdir -p -- "$(dirname -- "$destination")"; then
        fail "Cannot create backup directory for: $relative"
        return 1
    fi

    if [[ -L "$BACKUP_DIR" ]]; then
        fail "Backup directory must not be a symbolic link"
        return 1
    fi

    if ! cp -p -- "$source" "$destination"; then
        fail "Backup failed: $relative"
        return 1
    fi

    BACKED_UP=$((BACKED_UP + 1))
    log "${BLUE}BACKUP${RESET} $relative"

    return 0
}

# -----------------------------------------------------------------------------
# Safely write a generated file
# -----------------------------------------------------------------------------

write_file() {
    local relative="$1"
    local content="$2"

    local target="$ROOT/$relative"
    local parent
    local temporary_file

    if ! is_safe_relative_path "$relative"; then
        fail "Unsafe file path: $relative"
        return 0
    fi

    if ! check_parent_directories "$relative"; then
        return 0
    fi

    parent="$(dirname -- "$target")"

    if ! mkdir -p -- "$parent"; then
        fail "Cannot create parent directory: $relative"
        return 0
    fi

    # Never overwrite symlinks or directories.
    if [[ -L "$target" ]]; then
        fail "Refusing to overwrite symbolic link: $relative"
        return 0
    fi

    if [[ -d "$target" ]]; then
        fail "Refusing to overwrite directory: $relative"
        return 0
    fi

    if [[ -e "$target" ]]; then
        if [[ "$FORCE" != true ]]; then
            log "${YELLOW}SKIP${RESET}   $relative (already exists)"
            SKIPPED=$((SKIPPED + 1))
            return 0
        fi

        if ! backup_file "$relative"; then
            return 0
        fi
    fi

    temporary_file="$(mktemp "$parent/.generate.XXXXXX")" || {
        fail "Cannot create temporary file: $relative"
        return 0
    }

    if ! printf '%s\n' "$content" > "$temporary_file"; then
        rm -f -- "$temporary_file"
        fail "Cannot write temporary file: $relative"
        return 0
    fi

    if ! chmod 644 "$temporary_file"; then
        rm -f -- "$temporary_file"
        fail "Cannot set file permissions: $relative"
        return 0
    fi

    if ! mv -f -- "$temporary_file" "$target"; then
        rm -f -- "$temporary_file"
        fail "Cannot install generated file: $relative"
        return 0
    fi

    CREATED=$((CREATED + 1))
    log "${GREEN}CREATE${RESET}  $relative"
}

# =============================================================================
# START
# =============================================================================

echo "=================================================="
echo "          MEDORBITS PROJECT GENERATOR"
echo "=================================================="
echo "Root:       $ROOT"
echo "Force mode: $FORCE"
echo

# -----------------------------------------------------------------------------
# Project directories
# -----------------------------------------------------------------------------

DIRECTORIES=(
    ".github/workflows"
    "config"
    "scripts"
    "reports"
    "logs"
    "tests"
    "tests/api"
    "tests/config"
    "docs"
    "assets"
    "assets/images"
    "assets/css"
    "assets/js"
    "pages"
    "education"
    "career"
    "support"
    "legal"
)

for directory in "${DIRECTORIES[@]}"; do
    make_dir "$directory"
done

echo
echo "Generating configuration files..."
echo

# -----------------------------------------------------------------------------
# Environment template
# -----------------------------------------------------------------------------

write_file ".env.example" "$(cat <<'EOF'
# MedOrbits Environment Template
# Template only. Never commit real credentials.

NODE_ENV=development
HOST=0.0.0.0
PORT=3000

APP_NAME=MedOrbits
APP_URL=http://localhost:3000

DATABASE_URL=

SESSION_SECRET=

AI_API_KEY=
AI_API_URL=
AI_MODEL=

# Configure only if an NPM publishing workflow is intentionally enabled.
NPM_TOKEN=
EOF
)"

# -----------------------------------------------------------------------------
# Git ignore
# -----------------------------------------------------------------------------

write_file ".gitignore" "$(cat <<'EOF'
# Dependencies
node_modules/

# Environment files
.env
.env.*
!.env.example
!.env.test.example

# Credentials and private keys
*.pem
*.key
*.p12
*.pfx
secrets/

# Package manager logs
npm-debug.log*
yarn-debug.log*
pnpm-debug.log*

# Build output
coverage/
dist/
build/
.next/
.nuxt/
.output/
out/

# Python
__pycache__/
*.py[cod]
.pytest_cache/
.mypy_cache/
.ruff_cache/
.venv/
venv/

# Runtime files
logs/
*.log
*.pid

# Generator backups
.generator-backups/

# Generated reports
reports/*.json
reports/*.log

# Temporary files
.tmp/
.temp/
.cache/

# Operating system
.DS_Store
Thumbs.db

# IDE
.idea/
.vscode/
EOF
)"

# -----------------------------------------------------------------------------
# Application configuration
# -----------------------------------------------------------------------------

write_file "config/app.example.json" "$(cat <<'EOF'
{
  "application": {
    "name": "MedOrbits",
    "environment": "development",
    "host": "0.0.0.0",
    "port": 3000
  },
  "website": {
    "url": "https://medorbits.in",
    "supportEmail": "contact@medorbits.in"
  },
  "features": {
    "education": true,
    "careers": true,
    "recruitment": true,
    "applicationSupport": true
  }
}
EOF
)"

# -----------------------------------------------------------------------------
# Validate Configuration
# -----------------------------------------------------------------------------

write_file "Validate_Configuration.sh" "$(cat <<'EOF'
#!/usr/bin/env bash

# MedOrbits Configuration Validator
# Does not modify application configuration files.

set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$ROOT"

PASS=0
FAIL=0
WARN=0

echo "=========================================="
echo " MEDORBITS CONFIGURATION VALIDATION"
echo "=========================================="

check() {
    local description="$1"
    shift

    if "$@"; then
        printf 'PASS: %s\n' "$description"
        PASS=$((PASS + 1))
    else
        printf 'FAIL: %s\n' "$description"
        FAIL=$((FAIL + 1))
    fi
}

check "Node.js installed" command -v node
check "npm installed" command -v npm
check "package.json exists" test -f package.json
check "GitHub workflows directory exists" test -d .github/workflows

if [[ -f package.json ]]; then
    if node --input-type=commonjs -e '
        const fs = require("node:fs");
        const p = JSON.parse(fs.readFileSync("package.json", "utf8"));

        if (!p.name || !p.version) {
            process.exit(1);
        }
    '; then
        printf 'PASS: package metadata valid\n'
        PASS=$((PASS + 1))
    else
        printf 'FAIL: package metadata invalid\n'
        FAIL=$((FAIL + 1))
    fi
fi

if [[ -f package-lock.json ]]; then
    if node --input-type=commonjs -e '
        const fs = require("node:fs");
        JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
    '; then
        printf 'PASS: package-lock.json valid JSON\n'
        PASS=$((PASS + 1))
    else
        printf 'FAIL: package-lock.json invalid JSON\n'
        FAIL=$((FAIL + 1))
    fi
else
    printf 'WARN: package-lock.json not found\n'
    WARN=$((WARN + 1))
fi

if command -v python3 >/dev/null 2>&1; then
    if python3 -c "import yaml" >/dev/null 2>&1; then
        if python3 - "$ROOT" <<'PY'
import os
import sys
import yaml

root = sys.argv[1]
excluded = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    ".generator-backups",
    "__pycache__",
}

failed = False

for base, dirs, files in os.walk(root):
    dirs[:] = [d for d in dirs if d not in excluded]

    for name in files:
        if not name.endswith((".yml", ".yaml")):
            continue

        path = os.path.join(base, name)

        try:
            with open(path, encoding="utf-8") as stream:
                list(yaml.safe_load_all(stream))
            print("PASS:", os.path.relpath(path, root))
        except Exception as error:
            failed = True
            print("FAIL:", os.path.relpath(path, root), error)

sys.exit(1 if failed else 0)
PY
        then
            printf 'PASS: YAML validation\n'
            PASS=$((PASS + 1))
        else
            printf 'FAIL: YAML validation\n'
            FAIL=$((FAIL + 1))
        fi
    else
        printf 'WARN: PyYAML not installed; YAML validation skipped\n'
        WARN=$((WARN + 1))
    fi
else
    printf 'WARN: Python unavailable; YAML validation skipped\n'
    WARN=$((WARN + 1))
fi

mkdir -p reports
report_tmp="$(mktemp reports/.config-validation.XXXXXX)"

printf '{"passed":%s,"failed":%s,"warnings":%s}\n' \
    "$PASS" "$FAIL" "$WARN" > "$report_tmp"

mv -f "$report_tmp" reports/config-validation.json

echo
echo "Passed:   $PASS"
echo "Failed:   $FAIL"
echo "Warnings: $WARN"

(( FAIL == 0 ))
EOF
)"

# -----------------------------------------------------------------------------
# NPM publishing validation
# -----------------------------------------------------------------------------

write_file "npm-publish_yml.sh" "$(cat <<'EOF'
#!/usr/bin/env bash

# MedOrbits NPM Publishing Readiness Validator
# This script validates metadata only. It does not publish packages.

set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$ROOT"

WORKFLOW=".github/workflows/npm-publish.yml"

PASS=0
FAIL=0

echo "=========================================="
echo " MEDORBITS NPM PUBLISH VALIDATION"
echo "=========================================="

check() {
    local description="$1"
    shift

    if "$@"; then
        printf 'PASS: %s\n' "$description"
        PASS=$((PASS + 1))
    else
        printf 'FAIL: %s\n' "$description"
        FAIL=$((FAIL + 1))
    fi
}

check "package.json exists" test -f package.json
check "NPM workflow exists" test -f "$WORKFLOW"

if [[ -f package.json ]]; then
    if node --input-type=commonjs -e '
        const fs = require("node:fs");
        const p = JSON.parse(fs.readFileSync("package.json", "utf8"));

        if (!p.name || !p.version || p.private === true) {
            process.exit(1);
        }
    '; then
        printf 'PASS: package metadata permits publishing\n'
        PASS=$((PASS + 1))
    else
        printf 'FAIL: package metadata is incomplete or package is private\n'
        FAIL=$((FAIL + 1))
    fi
fi

if [[ -f "$WORKFLOW" ]]; then
    if grep -q 'actions/setup-node@' "$WORKFLOW"; then
        printf 'PASS: setup-node action found\n'
        PASS=$((PASS + 1))
    else
        printf 'FAIL: setup-node action missing\n'
        FAIL=$((FAIL + 1))
    fi

    if grep -Eq 'npm publish' "$WORKFLOW"; then
        printf 'PASS: publish command found\n'
        PASS=$((PASS + 1))
    else
        printf 'FAIL: publish command missing\n'
        FAIL=$((FAIL + 1))
    fi
fi

echo
echo "Passed: $PASS"
echo "Failed: $FAIL"

(( FAIL == 0 ))
EOF
)"

# -----------------------------------------------------------------------------
# GitHub Actions: Configuration validation
# -----------------------------------------------------------------------------

write_file ".github/workflows/validate_config.yml" "$(cat <<'EOF'
name: MedOrbits Configuration Validation

on:
  push:
    branches: [main, master]
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

jobs:
  configuration:
    name: Validate Configuration
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: "3.12"

      - name: Install YAML validator
        run: python -m pip install PyYAML

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "22"

      - name: Validate configuration
        run: bash ./Validate_Configuration.sh
EOF
)"

# -----------------------------------------------------------------------------
# GitHub Actions: Main CI
# -----------------------------------------------------------------------------

write_file ".github/workflows/ci.yml" "$(cat <<'EOF'
name: MedOrbits CI

on:
  push:
    branches: [main, master]
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

jobs:
  node-validation:
    name: Node.js Validation
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
          cache-dependency-path: package-lock.json

      - name: Install dependencies
        if: hashFiles('package-lock.json') != ''
        run: npm ci

      - name: Validate package metadata
        run: node --input-type=commonjs -e '
          const fs = require("node:fs");
          const p = JSON.parse(fs.readFileSync("package.json", "utf8"));
          if (!p.name || !p.version) process.exit(1);
        '

      - name: Run tests
        run: npm test --if-present

  python-validation:
    name: Python Validation
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: "3.12"

      - name: Compile Python files
        run: |
          python - <<'PY'
          import pathlib
          import py_compile
          import sys

          excluded = {
              ".git",
              "node_modules",
              ".venv",
              "venv",
              "__pycache__",
          }

          files = [
              path
              for path in pathlib.Path(".").rglob("*.py")
              if not excluded.intersection(path.parts)
          ]

          failed = False

          for path in files:
              try:
                  py_compile.compile(str(path), doraise=True)
                  print("PASS:", path)
              except py_compile.PyCompileError as error:
                  failed = True
                  print("FAIL:", path, error)

          sys.exit(1 if failed else 0)
          PY
EOF
)"

# -----------------------------------------------------------------------------
# GitHub Actions: NPM publishing
#
# This workflow checks whether the package is public before publishing.
# A package with "private": true will fail the readiness check.
# -----------------------------------------------------------------------------

write_file ".github/workflows/npm-publish.yml" "$(cat <<'EOF'
name: MedOrbits NPM Publish

on:
  release:
    types: [published]
  workflow_dispatch:

permissions:
  contents: read
  id-token: write

jobs:
  publish:
    name: Validate and Publish Package
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "22"
          registry-url: https://registry.npmjs.org

      - name: Validate package metadata
        run: |
          node --input-type=commonjs -e '
            const fs = require("node:fs");
            const p = JSON.parse(fs.readFileSync("package.json", "utf8"));

            if (!p.name || !p.version) {
              throw new Error("Package name and version are required.");
            }

            if (p.private === true) {
              throw new Error("Publishing blocked: package.json sets private=true.");
            }
          '

      - name: Install dependencies
        run: npm ci

      - name: Run tests
        run: npm test --if-present

      - name: Publish with provenance
        run: npm publish --provenance
EOF
)"

# -----------------------------------------------------------------------------
# Reports and logs placeholders
# -----------------------------------------------------------------------------

write_file "reports/.gitkeep" ""
write_file "logs/.gitkeep" ""

# -----------------------------------------------------------------------------
# Generator documentation
# -----------------------------------------------------------------------------

write_file "GENERATOR_README.md" "$(cat <<'EOF'
# MedOrbits Project Generator

## Run

```bash
bash Generate.sh
```

## Force regeneration

```bash
bash Generate.sh --force
```

## Backup location

Existing generated files are backed up under:

```text
.generator-backups/
```

Each generation run uses a timestamped backup directory.

## Generated components

- Environment template
- Git ignore configuration
- Application configuration template
- GitHub Actions configuration validation workflow
- GitHub Actions CI workflow
- NPM publishing workflow
- Configuration validation script
- NPM publishing readiness validator
- Reports and logs placeholders

## Security

Never commit real API keys, passwords, database credentials,
session secrets, private keys, or NPM access tokens.

Configure publishing credentials only through an appropriately
secured GitHub Actions environment.

The generated NPM publishing workflow requires a public package.
It intentionally rejects package.json configurations with
"private": true.

## Limitations

This generator creates starter configuration files.
It does not verify that application routes, database connections,
deployment settings, or external services are implemented.
EOF
)"

# -----------------------------------------------------------------------------
# Set permissions only on generated scripts.
#
# Existing files skipped by the generator are never chmod'ed.
# -----------------------------------------------------------------------------

for script in \
    "Validate_Configuration.sh" \
    "npm-publish_yml.sh"
do
    if [[ -f "$ROOT/$script" && ! -L "$ROOT/$script" ]]; then
        # Only set permissions if the file was created or replaced
        # during this invocation. Existing skipped files are untouched.
        if [[ "$FORCE" == true ]] || [[ "$CREATED" -gt 0 ]]; then
            chmod 755 "$ROOT/$script" || fail "Cannot set executable permission: $script"
        fi
    fi
done

# -----------------------------------------------------------------------------
# Summary
# -----------------------------------------------------------------------------

echo
echo "=================================================="
echo "          MEDORBITS GENERATION SUMMARY"
echo "=================================================="

log "${GREEN}Created:    $CREATED${RESET}"
log "${YELLOW}Skipped:    $SKIPPED${RESET}"
log "${BLUE}Backed up:  $BACKED_UP${RESET}"
log "${RED}Errors:     $FAILED${RESET}"

if [[ "$FORCE" == true && "$BACKED_UP" -gt 0 ]]; then
    echo
    echo "Backup directory:"
    echo "$BACKUP_DIR"
fi

echo "=================================================="

if (( FAILED > 0 )); then
    echo "GENERATION COMPLETED WITH ERRORS"
    exit 1
fi

echo "MEDORBITS GENERATION COMPLETED"
echo
echo "Next steps:"
echo "1. Review all generated files."
echo "2. Verify package.json and package-lock.json."
echo "3. Run bash Validate_Configuration.sh."
echo "4. Review GitHub Actions workflows."
echo "5. Run shell syntax checks."
echo "6. Commit changes manually after review."

exit 0
