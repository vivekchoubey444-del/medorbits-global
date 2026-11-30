
#!/usr/bin/env bash

# ============================================================
# MEDORBITS - COMPLETE PROJECT GENERATOR
# File: Generate.sh
# Version: 1.0.0
#
# Usage:
#   bash Generate.sh
#   bash Generate.sh --force
#
# Default: Preserve existing files.
# --force: Backup existing generated files before replacement.
# ============================================================

set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

FORCE=false
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="$ROOT/.generator-backups/$TIMESTAMP"

CREATED=0
SKIPPED=0
BACKED_UP=0
FAILED=0

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RESET='\033[0m'

for arg in "$@"; do
    case "$arg" in
        --force) FORCE=true ;;
        --help|-h)
            echo "Usage: bash Generate.sh [--force]"
            exit 0
            ;;
        *)
            echo "Unknown argument: $arg"
            exit 1
            ;;
    esac
done

echo "=================================================="
echo "       MEDORBITS PROJECT GENERATOR"
echo "=================================================="
echo "Root: $ROOT"
echo "Force mode: $FORCE"
echo

# ------------------------------------------------------------
# Create directory
# ------------------------------------------------------------

make_dir() {
    local dir="$1"

    if mkdir -p "$dir"; then
        echo -e "${BLUE}DIR${RESET}  $dir"
    else
        echo -e "${RED}ERROR${RESET} Cannot create $dir"
        ((FAILED+=1))
    fi
}

# ------------------------------------------------------------
# Write file safely
# ------------------------------------------------------------

write_file() {
    local path="$1"
    local content="$2"

    mkdir -p "$(dirname "$path")"

    if [[ -f "$path" ]]; then
        if [[ "$FORCE" != true ]]; then
            echo -e "${YELLOW}SKIP${RESET} $path (already exists)"
            ((SKIPPED+=1))
            return 0
        fi

        mkdir -p "$BACKUP_DIR/$(dirname "$path")"

        if cp -p "$path" "$BACKUP_DIR/$path"; then
            echo -e "${BLUE}BACKUP${RESET} $path"
            ((BACKED_UP+=1))
        else
            echo -e "${RED}ERROR${RESET} Backup failed: $path"
            ((FAILED+=1))
            return 1
        fi
    fi

    local temporary_file
    temporary_file="$(mktemp "$(dirname "$path")/.generate.XXXXXX")"

    if printf '%s\n' "$content" > "$temporary_file" &&
       mv "$temporary_file" "$path"; then
        echo -e "${GREEN}CREATE${RESET} $path"
        ((CREATED+=1))
    else
        rm -f "$temporary_file"
        echo -e "${RED}ERROR${RESET} Could not write $path"
        ((FAILED+=1))
        return 1
    fi
}

# ------------------------------------------------------------
# Project directories
# ------------------------------------------------------------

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

# ------------------------------------------------------------
# Environment template
# ------------------------------------------------------------

write_file ".env.example" '
# MedOrbits Environment Template
# Never commit real credentials.

NODE_ENV=development
PORT=3000

APP_NAME=MedOrbits
APP_URL=http://localhost:3000

DATABASE_URL=

SESSION_SECRET=
AI_API_KEY=
AI_API_URL=
AI_MODEL=

NPM_TOKEN=
'

# ------------------------------------------------------------
# Git ignore
# ------------------------------------------------------------

write_file ".gitignore" '
node_modules/
.env
.env.*
!.env.example

npm-debug.log*
yarn-debug.log*

coverage/
dist/
build/
.next/

__pycache__/
*.pyc
.venv/
venv/

.generator-backups/
reports/*.json
reports/*.log
logs/
.DS_Store
'

# ------------------------------------------------------------
# Application configuration
# ------------------------------------------------------------

write_file "config/app.example.json" '
{
  "application": {
    "name": "MedOrbits",
    "environment": "development",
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
'

# ------------------------------------------------------------
# Validate Configuration Script
# ------------------------------------------------------------

write_file "Validate_Configuration.sh" '
#!/usr/bin/env bash

set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

echo "=========================================="
echo " MEDORBITS CONFIGURATION VALIDATION"
echo "=========================================="

FAIL=0
PASS=0

check() {
    local description="$1"
    shift

    if "$@"; then
        echo "PASS: $description"
        ((PASS+=1))
    else
        echo "FAIL: $description"
        ((FAIL+=1))
    fi
}

check "Node.js installed" command -v node
check "npm installed" command -v npm
check "package.json exists" test -f package.json
check "GitHub workflows directory exists" test -d .github/workflows

if [[ -f package.json ]]; then
    if node -e "
        const p = require('./package.json');
        if (!p.name || !p.version) process.exit(1);
    "; then
        echo "PASS: package metadata valid"
        ((PASS+=1))
    else
        echo "FAIL: package metadata invalid"
        ((FAIL+=1))
    fi
fi

if [[ -f package-lock.json ]]; then
    if node -e "
        JSON.parse(require('fs').readFileSync('package-lock.json'));
    "; then
        echo "PASS: package-lock.json valid"
        ((PASS+=1))
    else
        echo "FAIL: package-lock.json invalid"
        ((FAIL+=1))
    fi
else
    echo "WARN: package-lock.json not found"
fi

if command -v python3 >/dev/null 2>&1; then
    if python3 -c "import yaml" >/dev/null 2>&1; then
        if python3 - "$ROOT" <<'"'"'PY'"'"'
import os, sys, yaml

root = sys.argv[1]
failed = False

for base, dirs, files in os.walk(root):
    dirs[:] = [
        d for d in dirs
        if d not in {
            ".git", "node_modules", ".venv",
            "venv", ".generator-backups"
        }
    ]

    for name in files:
        if name.endswith((".yml", ".yaml")):
            path = os.path.join(base, name)
            try:
                with open(path, encoding="utf-8") as f:
                    yaml.safe_load(f)
                print("PASS:", os.path.relpath(path, root))
            except Exception as e:
                failed = True
                print("FAIL:", os.path.relpath(path, root), e)

sys.exit(1 if failed else 0)
PY
        then
            echo "PASS: YAML validation"
            ((PASS+=1))
        else
            echo "FAIL: YAML validation"
            ((FAIL+=1))
        fi
    else
        echo "WARN: PyYAML not installed; YAML validation skipped"
    fi
else
    echo "WARN: Python unavailable; YAML validation skipped"
fi

echo
echo "Passed: $PASS"
echo "Failed: $FAIL"

mkdir -p reports
printf '{"passed":%s,"failed":%s}\n' "$PASS" "$FAIL" \
    > reports/config-validation.json

(( FAIL == 0 ))
'

# ------------------------------------------------------------
# NPM publishing validation
# ------------------------------------------------------------

write_file "npm-publish_yml.sh" '
#!/usr/bin/env bash

set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

WORKFLOW=".github/workflows/npm-publish.yml"

echo "=========================================="
echo " MEDORBITS NPM PUBLISH VALIDATION"
echo "=========================================="

FAIL=0

check() {
    if "$@"; then
        echo "PASS: $1"
    else
        echo "FAIL: $1"
        ((FAIL+=1))
    fi
}

check "package.json exists" test -f package.json
check "npm workflow exists" test -f "$WORKFLOW"

if [[ -f package.json ]]; then
    if node -e "
        const p = require('./package.json');
        if (!p.name || !p.version) process.exit(1);
        if (p.private === true) process.exit(2);
    "; then
        echo "PASS: package is publishable by metadata"
    else
        echo "FAIL: package metadata or private flag prevents publishing"
        ((FAIL+=1))
    fi
fi

if [[ -f "$WORKFLOW" ]]; then
    grep -q "actions/setup-node@" "$WORKFLOW" || {
        echo "FAIL: setup-node missing"
        ((FAIL+=1))
    }

    grep -Eq "npm publish|npm-publish" "$WORKFLOW" || {
        echo "FAIL: publish command missing"
        ((FAIL+=1))
    }
fi

echo "Failures: $FAIL"
(( FAIL == 0 ))
'

# ------------------------------------------------------------
# GitHub Actions: Configuration validation
# ------------------------------------------------------------

write_file ".github/workflows/validate_config.yml" '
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
'

# ------------------------------------------------------------
# GitHub Actions: Main CI
# ------------------------------------------------------------

write_file ".github/workflows/ci.yml" '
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
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
          cache-dependency-path: package-lock.json

      - name: Install dependencies
        run: npm ci
        if: hashFiles('package-lock.json') != ''

      - name: Validate package JSON
        run: node -e "JSON.parse(require('fs').readFileSync('package.json'))"

      - name: Run tests
        run: npm test --if-present

  python-validation:
    name: Python Validation
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"

      - name: Check Python files
        run: |
          python - <<'"'"'PY'"'"'
          import pathlib
          import py_compile
          import sys

          files = list(pathlib.Path(".").rglob("*.py"))
          excluded = {"node_modules", ".git", ".venv", "venv"}

          files = [
              p for p in files
              if not excluded.intersection(p.parts)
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
'

# ------------------------------------------------------------
# GitHub Actions: NPM publish
# ------------------------------------------------------------

write_file ".github/workflows/npm-publish.yml" '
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
    name: Publish Package
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "22"
          registry-url: https://registry.npmjs.org
          cache: npm
          cache-dependency-path: package-lock.json

      - name: Install dependencies
        run: npm ci

      - name: Run tests
        run: npm test --if-present

      - name: Publish to NPM
        run: npm publish --provenance
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
'

# ------------------------------------------------------------
# Reports placeholders
# ------------------------------------------------------------

write_file "reports/.gitkeep" '
'

write_file "logs/.gitkeep" '
'

# ------------------------------------------------------------
# README
# ------------------------------------------------------------

write_file "GENERATOR_README.md" '
# MedOrbits Project Generator

## Run

```bash
bash Generate.sh
```

## Force regeneration

```bash
bash Generate.sh --force
```

Existing generated files are backed up in:

```text
.generator-backups/
```

## Generated components

- Configuration templates
- Environment template
- GitHub Actions CI workflow
- YAML validation workflow
- NPM publishing workflow
- Configuration validation script
- NPM publishing validation script
- Reports and logs directories

## Security

Never commit real API keys, passwords, database credentials,
session secrets or NPM access tokens.

Configure NPM_TOKEN under:

GitHub Repository > Settings > Secrets and variables > Actions.
'

# ------------------------------------------------------------
# Permissions
# ------------------------------------------------------------

chmod +x Generate.sh 2>/dev/null || true

for script in \
    Validate_Configuration.sh \
    npm-publish_yml.sh
do
    if [[ -f "$script" ]]; then
        chmod +x "$script"
        echo -e "${GREEN}EXEC${RESET} $script"
    fi
done

# ------------------------------------------------------------
# Summary
# ------------------------------------------------------------

echo
echo "=================================================="
echo "          MEDORBITS GENERATION SUMMARY"
echo "=================================================="

echo -e "${GREEN}Created:    $CREATED${RESET}"
echo -e "${YELLOW}Skipped:    $SKIPPED${RESET}"
echo -e "${BLUE}Backed up:  $BACKED_UP${RESET}"
echo -e "${RED}Errors:     $FAILED${RESET}"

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
echo "1. Review generated files."
echo "2. Check package.json and package-lock.json."
echo "3. Configure GitHub NPM_TOKEN secret if publishing."
echo "4. Run bash Validate_Configuration.sh."
echo "5. Commit and push your changes."

exit 0
