#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL | POSTGRESQL BACKUP ENGINE
# File: shell/scripts/backup.sh
# Version: 1.0.0
# Policy: MO-DB-BACKUP-001
#
# PURPOSE
#   - Create PostgreSQL database backups.
#   - Generate compressed custom-format dumps.
#   - Verify backup integrity using pg_restore.
#   - Generate SHA-256 checksums.
#   - Generate backup metadata.
#   - Apply configurable backup retention.
#   - Support backup verification without creating new backups.
#
# RUNTIME
#   - POSIX sh
#   - Node.js >=22.19.0
#   - PostgreSQL client utilities (pg_dump, pg_restore)
#
# CONNECTION
#   - DATABASE_URL (PostgreSQL connection URI)
#   - Or standard PostgreSQL PG* environment variables.
#   - PGSERVICE is also supported.
#
# USAGE
#   sh shell/scripts/backup.sh
#   sh shell/scripts/backup.sh --verify-only
#   sh shell/scripts/backup.sh --retention-days 30
#   sh shell/scripts/backup.sh --output-dir /backups/medorbits
#   sh shell/scripts/backup.sh --help
#
# SAFETY
#   - Never resets or modifies application tables.
#   - Never automatically restores a database.
#   - Never deletes database records.
#   - Retention applies only to matching MedOrbits backup files.
#   - Database credentials are not printed.
# =============================================================================

set -eu
umask 077

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="backup.sh"
SCRIPT_VERSION="1.0.0"

PROJECT_ROOT=""
SCRIPT_DIR=""

BACKUP_DIR="${MEDORBITS_BACKUP_DIR:-}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"

VERIFY_ONLY=false
KEEP_BACKUP=true

TIMESTAMP=""
BACKUP_FILE=""
TEMP_DIR=""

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
MedOrbits PostgreSQL Backup Engine

Usage:
  sh shell/scripts/backup.sh [options]

Options:
  --output-dir DIRECTORY
      Set backup destination.

  --retention-days NUMBER
      Retain backups for the specified number of days.

  --verify-only
      Verify existing backup files without creating new backups.

  --help, -h
      Display help.

  --version
      Display script version.

Examples:
  sh shell/scripts/backup.sh

  sh shell/scripts/backup.sh \
    --output-dir /backups/medorbits

  sh shell/scripts/backup.sh \
    --retention-days 60

  sh shell/scripts/backup.sh --verify-only

Required:
  pg_dump
  pg_restore
  PostgreSQL connection configuration

Optional:
  sha256sum or shasum
  Node.js

Default backup directory:
  storage/backups/postgresql/

Default retention:
  30 days

Backup format:
  PostgreSQL custom archive (.dump)

Important:
  This script does not restore databases.
  This script does not modify database records.
  Retention deletes only matching old MedOrbits backup files.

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
    error "Cannot resolve script directory."
    exit 2
  }

  PROJECT_ROOT="$(
    CDPATH= cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || {
    error "Cannot resolve project root."
    exit 2
  }

  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json not found."
    exit 2
  fi

  cd "$PROJECT_ROOT"

  if [ -z "$BACKUP_DIR" ]; then
    BACKUP_DIR="$PROJECT_ROOT/storage/backups/postgresql"
  fi

  success "Project root resolved."
}

# =============================================================================
# 05. COMMAND VALIDATION
# =============================================================================

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    error "Required executable unavailable: $1"
    exit 127
  fi
}

check_postgresql_tools() {
  section "PostgreSQL Utilities"

  require_command pg_dump
  require_command pg_restore

  PG_DUMP_VERSION="$(pg_dump --version)"
  PG_RESTORE_VERSION="$(pg_restore --version)"

  info "$PG_DUMP_VERSION"
  info "$PG_RESTORE_VERSION"

  success "PostgreSQL utilities available."
}

# =============================================================================
# 06. RETENTION VALIDATION
# =============================================================================

validate_retention() {
  case "$RETENTION_DAYS" in
    ''|*[!0-9]*)
      error "Retention must be a non-negative integer."
      exit 2
      ;;
  esac

  if [ "$RETENTION_DAYS" -gt 3650 ]; then
    error "Retention cannot exceed 3650 days."
    exit 2
  fi
}

# =============================================================================
# 07. BACKUP DIRECTORY
# =============================================================================

prepare_backup_directory() {
  section "Backup Storage"

  if [ -e "$BACKUP_DIR" ] && [ ! -d "$BACKUP_DIR" ]; then
    error "Backup destination exists but is not a directory."
    exit 2
  fi

  mkdir -p "$BACKUP_DIR"

  if [ ! -w "$BACKUP_DIR" ]; then
    error "Backup destination is not writable."
    exit 1
  fi

  BACKUP_DIR="$(
    CDPATH= cd -- "$BACKUP_DIR" &&
    pwd -P
  )"

  success "Backup directory: $BACKUP_DIR"
}

# =============================================================================
# 08. TEMPORARY DIRECTORY AND CLEANUP
# =============================================================================

cleanup() {
  if [ -n "$TEMP_DIR" ] && [ -d "$TEMP_DIR" ]; then
    rm -rf "$TEMP_DIR"
  fi
}

trap cleanup EXIT HUP INT TERM

create_temp_directory() {
  require_command mktemp

  TEMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/medorbits-backup.XXXXXX")"

  chmod 700 "$TEMP_DIR"
}

# =============================================================================
# 09. DATABASE CONNECTION
# =============================================================================

configure_database_connection() {
  section "Database Connection"

  # Existing PostgreSQL service configuration takes priority.
  if [ -n "${PGSERVICE:-}" ]; then
    info "Using PostgreSQL service configuration."
    return 0
  fi

  # Support DATABASE_URL without passing credentials through
  # pg_dump command-line arguments.
  if [ -n "${DATABASE_URL:-}" ]; then

    require_command node

    node --input-type=module - "$DATABASE_URL" "$TEMP_DIR" <<'NODE'
import fs from "node:fs";
import path from "node:path";

const raw = process.argv[2];
const dir = process.argv[3];

try {
  const url = new URL(raw);

  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("Only PostgreSQL connection URLs are supported.");
  }

  const host = url.hostname;
  const port = url.port || "5432";
  const database = decodeURIComponent(url.pathname.slice(1));
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);

  if (!host || !database || !user) {
    throw new Error("Database host, database name and username are required.");
  }

  const escape = value =>
    value.replace(/\\/g, "\\\\").replace(/:/g, "\\:");

  if (password) {
    const passfile = path.join(dir, "pgpass");

    fs.writeFileSync(
      passfile,
      `*:${port}:${escape(database)}:${escape(user)}:${escape(password)}\n`,
      { mode: 0o600 }
    );
  }

  const sslmode = url.searchParams.get("sslmode");

  const values = [
    host,
    port,
    database,
    user,
    sslmode || ""
  ];

  fs.writeFileSync(
    path.join(dir, "connection"),
    values.join("\n") + "\n",
    { mode: 0o600 }
  );

} catch (error) {
  console.error("Database connection configuration failed:", error.message);
  process.exit(1);
}
NODE

    if [ "$?" -ne 0 ]; then
      error "Unable to configure PostgreSQL connection."
      exit 1
    fi

    {
      IFS= read -r PGHOST
      IFS= read -r PGPORT
      IFS= read -r PGDATABASE
      IFS= read -r PGUSER
      IFS= read -r PGSslMODE
    } < "$TEMP_DIR/connection"

    export PGHOST PGPORT PGDATABASE PGUSER

    if [ -n "$PGSslMODE" ]; then
      export PGSSLMODE="$PGSslMODE"
    fi

    if [ -f "$TEMP_DIR/pgpass" ]; then
      export PGPASSFILE="$TEMP_DIR/pgpass"
    fi

    success "PostgreSQL connection configuration prepared."
    return 0
  fi

  if [ -z "${PGHOST:-}" ] || [ -z "${PGDATABASE:-}" ] || [ -z "${PGUSER:-}" ]; then
    error "PostgreSQL connection configuration is missing."
    error "Configure DATABASE_URL, PGSERVICE or PGHOST/PGDATABASE/PGUSER."
    exit 1
  fi

  success "Using PostgreSQL environment configuration."
}

# =============================================================================
# 10. DATABASE CONNECTION CHECK
# =============================================================================

check_database_connection() {
  section "Database Connectivity"

  require_command psql

  if ! psql -X -w -v ON_ERROR_STOP=1 -Atqc \
    "SELECT current_database(), current_user, current_setting('server_version');" \
    > "$TEMP_DIR/database-info"; then

    error "PostgreSQL connection failed."
    exit 1
  fi

  DATABASE_NAME="$(sed -n '1p' "$TEMP_DIR/database-info")"
  DATABASE_USER="$(sed -n '2p' "$TEMP_DIR/database-info")"
  DATABASE_VERSION="$(sed -n '3p' "$TEMP_DIR/database-info")"

  if [ -z "$DATABASE_NAME" ]; then
    error "Unable to identify the connected database."
    exit 1
  fi

  info "Database: $DATABASE_NAME"
  info "Database user: $DATABASE_USER"
  info "PostgreSQL server: $DATABASE_VERSION"

  success "Database connection verified."
}

# =============================================================================
# 11. TIMESTAMP
# =============================================================================

generate_timestamp() {
  require_command date

  TIMESTAMP="$(date -u '+%Y%m%dT%H%M%SZ')"

  BACKUP_FILE="$BACKUP_DIR/medorbits-$TIMESTAMP-$$.dump"
}

# =============================================================================
# 12. DATABASE BACKUP
# =============================================================================

create_database_backup() {
  section "Creating PostgreSQL Backup"

  generate_timestamp

  info "Backup format: PostgreSQL custom archive"
  info "Destination: $BACKUP_FILE"

  if ! pg_dump \
    --no-password \
    --format=custom \
    --compress=6 \
    --no-owner \
    --no-acl \
    --verbose \
    --file="$BACKUP_FILE"; then

    error "PostgreSQL backup operation failed."
    rm -f "$BACKUP_FILE"
    exit 1
  fi

  if [ ! -s "$BACKUP_FILE" ]; then
    error "Backup archive is empty."
    rm -f "$BACKUP_FILE"
    exit 1
  fi

  success "Database backup created."
}

# =============================================================================
# 13. BACKUP INTEGRITY VERIFICATION
# =============================================================================

verify_backup() {
  section "Backup Integrity Verification"

  if [ ! -s "$BACKUP_FILE" ]; then
    error "Backup file is missing or empty."
    exit 1
  fi

  if ! pg_restore --list "$BACKUP_FILE" > "$TEMP_DIR/archive-list"; then
    error "PostgreSQL archive verification failed."
    exit 1
  fi

  if [ ! -s "$TEMP_DIR/archive-list" ]; then
    error "Backup archive contains no readable entries."
    exit 1
  fi

  success "PostgreSQL archive structure verified."
}

# =============================================================================
# 14. SHA-256 CHECKSUM
# =============================================================================

generate_checksum() {
  section "SHA-256 Verification"

  CHECKSUM_FILE="$BACKUP_FILE.sha256"

  if command -v sha256sum >/dev/null 2>&1; then

    sha256sum "$BACKUP_FILE" | awk '{print $1}' > "$CHECKSUM_FILE"

  elif command -v shasum >/dev/null 2>&1; then

    shasum -a 256 "$BACKUP_FILE" | awk '{print $1}' > "$CHECKSUM_FILE"

  else
    warning "SHA-256 utility unavailable."
    warning "Checksum generation skipped."
    return 0
  fi

  success "SHA-256 checksum generated."
}

# =============================================================================
# 15. BACKUP METADATA
# =============================================================================

generate_metadata() {
  section "Backup Metadata"

  require_command node

  METADATA_FILE="$BACKUP_FILE.metadata.json"

  node --input-type=module - "$BACKUP_FILE" "$METADATA_FILE" <<'NODE'
import fs from "node:fs";
import path from "node:path";

const backup = process.argv[2];
const metadata = process.argv[3];

const stat = fs.statSync(backup);

const result = {
  application: "MedOrbits Global",
  backupVersion: "1.0.0",
  databaseEngine: "PostgreSQL",
  backupFormat: "custom",
  fileName: path.basename(backup),
  fileSizeBytes: stat.size,
  createdAt: new Date().toISOString(),
  integrityCheck: "passed",
  restoreTest: "not_performed"
};

fs.writeFileSync(
  metadata,
  JSON.stringify(result, null, 2) + "\n",
  { mode: 0o600 }
);
NODE

  success "Backup metadata generated."
}

# =============================================================================
# 16. CHECKSUM VERIFICATION
# =============================================================================

verify_checksum() {
  section "Checksum Verification"

  CHECKSUM_FILE="$BACKUP_FILE.sha256"

  if [ ! -s "$CHECKSUM_FILE" ]; then
    warning "Checksum file unavailable."
    return 0
  fi

  if command -v sha256sum >/dev/null 2>&1; then

    EXPECTED="$(cat "$CHECKSUM_FILE")"
    ACTUAL="$(sha256sum "$BACKUP_FILE" | awk '{print $1}')"

  elif command -v shasum >/dev/null 2>&1; then

    EXPECTED="$(cat "$CHECKSUM_FILE")"
    ACTUAL="$(shasum -a 256 "$BACKUP_FILE" | awk '{print $1}')"

  else
    warning "Checksum verification utility unavailable."
    return 0
  fi

  if [ "$EXPECTED" != "$ACTUAL" ]; then
    error "Backup checksum mismatch."
    exit 1
  fi

  success "SHA-256 checksum verified."
}

# =============================================================================
# 17. RETENTION MANAGEMENT
# =============================================================================

apply_retention() {
  section "Backup Retention"

  if [ "$RETENTION_DAYS" -eq 0 ]; then
    warning "Retention disabled. Existing backups will be preserved."
    return 0
  fi

  info "Retention period: $RETENTION_DAYS days"

  # Only process files matching the MedOrbits backup naming convention.
  # The current backup is excluded.
  find "$BACKUP_DIR" \
    -type f \
    -name 'medorbits-*.dump' \
    -mtime "+$RETENTION_DAYS" \
    -print |
  while IFS= read -r OLD_BACKUP; do

    if [ "$OLD_BACKUP" = "$BACKUP_FILE" ]; then
      continue
    fi

    info "Removing expired backup: $(basename "$OLD_BACKUP")"

    rm -f "$OLD_BACKUP"
    rm -f "$OLD_BACKUP.sha256"
    rm -f "$OLD_BACKUP.metadata.json"

  done

  success "Backup retention processing completed."
}

# =============================================================================
# 18. VERIFY EXISTING BACKUPS
# =============================================================================

verify_existing_backups() {
  section "Existing Backup Verification"

  FOUND=false
  VERIFIED=0
  FAILED=0

  for FILE in "$BACKUP_DIR"/medorbits-*.dump; do

    if [ ! -f "$FILE" ]; then
      continue
    fi

    FOUND=true

    info "Checking: $(basename "$FILE")"

    if pg_restore --list "$FILE" > "$TEMP_DIR/archive-list"; then

      BACKUP_FILE="$FILE"

      if [ -s "$FILE.sha256" ]; then
        verify_checksum
      else
        warning "No checksum available for this archive."
      fi

      VERIFIED=$((VERIFIED + 1))

    else
      error "Invalid PostgreSQL archive: $(basename "$FILE")"
      FAILED=$((FAILED + 1))
    fi

  done

  if [ "$FOUND" = false ]; then
    warning "No MedOrbits backups found."
    exit 1
  fi

  info "Verified: $VERIFIED"
  info "Failed: $FAILED"

  if [ "$FAILED" -gt 0 ]; then
    error "One or more backup archives failed verification."
    exit 1
  fi

  success "Existing backup verification completed."
}

# =============================================================================
# 19. MAIN
# =============================================================================

main() {
  section "MEDORBITS POSTGRESQL BACKUP ENGINE"

  info "Version: $SCRIPT_VERSION"

  resolve_project_root
  validate_retention
  prepare_backup_directory
  create_temp_directory
  check_postgresql_tools

  if [ "$VERIFY_ONLY" = true ]; then
    verify_existing_backups
    exit 0
  fi

  configure_database_connection
  check_database_connection

  create_database_backup
  verify_backup
  generate_checksum
  verify_checksum
  generate_metadata
  apply_retention

  section "BACKUP COMPLETED"

  success "PostgreSQL backup completed successfully."
  info "Archive: $BACKUP_FILE"
  info "Metadata: $BACKUP_FILE.metadata.json"
  info "Checksum: $BACKUP_FILE.sha256"
}

# =============================================================================
# 20. ARGUMENT PARSING
# =============================================================================

while [ "$#" -gt 0 ]; do
  case "$1" in

    --output-dir)
      if [ "$#" -lt 2 ]; then
        error "--output-dir requires a directory."
        exit 2
      fi

      BACKUP_DIR="$2"
      shift 2
      ;;

    --retention-days)
      if [ "$#" -lt 2 ]; then
        error "--retention-days requires a number."
        exit 2
      fi

      RETENTION_DAYS="$2"
      shift 2
      ;;

    --verify-only)
      VERIFY_ONLY=true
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

main "$@"

# =============================================================================
# END OF FILE
# =============================================================================
