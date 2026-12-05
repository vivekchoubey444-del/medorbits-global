
#!/usr/bin/env bash
# ============================================================
# MEDORBITS -- SAFE REPOSITORY & SECURITY AUDIT
# File: /AUDIT.sh
# Version: 3.0.0
# Runtime: Bash 4+, Node.js >=22 recommended
#
# Usage:
#   bash AUDIT.sh
#   bash AUDIT.sh all
#   bash AUDIT.sh dependencies
#   bash AUDIT.sh secrets
#   bash AUDIT.sh git
#   bash AUDIT.sh api
#   bash AUDIT.sh config
#   bash AUDIT.sh help
#
# Optional:
#   AUDIT_STRICT=1 bash AUDIT.sh all
#
# SAFETY:
#   - Read-only inspection.
#   - No package installation or dependency upgrades.
#   - No network requests.
#   - No Git mutations.
#   - No database migrations or deployments.
#   - Never reads or prints .env contents.
#   - Does not print credential values.
#   - Does not execute application scripts.
#
# EXIT CODES:
#   0 = Checks passed (warnings allowed outside strict mode).
#   1 = Audit errors or strict-mode warnings.
#   2 = Invalid command or usage.
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"
readonly ROOT_DIR="$SCRIPT_DIR"
readonly SCRIPT_NAME="AUDIT.sh"

COMMAND="${1:-all}"
STRICT="${AUDIT_STRICT:-0}"

ERRORS=0
WARNINGS=0
CHECKS=0

declare -a WARNING_MESSAGES=()

# ------------------------------------------------------------
# Logging
# ------------------------------------------------------------

log() {
  printf '[AUDIT] %s\n' "$*"
}

success() {
  printf '[OK] %s\n' "$*"
}

warn() {
  WARNINGS=$((WARNINGS + 1))
  WARNING_MESSAGES+=("$*")
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  ERRORS=$((ERRORS + 1))
  printf '[ERROR] %s\n' "$*" >&2
}

section() {
  printf '\n%s\n' '============================================================'
  printf '%s\n' "$*"
  printf '%s\n\n' '============================================================'
}

has() {
  command -v "$1" >/dev/null 2>&1
}

# ------------------------------------------------------------
# Help
# ------------------------------------------------------------

show_help() {
  cat <<'HELP'
MedOrbits Safe Repository & Security Audit

Usage:
  bash AUDIT.sh [command]

Commands:
  all           Run all local checks (default).
  dependencies  Inspect package manager and dependencies.
  secrets       Inspect tracked sensitive filenames.
  git           Inspect Git state and whitespace.
  api           Inspect API route candidates and JSON schemas.
  config        Validate important project configuration.
  help          Display this help.

Strict mode:
  AUDIT_STRICT=1 bash AUDIT.sh all

Examples:
  bash AUDIT.sh
  bash AUDIT.sh dependencies
  bash AUDIT.sh secrets
  bash AUDIT.sh git
  bash AUDIT.sh api
  bash AUDIT.sh config

Safety:
  - No automatic fixes.
  - No dependency installation.
  - No network requests.
  - No Git mutations.
  - No environment-file contents are read.
  - No deployment or database operations.

Limitations:
  - This is a static audit, not a penetration test.
  - Filename checks cannot prove that secrets are absent.
  - Local dependency inspection does not establish that
    installed packages are free from vulnerabilities.
HELP
}

# ------------------------------------------------------------
# General helpers
# ------------------------------------------------------------

require_node() {
  if ! has node; then
    error "Node.js is required for JSON and package checks."
    return 1
  fi

  return 0
}

is_valid_json() {
  local file="$1"

  node - "$file" <<'NODE'
'use strict';

const fs = require('node:fs');

try {
  const file = process.argv[2];
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));

  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected a JSON object');
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
}

# ------------------------------------------------------------
# Configuration audit
# ------------------------------------------------------------

audit_config() {
  section "Configuration audit"
  CHECKS=$((CHECKS + 1))

  if ! require_node; then
    return
  fi

  local package_file="$ROOT_DIR/package.json"

  if [[ ! -f "$package_file" ]]; then
    error "package.json is missing."
  elif node - "$package_file" <<'NODE'
'use strict';

const fs = require('node:fs');

try {
  const pkg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
    throw new Error('Expected a JSON object');
  }

  if (pkg.scripts !== undefined &&
      (!pkg.scripts || typeof pkg.scripts !== 'object' ||
       Array.isArray(pkg.scripts))) {
    throw new Error('scripts must be an object');
  }

  for (const field of [
    'dependencies',
    'devDependencies',
    'optionalDependencies'
  ]) {
    if (pkg[field] !== undefined &&
        (!pkg[field] || typeof pkg[field] !== 'object' ||
         Array.isArray(pkg[field]))) {
      throw new Error(`${field} must be an object`);
    }
  }

  console.log(`Package: ${pkg.name || '(not specified)'}`);
  console.log(`Version: ${pkg.version || '(not specified)'}`);
  console.log(`Node engine: ${pkg.engines?.node || '(not specified)'}`);

  for (const name of ['start', 'build', 'lint', 'test']) {
    console.log(
      `${name} script: ${
        typeof pkg.scripts?.[name] === 'string' &&
        pkg.scripts[name].trim()
          ? 'configured'
          : 'not configured'
      }`
    );
  }
} catch (error) {
  console.error(`Invalid package.json: ${error.message}`);
  process.exit(1);
}
NODE
  then
    success "package.json is valid."
  else
    error "package.json validation failed."
  fi

  local config_file
  local found_config=0

  for config_file in \
    eslint.config.js \
    eslint.config.cjs \
    eslint.config.mjs \
    .eslintrc.json \
    .prettierrc \
    .prettierrc.json \
    prettier.config.js \
    prettier.config.cjs \
    prettier.config.mjs \
    pyproject.toml \
    pytest.ini \
    ruff.toml \
    .ruff.toml \
    .pre-commit-config.yaml \
    Dockerfile \
    docker-compose.yml \
    compose.yaml \
    render.yaml
  do
    if [[ -f "$ROOT_DIR/$config_file" ]]; then
      log "Found configuration: $config_file"
      found_config=1
    fi
  done

  if (( found_config == 0 )); then
    warn "No recognized optional configuration files found."
  fi

  for config_file in \
    .gitignore \
    .dockerignore \
    .env.example
  do
    if [[ -f "$ROOT_DIR/$config_file" ]]; then
      success "$config_file exists."
    else
      warn "$config_file is missing."
    fi
  done

  if [[ -f "$ROOT_DIR/repair-config.json" ]]; then
    if is_valid_json "$ROOT_DIR/repair-config.json"; then
      success "repair-config.json is valid JSON."
    else
      error "repair-config.json is invalid."
    fi
  fi
}

# ------------------------------------------------------------
# Dependency audit
# ------------------------------------------------------------

audit_dependencies() {
  section "Dependency and package-manager audit"
  CHECKS=$((CHECKS + 1))

  if ! require_node; then
    return
  fi

  if [[ ! -f "$ROOT_DIR/package.json" ]]; then
    error "Cannot inspect dependencies without package.json."
    return
  fi

  local npm_lock=0
  local pnpm_lock=0
  local yarn_lock=0
  local bun_lock=0
  local lock_count=0

  [[ -f "$ROOT_DIR/package-lock.json" ||
     -f "$ROOT_DIR/npm-shrinkwrap.json" ]] && npm_lock=1

  [[ -f "$ROOT_DIR/pnpm-lock.yaml" ]] && pnpm_lock=1
  [[ -f "$ROOT_DIR/yarn.lock" ]] && yarn_lock=1

  [[ -f "$ROOT_DIR/bun.lock" ||
     -f "$ROOT_DIR/bun.lockb" ]] && bun_lock=1

  lock_count=$((npm_lock + pnpm_lock + yarn_lock + bun_lock))

  if (( lock_count == 0 )); then
    warn "No recognized package-manager lockfile found."
  elif (( lock_count > 1 )); then
    error "Multiple package-manager lockfiles detected."
  else
    success "Exactly one package-manager lockfile detected."
  fi

  if [[ -d "$ROOT_DIR/node_modules" ]]; then
    success "node_modules directory exists."
  else
    warn "node_modules is missing; installed dependencies cannot be inspected."
  fi

  if (( npm_lock )); then
    local lock_file="$ROOT_DIR/package-lock.json"

    if [[ ! -f "$lock_file" ]]; then
      lock_file="$ROOT_DIR/npm-shrinkwrap.json"
    fi

    if node - "$ROOT_DIR/package.json" "$lock_file" <<'NODE'
'use strict';

const fs = require('node:fs');

try {
  const pkg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const lock = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));

  if (!lock || typeof lock !== 'object' || Array.isArray(lock)) {
    throw new Error('Lockfile must contain a JSON object');
  }

  if (lock.lockfileVersion !== undefined &&
      ![1, 2, 3].includes(lock.lockfileVersion)) {
    throw new Error('Unsupported npm lockfile version');
  }

  if (lock.name && pkg.name && lock.name !== pkg.name) {
    throw new Error('Package name does not match lockfile name');
  }

  if (lock.version && pkg.version && lock.version !== pkg.version) {
    throw new Error('Package version does not match lockfile version');
  }

  if (lock.packages && lock.packages['']) {
    const root = lock.packages[''];

    if (root.name && pkg.name && root.name !== pkg.name) {
      throw new Error('Root package name mismatch');
    }

    if (root.version && pkg.version && root.version !== pkg.version) {
      throw new Error('Root package version mismatch');
    }
  }

  console.log(`npm lockfile version: ${lock.lockfileVersion || 'legacy'}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
    then
      success "npm lockfile structure and root metadata passed."
    else
      error "npm lockfile validation failed."
    fi
  fi

  node - "$ROOT_DIR/package.json" <<'NODE'
'use strict';

const fs = require('node:fs');

try {
  const pkg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

  console.log(
    `Production dependencies: ${
      Object.keys(pkg.dependencies || {}).length
    }`
  );

  console.log(
    `Development dependencies: ${
      Object.keys(pkg.devDependencies || {}).length
    }`
  );

  console.log(
    `Optional dependencies: ${
      Object.keys(pkg.optionalDependencies || {}).length
    }`
  );
} catch {
  process.exit(1);
}
NODE

  log "No network-based vulnerability audit was performed."
  log "Run a separately approved dependency audit when network access is permitted."
}

# ------------------------------------------------------------
# Secret exposure audit
# ------------------------------------------------------------

audit_secrets() {
  section "Secret exposure audit"
  CHECKS=$((CHECKS + 1))

  if ! has git ||
     ! git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1
  then
    warn "Git repository unavailable; tracked-file checks skipped."
    return
  fi

  local file
  local sensitive_found=0

  while IFS= read -r -d '' file; do
    case "$file" in
      .env|.env.local|.env.production|.env.development|\
      .env.test|.env.development.local|.env.test.local|\
      .env.production.local|\
      */.env|*/.env.local|*/.env.production|\
      */.env.development|*/.env.test|\
      */.env.development.local|*/.env.test.local|\
      */.env.production.local|\
      *.pem|*.key|*.p12|*.pfx|*.keystore|\
      id_rsa|id_ed25519|id_ecdsa|\
      *service-account*.json|*credentials*.json|\
      *private-key*.json)
        warn "Potential sensitive filename is tracked: $file"
        sensitive_found=1
        ;;
    esac
  done < <(git -C "$ROOT_DIR" ls-files -z)

  if (( sensitive_found )); then
    error "Potentially sensitive files are tracked by Git."
  else
    success "No common sensitive filenames detected in tracked files."
  fi

  if [[ -f "$ROOT_DIR/.env" ]]; then
    log "Root .env exists; contents intentionally not inspected."
  fi

  if [[ -f "$ROOT_DIR/.gitignore" ]]; then
    if grep -Eq '(^|/)\.env(\*|/|$)' "$ROOT_DIR/.gitignore" ||
       grep -Eq '(^|/)\.env\.\*' "$ROOT_DIR/.gitignore"
    then
      success ".gitignore contains a common environment-file ignore pattern."
    else
      warn "Review .gitignore for environment-file exclusions."
    fi
  else
    warn ".gitignore is missing."
  fi

  if [[ -f "$ROOT_DIR/.secretsignore" ]]; then
    warn ".secretsignore exists; review exclusions to ensure sensitive paths are not broadly allowlisted."
  else
    warn ".secretsignore is missing."
  fi

  log "Git history is not scanned."
  log "This filename audit cannot prove that secrets are absent."
}

# ------------------------------------------------------------
# Git audit
# ------------------------------------------------------------

audit_git() {
  section "Git repository audit"
  CHECKS=$((CHECKS + 1))

  if ! has git; then
    warn "Git is unavailable."
    return
  fi

  if ! git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    warn "Repository root is not inside a Git work tree."
    return
  fi

  log "Current branch and working tree:"
  git -C "$ROOT_DIR" status --short --branch

  if git -C "$ROOT_DIR" diff --check; then
    success "Tracked-file whitespace check passed."
  else
    error "Tracked-file whitespace issues detected."
  fi

  if ! git -C "$ROOT_DIR" diff --quiet --; then
    warn "Unstaged tracked changes exist."
  fi

  if ! git -C "$ROOT_DIR" diff --cached --quiet --; then
    warn "Staged changes exist."
  fi

  if [[ -n "$(git -C "$ROOT_DIR" ls-files -u)" ]]; then
    error "Unmerged Git index entries detected."
  else
    success "No unmerged Git index entries detected."
  fi

  log "Remote names:"
  git -C "$ROOT_DIR" remote 2>/dev/null || true

  log "Remote URLs are intentionally not displayed."
}

# ------------------------------------------------------------
# API and JSON schema audit
# ------------------------------------------------------------

audit_api() {
  section "API and JSON schema audit"
  CHECKS=$((CHECKS + 1))

  if ! require_node; then
    return
  fi

  local schema_count=0
  local invalid_count=0
  local route_count=0
  local file

  while IFS= read -r -d '' file; do
    schema_count=$((schema_count + 1))

    if node - "$file" <<'NODE'
'use strict';

const fs = require('node:fs');

try {
  const data = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Expected a JSON object');
  }

  if (data.$schema !== undefined &&
      typeof data.$schema !== 'string') {
    throw new Error('$schema must be a string');
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
    then
      success "Valid JSON: ${file#"$ROOT_DIR"/}"
    else
      error "Invalid JSON: ${file#"$ROOT_DIR"/}"
      invalid_count=$((invalid_count + 1))
    fi

  done < <(
    find "$ROOT_DIR" \
      \( -type d \( \
        -name .git -o \
        -name node_modules -o \
        -name coverage -o \
        -name dist -o \
        -name build -o \
        -name vendor -o \
        -name .next -o \
        -name .nuxt -o \
        -name .venv -o \
        -name venv -o \
        -name __pycache__ \
      \) -prune \) -o \
      \( -type f \( \
        -iname '*.schema.json' -o \
        -iname 'openapi.json' -o \
        -iname 'swagger.json' \
      \) -print0 \)
  )

  log "Recognized schema files: $schema_count"

  if (( invalid_count > 0 )); then
    error "$invalid_count schema/configuration JSON file(s) are invalid."
  elif (( schema_count > 0 )); then
    success "All recognized JSON files passed syntax checks."
  else
    warn "No recognized JSON schema or OpenAPI files found."
  fi

  while IFS= read -r -d '' file; do
    route_count=$((route_count + 1))
    log "Route/controller candidate: ${file#"$ROOT_DIR"/}"

  done < <(
    find "$ROOT_DIR" \
      \( -type d \( \
        -name .git -o \
        -name node_modules -o \
        -name coverage -o \
        -name dist -o \
        -name build -o \
        -name vendor -o \
        -name .next -o \
        -name .nuxt -o \
        -name .venv -o \
        -name venv -o \
        -name __pycache__ \
      \) -prune \) -o \
      \( -type f \( \
        -iname '*route*.js' -o \
        -iname '*routes*.js' -o \
        -iname '*controller*.js' -o \
        -iname '*route*.cjs' -o \
        -iname '*routes*.cjs' -o \
        -iname '*route*.mjs' -o \
        -iname '*routes*.mjs' -o \
        -iname '*route*.ts' -o \
        -iname '*routes*.ts' -o \
        -iname '*controller*.ts' -o \
        -iname '*route*.tsx' \
      \) -print0 \)
  )

  log "Route/controller candidate files: $route_count"
  log "Static inspection cannot confirm route mounting, authorization, or reachability."
}

# ------------------------------------------------------------
# Summary
# ------------------------------------------------------------

print_summary() {
  section "Audit summary"

  log "Checks run: $CHECKS"
  log "Errors: $ERRORS"
  log "Warnings: $WARNINGS"

  if ((${#WARNING_MESSAGES[@]} > 0)); then
    printf '\nWarnings recorded:\n'

    local message
    for message in "${WARNING_MESSAGES[@]}"; do
      printf '  - %s\n' "$message"
    done
  fi

  if (( ERRORS > 0 )); then
    error "Audit completed with errors."
    return 1
  fi

  if (( WARNINGS > 0 )); then
    if [[ "$STRICT" == "1" ]]; then
      error "Strict mode is enabled and warnings were reported."
      return 1
    fi

    warn "Audit completed with warnings. Review before release."
    return 0
  fi

  success "No issues were reported by the selected checks."
  return 0
}

# ------------------------------------------------------------
# Main
# ------------------------------------------------------------

main() {
  case "$COMMAND" in
    help|-h|--help)
      show_help
      return 0
      ;;

    config)
      audit_config
      ;;

    dependencies)
      audit_dependencies
      ;;

    secrets)
      audit_secrets
      ;;

    git)
      audit_git
      ;;

    api)
      audit_api
      ;;

    all)
      audit_config
      audit_dependencies
      audit_secrets
      audit_git
      audit_api
      ;;

    *)
      show_help >&2
      error "Unknown command: $COMMAND"
      return 2
      ;;
  esac

  print_summary
}

main "$@"
