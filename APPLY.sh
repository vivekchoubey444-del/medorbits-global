#!/usr/bin/env bash
# =============================================================================
# MEDORBITS -- SAFE SETUP & REPOSITORY PREFLIGHT
# File: /APPLY.sh
# Version: 5.0.0
#
# Runtime:
#   Bash 3.2+
#
# PURPOSE:
#   Perform a read-only repository preflight.
#
# SAFETY:
#   - No dependency installation.
#   - No npm/pnpm/yarn/bun scripts executed.
#   - No tests or builds executed.
#   - No network access.
#   - No database operations.
#   - No deployment.
#   - No Git mutations.
#   - No file creation, deletion, or modification.
#   - No environment variable values displayed.
#   - No application source code executed.
#
# IMPORTANT:
#   This script checks repository structure and configuration
#   presence. It does not replace project_health.py.
#
# USAGE:
#   bash APPLY.sh
#   bash APPLY.sh --check-only
#   bash APPLY.sh --validate-only
#   bash APPLY.sh --strict-env
#   bash APPLY.sh --strict-git
#   bash APPLY.sh --strict-validation
#   bash APPLY.sh --help
#
# EXIT CODES:
#   0 = Checks completed successfully.
#   1 = Check failures.
#   2 = Invalid arguments or execution context.
# =============================================================================

set -uo pipefail
IFS=$'\n\t'
umask 077

readonly PROJECT_NAME="MedOrbits"
readonly SCRIPT_NAME="APPLY.sh"
readonly SCRIPT_VERSION="5.0.0"

readonly COLOR_RED=$'\033[0;31m'
readonly COLOR_GREEN=$'\033[0;32m'
readonly COLOR_YELLOW=$'\033[0;33m'
readonly COLOR_BLUE=$'\033[0;34m'
readonly COLOR_CYAN=$'\033[0;36m'
readonly COLOR_RESET=$'\033[0m'

PROJECT_ROOT=""

ERRORS=0
WARNINGS=0
CHECKS=0

STRICT_ENV=0
STRICT_GIT=0
STRICT_VALIDATION=0

declare -a WARNING_MESSAGES=()
declare -a ERROR_MESSAGES=()
declare -a COMPLETED_CHECKS=()

# =============================================================================
# LOGGING
# =============================================================================

info() {
  printf '%s[INFO]%s %s\n' "$COLOR_BLUE" "$COLOR_RESET" "$*"
}

success() {
  printf '%s[OK]%s %s\n' "$COLOR_GREEN" "$COLOR_RESET" "$*"
}

warn() {
  WARNINGS=$((WARNINGS + 1))
  WARNING_MESSAGES+=("$*")
  printf '%s[WARN]%s %s\n' "$COLOR_YELLOW" "$COLOR_RESET" "$*" >&2
}

error() {
  ERRORS=$((ERRORS + 1))
  ERROR_MESSAGES+=("$*")
  printf '%s[ERROR]%s %s\n' "$COLOR_RED" "$COLOR_RESET" "$*" >&2
}

section() {
  printf '\n%s============================================================%s\n' \
    "$COLOR_CYAN" "$COLOR_RESET"
  printf '%s\n' "$*"
  printf '%s============================================================\n' \
    "$COLOR_CYAN"
}

record_check() {
  CHECKS=$((CHECKS + 1))
  COMPLETED_CHECKS+=("$*")
}

# =============================================================================
# HELP
# =============================================================================

show_help() {
  cat <<'HELP'
MedOrbits Safe Setup & Repository Preflight

Usage:
  bash APPLY.sh [options]

Options:
  --help                 Display help.
  --check-only           Run read-only preflight checks.
  --validate-only        Run read-only configuration checks.
  --strict-env           Require .env.example and .gitignore.
  --strict-git           Require a visible .git directory or file.
  --strict-validation    Treat repository warnings as failures.

Default:
  bash APPLY.sh

Checks:
  1. Repository root
  2. Required project files
  3. Package manager lockfile consistency
  4. Environment file presence
  5. Git metadata presence
  6. Common project directories
  7. Repair policy configuration presence
  8. Python health-check script presence
  9. Documentation and deployment configuration presence

Security restrictions:
  - No dependency installation.
  - No package scripts.
  - No tests or builds.
  - No network requests.
  - No database operations.
  - No deployment.
  - No file modifications.
  - No Git mutations.
  - No secret values displayed.

For deeper repository validation, use the separately
approved project_health.py script according to repair-config.json.
HELP
}

# =============================================================================
# ARGUMENT PARSING
# =============================================================================

parse_arguments() {
  while (($#)); do
    case "$1" in
      --help|-h)
        show_help
        exit 0
        ;;

      --check-only|--validate-only)
        # All supported modes are read-only.
        ;;

      --strict-env)
        STRICT_ENV=1
        ;;

      --strict-git)
        STRICT_GIT=1
        ;;

      --strict-validation)
        STRICT_VALIDATION=1
        ;;

      *)
        printf '%s[ERROR]%s Unknown option: %s\n' \
          "$COLOR_RED" "$COLOR_RESET" "$1" >&2
        show_help
        exit 2
        ;;
    esac

    shift
  done
}

# =============================================================================
# REPOSITORY ROOT
# =============================================================================

locate_project_root() {
  section "Repository root"

  PROJECT_ROOT="$(pwd -P)" || {
    error "Cannot determine current directory."
    return 1
  }

  if [[ ! -f "$PROJECT_ROOT/APPLY.sh" ]]; then
    error "APPLY.sh must be executed from the repository root."
    return 1
  fi

  if [[ ! -f "$PROJECT_ROOT/package.json" ]]; then
    error "Root package.json not found."
    return 1
  fi

  success "Repository root detected."
  info "Project: $PROJECT_NAME"
  info "Root: $PROJECT_ROOT"

  record_check "Repository root"
  return 0
}

# =============================================================================
# BASIC FILE VALIDATION
# =============================================================================

check_regular_file() {
  local relative_path="$1"
  local required="${2:-optional}"

  if [[ -L "$PROJECT_ROOT/$relative_path" ]]; then
    error "Symlink rejected: $relative_path"
    return 1
  fi

  if [[ -f "$PROJECT_ROOT/$relative_path" ]]; then
    success "Found: $relative_path"
    return 0
  fi

  if [[ "$required" == "required" ]]; then
    error "Required file missing: $relative_path"
  else
    warn "Optional file missing: $relative_path"
  fi

  return 1
}

check_directory() {
  local relative_path="$1"
  local required="${2:-optional}"

  if [[ -L "$PROJECT_ROOT/$relative_path" ]]; then
    error "Directory symlink rejected: $relative_path"
    return 1
  fi

  if [[ -d "$PROJECT_ROOT/$relative_path" ]]; then
    success "Directory found: $relative_path"
    return 0
  fi

  if [[ "$required" == "required" ]]; then
    error "Required directory missing: $relative_path"
  else
    warn "Optional directory missing: $relative_path"
  fi

  return 1
}

# =============================================================================
# PROJECT MANIFEST
# =============================================================================

check_package_manifest() {
  section "Package manifest"

  check_regular_file "package.json" required || return 1

  info "package.json exists."
  info "JSON syntax validation is not performed by this Bash-only checker."

  record_check "Package manifest presence"
  return 0
}

# =============================================================================
# PACKAGE MANAGER DETECTION
# =============================================================================

check_package_manager() {
  section "Package manager and lockfiles"

  local npm_lock=0
  local pnpm_lock=0
  local yarn_lock=0
  local bun_lock=0
  local lock_count=0

  [[ -f "$PROJECT_ROOT/package-lock.json" ]] && npm_lock=1
  [[ -f "$PROJECT_ROOT/npm-shrinkwrap.json" ]] && npm_lock=1
  [[ -f "$PROJECT_ROOT/pnpm-lock.yaml" ]] && pnpm_lock=1
  [[ -f "$PROJECT_ROOT/yarn.lock" ]] && yarn_lock=1
  [[ -f "$PROJECT_ROOT/bun.lock" ]] && bun_lock=1
  [[ -f "$PROJECT_ROOT/bun.lockb" ]] && bun_lock=1

  lock_count=$((npm_lock + pnpm_lock + yarn_lock + bun_lock))

  if (( lock_count == 0 )); then
    warn "No recognized package-manager lockfile found."
  elif (( lock_count > 1 )); then
    error "Multiple package-manager lockfile types detected."
    error "Review package-manager ownership manually."
  else
    if (( npm_lock )); then
      success "npm lockfile detected."
    elif (( pnpm_lock )); then
      success "pnpm lockfile detected."
    elif (( yarn_lock )); then
      success "Yarn lockfile detected."
    elif (( bun_lock )); then
      success "Bun lockfile detected."
    fi
  fi

  info "No package manager was executed."
  info "No lockfile was generated or modified."

  record_check "Package manager lockfile inspection"
}

# =============================================================================
# ENVIRONMENT SECURITY
# =============================================================================

check_environment() {
  section "Environment configuration"

  local env_file

  if [[ -f "$PROJECT_ROOT/.env" ]]; then
    warn "Root .env file exists. Its contents were not accessed."
  else
    success "No root .env file detected."
  fi

  if [[ -f "$PROJECT_ROOT/.env.example" ]]; then
    success ".env.example found."
  elif (( STRICT_ENV )); then
    error ".env.example is required by --strict-env."
  else
    warn ".env.example is missing."
  fi

  if [[ -f "$PROJECT_ROOT/.gitignore" ]]; then
    success ".gitignore found."
  elif (( STRICT_ENV )); then
    error ".gitignore is required by --strict-env."
  else
    warn ".gitignore is missing."
  fi

  for env_file in \
    ".env.local" \
    ".env.production" \
    ".env.development.local" \
    ".env.test.local" \
    ".env.production.local"
  do
    if [[ -f "$PROJECT_ROOT/$env_file" ]]; then
      warn "Sensitive environment filename exists: $env_file"
      info "File contents were not accessed."
    fi
  done

  record_check "Environment configuration inspection"
}

# =============================================================================
# GIT METADATA
# =============================================================================

check_git() {
  section "Git metadata"

  if [[ -d "$PROJECT_ROOT/.git" || -f "$PROJECT_ROOT/.git" ]]; then
    success "Git metadata detected."
    info "Git status was not queried."
    info "No Git operation was performed."
  else
    if (( STRICT_GIT )); then
      error "Git metadata required by --strict-git."
    else
      warn "Git metadata not found."
    fi
  fi

  record_check "Git metadata inspection"
}

# =============================================================================
# PROJECT STRUCTURE
# =============================================================================

check_structure() {
  section "Project structure"

  local directory

  for directory in \
    assets \
    pages \
    education \
    api \
    src \
    app \
    server \
    routes \
    controllers \
    models \
    services \
    tests \
    scripts \
    tools \
    python \
    deployment \
    .github
  do
    if [[ -d "$PROJECT_ROOT/$directory" ]]; then
      success "Found directory: $directory/"
    fi
  done

  for directory in \
    assets \
    pages \
    api \
    server \
    routes \
    controllers \
    models \
    services
  do
    if [[ ! -d "$PROJECT_ROOT/$directory" ]]; then
      warn "Optional application directory missing: $directory/"
    fi
  done

  record_check "Project structure inspection"
}

# =============================================================================
# REQUIRED AND RECOMMENDED FILES
# =============================================================================

check_project_files() {
  section "Project files"

  local file

  for file in \
    package.json \
    server.js \
    index.html \
    .gitignore \
    .editorconfig \
    .prettierrc.json \
    .prettierignore \
    .pre-commit-config.yaml \
    pyproject.toml \
    pytest.ini \
    ruff.toml \
    repair-config.json \
    project_health.py \
    API.md \
    README.md
  do
    if [[ -f "$PROJECT_ROOT/$file" && ! -L "$PROJECT_ROOT/$file" ]]; then
      success "Found: $file"
    else
      warn "Missing or non-regular file: $file"
    fi
  done

  record_check "Project file inventory"
}

# =============================================================================
# REPAIR POLICY PRESENCE
# =============================================================================

check_repair_policy() {
  section "Repair policy"

  local config="$PROJECT_ROOT/repair-config.json"

  if [[ ! -f "$config" || -L "$config" ]]; then
    error "repair-config.json is missing or is not a regular file."
    return 1
  fi

  success "repair-config.json found."

  info "Policy contents were not interpreted."
  info "This checker does not authorize or execute repair scripts."

  if [[ -f "$PROJECT_ROOT/project_health.py" ]]; then
    success "project_health.py is present."
  else
    warn "project_health.py is missing."
  fi

  record_check "Repair policy presence"
  return 0
}

# =============================================================================
# DEPLOYMENT CONFIGURATION
# =============================================================================

check_deployment() {
  section "Deployment configuration"

  local file

  for file in \
    deployment/Dockerfile \
    deployment/docker-compose.yml \
    deployment/nginx.conf \
    deployment/render.yaml \
    .github/workflows/ci.yml \
    .github/workflows/security-audit.yml \
    .github/workflows/deploy-staging.yml \
    .github/workflows/deploy-production.yml
  do
    if [[ -f "$PROJECT_ROOT/$file" && ! -L "$PROJECT_ROOT/$file" ]]; then
      success "Found: $file"
    else
      info "Not present: $file"
    fi
  done

  info "No deployment configuration was executed."

  record_check "Deployment file inventory"
}

# =============================================================================
# SECURITY REMINDERS
# =============================================================================

security_summary() {
  section "Security reminders"

  info "This checker does not inspect secret values."
  info "This checker does not scan Git history."
  info "This checker does not verify authentication implementation."
  info "This checker does not validate database configuration."
  info "This checker does not execute package scripts."
  info "This checker does not install dependencies."
  info "This checker does not perform deployment."
  info "This checker does not modify repository files."

  record_check "Security restrictions reviewed"
}

# =============================================================================
# FINAL SUMMARY
# =============================================================================

print_summary() {
  section "MedOrbits preflight summary"

  printf 'Version:       %s\n' "$SCRIPT_VERSION"
  printf 'Project root:  %s\n' "$PROJECT_ROOT"
  printf 'Checks:        %s\n' "$CHECKS"
  printf 'Warnings:      %s\n' "$WARNINGS"
  printf 'Errors:        %s\n' "$ERRORS"

  if ((${#COMPLETED_CHECKS[@]})); then
    printf '\nCompleted checks:\n'

    local item
    for item in "${COMPLETED_CHECKS[@]}"; do
      printf '  - %s\n' "$item"
    done
  fi

  if ((${#WARNING_MESSAGES[@]})); then
    printf '\nWarnings:\n'

    local item
    for item in "${WARNING_MESSAGES[@]}"; do
      printf '  - %s\n' "$item"
    done
  fi

  if ((${#ERROR_MESSAGES[@]})); then
    printf '\nErrors:\n'

    local item
    for item in "${ERROR_MESSAGES[@]}"; do
      printf '  - %s\n' "$item"
    done
  fi

  printf '\n'

  if (( ERRORS > 0 )); then
    printf '%s[FAILED]%s Preflight completed with errors.\n' \
      "$COLOR_RED" "$COLOR_RESET"
    return 1
  fi

  if (( STRICT_VALIDATION && WARNINGS > 0 )); then
    printf '%s[FAILED]%s Strict validation rejected warnings.\n' \
      "$COLOR_RED" "$COLOR_RESET"
    return 1
  fi

  printf '%s[PASSED]%s Repository preflight completed.\n' \
    "$COLOR_GREEN" "$COLOR_RESET"

  return 0
}

# =============================================================================
# MAIN
# =============================================================================

main() {
  printf '\n%s%s -- SAFE REPOSITORY PREFLIGHT%s\n' \
    "$COLOR_CYAN" "$PROJECT_NAME" "$COLOR_RESET"

  parse_arguments "$@"

  locate_project_root || return 1

  check_package_manifest || true
  check_package_manager
  check_environment
  check_git
  check_structure
  check_project_files
  check_repair_policy || true
  check_deployment
  security_summary

  print_summary
}

main "$@"