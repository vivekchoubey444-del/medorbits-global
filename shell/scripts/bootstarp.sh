#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL | ENVIRONMENT BOOTSTRAP ENGINE
# File: shell/scripts/bootstrap.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-BOOTSTRAP-002
#
# PURPOSE
#   - Initialize the MedOrbits development environment.
#   - Validate supported Node.js and npm versions.
#   - Validate root package configuration.
#   - Validate package-lock.json consistency.
#   - Install dependencies using npm ci when requested.
#   - Prepare application directories.
#   - Inspect environment configuration without exposing secrets.
#   - Inspect TypeScript configuration.
#   - Optionally check PostgreSQL server readiness.
#   - Provide repeatable environment initialization.
#
# RUNTIME
#   - POSIX sh
#   - Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
#   - npm >=10.9.0
#   - PostgreSQL client utilities (optional)
#
# USAGE
#   sh shell/scripts/bootstrap.sh
#   sh shell/scripts/bootstrap.sh --check
#   sh shell/scripts/bootstrap.sh --install
#   sh shell/scripts/bootstrap.sh --database-check
#   sh shell/scripts/bootstrap.sh --skip-install
#   sh shell/scripts/bootstrap.sh --skip-directories
#   sh shell/scripts/bootstrap.sh --help
#
# SAFETY
#   - Does not overwrite existing .env files.
#   - Does not source environment files.
#   - Does not reset PostgreSQL databases.
#   - Does not execute database migrations.
#   - Does not delete application files.
#   - Does not modify Git history.
#   - npm ci may execute dependency lifecycle scripts.
#
# EXIT CODES
#   0   Bootstrap or validation completed successfully.
#   1   One or more bootstrap operations failed.
#   2   Invalid arguments or configuration.
#   3   Repository structure or path failure.
#   127 Required executable unavailable.
# =============================================================================

set -eu
umask 077

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="bootstrap.sh"
SCRIPT_VERSION="2.0.0"

PROJECT_VERSION="4.1.0"
PROJECT_PACKAGE_NAME="medorbits"
PACKAGE_MANAGER_VERSION="npm@10.9.0"

PROJECT_ROOT=""
SCRIPT_DIR=""

MODE="bootstrap"

INSTALL_DEPENDENCIES=true
CHECK_DATABASE=false
CREATE_DIRECTORIES=true

NODE_SUPPORTED_RANGE="^22.19.0 || ^24.0.0 || >=26.0.0"
MIN_NPM_MAJOR=10
MIN_NPM_MINOR=9

FAILURES=0
WARNINGS=0
PASSED=0
SKIPPED=0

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
  WARNINGS=$((WARNINGS + 1))
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

section() {
  printf '\n============================================================\n'
  printf ' %s\n' "$*"
  printf '============================================================\n'
}

record_pass() {
  PASSED=$((PASSED + 1))
  success "$*"
}

record_failure() {
  FAILURES=$((FAILURES + 1))
  error "$*"
}

record_skip() {
  SKIPPED=$((SKIPPED + 1))
  info "SKIPPED: $*"
}

# =============================================================================
# 03. HELP
# =============================================================================

usage() {
  cat <<'HELP'
MedOrbits Global Environment Bootstrap Engine

Usage:
  sh shell/scripts/bootstrap.sh [options]

Modes:
  --check
      Validate runtime and repository configuration.
      Does not install dependencies or create directories.

  --install
      Enable dependency installation using npm ci.

  --skip-install
      Skip dependency installation.

Options:
  --database-check
      Check PostgreSQL server readiness.

  --skip-directories
      Do not create application directories.

  --help, -h
      Display this help.

  --version
      Display script version.

Examples:
  sh shell/scripts/bootstrap.sh

  sh shell/scripts/bootstrap.sh --check

  sh shell/scripts/bootstrap.sh --install

  sh shell/scripts/bootstrap.sh --database-check

  sh shell/scripts/bootstrap.sh --skip-install

  sh shell/scripts/bootstrap.sh --skip-directories

Supported runtime:
  Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
  npm >=10.9.0

Required root files:
  package.json
  package-lock.json

Database:
  PostgreSQL
  DATABASE_URL, PGSERVICE or PG* environment variables

Default directories:
  storage/
  storage/uploads/
  storage/uploads/documents/
  storage/uploads/temp/
  storage/cache/
  storage/logs/
  storage/backups/
  storage/backups/postgresql/
  data/imports/
  data/exports/
  data/staging/
  data/archive/

Safety:
  Existing environment files are preserved.
  No database migrations are executed.
  No database records are modified.
  npm ci may execute package lifecycle scripts.

HELP
}

# =============================================================================
# 04. COMMAND VALIDATION
# =============================================================================

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    error "Required command unavailable: $1"
    exit 127
  fi
}

# =============================================================================
# 05. PROJECT ROOT
# =============================================================================

resolve_project_root() {
  SCRIPT_DIR="$(
    CDPATH= cd -- "$(dirname -- "$0")" &&
    pwd -P
  )" || {
    error "Unable to resolve script directory."
    exit 3
  }

  PROJECT_ROOT="$(
    CDPATH= cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || {
    error "Unable to resolve project root."
    exit 3
  }

  if [ ! -f "$PROJECT_ROOT/package.json" ] ||
     [ -L "$PROJECT_ROOT/package.json" ]; then
    error "Valid root package.json not found."
    exit 3
  fi

  if [ ! -f "$PROJECT_ROOT/package-lock.json" ] ||
     [ -L "$PROJECT_ROOT/package-lock.json" ]; then
    error "Valid root package-lock.json not found."
    exit 3
  fi

  cd "$PROJECT_ROOT" || {
    error "Unable to enter project root."
    exit 3
  }

  record_pass "Project root: $PROJECT_ROOT"
}

# =============================================================================
# 06. NODE.JS VALIDATION
# =============================================================================

check_node() {
  section "Node.js Runtime"

  require_command node

  NODE_VERSION="$(node --version)" || {
    record_failure "Unable to read Node.js version."
    return 1
  }

  if ! node -e '
    const version = process.versions.node;
    const match = version.match(/^(\d+)\.(\d+)\.(\d+)$/);

    if (!match) {
      console.error("Invalid Node.js version: " + version);
      process.exit(1);
    }

    const major = Number(match[1]);
    const minor = Number(match[2]);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    if (!supported) {
      console.error("Unsupported Node.js version: " + version);
      process.exit(1);
    }
  '; then
    record_failure "Supported Node.js runtime required: $NODE_SUPPORTED_RANGE"
    return 1
  fi

  record_pass "Node.js $NODE_VERSION"
}

# =============================================================================
# 07. NPM VALIDATION
# =============================================================================

check_npm() {
  section "npm Runtime"

  require_command npm

  NPM_VERSION="$(npm --version)" || {
    record_failure "Unable to read npm version."
    return 1
  }

  if ! node -e '
    const version = process.argv[1];
    const match = version.match(/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);

    if (!match) {
      console.error("Invalid npm version: " + version);
      process.exit(1);
    }

    const major = Number(match[1]);
    const minor = Number(match[2]);

    if (major < 10 || (major === 10 && minor < 9)) {
      console.error("npm >=10.9.0 is required.");
      process.exit(1);
    }
  ' "$NPM_VERSION"; then
    record_failure "npm >=10.9.0 required."
    return 1
  fi

  record_pass "npm version: $NPM_VERSION"
}

# =============================================================================
# 08. PACKAGE MANIFEST VALIDATION
# =============================================================================

check_package_manifest() {
  section "Package Manifest"

  if ! node --input-type=module - "$PROJECT_ROOT/package.json" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];

function fail(message) {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
}

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
    fail("Root package manifest must contain a JSON object.");
  }

  if (typeof pkg.name !== "string" || !pkg.name.trim()) {
    fail("Package name is missing.");
  }

  if (typeof pkg.version !== "string" ||
      !/^\d+\.\d+\.\d+$/.test(pkg.version)) {
    fail("Package version must use a stable semantic version.");
  }

  if (pkg.type !== "module") {
    fail("Expected ESM package type.");
  }

  if (pkg.license !== "UNLICENSED") {
    fail("Expected proprietary package license: UNLICENSED.");
  }

  if (pkg.private !== true) {
    fail("Root application package must be private.");
  }

  if (!pkg.engines || typeof pkg.engines.node !== "string") {
    fail("Node.js engine requirement is missing.");
  }

  if (!pkg.engines.npm || typeof pkg.engines.npm !== "string") {
    fail("npm engine requirement is missing.");
  }

  if (pkg.packageManager !== "npm@10.9.0") {
    fail("Expected packageManager npm@10.9.0.");
  }

  console.log(`Application: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Module system: ${pkg.type}`);
  console.log(`License: ${pkg.license}`);
  console.log(`Node requirement: ${pkg.engines.node}`);
  console.log(`npm requirement: ${pkg.engines.npm}`);
  console.log(`Package manager: ${pkg.packageManager}`);

  if (pkg.name !== "medorbits") {
    console.warn(
      "Package name differs from the expected MedOrbits root package name."
    );
  }

  if (pkg.version !== "4.1.0") {
    console.warn(
      "Package version differs from the bootstrap project version 4.1.0."
    );
  }

  if (pkg.engines.npm !== ">=10.9.0") {
    console.warn(
      "Review the npm engine range against the project runtime policy."
    );
  }

  if (!pkg.scripts || typeof pkg.scripts !== "object") {
    console.warn("No npm scripts object is declared.");
  }
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    record_failure "Root package manifest validation failed."
    return 1
  fi

  record_pass "Root package manifest validated."
}

# =============================================================================
# 09. LOCKFILE VALIDATION
# =============================================================================

check_lockfile() {
  section "Dependency Lockfile"

  if ! node --input-type=module - \
    "$PROJECT_ROOT/package.json" \
    "$PROJECT_ROOT/package-lock.json" <<'NODE'
import fs from "node:fs";

const packageFile = process.argv[2];
const lockFile = process.argv[3];

function fail(message) {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
}

try {
  const pkg = JSON.parse(fs.readFileSync(packageFile, "utf8"));
  const lock = JSON.parse(fs.readFileSync(lockFile, "utf8"));

  if (!Number.isInteger(lock.lockfileVersion) ||
      lock.lockfileVersion < 2 ||
      lock.lockfileVersion > 3) {
    fail("Unsupported or invalid npm lockfile version.");
  }

  if (!lock.packages ||
      typeof lock.packages !== "object" ||
      Array.isArray(lock.packages)) {
    fail("Lockfile packages section is missing.");
  }

  const root = lock.packages[""];

  if (!root || typeof root !== "object") {
    fail("Lockfile root package entry is missing.");
  }

  if (root.name !== pkg.name) {
    fail("package.json and package-lock.json package names differ.");
  }

  if (root.version !== pkg.version) {
    fail("package.json and package-lock.json versions differ.");
  }

  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies"
  ]) {
    const manifest = pkg[field] || {};
    const locked = root[field] || {};

    for (const [name, version] of Object.entries(manifest)) {
      if (locked[name] !== version) {
        fail(
          `Lockfile mismatch for ${field}.${name}.`
        );
      }
    }

    for (const name of Object.keys(locked)) {
      if (!(name in manifest)) {
        fail(
          `Lockfile contains an unexpected root ${field} entry: ${name}.`
        );
      }
    }
  }

  console.log(`Lockfile version: ${lock.lockfileVersion}`);
  console.log(`Package entries: ${Object.keys(lock.packages).length}`);
  console.log(`Root package: ${root.name}`);
  console.log(`Root version: ${root.version}`);
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    record_failure "Dependency lockfile validation failed."
    return 1
  fi

  record_pass "Dependency lockfile validated."
}

# =============================================================================
# 10. ENVIRONMENT FILE INSPECTION
# =============================================================================

check_environment() {
  section "Environment Configuration"

  ENV_FILE="$PROJECT_ROOT/.env"
  ENV_TEMPLATE="$PROJECT_ROOT/.env.example"

  if [ -L "$ENV_FILE" ]; then
    record_failure ".env must not be a symbolic link."
    return 1
  fi

  if [ -e "$ENV_FILE" ] && [ ! -f "$ENV_FILE" ]; then
    record_failure ".env exists but is not a regular file."
    return 1
  fi

  if [ -f "$ENV_FILE" ]; then
    record_pass "Local .env file exists."
    info "Existing environment configuration will be preserved."
  elif [ -f "$ENV_TEMPLATE" ]; then
    warning "Local .env file is missing."
    info "Template available: .env.example"
    info "Create your local .env manually."
  else
    warning "Neither .env nor .env.example exists."
    info "Deployment environment variables can still be used."
  fi

  if [ -L "$ENV_TEMPLATE" ]; then
    record_failure ".env.example must not be a symbolic link."
    return 1
  fi

  if [ -e "$ENV_TEMPLATE" ] && [ ! -f "$ENV_TEMPLATE" ]; then
    record_failure ".env.example is not a regular file."
    return 1
  fi

  if [ -f "$ENV_FILE" ]; then
    if command -v git >/dev/null 2>&1 &&
       git -C "$PROJECT_ROOT" rev-parse --is-inside-work-tree \
         >/dev/null 2>&1; then

      if ! git -C "$PROJECT_ROOT" check-ignore -q .env 2>/dev/null; then
        warning ".env may not be excluded by Git ignore rules."
      else
        record_pass ".env is excluded by Git ignore rules."
      fi
    else
      warning "Git ignore status could not be inspected."
    fi
  fi

  # Never source or print the contents of environment files.
  record_pass "Environment file inspection completed."
}

# =============================================================================
# 11. DIRECTORY INITIALIZATION
# =============================================================================

create_application_directories() {
  section "Application Directory Initialization"

  if [ "$CREATE_DIRECTORIES" != true ]; then
    record_skip "Application directory initialization."
    return 0
  fi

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

  DIRECTORY_FAILURES=0

  printf '%s\n' "$DIRECTORIES" |
  while IFS= read -r DIRECTORY; do
    [ -n "$DIRECTORY" ] || continue

    TARGET="$PROJECT_ROOT/$DIRECTORY"

    if [ -L "$TARGET" ]; then
      printf '[ERROR] Symbolic-link directory rejected: %s\n' "$DIRECTORY" >&2
      exit 1
    fi

    if [ -e "$TARGET" ] && [ ! -d "$TARGET" ]; then
      printf '[ERROR] Expected directory but found another file: %s\n' \
        "$DIRECTORY" >&2
      exit 1
    fi

    # Do not allow an existing parent component to redirect directory
    # creation outside the project.
    PARENT="$PROJECT_ROOT"

    OLD_IFS=$IFS
    IFS='/'

    for COMPONENT in $DIRECTORY; do
      [ -n "$COMPONENT" ] || continue

      PARENT="$PARENT/$COMPONENT"

      if [ -L "$PARENT" ]; then
        printf '[ERROR] Symbolic-link path component rejected: %s\n' \
          "$PARENT" >&2
        exit 1
      fi
    done

    IFS=$OLD_IFS

    mkdir -p "$TARGET" || {
      printf '[ERROR] Unable to create directory: %s\n' "$DIRECTORY" >&2
      exit 1
    }
  done || DIRECTORY_FAILURES=$?

  if [ "$DIRECTORY_FAILURES" -ne 0 ]; then
    record_failure "Application directory initialization failed."
    return 1
  fi

  record_pass "Application directories initialized."
}

# =============================================================================
# 12. TYPESCRIPT CONFIGURATION
# =============================================================================

check_typescript_configuration() {
  section "TypeScript Configuration"

  TYPESCRIPT_CONFIG="$PROJECT_ROOT/tsconfig.json"

  if [ -L "$TYPESCRIPT_CONFIG" ]; then
    record_failure "Root tsconfig.json must not be a symbolic link."
    return 1
  fi

  if [ ! -e "$TYPESCRIPT_CONFIG" ]; then
    warning "Root tsconfig.json not found."
    return 0
  fi

  if [ ! -f "$TYPESCRIPT_CONFIG" ]; then
    record_failure "Root tsconfig.json is not a regular file."
    return 1
  fi

  if ! node --input-type=module - "$TYPESCRIPT_CONFIG" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];

try {
  const text = fs.readFileSync(file, "utf8");

  // TypeScript configuration permits JSONC comments and trailing commas.
  // This check verifies file readability and basic JSONC object boundaries.
  if (!text.trim().startsWith("{") ||
      !text.trim().endsWith("}")) {
    throw new Error("tsconfig.json must contain a JSON object.");
  }

  if (text.includes("\0")) {
    throw new Error("tsconfig.json contains a null byte.");
  }

  console.log("Root TypeScript configuration is readable.");
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    record_failure "TypeScript configuration inspection failed."
    return 1
  fi

  record_pass "Root TypeScript configuration inspected."
}

# =============================================================================
# 13. DEPENDENCY INSTALLATION
# =============================================================================

install_dependencies() {
  section "Dependency Installation"

  if [ "$INSTALL_DEPENDENCIES" != true ]; then
    record_skip "npm ci dependency installation."
    return 0
  fi

  info "Installing dependencies using npm ci."
  warning "npm ci may execute lifecycle scripts from installed packages."

  if ! npm ci --no-audit --no-fund; then
    record_failure "npm ci dependency installation failed."
    return 1
  fi

  record_pass "Dependencies installed from package-lock.json."
}

# =============================================================================
# 14. DEPENDENCY VERIFICATION
# =============================================================================

verify_dependencies() {
  section "Dependency Verification"

  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    warning "node_modules directory is unavailable."
    record_skip "Installed dependency inspection."
    return 0
  fi

  if [ -L "$PROJECT_ROOT/node_modules" ]; then
    record_failure "node_modules must not be a symbolic link."
    return 1
  fi

  if [ -d "$PROJECT_ROOT/node_modules/express" ]; then
    record_pass "Express dependency is available."
  else
    warning "Express dependency not found."
    info "Verify whether Express is required by the root application."
  fi

  if [ -f "$PROJECT_ROOT/node_modules/typescript/bin/tsc" ]; then
    record_pass "Local TypeScript compiler is available."
  else
    info "Local TypeScript compiler is not installed."
  fi

  if [ -f "$PROJECT_ROOT/node_modules/pg/package.json" ]; then
    record_pass "PostgreSQL Node.js driver is available."
  else
    warning "PostgreSQL Node.js driver package was not found."
    info "Check the root dependency manifest if database access is required."
  fi
}

# =============================================================================
# 15. POSTGRESQL READINESS CHECK
# =============================================================================

check_postgresql() {
  section "PostgreSQL Readiness"

  require_command pg_isready

  if [ -n "${DATABASE_URL:-}" ]; then
    if pg_isready --dbname="$DATABASE_URL" >/dev/null 2>&1; then
      record_pass "PostgreSQL server is accepting connections."
    else
      record_failure "PostgreSQL server is not accepting connections."
      return 1
    fi

    warning "Server readiness does not verify database authentication."
    return 0
  fi

  if [ -n "${PGSERVICE:-}" ] ||
     [ -n "${PGHOST:-}" ] ||
     [ -n "${PGDATABASE:-}" ]; then

    if pg_isready >/dev/null 2>&1; then
      record_pass "PostgreSQL server is accepting connections."
    else
      record_failure "PostgreSQL server is not accepting connections."
      return 1
    fi

    warning "Server readiness does not verify database authentication."
    return 0
  fi

  record_failure "Database connection settings are unavailable."
  error "Configure DATABASE_URL, PGSERVICE or PGHOST."
  return 2
}

# =============================================================================
# 16. BOOTSTRAP SUMMARY
# =============================================================================

show_summary() {
  section "BOOTSTRAP SUMMARY"

  printf 'Project:       MedOrbits Global\n'
  printf 'Version:       %s\n' "$PROJECT_VERSION"
  printf 'Script:        %s\n' "$SCRIPT_VERSION"
  printf 'Project root:  %s\n' "$PROJECT_ROOT"

  if command -v node >/dev/null 2>&1; then
    printf 'Node.js:       %s\n' "$(node --version)"
  fi

  if command -v npm >/dev/null 2>&1; then
    printf 'npm:           %s\n' "$(npm --version)"
  fi

  printf 'Passed:        %s\n' "$PASSED"
  printf 'Warnings:      %s\n' "$WARNINGS"
  printf 'Failed:        %s\n' "$FAILURES"
  printf 'Skipped:       %s\n' "$SKIPPED"

  printf '\n'
}

# =============================================================================
# 17. MAIN
# =============================================================================

main() {
  section "MEDORBITS GLOBAL BOOTSTRAP ENGINE"

  info "Script version: $SCRIPT_VERSION"
  info "Project version: $PROJECT_VERSION"

  resolve_project_root

  check_node || true
  check_npm || true

  if [ "$FAILURES" -gt 0 ]; then
    show_summary
    error "Runtime prerequisites failed."
    exit 1
  fi

  check_package_manifest || true
  check_lockfile || true
  check_environment || true
  check_typescript_configuration || true

  if [ "$FAILURES" -gt 0 ]; then
    show_summary
    error "Repository validation failed."
    exit 1
  fi

  if [ "$MODE" = "check" ]; then
    record_skip "Dependency installation in check-only mode."
    record_skip "Application directory creation in check-only mode."

    if [ "$CHECK_DATABASE" = true ]; then
      check_postgresql || true
    fi

    show_summary

    if [ "$FAILURES" -gt 0 ]; then
      exit 1
    fi

    section "BOOTSTRAP CHECK COMPLETED"
    success "Repository prerequisites validated."
    exit 0
  fi

  create_application_directories || true
  install_dependencies || true

  if [ "$INSTALL_DEPENDENCIES" = true ] &&
     [ "$FAILURES" -eq 0 ]; then
    verify_dependencies || true
  else
    record_skip "Dependency verification because installation was skipped or failed."
  fi

  if [ "$CHECK_DATABASE" = true ]; then
    check_postgresql || true
  fi

  show_summary

  if [ "$FAILURES" -gt 0 ]; then
    error "Bootstrap completed with failures."
    exit 1
  fi

  section "BOOTSTRAP COMPLETED"
  success "MedOrbits environment initialization completed."

  info "Next steps:"
  info "1. Configure environment variables."
  info "2. Start PostgreSQL if required."
  info "3. Run approved database migrations separately."
  info "4. Execute repository tests and validation."
  info "5. Start the application."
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
      MODE="bootstrap"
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
