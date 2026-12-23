#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL | POSTGRESQL BACKUP ENGINE
# File: shell/scripts/backup.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-DB-BACKUP-002
#
# PURPOSE
#   - Create PostgreSQL custom-format database backups.
#   - Verify backup archive structure using pg_restore.
#   - Generate and verify SHA-256 checksums.
#   - Generate structured backup metadata.
#   - Apply configurable backup retention.
#   - Verify existing backups without database connectivity.
#   - Publish completed backups using same-filesystem renames.
#
# RUNTIME
#   - POSIX sh
#   - Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
#   - npm >=10.9.0 (not required by this script)
#   - PostgreSQL client utilities: pg_dump, pg_restore, psql
#   - SHA-256 utility: sha256sum or shasum
#
# CONNECTION PRIORITY
#   1. PGSERVICE, when configured.
#   2. DATABASE_URL, when PGSERVICE is absent.
#   3. Standard PG* environment variables.
#
# USAGE
#   sh shell/scripts/backup.sh
#   sh shell/scripts/backup.sh --verify-only
#   sh shell/scripts/backup.sh --retention-days 30
#   sh shell/scripts/backup.sh --retention-days 0
#   sh shell/scripts/backup.sh --output-dir /backups/medorbits
#
# SAFETY
#   - Never restores a database.
#   - Never resets or modifies application tables.
#   - Never deletes database records.
#   - Never prints database passwords or connection URIs.
#   - Retention only removes recognized MedOrbits backup archives
#     and their corresponding sidecar files.
#   - Backup files are created with restrictive permissions.
#
# EXIT CODES
#   0   Backup or verification completed successfully.
#   1   Backup or integrity operation failed.
#   2   Invalid arguments or configuration.
#   3   Repository or runtime prerequisite failure.
#   127 Required executable unavailable.
# =============================================================================

set -eu
umask 077

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="backup.sh"
SCRIPT_VERSION="2.0.0"
PROJECT_VERSION="4.1.0"
POLICY="MO-DB-BACKUP-002"

PROJECT_ROOT=""
SCRIPT_DIR=""

BACKUP_DIR="${MEDORBITS_BACKUP_DIR:-}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"

VERIFY_ONLY=false

TIMESTAMP=""
BACKUP_FILE=""
CHECKSUM_FILE=""
METADATA_FILE=""

TEMP_DIR=""
TEMP_BACKUP=""
TEMP_CHECKSUM=""
TEMP_METADATA=""
TEMP_ARCHIVE_LIST=""
TEMP_CONNECTION=""
TEMP_PGPASS=""

DATABASE_NAME=""
DATABASE_USER=""
DATABASE_VERSION=""

PG_DUMP_VERSION=""
PG_RESTORE_VERSION=""

SHA256_COMMAND=""

VERIFIED_COUNT=0
FAILED_COUNT=0
WARNING_COUNT=0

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
  WARNING_COUNT=$((WARNING_COUNT + 1))
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

section() {
  printf '\n============================================================\n'
  printf ' %s\n' "$*"
  printf '============================================================\n'
}

die() {
  error "$*"
  exit 2
}

# =============================================================================
# 03. HELP
# =============================================================================

usage() {
  cat <<'HELP'
MedOrbits PostgreSQL Backup Engine

Usage:
  sh shell/scripts/backup.sh [options]

Options:
  --output-dir DIRECTORY
      Set the backup destination directory.

  --retention-days NUMBER
      Retain recognized backups for the specified number of days.
      Use 0 to disable automatic retention deletion.

  --verify-only
      Verify existing backup archives and SHA-256 checksums.
      Does not require a database connection.

  --help, -h
      Display this help.

  --version
      Display the script version.

Examples:
  sh shell/scripts/backup.sh

  sh shell/scripts/backup.sh \
    --output-dir /backups/medorbits

  sh shell/scripts/backup.sh \
    --retention-days 60

  sh shell/scripts/backup.sh \
    --retention-days 0

  sh shell/scripts/backup.sh --verify-only

Connection configuration:
  DATABASE_URL
  PGSERVICE
  PGHOST
  PGPORT
  PGDATABASE
  PGUSER
  PGPASSWORD / PGPASSFILE
  PGSSLMODE

Required utilities:
  pg_dump
  pg_restore
  psql
  node
  sha256sum or shasum

Default backup directory:
  storage/backups/postgresql/

Default retention:
  30 days

Backup format:
  PostgreSQL custom archive (.dump)

Generated files:
  medorbits-TIMESTAMP-PID.dump
  medorbits-TIMESTAMP-PID.dump.sha256
  medorbits-TIMESTAMP-PID.dump.metadata.json

Important:
  Archive-list verification is not a full database restore test.
  No automatic database restore is performed.
  Retention applies only to recognized MedOrbits backup files.
HELP
}

# =============================================================================
# 04. COMMAND VALIDATION
# =============================================================================

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    error "Required executable unavailable: $1"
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

  cd "$PROJECT_ROOT" || {
    error "Unable to enter project root."
    exit 3
  }

  if [ -z "$BACKUP_DIR" ]; then
    BACKUP_DIR="$PROJECT_ROOT/storage/backups/postgresql"
  fi

  success "Project root resolved."
}

# =============================================================================
# 06. RETENTION VALIDATION
# =============================================================================

validate_retention() {
  case "$RETENTION_DAYS" in
    ''|*[!0-9]*)
      die "Retention must be a non-negative integer."
      ;;
  esac

  # Bound the input length before arithmetic to avoid integer overflow.
  if [ "${#RETENTION_DAYS}" -gt 4 ]; then
    die "Retention cannot exceed 3650 days."
  fi

  # Remove leading zeros without shell arithmetic on untrusted input.
  RETENTION_DAYS="$(
    printf '%s\n' "$RETENTION_DAYS" |
      sed 's/^0*//'
  )"

  if [ -z "$RETENTION_DAYS" ]; then
    RETENTION_DAYS=0
  fi

  if [ "$RETENTION_DAYS" -gt 3650 ]; then
    die "Retention cannot exceed 3650 days."
  fi
}

# =============================================================================
# 07. BACKUP DIRECTORY
# =============================================================================

prepare_backup_directory() {
  section "Backup Storage"

  if [ -L "$BACKUP_DIR" ]; then
    error "Backup destination cannot be a symbolic link."
    exit 2
  fi

  if [ -e "$BACKUP_DIR" ] && [ ! -d "$BACKUP_DIR" ]; then
    error "Backup destination exists but is not a directory."
    exit 2
  fi

  mkdir -p "$BACKUP_DIR" || {
    error "Unable to create backup directory."
    exit 1
  }

  if [ -L "$BACKUP_DIR" ]; then
    error "Backup destination became a symbolic link."
    exit 1
  fi

  if [ ! -w "$BACKUP_DIR" ] || [ ! -x "$BACKUP_DIR" ]; then
    error "Backup destination is not writable."
    exit 1
  fi

  BACKUP_DIR="$(
    CDPATH= cd -- "$BACKUP_DIR" &&
    pwd -P
  )" || {
    error "Unable to resolve canonical backup directory."
    exit 1
  }

  success "Backup directory: $BACKUP_DIR"
}

# =============================================================================
# 08. SHA-256 UTILITY
# =============================================================================

detect_sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    SHA256_COMMAND="sha256sum"
    return 0
  fi

  if command -v shasum >/dev/null 2>&1; then
    SHA256_COMMAND="shasum"
    return 0
  fi

  error "SHA-256 utility is required."
  error "Install sha256sum or shasum."
  return 127
}

calculate_sha256() {
  case "$SHA256_COMMAND" in
    sha256sum)
      sha256sum "$1" | awk '{print $1}'
      ;;
    shasum)
      shasum -a 256 "$1" | awk '{print $1}'
      ;;
    *)
      return 127
      ;;
  esac
}

# =============================================================================
# 09. TEMPORARY DIRECTORY AND CLEANUP
# =============================================================================

cleanup() {
  if [ -n "$TEMP_DIR" ] && [ -d "$TEMP_DIR" ] && [ ! -L "$TEMP_DIR" ]; then
    rm -rf "$TEMP_DIR"
  fi
}

handle_hup() {
  cleanup
  exit 129
}

handle_int() {
  cleanup
  exit 130
}

handle_term() {
  cleanup
  exit 143
}

trap cleanup 0
trap handle_hup HUP
trap handle_int INT
trap handle_term TERM

create_temp_directory() {
  require_command mktemp

  # Keep temporary files on the destination filesystem so final publication
  # can use same-filesystem renames.
  TEMP_DIR="$(
    mktemp -d "$BACKUP_DIR/.medorbits-backup.XXXXXX"
  )" || {
    error "Unable to create secure temporary directory."
    exit 1
  }

  chmod 700 "$TEMP_DIR" || {
    error "Unable to secure temporary directory."
    exit 1
  }

  TEMP_BACKUP="$TEMP_DIR/database.dump"
  TEMP_CHECKSUM="$TEMP_DIR/database.dump.sha256"
  TEMP_METADATA="$TEMP_DIR/database.dump.metadata.json"
  TEMP_ARCHIVE_LIST="$TEMP_DIR/archive-list.txt"
  TEMP_CONNECTION="$TEMP_DIR/connection"
  TEMP_PGPASS="$TEMP_DIR/pgpass"
}

# =============================================================================
# 10. POSTGRESQL UTILITIES
# =============================================================================

check_postgresql_tools() {
  section "PostgreSQL Utilities"

  require_command pg_dump
  require_command pg_restore
  require_command psql

  PG_DUMP_VERSION="$(pg_dump --version)" || {
    error "Unable to read pg_dump version."
    exit 1
  }

  PG_RESTORE_VERSION="$(pg_restore --version)" || {
    error "Unable to read pg_restore version."
    exit 1
  }

  info "$PG_DUMP_VERSION"
  info "$PG_RESTORE_VERSION"

  success "PostgreSQL client utilities available."
}

# =============================================================================
# 11. DATABASE URL CONFIGURATION
# =============================================================================

configure_database_url() {
  section "DATABASE_URL Configuration"

  require_command node

  # Pass the URI through the environment rather than exposing it in
  # Node.js command-line arguments.
  MEDORBITS_BACKUP_DATABASE_URL="$DATABASE_URL" \
    node --input-type=module - "$TEMP_CONNECTION" "$TEMP_PGPASS" <<'NODE'
import fs from "node:fs";

const connectionFile = process.argv[2];
const passwordFile = process.argv[3];
const raw = process.env.MEDORBITS_BACKUP_DATABASE_URL;

function rejectNewlines(value, field) {
  if (/[\r\n\0]/.test(value)) {
    throw new Error(`Invalid characters in ${field}.`);
  }
}

function escapePgpass(value) {
  return value.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
}

try {
  if (!raw) {
    throw new Error("DATABASE_URL is empty.");
  }

  const url = new URL(raw);

  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("Only PostgreSQL connection URLs are supported.");
  }

  const host = url.hostname;
  const port = url.port || "5432";
  const database = decodeURIComponent(url.pathname.slice(1));
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);

  const sslmode = url.searchParams.get("sslmode") || "";
  const applicationName = url.searchParams.get("application_name") || "";

  if (!host || !database || !user) {
    throw new Error("Database host, database name and username are required.");
  }

  for (const [value, field] of [
    [host, "host"],
    [port, "port"],
    [database, "database"],
    [user, "username"],
    [sslmode, "sslmode"],
    [applicationName, "application_name"]
  ]) {
    rejectNewlines(value, field);
  }

  if (!/^\d+$/.test(port) ||
      Number(port) < 1 ||
      Number(port) > 65535) {
    throw new Error("Invalid PostgreSQL port.");
  }

  const allowedSslModes = [
    "",
    "disable",
    "allow",
    "prefer",
    "require",
    "verify-ca",
    "verify-full"
  ];

  if (!allowedSslModes.includes(sslmode)) {
    throw new Error("Unsupported PostgreSQL sslmode.");
  }

  // Reject unhandled query parameters rather than silently ignoring
  // connection options that may be important to the user.
  for (const key of url.searchParams.keys()) {
    if (!["sslmode", "application_name"].includes(key)) {
      throw new Error(`Unsupported DATABASE_URL parameter: ${key}`);
    }
  }

  fs.writeFileSync(
    connectionFile,
    [
      host,
      port,
      database,
      user,
      sslmode,
      applicationName
    ].join("\n") + "\n",
    { mode: 0o600 }
  );

  if (password) {
    const passLine = [
      "*",
      port,
      escapePgpass(database),
      escapePgpass(user),
      escapePgpass(password)
    ].join(":");

    fs.writeFileSync(
      passwordFile,
      passLine + "\n",
      { mode: 0o600 }
    );
  }
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE

  return $?
}

# =============================================================================
# 12. DATABASE CONNECTION
# =============================================================================

configure_database_connection() {
  section "Database Connection Configuration"

  # PGSERVICE takes precedence because libpq resolves its settings through
  # the configured service definition.
  if [ -n "${PGSERVICE:-}" ]; then
    info "Using PostgreSQL service configuration."
    return 0
  fi

  if [ -n "${DATABASE_URL:-}" ]; then
    if ! configure_database_url; then
      error "Unable to configure PostgreSQL DATABASE_URL."
      exit 1
    fi

    {
      IFS= read -r PGHOST
      IFS= read -r PGPORT
      IFS= read -r PGDATABASE
      IFS= read -r PGUSER
      IFS= read -r PGSSLMODE_VALUE
      IFS= read -r PGAPPNAME_VALUE
    } < "$TEMP_CONNECTION"

    export PGHOST PGPORT PGDATABASE PGUSER

    if [ -n "$PGSSLMODE_VALUE" ]; then
      PGSSLMODE="$PGSSLMODE_VALUE"
      export PGSSLMODE
    fi

    if [ -n "$PGAPPNAME_VALUE" ]; then
      PGAPPNAME="$PGAPPNAME_VALUE"
      export PGAPPNAME
    fi

    if [ -f "$TEMP_PGPASS" ]; then
      PGPASSFILE="$TEMP_PGPASS"
      export PGPASSFILE
    fi

    success "PostgreSQL connection configuration prepared."
    return 0
  fi

  # Standard libpq environment variables.
  if [ -z "${PGDATABASE:-}" ] || [ -z "${PGUSER:-}" ]; then
    error "PostgreSQL connection configuration is missing."
    error "Configure DATABASE_URL, PGSERVICE or PGDATABASE/PGUSER."
    exit 1
  fi

  success "Using PostgreSQL environment configuration."
}

# =============================================================================
# 13. DATABASE CONNECTIVITY
# =============================================================================

check_database_connection() {
  section "Database Connectivity"

  if ! psql \
    -X \
    -w \
    -v ON_ERROR_STOP=1 \
    -At \
    -F '|' \
    -c "SELECT current_database(), current_user, current_setting('server_version');" \
    > "$TEMP_DIR/database-info"; then

    error "PostgreSQL connection failed."
    exit 1
  fi

  IFS='|' read -r \
    DATABASE_NAME \
    DATABASE_USER \
    DATABASE_VERSION \
    < "$TEMP_DIR/database-info"

  if [ -z "$DATABASE_NAME" ] || [ -z "$DATABASE_USER" ]; then
    error "Unable to identify the connected database."
    exit 1
  fi

  info "Database: $DATABASE_NAME"
  info "Database user: $DATABASE_USER"
  info "PostgreSQL server: $DATABASE_VERSION"

  success "Database connection verified."
}

# =============================================================================
# 14. BACKUP NAME GENERATION
# =============================================================================

generate_backup_name() {
  require_command date

  TIMESTAMP="$(date -u '+%Y%m%dT%H%M%SZ')" || {
    error "Unable to generate backup timestamp."
    exit 1
  }

  BACKUP_FILE="$BACKUP_DIR/medorbits-$TIMESTAMP-$$.dump"
  CHECKSUM_FILE="$BACKUP_FILE.sha256"
  METADATA_FILE="$BACKUP_FILE.metadata.json"

  if [ -e "$BACKUP_FILE" ] ||
     [ -L "$BACKUP_FILE" ] ||
     [ -e "$CHECKSUM_FILE" ] ||
     [ -L "$CHECKSUM_FILE" ] ||
     [ -e "$METADATA_FILE" ] ||
     [ -L "$METADATA_FILE" ]; then
    error "Backup destination already exists."
    exit 1
  fi
}

# =============================================================================
# 15. DATABASE BACKUP
# =============================================================================

create_database_backup() {
  section "Creating PostgreSQL Backup"

  generate_backup_name

  info "Backup format: PostgreSQL custom archive"
  info "Destination: $BACKUP_FILE"

  if ! pg_dump \
    --no-password \
    --format=custom \
    --compress=6 \
    --no-owner \
    --no-acl \
    --verbose \
    --file="$TEMP_BACKUP"; then

    error "PostgreSQL backup operation failed."
    exit 1
  fi

  if [ ! -s "$TEMP_BACKUP" ]; then
    error "Generated backup archive is empty."
    exit 1
  fi

  chmod 600 "$TEMP_BACKUP" || {
    error "Unable to secure backup archive permissions."
    exit 1
  }

  success "Temporary database backup created."
}

# =============================================================================
# 16. ARCHIVE STRUCTURE VERIFICATION
# =============================================================================

verify_archive() {
  section "Backup Archive Verification"

  if [ ! -s "$1" ]; then
    error "Backup archive is missing or empty."
    return 1
  fi

  if ! pg_restore --list "$1" > "$TEMP_ARCHIVE_LIST"; then
    error "PostgreSQL archive structure verification failed."
    return 1
  fi

  if [ ! -s "$TEMP_ARCHIVE_LIST" ]; then
    error "Backup archive contains no readable archive entries."
    return 1
  fi

  success "PostgreSQL archive structure verified."
  return 0
}

# =============================================================================
# 17. CHECKSUM GENERATION
# =============================================================================

generate_checksum() {
  section "SHA-256 Checksum Generation"

  CHECKSUM="$(calculate_sha256 "$TEMP_BACKUP")" || {
    error "Unable to calculate SHA-256 checksum."
    exit 1
  }

  case "$CHECKSUM" in
    ''|*[!0123456789abcdefABCDEF]*)
      error "SHA-256 utility returned an invalid checksum."
      exit 1
      ;;
  esac

  if [ "${#CHECKSUM}" -ne 64 ]; then
    error "Invalid SHA-256 checksum length."
    exit 1
  fi

  printf '%s\n' "$CHECKSUM" > "$TEMP_CHECKSUM"

  chmod 600 "$TEMP_CHECKSUM" || {
    error "Unable to secure checksum file."
    exit 1
  }

  success "SHA-256 checksum generated."
}

# =============================================================================
# 18. CHECKSUM VERIFICATION
# =============================================================================

verify_checksum_file() {
  local archive="$1"
  local checksum_file="$2"
  local expected
  local actual

  if [ ! -f "$checksum_file" ] ||
     [ -L "$checksum_file" ] ||
     [ ! -r "$checksum_file" ]; then
    error "Checksum file is missing or invalid."
    return 1
  fi

  IFS= read -r expected < "$checksum_file" || {
    error "Unable to read checksum."
    return 1
  }

  case "$expected" in
    ''|*[!0123456789abcdefABCDEF]*)
      error "Invalid SHA-256 checksum format."
      return 1
      ;;
  esac

  if [ "${#expected}" -ne 64 ]; then
    error "Invalid SHA-256 checksum length."
    return 1
  fi

  actual="$(calculate_sha256 "$archive")" || {
    error "Unable to calculate archive checksum."
    return 1
  }

  if [ "$expected" != "$actual" ]; then
    error "Backup checksum mismatch."
    return 1
  fi

  success "SHA-256 checksum verified."
  return 0
}

# =============================================================================
# 19. METADATA GENERATION
# =============================================================================

generate_metadata() {
  section "Backup Metadata Generation"

  require_command node

  BACKUP_SIZE="$(wc -c < "$TEMP_BACKUP" | tr -d '[:space:]')"

  MEDORBITS_BACKUP_DATABASE="$DATABASE_NAME" \
  MEDORBITS_BACKUP_DATABASE_VERSION="$DATABASE_VERSION" \
  MEDORBITS_BACKUP_FILE_NAME="${BACKUP_FILE##*/}" \
  MEDORBITS_BACKUP_FILE_SIZE="$BACKUP_SIZE" \
  MEDORBITS_BACKUP_CHECKSUM="$CHECKSUM" \
  MEDORBITS_BACKUP_PG_DUMP_VERSION="$PG_DUMP_VERSION" \
  MEDORBITS_BACKUP_PG_RESTORE_VERSION="$PG_RESTORE_VERSION" \
    node --input-type=module - "$TEMP_METADATA" <<'NODE'
import fs from "node:fs";

const output = process.argv[2];

const required = [
  "MEDORBITS_BACKUP_DATABASE",
  "MEDORBITS_BACKUP_DATABASE_VERSION",
  "MEDORBITS_BACKUP_FILE_NAME",
  "MEDORBITS_BACKUP_FILE_SIZE",
  "MEDORBITS_BACKUP_CHECKSUM",
  "MEDORBITS_BACKUP_PG_DUMP_VERSION",
  "MEDORBITS_BACKUP_PG_RESTORE_VERSION"
];

for (const name of required) {
  if (process.env[name] === undefined) {
    throw new Error(`Missing metadata field: ${name}`);
  }
}

const metadata = {
  application: "MedOrbits Global",
  projectVersion: "4.1.0",
  backupVersion: "2.0.0",
  policy: "MO-DB-BACKUP-002",
  databaseEngine: "PostgreSQL",
  backupFormat: "custom",
  fileName: process.env.MEDORBITS_BACKUP_FILE_NAME,
  database: process.env.MEDORBITS_BACKUP_DATABASE,
  serverVersion: process.env.MEDORBITS_BACKUP_DATABASE_VERSION,
  fileSizeBytes: Number(process.env.MEDORBITS_BACKUP_FILE_SIZE),
  checksum: {
    algorithm: "SHA-256",
    value: process.env.MEDORBITS_BACKUP_CHECKSUM
  },
  tools: {
    pgDump: process.env.MEDORBITS_BACKUP_PG_DUMP_VERSION,
    pgRestore: process.env.MEDORBITS_BACKUP_PG_RESTORE_VERSION
  },
  createdAt: new Date().toISOString(),
  verification: {
    archiveStructure: "passed",
    checksum: "passed",
    fullRestoreTest: "not_performed"
  }
};

if (!Number.isSafeInteger(metadata.fileSizeBytes) ||
    metadata.fileSizeBytes <= 0) {
  throw new Error("Invalid backup file size.");
}

fs.writeFileSync(
  output,
  JSON.stringify(metadata, null, 2) + "\n",
  { mode: 0o600 }
);
NODE

  success "Backup metadata generated."
}

# =============================================================================
# 20. ATOMIC BACKUP PUBLICATION
# =============================================================================

publish_backup() {
  section "Publishing Backup"

  # Publish sidecars first. The archive itself is published last so that
  # consumers can treat the existence of the .dump file as completion.
  mv "$TEMP_CHECKSUM" "$CHECKSUM_FILE" || {
    error "Unable to publish checksum."
    exit 1
  }

  mv "$TEMP_METADATA" "$METADATA_FILE" || {
    error "Unable to publish metadata."
    exit 1
  }

  mv "$TEMP_BACKUP" "$BACKUP_FILE" || {
    error "Unable to publish completed archive."
    exit 1
  }

  success "Backup archive published."
}

# =============================================================================
# 21. RETENTION MANAGEMENT
# =============================================================================

apply_retention() {
  section "Backup Retention"

  if [ "$RETENTION_DAYS" -eq 0 ]; then
    info "Retention disabled. Existing backups are preserved."
    return 0
  fi

  info "Retention period: $RETENTION_DAYS days."

  # Only exact generated archive names are eligible.
  # The current backup and unrelated files are not touched.
  find "$BACKUP_DIR" \
    -type f \
    -name 'medorbits-*.dump' \
    -mtime "+$RETENTION_DAYS" \
    -exec sh -c '
      for file do
        name=${file##*/}

        printf "%s\n" "$name" |
          grep -Eq "^medorbits-[0-9]{8}T[0-9]{6}Z-[0-9]+\\.dump$" ||
          continue

        [ -f "$file" ] || continue
        [ ! -L "$file" ] || continue

        printf "[INFO] Removing expired backup: %s\n" "$name"

        rm -f "$file" || exit 1

        for suffix in .sha256 .metadata.json; do
          sidecar="${file}${suffix}"

          if [ -f "$sidecar" ] && [ ! -L "$sidecar" ]; then
            rm -f "$sidecar" || exit 1
          fi
        done
      done
    ' sh {} + || {
      warning "One or more retention operations failed."
      return 1
    }

  success "Backup retention processing completed."
  return 0
}

# =============================================================================
# 22. VERIFY EXISTING BACKUPS
# =============================================================================

verify_existing_backups() {
  section "Existing Backup Verification"

  VERIFIED_COUNT=0
  FAILED_COUNT=0

  for FILE in "$BACKUP_DIR"/medorbits-*.dump; do
    if [ ! -f "$FILE" ]; then
      continue
    fi

    if [ -L "$FILE" ]; then
      warning "Skipping symbolic-link archive: ${FILE##*/}"
      continue
    fi

    info "Checking: ${FILE##*/}"

    FILE_CHECKSUM="${FILE}.sha256"

    if verify_archive "$FILE" &&
       verify_checksum_file "$FILE" "$FILE_CHECKSUM"; then
      VERIFIED_COUNT=$((VERIFIED_COUNT + 1))
    else
      FAILED_COUNT=$((FAILED_COUNT + 1))
      error "Verification failed: ${FILE##*/}"
    fi
  done

  info "Verified archives: $VERIFIED_COUNT"
  info "Failed archives: $FAILED_COUNT"

  if [ "$VERIFIED_COUNT" -eq 0 ] && [ "$FAILED_COUNT" -eq 0 ]; then
    error "No MedOrbits backup archives found."
    return 1
  fi

  if [ "$FAILED_COUNT" -gt 0 ]; then
    error "One or more backup archives failed verification."
    return 1
  fi

  success "Existing backup verification completed."
  return 0
}

# =============================================================================
# 23. BACKUP SUMMARY
# =============================================================================

print_backup_summary() {
  section "BACKUP SUMMARY"

  printf 'Project:       MedOrbits Global\n'
  printf 'Version:       %s\n' "$SCRIPT_VERSION"
  printf 'Database:      %s\n' "$DATABASE_NAME"
  printf 'Archive:       %s\n' "$BACKUP_FILE"
  printf 'Checksum:      %s\n' "$CHECKSUM_FILE"
  printf 'Metadata:      %s\n' "$METADATA_FILE"
  printf 'Retention:     %s days\n' "$RETENTION_DAYS"
  printf 'Warnings:      %s\n' "$WARNING_COUNT"
}

# =============================================================================
# 24. MAIN
# =============================================================================

main() {
  section "MEDORBITS POSTGRESQL BACKUP ENGINE"

  info "Script version: $SCRIPT_VERSION"
  info "Project version: $PROJECT_VERSION"
  info "Policy: $POLICY"

  resolve_project_root
  validate_retention
  prepare_backup_directory
  detect_sha256
  create_temp_directory
  check_postgresql_tools

  if [ "$VERIFY_ONLY" = true ]; then
    verify_existing_backups
    section "VERIFICATION COMPLETED"
    success "Existing backup verification completed."
    info "Verified archives: $VERIFIED_COUNT"
    return 0
  fi

  require_command node

  configure_database_connection
  check_database_connection

  create_database_backup

  verify_archive "$TEMP_BACKUP" || {
    error "New backup failed archive verification."
    exit 1
  }

  generate_checksum

  verify_checksum_file "$TEMP_BACKUP" "$TEMP_CHECKSUM" || {
    error "New backup failed checksum verification."
    exit 1
  }

  generate_metadata
  publish_backup

  # Retention is performed only after the new archive is published.
  if ! apply_retention; then
    warning "Backup succeeded, but retention needs attention."
  fi

  print_backup_summary

  section "BACKUP COMPLETED"
  success "PostgreSQL backup completed successfully."
}

# =============================================================================
# 25. ARGUMENT PARSING
# =============================================================================

while [ "$#" -gt 0 ]; do
  case "$1" in
    --output-dir)
      if [ "$#" -lt 2 ]; then
        error "--output-dir requires a directory."
        exit 2
      fi

      BACKUP_DIR=$2
      shift 2
      ;;

    --retention-days)
      if [ "$#" -lt 2 ]; then
        error "--retention-days requires a number."
        exit 2
      fi

      RETENTION_DAYS=$2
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
# END OF MEDORBITS POSTGRESQL BACKUP ENGINE
# =============================================================================
