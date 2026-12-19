#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: infrastructure/backup/restore-mysql.sh
# Version: 1.0.0
#
# Purpose:
#   Safely restore a compressed MySQL database backup.
#
# Requirements:
#   - Bash 4+
#   - MySQL client (mysql)
#   - gzip
#   - sha256sum
#   - flock
#
# Environment:
#   DB_HOST             Database host (default: 127.0.0.1)
#   DB_PORT             Database port (default: 3306)
#   DB_NAME             Default target database
#   DB_USER             Database username
#   DB_PASSWORD         Database password
#   MYSQL_BIN           MySQL executable (default: mysql)
#   RESTORE_LOCK_DIR    Lock directory
#
# Usage:
#   ./restore-mysql.sh /path/to/backup.sql.gz
#
#   RESTORE_TARGET_DB=medorbits_restore \
#     ./restore-mysql.sh /path/to/backup.sql.gz
#
#   RESTORE_CONFIRM=YES \
#     ./restore-mysql.sh /path/to/backup.sql.gz
#
# Security:
#   - Never sources .env files.
#   - Does not pass passwords as command-line arguments.
#   - Uses private temporary MySQL credentials.
#   - Verifies checksum before restoration when available.
#   - Requires explicit confirmation before executing SQL.
#   - Does not automatically create or drop databases.
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="mysql-restore"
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

MYSQL_BIN="${MYSQL_BIN:-mysql}"

RESTORE_TARGET_DB="${RESTORE_TARGET_DB:-}"
RESTORE_CONFIRM="${RESTORE_CONFIRM:-NO}"

CONNECT_TIMEOUT="${DB_CONNECT_TIMEOUT:-15}"

LOCK_DIR="${RESTORE_LOCK_DIR:-${PROJECT_ROOT}/.medorbits-local-agent/locks}"

# -----------------------------------------------------------------------------
# Runtime state
# -----------------------------------------------------------------------------

BACKUP_FILE=""
TEMP_CREDENTIALS=""
TEMP_SQL=""
LOCK_FD=""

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

    [[ -z "${TEMP_CREDENTIALS}" ]] ||
        rm -f -- "${TEMP_CREDENTIALS}"

    [[ -z "${TEMP_SQL}" ]] ||
        rm -f -- "${TEMP_SQL}"

    if (( exit_code != 0 )); then
        log "Restore operation failed with exit code ${exit_code}."
    fi

    return "${exit_code}"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# -----------------------------------------------------------------------------
# Input validation
# -----------------------------------------------------------------------------

validate_database_identifier() {
    local identifier="$1"

    [[ "${identifier}" =~ ^[A-Za-z0-9_]+$ ]]
}

validate_configuration() {
    [[ -n "${BACKUP_FILE}" ]] ||
        fail "A backup file path is required."

    [[ -f "${BACKUP_FILE}" && -r "${BACKUP_FILE}" ]] ||
        fail "Backup file does not exist or is not readable."

    [[ -n "${DB_USER}" ]] ||
        fail "DB_USER is required."

    [[ -n "${DB_PASSWORD}" ]] ||
        fail "DB_PASSWORD is required."

    [[ "${DB_PORT}" =~ ^[0-9]+$ ]] ||
        fail "DB_PORT must be numeric."

    (( DB_PORT >= 1 && DB_PORT <= 65535 )) ||
        fail "DB_PORT must be between 1 and 65535."

    [[ "${CONNECT_TIMEOUT}" =~ ^[0-9]+$ ]] ||
        fail "DB_CONNECT_TIMEOUT must be numeric."

    (( CONNECT_TIMEOUT >= 1 )) ||
        fail "DB_CONNECT_TIMEOUT must be greater than zero."

    if [[ -n "${RESTORE_TARGET_DB}" ]]; then
        validate_database_identifier "${RESTORE_TARGET_DB}" ||
            fail "RESTORE_TARGET_DB contains unsupported characters."
    elif [[ -n "${DB_NAME}" ]]; then
        RESTORE_TARGET_DB="${DB_NAME}"
    else
        fail "Set DB_NAME or RESTORE_TARGET_DB."
    fi

    if [[ -n "${DB_NAME}" ]]; then
        validate_database_identifier "${DB_NAME}" ||
            fail "DB_NAME contains unsupported characters."
    fi
}

# -----------------------------------------------------------------------------
# Dependency checks
# -----------------------------------------------------------------------------

check_dependencies() {
    local dependency

    for dependency in \
        "${MYSQL_BIN}" \
        gzip \
        sha256sum \
        flock \
        mktemp \
        realpath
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

create_credentials_file() {
    local escaped_host
    local escaped_user
    local escaped_password

    TEMP_CREDENTIALS="$(
        mktemp "${TMPDIR:-/tmp}/medorbits-mysql-restore.XXXXXX"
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
# Lock protection
# -----------------------------------------------------------------------------

acquire_restore_lock() {
    mkdir -p -- "${LOCK_DIR}" ||
        fail "Unable to create restore lock directory."

    chmod 700 "${LOCK_DIR}" ||
        fail "Unable to secure restore lock directory."

    local lock_file="${LOCK_DIR}/mysql-restore.lock"

    exec {LOCK_FD}>"${lock_file}" ||
        fail "Unable to open restore lock."

    flock -n "${LOCK_FD}" ||
        fail "Another MySQL restore operation is running."
}

# -----------------------------------------------------------------------------
# Backup verification
# -----------------------------------------------------------------------------

verify_backup_file() {
    log "Checking backup archive."

    gzip -t "${BACKUP_FILE}" ||
        fail "Backup archive is corrupted or incomplete."

    local checksum_file="${BACKUP_FILE}.sha256"

    if [[ -f "${checksum_file}" ]]; then
        log "Verifying SHA-256 checksum."

        (
            cd -- "$(dirname -- "${BACKUP_FILE}")" &&
            sha256sum --check --status "$(basename -- "${checksum_file}")"
        ) || fail "Backup checksum verification failed."

        log "Backup checksum verified."
    else
        log "WARNING: No checksum file found. Continuing only after explicit confirmation."
    fi
}

# -----------------------------------------------------------------------------
# Backup extraction
# -----------------------------------------------------------------------------

extract_backup() {
    log "Extracting SQL backup into a private temporary file."

    TEMP_SQL="$(
        mktemp "${TMPDIR:-/tmp}/medorbits-mysql-restore.XXXXXX"
    )" || fail "Unable to create temporary SQL file."

    chmod 600 "${TEMP_SQL}"

    gzip -dc -- "${BACKUP_FILE}" > "${TEMP_SQL}" ||
        fail "Unable to extract SQL backup."

    [[ -s "${TEMP_SQL}" ]] ||
        fail "Extracted SQL backup is empty."

    log "SQL backup extracted successfully."
}

# -----------------------------------------------------------------------------
# Database connectivity
# -----------------------------------------------------------------------------

check_database_connection() {
    log "Checking MySQL connectivity."

    "${MYSQL_BIN}" \
        --defaults-extra-file="${TEMP_CREDENTIALS}" \
        --connect-timeout="${CONNECT_TIMEOUT}" \
        --batch \
        --skip-column-names \
        -e "SELECT 1;" \
        >/dev/null ||
        fail "Unable to connect to MySQL."
}

# -----------------------------------------------------------------------------
# Confirmation
# -----------------------------------------------------------------------------

confirm_restore() {
    local confirmation

    log "Restore target database: ${RESTORE_TARGET_DB}"
    log "Backup source: ${BACKUP_FILE}"

    if [[ "${RESTORE_CONFIRM}" == "YES" ]]; then
        log "Explicit environment confirmation received."
        return 0
    fi

    if [[ ! -t 0 ]]; then
        fail "Non-interactive restore requires RESTORE_CONFIRM=YES."
    fi

    printf '\n'
    printf 'WARNING: This operation can overwrite existing database objects.\n'
    printf 'Target database: %s\n' "${RESTORE_TARGET_DB}"
    printf 'Type RESTORE to continue: '

    read -r confirmation

    [[ "${confirmation}" == "RESTORE" ]] ||
        fail "Restore cancelled by user."
}

# -----------------------------------------------------------------------------
# Database restoration
# -----------------------------------------------------------------------------

restore_database() {
    log "Starting MySQL restore."

    # The dump produced by mysql-backup.sh uses --databases.
    # It therefore contains its own USE statement.
    #
    # Refuse a target different from the source database because changing
    # database names requires controlled SQL transformation, not a blind
    # string replacement.

    if [[ -n "${DB_NAME}" && "${RESTORE_TARGET_DB}" != "${DB_NAME}" ]]; then
        fail "Target database differs from DB_NAME. This script does not rewrite SQL database names."
    fi

    "${MYSQL_BIN}" \
        --defaults-extra-file="${TEMP_CREDENTIALS}" \
        --connect-timeout="${CONNECT_TIMEOUT}" \
        --default-character-set=utf8mb4 \
        --binary-mode \
        < "${TEMP_SQL}" ||
        fail "MySQL restore failed."

    log "MySQL restore command completed successfully."
}

# -----------------------------------------------------------------------------
# Main
# -----------------------------------------------------------------------------

main() {
    [[ "$#" -eq 1 ]] ||
        fail "Usage: $0 /absolute/path/to/backup.sql.gz"

    BACKUP_FILE="$(realpath -- "$1")" ||
        fail "Unable to resolve backup file path."

    log "Starting MySQL restore version ${SCRIPT_VERSION}."

    validate_configuration
    check_dependencies
    acquire_restore_lock
    create_credentials_file
    verify_backup_file
    extract_backup
    check_database_connection
    confirm_restore
    restore_database

    log "MySQL restore completed successfully."
    log "Target database: ${RESTORE_TARGET_DB}"
}

main "$@"
