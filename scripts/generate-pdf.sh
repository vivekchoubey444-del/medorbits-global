#!/usr/bin/env bash
set -Eeuo pipefail

# =============================================================================
# MEDORBITS GLOBAL
# PDF GENERATOR DISPATCHER
# =============================================================================
#
# File: scripts/generate-pdfs.sh
# Runtime: Bash 4.0+
# Dependency: Node.js
#
# PURPOSE
#   - Discover supported PDF generators.
#   - Prefer the notice checklist PDF generator.
#   - Fall back to the branded PDF generator.
#   - Support explicit generator selection.
#   - Validate Node.js availability before execution.
#   - Forward all arguments and preserve the generator exit status.
#
# USAGE
#   ./scripts/generate-pdfs.sh [arguments]
#   ./scripts/generate-pdfs.sh --notice [arguments]
#   ./scripts/generate-pdfs.sh --brand [arguments]
#   ./scripts/generate-pdfs.sh --list
#   ./scripts/generate-pdfs.sh --help
#
# GENERATOR PRIORITY
#   1. create-notice-checklist-pdf.js
#   2. brand-pdfs.js
#
# =============================================================================

readonly SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

readonly ROOT_DIR="$(
    cd -- "$SCRIPT_DIR/.." &&
    pwd -P
)"

readonly NOTICE_GENERATOR="$SCRIPT_DIR/create-notice-checklist-pdf.js"
readonly BRAND_GENERATOR="$SCRIPT_DIR/brand-pdfs.js"

readonly SCRIPT_NAME="${BASH_SOURCE[0]##*/}"

SELECTED_GENERATOR=""
GENERATOR_MODE="auto"

# -----------------------------------------------------------------------------
# Logging
# -----------------------------------------------------------------------------

log_info() {
    printf '[INFO] %s\n' "$*"
}

log_warn() {
    printf '[WARNING] %s\n' "$*" >&2
}

log_error() {
    printf '[ERROR] %s\n' "$*" >&2
}

# -----------------------------------------------------------------------------
# Usage
# -----------------------------------------------------------------------------

show_help() {
    cat <<EOF
MedOrbits Global PDF Generator Dispatcher

Usage:
  $SCRIPT_NAME [arguments]
  $SCRIPT_NAME --notice [arguments]
  $SCRIPT_NAME --brand [arguments]
  $SCRIPT_NAME --list
  $SCRIPT_NAME --help

Options:
  --notice    Use the notice checklist PDF generator.
  --brand     Use the branded PDF generator.
  --list      List available PDF generators.
  --help      Display this help message.

Default behavior:
  Automatically selects the first available generator:

  1. create-notice-checklist-pdf.js
  2. brand-pdfs.js

All arguments after the generator selection are forwarded
unchanged to the selected Node.js generator.

Repository:
  $ROOT_DIR
EOF
}

# -----------------------------------------------------------------------------
# Generator validation
# -----------------------------------------------------------------------------

is_available() {
    local generator="$1"

    [[ -f "$generator" && -r "$generator" ]]
}

list_generators() {
    printf 'MedOrbits PDF generators\n'
    printf '%s\n' '------------------------'

    if is_available "$NOTICE_GENERATOR"; then
        printf '[AVAILABLE] %s\n' \
            "${NOTICE_GENERATOR##*/}"
    else
        printf '[MISSING]   %s\n' \
            "${NOTICE_GENERATOR##*/}"
    fi

    if is_available "$BRAND_GENERATOR"; then
        printf '[AVAILABLE] %s\n' \
            "${BRAND_GENERATOR##*/}"
    else
        printf '[MISSING]   %s\n' \
            "${BRAND_GENERATOR##*/}"
    fi
}

# -----------------------------------------------------------------------------
# Generator selection
# -----------------------------------------------------------------------------

select_generator() {
    case "$GENERATOR_MODE" in
        notice)
            if is_available "$NOTICE_GENERATOR"; then
                SELECTED_GENERATOR="$NOTICE_GENERATOR"
                return 0
            fi

            log_error "Notice checklist generator was not found or is unreadable."
            log_error "Expected: $NOTICE_GENERATOR"
            return 2
            ;;

        brand)
            if is_available "$BRAND_GENERATOR"; then
                SELECTED_GENERATOR="$BRAND_GENERATOR"
                return 0
            fi

            log_error "Branded PDF generator was not found or is unreadable."
            log_error "Expected: $BRAND_GENERATOR"
            return 2
            ;;

        auto)
            if is_available "$NOTICE_GENERATOR"; then
                SELECTED_GENERATOR="$NOTICE_GENERATOR"
                return 0
            fi

            if is_available "$BRAND_GENERATOR"; then
                SELECTED_GENERATOR="$BRAND_GENERATOR"
                return 0
            fi

            log_error "No supported PDF generator was found."
            log_error "Checked directory: $SCRIPT_DIR"
            return 2
            ;;

        *)
            log_error "Invalid generator selection: $GENERATOR_MODE"
            return 2
            ;;
    esac
}

# -----------------------------------------------------------------------------
# Argument processing
# -----------------------------------------------------------------------------

parse_arguments() {
    local -a forwarded_args=()

    while (($# > 0)); do
        case "$1" in
            --help|-h)
                show_help
                exit 0
                ;;

            --list)
                list_generators
                exit 0
                ;;

            --notice)
                if [[ "$GENERATOR_MODE" != "auto" ]]; then
                    log_error "Only one generator can be selected."
                    exit 2
                fi

                GENERATOR_MODE="notice"
                ;;

            --brand)
                if [[ "$GENERATOR_MODE" != "auto" ]]; then
                    log_error "Only one generator can be selected."
                    exit 2
                fi

                GENERATOR_MODE="brand"
                ;;

            --)
                shift
                forwarded_args+=("$@")
                break
                ;;

            *)
                forwarded_args+=("$1")
                ;;

        esac

        shift
    done

    FORWARDED_ARGS=("${forwarded_args[@]}")
}

# -----------------------------------------------------------------------------
# Runtime validation
# -----------------------------------------------------------------------------

validate_runtime() {
    if ! command -v node >/dev/null 2>&1; then
        log_error "Node.js is not installed or is not available in PATH."
        log_error "Install a supported Node.js version and retry."
        return 2
    fi

    local node_version

    if ! node_version="$(node --version 2>/dev/null)"; then
        log_error "Unable to determine the Node.js version."
        return 2
    fi

    if [[ ! "$node_version" =~ ^v[0-9]+\.[0-9]+\.[0-9]+ ]]; then
        log_error "Unexpected Node.js version output: $node_version"
        return 2
    fi

    log_info "Node.js runtime: $node_version"
}

# -----------------------------------------------------------------------------
# Execution
# -----------------------------------------------------------------------------

run_generator() {
    local generator_name="${SELECTED_GENERATOR##*/}"

    log_info "Selected PDF generator: $generator_name"
    log_info "Executing from: $ROOT_DIR"

    cd -- "$ROOT_DIR"

    exec node "$SELECTED_GENERATOR" "${FORWARDED_ARGS[@]}"
}

# -----------------------------------------------------------------------------
# Main
# -----------------------------------------------------------------------------

main() {
    declare -ga FORWARDED_ARGS=()

    parse_arguments "$@"

    select_generator

    validate_runtime

    run_generator
}

main "$@"
