#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL | ENVIRONMENT BOOTSTRAP ENGINE
# File: shell/scripts/bootstrap.sh
# Version: 1.0.0
# Policy: MO-SHELL-BOOTSTRAP-001
#
# PURPOSE
#   - Initialize the MedOrbits development environment.
#   - Validate Node.js and npm versions.
#   - Validate root package configuration.
#   - Verify npm lockfile availability.
#   - Install dependencies using npm ci.
#   - Prepare application directories.
#   - Validate TypeScript configuration.
#   - Optionally verify PostgreSQL connectivity.
#   - Provide repeatable environment initialization.
#
# RUNTIME
#   - POSIX sh
#   - Node.js >=22.19.0 (22.x), 24.x or >=26.0.0
#   - npm >=10.9.0
#   - PostgreSQL client utilities (optional)
#
# USAGE
#   sh shell/scripts/bootstrap.sh
#   sh shell/scripts/bootstrap.sh --check
#   sh shell/scripts/bootstrap.sh --install
#   sh shell/scripts/bootstrap.sh --database-check
#   sh shell/scripts/bootstrap.sh --skip-install
#   sh shell/scripts/bootstrap.sh --help
#
# SAFETY
#   - Does not overwrite existing .env files.
#   - Does not reset PostgreSQL databases.
#   - Does not execute destructive migrations.
#   - Does not delete application files.
#   - Does not modify Git history.
# =============================================================================

set -eu

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="bootstrap.sh"
SCRIPT_VERSION="1.0.0"

PROJECT_ROOT=""
SCRIPT_DIR=""

MODE="bootstrap"

INSTALL_DEPENDENCIES=true
CHECK_DATABASE=false
CREATE_DIRECTORIES=true

MIN_NPM_VERSION="10.9.0"

# =============================================================================
# 02. OUTPUT
# =============================================================================

info() {
  printf '[INFO] %s\n' "$*"
}

success() {
  printf '[SUCCESS] %s\n' "$*"
}

warning() {
  printf '[WARNING] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

section() {
  printf '\n============================================================\n'
  printf ' %s\n' "$*"
  printf '============================================================\n'
}

# =============================================================================
# 03. HELP
# =============================================================================

usage() {
  cat <<'EOF'
MedOrbits Environment Bootstrap Engine

Usage:
  sh shell/scripts/bootstrap.sh [options]

Options:
  --check
      Validate runtime and repository configuration.

  --install
      Install dependencies using npm ci.

  --skip-install
      Skip dependency installation.

  --database-check
      Verify PostgreSQL connectivity.

  --skip-directories
      Do not create application directories.

  --help, -h
      Display help.

  --version
      Display script version.

Examples:
  sh shell/scripts/bootstrap.sh

  sh shell/scripts/bootstrap.sh --check

  sh shell/scripts/bootstrap.sh --install

  sh shell/scripts/bootstrap.sh --database-check

  sh shell/scripts/bootstrap.sh --skip-install

Requirements:
  Node.js >=22.19.0 (22.x), 24.x or >=26.0.0
  npm >=10.9.0
  package.json
  package-lock.json

Database:
  PostgreSQL
  DATABASE_URL or PG* environment variables

Safety:
  Existing environment files are preserved.
  No database migrations are executed.
  No database records are modified.

EOF
}

# =============================================================================
# 04. PROJECT ROOT
# =============================================================================

resolve_project_root() {
  SCRIPT_DIR="$(
    CDPATH= cd -- "$(dirname -- "$0")" &&
    pwd -P
  )" || {
    error "Unable to resolve script directory."
    exit 2
  }

  PROJECT_ROOT="$(
    CDPATH= cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || {
    error "Unable to resolve project root."
    exit 2
  }

  cd "$PROJECT_ROOT"

  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json not found."
    exit 2
  fi

  success "Project root: $PROJECT_ROOT"
}

# =============================================================================
# 05. REQUIRED COMMANDS
# =============================================================================

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    error "Required command unavailable: $1"
    exit 127
  fi
}

# =============================================================================
# 06. NODE.JS VALIDATION
# =============================================================================

check_node() {
  section "Node.js Runtime"

  require_command node

  if ! node -e '
    const [major, minor] = process.versions.node
      .split(".")
      .map(Number);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    if (!supported) {
      console.error(
        "Unsupported Node.js version: " + process.versions.node
      );
      process.exit(1);
    }
  '; then
    error "Supported Node.js runtime required."
    exit 2
  fi

  success "Node.js $(node --version)"
}

# =============================================================================
# 07. NPM VALIDATION
# =============================================================================

check_npm() {
  section "NPM Runtime"

  require_command npm

  NPM_VERSION="$(npm --version)"

  if ! node -e '
    const [major, minor] = process.argv[1]
      .split(".")
      .map(Number);

    if (
      major < 10 ||
      (major === 10 && minor < 9)
    ) {
      process.exit(1);
    }
  ' "$NPM_VERSION"; then
    error "npm >=10.9.0 required."
    exit 2
  fi

  success "npm version: $NPM_VERSION"
}

# =============================================================================
# 08. PACKAGE MANIFEST VALIDATION
# =============================================================================

check_package_manifest() {
  section "Package Manifest"

  node --input-type=module - "$PROJECT_ROOT/package.json" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!pkg.name) {
    throw new Error("Package name is missing.");
  }

  if (!pkg.version) {
    throw new Error("Package version is missing.");
  }

  if (pkg.type !== "module") {
    throw new Error("Expected ESM package type.");
  }

  console.log(`Application: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Module system: ${pkg.type}`);

  if (pkg.engines?.node) {
    console.log(`Node requirement: ${pkg.engines.node}`);
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE

  success "Root package manifest validated."
}

# =============================================================================
# 09. LOCKFILE VALIDATION
# =============================================================================

check_lockfile() {
  section "Dependency Lockfile"

  if [ ! -f "$PROJECT_ROOT/package-lock.json" ]; then
    error "package-lock.json not found."
    exit 2
  fi

  node --input-type=module - "$PROJECT_ROOT/package-lock.json" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];

try {
  const lock = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!lock.lockfileVersion) {
    throw new Error("Invalid lockfile version.");
  }

  if (!lock.packages) {
    throw new Error("Lockfile packages section is missing.");
  }

  console.log(`Lockfile version: ${lock.lockfileVersion}`);
  console.log(`Package entries: ${Object.keys(lock.packages).length}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE

  success "Dependency lockfile validated."
}

# =============================================================================
# 10. ENVIRONMENT FILE VALIDATION
# =============================================================================

check_environment() {
  section "Environment Configuration"

  if [ -f "$PROJECT_ROOT/.env" ]; then
    success "Local .env file exists."
    info "Existing environment configuration will be preserved."
  elif [ -f "$PROJECT_ROOT/.env.example" ]; then
    warning "Local .env file is missing."
    info "Template available: .env.example"
    info "Create your local .env manually."
  else
    warning "No .env or .env.example found."
    info "Deployment environment variables can still be used."
  fi

  if [ -f "$PROJECT_ROOT/.env" ]; then
    if ! git check-ignore -q .env 2>/dev/null; then
      warning ".env may not be excluded by Git ignore rules."
    fi
  fi

  success "Environment inspection completed."
}

# =============================================================================
# 11. DIRECTORY INITIALIZATION
# =============================================================================

create_application_directories() {
  section "Application Directory Initialization"

  DIRECTORIES="
storage
storage/uploads
storage/uploads/documents
storage/uploads/temp
storage/cache
storage/logs
storage/backups
storage/backups/postgresql
data/imports
data/exports
data/staging
data/archive
"

  printf '%s\n' "$DIRECTORIES" |
  while IFS= read -r DIRECTORY; do

    [ -n "$DIRECTORY" ] || continue

    if [ -e "$PROJECT_ROOT/$DIRECTORY" ] &&
       [ ! -d "$PROJECT_ROOT/$DIRECTORY" ]; then
      error "Expected directory but found another file: $DIRECTORY"
      exit 1
    fi

    mkdir -p "$PROJECT_ROOT/$DIRECTORY"

  done

  success "Application directories initialized."
}

# =============================================================================
# 12. TYPESCRIPT CONFIGURATION
# =============================================================================

check_typescript_configuration() {
  section "TypeScript Configuration"

  if [ ! -f "$PROJECT_ROOT/tsconfig.json" ]; then
    warning "Root tsconfig.json not found."
    return 0
  fi

  success "Root TypeScript configuration exists."
}

# =============================================================================
# 13. DEPENDENCY INSTALLATION
# =============================================================================

install_dependencies() {
  section "Dependency Installation"

  if [ "$INSTALL_DEPENDENCIES" != true ]; then
    warning "Dependency installation skipped."
    return 0
  fi

  info "Installing dependencies using npm ci."

  npm ci --no-audit --no-fund

  success "Dependencies installed from package-lock.json."
}

# =============================================================================
# 14. DEPENDENCY VERIFICATION
# =============================================================================

verify_dependencies() {
  section "Dependency Verification"

  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    warning "node_modules directory is unavailable."
    return 0
  fi

  if [ ! -d "$PROJECT_ROOT/node_modules/express" ]; then
    warning "Express dependency not found."
    warning "Verify the root package manifest."
  else
    success "Express dependency is available."
  fi

  if [ -f "$PROJECT_ROOT/node_modules/typescript/bin/tsc" ]; then
    success "Local TypeScript compiler is available."
  else
    info "Local TypeScript compiler is not installed."
  fi
}

# =============================================================================
# 15. POSTGRESQL VALIDATION
# =============================================================================

check_postgresql() {
  section "PostgreSQL Connectivity"

  require_command pg_isready

  if [ -n "${DATABASE_URL:-}" ]; then

    if pg_isready --dbname="$DATABASE_URL" >/dev/null 2>&1; then
      success "PostgreSQL server is accepting connections."
    else
      error "PostgreSQL is not accepting connections."
      exit 1
    fi

    return 0
  fi

  if [ -n "${PGHOST:-}" ]; then

    if pg_isready >/dev/null 2>&1; then
      success "PostgreSQL server is accepting connections."
    else
      error "PostgreSQL is not accepting connections."
      exit 1
    fi

    return 0
  fi

  error "Database connection settings are unavailable."
  error "Configure DATABASE_URL or PGHOST."
  exit 2
}

# =============================================================================
# 16. COMPLETION
# =============================================================================

show_summary() {
  section "BOOTSTRAP SUMMARY"

  success "MedOrbits environment initialization completed."

  info "Project: $PROJECT_ROOT"
  info "Node.js: $(node --version)"
  info "npm: $(npm --version)"

  printf '\n'
  info "Next steps:"
  info "1. Configure your local environment."
  info "2. Start PostgreSQL."
  info "3. Run database migrations separately."
  info "4. Execute repository validation."
  info "5. Start the application."
}

# =============================================================================
# 17. MAIN
# =============================================================================

main() {
  section "MEDORBITS GLOBAL BOOTSTRAP ENGINE"

  info "Version: $SCRIPT_VERSION"

  resolve_project_root
  check_node
  check_npm
  check_package_manifest
  check_lockfile
  check_environment
  check_typescript_configuration

  if [ "$CREATE_DIRECTORIES" = true ]; then
    create_application_directories
  fi

  if [ "$MODE" = "check" ]; then
    section "BOOTSTRAP CHECK COMPLETED"
    success "Repository prerequisites validated."
    exit 0
  fi

  install_dependencies
  verify_dependencies

  if [ "$CHECK_DATABASE" = true ]; then
    check_postgresql
  fi

  show_summary
}

# =============================================================================
# 18. ARGUMENT PARSING
# =============================================================================

while [ "$#" -gt 0 ]; do

  case "$1" in

    --check)
      MODE="check"
      INSTALL_DEPENDENCIES=false
      shift
      ;;

    --install)
      INSTALL_DEPENDENCIES=true
      shift
      ;;

    --skip-install)
      INSTALL_DEPENDENCIES=false
      shift
      ;;

    --database-check)
      CHECK_DATABASE=true
      shift
      ;;

    --skip-directories)
      CREATE_DIRECTORIES=false
      shift
      ;;

    --help|-h)
      usage
      exit 0
      ;;

    --version)
      printf '%s %s\n' "$SCRIPT_NAME" "$SCRIPT_VERSION"
      exit 0
      ;;

    *)
      error "Unknown option: $1"
      usage
      exit 2
      ;;

  esac

done

main

# =============================================================================
# END OF FILE
# =============================================================================
