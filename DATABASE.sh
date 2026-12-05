
#!/usr/bin/env bash
# ============================================================
# MedOrbits Database Safety Auditor
# File: DATABASE.sh
# Version: 2.0.0
#
# Purpose:
#   Inspect local database configuration and migration layout.
#
# Safety:
#   - No database connections.
#   - No SQL execution.
#   - No migrations or schema changes.
#   - No backup creation or restoration.
#   - No dependency installation.
#   - No network operations.
#   - No environment-file loading.
#   - No secret values displayed.
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'

readonly SCRIPT_VERSION="2.0.0"
readonly SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"

COMMAND="${1:-help}"
STRICT=0
QUIET=0
ERRORS=0
WARNINGS=0

log() {
    (( QUIET )) && return 0
    printf '[INFO] %s\n' "$*"
}

warn() {
    (( WARNINGS += 1 ))
    (( QUIET )) && return 0
    printf '[WARN] %s\n' "$*" >&2
}

error() {
    (( ERRORS += 1 ))
    printf '[FAIL] %s\n' "$*" >&2
}

usage() {
    cat <<'HELP'
MedOrbits Database Safety Auditor

Usage:
  bash DATABASE.sh [COMMAND] [OPTIONS]

Commands:
  help          Display help
  check         Run all local database checks
  config        Inspect sanitized environment configuration
  status        Display database readiness summary
  migrations    Inspect conventional migration directories
  backup-check  Check local backup-client availability
  clients       Check installed database client versions

Options:
  --strict      Treat warnings as failures
  --quiet       Reduce informational output
  --version     Display version

Examples:
  bash DATABASE.sh
  bash DATABASE.sh check
  bash DATABASE.sh config
  bash DATABASE.sh status
  bash DATABASE.sh migrations
  bash DATABASE.sh backup-check
  bash DATABASE.sh clients
  bash DATABASE.sh --strict check

IMPORTANT:
  This version is an offline, read-only auditor.

  It does NOT:
    - Connect to PostgreSQL or MySQL.
    - Execute SELECT or other SQL statements.
    - Run migrations.
    - Create, restore, or delete database backups.
    - Install database clients.
    - Read .env files.
    - Print passwords, tokens, or connection URLs.
    - Modify project files.
HELP
}

has_command() {
    command -v "$1" >/dev/null 2>&1
}

selected_client() {
    printf '%s' "${DATABASE_CLIENT:-postgres}" |
        tr '[:upper:]' '[:lower:]'
}

is_set() {
    [[ -n "${!1:-}" ]]
}

print_summary() {
    printf '\n'
    printf '%s\n' '----------------------------------------'
    printf 'Database audit version: %s\n' "$SCRIPT_VERSION"
    printf 'Errors: %s\n' "$ERRORS"
    printf 'Warnings: %s\n' "$WARNINGS"
    printf '%s\n' '----------------------------------------'

    if (( ERRORS > 0 )); then
        return 1
    fi

    if (( STRICT == 1 && WARNINGS > 0 )); then
        return 1
    fi

    log "Audit completed."
    return 0
}

config_status() {
    local client

    client="$(selected_client)"

    log "Repository: $SCRIPT_DIR"
    log "Database client: $client"

    if is_set DATABASE_URL; then
        log "DATABASE_URL: configured (value hidden)"
    else
        warn "DATABASE_URL is not configured."
    fi

    if is_set DB_HOST; then
        log "DB_HOST: configured"
    else
        log "DB_HOST: not configured"
    fi

    if is_set DB_PORT; then
        log "DB_PORT: configured"
    else
        log "DB_PORT: not configured; client default may apply"
    fi

    if is_set DB_NAME; then
        log "DB_NAME: configured"
    else
        log "DB_NAME: not configured"
    fi

    if is_set DB_USER; then
        log "DB_USER: configured"
    else
        log "DB_USER: not configured"
    fi

    if is_set DB_PASSWORD; then
        log "DB_PASSWORD: configured (value hidden)"
    else
        log "DB_PASSWORD: not configured"
    fi

    if is_set DATABASE_URL && {
        is_set DB_HOST || is_set DB_NAME || is_set DB_USER;
    }; then
        warn "Both URL-based and individual database settings may be present. Verify which configuration your application actually uses."
    fi
}

check_client() {
    local client version_output

    client="$(selected_client)"

    case "$client" in
        postgres|postgresql|pg)
            if ! has_command psql; then
                warn "PostgreSQL client psql is not installed."
                return 0
            fi

            if version_output="$(psql --version 2>/dev/null)"; then
                log "PostgreSQL client: $version_output"
            else
                warn "Could not determine PostgreSQL client version."
            fi
            ;;

        mysql|mariadb)
            if ! has_command mysql; then
                warn "MySQL client is not installed."
                return 0
            fi

            if version_output="$(mysql --version 2>/dev/null)"; then
                log "MySQL client: $version_output"
            else
                warn "Could not determine MySQL client version."
            fi
            ;;

        *)
            error "Unsupported DATABASE_CLIENT value: $client"
            ;;
    esac
}

check_configuration() {
    local client

    client="$(selected_client)"

    case "$client" in
        postgres|postgresql|pg|mysql|mariadb)
            ;;
        *)
            error "Unsupported DATABASE_CLIENT value: $client"
            return 0
            ;;
    esac

    if is_set DATABASE_URL; then
        log "A database connection URL is configured."
        log "URL contents were not inspected or displayed."
    elif is_set DB_HOST && is_set DB_NAME && is_set DB_USER; then
        log "Individual database connection fields are configured."
    else
        warn "Database configuration appears incomplete."
        log "Expected DATABASE_URL or DB_HOST, DB_NAME and DB_USER."
    fi

    if [[ "$client" == "postgres" || "$client" == "postgresql" || "$client" == "pg" ]]; then
        if is_set DB_PORT && ! [[ "$DB_PORT" =~ ^[0-9]{1,5}$ ]]; then
            error "DB_PORT must contain only digits."
        elif is_set DB_PORT && (( DB_PORT < 1 || DB_PORT > 65535 )); then
            error "DB_PORT is outside the valid TCP port range."
        fi
    elif [[ "$client" == "mysql" || "$client" == "mariadb" ]]; then
        if is_set DB_PORT && ! [[ "$DB_PORT" =~ ^[0-9]{1,5}$ ]]; then
            error "DB_PORT must contain only digits."
        elif is_set DB_PORT && (( DB_PORT < 1 || DB_PORT > 65535 )); then
            error "DB_PORT is outside the valid TCP port range."
        fi
    fi
}

inspect_migrations() {
    local directory relative found=0
    local -a directories=(
        "$SCRIPT_DIR/migrations"
        "$SCRIPT_DIR/db/migrations"
        "$SCRIPT_DIR/database/migrations"
        "$SCRIPT_DIR/prisma/migrations"
    )

    for directory in "${directories[@]}"; do
        if [[ -L "$directory" ]]; then
            warn "Skipping symlinked migration directory: ${directory#"$SCRIPT_DIR"/}"
            continue
        fi

        [[ -d "$directory" ]] || continue

        found=1
        relative="${directory#"$SCRIPT_DIR"/}"

        log "Migration directory: $relative"

        if has_command find; then
            find "$directory" \
                -maxdepth 3 \
                -type f \
                ! -type l \
                -print 2>/dev/null |
                head -n 50 || warn "Could not completely inspect $relative"
        fi
    done

    if (( found == 0 )); then
        log "No conventional migration directory found."
    fi
}

backup_check() {
    local found=0 tool

    for tool in pg_dump pg_restore mysqldump mysql; do
        if has_command "$tool"; then
            log "Available database utility: $tool"
            (( found += 1 ))
        fi
    done

    if (( found == 0 )); then
        warn "No common database backup utilities were found."
    fi

    log "No backup was created or modified."
}

check_clients() {
    local tool

    for tool in psql mysql pg_dump pg_restore mysqldump; do
        if has_command "$tool"; then
            log "$tool is available."
        else
            log "$tool is not installed."
        fi
    done
}

run_check() {
    log "Starting local database configuration audit."

    config_status
    check_configuration
    check_client
    inspect_migrations
    backup_check

    log "No database connection was attempted."
    print_summary
}

run_status() {
    log "Database readiness assessment."

    config_status
    check_configuration
    check_client

    log "Connection status: NOT TESTED"
    log "Database schema status: NOT TESTED"
    log "Migration status: NOT EXECUTED"

    print_summary
}

parse_options() {
    shift || true

    while (($#)); do
        case "$1" in
            --strict)
                STRICT=1
                ;;
            --quiet)
                QUIET=1
                ;;
            --version)
                printf '%s\n' "$SCRIPT_VERSION"
                exit 0
                ;;
            --help|-h)
                usage
                exit 0
                ;;
            *)
                error "Unknown option: $1"
                usage >&2
                exit 2
                ;;
        esac
        shift
    done
}

main() {
    case "$COMMAND" in
        help|-h|--help)
            usage
            ;;

        --version)
            printf '%s\n' "$SCRIPT_VERSION"
            ;;

        check|config|status|migrations|backup-check|clients)
            parse_options "$@"

            case "$COMMAND" in
                check)
                    run_check
                    ;;
                config)
                    config_status
                    print_summary
                    ;;
                status)
                    run_status
                    ;;
                migrations)
                    inspect_migrations
                    print_summary
                    ;;
                backup-check)
                    backup_check
                    print_summary
                    ;;
                clients)
                    check_clients
                    print_summary
                    ;;
            esac
            ;;

        *)
            error "Unknown command: $COMMAND"
            usage >&2
            return 2
            ;;
    esac
}

main "$@"
