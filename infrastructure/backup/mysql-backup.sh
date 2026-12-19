#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: infrastructure/backup/mysql-backup.sh
# Version: 1.0.0
#
# Purpose:
#   Secure, compressed MySQL database backups with integrity verification,
#   atomic publication, retention management, and concurrent-run protection.
#
# Requirements:
#   - Bash 4+
#   - MySQL client utilities (mysqldump)
#   - gzip
#   - sha256sum
#   - flock (util-linux)
#
# Environment:
#   DB_HOST             Database host (default: 127.0.0.1)
#   DB_PORT             Database port (default: 3306)
#   DB_NAME             Database name (required)
#   DB_USER             Database username (required)
#   DB_PASSWORD         Database password (required)
#   BACKUP_DIR          Backup destination directory
#   BACKUP_RETENTION_DAYS  Retention period (default: 14)
#   MYSQLDUMP_BIN       mysqldump executable (default: mysqldump)
#
# Usage:
#   export DB_HOST DB_PORT DB_NAME DB_USER DB_PASSWORD
#   bash infrastructure/backup/mysql-backup.sh
#
# Security:
#   - Does not source .env files.
#   - Does not place credentials in command-line arguments.
#   - Uses a private temporary MySQL option file.
#   - Restricts backup file permissions.
#   - Does not delete backups until a new backup is verified.
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="mysql-backup"
readonly SCRIPT_VERSION="1.0.0"

# -----------------------------------------------------------------------------
# Resolve paths
# -----------------------------------------------------------------------------

SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd
)"

PROJECT_ROOT="$(
    cd -- "${SCRIPT_DIR}/../.." &&
    pwd
)"

# -----------------------------------------------------------------------------
# Configuration
# -----------------------------------------------------------------------------

DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_NAME="${DB_NAME:-}"
DB_USER="${DB_USER:-}"
DB_PASSWORD="${DB_PASSWORD:-}"

MYSQLDUMP_BIN="${MYSQLDUMP_BIN:-mysqldump}"

BACKUP_DIR="${BACKUP_DIR:-${PROJECT_ROOT}/backups/mysql}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

CONNECT_TIMEOUT="${DB_CONNECT_TIMEOUT:-15}"

# -----------------------------------------------------------------------------
# Runtime state
# -----------------------------------------------------------------------------

TEMP_CREDENTIALS=""
TEMP_BACKUP=""
TEMP_CHECKSUM=""
LOCK_FD=""
BACKUP_COMPLETED=false

# -----------------------------------------------------------------------------
# Logging
# -----------------------------------------------------------------------------

log() {
    printf '[%s] [%s] %s\n' \
        "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" \
        "$SCRIPT_NAME" \
        "$*" >&2
}

fail() {
    log "ERROR: $*"
    exit 1
}

# -----------------------------------------------------------------------------
# Cleanup
# -----------------------------------------------------------------------------

cleanup() {
    local exit_code=$?

    if [[ -n "${TEMP_CREDENTIALS}" && -f "${TEMP_CREDENTIALS}" ]]; then
        rm -f -- "${TEMP_CREDENTIALS}"
    fi

    if [[ -n "${TEMP_BACKUP}" && -f "${TEMP_BACKUP}" ]]; then
        rm -f -- "${TEMP_BACKUP}"
    fi

    if [[ -n "${TEMP_CHECKSUM}" && -f "${TEMP_CHECKSUM}" ]]; then
        rm -f -- "${TEMP_CHECKSUM}"
    fi

    if [[ "${BACKUP_COMPLETED}" != true && "${exit_code}" -ne 0 ]]; then
        log "Backup operation failed with exit code ${exit_code}."
    fi

    return "${exit_code}"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# -----------------------------------------------------------------------------
# Input validation
# -----------------------------------------------------------------------------

validate_configuration() {
    [[ -n "${DB_NAME}" ]] ||
        fail "DB_NAME is required."

    [[ -n "${DB_USER}" ]] ||
        fail "DB_USER is required."

    [[ -n "${DB_PASSWORD}" ]] ||
        fail "DB_PASSWORD is required."

    [[ "${DB_NAME}" =~ ^[A-Za-z0-9_.-]+$ ]] ||
        fail "DB_NAME contains unsupported characters."

    [[ "${DB_PORT}" =~ ^[0-9]+$ ]] ||
        fail "DB_PORT must be numeric."

    (( DB_PORT >= 1 && DB_PORT <= 65535 )) ||
        fail "DB_PORT must be between 1 and 65535."

    [[ "${RETENTION_DAYS}" =~ ^[0-9]+$ ]] ||
        fail "BACKUP_RETENTION_DAYS must be a non-negative integer."

    [[ "${CONNECT_TIMEOUT}" =~ ^[0-9]+$ ]] ||
        fail "DB_CONNECT_TIMEOUT must be numeric."

    (( CONNECT_TIMEOUT >= 1 )) ||
        fail "DB_CONNECT_TIMEOUT must be greater than zero."

    [[ -n "${BACKUP_DIR}" ]] ||
        fail "BACKUP_DIR cannot be empty."
}

# -----------------------------------------------------------------------------
# Dependency checks
# -----------------------------------------------------------------------------

check_dependencies() {
    local dependency

    for dependency in \
        "$MYSQLDUMP_BIN" \
        gzip \
        sha256sum \
        flock \
        mktemp \
        find \
        date
    do
        command -v "${dependency}" >/dev/null 2>&1 ||
            fail "Required command not found: ${dependency}"
    done
}

# -----------------------------------------------------------------------------
# MySQL option-file escaping
# -----------------------------------------------------------------------------

escape_mysql_option() {
    local value="$1"

    value="${value//\\/\\\\}"
    value="${value//\"/\\\"}"
    value="${value//$'\n'/\\n}"
    value="${value//$'\r'/\\r}"

    printf '%s' "${value}"
}

# -----------------------------------------------------------------------------
# Temporary credential configuration
# -----------------------------------------------------------------------------

create_credentials_file() {
    local escaped_host
    local escaped_user
    local escaped_password

    TEMP_CREDENTIALS="$(
        mktemp "${TMPDIR:-/tmp}/medorbits-mysql-credentials.XXXXXX"
    )" || fail "Unable to create temporary credentials file."

    chmod 600 "${TEMP_CREDENTIALS}"

    escaped_host="$(escape_mysql_option "${DB_HOST}")"
    escaped_user="$(escape_mysql_option "${DB_USER}")"
    escaped_password="$(escape_mysql_option "${DB_PASSWORD}")"

    {
        printf '[client]\n'
        printf 'host="%s"\n' "${escaped_host}"
        printf 'port=%s\n' "${DB_PORT}"
        printf 'user="%s"\n' "${escaped_user}"
        printf 'password="%s"\n' "${escaped_password}"
        printf 'protocol=tcp\n'
        printf 'default-character-set=utf8mb4\n'
    } > "${TEMP_CREDENTIALS}"

    chmod 600 "${TEMP_CREDENTIALS}"
}

# -----------------------------------------------------------------------------
# Backup directory and locking
# -----------------------------------------------------------------------------

prepare_backup_directory() {
    mkdir -p -- "${BACKUP_DIR}" ||
        fail "Unable to create backup directory."

    chmod 700 "${BACKUP_DIR}" ||
        fail "Unable to secure backup directory permissions."

    [[ -d "${BACKUP_DIR}" && -w "${BACKUP_DIR}" ]] ||
        fail "Backup directory is not writable."
}

acquire_backup_lock() {
    local lock_file="${BACKUP_DIR}/.mysql-backup.lock"

    exec {LOCK_FD}>"${lock_file}" ||
        fail "Unable to open backup lock."

    if ! flock -n "${LOCK_FD}"; then
        fail "Another MySQL backup process is already running."
    fi
}

# -----------------------------------------------------------------------------
# Database connectivity
# -----------------------------------------------------------------------------

check_database_connection() {
    log "Checking database connectivity."

    "${MYSQLDUMP_BIN}" \
        --defaults-extra-file="${TEMP_CREDENTIALS}" \
        --connect-timeout="${CONNECT_TIMEOUT}" \
        --no-data \
        --skip-comments \
        "${DB_NAME}" \
        >/dev/null ||
        fail "Unable to connect to database or inspect its schema."

    log "Database connectivity verified."
}

# -----------------------------------------------------------------------------
# Backup filename
# -----------------------------------------------------------------------------

create_backup_filename() {
    local timestamp

    timestamp="$(date -u '+%Y%m%dT%H%M%SZ')"

    printf '%s_%s.sql.gz' "${DB_NAME}" "${timestamp}"
}

# -----------------------------------------------------------------------------
# Database dump
# -----------------------------------------------------------------------------

create_database_backup() {
    local output_file="$1"

    log "Starting database dump for ${DB_NAME}."

    TEMP_BACKUP="$(
        mktemp "${BACKUP_DIR}/.mysql-backup.XXXXXX"
    )" || fail "Unable to create temporary backup file."

    chmod 600 "${TEMP_BACKUP}"

    "${MYSQLDUMP_BIN}" \
        --defaults-extra-file="${TEMP_CREDENTIALS}" \
        --connect-timeout="${CONNECT_TIMEOUT}" \
        --single-transaction \
        --quick \
        --routines \
        --triggers \
        --events \
        --hex-blob \
        --default-character-set=utf8mb4 \
        --set-gtid-purged=OFF \
        --databases "${DB_NAME}" |
        gzip -c > "${TEMP_BACKUP}" ||
        fail "MySQL dump or compression failed."

    [[ -s "${TEMP_BACKUP}" ]] ||
        fail "Generated backup is empty."

    log "Compressed database dump created."
}

# -----------------------------------------------------------------------------
# Integrity verification
# -----------------------------------------------------------------------------

verify_backup() {
    local backup_file="$1"

    log "Verifying compressed backup."

    gzip -t "${backup_file}" ||
        fail "Backup gzip integrity verification failed."

    sha256sum "${backup_file}" >/dev/null ||
        fail "Unable to calculate backup checksum."

    log "Backup integrity verified."
}

# -----------------------------------------------------------------------------
# Atomic backup publication
# -----------------------------------------------------------------------------

publish_backup() {
    local filename="$1"
    local final_path="${BACKUP_DIR}/${filename}"
    local checksum_path="${final_path}.sha256"

    [[ ! -e "${final_path}" ]] ||
        fail "Backup filename already exists: ${filename}"

    [[ ! -e "${checksum_path}" ]] ||
        fail "Checksum filename already exists: ${checksum_path}"

    # Publish the verified compressed backup.
    mv -- "${TEMP_BACKUP}" "${final_path}" ||
        fail "Unable to publish backup."

    TEMP_BACKUP=""

    chmod 600 "${final_path}"

    # Create checksum metadata through a temporary file.
    TEMP_CHECKSUM="$(
        mktemp "${BACKUP_DIR}/.mysql-checksum.XXXXXX"
    )" || fail "Unable to create checksum metadata file."

    (
        cd -- "${BACKUP_DIR}" &&
        sha256sum -- "${filename}"
    ) > "${TEMP_CHECKSUM}" ||
        fail "Unable to write checksum metadata."

    chmod 600 "${TEMP_CHECKSUM}"

    mv -- "${TEMP_CHECKSUM}" "${checksum_path}" ||
        fail "Unable to publish checksum metadata."

    TEMP_CHECKSUM=""

    log "Backup published: ${final_path}"
    log "Checksum published: ${checksum_path}"
}

# -----------------------------------------------------------------------------
# Retention management
# -----------------------------------------------------------------------------

apply_retention_policy() {
    local prefix="${DB_NAME}_"

    if (( RETENTION_DAYS == 0 )); then
        log "Retention cleanup disabled (retention days is zero)."
        return 0
    fi

    log "Applying backup retention policy: ${RETENTION_DAYS} days."

    find "${BACKUP_DIR}" \
        -maxdepth 1 \
        -type f \
        -name "${prefix}*.sql.gz" \
        -mtime "+${RETENTION_DAYS}" \
        -print0 |
    while IFS= read -r -d '' backup_file; do
        local checksum_file="${backup_file}.sha256"

        log "Removing expired backup: $(basename "${backup_file}")"

        rm -f -- "${backup_file}" ||
            fail "Unable to remove expired backup."

        if [[ -f "${checksum_file}" ]]; then
            rm -f -- "${checksum_file}" ||
                fail "Unable to remove expired checksum."
        fi
    done
}

# -----------------------------------------------------------------------------
# Main
# -----------------------------------------------------------------------------

main() {
    local backup_filename

    log "Starting MySQL backup version ${SCRIPT_VERSION}."

    validate_configuration
    check_dependencies
    prepare_backup_directory
    acquire_backup_lock
    create_credentials_file

    check_database_connection

    backup_filename="$(create_backup_filename)"

    create_database_backup "${backup_filename}"
    verify_backup "${TEMP_BACKUP}"
    publish_backup "${backup_filename}"

    apply_retention_policy

    BACKUP_COMPLETED=true

    log "MySQL backup completed successfully."
    log "Destination: ${BACKUP_DIR}/${backup_filename}"
}

main "$@"
