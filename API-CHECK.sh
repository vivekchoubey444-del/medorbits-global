
#!/usr/bin/env bash
# =============================================================================
# MEDORBITS -- SAFE API CHECKER
# File: /API-CHECK.sh
# Policy version: 2.0.0
# Project version: 3.0.0
# Runtime: Node.js >=22
#
# PURPOSE
#   Inspect API configuration, discover route candidates, validate JSON
#   schema/configuration files and optionally test HTTP endpoints.
#
# USAGE
#   bash API-CHECK.sh
#   bash API-CHECK.sh check
#   bash API-CHECK.sh routes
#   bash API-CHECK.sh schemas
#   bash API-CHECK.sh health
#   bash API-CHECK.sh live
#   bash API-CHECK.sh all
#   bash API-CHECK.sh help
#
# ENVIRONMENT
#   API_BASE_URL=http://127.0.0.1:3000
#   API_HEALTH_PATH=/health
#   API_PREFIX=/api
#   API_TIMEOUT=8
#
# SAFETY
#   - HTTP checks use GET requests only.
#   - No automatic dependency installation.
#   - No database migrations or writes.
#   - No automatic deployment.
#   - No destructive Git operations.
#   - Does not read or print .env values.
#   - Does not print application source-code lines.
#
# EXIT CODES
#   0 = Selected checks completed without errors.
#   1 = One or more checks failed.
#   2 = Invalid command or usage.
# =============================================================================

set -uo pipefail
IFS=$'\n\t'

readonly SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

readonly ROOT_DIR="$SCRIPT_DIR"

COMMAND="${1:-all}"

API_BASE_URL="${API_BASE_URL:-http://127.0.0.1:3000}"
API_HEALTH_PATH="${API_HEALTH_PATH:-/health}"
API_PREFIX="${API_PREFIX:-/api}"
API_TIMEOUT="${API_TIMEOUT:-8}"

ERRORS=0
WARNINGS=0

# =============================================================================
# LOGGING
# =============================================================================

log() {
  printf '[API-CHECK] %s\n' "$*"
}

success() {
  printf '[OK] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
  WARNINGS=$((WARNINGS + 1))
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
  ERRORS=$((ERRORS + 1))
}

section() {
  printf '\n%s\n' '============================================================'
  printf '%s\n' "$*"
  printf '%s\n\n' '============================================================'
}

has_command() {
  command -v "$1" >/dev/null 2>&1
}

# =============================================================================
# HELP
# =============================================================================

usage() {
  cat <<'HELP'
MedOrbits Safe API Checker

Usage:
  bash API-CHECK.sh [command]

Commands:
  check       Inspect project and API configuration.
  routes      Discover route/controller candidate files.
  schemas     Validate JSON schema/configuration syntax.
  health      Test the configured health endpoint.
  live        Test health and API prefix endpoints.
  all         Run static checks only (default).
  help        Display this help.

Environment variables:
  API_BASE_URL       Base URL, default http://127.0.0.1:3000
  API_HEALTH_PATH    Health path, default /health
  API_PREFIX         API prefix, default /api
  API_TIMEOUT        HTTP timeout in seconds, default 8

Examples:
  bash API-CHECK.sh check
  bash API-CHECK.sh routes
  bash API-CHECK.sh schemas
  bash API-CHECK.sh health
  bash API-CHECK.sh live
  bash API-CHECK.sh all

  API_BASE_URL=http://127.0.0.1:3000 \
    bash API-CHECK.sh live

Safety:
  - HTTP checks use GET requests only.
  - The all command does not require a running server.
  - Live checks require curl and a reachable server.
  - Route inspection is heuristic, not an integration test.
  - JSON parsing does not replace JSON Schema meta-validation.
HELP
}

# =============================================================================
# BASIC DEPENDENCY CHECKS
# =============================================================================

require_node() {
  if ! has_command node; then
    error "Node.js is required for this check."
    return 1
  fi

  return 0
}

# =============================================================================
# CONFIGURATION VALIDATION
# =============================================================================

validate_settings() {
  section "HTTP configuration validation"

  if ! require_node; then
    return 1
  fi

  if [[ ! "$API_TIMEOUT" =~ ^[1-9][0-9]*$ ]]; then
    error "API_TIMEOUT must be a positive integer."
    return 1
  fi

  if (( API_TIMEOUT > 300 )); then
    error "API_TIMEOUT cannot exceed 300 seconds."
    return 1
  fi

  if [[ "$API_HEALTH_PATH" != /* ]] ||
    [[ "$API_HEALTH_PATH" == *[[:space:]\?#]* ]]; then
    error "API_HEALTH_PATH must be an absolute URL path without spaces, query strings or fragments."
    return 1
  fi

  if [[ "$API_PREFIX" != /* ]] ||
    [[ "$API_PREFIX" == *[[:space:]\?#]* ]]; then
    error "API_PREFIX must be an absolute URL path without spaces, query strings or fragments."
    return 1
  fi

  if ! node - "$API_BASE_URL" <<'NODE'
'use strict';

const { URL } = require('node:url');

try {
  const url = new URL(process.argv[2]);

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Unsupported protocol');
  }

  if (!url.hostname) {
    throw new Error('Missing hostname');
  }

  if (url.username || url.password) {
    throw new Error('Credentials are not permitted in API_BASE_URL');
  }

  if (url.search || url.hash) {
    throw new Error('Query strings and fragments are not permitted');
  }

  process.exit(0);
} catch {
  console.error('Invalid API_BASE_URL. Use a valid HTTP or HTTPS URL without credentials, query strings or fragments.');
  process.exit(1);
}
NODE
  then
    error "API_BASE_URL validation failed."
    return 1
  fi

  success "HTTP configuration passed basic validation."
  return 0
}

# =============================================================================
# PROJECT CONFIGURATION
# =============================================================================

check_project() {
  section "Project configuration"

  local package_file="$ROOT_DIR/package.json"

  if [[ ! -f "$package_file" ]]; then
    warn "package.json not found at repository root."
  elif ! require_node; then
    return 0
  elif node - "$package_file" <<'NODE'
'use strict';

const fs = require('node:fs');

try {
  const pkg = JSON.parse(
    fs.readFileSync(process.argv[2], 'utf8')
  );

  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
    throw new Error('Expected a JSON object');
  }

  console.log(`Package: ${pkg.name || '(unnamed)'}`);
  console.log(`Version: ${pkg.version || '(not specified)'}`);

  const scripts = pkg.scripts || {};

  console.log(
    `Start script: ${scripts.start ? 'available' : 'not defined'}`
  );

  console.log(
    `Test script: ${scripts.test ? 'available' : 'not defined'}`
  );

  if (pkg.engines && pkg.engines.node) {
    console.log('Node.js engine requirement: declared');
  } else {
    console.log('Node.js engine requirement: not declared');
  }
} catch (err) {
  console.error(`Invalid package.json: ${err.message}`);
  process.exit(1);
}
NODE
  then
    success "package.json is valid."
  else
    error "package.json validation failed."
  fi

  if [[ -f "$ROOT_DIR/server.js" ]]; then
    success "Root server.js found."
  else
    warn "Root server.js not found."
  fi

  if [[ -d "$ROOT_DIR/api" ]]; then
    success "api/ directory found."
  else
    warn "api/ directory not found."
  fi

  if [[ -f "$ROOT_DIR/.env" ]]; then
    warn "Root .env file exists. Its contents were not read."
  else
    log "No root .env file detected."
  fi

  if [[ -f "$ROOT_DIR/.env.example" ]]; then
    success ".env.example found."
  else
    warn ".env.example not found."
  fi

  if [[ -f "$ROOT_DIR/package-lock.json" ]]; then
    success "package-lock.json found."
  else
    warn "package-lock.json not found."
  fi
}

# =============================================================================
# ROUTE DISCOVERY
# =============================================================================

check_routes() {
  section "API route inspection"

  local route_count=0
  local route_file

  while IFS= read -r -d '' route_file; do
    route_count=$((route_count + 1))

    log "Candidate: ${route_file#"$ROOT_DIR"/}"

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

  if (( route_count == 0 )); then
    warn "No route/controller candidate files found."
  else
    success "Found $route_count route/controller candidate file(s)."
  fi

  if [[ -f "$ROOT_DIR/server.js" ]]; then
    local registration_count

    registration_count="$(
      grep -Ec 'app\.use|router\.use|app\.route|app\.(get|post|put|patch|delete)' \
        "$ROOT_DIR/server.js" || true
    )"

    if [[ "$registration_count" =~ ^[0-9]+$ ]] &&
      (( registration_count > 0 )); then
      success "Found $registration_count possible route registration(s) in server.js."
    else
      warn "No common route registration patterns detected in server.js."
    fi
  fi

  log "Route discovery does not prove that routes are mounted or reachable."
}

# =============================================================================
# JSON SCHEMA AND CONFIGURATION VALIDATION
# =============================================================================

check_schemas() {
  section "JSON schema/configuration validation"

  if ! require_node; then
    return 0
  fi

  local schema_count=0
  local invalid_count=0
  local file

  while IFS= read -r -d '' file; do
    schema_count=$((schema_count + 1))

    if node - "$file" <<'NODE'
'use strict';

const fs = require('node:fs');

try {
  const value = JSON.parse(
    fs.readFileSync(process.argv[2], 'utf8')
  );

  // JSON Schema permits an object or boolean schema.
  if (
    value === null ||
    (typeof value !== 'object' && typeof value !== 'boolean')
  ) {
    throw new Error('Expected a JSON object or boolean schema');
  }

  if (
    typeof value === 'object' &&
    !Array.isArray(value) &&
    value.$schema !== undefined &&
    typeof value.$schema !== 'string'
  ) {
    throw new Error('$schema must be a string');
  }
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
NODE
    then
      success "Valid JSON: ${file#"$ROOT_DIR"/}"
    else
      error "Invalid JSON schema/configuration: ${file#"$ROOT_DIR"/}"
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
        -name __pycache__ \
      \) -prune \) -o \
      \( -type f \( \
        -iname '*.schema.json' -o \
        -iname 'openapi.json' -o \
        -iname 'swagger.json' \
      \) -print0 \)
  )

  if (( schema_count == 0 )); then
    warn "No recognized JSON schema/OpenAPI files found."
    return 0
  fi

  log "JSON files checked: $schema_count"
  log "Invalid JSON files: $invalid_count"

  if (( invalid_count > 0 )); then
    error "One or more JSON schema/configuration files are invalid."
  else
    success "All discovered JSON files passed syntax and basic structure checks."
  fi
}

# =============================================================================
# HTTP GET CHECK
# =============================================================================

http_get() {
  local url="$1"
  local label="$2"

  if ! has_command curl; then
    error "curl is required for HTTP checks."
    return 1
  fi

  local status

  if ! status="$(
    curl \
      --silent \
      --show-error \
      --output /dev/null \
      --write-out '%{http_code}' \
      --connect-timeout "$API_TIMEOUT" \
      --max-time "$API_TIMEOUT" \
      --proto '=http,https' \
      -- "$url"
  )"; then
    error "$label request failed. Check server availability and connectivity."
    return 1
  fi

  case "$status" in
    2??)
      success "$label returned HTTP $status."
      return 0
      ;;
    *)
      error "$label returned HTTP $status."
      return 1
      ;;
  esac
}

# =============================================================================
# HEALTH ENDPOINT
# =============================================================================

check_health() {
  section "API health endpoint"

  if ! validate_settings; then
    return 0
  fi

  local base="${API_BASE_URL%/}"

  http_get \
    "${base}${API_HEALTH_PATH}" \
    "Health endpoint" || true
}

# =============================================================================
# LIVE API CHECKS
# =============================================================================

check_live() {
  section "Live API checks"

  if ! validate_settings; then
    return 0
  fi

  if ! has_command curl; then
    error "curl is required for live API checks."
    return 0
  fi

  local base="${API_BASE_URL%/}"

  http_get \
    "${base}${API_HEALTH_PATH}" \
    "Health endpoint" || true

  http_get \
    "${base}${API_PREFIX}" \
    "API prefix endpoint" || true
}

# =============================================================================
# STATIC CHECK SUITE
# =============================================================================

run_all() {
  section "MedOrbits static API checks"

  check_project
  check_routes
  check_schemas

  log "Static checks completed."
  log "Use 'bash API-CHECK.sh live' to test HTTP endpoints."
}

# =============================================================================
# SUMMARY
# =============================================================================

print_summary() {
  section "API check summary"

  log "Errors: $ERRORS"
  log "Warnings: $WARNINGS"

  if (( ERRORS > 0 )); then
    error "Selected API checks completed with errors."
    return 1
  fi

  success "Selected API checks completed without reported errors."
  return 0
}

# =============================================================================
# MAIN
# =============================================================================

main() {
  case "$COMMAND" in

    help|-h|--help)
      usage
      return 0
      ;;

    check)
      check_project
      ;;

    routes)
      check_routes
      ;;

    schemas)
      check_schemas
      ;;

    health)
      check_health
      ;;

    live)
      check_live
      ;;

    all)
      run_all
      ;;

    *)
      usage
      error "Unknown command."
      return 2
      ;;

  esac

  print_summary
}

main
