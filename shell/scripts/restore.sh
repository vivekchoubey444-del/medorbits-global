#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/scripts/restore.sh
# Version: 1.0.0
#
# Purpose:
#   Safely restore PostgreSQL custom-format database backups.
#
# Requirements:
#   PostgreSQL client tools: pg_restore, psql
#   DATABASE_URL or standard PG environment variables
#
# Usage:
#   bash shell/scripts/restore.sh backup.dump
#   bash shell/scripts/restore.sh backup.dump --check
#   bash shell/scripts/restore.sh backup.dump --clean
#   bash shell/scripts/restore.sh backup.dump --dry-run
#
# Safety:
#   --clean drops existing objects before restoring.
#   It requires explicit confirmation of the target database name.
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"

BACKUP_FILE=""
MODE="restore"
CLEAN=false
DRY_RUN=false
SINGLE_TRANSACTION=true

log()  { printf '[RESTORE] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
die()  { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
MedOrbits PostgreSQL Restore Utility

Usage:
  restore.sh <backup.dump> [options]

Options:
  --check          Validate backup and database connectivity only.
  --clean          Drop existing database objects before restoring.
  --dry-run        Validate and preview without restoring.
  --no-transaction Disable single-transaction restore.
  --help           Display help.

Environment:
  DATABASE_URL     PostgreSQL connection URL.
  PGHOST           PostgreSQL host.
  PGPORT           PostgreSQL port.
  PGDATABASE       Target database.
  PGUSER           PostgreSQL user.
  PGPASSWORD       PostgreSQL password.

Examples:
  bash shell/scripts/restore.sh backups/medorbits.dump --check
  bash shell/scripts/restore.sh backups/medorbits.dump
  bash shell/scripts/restore.sh backups/medorbits.dump --clean

Warning:
  --clean is destructive. Confirm the target database before proceeding.
EOF
}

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
    -*)
      die "Unknown option: $1"
      ;;
    *)
      [[ -z "$BACKUP_FILE" ]] ||
        die "Only one backup file may be specified."
      BACKUP_FILE="$1"
      ;;
  esac
  shift
done

[[ -n "$BACKUP_FILE" ]] || {
  usage
  exit 1
}

cd "$ROOT_DIR"

command -v pg_restore >/dev/null 2>&1 ||
  die "pg_restore is not installed."

command -v psql >/dev/null 2>&1 ||
  die "psql is not installed."

[[ -f "$BACKUP_FILE" ]] ||
  die "Backup file not found: $BACKUP_FILE"

[[ -r "$BACKUP_FILE" ]] ||
  die "Backup file is not readable."

BACKUP_FILE="$(cd "$(dirname "$BACKUP_FILE")" && pwd)/$(basename "$BACKUP_FILE")"

log "Backup: $BACKUP_FILE"
log "PostgreSQL client: $(pg_restore --version)"

# Validate PostgreSQL archive format.
log "Validating backup archive..."

pg_restore --list "$BACKUP_FILE" >/dev/null ||
  die "Invalid or unsupported PostgreSQL backup archive."

# Establish database connection.
if [[ -n "${DATABASE_URL:-}" ]]; then
  DB_CONNECTION="$DATABASE_URL"
  DB_TARGET="${PGDATABASE:-}"
else
  DB_CONNECTION=""
  DB_TARGET="${PGDATABASE:-}"
fi

if [[ -z "$DB_TARGET" && -n "$DB_CONNECTION" ]]; then
  DB_TARGET="$(
    node --input-type=module -e '
      const url = new URL(process.argv[1]);
      process.stdout.write(decodeURIComponent(url.pathname.replace(/^\/+/, "")));
    ' "$DB_CONNECTION"
  )"
fi

[[ -n "$DB_TARGET" ]] ||
  die "Set PGDATABASE or provide a DATABASE_URL containing a database name."

[[ "$DB_TARGET" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$ ]] ||
  die "Unsupported database name format."

PSQL_ARGS=()

if [[ -n "$DB_CONNECTION" ]]; then
  PSQL_ARGS+=(--dbname="$DB_CONNECTION")
else
  PSQL_ARGS+=(--dbname="$DB_TARGET")
fi

log "Target database: $DB_TARGET"

# Verify connection and database access.
log "Checking PostgreSQL connectivity..."

psql "${PSQL_ARGS[@]}" \
  --no-psqlrc \
  --set=ON_ERROR_STOP=1 \
  --quiet \
  --command="SELECT 1;" >/dev/null ||
  die "Unable to connect to the target PostgreSQL database."

if [[ "$MODE" == "check" ]]; then
  log "Backup validation and database connectivity passed."
  exit 0
fi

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

if [[ "$DRY_RUN" == true ]]; then
  log "Dry run: no database changes will be made."
  log "Target: $DB_TARGET"
  log "Clean existing objects: $CLEAN"
  log "Single transaction: $SINGLE_TRANSACTION"
  log "Restore command prepared successfully."
  exit 0
fi

if [[ "$CLEAN" == true ]]; then
  warn "DESTRUCTIVE RESTORE REQUESTED."
  warn "Existing objects in '$DB_TARGET' may be dropped."

  [[ -t 0 ]] ||
    die "Interactive confirmation required for --clean."

  printf 'Type the database name (%s) to continue: ' "$DB_TARGET"
  read -r CONFIRMATION

  [[ "$CONFIRMATION" == "$DB_TARGET" ]] ||
    die "Confirmation failed. Restore cancelled."
fi

log "Starting PostgreSQL restore..."

pg_restore \
  "${RESTORE_ARGS[@]}" \
  --dbname="${DB_CONNECTION:-$DB_TARGET}" \
  "$BACKUP_FILE"

log "Checking restored database..."

psql "${PSQL_ARGS[@]}" \
  --no-psqlrc \
  --set=ON_ERROR_STOP=1 \
  --quiet \
  --command="SELECT current_database(), current_timestamp;" 

log "PostgreSQL restore completed successfully."
