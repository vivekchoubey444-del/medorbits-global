#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL | DEVELOPMENT ENVIRONMENT SETUP ENGINE
# File: shell/scripts/setup.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-SETUP-002
#
# PURPOSE
#   - Validate the MedOrbits development environment.
#   - Validate Node.js and npm compatibility.
#   - Validate package.json and package-lock.json.
#   - Initialize a local .env from .env.example when available.
#   - Preserve existing local environment configuration.
#   - Install dependencies through npm ci when requested.
#   - Verify installed dependencies.
#   - Optionally check PostgreSQL connectivity.
#
# RUNTIME
#   - Bash >=4.0
#   - Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
#   - npm >=10.9.0
#
# OPTIONS
#   --skip-install
#   --database-check
#   --dry-run
#   --help
#   --version
#
# SAFETY
#   - Never prints environment variable values.
#   - Never overwrites an existing .env.
#   - Creates new .env files with restrictive permissions.
#   - Never installs dependencies during --dry-run.
#   - Never connects to PostgreSQL during --dry-run.
#   - Never executes database migrations.
#   - npm lifecycle scripts may execute during npm ci.
#
# EXIT CODES
#   0   Setup completed or checks passed.
#   1   Setup or validation failure.
#   2   Invalid arguments or configuration.
#   3   Project structure failure.
#   127 Required executable unavailable.
# =============================================================================

set -Eeuo pipefail

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="setup.sh"
SCRIPT_VERSION="2.0.0"

PROJECT_VERSION="4.1.0"
POLICY="MO-SHELL-SETUP-002"

NODE_SUPPORTED_RANGE="^22.19.0 || ^24.0.0 || >=26.0.0"

SCRIPT_DIR=""
ROOT_DIR=""

SKIP_INSTALL=false
DATABASE_CHECK=false
DRY_RUN=false

NODE_VERSION=""
NPM_VERSION=""

ENV_FILE=""
ENV_TEMPLATE=""

TEMP_DIR=""

PASSED=0
WARNINGS=0
FAILURES=0

# =============================================================================
# 02. OUTPUT
# =============================================================================

log() {
  printf '[SETUP] %s\n' "$*"
}

info() {
  printf '[INFO] %s\n' "$*"
}

success() {
  printf '[SUCCESS] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
  WARNINGS=$((WARNINGS + 1))
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

die() {
  local message="$1"
  local exit_code="${2:-1}"

  error "$message"
  exit "$exit_code"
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

# =============================================================================
# 03. HELP
# =============================================================================

usage() {
  cat <<'HELP'
MedOrbits Global Development Environment Setup

Usage:
  bash shell/scripts/setup.sh [options]

Options:

  --skip-install
      Skip npm dependency installation.
      Existing node_modules will be checked if available.

  --database-check
      Check PostgreSQL readiness and authenticated connectivity.

  --dry-run
      Preview setup operations without creating files,
      installing dependencies or connecting to PostgreSQL.

  --help, -h
      Display help.

  --version
      Display setup engine version.

Default behavior:

  1. Validate project structure.
  2. Validate Node.js and npm versions.
  3. Validate package.json and package-lock.json.
  4. Initialize .env from .env.example if necessary.
  5. Install dependencies using npm ci.
  6. Verify installed dependencies.

Examples:

  bash shell/scripts/setup.sh

  bash shell/scripts/setup.sh --skip-install

  bash shell/scripts/setup.sh --database-check

  bash shell/scripts/setup.sh --dry-run

  bash shell/scripts/setup.sh --skip-install --database-check

Requirements:

  Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
  npm >=10.9.0
  package.json
  package-lock.json

Database:

  PostgreSQL is the canonical database engine.

  DATABASE_URL or standard PostgreSQL PG* environment
  variables may be used for authenticated connectivity.

Safety:

  Existing .env files are preserved.
  New .env files are created with mode 600.
  npm ci may execute package lifecycle scripts.
  No database migrations are executed.

HELP
}

# =============================================================================
# 04. ARGUMENT PARSING
# =============================================================================

while (($#)); do
  case "$1" in
    --skip-install)
      SKIP_INSTALL=true
      ;;

    --database-check)
      DATABASE_CHECK=true
      ;;

    --dry-run)
      DRY_RUN=true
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
      die "Unknown option: $1" 2
      ;;
  esac

  shift
done

# =============================================================================
# 05. PROJECT ROOT
# =============================================================================

resolve_project_root() {
  SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
  )" || die "Unable to resolve script directory." 3

  ROOT_DIR="$(
    cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || die "Unable to resolve project root." 3

  [[ -d "$ROOT_DIR" ]] ||
    die "Project root does not exist." 3

  cd -- "$ROOT_DIR" ||
    die "Unable to enter project root." 3

  ENV_FILE="$ROOT_DIR/.env"
  ENV_TEMPLATE="$ROOT_DIR/.env.example"

  [[ -f "$ROOT_DIR/package.json" ]] ||
    die "Root package.json not found." 3

  [[ ! -L "$ROOT_DIR/package.json" ]] ||
    die "package.json must not be a symbolic link." 3

  [[ -f "$ROOT_DIR/package-lock.json" ]] ||
    die "Root package-lock.json not found." 3

  [[ ! -L "$ROOT_DIR/package-lock.json" ]] ||
    die "package-lock.json must not be a symbolic link." 3

  log "Repository: $ROOT_DIR"
}

# =============================================================================
# 06. REQUIRED COMMANDS
# =============================================================================

require_command() {
  local command_name="$1"

  if ! command -v "$command_name" >/dev/null 2>&1; then
    error "Required executable unavailable: $command_name"
    exit 127
  fi
}

# =============================================================================
# 07. NODE.JS VALIDATION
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
    record_failure "Unsupported Node.js version. Required: $NODE_SUPPORTED_RANGE"
    return 1
  fi

  record_pass "Node.js $NODE_VERSION"
}

# =============================================================================
# 08. NPM VALIDATION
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
      process.exit(1);
    }

    const major = Number(match[1]);
    const minor = Number(match[2]);

    if (major < 10 || (major === 10 && minor < 9)) {
      console.error("npm >=10.9.0 is required.");
      process.exit(1);
    }
  ' "$NPM_VERSION"; then
    record_failure "npm >=10.9.0 is required."
    return 1
  fi

  record_pass "npm $NPM_VERSION"
}

# =============================================================================
# 09. PACKAGE MANIFEST AND LOCKFILE
# =============================================================================

check_package_files() {
  section "Package Manifest and Lockfile"

  if ! node --input-type=module - \
    "$ROOT_DIR/package.json" \
    "$ROOT_DIR/package-lock.json" <<'NODE'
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

  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
    fail("Invalid package.json structure.");
  }

  if (!lock || typeof lock !== "object" || Array.isArray(lock)) {
    fail("Invalid package-lock.json structure.");
  }

  if (typeof pkg.name !== "string" || !pkg.name.trim()) {
    fail("Package name is missing.");
  }

  if (typeof pkg.version !== "string" ||
      !/^\d+\.\d+\.\d+$/.test(pkg.version)) {
    fail("Invalid package semantic version.");
  }

  if (pkg.type !== "module") {
    fail("Expected ESM package configuration.");
  }

  if (!pkg.engines ||
      typeof pkg.engines.node !== "string" ||
      typeof pkg.engines.npm !== "string") {
    fail("Node.js and npm engine requirements must be declared.");
  }

  if (![2, 3].includes(lock.lockfileVersion)) {
    fail("Unsupported npm lockfile version. Expected version 2 or 3.");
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
    fail("Lockfile package name mismatch.");
  }

  if (root.version !== pkg.version) {
    fail("Lockfile package version mismatch.");
  }

  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies"
  ]) {
    const declared = pkg[field] || {};
    const locked = root[field] || {};

    for (const [name, version] of Object.entries(declared)) {
      if (locked[name] !== version) {
        fail(`Lockfile mismatch: ${field}.${name}`);
      }
    }

    for (const name of Object.keys(locked)) {
      if (!(name in declared)) {
        fail(`Unexpected lockfile dependency: ${field}.${name}`);
      }
    }
  }

  console.log(`Package: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Node engine: ${pkg.engines.node}`);
  console.log(`npm engine: ${pkg.engines.npm}`);
  console.log(`Lockfile version: ${lock.lockfileVersion}`);
  console.log(`Package entries: ${Object.keys(lock.packages).length}`);
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    record_failure "Package manifest or lockfile validation failed."
    return 1
  fi

  record_pass "Package manifest and lockfile are consistent."
}

# =============================================================================
# 10. ENVIRONMENT FILE VALIDATION
# =============================================================================

check_environment_files() {
  section "Environment Configuration"

  if [[ -L "$ENV_FILE" ]]; then
    record_failure ".env must not be a symbolic link."
    return 1
  fi

  if [[ -e "$ENV_FILE" && ! -f "$ENV_FILE" ]]; then
    record_failure ".env exists but is not a regular file."
    return 1
  fi

  if [[ -L "$ENV_TEMPLATE" ]]; then
    record_failure ".env.example must not be a symbolic link."
    return 1
  fi

  if [[ -e "$ENV_TEMPLATE" && ! -f "$ENV_TEMPLATE" ]]; then
    record_failure ".env.example is not a regular file."
    return 1
  fi

  if [[ -f "$ENV_FILE" ]]; then
    [[ -r "$ENV_FILE" ]] || {
      record_failure ".env is not readable."
      return 1
    }

    log "Existing .env preserved."

    if command -v git >/dev/null 2>&1 &&
       git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
      if ! git -C "$ROOT_DIR" check-ignore -q .env; then
        warn ".env is not confirmed as ignored by Git. Check .gitignore."
      fi
    fi

    record_pass "Existing environment file validated."
    return 0
  fi

  if [[ ! -f "$ENV_TEMPLATE" ]]; then
    warn ".env.example not found. No environment file will be created."
    return 0
  fi

  [[ -r "$ENV_TEMPLATE" ]] || {
    record_failure ".env.example is not readable."
    return 1
  }

  if [[ "$DRY_RUN" == true ]]; then
    log "Dry run: would create .env from .env.example."
    return 0
  fi

  # Create the file exclusively. Noclobber prevents overwriting an
  # existing regular file or following an existing symbolic link.
  if ! (
    umask 077
    set -o noclobber
    cat -- "$ENV_TEMPLATE" > "$ENV_FILE"
  ); then
    record_failure "Unable to create .env without overwriting an existing file."
    return 1
  fi

  chmod 600 "$ENV_FILE" || {
    rm -f -- "$ENV_FILE"
    record_failure "Unable to set restrictive permissions on .env."
    return 1
  }

  log "Created .env from .env.example."
  warn "Review .env and configure local secrets before starting the application."

  record_pass "New .env created with mode 600."
}

# =============================================================================
# 11. DEPENDENCY INSTALLATION
# =============================================================================

install_dependencies() {
  section "Dependency Installation"

  if [[ "$SKIP_INSTALL" == true ]]; then
    log "Dependency installation skipped."
    return 0
  fi

  if [[ "$DRY_RUN" == true ]]; then
    log "Dry run: would execute npm ci."
    warn "npm ci removes the existing node_modules directory."
    warn "npm lifecycle scripts may execute during installation."
    return 0
  fi

  warn "npm ci removes the existing node_modules directory."
  warn "npm lifecycle scripts may execute during installation."

  log "Installing dependencies using npm ci."

  npm ci

  record_pass "npm ci completed successfully."
}

# =============================================================================
# 12. DEPENDENCY VERIFICATION
# =============================================================================

verify_dependencies() {
  section "Dependency Verification"

  if [[ "$DRY_RUN" == true ]]; then
    log "Dry run: dependency verification skipped."
    return 0
  fi

  if [[ ! -d "$ROOT_DIR/node_modules" ]]; then
    if [[ "$SKIP_INSTALL" == true ]]; then
      warn "node_modules is missing because installation was skipped."
      return 0
    fi

    record_failure "node_modules directory was not created."
    return 1
  fi

  if [[ -L "$ROOT_DIR/node_modules" ]]; then
    warn "node_modules is a symbolic link."
  fi

  if ! npm ls --depth=0; then
    record_failure "Installed dependency tree contains errors."
    return 1
  fi

  record_pass "Installed dependency tree verified."
}

# =============================================================================
# 13. POSTGRESQL CONNECTION CONFIGURATION
# =============================================================================

DATABASE_TEMP_DIR=""
DATABASE_PGPASS=""

cleanup_database_credentials() {
  if [[ -n "$DATABASE_TEMP_DIR" &&
        -d "$DATABASE_TEMP_DIR" &&
        ! -L "$DATABASE_TEMP_DIR" ]]; then
    rm -rf -- "$DATABASE_TEMP_DIR"
  fi
}

configure_database_url() {
  local database_url="${DATABASE_URL:-}"

  [[ -n "$database_url" ]] || return 0

  require_command node

  local base="${TMPDIR:-/tmp}"

  [[ -d "$base" && -w "$base" ]] ||
    die "Temporary directory is unavailable." 1

  DATABASE_TEMP_DIR="$(mktemp -d "$base/medorbits-setup.XXXXXXXX")" ||
    die "Unable to create temporary database credential directory."

  chmod 700 "$DATABASE_TEMP_DIR"

  DATABASE_PGPASS="$DATABASE_TEMP_DIR/pgpass"

  local -a fields=()

  mapfile -t fields < <(
    node --input-type=module - \
      "$database_url" \
      "$DATABASE_PGPASS" <<'NODE'
import fs from "node:fs";

const input = process.argv[2];
const passfile = process.argv[3];

function fail(message) {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
}

function safe(value, label) {
  if (/[\r\n\t\0]/.test(value)) {
    fail(`Invalid control character in ${label}.`);
  }
  return value;
}

function escapePass(value) {
  return value.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
}

try {
  const url = new URL(input);

  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    fail("DATABASE_URL must use postgres:// or postgresql://.");
  }

  if (!url.hostname || url.hash) {
    fail("Invalid PostgreSQL DATABASE_URL.");
  }

  const allowed = new Set([
    "sslmode",
    "application_name",
    "connect_timeout"
  ]);

  for (const key of url.searchParams.keys()) {
    if (!allowed.has(key) || url.searchParams.getAll(key).length !== 1) {
      fail(`Unsupported or duplicated DATABASE_URL parameter: ${key}`);
    }
  }

  const host = safe(url.hostname.replace(/^\[|\]$/g, ""), "hostname");
  const port = url.port || "5432";

  if (!/^\d+$/.test(port) ||
      Number(port) < 1 ||
      Number(port) > 65535) {
    fail("Invalid PostgreSQL port.");
  }

  const database = safe(
    decodeURIComponent(url.pathname.replace(/^\/+/, "")),
    "database name"
  );

  if (!database) {
    fail("DATABASE_URL must contain a database name.");
  }

  const user = safe(decodeURIComponent(url.username), "username");
  const password = safe(decodeURIComponent(url.password), "password");

  if (password) {
    const line = [
      host,
      port,
      database,
      user || "*",
      escapePass(password)
    ].join(":") + "\n";

    fs.writeFileSync(passfile, line, {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx"
    });

    fs.chmodSync(passfile, 0o600);
  }

  process.stdout.write(host + "\n");
  process.stdout.write(port + "\n");
  process.stdout.write(database + "\n");
  process.stdout.write(user + "\n");
  process.stdout.write(url.searchParams.get("sslmode") || "" + "\n");
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  ) || die "Unable to parse DATABASE_URL." 2

  [[ "${#fields[@]}" -ge 4 ]] ||
    die "Invalid database URL parser output." 2

  local url_host="${fields[0]}"
  local url_port="${fields[1]}"
  local url_database="${fields[2]}"
  local url_user="${fields[3]}"

  if [[ -n "${PGDATABASE:-}" && "$PGDATABASE" != "$url_database" ]]; then
    die "PGDATABASE conflicts with DATABASE_URL." 2
  fi

  export PGHOST="$url_host"
  export PGPORT="$url_port"
  export PGDATABASE="$url_database"

  if [[ -n "$url_user" ]]; then
    export PGUSER="$url_user"
  fi

  unset PGPASSWORD || true
  unset PGPASSFILE || true

  if [[ -s "$DATABASE_PGPASS" ]]; then
    export PGPASSFILE="$DATABASE_PGPASS"
  fi

  # SSL and application-specific URL settings should be configured
  # through standard PG* environment variables when required.
}

# =============================================================================
# 14. POSTGRESQL CONNECTIVITY
# =============================================================================

check_database_connection() {
  section "PostgreSQL Connectivity"

  if [[ "$DATABASE_CHECK" != true ]]; then
    return 0
  fi

  if [[ "$DRY_RUN" == true ]]; then
    log "Dry run: PostgreSQL connection check skipped."
    return 0
  fi

  require_command pg_isready
  require_command psql

  if [[ -n "${DATABASE_URL:-}" ]]; then
    configure_database_url
  elif [[ -z "${PGDATABASE:-}" && -z "${PGSERVICE:-}" ]]; then
    die "Set DATABASE_URL, PGDATABASE or PGSERVICE for database checks." 2
  fi

  log "Checking PostgreSQL server readiness."

  if ! pg_isready; then
    record_failure "PostgreSQL server is not accepting connections."
    return 1
  fi

  record_pass "PostgreSQL server readiness verified."

  log "Checking authenticated database connectivity."

  local actual_database=""

  actual_database="$(
    psql \
      --no-psqlrc \
      --no-align \
      --tuples-only \
      --set=ON_ERROR_STOP=1 \
      --quiet \
      --command="SELECT current_database();"
  )" || {
    record_failure "PostgreSQL authentication or connection failed."
    return 1
  }

  actual_database="${actual_database//$'\r'/}"
  actual_database="${actual_database//$'\n'/}"

  if [[ -n "${PGDATABASE:-}" &&
        "$actual_database" != "$PGDATABASE" ]]; then
    record_failure "Connected database identity does not match PGDATABASE."
    return 1
  fi

  if [[ -n "${PGSERVICE:-}" && -z "${PGDATABASE:-}" ]]; then
    info "Connected database: $actual_database"
  fi

  record_pass "Authenticated PostgreSQL connection verified."
}

# =============================================================================
# 15. SUMMARY
# =============================================================================

show_summary() {
  section "SETUP SUMMARY"

  printf 'Project:          MedOrbits Global\n'
  printf 'Project version:  %s\n' "$PROJECT_VERSION"
  printf 'Setup engine:     %s\n' "$SCRIPT_VERSION"
  printf 'Policy:           %s\n' "$POLICY"
  printf 'Node.js:          %s\n' "${NODE_VERSION:-not checked}"
  printf 'npm:              %s\n' "${NPM_VERSION:-not checked}"
  printf 'Skip install:     %s\n' "$SKIP_INSTALL"
  printf 'Database check:   %s\n' "$DATABASE_CHECK"
  printf 'Dry run:          %s\n' "$DRY_RUN"
  printf 'Passed:           %s\n' "$PASSED"
  printf 'Warnings:         %s\n' "$WARNINGS"
  printf 'Failed:           %s\n' "$FAILURES"
}

# =============================================================================
# 16. MAIN
# =============================================================================

main() {
  section "MEDORBITS GLOBAL ENVIRONMENT SETUP"

  log "Project version: $PROJECT_VERSION"
  log "Setup engine: $SCRIPT_VERSION"
  log "Policy: $POLICY"

  resolve_project_root

  check_node || true
  check_npm || true

  if (( FAILURES > 0 )); then
    show_summary
    die "Runtime validation failed."
  fi

  check_package_files || true

  if (( FAILURES > 0 )); then
    show_summary
    die "Package validation failed."
  fi

  check_environment_files || true

  if (( FAILURES > 0 )); then
    show_summary
    die "Environment file validation failed."
  fi

  install_dependencies || {
    show_summary
    die "Dependency installation failed."
  }

  verify_dependencies || {
    show_summary
    die "Dependency verification failed."
  }

  check_database_connection || {
    show_summary
    die "PostgreSQL connectivity check failed."
  }

  section "SETUP COMPLETED"

  if [[ "$DRY_RUN" == true ]]; then
    success "Setup preview completed."
    info "No setup changes or database connections were performed."
  else
    success "MedOrbits development environment setup completed."
    info "Next step: npm run dev"
  fi

  show_summary
}

main "$@"

# =============================================================================
# END OF FILE
# =============================================================================
