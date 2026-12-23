#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL | POSTGRESQL DATABASE RESTORE ENGINE
# File: shell/scripts/restore.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-DB-RESTORE-002
#
# PURPOSE
#   - Validate PostgreSQL custom-format backup archives.
#   - Validate target database connectivity and identity.
#   - Restore PostgreSQL database objects.
#   - Support controlled clean restores.
#   - Use single-transaction restore by default.
#   - Support check-only and dry-run modes.
#
# RUNTIME
#   - Bash >=4.0
#   - PostgreSQL client tools: pg_restore, psql
#   - Node.js for DATABASE_URL parsing
#
# CONNECTION
#   DATABASE_URL or standard PostgreSQL PG* environment variables.
#
# SAFETY
#   - Never prints database credentials.
#   - Never places DATABASE_URL credentials in process arguments.
#   - Never creates or drops the target database itself.
#   - --clean drops existing objects represented in the archive.
#   - --clean requires explicit database-name confirmation.
#   - Single transaction enabled by default.
#   - Temporary credential files are permission-restricted.
#   - Temporary credential files are removed on exit.
#
# USAGE
#   bash shell/scripts/restore.sh backup.dump
#   bash shell/scripts/restore.sh backup.dump --check
#   bash shell/scripts/restore.sh backup.dump --clean
#   bash shell/scripts/restore.sh backup.dump --dry-run
#
# EXIT CODES
#   0   Successful operation.
#   1   Validation, connection or restore failure.
#   2   Invalid arguments or configuration.
#   3   Project or backup file failure.
#   127 Required executable unavailable.
# =============================================================================

set -Eeuo pipefail

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="restore.sh"
SCRIPT_VERSION="2.0.0"

PROJECT_VERSION="4.1.0"
POLICY="MO-DB-RESTORE-002"

SCRIPT_DIR=""
ROOT_DIR=""

BACKUP_FILE=""
BACKUP_INPUT=""

MODE="restore"
CLEAN=false
DRY_RUN=false
SINGLE_TRANSACTION=true

DB_TARGET=""
DB_URL=""

TEMP_DIR=""
PGPASS_TEMP=""

declare -a RESTORE_ARGS=()

PASSED=0
WARNINGS=0
FAILURES=0

# =============================================================================
# 02. OUTPUT
# =============================================================================

log() {
  printf '[RESTORE] %s\n' "$*"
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
# 03. CLEANUP
# =============================================================================

cleanup() {
  local status=$?

  trap - EXIT

  if [[ -n "$TEMP_DIR" && -d "$TEMP_DIR" && ! -L "$TEMP_DIR" ]]; then
    rm -rf -- "$TEMP_DIR"
  fi

  exit "$status"
}

install_cleanup_trap() {
  trap cleanup EXIT
}

# =============================================================================
# 04. HELP
# =============================================================================

usage() {
  cat <<'HELP'
MedOrbits Global PostgreSQL Restore Utility

Usage:
  bash shell/scripts/restore.sh <backup.dump> [options]

Arguments:

  backup.dump
      PostgreSQL custom-format backup archive.

Options:

  --check
      Validate backup archive and database connectivity.
      Does not modify the database.

  --clean
      Drop existing objects represented in the archive
      before restoring them.

      Requires interactive confirmation of the exact
      target database name.

  --dry-run
      Validate archive and connection, then preview
      the restore operation without modifying the database.

  --no-transaction
      Disable single-transaction restore.
      Use only when the archive or restore operation
      requires operations incompatible with a transaction.

  --help, -h
      Display help.

  --version
      Display restore utility version.

Environment:

  DATABASE_URL
      PostgreSQL connection URL.

  PGHOST
      PostgreSQL server hostname.

  PGPORT
      PostgreSQL server port.

  PGDATABASE
      Target database name.

  PGUSER
      PostgreSQL username.

  PGPASSWORD
      PostgreSQL password.

  PGSERVICE
      Optional PostgreSQL service configuration.

  PGSSLMODE
      PostgreSQL TLS mode.

Examples:

  bash shell/scripts/restore.sh backups/medorbits.dump --check

  bash shell/scripts/restore.sh backups/medorbits.dump

  bash shell/scripts/restore.sh backups/medorbits.dump --dry-run

  bash shell/scripts/restore.sh backups/medorbits.dump --clean

  bash shell/scripts/restore.sh backups/medorbits.dump --no-transaction

Safety:

  --clean does not drop the database itself.
  It drops existing objects represented in the archive.

  --clean requires confirmation of the target database name.

  The default restore uses a single transaction.
  If the restore fails, transactional changes are rolled back.

  Always verify the backup and target database before
  running a production restore.

HELP
}

# =============================================================================
# 05. ARGUMENT PARSING
# =============================================================================

while (($#)); do
  case "$1" in
    --check)
      MODE="check"
      ;;

    --clean)
      CLEAN=true
      ;;

    --dry-run)
      DRY_RUN=true
      ;;

    --no-transaction)
      SINGLE_TRANSACTION=false
      ;;

    --help|-h)
      usage
      exit 0
      ;;

    --version)
      printf '%s %s\n' "$SCRIPT_NAME" "$SCRIPT_VERSION"
      exit 0
      ;;

    -*)
      die "Unknown option: $1" 2
      ;;

    *)
      [[ -z "$BACKUP_INPUT" ]] ||
        die "Only one backup file may be specified." 2

      BACKUP_INPUT="$1"
      ;;
  esac

  shift
done

[[ -n "$BACKUP_INPUT" ]] || {
  usage
  exit 2
}

if [[ "$MODE" == "check" && "$CLEAN" == true ]]; then
  die "--clean cannot be combined with --check." 2
fi

# =============================================================================
# 06. PROJECT ROOT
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
}

# =============================================================================
# 07. BACKUP PATH VALIDATION
# =============================================================================

resolve_backup_file() {
  section "Backup File Validation"

  local input_path="$BACKUP_INPUT"
  local parent_dir=""
  local filename=""

  if [[ "$input_path" != /* ]]; then
    input_path="$PWD/$input_path"
  fi

  parent_dir="$(dirname -- "$input_path")"
  filename="$(basename -- "$input_path")"

  [[ -n "$filename" && "$filename" != "." && "$filename" != ".." ]] ||
    die "Invalid backup filename." 3

  [[ -d "$parent_dir" ]] ||
    die "Backup directory does not exist." 3

  parent_dir="$(
    cd -- "$parent_dir" &&
    pwd -P
  )" || die "Unable to resolve backup directory." 3

  BACKUP_FILE="$parent_dir/$filename"

  [[ ! -L "$BACKUP_FILE" ]] ||
    die "Symbolic-link backup files are not accepted." 3

  [[ -f "$BACKUP_FILE" ]] ||
    die "Backup file not found: $BACKUP_FILE" 3

  [[ -r "$BACKUP_FILE" ]] ||
    die "Backup file is not readable." 3

  [[ -s "$BACKUP_FILE" ]] ||
    die "Backup file is empty." 3

  log "Backup: $BACKUP_FILE"

  record_pass "Backup file exists, is readable and is nonempty."
}

# =============================================================================
# 08. REQUIRED COMMANDS
# =============================================================================

require_command() {
  local command_name="$1"

  if ! command -v "$command_name" >/dev/null 2>&1; then
    error "Required executable unavailable: $command_name"
    exit 127
  fi
}

check_postgresql_tools() {
  section "PostgreSQL Client Tools"

  require_command pg_restore
  require_command psql
  require_command node

  local restore_version
  local psql_version

  restore_version="$(pg_restore --version)" ||
    die "Unable to read pg_restore version."

  psql_version="$(psql --version)" ||
    die "Unable to read psql version."

  log "$restore_version"
  log "$psql_version"

  record_pass "PostgreSQL client tools are available."
}

# =============================================================================
# 09. TEMPORARY CREDENTIAL STORAGE
# =============================================================================

create_private_temp_directory() {
  local base="${TMPDIR:-/tmp}"

  [[ -d "$base" && -w "$base" ]] ||
    die "Temporary directory is unavailable or not writable."

  if [[ -L "$base" ]]; then
    base="$(cd -- "$base" && pwd -P)" ||
      die "Unable to resolve temporary directory."
  fi

  TEMP_DIR="$(mktemp -d "$base/medorbits-restore.XXXXXXXX")" ||
    die "Unable to create temporary credential directory."

  chmod 700 "$TEMP_DIR" ||
    die "Unable to secure temporary directory."

  PGPASS_TEMP="$TEMP_DIR/pgpass"

  install_cleanup_trap
}

# =============================================================================
# 10. DATABASE URL PARSING
# =============================================================================

configure_database_url() {
  section "Database URL Configuration"

  DB_URL="${DATABASE_URL:-}"

  [[ -n "$DB_URL" ]] || return 0

  require_command node

  create_private_temp_directory

  local fields=()

  mapfile -t fields < <(
    node --input-type=module - \
      "$DB_URL" \
      "$PGPASS_TEMP" <<'NODE'
import fs from "node:fs";

const input = process.argv[2];
const passfile = process.argv[3];

function fail(message) {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
}

function safeField(value, label) {
  if (/[\r\n\t\0]/.test(value)) {
    fail(`Invalid control character in ${label}.`);
  }
  return value;
}

function escapePassfile(value) {
  return value.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
}

try {
  const url = new URL(input);

  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    fail("DATABASE_URL must use postgres:// or postgresql://.");
  }

  if (!url.hostname) {
    fail("DATABASE_URL hostname is missing.");
  }

  if (url.hash) {
    fail("DATABASE_URL must not contain a URL fragment.");
  }

  const allowed = new Set([
    "sslmode",
    "application_name",
    "connect_timeout"
  ]);

  for (const key of url.searchParams.keys()) {
    if (!allowed.has(key)) {
      fail(`Unsupported DATABASE_URL parameter: ${key}`);
    }

    if (url.searchParams.getAll(key).length !== 1) {
      fail(`Duplicate DATABASE_URL parameter: ${key}`);
    }
  }

  const host = safeField(
    url.hostname.replace(/^\[|\]$/g, ""),
    "hostname"
  );

  const port = url.port || "5432";

  if (!/^\d+$/.test(port) ||
      Number(port) < 1 ||
      Number(port) > 65535) {
    fail("Invalid PostgreSQL port.");
  }

  const database = safeField(
    decodeURIComponent(url.pathname.replace(/^\/+/, "")),
    "database name"
  );

  if (!database) {
    fail("DATABASE_URL must contain a database name.");
  }

  const user = safeField(
    decodeURIComponent(url.username),
    "username"
  );

  const password = safeField(
    decodeURIComponent(url.password),
    "password"
  );

  const sslmode = safeField(
    url.searchParams.get("sslmode") || "",
    "sslmode"
  );

  const applicationName = safeField(
    url.searchParams.get("application_name") || "",
    "application_name"
  );

  const connectTimeout = safeField(
    url.searchParams.get("connect_timeout") || "",
    "connect_timeout"
  );

  const validSslModes = new Set([
    "disable",
    "allow",
    "prefer",
    "require",
    "verify-ca",
    "verify-full"
  ]);

  if (sslmode && !validSslModes.has(sslmode)) {
    fail("Invalid PostgreSQL sslmode.");
  }

  if (connectTimeout &&
      (!/^\d+$/.test(connectTimeout) ||
       Number(connectTimeout) < 1 ||
       Number(connectTimeout) > 86400)) {
    fail("Invalid PostgreSQL connect_timeout.");
  }

  if (password) {
    const line = [
      host,
      port,
      database,
      user || "*",
      escapePassfile(password)
    ].join(":") + "\n";

    fs.writeFileSync(passfile, line, {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx"
    });

    fs.chmodSync(passfile, 0o600);
  }

  // Password is deliberately excluded from stdout.
  for (const field of [
    host,
    port,
    database,
    user,
    sslmode,
    applicationName,
    connectTimeout
  ]) {
    process.stdout.write(field + "\n");
  }
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  ) || die "Unable to parse DATABASE_URL." 2

  [[ "${#fields[@]}" -eq 7 ]] ||
    die "Invalid database URL parser output." 2

  local url_host="${fields[0]}"
  local url_port="${fields[1]}"
  local url_database="${fields[2]}"
  local url_user="${fields[3]}"
  local url_sslmode="${fields[4]}"
  local url_application_name="${fields[5]}"
  local url_connect_timeout="${fields[6]}"

  if [[ -n "${PGDATABASE:-}" && "$PGDATABASE" != "$url_database" ]]; then
    die "PGDATABASE conflicts with the database name in DATABASE_URL." 2
  fi

  export PGHOST="$url_host"
  export PGPORT="$url_port"
  export PGDATABASE="$url_database"

  if [[ -n "$url_user" ]]; then
    export PGUSER="$url_user"
  else
    unset PGUSER || true
  fi

  # The URL password is kept in the private passfile, not in argv.
  unset PGPASSWORD || true
  unset PGPASSFILE || true

  if [[ -s "$PGPASS_TEMP" ]]; then
    export PGPASSFILE="$PGPASS_TEMP"
  fi

  if [[ -n "$url_sslmode" ]]; then
    export PGSSLMODE="$url_sslmode"
  fi

  if [[ -n "$url_application_name" ]]; then
    export PGAPPNAME="$url_application_name"
  fi

  if [[ -n "$url_connect_timeout" ]]; then
    export PGCONNECT_TIMEOUT="$url_connect_timeout"
  fi

  DB_TARGET="$url_database"

  success "DATABASE_URL parsed and connection environment configured."
}

# =============================================================================
# 11. STANDARD DATABASE CONFIGURATION
# =============================================================================

configure_standard_connection() {
  section "Standard PostgreSQL Configuration"

  if [[ -n "${DATABASE_URL:-}" ]]; then
    return 0
  fi

  if [[ -z "${PGDATABASE:-}" ]]; then
    die "Set DATABASE_URL or PGDATABASE." 2
  fi

  DB_TARGET="$PGDATABASE"

  if [[ -z "${PGSERVICE:-}" &&
        -z "${PGHOST:-}" &&
        -z "${PGHOSTADDR:-}" ]]; then
    warn "No PGHOST or PGSERVICE configured; libpq may use a local socket."
  fi

  success "Standard PostgreSQL connection configuration selected."
}

# =============================================================================
# 12. CONNECTION TARGET VALIDATION
# =============================================================================

configure_database_connection() {
  if [[ -n "${DATABASE_URL:-}" ]]; then
    configure_database_url
  else
    configure_standard_connection
  fi

  [[ -n "$DB_TARGET" ]] ||
    die "Unable to determine target database." 2

  info "Target database: $DB_TARGET"
  info "Connection credentials: not displayed."

  record_pass "Database target identified."
}

# =============================================================================
# 13. ARCHIVE VALIDATION
# =============================================================================

validate_backup_archive() {
  section "PostgreSQL Archive Validation"

  log "Inspecting PostgreSQL custom-format archive."

  if ! pg_restore --list "$BACKUP_FILE" >/dev/null; then
    record_failure "Invalid or unsupported PostgreSQL archive."
    return 1
  fi

  record_pass "PostgreSQL archive structure validated."
}

# =============================================================================
# 14. DATABASE CONNECTIVITY AND IDENTITY
# =============================================================================

check_database_connection() {
  section "PostgreSQL Connectivity"

  local actual_database=""

  actual_database="$(
    psql \
      --dbname="$DB_TARGET" \
      --no-psqlrc \
      --no-align \
      --tuples-only \
      --set=ON_ERROR_STOP=1 \
      --quiet \
      --command="SELECT current_database();" 
  )" || {
    record_failure "Unable to connect to the target PostgreSQL database."
    return 1
  }

  actual_database="${actual_database//$'\r'/}"
  actual_database="${actual_database//$'\n'/}"

  if [[ "$actual_database" != "$DB_TARGET" ]]; then
    record_failure "Connected database identity does not match requested target."
    error "Requested: $DB_TARGET"
    error "Connected: $actual_database"
    return 1
  fi

  record_pass "Connected to the intended database: $DB_TARGET"
}

# =============================================================================
# 15. RESTORE ARGUMENTS
# =============================================================================

build_restore_arguments() {
  RESTORE_ARGS=(
    --no-owner
    --no-privileges
    --exit-on-error
  )

  if [[ "$CLEAN" == true ]]; then
    RESTORE_ARGS+=(
      --clean
      --if-exists
    )
  fi

  if [[ "$SINGLE_TRANSACTION" == true ]]; then
    RESTORE_ARGS+=(--single-transaction)
  fi
}

show_restore_plan() {
  section "RESTORE PLAN"

  printf 'Backup:              %s\n' "$BACKUP_FILE"
  printf 'Target database:     %s\n' "$DB_TARGET"
  printf 'Clean existing:      %s\n' "$CLEAN"
  printf 'Single transaction:  %s\n' "$SINGLE_TRANSACTION"
  printf 'Dry run:             %s\n' "$DRY_RUN"

  printf 'Restore options:'
  printf ' %q' "${RESTORE_ARGS[@]}"
  printf '\n'

  if [[ "$CLEAN" == true ]]; then
    warn "Clean restore can drop existing database objects."
  fi

  if [[ "$SINGLE_TRANSACTION" == false ]]; then
    warn "Restore is not atomic; partial changes may remain after failure."
  fi
}

# =============================================================================
# 16. DESTRUCTIVE OPERATION CONFIRMATION
# =============================================================================

confirm_clean_restore() {
  [[ "$CLEAN" == true ]] || return 0

  section "DESTRUCTIVE RESTORE CONFIRMATION"

  warn "CLEAN RESTORE REQUESTED."
  warn "Existing objects represented in the archive may be dropped."
  warn "The target database itself will not be dropped."

  [[ -t 0 ]] ||
    die "Interactive confirmation is required for --clean." 2

  local confirmation=""

  printf '\n'
  printf 'Target database: %s\n' "$DB_TARGET"
  printf 'Type the exact database name to continue: '

  IFS= read -r confirmation ||
    die "Unable to read confirmation." 2

  if [[ "$confirmation" != "$DB_TARGET" ]]; then
    die "Confirmation failed. Restore cancelled." 2
  fi

  success "Destructive restore confirmation accepted."
}

# =============================================================================
# 17. RESTORE EXECUTION
# =============================================================================

run_restore() {
  section "POSTGRESQL RESTORE"

  confirm_clean_restore

  log "Starting PostgreSQL restore."
  log "Target database: $DB_TARGET"

  pg_restore \
    "${RESTORE_ARGS[@]}" \
    --dbname="$DB_TARGET" \
    "$BACKUP_FILE"

  success "pg_restore completed."
}

# =============================================================================
# 18. POST-RESTORE CHECK
# =============================================================================

verify_restored_database() {
  section "Post-Restore Database Verification"

  local result=""

  result="$(
    psql \
      --dbname="$DB_TARGET" \
      --no-psqlrc \
      --no-align \
      --tuples-only \
      --set=ON_ERROR_STOP=1 \
      --quiet \
      --command="SELECT current_database();" 
  )" || {
    record_failure "Post-restore database verification failed."
    return 1
  }

  result="${result//$'\r'/}"
  result="${result//$'\n'/}"

  if [[ "$result" != "$DB_TARGET" ]]; then
    record_failure "Post-restore database identity mismatch."
    return 1
  fi

  record_pass "Post-restore database connection verified."
}

# =============================================================================
# 19. SUMMARY
# =============================================================================

show_summary() {
  section "RESTORE SUMMARY"

  printf 'Project:             MedOrbits Global\n'
  printf 'Project version:     %s\n' "$PROJECT_VERSION"
  printf 'Restore engine:      %s\n' "$SCRIPT_VERSION"
  printf 'Policy:              %s\n' "$POLICY"
  printf 'Mode:                %s\n' "$MODE"
  printf 'Backup:              %s\n' "${BACKUP_FILE:-not resolved}"
  printf 'Target database:     %s\n' "${DB_TARGET:-not resolved}"
  printf 'Clean:               %s\n' "$CLEAN"
  printf 'Dry run:             %s\n' "$DRY_RUN"
  printf 'Single transaction:  %s\n' "$SINGLE_TRANSACTION"
  printf 'Passed:              %s\n' "$PASSED"
  printf 'Warnings:            %s\n' "$WARNINGS"
  printf 'Failed:              %s\n' "$FAILURES"
}

# =============================================================================
# 20. MAIN
# =============================================================================

main() {
  section "MEDORBITS GLOBAL POSTGRESQL RESTORE ENGINE"

  log "Project version: $PROJECT_VERSION"
  log "Restore engine: $SCRIPT_VERSION"
  log "Policy: $POLICY"

  resolve_project_root
  resolve_backup_file
  check_postgresql_tools

  validate_backup_archive || {
    show_summary
    die "Backup archive validation failed."
  }

  configure_database_connection

  check_database_connection || {
    show_summary
    die "Database connection validation failed."
  }

  build_restore_arguments
  show_restore_plan

  if [[ "$MODE" == "check" ]]; then
    section "RESTORE CHECK COMPLETED"
    success "Archive and target database checks passed."
    info "No database objects were modified."
    show_summary
    return 0
  fi

  if [[ "$DRY_RUN" == true ]]; then
    section "RESTORE DRY RUN COMPLETED"
    success "Restore validation and preview completed."
    info "No database objects were modified."
    show_summary
    return 0
  fi

  if [[ "$SINGLE_TRANSACTION" == false ]]; then
    warn "A failed restore may leave partial database changes."
  fi

  run_restore

  verify_restored_database || {
    show_summary
    die "Post-restore verification failed."
  }

  section "RESTORE COMPLETED"
  success "PostgreSQL restore operation completed."
  info "The target database identity was verified."
  warn "Application-level data integrity and service health have not been verified."

  show_summary
}

main "$@"

# =============================================================================
# END OF FILE
# =============================================================================
