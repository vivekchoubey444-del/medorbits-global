
#!/usr/bin/env bash

# =============================================================================
# MEDORBITS - COMPLETE PROJECT GENERATOR
# File: Generate.sh
# Project version: 3.0.0
# Generator revision: 3.0.0
#
# Usage:
#   bash Generate.sh                  # Dry-run only
#   bash Generate.sh --apply          # Create missing files
#   bash Generate.sh --apply --force  # Back up and replace existing files
#   bash Generate.sh --help
#
# Safety:
#   - Dry-run is the default.
#   - --apply is required for filesystem changes.
#   - --force is required to replace existing regular files.
#   - Existing files are backed up before replacement.
#   - Symbolic links and non-regular file targets are rejected.
#   - Generated files are installed using temporary files and rename.
#   - No Git, deployment, publishing, database, or package commands run.
# =============================================================================

set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$ROOT"

APPLY=false
FORCE=false
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="$ROOT/.generator-backups/$TIMESTAMP"

CREATED=0
SKIPPED=0
BACKED_UP=0
FAILED=0
DIRECTORIES_CREATED=0
PLANNED=0

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RESET='\033[0m'

TEMP_FILES=()

cleanup() {
    local file
    for file in "${TEMP_FILES[@]}"; do
        if [[ -n "$file" && -f "$file" && ! -L "$file" ]]; then
            rm -f -- "$file" 2>/dev/null || true
        fi
    done
}

trap cleanup EXIT

log() {
    printf '%b\n' "$*"
}

error() {
    log "${RED}ERROR${RESET} $*"
    FAILED=$((FAILED + 1))
}

usage() {
    cat <<'HELP'
MedOrbits Project Generator

Usage:
  bash Generate.sh
  bash Generate.sh --apply
  bash Generate.sh --apply --force
  bash Generate.sh --help

Options:
  --apply    Perform filesystem changes. Without this option, only preview.
  --force    Back up and replace existing regular files.
             Requires --apply.
  --help     Display this help message.

Behavior:
  Default:
    - Does not create directories or files.
    - Reports what would be created or skipped.

  --apply:
    - Creates missing directories and files.
    - Preserves existing files.

  --apply --force:
    - Backs up existing regular files.
    - Replaces them with generated versions.
    - Stores backups in .generator-backups/.

This generator does not:
  - Install dependencies.
  - Run application scripts or tests.
  - Modify databases.
  - Commit or push Git changes.
  - Deploy or publish packages.
HELP
}

# -----------------------------------------------------------------------------
# Argument parsing
# -----------------------------------------------------------------------------

for arg in "$@"; do
    case "$arg" in
        --apply)
            APPLY=true
            ;;
        --force)
            FORCE=true
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            printf 'Unknown argument: %s\n' "$arg" >&2
            exit 2
            ;;
    esac
done

if [[ "$FORCE" == true && "$APPLY" != true ]]; then
    printf '%s\n' "ERROR: --force requires --apply." >&2
    exit 2
fi

# -----------------------------------------------------------------------------
# Path validation
# -----------------------------------------------------------------------------

is_safe_relative_path() {
    local path="$1"

    [[ -n "$path" ]] || return 1
    [[ "$path" != /* ]] || return 1
    [[ "$path" != *$'\n'* ]] || return 1
    [[ "$path" != *$'\r'* ]] || return 1
    [[ "$path" != *'//' * ]] || return 1

    case "/$path/" in
        */../*|*/./*)
            return 1
            ;;
    esac

    # Only ordinary repository path characters are accepted.
    [[ "$path" =~ ^[A-Za-z0-9._/-]+$ ]] || return 1

    return 0
}

check_parent_directories() {
    local relative="$1"
    local parent
    local current="$ROOT"
    local component
    local components=()

    parent="$(dirname -- "$relative")"

    [[ "$parent" == "." ]] && return 0

    IFS='/' read -r -a components <<< "$parent"

    for component in "${components[@]}"; do
        [[ -n "$component" ]] || continue

        current="$current/$component"

        if [[ -L "$current" ]]; then
            error "Symbolic-link parent rejected: $current"
            return 1
        fi

        if [[ -e "$current" && ! -d "$current" ]]; then
            error "Parent component is not a directory: $current"
            return 1
        fi
    done

    return 0
}

check_backup_path() {
    local relative="$1"
    local current="$ROOT"
    local component
    local components=()

    IFS='/' read -r -a components <<< "$relative"

    for component in "${components[@]}"; do
        [[ -n "$component" ]] || continue
        current="$current/$component"

        if [[ -L "$current" ]]; then
            error "Symbolic link in backup path rejected: $current"
            return 1
        fi

        if [[ -e "$current" && ! -d "$current" ]]; then
            error "Backup path component is not a directory: $current"
            return 1
        fi
    done

    return 0
}

# -----------------------------------------------------------------------------
# Directory creation
# -----------------------------------------------------------------------------

make_dir() {
    local relative="$1"
    local target="$ROOT/$relative"

    if ! is_safe_relative_path "$relative"; then
        error "Unsafe directory path: $relative"
        return 1
    fi

    if ! check_parent_directories "$relative"; then
        return 1
    fi

    if [[ -L "$target" ]]; then
        error "Symbolic-link directory rejected: $relative"
        return 1
    fi

    if [[ -d "$target" ]]; then
        return 0
    fi

    if [[ -e "$target" ]]; then
        error "Cannot create directory over existing file: $relative"
        return 1
    fi

    if [[ "$APPLY" != true ]]; then
        log "${BLUE}WOULD CREATE DIRECTORY${RESET} $relative"
        PLANNED=$((PLANNED + 1))
        return 0
    fi

    if mkdir -- "$target"; then
        log "${BLUE}DIR${RESET} $relative"
        DIRECTORIES_CREATED=$((DIRECTORIES_CREATED + 1))
    else
        error "Cannot create directory: $relative"
        return 1
    fi
}

# -----------------------------------------------------------------------------
# Backup existing regular file
# -----------------------------------------------------------------------------

backup_file() {
    local relative="$1"
    local source="$ROOT/$relative"
    local destination="$BACKUP_DIR/$relative"
    local destination_parent

    if [[ -L "$source" || ! -f "$source" ]]; then
        error "Only regular files can be backed up: $relative"
        return 1
    fi

    if ! check_backup_path ".generator-backups"; then
        return 1
    fi

    if ! check_backup_path ".generator-backups/$TIMESTAMP"; then
        return 1
    fi

    destination_parent="$(dirname -- "$destination")"

    if ! mkdir -p -- "$destination_parent"; then
        error "Cannot create backup directory: $relative"
        return 1
    fi

    if [[ -L "$destination" || -e "$destination" ]]; then
        error "Backup destination already exists or is unsafe: $relative"
        return 1
    fi

    if ! cp -p -- "$source" "$destination"; then
        error "Backup failed: $relative"
        return 1
    fi

    # Compare source and backup content before allowing replacement.
    if ! cmp -s -- "$source" "$destination"; then
        error "Backup verification failed: $relative"
        return 1
    fi

    BACKED_UP=$((BACKED_UP + 1))
    log "${BLUE}BACKUP${RESET} $relative"

    return 0
}

# -----------------------------------------------------------------------------
# Write generated file
#
# Usage:
#   write_file "relative/path" "0644" <<'EOF'
#   file contents
#   EOF
#
# Modes:
#   0644 - ordinary configuration/documentation
#   0755 - executable shell script
# -----------------------------------------------------------------------------

write_file() {
    local relative="$1"
    local mode="$2"

    local target="$ROOT/$relative"
    local parent
    local temporary_file

    if ! is_safe_relative_path "$relative"; then
        error "Unsafe file path: $relative"
        return 1
    fi

    if [[ "$mode" != "0644" && "$mode" != "0755" ]]; then
        error "Unsupported file permission mode: $mode"
        return 1
    fi

    if ! check_parent_directories "$relative"; then
        return 1
    fi

    parent="$(dirname -- "$target")"

    if [[ "$parent" != "." ]]; then
        if [[ "$APPLY" == true ]]; then
            if ! mkdir -p -- "$ROOT/$parent"; then
                error "Cannot create parent directory: $parent"
                return 1
            fi
        fi
    fi

    if [[ -L "$target" ]]; then
        error "Refusing to overwrite symbolic link: $relative"
        return 1
    fi

    if [[ -d "$target" ]]; then
        error "Refusing to overwrite directory: $relative"
        return 1
    fi

    if [[ -e "$target" ]]; then
        if [[ ! -f "$target" ]]; then
            error "Refusing to overwrite non-regular file: $relative"
            return 1
        fi

        if [[ "$FORCE" != true ]]; then
            log "${YELLOW}SKIP${RESET} $relative (already exists)"
            SKIPPED=$((SKIPPED + 1))
            return 0
        fi

        if [[ "$APPLY" != true ]]; then
            error "Internal safety error: replacement without --apply"
            return 1
        fi

        if ! backup_file "$relative"; then
            return 1
        fi
    fi

    if [[ "$APPLY" != true ]]; then
        log "${BLUE}WOULD GENERATE${RESET} $relative"
        PLANNED=$((PLANNED + 1))
        return 0
    fi

    temporary_file="$(mktemp "$ROOT/$parent/.generate.XXXXXX")" || {
        error "Cannot create temporary file: $relative"
        return 1
    }

    TEMP_FILES+=("$temporary_file")

    if ! cat > "$temporary_file"; then
        error "Cannot write temporary file: $relative"
        return 1
    fi

    if ! chmod "$mode" "$temporary_file"; then
        error "Cannot set permissions: $relative"
        return 1
    fi

    # Recheck target immediately before atomic installation.
    if [[ -L "$target" || -d "$target" ]]; then
        error "Target became unsafe before installation: $relative"
        return 1
    fi

    if [[ -e "$target" && "$FORCE" != true ]]; then
        error "Target appeared before installation: $relative"
        return 1
    fi

    if ! mv -f -- "$temporary_file" "$target"; then
        error "Cannot install generated file: $relative"
        return 1
    fi

    CREATED=$((CREATED + 1))
    log "${GREEN}CREATE${RESET} $relative"
}

# =============================================================================
# START
# =============================================================================

echo "=================================================="
echo "          MEDORBITS PROJECT GENERATOR"
echo "=================================================="
echo "Root:       $ROOT"
echo "Apply mode: $APPLY"
echo "Force mode: $FORCE"
echo

if [[ "$APPLY" != true ]]; then
    log "${YELLOW}DRY-RUN: No files or directories will be changed.${RESET}"
    echo
fi

# -----------------------------------------------------------------------------
# Project directories
# -----------------------------------------------------------------------------

DIRECTORIES=(
    ".github"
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
    make_dir "$directory" || true
done

echo
echo "Generating configuration files..."
echo

# -----------------------------------------------------------------------------
# Environment template
# -----------------------------------------------------------------------------

write_file ".env.example" "0644" <<'EOF'
# MedOrbits Environment Template
# Template only. Never commit real credentials.

NODE_ENV=development
HOST=0.0.0.0
PORT=3000

APP_NAME=MedOrbits
APP_URL=http://localhost:3000

DATABASE_URL=
DATABASE_SSL=true

SESSION_SECRET=
JWT_SECRET=
JWT_REFRESH_SECRET=

AI_API_KEY=
AI_API_URL=
AI_MODEL=

# Configure only if NPM publishing is intentionally enabled.
NPM_TOKEN=
EOF

# -----------------------------------------------------------------------------
# Git ignore
# -----------------------------------------------------------------------------

write_file ".gitignore" "0644" <<'EOF'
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

# -----------------------------------------------------------------------------
# Application configuration template
# -----------------------------------------------------------------------------

write_file "config/app.example.json" "0644" <<'EOF'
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

# -----------------------------------------------------------------------------
# Configuration validator
# Read-only: does not write reports or install dependencies.
# -----------------------------------------------------------------------------

write_file "Validate_Configuration.sh" "0755" <<'EOF'
#!/usr/bin/env bash

# MedOrbits Configuration Validator
# Read-only validation. No installation or configuration changes.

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
        const p = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));

        if (!p.lockfileVersion || !p.packages) {
            process.exit(1);
        }
    '; then
        printf 'PASS: package-lock.json valid\n'
        PASS=$((PASS + 1))
    else
        printf 'FAIL: package-lock.json invalid\n'
        FAIL=$((FAIL + 1))
    fi
else
    printf 'WARN: package-lock.json not found\n'
    WARN=$((WARN + 1))
fi

if command -v python3 >/dev/null 2>&1; then
    if python3 -c "import yaml" >/dev/null 2>&1; then
        if python3 - <<'PY'
from pathlib import Path
import sys
import yaml

excluded = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    ".generator-backups",
}

failed = False

for path in Path(".").rglob("*"):
    if not path.is_file() or path.is_symlink():
        continue

    if excluded.intersection(path.parts):
        continue

    if path.suffix not in {".yml", ".yaml"}:
        continue

    try:
        with path.open(encoding="utf-8") as stream:
            list(yaml.safe_load_all(stream))
        print("PASS:", path)
    except Exception as error:
        failed = True
        print("FAIL:", path, error)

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
        printf 'WARN: PyYAML unavailable; YAML validation skipped\n'
        WARN=$((WARN + 1))
    fi
else
    printf 'WARN: Python unavailable; YAML validation skipped\n'
    WARN=$((WARN + 1))
fi

echo
echo "Passed:   $PASS"
echo "Failed:   $FAIL"
echo "Warnings: $WARN"

(( FAIL == 0 ))
EOF

# -----------------------------------------------------------------------------
# NPM publishing readiness validator
# This does not publish packages or access credentials.
# -----------------------------------------------------------------------------

write_file "npm-publish_yml.sh" "0755" <<'EOF'
#!/usr/bin/env bash

# MedOrbits NPM Publishing Readiness Validator
# Read-only. Does not publish packages or access credentials.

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
        printf 'FAIL: package metadata incomplete or package is private\n'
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

# -----------------------------------------------------------------------------
# GitHub Actions: Configuration validation
# -----------------------------------------------------------------------------

write_file ".github/workflows/validate_config.yml" "0644" <<'EOF'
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

# -----------------------------------------------------------------------------
# GitHub Actions: Main CI
# -----------------------------------------------------------------------------

write_file ".github/workflows/ci.yml" "0644" <<'EOF'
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

      - name: Verify package files
        run: |
          test -f package.json
          test -f package-lock.json

      - name: Install dependencies
        run: npm ci

      - name: Validate package metadata
        run: |
          node --input-type=commonjs -e '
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

      - name: Validate Python syntax
        run: |
          python - <<'PY'
          import ast
          import pathlib
          import sys

          excluded = {
              ".git",
              "node_modules",
              ".venv",
              "venv",
              "__pycache__",
              ".generator-backups",
          }

          files = [
              path
              for path in pathlib.Path(".").rglob("*.py")
              if not excluded.intersection(path.parts)
          ]

          failed = False

          for path in files:
              try:
                  ast.parse(
                      path.read_text(encoding="utf-8-sig"),
                      filename=str(path),
                  )
                  print("PASS:", path)
              except (SyntaxError, UnicodeError, OSError) as error:
                  failed = True
                  print("FAIL:", path, error)

          sys.exit(1 if failed else 0)
          PY
EOF

# -----------------------------------------------------------------------------
# GitHub Actions: NPM publishing
#
# Publishing is disabled unless the repository variable
# NPM_PUBLISH_ENABLED is explicitly set to "true".
#
# The package must also be public and configured for trusted publishing.
# -----------------------------------------------------------------------------

write_file ".github/workflows/npm-publish.yml" "0644" <<'EOF'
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
    if: vars.NPM_PUBLISH_ENABLED == 'true'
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

# -----------------------------------------------------------------------------
# Reports and logs placeholders
# -----------------------------------------------------------------------------

write_file "reports/.gitkeep" "0644" <<'EOF'
EOF

write_file "logs/.gitkeep" "0644" <<'EOF'
EOF

# -----------------------------------------------------------------------------
# Generator documentation
# -----------------------------------------------------------------------------

write_file "GENERATOR_README.md" "0644" <<'EOF'
# MedOrbits Project Generator

## Preview

```bash
bash Generate.sh
```

The default mode is a dry-run. It does not create or modify files.

## Generate missing files

```bash
bash Generate.sh --apply
```

Existing files are preserved.

## Replace existing generated files

```bash
bash Generate.sh --apply --force
```

Existing regular files are backed up before replacement.

## Backup location

```text
.generator-backups/
```

Each run uses a timestamped backup directory.

## Generated components

- Environment template
- Git ignore configuration
- Application configuration template
- Configuration validation script
- NPM publishing readiness validator
- GitHub Actions configuration validation workflow
- GitHub Actions CI workflow
- Gated NPM publishing workflow
- Reports and logs placeholders

## Security

Never commit real API keys, passwords, database credentials,
session secrets, private keys, or NPM access tokens.

Configure publishing credentials through a secured GitHub
Actions environment and use npm trusted publishing.

The generated NPM workflow is disabled unless the repository
variable `NPM_PUBLISH_ENABLED` is explicitly set to `true`.

The package must also be configured as publishable and must
not set `"private": true`.

## Limitations

This generator creates starter configuration files.

It does not establish that application routes, database
connections, authentication, payment processing, deployment
settings, or external services are implemented or tested.

Review generated files before committing them.
EOF

# =============================================================================
# SUMMARY
# =============================================================================

echo
echo "=================================================="
echo "          MEDORBITS GENERATION SUMMARY"
echo "=================================================="

if [[ "$APPLY" == true ]]; then
    log "${GREEN}Created:      $CREATED${RESET}"
    log "${YELLOW}Skipped:      $SKIPPED${RESET}"
    log "${BLUE}Backed up:    $BACKED_UP${RESET}"
    log "${RED}Errors:       $FAILED${RESET}"
    echo "Directories:  $DIRECTORIES_CREATED"

    if [[ "$BACKED_UP" -gt 0 ]]; then
        echo
        echo "Backup directory:"
        echo "$BACKUP_DIR"
    fi
else
    echo "Planned items: $PLANNED"
    echo "Existing files skipped: $SKIPPED"
    echo "Errors: $FAILED"
fi

echo "=================================================="

if (( FAILED > 0 )); then
    echo "GENERATION COMPLETED WITH ERRORS"
    exit 1
fi

if [[ "$APPLY" != true ]]; then
    echo
    echo "DRY-RUN COMPLETED."
    echo "Review the planned changes before applying."
    echo
    echo "To create missing files:"
    echo "  bash Generate.sh --apply"
    echo
    echo "To back up and replace existing files:"
    echo "  bash Generate.sh --apply --force"
    exit 0
fi

echo "MEDORBITS GENERATION COMPLETED"
echo
echo "Next steps:"
echo "1. Review all generated files."
echo "2. Verify package.json and package-lock.json."
echo "3. Check the selected database architecture."
echo "4. Run bash -n Generate.sh."
echo "5. Run bash -n Validate_Configuration.sh."
echo "6. Run bash -n npm-publish_yml.sh."
echo "7. Review GitHub Actions workflows."
echo "8. Validate the workflows before enabling them."
echo "9. Review Git changes before committing."

exit 0
